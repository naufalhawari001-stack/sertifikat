import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "./worker.mjs";
import { getProgramRequirements, getUploadRequirements, programRequirements, portfolioCode, K3_UMUM, k3ParticipantRequirements } from "../../lib/training-registration.ts";
import { requirements, identity, validatedFiles, validSignature, esc, POP, MAX_FILE, MAX_TOTAL } from "./validation.mjs";
const origin="https://pendaftaran.solusi-sertifikat.com";
function envFixture(){
  const db=new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./migrations/0001_registration.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("./migrations/0002_program_status.sql",import.meta.url),"utf8"));
 db.exec(readFileSync(new URL("./migrations/0003_registration_notifications.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("./migrations/0004_registration_editor.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("./migrations/0005_registration_examples.sql",import.meta.url),"utf8"));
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
function form(program=POP,company=false){
  const data=new FormData();
  for(const [k,v] of Object.entries({program,nama:"Peserta Uji",nik:"0000000000000000",tempatLahir:"Kota Uji",tanggalLahir:"1999-01-01",email:"peserta@example.test",nomorWa:"081234567890",jumlahBawahan:"2",consent:"yes",requestId:crypto.randomUUID()}))data.set(k,v);
  if(!requirements(program).requiresSubordinates)data.delete("jumlahBawahan");
  if(program===K3_UMUM){data.set("utusanPerusahaan",company?"yes":"no");data.set("k3Eligibility","yes");data.set("k3Gender","Laki-laki");data.set("k3Education","D3");data.set("k3School","Kampus Uji");}
  for(const d of requirements(program,company).docs.filter(d=>d.required!==false)){const image=d.id==="pasFoto";data.set(d.id,new File([new Uint8Array(image?[255,216,255,0]:[37,80,68,70,45,0])],image?"synthetic.jpg":"synthetic.pdf",{type:image?"image/jpeg":"application/pdf"}));}
  return data;
}
const request=(data,headerOrigin=origin)=>new Request(origin+"/api/registrations",{method:"POST",headers:{Origin:headerOrigin,"X-Turnstile-Token":"test-token"},body:data});
test("validasi persyaratan POP dan non-POP, format berkas, escaping",async()=>{
  assert.equal(requirements(POP).docs.length,17);assert.equal(requirements("Ahli K3 Umum").docs.length,6);
  assert.equal(identity(form()).nik,"0000000000000000");
  assert.equal((await validatedFiles(form(),requirements(POP).docs)).files.length,17);
  const bad=form();bad.set("nik","123");assert.throws(()=>identity(bad));
  for(const email of ["participant@example.test,other@example.test","Name<participant@example.test>","participant@example.test\nBcc:other@example.test","participant@exa,mple.test"]){const invalid=form();invalid.set("email",email);assert.throws(()=>identity(invalid));}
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
    assert.equal(db.prepare("SELECT admin_state FROM registration_notifications WHERE registration_id=?").get(out.reference).admin_state,"pending");
    assert.equal(db.prepare("SELECT participant_state FROM registration_notifications WHERE registration_id=?").get(out.reference).participant_state,"pending");
    assert.equal((await worker.fetch(request(data),env)).status,200);assert.equal(objects.size,17);assert.equal(db.prepare("SELECT COUNT(*) n FROM registration_notifications").get().n,1);
    const g=await worker.fetch(new Request(origin),env);const page=await g.text();assert.match(page,/method="post" action="\/api\/registrations"/);assert.ok(!page.includes("Peserta Uji"));
    env.R2_BUDGET_BYTES="1";assert.equal((await worker.fetch(request(form()),env)).status,503);
    env.R2_BUDGET_BYTES="1048576";fail();assert.equal((await worker.fetch(request(form()),env)).status,503);
    const failed=db.prepare("SELECT * FROM registrations WHERE status='failed'").get();assert.equal(failed.nik,"");assert.equal(failed.reserved_bytes,0);assert.equal(objects.size,17);assert.equal(db.prepare("SELECT COUNT(*) n FROM registration_notifications").get().n,1);
  }finally{globalThis.fetch=old;}
});

test("signed Access JWT permits authorized admin; wrong audience, expired, forged or unlisted email rejected",async()=>{
  const {env}=envFixture();
  const pair=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
  const jwk={...await crypto.subtle.exportKey("jwk",pair.publicKey),kid:"testkey"};
  const b64=v=>Buffer.from(v).toString("base64url");
  const token=async(overrides={})=>{
    const head=b64(JSON.stringify({alg:"RS256",kid:"testkey"})),payload=b64(JSON.stringify({iss:env.ACCESS_ISSUER,aud:[env.ACCESS_AUD],exp:Math.floor(Date.now()/1000)+300,iat:Math.floor(Date.now()/1000),email:"admin@example.test",...overrides}));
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
    assert.equal((await worker.fetch(csrf,env)).status,403);
    const cookie=(jwt,extra={})=>new Request(origin+"/admin",{headers:{Cookie:"other=x; CF_Authorization="+jwt,...extra}});
    assert.equal((await worker.fetch(cookie(valid),env)).status,200);
    assert.equal((await worker.fetch(cookie(valid,{"Cf-Access-Jwt-Assertion":"invalid"}),env)).status,403);
    for(const claims of [{iss:"https://other.cloudflareaccess.com"},{aud:"wrong"},{nbf:Date.now()},{email:["admin@example.test"]},{exp:1}]){
      assert.equal((await worker.fetch(cookie(await token(claims)),env)).status,403);
    }
    const parts=valid.split(".");parts[2]="AA";assert.equal((await worker.fetch(req(parts.join(".")),env)).status,403);
  }finally{globalThis.fetch=old;}
});


