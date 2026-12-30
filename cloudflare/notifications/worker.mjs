// Private scheduled worker: no HTTP email-sending route and no public data.
// Fixed verified recipient, not an arbitrary address from form data.
export const ADMIN="naufalhawari001@gmail.com";
export const SENDER="pendaftaran@notifikasi.solusi-sertifikat.com";
export const SUBJECT_PREFIX="Pendaftaran baru Solusi Sertifikat | ";
const validProgram=v=>typeof v==="string"&&v.length>=1&&v.length<=100&&!/[<>\r\n]/.test(v);
const reference=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const textHTML=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function adminMessage(row,recipient=ADMIN){
 if(!reference.test(row.registration_id)||!validProgram(row.program))throw Error("Invalid registration reference");
 const id=row.registration_id,url="https://solusi-sertifikat-registration.naufalhawari001.workers.dev/admin/registrations/"+id;
 return {from:{email:SENDER,name:"Solusi Sertifikat"},to:recipient,
 subject:SUBJECT_PREFIX+id,
 text:"Pendaftaran baru berhasil diterima.\nProgram: "+row.program+"\nReferensi: "+id+"\n\nPeriksa berkas melalui dashboard: "+url+"\n\nEmail ini tidak berisi NIK, dokumen, atau identitas peserta.",
 html:'<h2>Pendaftaran baru diterima</h2><p>Program: <strong>'+textHTML(row.program)+'</strong></p><p>Referensi: '+textHTML(id)+'</p><p><a href="'+url+'">Buka detail aman di CMS</a></p><p>Identitas dan berkas peserta hanya tersedia setelah login CMS.</p>'};
}
async function mailSettings(db){
 const row=await db.prepare("SELECT published_json FROM registration_content WHERE singleton=1").first();
 const m=row?.published_json?JSON.parse(row.published_json).mail:null;
 return m&&singleEmail(m.adminEmail)?m:{adminEmail:ADMIN,adminEnabled:true,participantEnabled:true};
}
export async function dispatch(env,now=Date.now()){
 if(!env.DB||!env.EMAIL)return 0;
 const db=env.DB,settings=await mailSettings(db);if(settings.adminEnabled!==true)return 0;
 // A timed-out in-flight send is ambiguous. Flag it instead of risking a duplicate.
 await db.prepare("UPDATE registration_notifications SET admin_state='failed' WHERE admin_state='sending' AND admin_claim_at<?").bind(now-10*60000).run();
 const rows=(await db.prepare("SELECT n.registration_id,r.program,n.admin_attempts FROM registration_notifications n JOIN registrations r ON r.id=n.registration_id WHERE n.admin_state='pending' AND n.admin_next_at<=? AND r.status IN ('submitted','review','revision','verified') ORDER BY n.created_at LIMIT 5").bind(now).all()).results;
 let sent=0;
 for(const row of rows){
  const claim=await db.prepare("UPDATE registration_notifications SET admin_state='sending',admin_claim_at=?,admin_attempts=admin_attempts+1 WHERE registration_id=? AND admin_state='pending' AND admin_next_at<=?").bind(now,row.registration_id,now).run();
  if(claim.meta.changes!==1)continue;
  let result;
  try{result=await env.EMAIL.send(adminMessage(row,settings.adminEmail))}catch(error){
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
// Optional direct Gmail relay: Google Apps Script MailApp, configured only after
// the owner authorizes the free sender. No public relay endpoint on this Worker.
const singleEmail=v=>typeof v==="string"&&v.length<=254&&/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(v);
export function relayURL(env){
 try{const u=new URL(env.GMAIL_RELAY_URL);return u.origin==="https://script.google.com"&&/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u.pathname)&&!u.search&&!u.hash&&typeof env.GMAIL_RELAY_KEY==="string"&&env.GMAIL_RELAY_KEY.length>=32?u.href:null}catch{return null}
}
export async function signedRelayPayload(row,key,now=Date.now()){
 if(!reference.test(row.registration_id)||!validProgram(row.program)||!singleEmail(row.email))throw Error("Invalid participant message");
 const payload=JSON.stringify({id:row.registration_id,program:row.program,email:row.email,ts:now});
 const encoder=new TextEncoder(),secret=await crypto.subtle.importKey("raw",encoder.encode(key),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const signature=Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",secret,encoder.encode(payload))),b=>b.toString(16).padStart(2,"0")).join("");
 return {payload,signature};
}
// A failed response does not prove MailApp failed. Signed requests use a
// stable registration UUID; the relay refuses in-flight duplicates and
// retains sent markers for 90 days. Retry only bounded, ambiguous transport
// failures, never unauthorized redirects or deterministic rejections.
class RelayError extends Error {
 constructor(code,retryable=false){super(code);this.code=code;this.retryable=retryable}
}
async function relayFetch(fetcher,url,init,stage){
 try{return await fetcher(url,init)}catch{throw new RelayError(stage+"_network",true)}
}
export async function sendRelay(url,body,fetcher){
 let r=await relayFetch(fetcher,url,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(body),redirect:"manual",signal:AbortSignal.timeout(30000)},"post");
 let current=url,hops=0;
 while([301,302,303,307,308].includes(r.status)){
  // ContentService delivers its JSON through a Google-hosted read-only URL.
  // Never forward the original signed body or credentials, even on 307/308.
  if(++hops>3)throw new RelayError("redirect_limit");
  const location=r.headers.get("Location");
  let dest;try{dest=new URL(location||"",current)}catch{throw new RelayError("redirect_invalid")}
  if(!location||dest.origin!=="https://script.googleusercontent.com"||dest.username||dest.password)throw new RelayError("redirect_denied");
  current=dest.href;
  r=await relayFetch(fetcher,current,{method:"GET",headers:{"Accept":"application/json"},redirect:"manual",signal:AbortSignal.timeout(20000)},"receipt");
 }
 if(!r.ok)throw new RelayError("receipt_http_"+r.status,r.status===429||r.status>=500);
 // Proxies may omit or vary Content-Type. Only a bounded JSON object with
 // explicit status is accepted; caller also checks the exact registration ID.
 let text;try{text=await r.text()}catch{throw new RelayError("receipt_read",true)}
 if(text.length>2048)throw new RelayError("receipt_oversize");
 let result;try{result=JSON.parse(text)}catch{throw new RelayError("receipt_invalid_json",true)}
 if(!result||typeof result!=="object"||typeof result.ok!=="boolean")throw new RelayError("receipt_invalid_shape",true);
 return result;
}
export async function dispatchParticipants(env,now=Date.now(),fetcher=fetch){
 const url=relayURL(env);if(!env.DB||!url)return 0;
 const db=env.DB,settings=await mailSettings(db);if(settings.participantEnabled!==true)return 0;
 await db.prepare("UPDATE registration_notifications SET participant_state='failed' WHERE participant_state='sending' AND participant_claim_at<?").bind(now-10*60000).run();
 const rows=(await db.prepare("SELECT n.registration_id,n.participant_attempts,n.created_at,r.program,r.email FROM registration_notifications n JOIN registrations r ON r.id=n.registration_id WHERE n.participant_state='pending' AND n.participant_next_at<=? AND r.status IN ('submitted','review','revision','verified') ORDER BY n.created_at LIMIT 5").bind(now).all()).results;
 let sent=0;
 for(const row of rows){
  const claim=await db.prepare("UPDATE registration_notifications SET participant_state='sending',participant_claim_at=?,participant_attempts=participant_attempts+1 WHERE registration_id=? AND participant_state='pending' AND participant_next_at<=?").bind(now,row.registration_id,now).run();
  if(claim.meta.changes!==1)continue;
  let result,ambiguous=false;
  try{result=await sendRelay(url,await signedRelayPayload(row,env.GMAIL_RELAY_KEY,now),fetcher)}catch(error){
   ambiguous=error instanceof RelayError&&error.retryable;
   // Log only bounded fixed stage/error codes; no references, URLs or payloads.
   console.warn("Participant relay:",error instanceof RelayError?error.code:"invalid_message");
   result=null;
  }
  if(result?.ok===true&&result.id===row.registration_id){
   await db.prepare("UPDATE registration_notifications SET participant_state='sent',participant_sent_at=?,participant_message_id=? WHERE registration_id=? AND participant_state='sending'").bind(Date.now(),"gmail-relay:"+row.registration_id,row.registration_id).run();sent++;continue;
  }
  // The same reference is safe to retry within the relay's 90-day dedup
  // window, including after a lost receipt. Never claim delivery without
  // a valid matching receipt, and cap ambiguous retries at three attempts.
  // Quota and lock rejections are explicit pre-send outcomes. Defer without
  // consuming an actual send attempt; Google's per-account quota resets on
  // its own 24-hour window, which need not match UTC or Jakarta midnight.
  if(result?.ok===false&&result.retry===true&&now-row.created_at<7*86400000){
   const delay=result.reason==="busy"?120000:3600000;
   await db.prepare("UPDATE registration_notifications SET participant_state='pending',participant_attempts=MAX(0,participant_attempts-1),participant_next_at=? WHERE registration_id=? AND participant_state='sending'").bind(now+delay,row.registration_id).run();
   continue;
  }
  const retry=ambiguous&&row.participant_attempts<2&&now-row.created_at<89*86400000;
  await db.prepare("UPDATE registration_notifications SET participant_state=?,participant_next_at=? WHERE registration_id=? AND participant_state='sending'").bind(retry?"pending":"failed",now+(ambiguous?120000:3600000),row.registration_id).run();
 }
 return sent;
}
export default {
 async fetch(){return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}})},
 async scheduled(_event,env,ctx){ctx.waitUntil(Promise.all([dispatch(env),dispatchParticipants(env)]))}
};
