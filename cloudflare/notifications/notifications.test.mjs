import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createHmac} from "node:crypto";
import vm from "node:vm";
import worker,{dispatch,dispatchParticipants,adminMessage,ADMIN,SENDER} from "./worker.mjs";
const program="Ahli K3 Umum";
function fixture(){
 const db=new DatabaseSync(":memory:");
 for(const migration of ["0001_registration.sql","0002_program_status.sql","0003_registration_notifications.sql","0004_registration_editor.sql"])db.exec(readFileSync(new URL("../registration/migrations/"+migration,import.meta.url),"utf8"));
 function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
 function registration(status="submitted"){
   const id=crypto.randomUUID(),now=Date.now();
   db.prepare("INSERT INTO registrations(id,created_at,status,scheme,program,nama,nik,tempat_lahir,tanggal_lahir,email,nomor_wa,jumlah_bawahan,consent_at,reserved_bytes,reserved_objects) VALUES(?,?,'uploading','Skema Kemnaker',?,'PRIVATE NAME','0000000000000000','Private City','1990-01-01','private@example.test','000000000',0,?,0,0)").run(id,now,program,now);
   db.prepare("UPDATE registrations SET status=?,submitted_at=? WHERE id=?").run(status,now,id);
   return id;
 }
 const messages=[];const env={DB:{prepare:prepared},EMAIL:{async send(value){messages.push(value);return {messageId:"fixture-message"}}}};
 return {db,env,registration,messages}
}
test("only successful finalized registrations enqueue once; old records untouched; no private fields in notification",async()=>{
 const {db,env,registration,messages}=fixture();
 const id=registration();registration("failed");registration("cleanup");
 db.prepare("UPDATE registrations SET status='review' WHERE id=?").run(id);
 db.prepare("UPDATE registrations SET status='submitted' WHERE id=?").run(id);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM registration_notifications").get().n,1);
 assert.equal(await dispatch(env),1);
 assert.equal(await dispatch(env),0);
 assert.equal(messages.length,1);assert.equal(messages[0].to,ADMIN);assert.equal(messages[0].from.email,SENDER);
 assert.match(messages[0].subject,new RegExp(id));
 assert.doesNotMatch(JSON.stringify(messages[0]),/PRIVATE NAME|0000000000000000|private@example.test|Private City/);
 assert.equal(db.prepare("SELECT admin_state FROM registration_notifications").get().admin_state,"sent");
 assert.equal(db.prepare("SELECT participant_state FROM registration_notifications").get().participant_state,"pending");
 assert.equal((await worker.fetch(new Request("https://example.test/send",{method:"POST"}))).status,404);
 assert.throws(()=>adminMessage({registration_id:id,program:"<script>"}));
});
test("concurrent ticks claim one row; provider failure does not change registration or expose private data",async()=>{
 const {db,env,registration,messages}=fixture();const id=registration();
 await Promise.all([dispatch(env),dispatch(env)]);
 assert.equal(messages.length,1);
 const pending=registration();env.EMAIL.send=async()=>{throw new Error("uncertain delivery")};
 assert.equal(await dispatch(env),0);
 assert.equal(db.prepare("SELECT admin_state FROM registration_notifications WHERE registration_id=?").get(pending).admin_state,"failed");
 assert.equal(db.prepare("SELECT status FROM registrations WHERE id=?").get(pending).status,"submitted");
 assert.equal(db.prepare("SELECT admin_attempts FROM registration_notifications WHERE registration_id=?").get(id).admin_attempts,1);
});
test("known rejection retries at bounded interval; stalled claims are flagged rather than re-sent",async()=>{
 const {db,env,registration}=fixture();const id=registration(),now=Date.now();let tries=0;
 env.EMAIL.send=async()=>{tries++;throw Object.assign(new Error("rate limited"),{code:"E_RATE_LIMITED"})};
 await dispatch(env,now);await dispatch(env,now+1000);assert.equal(tries,1);
 await dispatch(env,now+300001);assert.equal(tries,2);
 db.prepare("UPDATE registration_notifications SET admin_state='sending',admin_claim_at=? WHERE registration_id=?").run(now,id);
 await dispatch(env,now+600001);
 assert.equal(db.prepare("SELECT admin_state FROM registration_notifications WHERE registration_id=?").get(id).admin_state,"failed");
 assert.equal(tries,2);
});

