import test from "node:test";
import assert from "node:assert/strict";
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
   const r=await site.fetch(req,{REGISTRATION:{fetch:async(url,init)=>{
     assert.equal(new URL(url).pathname,"/health");assert.equal(new URL(url).search,"");
     assert.deepEqual(init,{redirect:"manual"});
     return Response.json({ok:true,registrationOpen:open,extra:"internal"});
   }}});
   assert.equal(r.headers.get("Cache-Control"),"no-store");
   assert.deepEqual(await r.json(),{open});
 }
 assert.equal((await site.fetch(req,{})).status,503);
});
