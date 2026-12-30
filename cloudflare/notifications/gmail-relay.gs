// Google Apps Script standalone project; set script property SS_RELAY_KEY to a
// random 32+ character secret. Deploy Web app as owner, allow Anyone, then use
// URL + matching secret as private Cloudflare Worker secrets. No secrets in repo.
// Uses MailApp send scope only. Never logs request, address or signature.
const PROGRAMS = ['Ahli K3 Umum','Petugas P3K','Pengawas Operasional Pertama (POP)','Pengawas Operasional Madya (POM)','Pengawas Operasional Utama (POU)'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function json_(x) { return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON); }
function sign_(payload, key) { return Utilities.computeHmacSha256Signature(payload,key,Utilities.Charset.UTF_8).map(function(b){return ((b+256)%256).toString(16).padStart(2,'0');}).join(''); }
function equal_(a,b) { if(typeof a!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<b.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0; }
function email_(v){return typeof v==='string'&&v.length<=254&&/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(v);}
function doGet(){return json_({ok:false});}
function doPost(e) {
 const props=PropertiesService.getScriptProperties(),key=props.getProperty('SS_RELAY_KEY');
 let job;
 try{
  if(!key||key.length<32||!e||!e.postData||e.postData.contents.length>3000)return json_({ok:false});
  const envelope=JSON.parse(e.postData.contents);
  if(typeof envelope.payload!=='string'||!equal_(envelope.signature,sign_(envelope.payload,key)))return json_({ok:false});
  job=JSON.parse(envelope.payload);
  if(!UUID.test(job.id)||typeof job.program!=='string'||!job.program||job.program.length>100||/[<>\r\n]/.test(job.program)||!email_(job.email)||!Number.isSafeInteger(job.ts)||Math.abs(Date.now()-job.ts)>5*60000)return json_({ok:false});
 }catch(_){return json_({ok:false});}
 const lock=LockService.getScriptLock();
 if(!lock.tryLock(10000))return json_({ok:false,retry:true,reason:'busy'});
 try{
  const marker='sent:'+job.id,old=props.getProperty(marker);
  if(old&&old.startsWith('sent:'))return json_({ok:true,id:job.id});
  if(old)return json_({ok:false}); // uncertain in-flight result; no duplicate
  const day=Utilities.formatDate(new Date(),'GMT','yyyy-MM-dd'),dailyKey='daily:'+day,used=Number(props.getProperty(dailyKey)||'0');
  if(used>=100||MailApp.getRemainingDailyQuota()<1)return json_({ok:false,retry:true,reason:'quota'});
  const cutoff=Date.now()-90*86400000;
  for(const [k,v] of Object.entries(props.getProperties())){
   if(k.startsWith('sent:')&&Number(v.split(':')[1])<cutoff)props.deleteProperty(k);
   if(k.startsWith('daily:')&&k!==dailyKey)props.deleteProperty(k);
  }
  props.setProperty(marker,'sending:'+Date.now());
  props.setProperty(dailyKey,String(used+1));
  MailApp.sendEmail({to:job.email,name:'Solusi Sertifikat',subject:'Konfirmasi pendaftaran Solusi Sertifikat | '+job.id,
   body:'Halo,\n\nPendaftaran training dan uji kompetensi Anda telah berhasil diterima oleh Solusi Sertifikat.\nProgram: '+job.program+'\nNomor referensi: '+job.id+'\n\nSimpan nomor referensi ini. Tim administrasi akan memeriksa berkas dan menghubungi Anda untuk informasi selanjutnya. Penerimaan pendaftaran bukan berarti berkas sudah terverifikasi atau kelulusan dijamin.\n\nJika Anda tidak melakukan pendaftaran ini, abaikan pesan ini atau hubungi https://www.solusi-sertifikat.com/kontak/.\n\nSalam,\nTim Solusi Sertifikat'});
  props.setProperty(marker,'sent:'+Date.now());
  return json_({ok:true,id:job.id});
 }catch(_){return json_({ok:false});}finally{lock.releaseLock();}
}
// Run once as script owner to authorize MailApp without sending any email.
function authorizeSender(){return MailApp.getRemainingDailyQuota();}
