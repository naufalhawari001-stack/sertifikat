import {DatabaseSync} from "node:sqlite";
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {runInNewContext} from "node:vm";
import {FOOTER_JS} from "./footer-stats.mjs";
import assert from "node:assert/strict";
import {trainingSchemes} from "../../lib/training-registration.ts";
import site from "./production.mjs";
const read=url=>site.fetch(new Request("https://"+url),{ASSETS:{fetch:()=>new Response("ok",{headers:{"X-Robots-Tag":"noindex"}})}});
test("canonical host retains paths and queries and denies private routes",async()=>{
  assert.equal((await read("solusi-sertifikat.com/berita/?id=3")).headers.get("Location"),"https://www.solusi-sertifikat.com/berita/?id=3");
  for(const path of ["admin/cms","studio","api/registrations"])assert.equal((await read("www.solusi-sertifikat.com/"+path)).status,404);
  assert.equal((await read("evil.test/")).status,404);
});
test("production indexability is separated from staging",async()=>{
  assert.equal((await read("www.solusi-sertifikat.com/")).headers.get("X-Robots-Tag"),null);
  assert.match((await read("solusi-sertifikat-site.naufalhawari001.workers.dev/")).headers.get("X-Robots-Tag"),/noindex/);
});
test("registration status exposes only the switch and forwards no visitor data",async()=>{
 const req=new Request("https://www.solusi-sertifikat.com/_ss/registration-status?redirect=/admin",{headers:{Cookie:"visitor"}});
 for(const open of [true,false]){
   const programs=Object.fromEntries(trainingSchemes.flatMap(s=>s.courses).map(name=>[name,open&&name==="Ahli K3 Umum"]));
   const r=await site.fetch(req,{REGISTRATION:{fetch:async(url,init)=>{
     assert.equal(new URL(url).pathname,"/health");assert.equal(new URL(url).search,"");
     assert.deepEqual(init,{redirect:"manual"});
     return Response.json({ok:true,registrationOpen:open,programs:{...programs,private:"secret"},extra:"internal"});
   }}});
   assert.equal(r.headers.get("Cache-Control"),"no-store");
   assert.deepEqual(await r.json(),{open,programs});
 }
 assert.equal((await site.fetch(req,{})).status,503);
});

test("public footer shows only aggregate actual counters; staging, POST, missing DB denied",async()=>{
 const db=new DatabaseSync(":memory:");
 db.exec(readFileSync(new URL("../builder/schema.sql",import.meta.url),"utf8"));
 const day=new Date().toISOString().slice(0,10);
 db.prepare("INSERT INTO cms_pageviews_daily(day,views) VALUES(?,55)").run(day);
 db.prepare("INSERT INTO cms_analytics_unique(day,bucket,rank) VALUES(?,?,?)").run(day,1,2);
 const CMS_DB={prepare(sql){return {bind(...args){return {first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)})}},first:async()=>db.prepare(sql).get()}}};
 const url="https://www.solusi-sertifikat.com/_ss/footer-stats";
 const res=await site.fetch(new Request(url+"?visitor=private",{headers:{Cookie:"secret"}}),{CMS_DB});
 assert.equal(res.status,200);
 assert.deepEqual(await res.json(),{today:55,month:55,total:55,uniqueToday:1,recording:true,day});
 assert.match(res.headers.get("Cache-Control"),/max-age=120/);
 assert.equal((await site.fetch(new Request(url,{method:"POST"}),{CMS_DB})).status,405);
 assert.equal((await site.fetch(new Request(url),{})).status,503);
 assert.equal((await site.fetch(new Request("https://solusi-sertifikat-site.naufalhawari001.workers.dev/_ss/footer-stats"),{CMS_DB})).status,404);
 const script=await (await site.fetch(new Request(url+".js"),{})).text();
 assert.match(script,/credentials:"omit"/);assert.doesNotMatch(script,/localStorage|document.cookie/);
});

test("footer widget honors the CMS inline-only style policy and does not relax CSP",async()=>{
 const policy="default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'";
 const old=globalThis.HTMLRewriter;
 globalThis.HTMLRewriter=class{
  on(selector,handler){assert.equal(selector,"head");this.handler=handler;return this}
  async transform(response){let addition;this.handler.element({append(html,options){assert.equal(options.html,true);addition=html}});return new Response((await response.text()).replace("</head>",addition+"</head>"),response)}
 };
 try{
  for(const csp of [null,policy]){
   const headers={"Content-Type":"text/html"};
   if(csp)headers["Content-Security-Policy"]=csp;
   const response=await site.fetch(new Request("https://www.solusi-sertifikat.com/"),{ASSETS:{fetch:()=>new Response("<html><head></head><body><footer></footer></body></html>",{headers})}});
   assert.equal(response.headers.get("Content-Security-Policy"),csp);
   const html=await response.text();
   assert.match(html,/<script defer src="\/_ss\/footer-stats.js\?v=2"><\/script>/);assert.match(html,/<style data-ss-responsive>/);
   if(csp){assert.match(html,/<style>\s*\.ss-footer-stats/);assert.doesNotMatch(html,/<link rel="stylesheet"/)}
   else assert.match(html,/<link rel="stylesheet" href="\/_ss\/footer-stats.css\?v=2">/);
  }
 }finally{if(old===undefined)delete globalThis.HTMLRewriter;else globalThis.HTMLRewriter=old}
});

