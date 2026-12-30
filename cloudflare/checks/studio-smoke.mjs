// The editor browser test uses a temporary SQLite database, never production data.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
import {chromium} from "playwright-core";
import {cmsAdmin} from "../cms/admin.mjs";
import builderPublic from "../builder/public.mjs";
import registrationWorker from "../registration/worker.mjs";
import {registrationEditor} from "../registration/editor.mjs";
import {exampleAdmin} from "../registration/example-media.mjs";

const db=new DatabaseSync(":memory:");
for(const file of ["cms/migrations/0001_cms.sql","cms/migrations/0002_source_snapshot.sql","builder/schema.sql"])
 db.exec(readFileSync(new URL("../"+file,import.meta.url),"utf8"));
db.exec("INSERT INTO cms_source_snapshot VALUES(1,'fixture',1,0,0,'verified',1); UPDATE cms_builder_settings SET paused=0; UPDATE cms_settings SET migration_verified=1,writes_paused=0");
function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
const objects=new Map();
const mediaStore={async put(key,bytes){objects.set(key,new Uint8Array(bytes));return {size:bytes.length}},async get(key){const bytes=objects.get(key);return bytes?{size:bytes.length,body:bytes}:null},async head(key){const bytes=objects.get(key);return bytes?{size:bytes.length}:null}};
const testPNG=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMQ1w4CAADxAJUIq1TrAAAAAElFTkSuQmCC","base64");
const env={CMS_DB:{prepare:prepared,async batch(stmts){db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out}catch(e){db.exec("ROLLBACK");throw e}}},BUILDER_WRITES_ENABLED:"true", CMS_WRITES_ENABLED:"true",CMS_MEDIA:mediaStore,ASSETS:{fetch:()=>new Response("Not found",{status:404})}};
const originalEntry={id:"11111111111111111111",key:"/",route:"/",title:"Beranda asli fixture",count:3};
const originalFields=[
 {id:"aaaaaaaaaaaaaaaaaaaaaaaa",scope:"main",path:["section:0","h2:0"],tag:"h2",kind:"text",index:0,source:"Judul asli fixture",group:"Keunggulan"},
 {id:"bbbbbbbbbbbbbbbbbbbbbbbb",scope:"main",path:["section:0","img:0"],tag:"img",kind:"image",index:0,source:"https://www.solusi-sertifikat.com/logo-ss-long.png",group:"Keunggulan"},
 {id:"cccccccccccccccccccccccc",scope:"main",path:["section:0","span:0"],tag:"span",kind:"counter",index:0,source:"30",group:"Keunggulan"}
];
env.SITE={async fetch(request){assert.equal(request.redirect,"manual","Cloudflare service binding requires a supported non-following redirect mode");const path=new URL(request.url).pathname;if(path.endsWith("/index.json"))return Response.json({entries:[originalEntry],images:["/logo-ss-long.png","/solusi.jpeg"]});if(path.endsWith(originalEntry.id+".json"))return Response.json({entry:originalEntry,fields:originalFields});if(path.endsWith(originalEntry.id+".html"))return new Response('<!doctype html><html><body><main><section><h2>Judul asli fixture</h2><img src="/logo-ss-long.png"><span data-original-count="30">0</span></section></main></body></html>');return new Response(null,{status:404})}};
let origin,registrationEnv;
const server=createServer(async(req,res)=>{
 try{
  const parts=[];for await(const b of req)parts.push(b);
  const url=new URL(req.url,origin);
  const request=new Request(url,{method:req.method,headers:req.headers,...(req.method==="POST"?{body:Buffer.concat(parts)}:{})});
  const scoped=url.pathname==="/admin/cms"?{...env,CMS_CURRENT_USER:{role:"super_admin",email:"test@example.test"}}:env;
  let out;
  if(registrationEnv&&url.pathname.startsWith("/admin/registration-editor/")){
    const user={role:"super_admin",email:"test@example.test"};
    out=url.pathname.endsWith("/example-upload")||url.pathname.endsWith("/example-preview")||url.pathname.endsWith("/example-library")
      ?await exampleAdmin(request,registrationEnv,url,user)
      :await registrationEditor(request,registrationEnv,url,user,(content,rev,program)=>new Response("Preview fixture: "+content.page.title+" / "+(program||"")));
  }else if(registrationEnv&&url.pathname.startsWith("/registration-example/")){
    out=await registrationWorker.fetch(new Request("https://registration.test"+url.pathname),registrationEnv);
  }else if(url.pathname==="/health"&&registrationEnv){
    out=await registrationWorker.fetch(new Request("https://registration.test/health"),registrationEnv);
  }else if(url.pathname==="/api/registrations"&&registrationEnv){
    const originalFetch=globalThis.fetch;
    try{
      // Local fixture only: the actual body arrives through the browser's HTTP request.
      globalThis.fetch=(url,options)=>String(url)==="https://challenges.cloudflare.com/turnstile/v0/siteverify"
        ?Promise.resolve(new Response(JSON.stringify({success:true,hostname:"registration.test",action:"registration"}))):originalFetch(url,options);
      const h=new Headers(req.headers);h.set("Origin","https://registration.test");
      out=await registrationWorker.fetch(new Request("https://registration.test/api/registrations",{method:"POST",headers:h,body:Buffer.concat(parts)}),registrationEnv);
    }finally{globalThis.fetch=originalFetch}
  }else out=url.pathname.startsWith("/admin")?await cmsAdmin(request,scoped,"test@example.test",url):await builderPublic.fetch(request,env);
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
 browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:"chrome"}),headless:true});
 const page=await browser.newPage({viewport:{width:1600,height:1000}});
 page.setDefaultTimeout(20000);
 page.setDefaultNavigationTimeout(30000);
 page.on("dialog",dialog=>console.log("Browser dialog:",dialog.type()));
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 // Serve a fixture pixel at the exact branded URL; no external request is needed for CI.
 await page.route("https://www.solusi-sertifikat.com/logo-ss.png",route=>route.fulfill({status:200,contentType:"image/png",body:testPNG}));
 await page.goto(origin+"/admin/cms");
 const logo=page.locator(".ss-brand-logo");
 assert.equal(await logo.getAttribute("src"),"https://www.solusi-sertifikat.com/logo-ss.png");
 await logo.evaluate(img=>img.decode());
 assert.ok(await logo.isVisible());
 assert.ok(await page.getByRole("heading",{name:"Dashboard",exact:true}).isVisible());
 assert.ok(await page.getByRole("heading",{name:"Kelola konten",exact:true}).isVisible());
 assert.ok(await page.getByRole("heading",{name:"Status sistem",exact:true}).isVisible());
 assert.ok(await page.getByRole("link",{name:"Buat halaman baru",exact:true}).isVisible());
 assert.equal(await page.getByRole("link",{name:"Keluar",exact:true}).getAttribute("href"),"/cdn-cgi/access/logout");
 await page.getByRole("button",{name:"Sembunyikan menu"}).click();
 assert.equal(await page.locator("body").evaluate(e=>e.classList.contains("ss-nav-collapsed")),true);
 assert.ok(await logo.isVisible());
 await page.getByRole("button",{name:"Tampilkan menu"}).click();
 await page.setViewportSize({width:390,height:844});
 await page.getByRole("button",{name:"Tampilkan menu"}).waitFor();
 assert.equal(await page.locator("#ss-navigation").isVisible(),false);
 await page.getByRole("button",{name:"Tampilkan menu"}).click();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Dashboard mobile overflow");
 assert.ok(await logo.isVisible());
 assert.ok(await page.getByRole("link",{name:"Keluar",exact:true}).isVisible());
 await page.getByRole("button",{name:"Sembunyikan menu"}).click();assert.equal(await page.locator("#ss-navigation").isVisible(),false);
 await page.getByRole("button",{name:"Tampilkan menu"}).click();assert.equal(await page.locator("#ss-navigation").isVisible(),true);
 await page.route(origin+"/cdn-cgi/access/logout",route=>route.fulfill({status:200,contentType:"text/html",body:"<h1>Sesi keluar (fixture)</h1>"}));
 await page.getByRole("link",{name:"Keluar",exact:true}).click();await page.getByRole("heading",{name:"Sesi keluar (fixture)"}).waitFor();
 await page.unroute(origin+"/cdn-cgi/access/logout");
 await page.setViewportSize({width:1600,height:1000});
 await page.goto(origin+"/admin/cms");
 await page.locator(".dash-tile-main").filter({hasText:"Halaman website"}).click();

 await page.locator("input[name=title]").fill("visual test");
 assert.equal(await page.locator("input[name=slug]").inputValue(),"visual-test");
 await page.getByRole("button",{name:"Buat halaman"}).click();
 const frame=page.frameLocator("#studio-preview");
 await frame.getByRole("heading",{name:"visual test",exact:true}).waitFor({timeout:12000});
 // Simplified editor uses the actual canvas and a visual picker without losing
 // the original form/preview and advanced editing operations.
 assert.ok(await page.locator(".studio").evaluate(e=>e.classList.contains("studio-simple")));
 await page.locator('[data-select-node="hero"]').click();
 await page.locator('[data-inspector="hero"] [data-vm-open]').click();
 await page.locator('[data-vm-search]').fill("solusi.jpeg");
 await page.locator('[data-vm-path="/solusi.jpeg"]').click();
 await page.getByRole("button",{name:"Gunakan gambar",exact:true}).click();
 assert.equal(await page.locator('[name="hero_image"]').inputValue(),"/solusi.jpeg");
 await frame.locator('img[src="https://www.solusi-sertifikat.com/solusi.jpeg"]').waitFor({state:"attached"});
 await page.locator('[data-inspector="hero"] [data-vm-clear]').click();
 assert.equal(await page.locator('[name="hero_image"]').inputValue(),"");
 await page.locator('[data-select-node="page"]').click();
 await page.getByRole("button",{name:"Editor lanjutan",exact:true}).click();
 assert.equal(await page.locator(".studio").evaluate(e=>e.classList.contains("studio-simple")),false);
 console.log("Simple page editor: media gallery search, selected image, real preview, clear and advanced mode passed.");

 await page.getByRole("button",{name:"Fokus kanvas",exact:true}).click();assert.equal(await page.locator('.studio-layers').isVisible(),false);await page.locator('[data-cms-sidebar]').waitFor();await page.getByRole("button",{name:"Tampilkan layer",exact:true}).click();assert.equal(await page.locator('.studio-layers').isVisible(),true);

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
 // Exercise the new free canvas on a separate, isolated fixture page.
 await page.goto(origin+"/admin/cms/builder");
 await page.locator("input[name=slug]").fill("canvas-test");
 await page.getByRole("button",{name:"Buat halaman"}).click();
 await frame.getByRole("heading",{name:"canvas test",exact:true}).waitFor();
 await page.locator("#component-type").selectOption("canvas");
 await page.locator("#add-block").click();
 const editor=page.locator('[data-block]:not([hidden]) [data-canvas-editor]');
 const readCanvas=async()=>JSON.parse(await page.locator('input[name="block0_canvas"]').inputValue());
 await editor.locator('[data-canvas-add-type]').selectOption("group");
 await editor.locator('[data-canvas-add]').click();
 const group=(await readCanvas()).nodes[0];
 await editor.locator('[data-canvas-add-type]').selectOption("text");
 await editor.locator('[data-canvas-add]').click();
 const child=(await readCanvas()).nodes[1];assert.equal(child.parent,group.id);
 await editor.locator('[data-canvas-text]').fill("Layer anak visual");
 const childLocator=frame.locator('[data-canvas-node="'+child.id+'"]');
 await childLocator.getByText("Layer anak visual",{exact:true}).waitFor();
 assert.equal(await childLocator.evaluate(el=>el.parentElement.closest('[data-canvas-node]').dataset.canvasNode),group.id);
 await childLocator.scrollIntoViewIfNeeded();
 let bounds=await childLocator.boundingBox();
 assert.ok(bounds&&bounds.width>15&&bounds.height>10);
 await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
 await page.mouse.down();await page.mouse.move(bounds.x+bounds.width/2+24,bounds.y+bounds.height/2+14,{steps:8});await page.mouse.up();
 assert.ok((await readCanvas()).nodes[1].desktop.x>child.desktop.x,"direct drag must update model");
 const dragged=(await readCanvas()).nodes[1].desktop;
 await childLocator.evaluate(el=>{if(parseFloat(el.style.getPropertyValue('--x-d'))<=5)throw Error("Drag not visible")});
 // Wait for the refreshed iframe and use its actual resize handle.
 await page.waitForTimeout(850);
 await childLocator.scrollIntoViewIfNeeded();
 const handle=childLocator.locator(':scope > [data-canvas-resize]');
 await handle.waitFor({state:"visible"});
 bounds=await handle.boundingBox();
 await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
 await page.mouse.down();await page.mouse.move(bounds.x+bounds.width/2+14,bounds.y+bounds.height/2+8,{steps:8});await page.mouse.up();
 assert.ok((await readCanvas()).nodes[1].desktop.w>dragged.w,"direct resize must update model");
 await page.getByRole("button",{name:"Ponsel",exact:true}).click();
 const mobileWidth=editor.locator('[data-canvas-rect="w"]');
 await mobileWidth.fill("75");await mobileWidth.press("Tab");
 const mobile=(await readCanvas()).nodes[1];
 assert.equal(mobile.phone.w,75);assert.notEqual(mobile.desktop.w,75);
 await editor.getByRole("button",{name:"Pop",exact:true}).click();
 assert.equal((await readCanvas()).nodes[1].motion.frames.length,3);
 await editor.locator('[data-canvas-keyframe]').click();
 assert.equal((await readCanvas()).nodes[1].motion.frames.length,4);
 await editor.locator('[data-canvas-trigger]').selectOption("scroll");
 await frame.locator('[data-canvas-node="'+child.id+'"][data-trigger="scroll"]').waitFor();
 await editor.locator('[data-canvas-play]').click();
 await childLocator.evaluate(el=>{const name=getComputedStyle(el.querySelector(':scope > .free-motion')).animationName;if(!name.startsWith("motion-"))throw Error("Animation was not played")});
 await editor.locator('[data-canvas-parent]').selectOption("");
 assert.equal((await readCanvas()).nodes[1].parent,"");
 await editor.locator('[data-canvas-parent]').selectOption(group.id);
 assert.equal((await readCanvas()).nodes[1].parent,group.id);
 await page.getByRole("button",{name:"Simpan draft"}).first().click();
 await page.getByText("Draft tersimpan",{exact:true}).waitFor();
 let canvasRecord=db.prepare("SELECT draft_json,published_json FROM cms_builder_items WHERE key='page:canvas-test'").get();
 assert.equal(canvasRecord.published_json,null);
 const savedCanvas=JSON.parse(canvasRecord.draft_json).blocks[0].canvas;
 assert.equal(savedCanvas.nodes[1].parent,group.id);assert.equal(savedCanvas.nodes[1].phone.w,75);assert.equal(savedCanvas.nodes[1].motion.frames.length,4);
 page.once("dialog",dialog=>dialog.accept());await page.getByRole("button",{name:"Terbitkan",exact:true}).click();
 await page.getByText("Halaman diterbitkan",{exact:true}).waitFor();
 canvasRecord=db.prepare("SELECT draft_json,published_json FROM cms_builder_items WHERE key='page:canvas-test'").get();
 assert.deepEqual(JSON.parse(canvasRecord.published_json).blocks[0].canvas,savedCanvas);
 assert.equal(canvasRecord.draft_json,null);
 console.log("Free canvas: groups, nested content, direct drag/resize, mobile overrides, keyframes, playback, reparenting, draft and publish passed");
 // Advanced authoring checks: actual browser CSS, timeline, tokens, reusable variants, D1 bindings and public interactivity.
 console.log("Advanced studio: testing bindings and timeline");
 await page.locator('[data-select-node="block-0"]').click();
 await editor.locator('[data-layer-id="'+child.id+'"]').click();
 await editor.locator('[data-bind-text]').selectOption("page.title");
 await editor.locator('[data-token-color]').selectOption("accent");
 await childLocator.getByText("canvas test",{exact:true}).waitFor();
 const scrub=editor.locator('[data-timeline-scrub]');
 await scrub.scrollIntoViewIfNeeded();await scrub.evaluate(el=>{el.value="250";el.dispatchEvent(new Event("input",{bubbles:true}))});
 await childLocator.evaluate(el=>{const animations=el.querySelector(':scope > .free-motion').getAnimations();if(!animations.length||Math.abs(Number(animations[0].currentTime)-250)>20)throw Error("Timeline scrub did not seek the animation")});
 await editor.locator('[data-timeline-reset]').click();
 const marker=editor.locator('[data-timeline-marker="50"]').first();
 await marker.scrollIntoViewIfNeeded();
 const markBox=await marker.boundingBox();
 const trackBox=await marker.locator('..').boundingBox();
 assert.ok(markBox&&trackBox&&trackBox.width>20);
 await page.mouse.move(markBox.x+markBox.width/2,markBox.y+markBox.height/2);
 await page.mouse.down();await page.mouse.move(markBox.x+markBox.width/2-trackBox.width*.15,markBox.y+markBox.height/2,{steps:6});await page.mouse.up();
 assert.ok((await readCanvas()).nodes.find(n=>n.id===child.id).motion.frames.some(f=>f.at>0&&f.at<50),"Marker drag did not change keyframe time");
 await editor.locator('[data-canvas-root]').click();
 await editor.locator('[data-layout-editor="root"] [data-layout-mode]').selectOption("grid");
 await frame.locator('.free-canvas').evaluate(el=>{if(getComputedStyle(el).display!=="grid")throw Error("Expected grid layout")}).catch(async()=>{await page.waitForTimeout(900);await frame.locator('.free-canvas').evaluate(el=>{if(getComputedStyle(el).display!=="grid")throw Error("Expected grid layout")})});
 await editor.getByText("Breakpoint kustom",{exact:true}).click();
 await editor.locator('[data-breakpoint-phone]').fill("350");await editor.locator('[data-breakpoint-phone]').press("Tab");
 await page.getByRole("button",{name:"Ponsel",exact:true}).click();
 assert.equal(await page.locator("#studio-preview").evaluate(el=>el.style.width),"350px");
 await editor.locator('[data-layout-editor="root"] [data-layout-mode]').selectOption("column");
 await page.waitForTimeout(800);
 await frame.locator('.free-canvas').evaluate(el=>{const css=getComputedStyle(el);if(css.display!=="flex"||css.flexDirection!=="column")throw Error("Wrong phone flex layout")});
 await page.getByRole("button",{name:"Desktop",exact:true}).click();
 await editor.locator('[data-canvas-add-type]').selectOption("button");await editor.locator('[data-canvas-add]').click();
 const source=(await readCanvas()).nodes.at(-1);
 await editor.locator('[data-canvas-text]').fill("Tukar panel");
 await editor.locator('[data-interaction-event-field]').selectOption("click");
 await editor.locator('[data-interaction-target-field]').selectOption(child.id);
 await editor.locator('[data-interaction-action-field]').selectOption("toggle");
 await frame.locator('[data-canvas-node="'+source.id+'"][data-interaction-target="'+child.id+'"]').waitFor();
 await editor.locator('[data-interaction-test]').click();assert.equal(await childLocator.evaluate(el=>el.hidden),true);
 await editor.locator('[data-interaction-test]').click();assert.equal(await childLocator.evaluate(el=>el.hidden),false);
 await editor.locator('[data-layer-id="'+group.id+'"]').click();
 await editor.locator('[data-copy-symbol]').click();
 page.once("dialog",dialog=>dialog.accept());await page.getByRole("button",{name:"Terbitkan",exact:true}).click();
 await page.getByText("Halaman diterbitkan",{exact:true}).waitFor();
 await page.goto(origin+"/halaman/canvas-test/");
 const publicChild=page.locator('[data-node-key="'+child.id+'"]');
 await page.getByRole("button",{name:"Tukar panel",exact:true}).click();assert.equal(await publicChild.evaluate(el=>el.hidden),true);
 await page.getByRole("button",{name:"Tukar panel",exact:true}).click();assert.equal(await publicChild.evaluate(el=>el.hidden),false);
 console.log("Advanced studio: timeline, layout and interaction passed");
 // Import the copied group into the published global library, make a second variant, and set a design token.
 await page.goto(origin+"/admin/cms/builder/edit?key=site&section=symbols");
 await page.locator('[data-symbol-import]').click();
 const readSymbols=async()=>JSON.parse(await page.locator('input[name="site_symbols"]').inputValue());
 let symbol=(await readSymbols())[0];
 assert.equal(symbol.variants[0].nodes.length,2);
 await page.locator('[data-symbol-duplicate]').click();
 await page.locator('[data-variant-name]').fill("Varian B");
 symbol=(await readSymbols())[0];assert.equal(symbol.variants.length,2);assert.equal(symbol.variants[1].name,"Varian B");
 await page.locator('[data-symbol-preview]').click();
 await frame.locator('.free-canvas').waitFor();
 const variantEditor=page.locator('[data-variant-canvas] [data-canvas-editor]');
 await variantEditor.locator('[data-layer-id="'+child.id+'"]').click();
 await variantEditor.locator('[data-bind-text]').selectOption("");
 await variantEditor.locator('[data-canvas-text]').fill("Varian B visual");
 await frame.locator('[data-canvas-node="'+child.id+'"]').getByText("Varian B visual",{exact:true}).waitFor();
 const variantChild=frame.locator('[data-canvas-node="'+child.id+'"]');
 await variantChild.scrollIntoViewIfNeeded();
 const vb=await variantChild.boundingBox();const oldVariantX=(await readSymbols())[0].variants[1].nodes.find(n=>n.id===child.id).desktop.x;
 await page.mouse.move(vb.x+vb.width/2,vb.y+vb.height/2);await page.mouse.down();await page.mouse.move(vb.x+vb.width/2+15,vb.y+vb.height/2,{steps:5});await page.mouse.up();
 assert.ok((await readSymbols())[0].variants[1].nodes.find(n=>n.id===child.id).desktop.x>oldVariantX,"Variant drag must update global data");

 await page.locator('[data-select-node="tokens"]').click();
 await page.locator('input[name="token_accent"]').fill("#aa2244");
 page.once("dialog",dialog=>dialog.accept());await page.getByRole("button",{name:"Terbitkan",exact:true}).click();
 await page.getByText("Halaman diterbitkan",{exact:true}).waitFor();
 const globalSite=JSON.parse(db.prepare("SELECT published_json FROM cms_builder_items WHERE key='site'").get().published_json);
 assert.equal(globalSite.symbols[0].variants.length,2);assert.equal(globalSite.tokens.accent,"#aa2244");
 assert.deepEqual(globalSite.overrides,{identity:false,menu:false,footer:false},"Publishing design tokens and symbols must not replace the old header/footer");
 await page.goto(origin+"/admin/cms/builder/edit?key=site&section=menu#site-menu");
 await page.locator('[data-nav-list="menu"] > .nav-edit-item').first().waitFor();
 assert.equal(await page.locator('[data-nav-list="menu"] > .nav-edit-item').count(),8);
 assert.equal(await page.locator('[data-nav-list="menu"] > .nav-edit-item > .nav-edit-inputs:visible').count(),0);
 assert.ok(await page.locator("#studio-nav-destinations option").count()>10);
 assert.equal(await page.locator('input[name="site_menu_json"]').evaluate(el=>JSON.parse(el.value)[1].children.length),8);
 assert.equal(await page.locator('[data-inspector="footer"]').isVisible(),false);
 assert.equal(await page.locator('[data-inspector="menu"]').isVisible(),true);
 assert.equal(new URL(page.url()).hash,"");
 const menuList=page.locator('[data-nav-list="menu"]');
 await page.locator('[data-nav-add="menu"]').click();
 const newMenu=menuList.locator(':scope > .nav-edit-item').last();
 await newMenu.locator('[data-nav-field="label"]').first().fill("Tentang perusahaan");
 await newMenu.locator('[data-nav-field="href"]').first().fill("/tentang-kami");
 await frame.getByRole("link",{name:"Tentang perusahaan",exact:true}).waitFor();
 await newMenu.getByRole("button",{name:/Naikkan/}).first().click();
 assert.equal(await page.locator('input[name="site_menu_json"]').evaluate(el=>JSON.parse(el.value)[7].label),"Tentang perusahaan");
 await page.getByRole("button",{name:"Urungkan",exact:true}).click();
 assert.equal(await page.locator('input[name="site_menu_json"]').evaluate(el=>JSON.parse(el.value).at(-1).label),"Tentang perusahaan");
 await page.locator('[data-select-node="footer"]').click();
 assert.equal(await page.locator('[data-inspector="footer"]').isVisible(),true);
 assert.equal(await page.locator('[data-inspector="menu"]').isVisible(),false);
 await page.locator('[data-select-node="menu"]').click();
 await page.getByRole("button",{name:"Simpan draft",exact:true}).click();
 await page.getByText("Draft tersimpan",{exact:true}).waitFor();
 assert.equal(new URL(page.url()).searchParams.get("section"),"menu");
 const publishedDesign=await (await fetch(origin+"/_ss/design")).json();
 assert.equal(publishedDesign.site.overrides.menu,false,"Draft must not modify published layout");
 page.once("dialog",dialog=>dialog.accept());await page.getByRole("button",{name:"Terbitkan",exact:true}).click();
 await page.getByText("Halaman diterbitkan",{exact:true}).waitFor();
 const activeDesign=await (await fetch(origin+"/_ss/design")).json();
 assert.deepEqual(activeDesign.site.overrides,{identity:false,menu:true,footer:false});
 assert.equal(activeDesign.site.menu.at(-1).label,"Tentang perusahaan");
 console.log("Global site settings: existing navigation, safe overrides, correct panel, dynamic links, preview, undo, draft isolation and publish passed");

 // The original homepage banner is editable without activating a replacement page.
 await page.route("https://www.solusi-sertifikat.com/neo.png",route=>route.fulfill({status:200,contentType:"image/png",body:testPNG}));
 await page.route("https://www.solusi-sertifikat.com/logo-ss-long.png",route=>route.fulfill({status:200,contentType:"image/png",body:testPNG}));
 await page.route("https://www.solusi-sertifikat.com/solusi.jpeg",route=>route.fulfill({status:200,contentType:"image/png",body:testPNG}));
 await page.goto(origin+"/admin/cms/builder/edit?key=site&section=hero");
 assert.equal(await page.locator('[data-hero-preview="desktop"]').getAttribute("src"),"https://www.solusi-sertifikat.com/neo.png");
 await page.locator('[data-change-image="hero_image"]').click();
 await page.locator('#hero-search').fill("solusi.jpeg");
 await page.locator('[data-media="/solusi.jpeg"]').click();
 await page.getByRole("button",{name:"Gunakan gambar",exact:true}).click();
 assert.equal(await page.locator('[data-hero-preview="desktop"]').getAttribute("src"),"https://www.solusi-sertifikat.com/solusi.jpeg");
 await page.getByRole("button",{name:"Simpan draf",exact:true}).click();
 await page.getByText("Draf banner tersimpan",{exact:true}).waitFor();
 assert.notEqual((await (await fetch(origin+"/_ss/design")).json()).site.hero.image,"/solusi.jpeg");
 await page.locator('[data-change-image="hero_image"]').click();
 await page.getByRole("button",{name:"Unggah gambar",exact:true}).click();
 await page.locator('#hero-file').setInputFiles({name:"fixture-hero.png",mimeType:"image/png",buffer:testPNG});
 await page.locator('#hero-public').check();
 await page.getByRole("button",{name:"Unggah & gunakan gambar",exact:true}).click();
 await page.locator('#hero-media').waitFor({state:"hidden"});
 const uploadedHero=await page.locator('[name="hero_image"]').inputValue();
 assert.match(uploadedHero,/^\/cms-media\//);
 assert.equal(db.prepare("SELECT state FROM cms_builder_media WHERE label='fixture-hero.png'").get().state,"published");
 await page.getByRole("button",{name:"Terbitkan",exact:true}).click();
 await page.getByText("Banner berhasil diterbitkan",{exact:true}).waitFor();
 assert.equal((await (await fetch(origin+"/_ss/design")).json()).site.hero.image,uploadedHero);
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Simple hero mobile overflow");
 await page.setViewportSize({width:1600,height:1000});
 await page.locator('[data-reset-image="hero_image"]').click();
 await page.getByRole("button",{name:"Terbitkan",exact:true}).click();
 await page.getByText("Banner berhasil diterbitkan",{exact:true}).waitFor();
 console.log("Simple hero editor: current image, library search, inline upload, draft, publish, and mobile passed.");
 await page.goto(origin+"/admin/cms/builder/edit?key=site&section=hero&advanced=1");
 await frame.locator("[data-home-hero] .ss-home-hero-image").waitFor();
 assert.equal(await frame.locator(".ss-home-hero-image").getAttribute("src"),"https://www.solusi-sertifikat.com/neo.png");
 await page.locator('select[name="hero_mode"]').selectOption("overlay");
 await page.locator('select[name="hero_image"]').selectOption("/logo-ss-long.png");
 await page.locator('select[name="hero_mobile_image"]').selectOption("/neo.png");
 await page.locator('[name="hero_title"]').fill("Hero editable fixture");
 await page.locator('[name="hero_text"]').fill("Deskripsi dari CMS");
 await page.locator('[name="hero_button_label"]').fill("Daftar sekarang");
 await page.locator('[name="hero_button_href"]').fill("/pendaftaran");
 await frame.locator("[data-home-hero]").getByRole("heading",{name:"Hero editable fixture"}).waitFor();
 assert.equal(await frame.locator(".ss-home-hero-image").getAttribute("src"),"https://www.solusi-sertifikat.com/logo-ss-long.png");
 await page.locator('[data-device="phone"]').click();
 await frame.locator(".ss-home-hero-picture source").waitFor({state:"attached"});
 assert.equal(await frame.locator(".ss-home-hero-picture source").getAttribute("srcset"),"https://www.solusi-sertifikat.com/neo.png");
 await page.getByRole("button",{name:"Simpan draft",exact:true}).click();
 await page.getByText("Draft tersimpan",{exact:true}).waitFor();
 assert.notEqual((await (await fetch(origin+"/_ss/design")).json()).site.hero.title,"Hero editable fixture");
 page.once("dialog",dialog=>dialog.accept());await page.getByRole("button",{name:"Terbitkan",exact:true}).click();
 await page.getByText("Halaman diterbitkan",{exact:true}).waitFor();
 const publishedHero=(await (await fetch(origin+"/_ss/design")).json()).site;
 assert.equal(publishedHero.hero.title,"Hero editable fixture");assert.equal(publishedHero.hero.mobile.image,"/neo.png");assert.equal(publishedHero.homeSlug,"");
 assert.deepEqual(publishedHero.overrides,{identity:false,menu:true,footer:false});
 console.log("Original homepage hero: real full-width preview, desktop/mobile settings, draft isolation and publication passed.");

 // Insert an instance on a different page. Ensure only published articles appear in dynamic collection.
 const articleFixture=(title,slug)=>JSON.stringify({title,route:"/berita/"+slug,description:"Ringkasan "+title,article:{date:"2026-12-01",category:"Berita"},hero:{},blocks:[]});
 db.prepare("INSERT INTO cms_builder_items(key,kind,published_json,updated_at) VALUES('page:news-public','page',?,1)").run(articleFixture("Berita publik fixture","news-public"));
 db.prepare("INSERT INTO cms_builder_items(key,kind,draft_json,updated_at) VALUES('page:news-private','page',?,1)").run(articleFixture("Berita rahasia fixture","news-private"));
 await page.goto(origin+"/admin/cms/builder");await page.locator('input[name=slug]').fill("instance-test");await page.getByRole("button",{name:"Buat halaman"}).click();
 await frame.getByRole("heading",{name:"instance test",exact:true}).waitFor();
 await page.locator("#component-type").selectOption("canvas");await page.locator("#add-block").click();
 await editor.getByText("Komponen reusable",{exact:true}).click();
 await editor.locator('[data-insert-symbol]').selectOption(symbol.id+":"+symbol.variants[1].id);
 await editor.locator('[data-insert-symbol-btn]').click();
 const instance=(await readCanvas()).nodes[0];assert.equal(instance.type,"instance");assert.equal(instance.variant,symbol.variants[1].id);
 await frame.locator('[data-node-key="'+instance.id+'-'+child.id+'"]').getByText("Varian B visual",{exact:true}).waitFor();
 await frame.locator('[data-node-key="'+instance.id+'-'+child.id+'"] > .free-motion > .free-inner').evaluate(el=>{if(getComputedStyle(el).color!=="rgb(170, 34, 68)")throw Error("Global token was not applied")});
 await editor.locator('[data-instance-variant]').selectOption(symbol.variants[0].id);assert.equal((await readCanvas()).nodes[0].variant,symbol.variants[0].id);
 await editor.locator('[data-canvas-root]').click();
 await editor.locator('[data-canvas-add-type]').selectOption("collection");await editor.locator('[data-canvas-add]').click();
 await editor.locator('[data-collection-limit]').fill("1");await editor.locator('[data-collection-limit]').press("Tab");
 await frame.locator('.free-collection').getByText("Berita publik fixture",{exact:true}).waitFor();
 assert.equal(await frame.getByText("Berita rahasia fixture",{exact:true}).count(),0);
 db.prepare("INSERT INTO cms_documents(id,type,published_json,updated_at) VALUES('service-fixture','layanan',?,1)").run(JSON.stringify({title:"Layanan fixture",slug:{current:"layanan-fixture"},shortDesc:"Layanan konstruksi"}));
 // Refresh editor to get the published record selector catalog. Existing page state is saved first.
 await editor.locator('[data-collection-source]').selectOption("services");
 await editor.locator('[data-collection-search]').fill("konstruksi");
 await frame.locator('.free-collection').getByText("Layanan fixture",{exact:true}).waitFor();
 await editor.locator('[data-collection-source]').selectOption("news");
 await editor.locator('[data-collection-search]').fill("");
 await frame.locator('.free-collection').getByText("Berita publik fixture",{exact:true}).waitFor();

 page.once("dialog",dialog=>dialog.accept());await page.getByRole("button",{name:"Terbitkan",exact:true}).click();
 await page.getByText("Halaman diterbitkan",{exact:true}).waitFor();
 await page.goto(origin+"/halaman/instance-test/");
 await page.locator('.free-collection').getByText("Berita publik fixture",{exact:true}).waitFor();
 assert.equal(await page.getByText("Berita rahasia fixture",{exact:true}).count(),0);
 await page.goto(origin+"/admin/cms/builder");
 console.log("Visual variant editor and CMS service collection passed");
 console.log("Advanced studio: animation timeline seek and draggable keyframe, grid/flex and custom breakpoint, global token, cross-page reusable variants, public CMS binding/collection and public click interaction passed");
 const sidebar=page.locator("[data-cms-sidebar]");
 const allLinks=await sidebar.locator("a").evaluateAll(links=>links.map(a=>a.getAttribute("href")));
 for(const name of ["Dashboard","Artikel & berita","Halaman & Site Builder","Pustaka media","Menu & navigasi","Desain & pengaturan","Footer","Statistik","Arsip migrasi","Artikel & berita"]){
  const target=sidebar.getByRole("link",{name,exact:true,includeHidden:true}),group=target.locator("xpath=ancestor::details");
  if(await group.count()&&!(await group.evaluate(el=>el.open)))await group.locator("summary").click();
  await target.click();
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
 await page.locator('#article-image-controls [data-vm-open]').click();
 await page.locator('[data-vm-search]').fill("Logo Solusi");
 await page.locator('[data-vm-path="/logo-ss-long.png"]').click();
 await page.getByRole("button",{name:"Gunakan gambar",exact:true}).click();
 assert.equal(await page.locator("#article-inline-image").inputValue(),"/logo-ss-long.png");
 await page.locator('#article-live-status').filter({hasText:'Pratinjau langsung · belum terbit'}).waitFor();
 await page.locator("#article-inline-alt").fill("Logo ilustrasi");
 await page.getByRole("button",{name:"Sisipkan gambar",exact:true}).click();
 await articleBody.getByRole("img",{name:"Logo ilustrasi",exact:true}).waitFor();
 await page.locator('[data-image-upload="cover"]').setInputFiles({name:"sampul.png",mimeType:"image/png",buffer:testPNG});
 await page.locator('[data-image-upload="cover"]').locator('..').locator('..').locator('[data-upload-status]').getByText(/Gambar terpilih/).waitFor();
 const coverPath=await page.locator('select[name="cover"]').inputValue();
 assert.match(coverPath,/^\/cms-media\//);
 await page.getByRole("button",{name:"+ Gambar",exact:true}).click();
 await page.locator('[data-image-upload="inline"]').setInputFiles({name:"isi.png",mimeType:"image/png",buffer:testPNG});
 await page.locator('[data-image-upload="inline"]').locator('..').locator('..').locator('[data-upload-status]').getByText(/Tersimpan privat/).waitFor();
 const inlinePath=await page.locator('#article-inline-image').inputValue();assert.match(inlinePath,/^\/cms-media\//);
 await page.locator("#article-inline-alt").fill("Gambar komputer");
 await page.getByRole("button",{name:"Sisipkan gambar",exact:true}).click();
 const uploaded=articleBody.getByRole("img",{name:"Gambar komputer",exact:true});
 await uploaded.waitFor();await uploaded.evaluate(async el=>{await el.decode();if(!el.naturalWidth)throw Error("Uploaded image unavailable")});
 assert.equal((await fetch(origin+inlinePath)).status,404);
 assert.equal((await fetch(origin+coverPath)).status,404);

 await page.getByRole("button",{name:"Pratinjau",exact:true}).click();
 const articleFrame=page.frameLocator("#article-preview");
 await articleFrame.getByRole("heading",{name:"Artikel browser",exact:true}).waitFor();
 await articleFrame.locator("strong").getByText("Isi artikel",{exact:true}).waitFor();
 await articleFrame.getByRole("img",{name:"Gambar komputer",exact:true}).evaluate(async el=>{await el.decode();if(!el.naturalWidth)throw Error("Private image missing in preview")});
 assert.equal(await page.locator("#article-preview").getAttribute("sandbox"),"allow-same-origin");
 await page.getByRole("button",{name:"Simpan draft",exact:true}).click();
 await page.getByText("Draft berhasil disimpan.",{exact:true}).waitFor();
 const articleRow=db.prepare("SELECT key,draft_json,published_json FROM cms_builder_items WHERE json_extract(draft_json,'$.route')='/berita/artikel-browser'").get();
 const savedArticle=JSON.parse(articleRow.draft_json).article;
 assert.equal(savedArticle.body,"Isi artikel");
 assert.ok(savedArticle.rich.some(b=>b.runs?.some(r=>r.text==="Isi artikel"&&r.marks?.includes("bold"))));
 assert.ok(savedArticle.rich.some(b=>b.type==="image"&&b.image==="/logo-ss-long.png"&&b.alt==="Logo ilustrasi"));
 assert.equal(articleRow.published_json,null);
 assert.equal(JSON.parse(articleRow.draft_json).hero.image,coverPath);
 assert.ok(savedArticle.rich.some(b=>b.image===inlinePath));
 assert.equal(db.prepare("SELECT COUNT(*) n FROM cms_builder_media WHERE state='ready'").get().n,2);
 assert.equal((await fetch(origin+inlinePath)).status,404);
 page.once("dialog",dialog=>dialog.accept());
 await page.getByRole("button",{name:"Terbitkan",exact:true}).click();
 await page.getByText("Artikel berhasil diterbitkan.",{exact:true}).waitFor();
 const articlePublished=db.prepare("SELECT draft_json,published_json FROM cms_builder_items WHERE key=?").get(articleRow.key);
 assert.deepEqual(JSON.parse(articlePublished.published_json).article.rich,savedArticle.rich);
 assert.equal(articlePublished.draft_json,null);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM cms_builder_media WHERE state='published'").get().n,3);
 assert.equal((await fetch(origin+inlinePath)).status,200);assert.equal((await fetch(origin+coverPath)).status,200);
 console.log("Article computer upload: cover and inline images, actual preview, private draft, atomic publish and public R2 serving passed");
 await page.setViewportSize({width:390,height:844});
 await page.getByRole("button",{name:"Tampilkan menu"}).click();
 await sidebar.waitFor();
 await sidebar.getByRole("link",{name:"Dashboard",exact:true}).click();
 await page.getByRole("heading",{name:"Dashboard",exact:true}).waitFor();
 // Exercise the real registration Worker with a fresh private SQLite/R2 fixture.
 db.exec(readFileSync(new URL("../registration/migrations/0001_registration.sql",import.meta.url),"utf8"));
 db.exec(readFileSync(new URL("../registration/migrations/0002_program_status.sql",import.meta.url),"utf8"));
 db.exec(readFileSync(new URL("../registration/migrations/0003_registration_notifications.sql",import.meta.url),"utf8"));
 db.exec(readFileSync(new URL("../registration/migrations/0004_registration_editor.sql",import.meta.url),"utf8"));
 db.exec(readFileSync(new URL("../registration/migrations/0005_registration_examples.sql",import.meta.url),"utf8"));
 db.exec("UPDATE registration_program_status SET paused=0 WHERE program<>'Petugas P3K'");
 const privateFiles=new Map();
 registrationEnv={PUBLIC_HOST:"registration.test",DB:env.CMS_DB,CMS_DB:env.CMS_DB,CMS_MEDIA:mediaStore,FILES:{
   async put(key,stream){privateFiles.set(key,new Uint8Array(await new Response(stream).arrayBuffer()));},
   async delete(keys){for(const k of keys)privateFiles.delete(k);}
 },REGISTRATION_ENABLED:"true",TURNSTILE_SECRET_KEY:"fixture",TURNSTILE_SITE_KEY:"fixture",ACCESS_ISSUER:"https://fixture.invalid",ACCESS_AUD:"fixture",ADMIN_EMAILS:"test@example.test"};
 await page.route("https://www.solusi-sertifikat.com/**",route=>route.fulfill({status:200,contentType:"image/png",body:testPNG}));
 await page.route(origin+"/registration-fixture**", async route=>{
   const query=new URL(route.request().url()).search;
   db.exec("UPDATE registration_guard SET manual_pause="+(new URLSearchParams(query).get("fixtureOpen")==="1"?0:1));
   const out=await registrationWorker.fetch(new Request("https://registration.test/pendaftaran"+query),registrationEnv);
   await route.fulfill({status:out.status,headers:Object.fromEntries(out.headers),body:await out.text()});
 });
 // Only the browser fixture receives a synthetic verification script and response.
 // No production data, network verification, or live R2 objects are touched.
 await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js",route=>route.fulfill({
   status:200,contentType:"application/javascript",
   body:'(()=>{const add=()=>{const field=document.createElement("input");field.type="hidden";field.name="cf-turnstile-response";field.value="fixture-token";document.querySelector(".cf-turnstile").appendChild(field)};if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",add);else add();window.turnstile={reset(){}}})();'
 }));
 const programName=code=>"Pengawas Operasional "+({POP:"Pertama",POM:"Madya",POU:"Utama"}[code])+" ("+code+")";
 const fileCount={POP:17,POM:18,POU:16};
 await page.goto(origin+"/registration-fixture?program="+encodeURIComponent(programName("POP")));
 const program=page.getByRole("combobox",{name:"Skema dan program"});
 const upload=page.locator(".upload-panel:visible");
 for(const code of ["POP","POM","POU"]){
   await program.selectOption(programName(code));
   const panel=page.locator(".requirement-panel:visible");
   assert.equal(await panel.count(),1);
   assert.ok(await panel.getByRole("heading",{name:"Persyaratan pendaftaran dan portofolio "+code,exact:true}).isVisible());
   assert.equal(await panel.locator(".portfolio-list li").count(),8);
   assert.equal(await panel.getByText("Jika bekerja di bidang smelter/industri",{exact:false}).count(),code==="POP"?1:0);
   assert.equal(await upload.count(),1);
   assert.equal(await upload.locator('input[type="file"]').count(),fileCount[code]);
   assert.equal(await upload.locator('input[name^="br"]').count(),8);
   assert.equal(await upload.locator('input[name="sertifikatKompetensi"]').count(),code==="POP"?0:1);
   assert.equal(await upload.locator('input[name="skJabatan"]').count(),code==="POU"?0:1);
   assert.equal(await upload.locator('input[name="ijazah"]').count(),code==="POU"?0:1);
   assert.equal(await page.locator("#supervisor-field").isVisible(),code!=="POU");
   assert.ok(await page.locator("input[name=nama]").isDisabled());
   assert.ok(await panel.evaluate(p=>p.getBoundingClientRect().bottom<document.querySelector("#personal").getBoundingClientRect().top));
 }
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Registration mobile overflow");
 await page.goto(origin+"/registration-fixture?fixtureOpen=1&program="+encodeURIComponent(programName("POP")));
 const pdf={name:"fixture.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-")};
 const jpg={name:"fixture.jpg",mimeType:"image/jpeg",buffer:Buffer.from([255,216,255,0])};
 assert.ok(await page.locator("input[name=nama]").isEnabled());
 assert.ok(await page.locator(".site-header").isVisible());
 assert.ok(await page.locator(".site-footer").getByRole("heading",{name:"Statistik Pengunjung"}).isVisible());
 await page.locator(".site-mobile-menu > summary").click();
 assert.ok(await page.locator(".site-mobile-menu nav").isVisible());
 await page.locator(".site-mobile-menu > summary").click();
 await program.selectOption("Petugas P3K");
 assert.ok(await page.locator("input[name=nama]").isDisabled());
 assert.match(await page.locator("#program-status").textContent(),/sedang ditutup/);
 await program.selectOption(programName("POP"));
 assert.ok(await page.locator("input[name=nama]").isEnabled());
 const ktp=upload.locator('.upload-field').filter({has:page.locator('input[name="ekTP"]')});
 await ktp.locator("summary").click();
 assert.ok(await ktp.locator(".sample-expanded").isVisible());
 assert.match(await ktp.locator(".sample-expanded").textContent(),/CONTOH FIKTIF/);
 await ktp.locator('input[type="file"]').setInputFiles({name:"contoh-sintetis.png",mimeType:"image/png",buffer:testPNG});
 assert.ok(await ktp.locator(".file-preview").isVisible());
 await ktp.locator(".preview-image").evaluate(img=>img.decode());
 assert.match(await ktp.locator(".preview-image").getAttribute("src"),/^blob:/);
 await ktp.getByRole("button",{name:"Hapus pilihan"}).click();
 assert.equal(await ktp.locator('input[type="file"]').evaluate(input=>input.files.length),0);
 assert.ok(!(await ktp.locator(".file-preview").isVisible()));
 await upload.locator('input[name="br01"]').setInputFiles(pdf);
 assert.match(await upload.locator(".preview-pdf:visible").getAttribute("href"),/^blob:/);
 assert.match(await page.locator("#upload-progress").textContent(),/1 \/ 17 berkas/);
 await program.selectOption(programName("POM"));
 assert.match(await page.locator("#upload-progress").textContent(),/0 \/ 18 berkas/);
 assert.match(await upload.locator('input[name="sertifikatKompetensi"]').locator("..").textContent(),/POP.*masih aktif/);
 await program.selectOption(programName("POP"));
 assert.equal(await upload.locator('input[name="br01"]').evaluate(input=>input.files.length),0);
 assert.equal(await upload.locator(".file-preview:visible").count(),0);
 await program.selectOption(programName("POU"));
 assert.match(await page.locator("#upload-progress").textContent(),/0 \/ 16 berkas/);
 assert.match(await upload.locator('input[name="sertifikatKompetensi"]').locator("..").textContent(),/POM.*masih aktif/);
 assert.ok(await page.locator('input[name="jumlahBawahan"]').isDisabled());
 assert.equal(await page.locator('.upload-panel[hidden] input:not([disabled])').count(),0);
 // Actual browser form submission with synthetic identity/files, via the Worker API.
 for(const [name,value] of Object.entries({nama:"Peserta Fixture",nik:"0000000000000000",tempatLahir:"Kota Uji",tanggalLahir:"1999-01-01",email:"fixture@example.test",nomorWa:"081234567890"})){
   await page.locator('input[name="'+name+'"]').fill(value);
 }
 for(const input of await upload.locator('input[type="file"]').all()){
   await input.setInputFiles(await input.getAttribute("name")==="pasFoto"?jpg:pdf);
 }
 assert.match(await page.locator("#upload-progress").textContent(),/16 \/ 16 berkas/);
 await page.locator('input[name="consent"]').check();
 await page.getByRole("button",{name:"Kirim Pendaftaran"}).click();
 await page.getByText("Pendaftaran berhasil. Simpan nomor pendaftaran:",{exact:false}).waitFor();
 const submitted=db.prepare("SELECT id,program,status,jumlah_bawahan,reserved_objects FROM registrations").get();
 assert.equal(submitted.program,programName("POU"));
 assert.equal(submitted.status,"submitted");
 assert.equal(submitted.jumlah_bawahan,0);
 assert.equal(submitted.reserved_objects,16);
 assert.equal(privateFiles.size,16);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM registration_files WHERE registration_id=?").get(submitted.id).n,16);
 assert.ok(db.prepare("SELECT label FROM registration_files WHERE registration_id=? AND kind='br08'").get(submitted.id).label.includes("perencanaan standarisasi"));
 console.log("Secure registration: POP/POM/POU upload fields, switching/clearing files, closed guard, mobile, and synthetic POU browser submission to private D1/R2 passed");
 // Verify the organizer's latest K3 requirements with a real synthetic
 // independent-participant submission through the same local Worker.
 await page.goto(origin+"/registration-fixture?fixtureOpen=1&program="+encodeURIComponent("Ahli K3 Umum"));
 assert.equal(await page.locator(".requirement-panel:visible ol li").count(),8);
 const category=page.locator("#company-choice");
 assert.ok(await category.isVisible());
 assert.ok(await page.locator('button[id="submit"]').isDisabled());
 await category.selectOption("yes");
 assert.equal(await upload.locator('input[type="file"]:not([disabled])').count(),6);
 assert.equal(await upload.locator('input[type="file"]:required:not([disabled])').count(),4);
 assert.ok(await upload.locator('input[name="suratKerja"]').isVisible());
 assert.equal(await upload.locator('input[name="suratKerja"]').getAttribute("required"),null);
 assert.equal(await upload.locator('input[name="paktaIntegritas"]').getAttribute("required"),null);
 await category.selectOption("no");
 assert.equal(await upload.locator('input[type="file"]:not([disabled])').count(),6);
 assert.ok(await upload.locator('input[name="suratKerja"]').isVisible());
 assert.equal(await upload.locator('input[name="suratSehat"]').count(),0);
 assert.ok(!(await page.locator("#supervisor-field").isVisible()));
 assert.equal(await upload.locator('input[name^="br"]').count(),0);
 for(const [name,value] of Object.entries({nama:"Peserta K3 Fixture",nik:"0000000000000000",tempatLahir:"Kota Uji",tanggalLahir:"1999-01-01",email:"fixture-k3@example.test",nomorWa:"081234567890"})){
   await page.locator('input[name="'+name+'"]').fill(value);
 }
 await upload.locator('[name="k3Gender"]').selectOption("Laki-laki");
 await upload.locator('[name="k3Education"]').selectOption("D3");
 await upload.locator('[name="k3School"]').fill("Kampus Uji");
 for(const input of await upload.locator('input[type="file"]:required:not([disabled])').all()){
   await input.setInputFiles(await input.getAttribute("name")==="pasFoto"?jpg:pdf);
 }
 assert.match(await page.locator("#upload-progress").textContent(),/4 \/ 4 berkas/);
 await page.locator('input[name="k3Eligibility"]').check();
 await page.locator('input[name="consent"]').check();
 await page.getByRole("button",{name:"Kirim Pendaftaran"}).click();
 await page.getByText("Pendaftaran berhasil. Simpan nomor pendaftaran:",{exact:false}).waitFor();
 const k3Row=db.prepare("SELECT id,status,reserved_objects FROM registrations WHERE program='Ahli K3 Umum'").get();
 assert.equal(k3Row.status,"submitted");assert.equal(k3Row.reserved_objects,4);
 assert.equal(privateFiles.size,20);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM registration_files WHERE registration_id=? AND kind IN ('suratKerja','suratSehat','paktaIntegritas')").get(k3Row.id).n,0);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM registration_extra_values WHERE registration_id=?").get(k3Row.id).n,3);
 console.log("K3 browser: scoped fields, four required uploads, optional employment and integrity documents, organizer-provided health letter, and synthetic submission passed");

 // Client can upload a synthetic sample without code; only publication exposes it.
 await page.goto(origin+"/admin/registration-editor/page");
 await page.locator('#reg-live-status').filter({hasText:'Pratinjau langsung · belum terbit'}).waitFor();
 const titleBefore=await page.locator('input[name="title"]').inputValue();
 await page.locator('input[name="title"]').fill("Judul pratinjau tanpa simpan");
 await page.frameLocator('#reg-live-preview').getByText(/Judul pratinjau tanpa simpan/).waitFor();
 assert.ok(await page.locator('#reg-live-preview').getAttribute('sandbox')==='allow-same-origin');
 await page.goto(origin+"/admin/registration-editor/page");
 assert.equal(await page.locator('input[name="title"]').inputValue(),titleBefore);
 console.log("Registration live form preview uses unsaved validated settings without persisting a draft.");
 const editorUrl=origin+"/admin/registration-editor/programs?program="+encodeURIComponent("Ahli K3 Umum");
 await page.goto(editorUrl);
 const editKtp=page.locator(".reg-edit .item").filter({has:page.locator('input[data-key="id"][value="ekTP"]')});
 await editKtp.locator("[data-example-file]").setInputFiles({name:"synthetic.png",mimeType:"image/png",buffer:testPNG});
 await editKtp.locator("[data-example-confirm]").check();
 await editKtp.getByRole("button",{name:"Unggah gambar contoh"}).click();
 await editKtp.getByText("Gambar berhasil diunggah.",{exact:false}).waitFor();
 const imageRef=await editKtp.locator('input[data-key="exampleImage"]').inputValue();
 assert.match(imageRef,/^[a-f0-9-]+\.jpg$/);
 await editKtp.locator("[data-example-thumb]").evaluate(img=>img.decode());
 assert.equal((await page.request.get(origin+"/registration-example/"+imageRef)).status(),404);
 await page.getByRole("button",{name:"Simpan draf",exact:true}).click();
 await page.waitForURL(editorUrl);
 assert.equal(await editKtp.locator('input[data-key="exampleImage"]').inputValue(),imageRef);
 assert.equal((await page.request.get(origin+"/registration-example/"+imageRef)).status(),404);
 await page.getByRole("button",{name:"Simpan & publikasikan semua draf"}).click();
 await page.waitForURL(editorUrl);
 assert.equal((await page.request.get(origin+"/registration-example/"+imageRef)).status(),200);
 await page.goto(origin+"/registration-fixture?fixtureOpen=1&program="+encodeURIComponent("Ahli K3 Umum"));
 const publicKtp=upload.locator(".upload-field").filter({has:page.locator('input[name="ekTP"]')});
 await publicKtp.locator("summary").click();
 await publicKtp.locator(".sample-expanded .custom-example").evaluate(img=>img.decode());
 assert.equal(await publicKtp.locator(".sample-expanded .custom-example").getAttribute("src"),"/registration-example/"+imageRef);
 await page.goto(editorUrl);
 await editKtp.getByRole("button",{name:"Gunakan contoh default / ilustrasi bawaan"}).click();
 await page.getByRole("button",{name:"Simpan & publikasikan semua draf"}).click();
 await page.waitForURL(editorUrl);
 assert.equal((await page.request.get(origin+"/registration-example/"+imageRef)).status(),404);
 console.log("Client example image: upload, metadata stripping, private draft, publication, custom public illustration and fallback removal passed.");
 // Pick an existing example (even after unassigning it) and a published CMS
 // image, then reuse the same CMS source in a second program without a copy.
 const sharedId=crypto.randomUUID(),sharedRef="cms-"+sharedId+".png";
 db.prepare("INSERT INTO cms_builder_media(id,ext,mime,bytes,label,state,created_at,day) VALUES(?,'png','image/png',?,'Panduan KTP fiktif fixture','published',?,'2026-12-22')").run(sharedId,testPNG.length,Date.now());
 await mediaStore.put("builder/"+sharedId+".png",testPNG);
 const prevMediaCount=objects.size,prevExampleCount=db.prepare("SELECT COUNT(*) n FROM registration_example_media").get().n;
 const dialog=page.locator("[data-example-dialog]");
 const selectImage=async(row,ref,filter)=>{
  await row.getByRole("button",{name:"Pilih dari Pustaka Media"}).click();
  await dialog.locator('[data-library-ref="'+ref+'"]').waitFor();
  if(filter)await dialog.locator("[data-library-search]").fill(filter);
  await dialog.locator('[data-library-ref="'+ref+'"]').click();
  assert.ok(await dialog.locator("[data-library-apply]").isDisabled());
  await dialog.locator("[data-library-confirm]").check();
  await dialog.locator("[data-library-apply]").click();
  assert.equal(await row.locator('input[data-key="exampleImage"]').inputValue(),ref);
  await row.locator("[data-example-thumb]").evaluate(img=>img.decode());
 };
 await selectImage(editKtp,imageRef);
 await selectImage(editKtp,sharedRef,"Panduan KTP fiktif");
 assert.equal((await page.request.get(origin+"/registration-example/"+sharedRef)).status(),404);
 await page.getByRole("button",{name:"Simpan & publikasikan semua draf"}).click();
 await page.waitForURL(editorUrl);
 assert.equal((await page.request.get(origin+"/registration-example/"+sharedRef)).status(),200);
 const popUrl=origin+"/admin/registration-editor/programs?program="+encodeURIComponent("Pengawas Operasional Pertama (POP)");
 await page.goto(popUrl);
 const popKtp=page.locator(".reg-edit .item").filter({has:page.locator('input[data-key="id"][value="ekTP"]')});
 await selectImage(popKtp,sharedRef,"Panduan KTP fiktif");
 await page.getByRole("button",{name:"Simpan & publikasikan semua draf"}).click();
 await page.waitForURL(popUrl);
 assert.equal(objects.size,prevMediaCount);assert.equal(db.prepare("SELECT COUNT(*) n FROM registration_example_media").get().n,prevExampleCount);
 const content=JSON.parse(db.prepare("SELECT published_json FROM registration_content").get().published_json);
 assert.equal(content.programs.filter(p=>p.documents.some(d=>d.exampleImage===sharedRef)).length,2);
 db.prepare("UPDATE cms_builder_media SET state='ready' WHERE id=?").run(sharedId);
 await page.goto(origin+"/registration-fixture?fixtureOpen=1&program="+encodeURIComponent("Ahli K3 Umum"));
 await publicKtp.locator("summary").click();
 await publicKtp.locator(".sample-expanded .custom-example-fallback").waitFor({state:"visible"});
 assert.equal((await page.request.get(origin+"/registration-example/"+sharedRef)).status(),404);
 // The real migration keeps public-asset links empty; verified archive images
 // are selectable with explicit confirmation but cannot be fetched publicly until published.
 const archiveId="contoh-arsip-fixture",archiveRef="legacy-"+archiveId+".png";
 db.prepare("INSERT INTO cms_assets(id,object_key,mime,bytes,sha256,state,created_at) VALUES(?,?,'image/png',?,'fixture','ready',1)").run(archiveId,"source-"+archiveId,testPNG.length);
 await mediaStore.put("source-"+archiveId,testPNG);const archiveCount=objects.size;
 await page.goto(editorUrl);
 await selectImage(editKtp,archiveRef,"contoh-arsip-fixture");
 assert.equal(await editKtp.locator('input[data-key="exampleConfirmed"]').inputValue(),"yes");
 assert.equal((await page.request.get(origin+"/registration-example/"+archiveRef)).status(),404);
 await page.getByRole("button",{name:"Simpan & publikasikan semua draf"}).click();
 await page.waitForURL(editorUrl);
 assert.equal((await page.request.get(origin+"/registration-example/"+archiveRef)).status(),200);
 assert.equal(objects.size,archiveCount);
 console.log("Pustaka Media: search, reuse example, verified migration archive and published CMS asset across programs without duplicate storage, and fallback upon privatization passed.");
 // Global document examples use the same picker and remain draft-only.
 await page.goto(origin+"/admin/registration-editor/examples");
 const defaultKtp=page.locator(".reg-edit .item").filter({has:page.getByRole("heading",{name:"KTP / identitas",exact:true})});
 await selectImage(defaultKtp,imageRef);
 assert.equal((await page.request.get(origin+"/registration-example/"+imageRef)).status(),404);
 await page.getByRole("button",{name:"Simpan draf",exact:true}).click();
 await page.waitForURL(origin+"/admin/registration-editor/examples");
 assert.equal((await page.request.get(origin+"/registration-example/"+imageRef)).status(),404);
 await page.getByRole("button",{name:"Simpan & publikasikan semua draf",exact:true}).click();
 await page.waitForURL(origin+"/admin/registration-editor/examples");
 assert.equal((await page.request.get(origin+"/registration-example/"+imageRef)).status(),200);
 const defaults=JSON.parse(db.prepare("SELECT published_json FROM registration_content").get().published_json);
 assert.equal(defaults.exampleDefaults.identity,imageRef);
 assert.equal(defaults.programs.find(p=>p.id==="Ahli K3 Umum").documents.find(d=>d.id==="ekTP").exampleImage,archiveRef);
 await defaultKtp.getByRole("button",{name:"Gunakan ilustrasi bawaan",exact:true}).click();
 await page.getByRole("button",{name:"Simpan & publikasikan semua draf",exact:true}).click();
 await page.waitForURL(origin+"/admin/registration-editor/examples");
 assert.equal((await page.request.get(origin+"/registration-example/"+imageRef)).status(),404);
 console.log("Default document example editor: reusing media, private draft, cross-program default, program override and reset passed.");


 // Original website editor: actual static layout, typed changes and draf/publish isolation.
 await page.goto(origin+"/admin/cms/builder/original?key=site");
 await page.getByRole("link",{name:/Beranda.*elemen/}).click();
 const originalFrame=page.frameLocator("#original-preview");
 await originalFrame.getByRole("heading",{name:"Judul asli fixture",exact:true}).waitFor();
 await page.locator('#original-text').fill("Judul konten CMS fixture");
 await originalFrame.getByRole("heading",{name:"Judul konten CMS fixture",exact:true}).waitFor();
 await page.locator('[data-original-field="bbbbbbbbbbbbbbbbbbbbbbbb"]').click();
 assert.equal(await page.locator('#original-image').inputValue(),"/logo-ss-long.png");
 assert.match(await page.locator('#original-field-box .vm-thumb img').getAttribute('src'),/logo-ss-long\.png$/);
 await page.locator('#original-image').selectOption("/logo-ss-long.png");
 assert.equal(Object.hasOwn(JSON.parse(await page.locator('input[name=changes]').inputValue()),"bbbbbbbbbbbbbbbbbbbbbbbb"),false);
 await page.locator('#original-image').selectOption("/solusi.jpeg");
 await originalFrame.locator('img[src="https://www.solusi-sertifikat.com/solusi.jpeg"]').waitFor({state:"attached"});
 await page.locator('[data-original-field="cccccccccccccccccccccccc"]').click();
 await page.locator('#original-text').fill("42");
 await originalFrame.locator("span").filter({hasText:"42"}).waitFor();
 await page.getByRole("button",{name:"Simpan draf",exact:true}).click();
 await page.getByText("Draf tersimpan",{exact:true}).waitFor();
 const originalDraft=db.prepare("SELECT draft_json,published_json FROM cms_original_content WHERE key='/'").get();assert.equal(originalDraft.published_json,null);assert.equal(JSON.parse(originalDraft.draft_json).length,3);
 page.once("dialog",d=>d.accept());await page.getByRole("button",{name:"Terbitkan",exact:true}).click();
 await page.getByText("Konten berhasil diterbitkan",{exact:true}).waitFor();
 const originalPublished=db.prepare("SELECT draft_json,published_json FROM cms_original_content WHERE key='/'").get();assert.equal(originalPublished.draft_json,null);assert.equal(JSON.parse(originalPublished.published_json).find(f=>f.kind==="counter").value,"42");
 console.log("Original page editor: visual text, image, count preview, private draft and atomic publish passed.");
 assert.deepEqual(errors,[]);
 console.log("CMS workspace: persistent navigation, WYSIWYG formatting, inline image, preview, draft, publish and mobile passed");
 console.log("Visual studio: selectable canvas, inline editing, drag/drop, duplicated layers, undo/redo, responsive styles, zoom, draft and direct publish passed");
}finally{await browser?.close();server.closeAllConnections();server.close();db.close()}

