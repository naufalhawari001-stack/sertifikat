import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
import {createServer} from "node:http";
import {createRequire} from "node:module";
import worker from "../registration/worker.mjs";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const cms=new DatabaseSync(":memory:"),reg=new DatabaseSync(":memory:");
for(const file of ["cms/migrations/0001_cms.sql","cms/migrations/0002_source_snapshot.sql","builder/schema.sql","cms/migrations/0003_rbac.sql"])
 cms.exec(readFileSync(new URL("../"+file,import.meta.url),"utf8"));
for(const file of readdirSync(new URL("../registration/migrations/",import.meta.url)).filter(f=>f.endsWith(".sql")).sort())
 reg.exec(readFileSync(new URL("../registration/migrations/"+file,import.meta.url),"utf8"));
const queries=[];
function binding(db,record=false){
 function prepare(sql,args=[]){return {bind(...a){return prepare(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
 return {prepare(sql){if(record)queries.push(sql);return prepare(sql)},async batch(stmts){db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out}catch(e){db.exec("ROLLBACK");throw e}}};
}
const env={CMS_DB:binding(cms),DB:binding(reg,true),PUBLIC_HOST:"cms.example.test",ACCESS_ISSUER:"https://test.cloudflareaccess.com",ACCESS_AUD:"test",ADMIN_EMAILS:"owner@example.test"};
const now=Date.now(),editor="editor@example.test";
cms.prepare("INSERT INTO cms_users(email,name,role,status,protected,created_at,updated_at) VALUES(?,?,'editor','active',0,?,?)").run(editor,"Synthetic editor",now,now);
const add=(id,program,status,ms)=>reg.prepare("INSERT INTO registrations VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(id,ms,ms,status,"test",program,"Peserta synthetic "+id,"NIK-FIXTURE","BIRTH-FIXTURE","DATE-FIXTURE","private@example.test","PHONE-FIXTURE",0,ms,0,0);
add("ref-1","Program synthetic POP","submitted",now-1000);add("ref-2","Program synthetic POM","verified",now);add("ref-3","Excluded unfinished","uploading",now+1000);
const keys=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
const jwk={...await crypto.subtle.exportKey("jwk",keys.publicKey),kid:"fixture-key"};
const b64=value=>Buffer.from(value).toString("base64url");
async function jwt(email){const sec=Math.floor(Date.now()/1000),h=b64(JSON.stringify({alg:"RS256",kid:jwk.kid})),p=b64(JSON.stringify({iss:env.ACCESS_ISSUER,aud:[env.ACCESS_AUD],exp:sec+300,iat:sec,email}));return h+"."+p+"."+b64(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",keys.privateKey,new TextEncoder().encode(h+"."+p))))}
const oldFetch=globalThis.fetch;
globalThis.fetch=async(url,...rest)=>{if(url===env.ACCESS_ISSUER+"/cdn-cgi/access/certs")return new Response(JSON.stringify({keys:[jwk]}));return oldFetch(url,...rest)};
const server=createServer(async(req,res)=>{
 try{const request=new Request("https://"+env.PUBLIC_HOST+req.url,{headers:req.headers});const result=await worker.fetch(request,env);res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()))}
 catch(e){console.error(e);res.statusCode=500;res.end("Fixture error")}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,headless:true}:{channel:"chrome",headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900},extraHTTPHeaders:{"Cf-Access-Jwt-Assertion":await jwt("owner@example.test")}});
 await page.route("**/*",route=>route.request().url()==="https://www.solusi-sertifikat.com/logo-ss.png"?route.fulfill({status:200,contentType:"image/png",body:readFileSync(new URL("../../public/logo-ss.png",import.meta.url))}):new URL(route.request().url()).origin===origin?route.continue():route.abort());
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 assert.equal((await page.goto(origin+"/admin/cms")).status(),200);
 const metric=page.locator("main .dash-metric").filter({hasText:"Total pendaftar"});
 assert.match(await metric.textContent(),/^2Total pendaftar/);
 const advanced=page.locator(".dash-fold").filter({hasText:"Website & desain"});
 assert.equal(await advanced.evaluate(e=>e.open),false);
 await advanced.locator("summary").click();assert.ok(await advanced.getByRole("link",{name:"Hero beranda"}).isVisible());
 await advanced.locator("summary").click();
 for(const [name,count] of [["Pendaftar baru",1],["Sedang diperiksa",0],["Perlu perbaikan",0],["Terverifikasi",1]])
  assert.match(await page.locator(".dash-overview .dash-metric").filter({hasText:name}).textContent(),new RegExp("^"+count+name));
 const quick=page.locator(".dash-quick");
 assert.equal(await quick.getByRole("link",{name:/Edit website asli/i}).getAttribute("href"),"/admin/cms/builder/original?key=site");
 await quick.getByRole("link",{name:/Email & notifikasi/}).click();
 assert.match(page.url(),/registration-editor\/email$/);
 assert.equal((await page.goto(origin+"/admin/cms")).status(),200);
 if(process.env.DASHBOARD_SCREENSHOT_DIR)await page.screenshot({path:process.env.DASHBOARD_SCREENSHOT_DIR+"/dashboard-desktop.png",fullPage:true});
 const panel=page.locator("main .dash-panel").filter({has:page.getByRole("heading",{name:"Pendaftaran terbaru",exact:true})});
 assert.match(await panel.textContent(),/Peserta synthetic ref-2.*Program synthetic POM.*Terverifikasi.*Peserta synthetic ref-1.*Program synthetic POP.*Baru masuk/s);
 assert.doesNotMatch(await page.locator("main").textContent(),/NIK-FIXTURE|private@example.test|Excluded unfinished|Peserta synthetic ref-3/);
 await panel.getByRole("link",{name:"Lihat semua pendaftar"}).click();
 assert.match(page.url(),/\/admin\/registration-data$/);await page.getByRole("heading",{name:"Data pendaftar",exact:true}).waitFor();
 add("ref-4","Program synthetic POU","submitted",now+2000);
 assert.equal((await page.goto(origin+"/admin/cms")).status(),200);
 assert.match(await metric.textContent(),/^3Total pendaftar/);
 await page.setViewportSize({width:390,height:844});
 assert.equal((await page.goto(origin+"/admin/cms")).status(),200);
 assert.equal(await page.locator("#ss-navigation").isVisible(),false);
 if(process.env.DASHBOARD_SCREENSHOT_DIR)await page.screenshot({path:process.env.DASHBOARD_SCREENSHOT_DIR+"/dashboard-mobile.png",fullPage:true});
 await page.getByRole("button",{name:"Tampilkan menu"}).click();
 assert.ok(await page.locator("#ss-navigation").isVisible());
 const settingsMenu=page.locator("#ss-navigation details").filter({hasText:"PENGATURAN PENDAFTARAN"});
 assert.equal(await settingsMenu.evaluate(e=>e.open),false);
 await settingsMenu.locator("summary").click();
 assert.ok(await settingsMenu.getByRole("link",{name:"Email & notifikasi"}).isVisible());
 await page.getByRole("button",{name:"Sembunyikan menu"}).click();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Dashboard overflows mobile");
 await page.setExtraHTTPHeaders({"Cf-Access-Jwt-Assertion":await jwt(editor)});
 const before=queries.length;
 assert.equal((await page.goto(origin+"/admin/cms")).status(),200);
 assert.equal(await metric.count(),0);assert.equal(await panel.count(),0);assert.equal(await page.locator(".dash-overview").count(),0);assert.equal(await quick.getByRole("link",{name:/Email & notifikasi/}).count(),0);assert.doesNotMatch(await page.locator("main").textContent(),/Program synthetic|Peserta synthetic/);assert.equal(queries.length,before);
 assert.equal((await page.goto(origin+"/admin/registration-data")).status(),403);
 assert.equal((await page.goto(origin+"/admin/registrations/ref-1")).status(),403);
 assert.deepEqual(errors,[]);
 console.log("Dashboard browser smoke passed: signed Access route, latest and count, real data-list link, refresh, mobile layout, limited-role denial/no queries.");
}finally{await browser?.close();server.close();globalThis.fetch=oldFetch;cms.close();reg.close()}
