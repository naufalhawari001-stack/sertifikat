import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "./worker.mjs";
import { requirements, identity, validatedFiles, validSignature, esc, POP } from "./validation.mjs";
const origin="https://pendaftaran.solusi-sertifikat.com";
function envFixture(){
  const db=new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./migrations/0001_registration.sql",import.meta.url),"utf8"));
  function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
  const DB={prepare:prepared,async batch(stmts){db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out;}catch(e){db.exec("ROLLBACK");throw e;}}};
  const objects=new Map();let failure=false;
  const FILES={async put(key,stream){if(failure)throw Error("provider failure");objects.set(key,new Uint8Array(await new Response(stream).arrayBuffer()));},async delete(keys){for(const k of Array.isArray(keys)?keys:[keys])objects.delete(k)},async get(key){return objects.has(key)?{body:objects.get(key)}:null}};
  const env={DB,FILES,PUBLIC_HOST:new URL(origin).hostname,REGISTRATION_ENABLED:"true",TURNSTILE_SECRET_KEY:"test",TURNSTILE_SITE_KEY:"test",ACCESS_ISSUER:"https://testing.cloudflareaccess.com",ACCESS_AUD:"test-aud",ADMIN_EMAILS:"admin@example.test",R2_BUDGET_BYTES:"1048576"};
  return {env,db,objects,fail:()=>{failure=true}};
}
function form(program=POP){
  const data=new FormData();
  for(const [k,v] of Object.entries({program,nama:"Peserta Uji",nik:"0000000000000000",tempatLahir:"Kota Uji",tanggalLahir:"1999-01-01",email:"peserta@example.test",nomorWa:"081234567890",jumlahBawahan:"2",consent:"yes",requestId:crypto.randomUUID()}))data.set(k,v);
  for(const d of requirements(program).docs){const image=d.id==="pasFoto";data.set(d.id,new File([new Uint8Array(image?[255,216,255,0]:[37,80,68,70,45,0])],image?"synthetic.jpg":"synthetic.pdf",{type:image?"image/jpeg":"application/pdf"}));}
  return data;
}
const request=(data,headerOrigin=origin)=>new Request(origin+"/api/registrations",{method:"POST",headers:{Origin:headerOrigin,"X-Turnstile-Token":"test-token"},body:data});
test("validasi persyaratan POP dan non-POP, format berkas, escaping",async()=>{
  assert.equal(requirements(POP).docs.length,17);assert.equal(requirements("Ahli K3 Umum").docs.length,9);
  assert.equal(identity(form()).nik,"0000000000000000");
  assert.equal((await validatedFiles(form(),requirements(POP).docs)).files.length,17);
  const bad=form();bad.set("nik","123");assert.throws(()=>identity(bad));
  const badFile=form();badFile.set("ekTP",new File(["not pdf"],"fake.pdf",{type:"application/pdf"}));await assert.rejects(validatedFiles(badFile,requirements(POP).docs));
  assert.equal(validSignature(new Uint8Array([37,80,68,70,45]),"application/pdf","pasFoto"),false);
  assert.equal(esc("<script>"),"&lt;script&gt;");
});
test("guard closed, wrong origin, anonymous admin and host denied",async()=>{
  const {env}=envFixture();
  assert.equal((await worker.fetch(request(form()),env)).status,503);
  assert.equal((await worker.fetch(request(form(),"https://evil.example"),env)).status,403);
  assert.equal((await worker.fetch(new Request(origin+"/admin"),env)).status,403);
  assert.equal((await worker.fetch(new Request(origin+"/admin",{headers:{"Cf-Access-Jwt-Assertion":"not-a-jwt"}}),env)).status,403);
  assert.equal((await worker.fetch(new Request("https://wrong.example/admin"),env)).status,403);
  const p=await worker.fetch(new Request(origin),env);assert.match(await p.text(),/Pendaftaran belum dibuka/);
});
test("submit full POP, D1 references and R2 contents; idempotent retry; quota and rollback",async()=>{
  const old=globalThis.fetch;globalThis.fetch=async()=>new Response(JSON.stringify({success:true,hostname:new URL(origin).hostname,action:"registration"}));
  try{
    const {env,db,objects,fail}=envFixture(); db.exec("UPDATE registration_guard SET manual_pause=0");
    const data=form();const res=await worker.fetch(request(data),env);assert.equal(res.status,201,await res.clone().text());const out=await res.json();
    assert.equal(db.prepare("SELECT status FROM registrations WHERE id=?").get(out.reference).status,"submitted");assert.equal(objects.size,17);
    assert.equal(db.prepare("SELECT count(*) as n FROM registration_files").get().n,17);
    assert.equal((await worker.fetch(request(data),env)).status,200);assert.equal(objects.size,17);
    const g=await worker.fetch(new Request(origin),env);const page=await g.text();assert.match(page,/method="post" action="\/api\/registrations"/);assert.ok(!page.includes("Peserta Uji"));
    env.R2_BUDGET_BYTES="1";assert.equal((await worker.fetch(request(form()),env)).status,503);
    env.R2_BUDGET_BYTES="1048576";fail();assert.equal((await worker.fetch(request(form()),env)).status,503);
    const failed=db.prepare("SELECT * FROM registrations WHERE status='failed'").get();assert.equal(failed.nik,"");assert.equal(failed.reserved_bytes,0);assert.equal(objects.size,17);
  }finally{globalThis.fetch=old;}
});

