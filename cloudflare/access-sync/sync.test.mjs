import test from "node:test";
import assert from "node:assert/strict";
import {synchronize,default as worker} from "./worker.mjs";

const owner="owner@example.test",editor="editor@example.test",old="disabled@example.test";
function fixture({rows=[{email:owner,role:"super_admin",protected:1},{email:editor,role:"editor",protected:0}],include=[owner,old].map(email=>({email:{email}})),app={},providerType="onetimepin",policies,failWrite=false}={}){
 const calls=[],writes=[],heartbeats=[];
 const env={PRIMARY_EMAIL:owner,ACCESS_TOKEN:"fixture-only",CMS_DB:{prepare(sql){
  if(sql.startsWith("SELECT"))return {async all(){return {results:rows}}};
  return {bind(...args){return{async run(){heartbeats.push(args)}}}};
 }}};
 const fetcher=async(url,options)=>{
  const target=new URL(url),path=target.pathname;
  // Older Workers compatibility dates reject the "error" redirect mode
  // before sending any request. Manual mode must be used and no redirect
  // may be followed with the restricted Authorization header.
  assert.equal(options.redirect,"manual");
  assert.equal(target.origin,"https://api.cloudflare.com");
  calls.push({path,method:options.method});
  let data;
  if(options.method==="PUT"){
   if(failWrite)return new Response("",{status:403});
   writes.push(JSON.parse(options.body));data={};
  }else if(path.endsWith("/identity_providers"))data=[{id:"otp",type:providerType}];
  else if(path.endsWith("/policies"))data=policies??[{id:"b529f632-f430-4d5d-9781-4e0871b621e8",name:"CMS only",decision:"allow",include,exclude:[],require:[],precedence:1}];
  else data={name:"Solusi Sertifikat Admin CMS",domain:"solusi-sertifikat-registration.naufalhawari001.workers.dev/admin",allowed_idps:["otp"],...app};
  return Response.json({success:true,result:data});
 };
 return {env,fetcher,calls,writes,heartbeats};
}
test("cron adds newly approved account and removes disabled account, never grants everyone",async()=>{
 const f=fixture();const result=await synchronize(f.env,f.fetcher,123);
 assert.deepEqual(result,{updated:true,activeUsers:2});
 assert.deepEqual(f.writes[0].include,[editor,owner].map(email=>({email:{email}})));
 assert.deepEqual(f.heartbeats,[[123,2]]);
});
test("matching allowlist is not rewritten",async()=>{
 const f=fixture({include:[owner,editor].map(email=>({email:{email}}))});
 assert.equal((await synchronize(f.env,f.fetcher)).updated,false);assert.equal(f.writes.length,0);assert.equal(f.heartbeats.length,1);
});
test("unexpected app, identity provider, policy, primary, malformed email and cap fail closed",async()=>{
 for(const options of [
  {app:{domain:"other.example.test"}},{providerType:"saml"},
  {include:[{everyone:{}}]},{include:[{email:{email:editor}}]},{policies:[]},
  {rows:[{email:editor,role:"editor",protected:0}]},
  {rows:[{email:owner,role:"super_admin",protected:1},{email:"bad",role:"editor",protected:0}]},
  {rows:[{email:owner,role:"super_admin",protected:1},...Array.from({length:44},(_,i)=>({email:"user"+i+"@example.test",role:"editor",protected:0}))]}
 ]){
  const f=fixture(options);await assert.rejects(()=>synchronize(f.env,f.fetcher));assert.equal(f.writes.length,0);assert.equal(f.heartbeats.length,0);
 }
});
test("API failure does not write a false success heartbeat",async()=>{
 const f=fixture({failWrite:true});await assert.rejects(()=>synchronize(f.env,f.fetcher));assert.equal(f.heartbeats.length,0);
});
test("cron worker has no public HTTP interface",async()=>{assert.equal(worker.fetch().status,404)});

test("redirects are fail-closed without contacting an unverified token destination",async()=>{
 for(const response of [
  new Response(null,{status:302,headers:{Location:"https://unverified.example.test/collect"}}),
  new Response(null,{status:307,headers:{Location:"https://unverified.example.test/collect"}}),
  Object.defineProperty(Response.json({success:true,result:{}}),"redirected",{value:true})
 ]){
  const f=fixture(),calls=[];
  await assert.rejects(()=>synchronize(f.env,async(url,options)=>{
   calls.push(new URL(url).origin);assert.equal(options.redirect,"manual");return response;
  }),/Access API redirect rejected/);
  assert.deepEqual(calls,["https://api.cloudflare.com"]);assert.equal(f.writes.length,0);assert.equal(f.heartbeats.length,0);
 }
});
test("transport and invalid API responses are sanitized and never create a success heartbeat",async()=>{
 for(const [fetcher,message] of [
  [async()=>{throw new TypeError("synthetic private payload");},/Access API unavailable \(transport\)/],
  [async()=>{throw new DOMException("synthetic private payload","TimeoutError");},/Access API unavailable \(timeout\)/],
  [async()=>new Response("synthetic private payload"),/Access API invalid response/]
 ]){
  const f=fixture();
  await assert.rejects(()=>synchronize(f.env,fetcher),error=>message.test(error.message)&&!error.message.includes("synthetic private payload"));
  assert.equal(f.writes.length,0);assert.equal(f.heartbeats.length,0);
 }
});