test("RBAC with verified OTP claims: create, log in, role changes, CSRF, disable old sessions, protected primary",async()=>{
 const {env,db}=envFixture();
 const pair=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
 env.ACCESS_ISSUER="https://rbac-testing.cloudflareaccess.com";
 const jwk={...await crypto.subtle.exportKey("jwk",pair.publicKey),kid:"rbac-key"};
 const now=Math.floor(Date.now()/1000),b64=v=>Buffer.from(v).toString("base64url");
 async function jwt(email,iat=now){const h=b64(JSON.stringify({alg:"RS256",kid:jwk.kid})),p=b64(JSON.stringify({iss:env.ACCESS_ISSUER,aud:[env.ACCESS_AUD],exp:now+3600,iat,email}));return h+"."+p+"."+b64(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",pair.privateKey,new TextEncoder().encode(h+"."+p))))}
 const old=globalThis.fetch;globalThis.fetch=async()=>new Response(JSON.stringify({keys:[jwk]}));
 try{
  const root=await jwt("admin@example.test"),newEmail="editor@example.test",newJWT=await jwt(newEmail,now+2);
  const req=(p,t,fields=null,requestOrigin=origin)=>{const body=fields?new URLSearchParams(fields).toString():null;return new Request(origin+p,{method:fields?"POST":"GET",headers:{"Cf-Access-Jwt-Assertion":t,...(fields?{Origin:requestOrigin,"Content-Type":"application/x-www-form-urlencoded","Content-Length":String(Buffer.byteLength(body))}:{})},...(fields?{body}:{})})};
  const read=(p,t)=>worker.fetch(req(p,t),env);
  const post=(p,t,f,o)=>worker.fetch(req(p,t,f,o),env);
  const base="/admin/cms";
  assert.equal((await read(base+"/users",newJWT)).status,403);
  assert.equal((await read(base+"/users",root)).status,200);
  assert.equal((await post(base+"/users/add",root,{email:newEmail,name:"Uji Editor",role:"editor"})).status,303);
  assert.equal((await post(base+"/users/add",root,{email:newEmail,name:"Duplikat",role:"editor"})).status,409);
  assert.equal((await read(base+"/users",newJWT)).status,403);
  assert.equal((await read(base+"/articles",newJWT)).status,200);
  assert.ok(db.prepare("SELECT last_login FROM cms_users WHERE email=?").get(newEmail).last_login);
  assert.equal((await read("/admin",newJWT)).status,403);
  // Individual registration controls are independent; only registration writers can change them.
  const programRoute="/admin/program-status",p3k="Petugas P3K";
  db.exec("UPDATE registration_guard SET manual_pause=0; UPDATE registration_program_status SET paused=1");
  const health=async()=>await (await worker.fetch(new Request(origin+"/health"),env)).json();
  assert.equal((await health()).registrationOpen,false);
  assert.equal((await post(programRoute,newJWT,{program:POP,action:"open"})).status,403);
  assert.equal((await post(programRoute,root,{program:POP,action:"open"},"https://evil.test")).status,403);
  assert.equal((await post(programRoute,root,{program:"Program tidak dikenal",action:"open"})).status,400);
  assert.equal((await post(programRoute,root,{program:POP,action:"delete"})).status,400);
  assert.equal((await post(programRoute,root,{program:POP,action:"open"})).status,303);
  assert.equal((await post(programRoute,root,{program:K3_UMUM,action:"open"})).status,303);
  assert.equal((await health()).programs[POP],true);
  assert.equal((await health()).programs[K3_UMUM],true);
  assert.equal((await health()).programs[p3k],false);
  assert.equal((await post(programRoute,root,{program:POP,action:"open"})).status,303);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM registration_audit WHERE action=?").get("program:open:"+POP).n,1);
  const panel=await (await read("/admin",root)).text();
  assert.match(panel,/Buka \/ tutup pendaftaran per program/);
  assert.match(panel,/data-registration-program="Petugas P3K"/);
  assert.match(panel,/Riwayat pengaturan pendaftaran/);
  assert.equal((await post(programRoute,root,{program:POP,action:"close"})).status,303);
  assert.equal((await health()).programs[POP],false);
  assert.equal((await health()).programs[K3_UMUM],true);
  assert.equal((await post(base+"/users/edit",root,{email:newEmail,name:"Uji Administrator",role:"administrator"})).status,303);
  const writerJWT=await jwt(newEmail,now+3);
  assert.equal((await read("/admin",writerJWT)).status,200);
  assert.equal((await post(programRoute,writerJWT,{program:POP,action:"open"})).status,303);
  assert.equal((await post("/admin/pause",writerJWT,{pause:"1"})).status,403);
  assert.equal((await post("/admin/pause",root,{pause:"1"})).status,303);
  assert.equal((await health()).registrationOpen,false);
  assert.equal(db.prepare("SELECT paused FROM registration_program_status WHERE program=?").get(K3_UMUM).paused,0);
  assert.equal((await post("/admin/pause",root,{pause:"0"})).status,303);
  assert.equal((await health()).programs[K3_UMUM],true);
  db.prepare("INSERT INTO cms_role_permissions(role,permission,enabled) VALUES('administrator','registration.write',0)").run();
  assert.equal((await post(programRoute,writerJWT,{program:POP,action:"close"})).status,403);
  assert.ok(!(await (await read("/admin",writerJWT)).text()).includes('action="/admin/program-status"'));
  assert.equal((await post(base+"/users/edit",root,{email:newEmail,name:"Uji Editor",role:"editor"})).status,303);

  assert.equal((await post(base+"/users/edit",newJWT,{email:newEmail,name:"Eskalasi",role:"administrator"})).status,403);
  assert.equal((await post(base+"/users/edit",root,{email:newEmail,name:"CSRF",role:"administrator"},"https://attacker.example")).status,403);
  assert.equal((await post(base+"/users/status",root,{email:"admin@example.test",action:"disable"})).status,409);
  assert.equal((await post(base+"/users/status",root,{email:"admin@example.test",action:"delete"})).status,409);
  assert.equal((await post(base+"/users/edit",root,{email:"admin@example.test",name:"Owner",role:"author"})).status,409);
  assert.equal((await post(base+"/users/edit",root,{email:newEmail,name:"Uji Author",role:"author"})).status,303);
  assert.equal((await read(base+"/builder",newJWT)).status,403);
  assert.equal((await post(base+"/articles/save",newJWT,{intent:"publish",key:""})).status,403);
  assert.equal((await post(base+"/builder/save",newJWT,{intent:"draft",key:"site"})).status,403);
  assert.equal((await read(base+"/articles/edit?id=legacy-post",newJWT)).status,403);
  db.prepare("INSERT INTO cms_builder_items(key,kind,draft_json,updated_at) VALUES('page:test-article','page',?,?)").run(JSON.stringify({title:"Test",route:"/berita/test-article",article:{body:"Test"}}),Date.now());
  assert.equal((await read(base+"/articles/edit?key=page:test-article",newJWT)).status,403);
  db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) VALUES(?,'article-save','page:test-article',?)").run(newEmail,Date.now());
  assert.equal(db.prepare("SELECT owner_email FROM cms_content_owners WHERE item_key='page:test-article'").get().owner_email,newEmail);
  assert.equal((await read(base+"/articles/edit?key=page:test-article",newJWT)).status,200);
  assert.equal((await post(base+"/users/status",root,{email:newEmail,action:"disable"})).status,303);
  assert.equal((await read(base+"/articles",newJWT)).status,403);
  assert.equal((await read(base+"/articles",await jwt(newEmail,now+3))).status,403);
  assert.equal((await post(base+"/users/status",root,{email:newEmail,action:"enable"})).status,303);
  const stale=await jwt(newEmail,now-1);
  assert.equal((await read(base+"/articles",stale)).status,403);
  assert.equal((await read(base+"/articles",await jwt(newEmail,now+3))).status,200);
  assert.equal((await post(base+"/roles",root,{role:"author",permission:"articles.publish"})).status,303);
  assert.equal((await read(base+"/articles",await jwt(newEmail,now+3))).status,403);
  assert.equal((await post(base+"/users/status",root,{email:newEmail,action:"delete"})).status,303);
  assert.equal((await read(base+"/articles",newJWT)).status,403);
  assert.equal(db.prepare("SELECT status FROM cms_users WHERE email=?").get(newEmail).status,"deleted");
  assert.ok(db.prepare("SELECT COUNT(*) n FROM cms_audit WHERE action LIKE 'user-%'").get().n>=5);
  assert.throws(()=>db.prepare("DELETE FROM cms_users WHERE email='admin@example.test'").run());
 }finally{globalThis.fetch=old}
});

test("POP, POM and POU requirements match the supplied portfolio structure and appear before identity",async()=>{
  const {env,db}=envFixture();
  try {
    assert.equal(getProgramRequirements("constructor"),undefined);
    assert.equal(getProgramRequirements("Ahli K3 Umum"),undefined);
    for(const [program,req] of Object.entries(programRequirements)){
      const count={POP:12,POM:11,POU:9}[req.code];
      assert.equal(req.eligibility.length+req.documents.length,count);
      assert.equal(req.evidence.length,8);
      assert.equal(new Set(req.evidence).size,8);
      assert.equal(!!req.warning,req.code==="POP");
      assert.equal(!!req.alternativeEligibility,req.code==="POP");
      assert.equal(!!req.documents.find(d=>d.startsWith("SK jabatan")),req.code!=="POU");
      assert.equal(requirements(program).docs.length,{POP:17,POM:18,POU:16}[req.code]);
      for(const open of [false,true]){
        db.exec("UPDATE registration_guard SET manual_pause="+(open?0:1));
        const response=await worker.fetch(new Request(origin+"/pendaftaran?program="+encodeURIComponent(program)),env);
        assert.equal(response.status,200);
        const page=await response.text();
        const visible=page.match(/<section class="card requirement-panel" data-requirements-program="([^"]+)">/g);
        assert.equal(visible.length,1);
        assert.ok(visible[0].includes(program));
        assert.ok(page.indexOf(visible[0])<page.indexOf('name="nama"'));
        const block=page.slice(page.indexOf(visible[0]),page.indexOf("</section>",page.indexOf(visible[0])));
        for(let i=0;i<8;i++)assert.ok(block.includes(portfolioCode(i))&&block.includes(esc(req.evidence[i])));
        assert.equal(page.includes('id="personal" disabled'),!open);
        const upload=page.match(/<div class="upload-panel" data-upload-program="([^"]+)" data-upload-count="(\d+)">/g);
        assert.equal(upload.length,1);
        assert.ok(upload[0].includes(program));
        assert.ok(upload[0].includes('data-upload-count="'+requirements(program).docs.length+'"'));
        assert.equal(page.includes('id="supervisor-field" hidden'),req.code==="POU");

      }
    }
    assert.match(getProgramRequirements(POP).warning,/smelter\/industri/);
    assert.match(getProgramRequirements("Pengawas Operasional Madya (POM)").eligibility[2],/POP.*masih aktif/);
    assert.match(getProgramRequirements("Pengawas Operasional Utama (POU)").eligibility[1],/POM.*masih aktif/);
  }finally{db.close()}
});