test("relay fail-closed until configured, authenticated single recipient, redirect restricted, no duplicate",async()=>{
 const {db,env,registration}=fixture();const id=registration();
 const fake=async()=>{throw new Error("unexpected fetch")};
 assert.equal(await dispatchParticipants(env,Date.now(),fake),0);
 assert.equal(db.prepare("SELECT participant_state FROM registration_notifications WHERE registration_id=?").get(id).participant_state,"pending");
 env.GMAIL_RELAY_URL="https://script.google.com/macros/s/fixture/exec";env.GMAIL_RELAY_KEY="fixture-key-not-used-in-production-123";
 let delivered=0;
 const fetcher=async(url,init)=>{
  if(init.method==="GET"){assert.equal(url,"https://script.googleusercontent.com/macros/echo?fixture=1");return Response.json({ok:true,id});}
  const body=JSON.parse(init.body),job=JSON.parse(body.payload);
  assert.equal(body.signature,createHmac("sha256",env.GMAIL_RELAY_KEY).update(body.payload).digest("hex"));
  assert.deepEqual(Object.keys(job).sort(),["email","id","program","ts"]);
  assert.equal(job.email,"private@example.test");delivered++;
  return new Response(null,{status:302,headers:{Location:"https://script.googleusercontent.com/macros/echo?fixture=1"}});
 };
 assert.equal(await dispatchParticipants(env,Date.now(),fetcher),1);
 assert.equal(await dispatchParticipants(env,Date.now(),fetcher),0);
 assert.equal(delivered,1);assert.equal(db.prepare("SELECT participant_state FROM registration_notifications WHERE registration_id=?").get(id).participant_state,"sent");
 const invalid=registration();
 await dispatchParticipants(env,Date.now(),async()=>new Response(null,{status:302,headers:{Location:"https://evil.test/leak"}}));
 assert.equal(db.prepare("SELECT participant_state FROM registration_notifications WHERE registration_id=?").get(invalid).participant_state,"failed");
});
test("Apps Script relay verifies signature and UUID, sends fixed message once without requiring a paid plan",()=>{
 const id=crypto.randomUUID(),key="unit-test-secret-which-is-not-production",properties=new Map([["SS_RELAY_KEY",key]]),sent=[];
 const props={getProperty:k=>properties.get(k)||null,setProperty:(k,v)=>properties.set(k,v),getProperties:()=>Object.fromEntries(properties),deleteProperty:k=>properties.delete(k)};
 const ctx=vm.createContext({Date,JSON,Math,Object,Array,Number,Utilities:{Charset:{UTF_8:"utf8"},computeHmacSha256Signature:(payload,k)=>[...createHmac("sha256",k).update(payload).digest()],formatDate:()=>new Date().toISOString().slice(0,10)},PropertiesService:{getScriptProperties:()=>props},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},MailApp:{getRemainingDailyQuota:()=>100,sendEmail:o=>sent.push(o)},ContentService:{MimeType:{JSON:"json"},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})}});
 vm.runInContext(readFileSync(new URL("./gmail-relay.gs",import.meta.url),"utf8"),ctx);
 const payload=JSON.stringify({id,email:"controlled@example.test",program:"Ahli K3 Umum",ts:Date.now()});
 const request=signature=>({postData:{contents:JSON.stringify({payload,signature})}});
 assert.equal(ctx.doPost(request("not-a-valid-signature")).ok,false);assert.equal(sent.length,0);
 const signature=createHmac("sha256",key).update(payload).digest("hex");
 assert.equal(ctx.doPost(request(signature)).ok,true);assert.equal(ctx.doPost(request(signature)).ok,true);
 assert.equal(sent.length,1);assert.equal(sent[0].to,"controlled@example.test");assert.match(sent[0].subject,new RegExp(id));assert.match(sent[0].body,/bukan berarti berkas sudah terverifikasi/);
});

