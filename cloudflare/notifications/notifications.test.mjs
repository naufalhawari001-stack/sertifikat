import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import worker,{dispatch,adminMessage,ADMIN,SENDER} from "./worker.mjs";
const program="Ahli K3 Umum";
function fixture(){
 const db=new DatabaseSync(":memory:");
 for(const migration of ["0001_registration.sql","0002_program_status.sql","0003_registration_notifications.sql"])db.exec(readFileSync(new URL("../registration/migrations/"+migration,import.meta.url),"utf8"));
 function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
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