test("each BNSP scheme requires exactly its own documents and persists correct labels and R2 objects",async()=>{
  const old=globalThis.fetch;
  globalThis.fetch=async()=>new Response(JSON.stringify({success:true,hostname:new URL(origin).hostname,action:"registration"}));
  const {env,db,objects}=envFixture();
  try {
    db.exec("UPDATE registration_guard SET manual_pause=0");
    const counts={POP:17,POM:18,POU:16};
    let total=0;
    for(const [program,req] of Object.entries(programRequirements)){
      const upload=getUploadRequirements(program),docs=requirements(program).docs;
      assert.equal(docs.length,counts[req.code]);
      assert.equal(new Set(docs.map(d=>d.id)).size,docs.length);
      assert.equal(upload.evidence.length,8);
      assert.deepEqual(upload.evidence.map(d=>d.id),["br01","br02","br03","br04","br05","br06","br07","br08"]);
      assert.deepEqual(upload.evidence.map(d=>d.label),req.evidence.map((label,i)=>portfolioCode(i)+" — "+label));
      assert.match(upload.basic.find(d=>d.id==="ekTP").label,/E-KTP \/ SIM \/ paspor/);
      assert.equal(upload.basic.some(d=>d.id==="ijazah"),req.code!=="POU");
      assert.equal(upload.basic.some(d=>d.id==="skJabatan"),req.code!=="POU");
      assert.equal(upload.requiresSubordinates,req.code!=="POU");
      if(req.code!=="POP")assert.match(upload.basic.find(d=>d.id==="sertifikatKompetensi").label,req.code==="POM"?/\(POP\).*masih aktif/:/\(POM\).*masih aktif/);
      else assert.ok(!upload.basic.some(d=>d.id==="sertifikatKompetensi"));
      const good=form(program);
      assert.equal(identity(good).jumlahBawahan,req.code==="POU"?0:2);
      // Every missing document, duplicate field and mismatched/non-selected field is rejected.
      for(const doc of docs){const incomplete=form(program);incomplete.delete(doc.id);await assert.rejects(validatedFiles(incomplete,docs),/Berkas wajib/);}
      const missing=form(program);missing.delete("br08");
      assert.equal((await worker.fetch(request(missing),env)).status,400);
      const duplicate=form(program);duplicate.append("br01",duplicate.get("br01"));
      assert.equal((await worker.fetch(request(duplicate),env)).status,400);
      const extra=form(program);extra.set(req.code==="POU"?"skJabatan":req.code==="POP"?"sertifikatKompetensi":"unknown",extra.get("br01"));
      assert.equal((await worker.fetch(request(extra),env)).status,400);
      const fake=form(program);fake.set("br01",new File(["not a pdf"],"fake.pdf",{type:"application/pdf"}));
      assert.equal((await worker.fetch(request(fake),env)).status,400);
      const wrongPhoto=form(program);wrongPhoto.set("pasFoto",wrongPhoto.get("br01"));
      assert.equal((await worker.fetch(request(wrongPhoto),env)).status,400);
      assert.equal(objects.size,total);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM registrations WHERE program=?").get(program).n,0);
      const response=await worker.fetch(request(good),env);
      assert.equal(response.status,201,await response.clone().text());
      const {reference}=await response.json();
      const row=db.prepare("SELECT status,program,jumlah_bawahan,reserved_objects,reserved_bytes FROM registrations WHERE id=?").get(reference);
      assert.equal(row.status,"submitted");assert.equal(row.program,program);assert.equal(row.reserved_objects,counts[req.code]);assert.equal(row.jumlah_bawahan,req.code==="POU"?0:2);
      const files=db.prepare("SELECT kind,label,object_key,bytes FROM registration_files WHERE registration_id=? ORDER BY kind").all(reference);
      assert.equal(files.length,counts[req.code]);
      let bytes=0;
      for(const file of files){
        assert.equal(file.label,docs.find(d=>d.id===file.kind).label);
        assert.equal(file.object_key,"registrations/"+reference+"/"+file.kind);
        assert.equal(objects.get(file.object_key).byteLength,file.bytes);
        bytes+=file.bytes;
      }
      assert.equal(row.reserved_bytes,bytes);
      total+=counts[req.code];assert.equal(objects.size,total);
      assert.equal((await worker.fetch(request(good),env)).status,200);
      assert.equal((await worker.fetch(new Request(origin+"/admin/registrations/"+reference+"/file/br01"),env)).status,403);
    }
    assert.equal(total,51);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM registrations").get().n,3);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM registration_files").get().n,51);
    // Authenticated admin can review/download newly supported certificates and BRs.
    const pair=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
    const jwk={...await crypto.subtle.exportKey("jwk",pair.publicKey),kid:"upload-admin-fixture"};
    const b64=value=>Buffer.from(value).toString("base64url");
    const now=Math.floor(Date.now()/1000),head=b64(JSON.stringify({alg:"RS256",kid:jwk.kid})),payload=b64(JSON.stringify({iss:env.ACCESS_ISSUER,aud:[env.ACCESS_AUD],exp:now+300,iat:now,email:"admin@example.test"}));
    const signature=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",pair.privateKey,new TextEncoder().encode(head+"."+payload));
    const token=head+"."+payload+"."+b64(new Uint8Array(signature));
    globalThis.fetch=async()=>new Response(JSON.stringify({keys:[jwk]}));
    for(const [program,req] of Object.entries(programRequirements)){
      const row=db.prepare("SELECT id FROM registrations WHERE program=?").get(program);
      const authorized=path=>new Request(origin+"/admin/registrations/"+row.id+path,{headers:{"Cf-Access-Jwt-Assertion":token}});
      const detail=await worker.fetch(authorized(""),env);
      assert.equal(detail.status,200);
      const content=await detail.text();
      if(req.code==="POU")assert.match(content,/Tidak diwajibkan/);
      if(req.code!=="POP"){
        assert.ok(content.includes(esc(getUploadRequirements(program).basic.find(d=>d.id==="sertifikatKompetensi").label)));
        const certificate=await worker.fetch(authorized("/file/sertifikatKompetensi"),env);
        assert.equal(certificate.status,200);assert.match(certificate.headers.get("Content-Disposition"),/sertifikatKompetensi\.pdf/);
        assert.equal(new Uint8Array(await certificate.arrayBuffer()).byteLength,6);
      }
      const evidence=await worker.fetch(authorized("/file/br08"),env);
      assert.equal(evidence.status,200);assert.match(evidence.headers.get("Content-Disposition"),/br08\.pdf/);
    }

  }finally{globalThis.fetch=old;db.close();}
});

test("upload limits and identity are enforced independently of frontend scheme changes",async()=>{
  const POM="Pengawas Operasional Madya (POM)",POU="Pengawas Operasional Utama (POU)";
  const bad=form(POM);bad.delete("jumlahBawahan");assert.throws(()=>identity(bad));
  const zero=form(POM);zero.set("jumlahBawahan","0");assert.throws(()=>identity(zero));
  assert.equal(identity(form(POU)).jumlahBawahan,0);
  // Petugas P3K retains its prior upload schema.
  for(const program of ["Petugas P3K"]){
    assert.equal(requirements(program).docs.length,9);
    assert.equal((await validatedFiles(form(program),requirements(program).docs)).files.length,9);
  }
  const tooBig=form(POM);tooBig.set("br01",new File([new Uint8Array(MAX_FILE+1)],"large.pdf",{type:"application/pdf"}));
  await assert.rejects(validatedFiles(tooBig,requirements(POM).docs),/3 MB/);
  const large=form(POU),pdf=new Uint8Array(MAX_FILE);pdf.set([37,80,68,70,45]);
  for(const doc of requirements(POU).docs.filter(d=>d.id!=="pasFoto").slice(0,Math.floor(MAX_TOTAL/MAX_FILE)+1))large.set(doc.id,new File([pdf],"large.pdf",{type:"application/pdf"}));
  await assert.rejects(validatedFiles(large,requirements(POU).docs),/20 MB/);
});

