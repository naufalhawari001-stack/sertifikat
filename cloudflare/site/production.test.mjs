import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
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