test("footer stats occupy the existing fifth column and retain text-only counters",()=>{
 const appendTargets=[], nodes={}, heading={textContent:"Hubungi"};
 const box={dataset:{},setAttribute(){},classList:{add(){}},isConnected:true,querySelector(selector){return nodes[selector]??=( {textContent:""} );}};
 const slot={append(element){appendTargets.push(element)}};
 const footer={querySelector(selector){assert.equal(selector,"[data-ss-stats-slot]");return slot},append(){throw Error("Stats escaped the footer column")}};
 let onIntersect; const document={readyState:"complete",body:{},querySelector(selector){return selector==="footer"?footer:null},createElement(tag){assert.equal(tag,"section");return box}};
 runInNewContext(FOOTER_JS,{document,location:{hostname:"www.solusi-sertifikat.com"},window:{IntersectionObserver:true},setTimeout(fn){fn()},MutationObserver:class{observe(){}},IntersectionObserver:class{constructor(fn){onIntersect=fn}observe(e){assert.equal(e,box)}disconnect(){}}});
 assert.deepEqual(appendTargets,[box]);
 assert.match(box.innerHTML,/<h4[^>]*>Statistik Pengunjung<\/h4>/);
 for(const name of ["today","month","total","uniqueToday"])assert.ok(box.innerHTML.includes('data-stat="'+name+'"'));
 assert.equal(typeof onIntersect,"function");
});

test("published registration landing receives public content only and staging remains closed",async()=>{for(const host of ["www.solusi-sertifikat.com","solusi-sertifikat-site.naufalhawari001.workers.dev"]){const r=await site.fetch(new Request("https://"+host+"/_ss/registration-content",{headers:{Cookie:"secret"}}),{REGISTRATION:{fetch:async(url,init)=>{assert.equal(new URL(url).pathname,"/registration-content");assert.deepEqual(init,{redirect:"manual"});return Response.json({page:{title:"Edited",private:"no"},programs:[{id:"custom",name:"New",open:true,private:"no",documents:[{label:"Document",private:"no"}]}],mail:{adminEmail:"private@test.com"}})}}});const data=await r.json();assert.equal(data.page.title,"Edited");assert.equal(data.programs[0].open,host.startsWith("www."));assert.doesNotMatch(JSON.stringify(data),/private/);}});


test("production export caches immutable Next assets, only bounded static branding, and retains other asset policy",()=>{
 const root=mkdtempSync(join(tmpdir(),"ss-cache-check-"));
 try{
  const out=join(root,"out");mkdirSync(out);
  for(let i=0;i<14;i++){const dir=join(out,"page-"+i);mkdirSync(dir);writeFileSync(join(dir,"index.html"),"<html><head></head><body>original</body></html>")}
  writeFileSync(join(out,"_headers"),"/*\n  X-Content-Type-Options: nosniff\n/migrated-media/*\n  Cache-Control: public, max-age=86400\n");
  writeFileSync(join(out,"neo.png"),"fixture");
  const script=fileURLToPath(new URL("../../scripts/production_export.py",import.meta.url));
  execFileSync("python3",[script],{cwd:root});
  const headers=readFileSync(join(out,"_headers"),"utf8");
  assert.match(headers,/\/_next\/static\/\*\n  Cache-Control: public, max-age=31536000, immutable/);
  assert.match(headers,/\/neo\.png\n  Cache-Control: public, max-age=300, must-revalidate/);
  assert.match(headers,/\/migrated-media\/\*\n  Cache-Control: public, max-age=86400/);
  assert.doesNotMatch(headers,/\/(?:_ss|cms-media|admin|api|pendaftaran)\/??\*?\n/);
  execFileSync("python3",[script],{cwd:root});assert.equal(readFileSync(join(out,"_headers"),"utf8"),headers);
 }finally{rmSync(root,{recursive:true,force:true})}
});

test("mutable HTML and published content remain fresh across fixture updates and registration remains no-store",async()=>{
 let current="first";
 const CMS_DB={prepare(sql){return {bind(){return {all:async()=>({results:[]})}},first:async()=>sql.includes("key='site'")?{published_json:JSON.stringify({brand:current})}:null,all:async()=>({results:[]})}}};
 const ASSETS={fetch:()=>new Response("<html><head></head><body>"+current+"</body></html>",{headers:{"Content-Type":"text/html","Cache-Control":"public, max-age=300"}})};
 const url="https://www.solusi-sertifikat.com";
 for(const value of ["first","updated"]){
  current=value;
  const html=await site.fetch(new Request(url+"/"),{ASSETS,CMS_DB});
  assert.equal(html.headers.get("Cache-Control"),"public, max-age=0, must-revalidate");
  assert.match(await html.text(),new RegExp(value));
  const design=await site.fetch(new Request(url+"/_ss/design"),{CMS_DB});
  assert.equal((await design.json()).site.brand,value);
  assert.equal(design.headers.get("Cache-Control"),"public, max-age=30");
 }
 const secure=await site.fetch(new Request(url+"/_ss/registration-status"),{REGISTRATION:{fetch:()=>Response.json({ok:true,registrationOpen:true,programs:{"Ahli K3 Umum":true}})}});
 assert.equal(secure.headers.get("Cache-Control"),"no-store");
 assert.equal((await site.fetch(new Request("https://solusi-sertifikat.com/neo.png"),{ASSETS})).status,308);
});