test("Ahli K3 Umum follows the latest organizer requirements and accepts optional documents",async()=>{
 const old=globalThis.fetch;globalThis.fetch=async()=>Response.json({success:true,hostname:new URL(origin).hostname,action:"registration"});
 const {env,db,objects}=envFixture();
 try{
  assert.equal(k3ParticipantRequirements.length,8);
  const basic=getUploadRequirements(K3_UMUM).basic;
  assert.equal(basic.length,6);assert.ok(!basic.some(d=>d.id==="suratSehat"));
  assert.equal(basic.find(d=>d.id==="suratKerja").required,false);
  assert.equal(basic.find(d=>d.id==="paktaIntegritas").required,false);
  assert.equal(requirements(K3_UMUM,false).docs.filter(d=>d.required).length,4);
  assert.equal(requirements(K3_UMUM,true).docs.filter(d=>d.required).length,4);
  const response=await worker.fetch(new Request(origin+"/pendaftaran?program="+encodeURIComponent(K3_UMUM)),env);
  const html=await response.text();for(const requirement of k3ParticipantRequirements)assert.ok(html.includes(esc(requirement)));
  assert.ok(html.includes('id="company-choice" required'));
  db.exec("UPDATE registration_guard SET manual_pause=0");
  const missingChoice=form(K3_UMUM);missingChoice.delete("utusanPerusahaan");assert.throws(()=>identity(missingChoice));
  const missingConfirm=form(K3_UMUM);missingConfirm.delete("k3Eligibility");assert.throws(()=>identity(missingConfirm));
  const missingCV=form(K3_UMUM);missingCV.delete("cv");assert.equal((await worker.fetch(request(missingCV),env)).status,400);
  for(const company of [false,true]){
   const data=form(K3_UMUM,company);
   if(company){data.set("suratKerja",data.get("ijazah"));data.set("paktaIntegritas",data.get("ijazah"))}
   assert.equal(identity(data).jumlahBawahan,0);
   const submitted=await worker.fetch(request(data),env);assert.equal(submitted.status,201,await submitted.clone().text());
   const {reference}=await submitted.json();const files=db.prepare("SELECT kind,label FROM registration_files WHERE registration_id=? ORDER BY kind").all(reference);
   assert.equal(files.length,company?6:4);assert.equal(files.some(d=>d.kind==="suratKerja"),company);assert.equal(files.some(d=>d.kind==="paktaIntegritas"),company);
   assert.ok(!files.some(d=>d.kind==="suratSehat"||d.kind==="skJabatan"||d.kind.startsWith("br")));
  }
  assert.equal(objects.size,10);assert.equal(db.prepare("SELECT COUNT(*) n FROM registrations").get().n,2);
 }finally{globalThis.fetch=old;db.close();}
});

test("additive migration preserves existing choices and seeds all five safely",()=>{
 const db=new DatabaseSync(":memory:");
 db.exec(readFileSync(new URL("./migrations/0001_registration.sql",import.meta.url),"utf8"));
 const migration=readFileSync(new URL("./migrations/0002_program_status.sql",import.meta.url),"utf8");
 db.exec(migration);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM registration_program_status WHERE paused=1").get().n,5);
 db.prepare("UPDATE registration_program_status SET paused=0 WHERE program=?").run(POP);
 db.exec(migration);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM registration_program_status WHERE paused=0").get().n,1);
 assert.equal(db.prepare("SELECT manual_pause FROM registration_guard").get().manual_pause,1);
});

test("mixed availability blocks closed program directly and rechecks atomically at reservation",async()=>{
 const {env,db,objects}=envFixture();
 db.exec("UPDATE registration_guard SET manual_pause=0; UPDATE registration_program_status SET paused=1");
 db.prepare("UPDATE registration_program_status SET paused=0 WHERE program=?").run(K3_UMUM);
 const health=async()=>await (await worker.fetch(new Request(origin+"/health"),env)).json();
 assert.equal((await health()).programs[POP],false);
 assert.equal((await health()).programs[K3_UMUM],true);
 assert.match(await (await worker.fetch(new Request(origin+"/pendaftaran?program="+encodeURIComponent(POP)),env)).text(),/fieldset id="personal" disabled/);
 assert.match(await (await worker.fetch(new Request(origin+"/pendaftaran?program="+encodeURIComponent(K3_UMUM)),env)).text(),/fieldset id="personal" >/);
 const old=globalThis.fetch;
 globalThis.fetch=async()=>Response.json({success:true,hostname:env.PUBLIC_HOST,action:"registration"});
 try{
  assert.equal((await worker.fetch(request(form(POP)),env)).status,503);
  assert.equal(objects.size,0);
  assert.equal((await worker.fetch(request(form(K3_UMUM)),env)).status,201);
  assert.equal(objects.size,4);
  const batch=env.DB.batch.bind(env.DB);
  env.DB.batch=async stmts=>{db.prepare("UPDATE registration_program_status SET paused=1 WHERE program=?").run(K3_UMUM);return batch(stmts)};
  assert.equal((await worker.fetch(request(form(K3_UMUM)),env)).status,503);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM registrations").get().n,1);
  assert.equal(objects.size,4);
  assert.equal((await health()).registrationOpen,false);
  assert.equal((await health()).registrationReady,true);
 }finally{globalThis.fetch=old}
});