test("published notification recipient and pause switch apply without exposing participant data",async()=>{const {db,env,registration,messages}=fixture();const id=registration();const mail={adminEmail:"owner@example.test",adminEnabled:false,participantEnabled:false};db.prepare("UPDATE registration_content SET published_json=? WHERE singleton=1").run(JSON.stringify({mail}));assert.equal(await dispatch(env),0);assert.equal(messages.length,0);mail.adminEnabled=true;db.prepare("UPDATE registration_content SET published_json=? WHERE singleton=1").run(JSON.stringify({mail}));assert.equal(await dispatch(env),1);assert.equal(messages[0].to,"owner@example.test");assert.equal(db.prepare("SELECT admin_state FROM registration_notifications WHERE registration_id=?").get(id).admin_state,"sent");});

test("relay tolerates safe GET redirect chains and nonstandard receipt MIME; no signed body forwarded",async()=>{
 const {db,env,registration}=fixture();const id=registration();
 env.GMAIL_RELAY_URL="https://script.google.com/macros/s/fixture/exec";env.GMAIL_RELAY_KEY="fixture-key-not-used-in-production-123";
 let calls=0;
 const f=async(url,init)=>{
  calls++;
  if(calls===1){assert.equal(init.method,"POST");return new Response(null,{status:302,headers:{Location:"https://script.googleusercontent.com/macros/echo?first=1"}})}
  assert.equal(init.method,"GET");assert.equal(init.body,undefined);
  assert.equal(new URL(url).origin,"https://script.googleusercontent.com");
  if(calls===2)return new Response(null,{status:307,headers:{Location:"https://script.googleusercontent.com/macros/echo?second=1"}});
  return new Response(JSON.stringify({ok:true,id}),{headers:{"Content-Type":"text/plain"}});
 };
 assert.equal(await dispatchParticipants(env,Date.now(),f),1);assert.equal(calls,3);
 assert.equal(db.prepare("SELECT participant_state FROM registration_notifications WHERE registration_id=?").get(id).participant_state,"sent");
});
test("lost receipt retries same UUID, deduplicates provider send, and stops after bounded failures",async()=>{
 const {db,env,registration}=fixture();const id=registration(),now=Date.now();
 env.GMAIL_RELAY_URL="https://script.google.com/macros/s/fixture/exec";env.GMAIL_RELAY_KEY="fixture-key-not-used-in-production-123";
 const delivered=new Set();let posts=0;
 const f=async(url,init)=>{
  if(init.method==="POST"){
   posts++;const ref=JSON.parse(JSON.parse(init.body).payload).id;
   assert.equal(ref,id);delivered.add(ref);
   return new Response(null,{status:302,headers:{Location:"https://script.googleusercontent.com/macros/echo?first=1"}});
  }
  if(posts===1)throw Error("fixture network issue");
  return Response.json({ok:true,id});
 };
 assert.equal(await dispatchParticipants(env,now,f),0);
 assert.equal(db.prepare("SELECT participant_state FROM registration_notifications WHERE registration_id=?").get(id).participant_state,"pending");
 assert.equal(await dispatchParticipants(env,now+119999,f),0);
 assert.equal(await dispatchParticipants(env,now+120000,f),1);
 assert.equal(posts,2);assert.equal(delivered.size,1);
 assert.equal(db.prepare("SELECT participant_state FROM registration_notifications WHERE registration_id=?").get(id).participant_state,"sent");
 const fail=registration(),at=Date.now()+1000;
 const never=async()=>{throw Error("fixture timeout")};
 await dispatchParticipants(env,at,never);await dispatchParticipants(env,at+120000,never);await dispatchParticipants(env,at+240000,never);
 const row=db.prepare("SELECT participant_state,participant_attempts FROM registration_notifications WHERE registration_id=?").get(fail);
 assert.equal(row.participant_state,"failed");assert.equal(row.participant_attempts,3);
});
test("ambiguous reply from old registration is not retried beyond dedup retention",async()=>{
 const {db,env,registration}=fixture();const id=registration();env.GMAIL_RELAY_URL="https://script.google.com/macros/s/fixture/exec";env.GMAIL_RELAY_KEY="fixture-key-not-used-in-production-123";
 const now=Date.now();db.prepare("UPDATE registration_notifications SET created_at=? WHERE registration_id=?").run(now-90*86400000,id);
 await dispatchParticipants(env,now,async()=>{throw Error("fixture network issue")});
 assert.equal(db.prepare("SELECT participant_state FROM registration_notifications WHERE registration_id=?").get(id).participant_state,"failed");
});