test("signed Access JWT permits authorized admin; wrong audience, expired, forged or unlisted email rejected",async()=>{
  const {env}=envFixture();
  const pair=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
  const jwk={...await crypto.subtle.exportKey("jwk",pair.publicKey),kid:"testkey"};
  const b64=v=>Buffer.from(v).toString("base64url");
  const token=async(overrides={})=>{
    const head=b64(JSON.stringify({alg:"RS256",kid:"testkey"})),payload=b64(JSON.stringify({iss:env.ACCESS_ISSUER,aud:[env.ACCESS_AUD],exp:Math.floor(Date.now()/1000)+300,email:"admin@example.test",...overrides}));
    const sig=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",pair.privateKey,new TextEncoder().encode(head+"."+payload));return head+"."+payload+"."+b64(new Uint8Array(sig));
  };
  const old=globalThis.fetch;globalThis.fetch=async()=>new Response(JSON.stringify({keys:[jwk]}));
  try{
    const req=t=>new Request(origin+"/admin",{headers:{"Cf-Access-Jwt-Assertion":t}});
    const {loadKeys}=await import("./access.mjs");
    const live=globalThis.fetch;
    globalThis.fetch=async(url,opts)=>{assert.equal(opts.redirect,'manual');return new Response(null,{status:302,headers:{Location:'https://other.example'}})};
    assert.equal(await loadKeys(env.ACCESS_ISSUER,{}),null);
    globalThis.fetch=async()=>new Response("",{status:503});
    const backup={issuer:env.ACCESS_ISSUER,at:Date.now(),keys:[jwk]};
    const fallback=changes=>loadKeys(env.ACCESS_ISSUER,{ACCESS_JWKS:JSON.stringify({...backup,...changes})});
    assert.equal(await fallback({at:Date.now()-86400001}),null);
    assert.equal(await fallback({issuer:"https://other.cloudflareaccess.com"}),null);
    assert.equal(await loadKeys(env.ACCESS_ISSUER,{}),null);
    env.ACCESS_JWKS=JSON.stringify(backup);
    const valid=await token();assert.equal((await worker.fetch(req(valid),env)).status,200);
    assert.equal((await worker.fetch(req(await token({aud:["wrong"]})),env)).status,403);
    assert.equal((await worker.fetch(req(await token({exp:1})),env)).status,403);
    assert.equal((await worker.fetch(req(await token({email:"other@example.test"})),env)).status,403);
    globalThis.fetch=live;assert.equal((await loadKeys(env.ACCESS_ISSUER,{})).keys[0].kid,jwk.kid);
    assert.equal((await worker.fetch(req(valid),env)).headers.get("Referrer-Policy"),"same-origin");
    const csrf=new Request(origin+"/admin/cms/builder/create",{method:"POST",headers:{"Cf-Access-Jwt-Assertion":valid,Origin:"null"}});
    assert.equal((await worker.fetch(csrf,{...env,CMS_DB:{}})).status,403);
    const cookie=(jwt,extra={})=>new Request(origin+"/admin",{headers:{Cookie:"other=x; CF_Authorization="+jwt,...extra}});
    assert.equal((await worker.fetch(cookie(valid),env)).status,200);
    assert.equal((await worker.fetch(cookie(valid,{"Cf-Access-Jwt-Assertion":"invalid"}),env)).status,403);
    for(const claims of [{iss:"https://other.cloudflareaccess.com"},{aud:"wrong"},{nbf:Date.now()},{email:["admin@example.test"]},{exp:1}]){
      assert.equal((await worker.fetch(cookie(await token(claims)),env)).status,403);
    }
    const parts=valid.split(".");parts[2]="AA";assert.equal((await worker.fetch(req(parts.join(".")),env)).status,403);
  }finally{globalThis.fetch=old;}
});