test("CMS draft and publishing drive public page, program status, documents and custom fields",async()=>{
 const {env,db,objects}=envFixture(),old=globalThis.fetch;
 globalThis.fetch=async()=>Response.json({success:true,hostname:new URL(origin).hostname,action:"registration"});
 try {
 const {registrationEditor}=await import("./editor.mjs"),{defaultContent,loadContent}=await import("./content.mjs");
 const user={role:"super_admin",email:"owner@example.test"},base=origin+"/admin/registration-editor";
 const render=()=>new Response("preview");
 const edit=async(tab,data)=>{const u=new URL(base+"/"+tab);return registrationEditor(new Request(u,{method:"POST",headers:{Origin:origin,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(data)}),env,u,user,render)};
 const page=defaultContent().page;
 const beforePreview=await loadContent(env.DB);
 const previewUrl=new URL(base+"/page");
 const previewBody=new URLSearchParams({...page,title:"Judul belum disimpan",revision:"0",operation:"preview",previewProgram:POP});
 const rendered=await registrationEditor(new Request(previewUrl,{method:"POST",headers:{Origin:origin,"Content-Type":"application/x-www-form-urlencoded"},body:previewBody}),env,previewUrl,user,(content,rev,program)=>Response.json({title:content.page.title,rev,program}));
 assert.equal(rendered.status,200);assert.deepEqual(await rendered.json(),{title:"Judul belum disimpan",rev:0,program:POP});
 assert.deepEqual(await loadContent(env.DB),beforePreview);
 const draft=await edit("page",{...page,title:"Pendaftaran edisi baru",revision:"0",operation:"save"});assert.equal(draft.status,303,await draft.clone().text());
 let publicPage=await (await worker.fetch(new Request(origin+"/pendaftaran"),env)).text();assert.doesNotMatch(publicPage,/Pendaftaran edisi baru/);
 let state=await loadContent(env.DB);assert.equal(state.draft.page.title,"Pendaftaran edisi baru");assert.equal(state.published.page.title,page.title);
 const stale=await edit("page",{...page,revision:"0",operation:"publish"});assert.equal(stale.status,400);
 const program=await edit("programs",{revision:"1",operation:"save",programId:"new",name:"Pelatihan khusus",scheme:"Skema baru",active:"1",eligibility:"Siapkan berkas",rowCount:"2",row0_label:"Berkas wajib",row0_group:"basic",row0_format:"document",row0_exampleType:"identity",row0_guidance:"Foto seluruh kartu <contoh>",row0_required:"1",row1_label:"Berkas tambahan",row1_group:"basic",row1_format:"image"});assert.equal(program.status,303,await program.clone().text());
 const labels=defaultContent().labels;
 assert.equal((await edit("fields",{...labels,revision:"2",operation:"publish",rowCount:"1",row0_label:"Perusahaan",row0_type:"text",row0_required:"1"})).status,303);
 state=await loadContent(env.DB);const added=state.published.programs.find(p=>p.name==="Pelatihan khusus"),field=state.published.extra[0];assert.ok(added.id.startsWith("custom-"));
 db.exec("UPDATE registration_guard SET manual_pause=0");
 let health=await (await worker.fetch(new Request(origin+"/health"),env)).json();assert.equal(health.programs[added.id],false);assert.equal(health.programs[POP],true);
 db.prepare("INSERT INTO registration_program_status(program,paused) VALUES(?,0)").run(added.id);
 const html=await (await worker.fetch(new Request(origin+"/pendaftaran?program="+added.id),env)).text();
 assert.match(html,/Pendaftaran edisi baru/);assert.match(html,/Berkas wajib/);assert.match(html,/Perusahaan/);assert.match(html,/Berkas tambahan/);assert.match(html,/Foto seluruh kartu &lt;contoh&gt;/);assert.equal(added.documents[0].exampleType,"identity");
 const payload=await (await worker.fetch(new Request(origin+"/registration-content"),env)).json();assert.ok(payload.programs.some(p=>p.name==="Pelatihan khusus"));assert.ok(!JSON.stringify(payload).includes("gmail.com"));
 const data=form(POP);for(const d of requirements(POP).docs)data.delete(d.id);data.delete("jumlahBawahan");data.set("program",added.id);data.set("contentRevision","3");
 data.set(added.documents[0].id,new File([new Uint8Array([37,80,68,70,45,0])],"synthetic.pdf",{type:"application/pdf"}));
 assert.equal((await worker.fetch(request(data),env)).status,400);
 data.set(field.id,"Contoh perusahaan");const r=await worker.fetch(request(data),env);assert.equal(r.status,201,await r.clone().text());const id=(await r.json()).reference;
 assert.equal(db.prepare("SELECT program FROM registrations WHERE id=?").get(id).program,"Pelatihan khusus");
 assert.equal(db.prepare("SELECT value FROM registration_extra_values WHERE registration_id=?").get(id).value,"Contoh perusahaan");assert.equal(objects.size,1);
 assert.equal((await worker.fetch(new Request(base+"/page"),env)).status,403);
 }finally{globalThis.fetch=old;db.close()}
});

test("secure form shares published site chrome and documents have fictional guidance",async()=>{
 const {env,db}=envFixture();
 const {defaultSite}=await import("../builder/model.mjs");
 const {exampleType}=await import("./guide.mjs");
 assert.equal(exampleType({id:"ekTP",label:"Scan KTP"}),"identity");
 assert.equal(exampleType({id:"pasFoto",label:"Pas foto"}),"photo");
 assert.equal(exampleType({id:"br03",label:"Laporan K3",group:"evidence"}),"report");
 const site=defaultSite();
 Object.assign(site,{brand:"Logo Publik",primary:"#123456",headerNote:"Info terbit",menu:[{label:"Menu terbit",href:"/kontak"}],footerText:"Footer terbit",footerLinks:[{label:"Tautan terbit",href:"/layanan"}],overrides:{identity:true,menu:true,footer:true}});
 const draft={...site,headerNote:"RAHASIA DRAF"};
 db.prepare("INSERT INTO cms_builder_items(key,kind,published_json,draft_json,updated_at) VALUES('site','site',?,?,1)").run(JSON.stringify(site),JSON.stringify(draft));
 const result=await worker.fetch(new Request(origin+"/pendaftaran?program="+encodeURIComponent(K3_UMUM)),env);
 assert.equal(result.status,200);
 const csp=result.headers.get("Content-Security-Policy"),html=await result.text();
 for(const value of ["site-header","site-footer","Logo Publik","Info terbit","Menu terbit","Footer terbit","Tautan terbit","Statistik Pengunjung","https://www.solusi-sertifikat.com/kontak","data-example-type=\"identity\"","CONTOH FIKTIF","Pratinjau berkas pilihan"])assert.ok(html.includes(value),value);
 assert.ok(!html.includes("RAHASIA DRAF"));assert.ok(!html.includes("_ss/analytics"));assert.match(csp,/form-action 'self'/);assert.match(csp,/img-src 'self' data: blob: https:\/\/www.solusi-sertifikat.com/);
 assert.equal(result.headers.get("Referrer-Policy"),"same-origin");
 db.close();
});

test("client example uploads are isolated, authorized, draft-only until publication, replaceable and removable",async()=>{
 const {env,db,objects}=envFixture(),media=new Map();
 env.CMS_MEDIA={async put(key,bytes){media.set(key,bytes);return {size:bytes.length}},async get(key){const bytes=media.get(key);return bytes?{body:bytes,size:bytes.length}:null},async head(key){const bytes=media.get(key);return bytes?{size:bytes.length}:null}};
 const {exampleAdmin,examplePublicUrl,examplePreviewUrl}=await import("./example-media.mjs"),{registrationEditor}=await import("./editor.mjs"),{defaultContent,loadContent}=await import("./content.mjs"),{rolePermissions}=await import("../cms/rbac.mjs"),{documentExample}=await import("./guide.mjs");
 const user={role:"administrator",permissions:rolePermissions("administrator"),email:"client@example.test"},reader={role:"administrator",permissions:new Set(["registration.read"]),email:"reader@example.test"};
 const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMQ1w4CAADxAJUIq1TrAAAAAElFTkSuQmCC","base64");
 const uploadUrl=new URL(origin+"/admin/registration-editor/example-upload");
 const send=(body=png,headers={},actor=user)=>exampleAdmin(new Request(uploadUrl,{method:"POST",headers:{"Content-Type":"image/png",Origin:origin,"X-Example-Public":"yes",...headers},body}),env,uploadUrl,actor);
 assert.equal((await send(png,{Origin:"https://evil.test"})).status,403);
 assert.equal((await send(png,{},reader)).status,403);
 assert.equal((await send(png,{"X-Example-Public":"no"})).status,400);
 assert.equal((await send(Buffer.from("<svg>not an image</svg>"))).status,415);
 assert.equal((await send(Buffer.alloc(1048577))).status,413);
 const saved=await send();assert.equal(saved.status,201,await saved.clone().text());const {ref}=await saved.json();
 assert.equal(media.size,1);assert.ok(media.has("registration-examples/"+ref));assert.equal(objects.size,0);
 const publicRequest=ref=>worker.fetch(new Request(origin+examplePublicUrl(ref)),env);
 assert.equal((await publicRequest(ref)).status,404);
 const privateUrl=new URL(origin+examplePreviewUrl(ref));
 assert.equal((await worker.fetch(new Request(privateUrl),env)).status,403);
 const draftImage=await exampleAdmin(new Request(privateUrl),env,privateUrl,user);assert.equal(draftImage.status,200);assert.deepEqual(Buffer.from(await draftImage.arrayBuffer()),png);
 const base=origin+"/admin/registration-editor",program=defaultContent().programs.find(p=>p.id===K3_UMUM);
 const edit=async(tab,data)=>{const u=new URL(base+"/"+tab);return registrationEditor(new Request(u,{method:"POST",headers:{Origin:origin,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(data)}),env,u,user,()=>new Response("preview"))};
 function programForm(revision,ref,operation="save"){
  const data={revision:String(revision),operation,programId:program.id,name:program.name,scheme:program.scheme,active:"1",requiresCompanyChoice:"1",eligibility:program.eligibility.join("\n"),rowCount:String(program.documents.length)};
  program.documents.forEach((d,i)=>{for(const [k,v] of Object.entries(d)){if(k==="required"||k==="companyOnly")data["row"+i+"_"+k]=v?"1":"";else data["row"+i+"_"+k]=v}if(d.id==="ekTP")data["row"+i+"_exampleImage"]=ref});
  return data;
 }
 assert.equal((await edit("programs",programForm(0,crypto.randomUUID()+".png"))).status,400);
 assert.equal((await edit("programs",programForm(0,"https://evil.test/a.png"))).status,400);
 assert.equal((await edit("programs",programForm(0,ref))).status,303);
 const state=await loadContent(env.DB),doc=state.draft.programs.find(p=>p.id===K3_UMUM).documents.find(d=>d.id==="ekTP");
 assert.equal(doc.exampleImage,ref);assert.match(documentExample(doc,true),/example-preview\?ref=/);
 assert.equal((await publicRequest(ref)).status,404);
 assert.equal((await edit("publish-all",{revision:"1"})).status,303);
 let served=await publicRequest(ref);assert.equal(served.status,200);assert.equal(served.headers.get("Content-Type"),"image/png");
 assert.equal(served.headers.get("Cache-Control"),"private, no-store");
 assert.deepEqual(Buffer.from(await served.arrayBuffer()),png);
 const publicPage=async()=> (await worker.fetch(new Request(origin+"/pendaftaran?program="+encodeURIComponent(K3_UMUM)),env)).text();
 assert.ok((await publicPage()).includes(examplePublicUrl(ref)));
 const second=await send();assert.equal(second.status,201);const ref2=(await second.json()).ref;
 assert.equal((await edit("programs",programForm(2,ref2))).status,303);
 assert.equal((await publicRequest(ref2)).status,404);assert.equal((await publicRequest(ref)).status,200);
 assert.equal((await edit("publish-all",{revision:"3"})).status,303);
 assert.equal((await publicRequest(ref)).status,404);assert.equal((await publicRequest(ref2)).status,200);
 assert.equal((await edit("programs",programForm(4,"","publish"))).status,303);
 assert.equal((await publicRequest(ref2)).status,404);assert.ok(!(await publicPage()).includes(examplePublicUrl(ref2)));
 assert.equal(media.size,2); // retained privately; no participant storage touched
 assert.equal(objects.size,0);db.close();
});

test("registration media picker reuses published CMS and example media across programs without copies; private and withdrawn assets stay private",async()=>{
 const {env,db,objects}=envFixture(),media=new Map(),png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMQ1w4CAADxAJUIq1TrAAAAAElFTkSuQmCC","base64");
 env.CMS_MEDIA={async put(key,bytes){media.set(key,bytes);return {size:bytes.length}},async get(key){const bytes=media.get(key);return bytes?{body:bytes,size:bytes.length}:null},async head(key){const bytes=media.get(key);return bytes?{size:bytes.length}:null}};
 const {exampleAdmin,examplePublicUrl,examplePreviewUrl}=await import("./example-media.mjs"),{registrationEditor}=await import("./editor.mjs"),{defaultContent,loadContent}=await import("./content.mjs"),{rolePermissions}=await import("../cms/rbac.mjs");
 const user={role:"administrator",permissions:rolePermissions("administrator"),email:"client@example.test"},limited={role:"administrator",permissions:new Set(["registration.read","registration.write"]),email:"limited@example.test"},reader={role:"administrator",permissions:new Set(["registration.read"]),email:"reader@example.test"};
 const publicId=crypto.randomUUID(),privId=crypto.randomUUID(),publicRef="cms-"+publicId+".png",privRef="cms-"+privId+".png",oldRef="legacy-existing-image.png";
 db.exec("INSERT INTO cms_source_snapshot VALUES(1,'fixture',2,2,150,'verified',1)");
 const insert=db.prepare("INSERT INTO cms_builder_media(id,ext,mime,bytes,label,state,created_at,day) VALUES(?,'png','image/png',?,?,?,1,'2026-12-22')");
 insert.run(publicId,png.length,"Contoh KTP publik","published");insert.run(privId,png.length,"Gambar privat","ready");
 media.set("builder/"+publicId+".png",png);media.set("builder/"+privId+".png",png);
 db.prepare("INSERT INTO cms_documents(id,type,published_json,draft_json,revision,updated_at) VALUES('published','page','{}',NULL,1,1)").run();
 db.prepare("INSERT INTO cms_documents(id,type,published_json,draft_json,revision,updated_at) VALUES('draft','page',NULL,'{}',1,1)").run();
 const legacyAsset=db.prepare("INSERT INTO cms_assets(id,object_key,mime,bytes,sha256,state,created_at) VALUES(?,?,'image/png',?,'fixture','ready',1)");
 legacyAsset.run("existing-image","legacy/existing-image",png.length);legacyAsset.run("private-image","legacy/private-image",png.length);
 media.set("legacy/existing-image",png);media.set("legacy/private-image",png);
 db.prepare("INSERT INTO cms_public_assets(doc_id,asset_id) VALUES('published','existing-image'),('draft','private-image')").run();
 const exampleUpload=new URL(origin+"/admin/registration-editor/example-upload");
 const uploaded=await exampleAdmin(new Request(exampleUpload,{method:"POST",headers:{Origin:origin,"Content-Type":"image/png","X-Example-Public":"yes"},body:png}),env,exampleUpload,user);
 assert.equal(uploaded.status,201);const {ref:exampleRef}=await uploaded.json();
 const library=new URL(origin+"/admin/registration-editor/example-library");
 assert.equal((await worker.fetch(new Request(library),env)).status,403);
 assert.equal((await exampleAdmin(new Request(library),env,library,reader)).status,403);
 const items=(await (await exampleAdmin(new Request(library),env,library,user)).json()).items;
 assert.deepEqual(new Set(items.map(i=>i.ref)),new Set([publicRef,oldRef,"legacy-private-image.png",exampleRef]));
 const limitedItems=(await (await exampleAdmin(new Request(library),env,library,limited)).json()).items;
 assert.deepEqual(limitedItems.map(x=>x.ref),[exampleRef]);
 for(const ref of [publicRef,oldRef,"legacy-private-image.png",exampleRef]){let url=new URL(origin+examplePreviewUrl(ref));assert.equal((await exampleAdmin(new Request(url),env,url,user)).status,200);}
 let hiddenUrl=new URL(origin+examplePreviewUrl(privRef));assert.equal((await exampleAdmin(new Request(hiddenUrl),env,hiddenUrl,user)).status,404);
 const archiveUrl=new URL(origin+examplePreviewUrl("legacy-private-image.png"));assert.equal((await exampleAdmin(new Request(archiveUrl),env,archiveUrl,limited)).status,403);
 const retrieve=ref=>worker.fetch(new Request(origin+examplePublicUrl(ref)),env);
 assert.equal((await retrieve(publicRef)).status,404);assert.equal((await retrieve("legacy-private-image.png")).status,404);
 const programForm=(programId,revision,ref,operation="save")=>{
  const program=defaultContent().programs.find(p=>p.id===programId),data={revision:String(revision),operation,programId:program.id,name:program.name,scheme:program.scheme,active:"1",requiresCompanyChoice:program.requiresCompanyChoice?"1":"",requiresSubordinates:program.requiresSubordinates?"1":"",eligibility:program.eligibility.join("\n"),rowCount:String(program.documents.length)};
  program.documents.forEach((d,i)=>{for(const [k,v] of Object.entries(d))data["row"+i+"_"+k]=typeof v==="boolean"?(v?"1":""):v;if(d.id==="ekTP")data["row"+i+"_exampleImage"]=ref});return data
 };
 const edit=async(data,actor=user)=>{const url=new URL(origin+"/admin/registration-editor/programs");return registrationEditor(new Request(url,{method:"POST",headers:{Origin:origin,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(data)}),env,url,actor,()=>new Response("preview"))};
 assert.equal((await edit(programForm(K3_UMUM,0,privRef))).status,400);
 assert.equal((await edit(programForm(K3_UMUM,0,publicRef),limited)).status,400);
 assert.equal((await edit(programForm(K3_UMUM,0,"legacy-private-image.png"))).status,400);
 const form1=await edit(programForm(K3_UMUM,0,publicRef));assert.equal(form1.status,303,await form1.clone().text());assert.equal((await retrieve(publicRef)).status,404);
 const form2=await edit(programForm(POP,1,publicRef,"publish"));assert.equal(form2.status,303,await form2.clone().text());
 let state=await loadContent(env.DB);assert.equal(state.published.programs.filter(p=>p.documents.some(d=>d.exampleImage===publicRef)).length,2);
 assert.equal((await retrieve(publicRef)).status,200);
 assert.equal(media.size,5);assert.equal(db.prepare("SELECT COUNT(*) n FROM registration_example_media").get().n,1);
 assert.equal((await edit(programForm(K3_UMUM,2,oldRef,"publish"))).status,400);
 const archiveForm=programForm(K3_UMUM,2,oldRef,"publish");const archiveKey=Object.keys(archiveForm).find(k=>k.endsWith("_exampleImage"));archiveForm[archiveKey.replace("_exampleImage","_exampleConfirmed")]="yes";
 assert.equal((await edit(archiveForm)).status,303);
 assert.equal((await retrieve(oldRef)).status,200);assert.equal((await retrieve(publicRef)).status,200);
 db.prepare("UPDATE cms_builder_media SET state='ready' WHERE id=?").run(publicId);
 assert.equal((await retrieve(publicRef)).status,404);
 // A stale reference from a privatized source does not prevent unrelated edits.
 assert.equal((await edit(programForm(K3_UMUM,3,exampleRef,"publish"))).status,303);
 assert.equal((await retrieve(exampleRef)).status,200);assert.equal((await retrieve(oldRef)).status,404);
 assert.equal(media.size,5);assert.equal(objects.size,0);db.close();
});

test("default document examples inherit across programs, override per program, and remain private until published",async()=>{
 const {env,db}=envFixture(),media=new Map(),png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMQ1w4CAADxAJUIq1TrAAAAAElFTkSuQmCC","base64");
 env.CMS_MEDIA={async put(key,bytes){media.set(key,bytes);return {size:bytes.length}},async get(key){const bytes=media.get(key);return bytes?{body:bytes,size:bytes.length}:null},async head(key){const bytes=media.get(key);return bytes?{size:bytes.length}:null}};
 const {exampleAdmin,examplePublicUrl}=await import("./example-media.mjs"),{registrationEditor}=await import("./editor.mjs"),{defaultContent,loadContent,effectiveExample,exampleKinds,validateContent}=await import("./content.mjs"),{rolePermissions}=await import("../cms/rbac.mjs"),{documentExample}=await import("./guide.mjs");
 const user={role:"administrator",permissions:rolePermissions("administrator"),email:"client@example.test"};
 const uploadUrl=new URL(origin+"/admin/registration-editor/example-upload");
 async function upload(){const r=await exampleAdmin(new Request(uploadUrl,{method:"POST",headers:{Origin:origin,"Content-Type":"image/png","X-Example-Public":"yes"},body:png}),env,uploadUrl,user);assert.equal(r.status,201);return (await r.json()).ref}
 const ref=await upload(),override=await upload(),retrieve=r=>worker.fetch(new Request(origin+examplePublicUrl(r)),env);
 const edit=async(tab,data,preview=(c)=>new Response(JSON.stringify(c)))=>{const url=new URL(origin+"/admin/registration-editor/"+tab);return registrationEditor(new Request(url,{method:"POST",headers:{Origin:origin,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(data)}),env,url,user,preview)};
 const defaultForm=(revision,value,operation)=>({revision:String(revision),operation,...Object.fromEntries(exampleKinds.map((type,i)=>["row"+i+"_exampleImage",type==="identity"?value:""]))});
 const wrong=defaultContent();wrong.exampleDefaults={unknown:ref};assert.throws(()=>validateContent(wrong));
 assert.equal((await edit("examples",defaultForm(0,crypto.randomUUID()+".png","save"))).status,400);
 const getUrl=new URL(origin+"/admin/registration-editor/examples");
 const view=await registrationEditor(new Request(getUrl),env,getUrl,user,()=>new Response("preview"));const markup=await view.text();assert.match(markup,/Gambar contoh default per jenis dokumen/);assert.match(markup,/name="row0_exampleImage"/);assert.match(markup,/name="row7_exampleImage"/);
 assert.equal((await edit("examples",defaultForm(0,ref,"save"))).status,303);
 let state=await loadContent(env.DB);
 assert.equal(state.draft.exampleDefaults.identity,ref);assert.deepEqual(state.published.exampleDefaults,{});
 assert.equal((await retrieve(ref)).status,404);
 const pre=await edit("examples",defaultForm(1,ref,"preview"));assert.equal(pre.status,200);assert.equal((await pre.json()).exampleDefaults.identity,ref);
 assert.equal((await edit("publish-all",{revision:"1"})).status,303);
 state=await loadContent(env.DB);assert.equal(state.published.exampleDefaults.identity,ref);assert.equal((await retrieve(ref)).status,200);
 const ktp=state.published.programs.find(p=>p.id===K3_UMUM).documents.find(d=>d.id==="ekTP");
 assert.equal(effectiveExample(ktp,state.published.exampleDefaults),ref);
 assert.equal(effectiveExample({...ktp,exampleImage:override},state.published.exampleDefaults),override);
 assert.match(documentExample(ktp,false,state.published.exampleDefaults),new RegExp(ref));
 assert.ok(documentExample({...ktp,exampleImage:override},false,state.published.exampleDefaults).includes(override));
 for(const program of state.published.programs.filter(p=>p.documents.some(d=>d.id==="ekTP"))){
  const r=await worker.fetch(new Request(origin+"/pendaftaran?program="+encodeURIComponent(program.id)),env);
  assert.ok((await r.text()).includes(examplePublicUrl(ref)));
 }
 assert.equal((await edit("examples",defaultForm(2,"","publish"))).status,303);
 assert.equal((await retrieve(ref)).status,404);
 assert.equal((await retrieve(override)).status,404);
 assert.equal(media.size,2);
 db.close();
});

test("K3 scoped fields, legacy content upgrade, CMS preview and D1 persistence",async()=>{
 const {defaultContent,validateContent,loadContent}=await import("./content.mjs");
 const {registrationEditor}=await import("./editor.mjs");
 const {env,db,objects}=envFixture();
 const legacy=defaultContent();delete legacy.k3Fields;
 const k3=legacy.programs.find(p=>p.id===K3_UMUM);k3.documents=k3.documents.filter(d=>d.id!=="paktaIntegritas");k3.documents.push({id:"suratSehat",label:"Surat sehat",format:"document",group:"basic",required:true,companyOnly:false});k3.documents.find(d=>d.id==="suratKerja").required=true;k3.documents.find(d=>d.id==="suratKerja").companyOnly=true;
 const without=legacy.programs.filter(p=>p.id!==K3_UMUM);
 const normalized=validateContent(legacy);assert.deepEqual(normalized.programs.filter(p=>p.id!==K3_UMUM),without);
 assert.equal(normalized.k3Fields.length,18);assert.ok(normalized.programs.find(p=>p.id===K3_UMUM).documents.some(d=>d.id==="paktaIntegritas"));
 db.prepare("UPDATE registration_content SET draft_json=?,published_json=?,revision=7,published_revision=7").run(JSON.stringify(legacy),JSON.stringify(legacy));
 const html=await(await worker.fetch(new Request(origin+"/pendaftaran?program="+encodeURIComponent(K3_UMUM)),env)).text();
 const k3html=html.slice(html.indexOf('data-upload-program="Ahli K3 Umum"'),html.indexOf('data-upload-program="Petugas P3K"'));
 for(const heading of ["Data pribadi","Data pendidikan","Data pekerjaan","Program pelatihan"])assert.ok(k3html.includes(heading));
 for(const name of ["k3Gender","k3School","k3PaymentMethod","paktaIntegritas"])assert.ok(k3html.includes('name="'+name+'"'));
 assert.ok(k3html.includes("tidak memproses pembayaran"));
 const pop=await(await worker.fetch(new Request(origin+"/pendaftaran?program="+encodeURIComponent(POP)),env)).text();
 assert.match(pop,/data-upload-program="Ahli K3 Umum" data-upload-count="4" hidden/);
 assert.match(pop,/name="k3Gender" data-required="1" disabled/);
 const invalid=form(K3_UMUM);invalid.delete("k3Gender");assert.throws(()=>identity(invalid,normalized),/Jenis kelamin/);
 invalid.set("k3Gender","Laki-laki");invalid.set("k3Education","SLTA");assert.throws(()=>identity(invalid,normalized),/Pendidikan terakhir/);
 const cross=form(POP);cross.set("k3Gender","Laki-laki");assert.throws(()=>identity(cross,normalized),/tidak berlaku/);
 const user={role:"super_admin",email:"owner@example.test"},url=new URL(origin+"/admin/registration-editor/k3-fields");
 const preview=await registrationEditor(new Request(url),env,url,user,()=>new Response("preview"));assert.match(await preview.text(),/Kolom khusus Ahli K3 Umum/);
 const body={revision:"7",operation:"preview",rowCount:String(normalized.k3Fields.length)};
 for(const [index,field] of normalized.k3Fields.entries()){const prefix="row"+index+"_";for(const [key,val] of Object.entries(field))body[prefix+key]=key==="options"?val.join("\n"):key==="required"?val?"1":"":String(val)}
 body.row0_label="Jenis kelamin peserta";
 const edit=(operation)=>registrationEditor(new Request(url,{method:"POST",headers:{Origin:origin,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({...body,operation})}),env,url,user,(c,rev,program)=>Response.json({label:c.k3Fields[0].label,rev,program}));
 const p=await edit("preview");assert.equal(p.status,200);assert.deepEqual(await p.json(),{label:"Jenis kelamin peserta",rev:7,program:K3_UMUM});assert.equal((await loadContent(env.DB)).revision,7);
 const save=await edit("publish");assert.equal(save.status,303,await save.clone().text());const state=await loadContent(env.DB);assert.equal(state.published.k3Fields[0].label,"Jenis kelamin peserta");assert.deepEqual(state.published.programs.filter(p=>p.id!==K3_UMUM),without);
 const old=globalThis.fetch;globalThis.fetch=async()=>Response.json({success:true,hostname:env.PUBLIC_HOST,action:"registration"});
 try{
  db.exec("UPDATE registration_guard SET manual_pause=0");
  const data=form(K3_UMUM);data.set("contentRevision","8");data.set("k3PICPhone","08123456789");data.set("k3Deposit","250000");
  const submitted=await worker.fetch(request(data),env);assert.equal(submitted.status,201,await submitted.clone().text());
  const ref=(await submitted.json()).reference,extra=db.prepare("SELECT field_id,label,value FROM registration_extra_values WHERE registration_id=?").all(ref);
  assert.ok(extra.some(x=>x.field_id==="k3Gender"&&x.label==="Jenis kelamin peserta"));assert.ok(extra.some(x=>x.field_id==="k3Deposit"&&x.value==="250000"));
  assert.equal(objects.size,4);
 }finally{globalThis.fetch=old;db.close()}
});


test("approved production cohort guard admits 120 synthetic K3 submissions, rejects excess, keeps files and queue",async()=>{
 const old=globalThis.fetch;globalThis.fetch=async()=>new Response(JSON.stringify({success:true,hostname:new URL(origin).hostname,action:"registration"}));
 try{
  const {env,db,objects}=envFixture();db.exec("UPDATE registration_guard SET manual_pause=0");
  env.DAILY_REGISTRATIONS="120";env.MONTHLY_REGISTRATIONS="200";env.R2_BUDGET_BYTES="3221225472";
  const make=()=>request(form(K3_UMUM));
  for(let i=0;i<119;i++){const r=await worker.fetch(make(),env);assert.equal(r.status,201,await r.clone().text())}
  const boundary=await Promise.all([worker.fetch(make(),env),worker.fetch(make(),env)]);
  assert.deepEqual(boundary.map(r=>r.status).sort(),[201,503]);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM registrations WHERE status='submitted'").get().n,120);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM registration_notifications WHERE admin_state='pending' AND participant_state='pending'").get().n,120);
  assert.equal(objects.size,120*4);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM registration_files").get().n,objects.size);
  assert.equal((await worker.fetch(make(),env)).status,503);
  const health=await (await worker.fetch(new Request(origin+"/health"),env)).json();assert.equal(health.registrationOpen,false);
 }finally{globalThis.fetch=old}
});
test("capacity increase keeps hard caps (3 GiB, 120/day, 200/month), pause and conservative fallback",async()=>{
 const {env,db}=envFixture();db.exec("UPDATE registration_guard SET manual_pause=0");
 env.DAILY_REGISTRATIONS="9999";env.MONTHLY_REGISTRATIONS="9999";env.R2_BUDGET_BYTES="999999999999";
 const old=globalThis.fetch;globalThis.fetch=async()=>new Response(JSON.stringify({success:true,hostname:new URL(origin).hostname,action:"registration"}));
 try{
  const result=await worker.fetch(request(form(K3_UMUM)),env);assert.equal(result.status,201);const {reference}=await result.json();
  db.prepare("UPDATE registrations SET reserved_bytes=? WHERE id=?").run(3221225472,reference);
  assert.equal((await worker.fetch(request(form(K3_UMUM)),env)).status,503);
  db.prepare("UPDATE registrations SET reserved_bytes=4 WHERE id=?").run(reference);
  db.exec("UPDATE registration_guard SET manual_pause=1");assert.equal((await worker.fetch(request(form(K3_UMUM)),env)).status,503);
 }finally{globalThis.fetch=old}
});

test("standard multipart Turnstile path, failed verification, and receipt recovery without duplicate mail",async()=>{
 const {env,db,objects}=envFixture();db.exec("UPDATE registration_guard SET manual_pause=0");
 const original=globalThis.fetch,used=new Set();
 globalThis.fetch=async(url,opts)=>{
  assert.equal(url,"https://challenges.cloudflare.com/turnstile/v0/siteverify");
  const token=opts.body.get("response"),valid=token?.startsWith("valid-")&&!used.has(token);
  used.add(token);
  return new Response(JSON.stringify({success:valid,hostname:token==="valid-wrong-host"?"evil.example":new URL(origin).hostname,action:"registration"}));
 };
 const submit=(data,from=origin)=>worker.fetch(new Request(origin+"/api/registrations",{method:"POST",headers:{Origin:from},body:data}),env);
 const receipt=(ref,from=origin)=>worker.fetch(new Request(origin+"/api/registrations/receipt",{method:"POST",headers:{Origin:from},body:new URLSearchParams({requestId:ref})}),env);
 try{
  const data=form(K3_UMUM),ref=data.get("requestId");
  assert.deepEqual(await(await receipt(ref)).json(),{state:"missing"});
  assert.equal((await submit(data)).status,403);
  data.set("cf-turnstile-response","invalid");
  assert.equal((await submit(data)).status,403);
  data.set("cf-turnstile-response","valid-wrong-host");
  assert.equal((await submit(data)).status,403);
  data.set("cf-turnstile-response","valid-duplicate");data.append("cf-turnstile-response","valid-second");
  assert.equal((await submit(data)).status,403);
  assert.equal(db.prepare("SELECT count(*) n FROM registrations").get().n,0);
  data.set("cf-turnstile-response","valid-first");
  const response=await submit(data);assert.equal(response.status,201,await response.clone().text());assert.equal((await response.json()).reference,ref);
  assert.deepEqual(await(await receipt(ref)).json(),{state:"submitted"});
  assert.equal((await receipt(ref,"https://other.example")).status,403);
  assert.equal((await receipt("bad")).status,400);
  assert.equal((await submit(data)).status,403);
  data.set("cf-turnstile-response","valid-retry");
  assert.equal((await submit(data)).status,200);
  assert.equal(db.prepare("SELECT count(*) n FROM registrations").get().n,1);
  assert.equal(db.prepare("SELECT count(*) n FROM registration_notifications").get().n,1);
  assert.equal(objects.size,4);
  const html=await(await worker.fetch(new Request(origin+"/pendaftaran?program="+encodeURIComponent(K3_UMUM)),env)).text();
  assert.match(html,/data-refresh-expired="auto"/);
  assert.match(html,/fetch\("\/api\/registrations",\{method:"POST",body:fd/);
  assert.match(html,/\/api\/registrations\/receipt/);
  const scripts=[...html.matchAll(/<script nonce="[^"]+">([\s\S]*?)<\/script>/g)];
  for(const script of scripts)assert.doesNotThrow(()=>new Function(script[1]));
 }finally{globalThis.fetch=original;db.close();}
});

test("AK3U blank templates have scoped previews and exact downloadable PDF bytes without participant data access",async()=>{
 const {env,db}=envFixture();
 const {templateAssets}=await import("./ak3u-template-assets.mjs");
 const base=origin+"/registration-template/ak3u/v1/";
 const healthBefore=await (await worker.fetch(new Request(origin+"/health"),env)).json();
 const page=await (await worker.fetch(new Request(origin+"/pendaftaran?program="+encodeURIComponent(K3_UMUM)),env)).text();
 assert.equal((page.match(/data-ak3u-template="/g)||[]).length,4);
 const k3Start=page.indexOf('data-upload-program="Ahli K3 Umum"'),k3End=page.indexOf('data-upload-program="Petugas P3K"',k3Start);
 const k3=page.slice(k3Start,k3End);
 for(const name of ["cv","paktaIntegritas","suratKerja"]){
  const field=k3.slice(k3.lastIndexOf('<div class="upload-field"',k3.indexOf('name="'+name+'"')),k3.indexOf('data-ak3u-template="'+name+'"')+100);
  assert.ok(field.includes('name="'+name+'"'));assert.ok(field.includes('data-ak3u-template="'+name+'"'));
 }
 assert.match(k3,/name="cv" data-required="1"/);
 assert.match(k3,/name="paktaIntegritas" data-required="0"/);
 assert.match(k3,/name="suratKerja" data-required="0"/);
 assert.doesNotMatch(page,/name="suratSehat"/);
 assert.match(page,/Surat keterangan sehat disediakan penyelenggara/);
 assert.doesNotMatch(page.slice(k3End),/data-ak3u-template=/);
 const noDataEnv={PUBLIC_HOST:new URL(origin).hostname};
 for(const asset of Object.values(templateAssets)){
  for(const ext of ["pdf","webp"]){
   const url=base+asset.slug+"."+ext,expected=asset[ext];
   const res=await worker.fetch(new Request(url),noDataEnv);
   assert.equal(res.status,200);assert.equal(res.headers.get("Content-Type"),ext==="pdf"?"application/pdf":"image/webp");
   assert.equal(res.headers.get("Content-Length"),String(expected.bytes));
   assert.equal(res.headers.get("X-Content-Type-Options"),"nosniff");
   const bytes=await res.arrayBuffer();
   const hash=Buffer.from(await crypto.subtle.digest("SHA-256",bytes)).toString("hex");
   assert.equal(hash,expected.sha256);
   assert.equal(bytes.byteLength,expected.bytes);
   assert.ok(page.includes('/registration-template/ak3u/v1/'+asset.slug+'.'+ext));
   if(ext==="pdf"){assert.match(res.headers.get("Content-Disposition"),/^attachment;/);assert.equal(Buffer.from(bytes).subarray(0,5).toString(),"%PDF-");}
   else assert.equal(Buffer.from(bytes).subarray(8,12).toString(),"WEBP");
   const head=await worker.fetch(new Request(url,{method:"HEAD"}),noDataEnv);
   assert.equal(head.status,200);assert.equal(head.headers.get("Content-Length"),String(expected.bytes));assert.equal((await head.arrayBuffer()).byteLength,0);
  }
 }
 assert.equal((await worker.fetch(new Request(base+"not-approved.pdf"),noDataEnv)).status,404);
 assert.equal((await worker.fetch(new Request(base+"cv.pdf",{method:"POST"}),noDataEnv)).status,405);
 assert.equal((await worker.fetch(new Request("https://other.test/registration-template/ak3u/v1/cv.pdf"),noDataEnv)).status,403);
 assert.deepEqual(await (await worker.fetch(new Request(origin+"/health"),env)).json(),healthBefore);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM registrations").get().n,0);
 db.close();
});
