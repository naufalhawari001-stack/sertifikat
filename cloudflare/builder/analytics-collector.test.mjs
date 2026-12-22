import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {recordVisit,recordLive,canonicalPath,SOURCE_CLASSIFIER,deviceType,geography,visitorRegister,estimateUnique,VISIT_SCRIPT} from "./analytics-collector.mjs";
import {realtimeReport} from "./analytics-realtime.mjs";
import {analyticsDetails,detailCSV} from "./analytics-details.mjs";
import site from "../site/production.mjs";
const classifySource=new Function(SOURCE_CLASSIFIER+";return classifySource")();
const migration=readFileSync(new URL("../cms/migrations/0005_analytics_details.sql",import.meta.url),"utf8");
function fixture(){
 const sql=new DatabaseSync(":memory:");sql.exec("CREATE TABLE cms_pageviews_daily(day TEXT PRIMARY KEY,views INTEGER NOT NULL CHECK(views BETWEEN 0 AND 20000)); CREATE TABLE cms_builder_settings(singleton INTEGER PRIMARY KEY,analytics_enabled INTEGER); INSERT INTO cms_builder_settings VALUES(1,1); CREATE TABLE cms_builder_items(key TEXT PRIMARY KEY,kind TEXT,published_json TEXT); INSERT INTO cms_builder_items VALUES ('page:valid','page','{}'),('page:draft','page',NULL);");
 sql.exec(migration);sql.exec(migration);const live=readFileSync(new URL("../cms/migrations/0006_analytics_realtime.sql",import.meta.url),"utf8");sql.exec(live);sql.exec(live);
 const p=(q,a=[])=>({q,a,bind(...b){return p(q,b)},async first(){return sql.prepare(q).get(...a)},async all(){return {results:sql.prepare(q).all(...a)}},async run(){return sql.prepare(q).run(...a)}});
 return {sql,prepare:p,async batch(items){sql.exec("BEGIN");try{for(const i of items)await i.run();sql.exec("COMMIT")}catch(e){sql.exec("ROLLBACK");throw e}}};
}
const host="https://www.solusi-sertifikat.com";
const ua="Mozilla/5.0 (Linux; Android 14; Mobile)";
function req(data,opts={}){
 const r=new Request(host+"/_ss/visit",{method:"POST",headers:{"Origin":host,"User-Agent":ua,"Content-Type":"application/json",...opts.headers},...(data===undefined?{}:{body:JSON.stringify(data)})});
 Object.defineProperty(r,"cf",{value:opts.cf||{country:"ID",region:"Central Java",city:"Secret city"}});return r;
}
const day=new Date("2026-12-22T01:00:00Z"),id="0123456789abcdef0123456789abcdef";
const data={path:"/",source:"Google",visitor:id};
test("aggregate-only plus repeat consent ID across days, historical pageviews preserved, no raw identifier",async()=>{
 const db=fixture();db.sql.exec("INSERT INTO cms_pageviews_daily VALUES ('2026-12-20',30)");
 await recordVisit(db,req(data),null,day);await recordVisit(db,req({...data,path:"/pendaftaran/"}),null,day);
 await recordVisit(db,req(data),null,new Date("2026-12-23"));
 await recordVisit(db,req({path:"/",source:"Direct"}),null,day);
 const d=await analyticsDetails(db,"2026-12-20","2026-12-23");assert.equal(d.tracked,4);assert.equal(d.identified,3);assert.equal(d.unique,1);
 assert.equal(d.dimensions.page[0].value,"/");assert.equal(d.dimensions.source[0].value,"Google");assert.equal(d.dimensions.device[0].value,"Mobile");assert.equal(d.dimensions.region[0].value,"Jawa Tengah");assert.equal(d.indonesia,4);
 assert.equal(db.sql.prepare("SELECT SUM(views) n FROM cms_pageviews_daily").get().n,34);
 const stored=JSON.stringify([db.sql.prepare("SELECT * FROM cms_analytics_dimensions").all(),db.sql.prepare("SELECT * FROM cms_analytics_unique").all()]);for(const secret of [id,ua,"Secret city"])assert.ok(!stored.includes(secret));
 assert.ok(detailCSV(d).includes("Perkiraan pengunjung unik"));db.sql.close();
});
test("privacy opt-out, cross origin, bots, raw or invalid fields, invalid/private/draft routes and oversized bodies never write",async()=>{
 const db=fixture();
 for(const opts of [{headers:{Origin:"https://evil.example"}},{headers:{"User-Agent":"Googlebot"}},{headers:{DNT:"1"}},{headers:{"Sec-GPC":"1"}}])assert.equal(await recordVisit(db,req(data,opts),null,day),false);
 for(const payload of [{...data,visitor:"email@example.org"},{...data,referrer:"https://example.org/secret"},{...data,source:"https://example.org/secret"},{...data,path:"/admin"},{...data,path:"/halaman/draft/"},{...data,path:"/kontak/?email=secret"},{...data,path:"x".repeat(1025)}])assert.equal(await recordVisit(db,req(payload),null,day),false);
 assert.equal(db.sql.prepare("SELECT COUNT(*) n FROM cms_pageviews_daily").get().n,0);
 await recordVisit(db,req({...data,path:"/halaman/valid/"}),null,day);
 const assets={fetch:async r=>new Response(null,{status:new URL(r.url).pathname==="/kontak/"?200:404,headers:{"Content-Type":"text/html"}})};
 await recordVisit(db,req({...data,path:"/kontak"}),assets,day);
 assert.equal(await recordVisit(db,req({...data,path:"/layanan/does-not-exist/"}),assets,day),false);
 assert.equal((await analyticsDetails(db,"2026-12-22","2026-12-22")).tracked,2);db.sql.close();
});
test("analytics pause and budget caps are atomic; cached legacy payload still works",async()=>{
 const db=fixture();db.sql.exec("UPDATE cms_builder_settings SET analytics_enabled=0");
 await recordVisit(db,req(data),null,day);assert.equal((await analyticsDetails(db,"2026-12-22","2026-12-22")).tracked,0);
 db.sql.exec("UPDATE cms_builder_settings SET analytics_enabled=1; INSERT INTO cms_pageviews_daily VALUES ('2026-12-22',4999)");
 await recordVisit(db,req(data),null,day);await recordVisit(db,req(data),null,day);await recordVisit(db,req(undefined),null,day);
 assert.equal(db.sql.prepare("SELECT views FROM cms_pageviews_daily").get().views,5002);assert.equal((await analyticsDetails(db,"2026-12-22","2026-12-22")).tracked,1);
 db.sql.exec("UPDATE cms_pageviews_daily SET views=20000");await recordVisit(db,req(data),null,day);assert.equal(db.sql.prepare("SELECT views FROM cms_pageviews_daily").get().views,20000);assert.equal((await analyticsDetails(db,"2026-12-22","2026-12-22")).tracked,1);db.sql.close();
});
test("source, device, geo, and path classifications are bounded",()=>{
 assert.equal(classifySource("https://www.google.co.id/search?q=private",null,"www.solusi-sertifikat.com"),"Google");assert.equal(classifySource("https://google.com.evil.example",null,"www.solusi-sertifikat.com"),"Other referral");assert.equal(classifySource("","my-private-campaign","www.solusi-sertifikat.com"),"Other campaign");assert.equal(classifySource("","instagram","www.solusi-sertifikat.com"),"Instagram");assert.equal(classifySource("https://www.solusi-sertifikat.com/","", "www.solusi-sertifikat.com"),"Internal");assert.equal(classifySource("",null,"www.solusi-sertifikat.com"),"Direct");
 assert.equal(deviceType("Mozilla Windows NT"),"Desktop");assert.equal(deviceType("Mozilla iPad"),"Tablet");assert.equal(deviceType(ua),"Mobile");assert.deepEqual(geography({country:"US",region:"Ohio"}),{country:"US",region:null});assert.deepEqual(geography({country:"ID",region:"Private name"}),{country:"ID",region:"Unknown"});assert.equal(canonicalPath("/layanan/pendirian-cv"),"/layanan/pendirian-cv/");for(const p of ["/admin","/kontak/../admin","/kontak?x","/kontak#x","/halaman/UPPER","/api/test"])assert.equal(canonicalPath(p),null);
});
test("HLL estimates distinct browsers with repeat IDs, not daily sum",async()=>{
 const registers=new Map();for(let i=0;i<1000;i++){const {bucket,rank}=await visitorRegister(i.toString(16).padStart(32,"0"));registers.set(bucket,Math.max(rank,registers.get(bucket)||0))}
 const count=estimateUnique([...registers].map(([bucket,rank])=>({bucket,rank})));assert.ok(count>850&&count<1150,count);assert.equal(estimateUnique([]),0);
});
test("stage never counts visits and browser script parses",async()=>{
 const u="https://solusi-sertifikat-site.naufalhawari001.workers.dev";const r=await site.fetch(new Request(u+"/_ss/visit",{method:"POST",headers:{Origin:u,"User-Agent":"Mozilla"}}),{});assert.equal(r.status,204);
 assert.doesNotThrow(()=>new Function(VISIT_SCRIPT));assert.doesNotMatch(VISIT_SCRIPT,/__name\s*\(/);
});

test("realtime: repeated browsers deduplicate in 5 minute window, expire, and never increment historic pageviews",async()=>{
 const db=fixture(),at=offset=>new Date(day.getTime()+offset*60000),second="fedcba9876543210fedcba9876543210";
 try{
  await recordLive(db,req({visitor:id}),at(0));await recordLive(db,req({visitor:id}),at(2));await recordLive(db,req({visitor:second}),at(3));
  const live=await realtimeReport(db,true,at(4));assert.equal(live.active,2);assert.equal(live.minutes.length,30);assert.equal(live.minutes.at(-3).visitors,1);
  assert.equal((await realtimeReport(db,true,at(7))).active,1);assert.equal((await realtimeReport(db,true,at(8))).active,0);assert.equal((await realtimeReport(db,true,at(34))).minutes.reduce((n,x)=>n+x.visitors,0),0);
  await recordLive(db,req({visitor:id}),at(30));assert.equal((await realtimeReport(db,true,at(30))).active,1);
  assert.equal(db.sql.prepare("SELECT COUNT(*) n FROM cms_pageviews_daily").get().n,0);
  assert.ok(!JSON.stringify(db.sql.prepare("SELECT * FROM cms_analytics_live").all()).includes(id));assert.equal((await realtimeReport(db,false,at(30))).active,null);
 }finally{db.sql.close()}
});
test("realtime: cross-origin, GPC, DNT, bot, raw extra fields, no ID, pause and daily cap prevent writes",async()=>{
 const db=fixture();try{
  for(const opts of [{headers:{Origin:"https://evil.test"}},{headers:{"User-Agent":"Googlebot"}},{headers:{DNT:"1"}},{headers:{"Sec-GPC":"1"}}])assert.equal(await recordLive(db,req({visitor:id},opts),day),false);
  for(const payload of [{},{visitor:id,path:"/private"},{visitor:"someone@example.org"},{visitor:[id]},{visitor:"x".repeat(2000)}])assert.equal(await recordLive(db,req(payload),day),false);
  db.sql.exec("UPDATE cms_builder_settings SET analytics_enabled=0");await recordLive(db,req({visitor:id}),day);assert.equal(db.sql.prepare("SELECT COUNT(*) n FROM cms_analytics_live").get().n,0);
  db.sql.exec("UPDATE cms_builder_settings SET analytics_enabled=1; INSERT INTO cms_analytics_live_budget VALUES(1,'2026-12-22',3999)");
  await recordLive(db,req({visitor:id}),day);await recordLive(db,req({visitor:"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}),day);
  assert.equal(db.sql.prepare("SELECT events FROM cms_analytics_live_budget").get().events,4000);
  const live=await realtimeReport(db,true,day);assert.equal(live.active,1);assert.equal(live.limited,true);
  await recordLive(db,req({visitor:id}),new Date("2026-12-23T00:01:00Z"));assert.equal(db.sql.prepare("SELECT events FROM cms_analytics_live_budget").get().events,1);
 }finally{db.sql.close()}
});
test("realtime staging is isolated and cross-origin requests rejected without writes",async()=>{
 const origin="https://solusi-sertifikat-site.naufalhawari001.workers.dev";for(const [o,status] of [[origin,204],["https://evil.test",403]])assert.equal((await site.fetch(new Request(origin+"/_ss/live",{method:"POST",headers:{Origin:o,"User-Agent":"Mozilla"}}),{})).status,status);
});
