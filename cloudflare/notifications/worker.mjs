// Private scheduled worker: no HTTP email-sending route and no public data.
// Fixed verified recipient, not an arbitrary address from form data.
export const ADMIN="naufalhawari001@gmail.com";
export const SENDER="pendaftaran@notifikasi.solusi-sertifikat.com";
export const SUBJECT_PREFIX="Pendaftaran baru Solusi Sertifikat | ";
const programs=new Set(["Ahli K3 Umum","Petugas P3K","Pengawas Operasional Pertama (POP)","Pengawas Operasional Madya (POM)","Pengawas Operasional Utama (POU)"]);
const reference=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const textHTML=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function adminMessage(row){
 if(!reference.test(row.registration_id)||!programs.has(row.program))throw Error("Invalid registration reference");
 const id=row.registration_id,url="https://solusi-sertifikat-registration.naufalhawari001.workers.dev/admin/registrations/"+id;
 return {from:{email:SENDER,name:"Solusi Sertifikat"},to:ADMIN,
 subject:SUBJECT_PREFIX+id,
 text:"Pendaftaran baru berhasil diterima.\nProgram: "+row.program+"\nReferensi: "+id+"\n\nPeriksa berkas melalui dashboard: "+url+"\n\nEmail ini tidak berisi NIK, dokumen, atau identitas peserta.",
 html:'<h2>Pendaftaran baru diterima</h2><p>Program: <strong>'+textHTML(row.program)+'</strong></p><p>Referensi: '+textHTML(id)+'</p><p><a href="'+url+'">Buka detail aman di CMS</a></p><p>Identitas dan berkas peserta hanya tersedia setelah login CMS.</p>'};
}
export async function dispatch(env,now=Date.now()){
 if(!env.DB||!env.EMAIL)return 0;
 const db=env.DB;
 // A timed-out in-flight send is ambiguous. Flag it instead of risking a duplicate.
 await db.prepare("UPDATE registration_notifications SET admin_state='failed' WHERE admin_state='sending' AND admin_claim_at<?").bind(now-10*60000).run();
 const rows=(await db.prepare("SELECT n.registration_id,r.program,n.admin_attempts FROM registration_notifications n JOIN registrations r ON r.id=n.registration_id WHERE n.admin_state='pending' AND n.admin_next_at<=? AND r.status IN ('submitted','review','revision','verified') ORDER BY n.created_at LIMIT 5").bind(now).all()).results;
 let sent=0;
 for(const row of rows){
  const claim=await db.prepare("UPDATE registration_notifications SET admin_state='sending',admin_claim_at=?,admin_attempts=admin_attempts+1 WHERE registration_id=? AND admin_state='pending' AND admin_next_at<=?").bind(now,row.registration_id,now).run();
  if(claim.meta.changes!==1)continue;
  let result;
  try{result=await env.EMAIL.send(adminMessage(row))}catch(error){
    // Retry only explicit transient provider failures. Unknown delivery state is flagged.
    const retryable=["E_RATE_LIMITED","E_TEMPORARILY_UNAVAILABLE","E_INTERNAL_ERROR"].includes(error?.code)&&row.admin_attempts<3;
    await db.prepare("UPDATE registration_notifications SET admin_state=?,admin_next_at=? WHERE registration_id=? AND admin_state='sending'").bind(retryable?"pending":"failed",now+5*60000,row.registration_id).run();
    continue;
  }
  // Provider acceptance is not proof of inbox delivery. Save provider message ID when available.
  await db.prepare("UPDATE registration_notifications SET admin_state='sent',admin_sent_at=?,admin_message_id=? WHERE registration_id=? AND admin_state='sending'").bind(Date.now(),typeof result?.messageId==="string"?result.messageId.slice(0,512):null,row.registration_id).run();
  sent++;
 }
 return sent;
}
export default {
 async fetch(){return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}})},
 async scheduled(_event,env,ctx){ctx.waitUntil(dispatch(env))}
};
