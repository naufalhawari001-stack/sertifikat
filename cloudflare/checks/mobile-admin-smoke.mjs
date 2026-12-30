import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "../registration/worker.mjs";
const origin="https://pendaftaran.solusi-sertifikat.com";
function envFixture(){
  const db=new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../registration/migrations/0001_registration.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("../registration/migrations/0002_program_status.sql",import.meta.url),"utf8"));
 db.exec(readFileSync(new URL("../registration/migrations/0003_registration_notifications.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("../registration/migrations/0004_registration_editor.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("../registration/migrations/0005_registration_examples.sql",import.meta.url),"utf8"));
  db.exec("UPDATE registration_program_status SET paused=0");
  function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
  let batchQueue=Promise.resolve();
  const DB={prepare:prepared,batch(stmts){const run=batchQueue.then(async()=>{db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out;}catch(e){db.exec("ROLLBACK");throw e;}});batchQueue=run.catch(()=>{});return run;}};
  const objects=new Map();let failure=false;
  const FILES={async put(key,stream){if(failure)throw Error("provider failure");objects.set(key,new Uint8Array(await new Response(stream).arrayBuffer()));},async delete(keys){for(const k of Array.isArray(keys)?keys:[keys])objects.delete(k)},async get(key){return objects.has(key)?{body:objects.get(key)}:null}};
  db.exec(readFileSync(new URL("../cms/migrations/0001_cms.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("../cms/migrations/0002_source_snapshot.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("../builder/schema.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("../cms/migrations/0003_rbac.sql",import.meta.url),"utf8"));
  const env={DB,CMS_DB:DB,FILES,PUBLIC_HOST:new URL(origin).hostname,REGISTRATION_ENABLED:"true",TURNSTILE_SECRET_KEY:"test",TURNSTILE_SITE_KEY:"test",ACCESS_ISSUER:"https://testing.cloudflareaccess.com",ACCESS_AUD:"test-aud",ADMIN_EMAILS:"admin@example.test",R2_BUDGET_BYTES:"1048576"};
  return {env,db,objects,fail:()=>{failure=true}};
}

import {createServer} from "node:http";
import {chromium} from "playwright-core";
const {db,env}=envFixture();
db.exec("INSERT INTO cms_source_snapshot VALUES(1,'fixture',1,0,0,'verified',1); UPDATE cms_builder_settings SET paused=0; UPDATE cms_settings SET migration_verified=1,writes_paused=0; UPDATE registration_guard SET manual_pause=0");
const pair=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
const jwk={...await crypto.subtle.exportKey("jwk",pair.publicKey),kid:"mobile-fixture"};
const enc=v=>Buffer.from(JSON.stringify(v)).toString("base64url");
const head=enc({alg:"RS256",kid:jwk.kid}),payload=enc({iss:env.ACCESS_ISSUER,aud:[env.ACCESS_AUD],exp:Math.floor(Date.now()/1000)+3600,iat:Math.floor(Date.now()/1000),email:"admin@example.test"});
const token=head+"."+payload+"."+Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",pair.privateKey,new TextEncoder().encode(head+"."+payload))).toString("base64url");
env.ACCESS_JWKS=JSON.stringify({issuer:env.ACCESS_ISSUER,at:Date.now(),keys:[jwk]});
env.CMS_WRITES_ENABLED="true";env.BUILDER_WRITES_ENABLED="true";env.CMS_MEDIA=env.FILES;
const regId=crypto.randomUUID();db.prepare("INSERT INTO registrations VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(regId,Date.now(),Date.now(),"submitted","k3","Ahli K3 Umum","Peserta Uji Nama Panjang Tanpa Spasi "+"A".repeat(80),"0000000000000000","Kota Uji","1999-01-01","fixture@example.test","081234567890",0,0,0,0);
const originalEntry={id:"11111111111111111111",key:"/",route:"/",title:"Beranda asli fixture",count:1};
env.SITE={async fetch(req){const u=new URL(req.url);if(u.pathname.endsWith("/index.json"))return Response.json({entries:[originalEntry],images:[]});if(u.pathname.endsWith(originalEntry.id+".json"))return Response.json({entry:originalEntry,fields:[{id:"aaaaaaaaaaaaaaaaaaaa",scope:"main",path:["section:0","h2:0"],tag:"h2",kind:"text",index:0,source:"Judul fixture",group:"Keunggulan"}]});if(u.pathname.endsWith(originalEntry.id+".html"))return new Response("<main><section><h2>Judul fixture</h2></section></main>",{headers:{"Content-Type":"text/html"}});return new Response(null,{status:404})}};
const originalFetch=globalThis.fetch;globalThis.fetch=(url,opts)=>String(url).startsWith(env.ACCESS_ISSUER)?Promise.resolve(Response.json({keys:[jwk]})):originalFetch(url,opts);
const server=createServer(async(req,res)=>{try{const url=new URL(req.url,origin),headers=new Headers(req.headers);headers.set("Cf-Access-Jwt-Assertion",token);if(headers.has("origin"))headers.set("origin",origin);const data=[];for await(const b of req)data.push(b);const r=await worker.fetch(new Request(url,{method:req.method,headers,...(req.method==="POST"?{body:Buffer.concat(data)}:{})}),env);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}catch(e){res.writeHead(500);res.end(String(e));}});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
let browser;
try {
 browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}:{channel:"chrome"}),headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const base="http://127.0.0.1:"+server.address().port;
 await page.route("https://www.solusi-sertifikat.com/**",route=>route.abort());
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 const paths=["/admin/cms","/admin/registration-data","/admin/registration-status","/admin/registrations/"+regId,"/admin/cms/builder","/admin/cms/builder/edit?key=site","/admin/cms/builder/edit?key=site&section=menu","/admin/cms/builder/original?key=site","/admin/cms/builder/original?key=site&id="+originalEntry.id,"/admin/cms/articles","/admin/cms/articles/new","/admin/cms/builder/media","/admin/cms/builder/analytics","/admin/cms/users","/admin/cms/roles","/admin/cms/activity","/admin/registration-editor/page","/admin/registration-editor/programs","/admin/registration-editor/examples","/admin/registration-editor/fields","/admin/registration-editor/k3-fields","/admin/registration-editor/email"];
 for(const width of [320,360,390,768,1440]){await page.setViewportSize({width,height:900});for(const path of paths){const r=await page.goto(base+path);assert.equal(r.status(),200,width+" "+path);const report=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll("main *")].filter(e=>{const b=e.getBoundingClientRect();return b.width&&b.right>innerWidth+1&&!e.closest(".ss-table,.table,.canvas-stage,.original-stage,.reg-preview-stage,.an-table-wrap")}).slice(0,6).map(e=>[e.tagName,e.className,e.getBoundingClientRect().right])}));assert.ok(report.scroll<=width+2,"Overflow "+width+" "+path+" "+JSON.stringify(report));if(width<=900){assert.equal(await page.locator("#ss-navigation").isVisible(),false,"Menu initially closed "+width+" "+path);assert.equal(await page.locator("[data-shell-toggle]").getAttribute("aria-expanded"),"false");assert.ok(await page.locator("[data-shell-toggle]").evaluate(e=>e.getBoundingClientRect().height>=44));}else assert.equal(await page.locator("#ss-navigation").isVisible(),true,"Desktop nav");}
 console.log("PASS",width,paths.length,"signed routes no document overflow");}
 await page.setViewportSize({width:390,height:844});await page.goto(base+"/admin/cms");await page.getByRole("button",{name:"Tampilkan menu"}).click();assert.equal(await page.locator("#ss-navigation").isVisible(),true);assert.equal(await page.getByRole("button",{name:"Sembunyikan menu"}).getAttribute("aria-expanded"),"true");await page.getByRole("link",{name:"Data pendaftar",exact:true}).first().click();assert.ok(await page.locator("main h1").isVisible());await page.locator("main a[href=\"/admin/registrations/"+regId+"\"]").click();assert.ok(await page.locator("main").textContent().then(x=>x.includes("Peserta Uji")));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);console.log("PASS mobile navigation, long registration row and detail; no page errors");
}finally{await browser?.close();server.close();db.close();globalThis.fetch=originalFetch;}