test("quota exhaustion keeps real pending queue through midnight without consuming send attempts",async()=>{
 const {db,env,registration}=fixture(),id=registration(),now=Date.now();
 env.GMAIL_RELAY_URL="https://script.google.com/macros/s/fixture/exec";env.GMAIL_RELAY_KEY="fixture-key-not-used-in-production-123";
 let calls=0;
 const f=async()=>{calls++;return calls<=30?Response.json({ok:false,retry:true,reason:"quota"}):Response.json({ok:true,id})};
 for(let i=0;i<30;i++){assert.equal(await dispatchParticipants(env,now+i*3600000,f),0);const row=db.prepare("SELECT participant_state,participant_attempts FROM registration_notifications WHERE registration_id=?").get(id);assert.equal(row.participant_state,"pending");assert.equal(row.participant_attempts,0)}
 assert.equal(await dispatchParticipants(env,now+30*3600000,f),1);
 assert.equal(db.prepare("SELECT participant_state,participant_attempts FROM registration_notifications WHERE registration_id=?").get(id).participant_attempts,1);
 assert.equal(db.prepare("SELECT participant_state FROM registration_notifications WHERE registration_id=?").get(id).participant_state,"sent");
});

test("Google relay admits 100 signed synthetic recipients and safely rejects excess or lower provider quota",()=>{
 const key="unit-test-secret-which-is-not-production",properties=new Map([["SS_RELAY_KEY",key]]),sent=[];
 let providerRemaining=100;
 const props={getProperty:k=>properties.get(k)||null,setProperty:(k,v)=>properties.set(k,v),getProperties:()=>Object.fromEntries(properties),deleteProperty:k=>properties.delete(k)};
 const ctx=vm.createContext({Date,JSON,Math,Object,Array,Number,Utilities:{Charset:{UTF_8:"utf8"},computeHmacSha256Signature:(payload,k)=>[...createHmac("sha256",k).update(payload).digest()],formatDate:()=>new Date().toISOString().slice(0,10)},PropertiesService:{getScriptProperties:()=>props},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},MailApp:{getRemainingDailyQuota:()=>providerRemaining,sendEmail:o=>{sent.push(o);providerRemaining--}},ContentService:{MimeType:{JSON:"json"},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})}});
 vm.runInContext(readFileSync(new URL("./gmail-relay.gs",import.meta.url),"utf8"),ctx);
 const job=()=>{const payload=JSON.stringify({id:crypto.randomUUID(),email:"controlled@example.test",program,ts:Date.now()});return {postData:{contents:JSON.stringify({payload,signature:createHmac("sha256",key).update(payload).digest("hex")})}}};
 providerRemaining=0;assert.equal(ctx.doPost(job()).reason,"quota");assert.equal(sent.length,0);
 providerRemaining=100;for(let i=0;i<100;i++)assert.equal(ctx.doPost(job()).ok,true);
 assert.equal(sent.length,100);providerRemaining=100;const excess=ctx.doPost(job());assert.equal(excess.ok,false);assert.equal(excess.reason,"quota");assert.equal(sent.length,100);
});
