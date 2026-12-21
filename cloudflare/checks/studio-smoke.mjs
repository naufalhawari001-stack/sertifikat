// The editor browser test uses a temporary SQLite database, never production data.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
import {chromium} from "playwright-core";
import {cmsAdmin} from "../cms/admin.mjs";

const db=new DatabaseSync(":memory:");
for(const file of ["cms/migrations/0001_cms.sql","cms/migrations/0002_source_snapshot.sql","builder/schema.sql"])
 db.exec(readFileSync(new URL("../"+file,import.meta.url),"utf8"));
db.exec("INSERT INTO cms_source_snapshot VALUES(1,'fixture',1,0,0,'verified',1); UPDATE cms_builder_settings SET paused=0; UPDATE cms_settings SET migration_verified=1,writes_paused=0");
function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
const env={CMS_DB:{prepare:prepared,async batch(stmts){db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out}catch(e){db.exec("ROLLBACK");throw e}}},BUILDER_WRITES_ENABLED:"true", CMS_WRITES_ENABLED:"true",CMS_MEDIA:{}};
let origin;
const server=createServer(async(req,res)=>{
 try{
  const parts=[];for await(const b of req)parts.push(b);
  const url=new URL(req.url,origin);
  const request=new Request(url,{method:req.method,headers:req.headers,...(req.method==="POST"?{body:Buffer.concat(parts)}:{})});
  const out=await cmsAdmin(request,env,"test@example.test",url);
  const headers=Object.fromEntries(out.headers);
  // The registration Worker applies this before returning CMS HTML.
  if(headers["content-type"]?.includes("text/html"))headers["referrer-policy"]="same-origin";
  res.writeHead(out.status,headers);res.end(Buffer.from(await out.arrayBuffer()));
 }catch(e){res.statusCode=500;res.end("Fixture server error");console.error(e)}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
origin="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch({channel:"chrome",headless:true});
 const page=await browser.newPage({viewport:{width:1600,height:1000}});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto(origin+"/admin/cms/builder");
 await page.locator("input[name=slug]").fill("visual-test");
 await page.getByRole("button",{name:"Buat halaman"}).click();
 const frame=page.frameLocator("#studio-preview");
 await frame.getByRole("heading",{name:"visual test",exact:true}).waitFor({timeout:12000});
 await page.locator("input[name=title]").fill("Judul live");
 await page.locator("#add-block").click();
 await page.locator("[data-block]:not([hidden])").last().locator('input[name$="_title"]').first().fill("Blok A");
 await page.locator("#add-block").click();
 const last=page.locator("[data-block]:not([hidden])").last();
 await last.locator('input[name$="_title"]').first().fill("Blok B");
 await last.locator('[data-move="up"]').click();
 await frame.getByRole("heading",{name:"Blok B",exact:true}).waitFor({timeout:12000});
 const headings=await frame.locator("main h2").allTextContents();
 assert.deepEqual(headings,["Blok B","Blok A"]);
 await page.locator('[data-layer-index="1"]').dragTo(page.locator('[data-layer-index="0"]'),{targetPosition:{x:12,y:4}});
 await frame.getByRole("heading",{name:"Blok A",exact:true}).waitFor();
 assert.match(await page.locator('[data-select-node="block-0"]').textContent(),/^Blok A/);
 await page.locator('[data-layer-index="1"]').dragTo(page.locator('[data-layer-index="0"]'),{targetPosition:{x:12,y:4}});
 assert.match(await page.locator('[data-select-node="block-0"]').textContent(),/^Blok B/);
 await frame.locator('[data-studio-node="block-0"]').getByRole("heading",{name:"Blok B",exact:true}).waitFor();
 // Choose from actual visual canvas and directly edit the heading.
 await frame.getByRole("heading",{name:"Blok B",exact:true}).dblclick();
 const editing=frame.locator('[data-studio-field="title"][contenteditable="true"]');
 await editing.fill("Blok B visual");
 await editing.press("Enter");
 await frame.getByRole("heading",{name:"Blok B visual",exact:true}).waitFor();
 assert.equal(await page.locator('input[name="block0_title"]').inputValue(),"Blok B visual");
 await frame.getByRole("heading",{name:"Blok B visual",exact:true}).click();
 await page.getByRole("button",{name:"Desain",exact:true}).click();
 await page.locator('select[name="block0_design_surface"]').selectOption("soft");
 await page.locator('select[name="block0_design_align"]').selectOption("center");
 await page.locator('input[name="block0_design_padding"]').fill("64");
 await page.locator('input[name="block0_design_mobilePadding"]').fill("22");
 await frame.locator('[data-studio-node="block-0"].d-surface-soft.d-align-center').waitFor();
 await frame.locator('[data-studio-node="block-0"]').evaluate(el=>{if(getComputedStyle(el).paddingTop!=="64px")throw Error("Wrong desktop spacing")});
 // Duplicate, undo, redo and remove using the layer inspector.
 await page.getByRole("button",{name:"Konten",exact:true}).click();
 await page.locator('[data-block]:not([hidden]) [data-duplicate]').click();
 assert.equal(await page.locator("#block-count").textContent(),"3 / 24 blok");
 await page.getByRole("button",{name:"Urungkan",exact:true}).click();
 assert.equal(await page.locator("#block-count").textContent(),"2 / 24 blok");
 await page.getByRole("button",{name:"Ulangi",exact:true}).click();
 assert.equal(await page.locator("#block-count").textContent(),"3 / 24 blok");
 await page.locator('[data-select-node="block-1"]').click();
 page.once("dialog",dialog=>dialog.accept());
 await page.locator('[data-block]:not([hidden]) [data-remove]').click();
 assert.equal(await page.locator("#block-count").textContent(),"2 / 24 blok");
 await page.getByRole("button",{name:"Ponsel"}).click();
 assert.equal(await page.locator("#studio-preview").evaluate(el=>el.style.width),"390px");
 await frame.locator('[data-studio-node="block-0"].d-surface-soft').waitFor();
 await frame.locator('[data-studio-node="block-0"]').evaluate(el=>{if(getComputedStyle(el).paddingTop!=="22px")throw Error("Wrong mobile spacing")});
 await page.getByRole("button",{name:"Perkecil",exact:true}).click();
 await page.getByRole("button",{name:"Pas",exact:true}).click();
 assert.equal(await page.locator("#studio-preview").getAttribute("sandbox"),"allow-same-origin");
 assert.equal(db.prepare("SELECT revision FROM cms_builder_items WHERE key='page:visual-test'").get().revision,1);
 await page.getByRole("button",{name:"Simpan draft"}).first().click();
 await page.getByText("Draft tersimpan",{exact:true}).waitFor();
 const record=db.prepare("SELECT draft_json,published_json FROM cms_builder_items WHERE key='page:visual-test'").get();
 const saved=JSON.parse(record.draft_json);
 assert.deepEqual(saved.blocks.map(b=>b.title),["Blok B visual","Blok A"]);
 assert.equal(saved.blocks[0].design.padding,64);assert.equal(saved.blocks[0].design.mobilePadding,22);
 assert.equal(saved.title,"Judul live");
 assert.equal(record.published_json,null);
 // Publish unsaved edits directly; no extra manual save is needed.
 await page.locator('input[name="title"]').fill("Terbit langsung");
 page.once("dialog",dialog=>dialog.accept());
 await page.getByRole("button",{name:"Terbitkan",exact:true}).click();
 await page.getByText("Halaman diterbitkan",{exact:true}).waitFor();
 const publishedPage=db.prepare("SELECT published_json,draft_json FROM cms_builder_items WHERE key='page:visual-test'").get();
 assert.equal(JSON.parse(publishedPage.published_json).title,"Terbit langsung");
 assert.equal(publishedPage.draft_json,null);
 const sidebar=page.locator("[data-cms-sidebar]");
 const allLinks=await sidebar.locator("a").evaluateAll(links=>links.map(a=>a.getAttribute("href")));
 for(const name of ["Dashboard","Artikel & berita","Halaman & Site Builder","Pustaka media","Menu & navigasi","Desain & pengaturan","Statistik","Arsip migrasi","Artikel & berita"]){
  await sidebar.getByRole("link",{name,exact:true}).click();
  await sidebar.waitFor();
  await sidebar.locator('[aria-current="page"]').getByText(name,{exact:true}).waitFor();
  assert.deepEqual(await sidebar.locator("a").evaluateAll(links=>links.map(a=>a.getAttribute("href"))),allLinks);
 }
 await page.getByRole("link",{name:"+ Tulis artikel",exact:true}).click();
 await page.locator("input[name=title]").fill("Artikel browser");
 assert.equal(await page.locator("input[name=slug]").inputValue(),"artikel-browser");
 const articleBody=page.locator('#article-visual');
 await articleBody.fill("Isi artikel");
 await articleBody.evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);const sel=getSelection();sel.removeAllRanges();sel.addRange(range)});
 await page.getByRole("button",{name:"Tebal",exact:true}).click();
 assert.equal(await articleBody.locator("b,strong").textContent(),"Isi artikel");
 await page.getByRole("button",{name:"+ Gambar",exact:true}).click();
 await page.locator("#article-inline-image").selectOption("/logo-ss-long.png");
 await page.locator("#article-inline-alt").fill("Logo ilustrasi");
 await page.getByRole("button",{name:"Sisipkan gambar",exact:true}).click();
 await articleBody.getByRole("img",{name:"Logo ilustrasi",exact:true}).waitFor();
 await page.getByRole("button",{name:"Pratinjau",exact:true}).click();
 const articleFrame=page.frameLocator("#article-preview");
 await articleFrame.getByRole("heading",{name:"Artikel browser",exact:true}).waitFor();
 await articleFrame.locator("strong").getByText("Isi artikel",{exact:true}).waitFor();
 assert.equal(await page.locator("#article-preview").getAttribute("sandbox"),"");
 await page.getByRole("button",{name:"Simpan draft",exact:true}).click();
 await page.getByText("Draft berhasil disimpan.",{exact:true}).waitFor();
 const articleRow=db.prepare("SELECT key,draft_json,published_json FROM cms_builder_items WHERE json_extract(draft_json,'$.route')='/berita/artikel-browser'").get();
 const savedArticle=JSON.parse(articleRow.draft_json).article;
 assert.equal(savedArticle.body,"Isi artikel");
 assert.ok(savedArticle.rich.some(b=>b.runs?.some(r=>r.text==="Isi artikel"&&r.marks?.includes("bold"))));
 assert.ok(savedArticle.rich.some(b=>b.type==="image"&&b.image==="/logo-ss-long.png"&&b.alt==="Logo ilustrasi"));
 assert.equal(articleRow.published_json,null);
 page.once("dialog",dialog=>dialog.accept());
 await page.getByRole("button",{name:"Terbitkan",exact:true}).click();
 await page.getByText("Artikel berhasil diterbitkan.",{exact:true}).waitFor();
 const articlePublished=db.prepare("SELECT draft_json,published_json FROM cms_builder_items WHERE key=?").get(articleRow.key);
 assert.deepEqual(JSON.parse(articlePublished.published_json).article.rich,savedArticle.rich);
 assert.equal(articlePublished.draft_json,null);
 await page.setViewportSize({width:390,height:844});
 await sidebar.waitFor();
 await sidebar.getByRole("link",{name:"Dashboard",exact:true}).click();
 await page.getByRole("heading",{name:"Dashboard",exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 console.log("CMS workspace: persistent navigation, WYSIWYG formatting, inline image, preview, draft, publish and mobile passed");
 console.log("Visual studio: selectable canvas, inline editing, drag/drop, duplicated layers, undo/redo, responsive styles, zoom, draft and direct publish passed");
}finally{await browser?.close();server.close();db.close()}
