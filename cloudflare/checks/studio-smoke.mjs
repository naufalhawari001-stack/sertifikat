// The editor browser test uses a temporary SQLite database, never production data.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
import {chromium} from "playwright-core";
import {builderAdmin} from "../builder/admin.mjs";

const db=new DatabaseSync(":memory:");
for(const file of ["cms/migrations/0001_cms.sql","cms/migrations/0002_source_snapshot.sql","builder/schema.sql"])
 db.exec(readFileSync(new URL("../"+file,import.meta.url),"utf8"));
db.exec("INSERT INTO cms_source_snapshot VALUES(1,'fixture',1,0,0,'verified',1); UPDATE cms_builder_settings SET paused=0");
function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
const env={CMS_DB:{prepare:prepared,async batch(stmts){db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out}catch(e){db.exec("ROLLBACK");throw e}}},BUILDER_WRITES_ENABLED:"true"};
let origin;
const server=createServer(async(req,res)=>{
 try{
  const parts=[];for await(const b of req)parts.push(b);
  const url=new URL(req.url,origin);
  const request=new Request(url,{method:req.method,headers:req.headers,...(req.method==="POST"?{body:Buffer.concat(parts)}:{})});
  const out=await builderAdmin(request,env,"test@example.test",url);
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
 await page.getByRole("button",{name:"Ponsel"}).click();
 assert.equal(await page.locator("#studio-preview").evaluate(el=>el.style.width),"390px");
 assert.equal(await page.locator("#studio-preview").getAttribute("sandbox"),"");
 assert.equal(db.prepare("SELECT revision FROM cms_builder_items WHERE key='page:visual-test'").get().revision,1);
 await page.getByRole("button",{name:"Simpan draft"}).first().click();
 await page.getByText("Draft tersimpan",{exact:true}).waitFor();
 const record=db.prepare("SELECT draft_json,published_json FROM cms_builder_items WHERE key='page:visual-test'").get();
 const saved=JSON.parse(record.draft_json);
 assert.deepEqual(saved.blocks.map(b=>b.title),["Blok B","Blok A"]);
 assert.equal(saved.title,"Judul live");
 assert.equal(record.published_json,null);
 assert.deepEqual(errors,[]);
 console.log("Visual studio: sandbox live preview, block insertion/reorder, mobile device and draft isolation passed");
}finally{await browser?.close();server.close();db.close()}
