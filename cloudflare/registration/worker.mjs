import {serveExample,exampleAdmin,exampleAdminBase} from "./example-media.mjs";
import {documentExample,previewMarkup,guideCSS,previewJS} from "./guide.mjs";
import {ak3uTemplate,ak3uTemplateCSS,serveAk3uTemplate} from "./ak3u-templates.mjs";
import {loadRegistrationChrome,chromeCSS,marketingOrigin} from "./chrome.mjs";
import {defaultContent,loadContent,getProgram,groups,k3Groups} from "./content.mjs";
import {registrationEditor} from "./editor.mjs";
import { programRequirements, portfolioCode, getUploadRequirements, K3_UMUM, k3ParticipantRequirements } from "../../lib/training-registration.ts";
import { requirements, identity, validatedFiles, esc, trainingSchemes, MAX_FILE, MAX_TOTAL, MAX_BODY } from "./validation.mjs";
import { verifiedIdentity } from "./access.mjs";
import { resolveUser,authorize,restrictUI,has } from "../cms/rbac.mjs";
import { systemAdmin } from "../cms/users.mjs";
import {adminShell} from "../cms/shell.mjs";
import { cmsAdmin } from "../cms/admin.mjs";

const HOUR=3600000, DAY=24*HOUR;
const statuses=["submitted","review","revision","verified"];

const statusLabels={uploading:"Unggahan berlangsung",submitted:"Baru masuk",review:"Sedang diperiksa",revision:"Perlu perbaikan",verified:"Terverifikasi",cleanup:"Pembersihan",failed:"Gagal"};
const headers={"Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","Referrer-Policy":"same-origin","X-Frame-Options":"DENY","X-Robots-Tag":"noindex, nofollow","Permissions-Policy":"camera=(), microphone=(), geolocation=()"};
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,"Content-Type":"application/json; charset=utf-8"}});
const cap=(v,fallback,max)=>{const n=Number(v);return Number.isSafeInteger(n)&&n>=1?Math.min(n,max):fallback;};
// Missing config remains conservative; the explicitly approved production
// setting can serve a 100-person cohort with headroom while retaining guards.
const limits=env=>({bytes:cap(env.R2_BUDGET_BYTES,1073741824,3221225472),daily:cap(env.DAILY_REGISTRATIONS,15,120),monthly:cap(env.MONTHLY_REGISTRATIONS,200,200)});
const enabled=env=>env.REGISTRATION_ENABLED==="true"&&!!env.TURNSTILE_SECRET_KEY&&!!env.TURNSTILE_SITE_KEY&&!!env.ACCESS_AUD&&!!env.ACCESS_ISSUER&&!!env.ADMIN_EMAILS;
const sameOrigin=r=>r.headers.get("Origin")===new URL(r.url).origin;
const monthStart=now=>{const d=new Date(now);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1);};
const dayStart=now=>Math.floor(now/DAY)*DAY;
async function guard(env) {
  const now=Date.now(), l=limits(env),contentState=await loadContent(env.DB),content=contentState.published,programNames=content.programs.filter(p=>p.active).map(p=>p.id);
  const row=await env.DB.prepare("SELECT (SELECT manual_pause FROM registration_guard WHERE singleton=1) AS paused, COALESCE(SUM(reserved_bytes),0) AS bytes, COUNT(CASE WHEN created_at>=? THEN 1 END) AS daily, COUNT(CASE WHEN created_at>=? THEN 1 END) AS monthly FROM registrations").bind(dayStart(now),monthStart(now)).first();
  const saved=(await env.DB.prepare("SELECT program,paused,updated_at,updated_by FROM registration_program_status").all()).results;
  const settings=Object.fromEntries(programNames.map(program=>[program,saved.find(x=>x.program===program)||{program,paused:1,updated_at:0,updated_by:""}]));
  const ready=enabled(env)&&[0,1].includes(row?.paused)&&row.bytes<l.bytes&&row.daily<l.daily&&row.monthly<l.monthly;
  const masterOpen=ready&&row?.paused===0;
  const programs=Object.fromEntries(programNames.map(program=>[program,masterOpen&&settings[program].paused===0]));
  return {...row,content,contentRevision:contentState.publishedRevision,budgetBytes:l.bytes,dailyLimit:l.daily,monthlyLimit:l.monthly,remaining:Math.max(0,l.bytes-(row?.bytes||0)),ready,masterOpen,open:Object.values(programs).some(Boolean),programs,settings};
}
async function verifyTurnstile(r,env,token){
  if(typeof token!=="string"||!token||token.length>2048)return false;
  const res=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",signal:AbortSignal.timeout(10000),body:new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:token,remoteip:r.headers.get("CF-Connecting-IP")||""})});
  if(!res.ok)return false;
  const result=await res.json();
  return result.success===true&&result.hostname===env.PUBLIC_HOST&&result.action==="registration";
}
async function boundedForm(request){
  const length=Number(request.headers.get("content-length")||0);
  if(length>MAX_BODY||!request.headers.get("content-type")?.startsWith("multipart/form-data;")||!request.body)throw Error("Ukuran atau format unggahan tidak valid.");
  const reader=request.body.getReader();let size=0;const chunks=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();throw Error("Total berkas maksimal 20 MB.");}chunks.push(value);}}finally{reader.releaseLock();}
  return new Request(request.url,{method:"POST",headers:{"Content-Type":request.headers.get("content-type")},body:new Blob(chunks)}).formData();
}
async function cleanup(env,id){
  const items=await env.DB.prepare("SELECT object_key FROM registration_files WHERE registration_id=?").bind(id).all();
  const keys=items.results.map(x=>x.object_key);
  if(keys.length)await env.FILES.delete(keys);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM registration_files WHERE registration_id=?").bind(id),
    env.DB.prepare("DELETE FROM registration_extra_values WHERE registration_id=?").bind(id),
    env.DB.prepare("UPDATE registrations SET status='failed',nama='',nik='',tempat_lahir='',tanggal_lahir='',email='',nomor_wa='',jumlah_bawahan=0,reserved_bytes=0,reserved_objects=0 WHERE id=? AND status='cleanup'").bind(id)
  ]);
}
async function submit(request,env){
  if(!sameOrigin(request))return response({error:"Permintaan tidak diizinkan."},403);
  if(!enabled(env))return response({error:"Pendaftaran belum dibuka."},503);
  const availability=await guard(env);
  if(!availability.open)return response({error:"Pendaftaran sementara ditutup atau kuota telah tercapai."},503);
  // Accept the standard Turnstile multipart field (no custom fetch header);
  // keep the existing header flow for already-open forms. Both require valid,
  // one-time Siteverify results and exact hostname/action.
  const legacy=request.headers.get("X-Turnstile-Token");
  const verify=async token=>{try{return await verifyTurnstile(request,env,token);}catch{return false;}};
  if(legacy!==null&&!(await verify(legacy)))return response({error:"Verifikasi keamanan gagal. Ulangi verifikasi lalu kirim lagi.",code:"verification"},403);
  let form,data,docs,id;
  try{form=await boundedForm(request);}catch{return response({error:"Ukuran atau format unggahan tidak valid. Periksa berkas, lalu coba lagi.",code:"upload"},400);}
  if(legacy===null){const tokens=form.getAll("cf-turnstile-response");if(tokens.length!==1||!(await verify(tokens[0])))return response({error:"Verifikasi keamanan gagal. Ulangi verifikasi lalu kirim lagi.",code:"verification"},403);}
  form.delete("cf-turnstile-response");
  try{if(availability.contentRevision>0&&form.get("contentRevision")!==String(availability.contentRevision))throw Error("Formulir telah diperbarui. Muat ulang halaman sebelum mendaftar.");data=identity(form,availability.content);if(availability.programs[data.program]!==true)return response({error:"Pendaftaran program ini sedang ditutup."},503);docs=await validatedFiles(form,data.docs);id=form.get('requestId');if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)||form.getAll('requestId').length!==1)throw Error('Muat ulang formulir.');}
  catch(e){return response({error:e instanceof Error ? e.message:"Periksa data dan berkas."},400);}
  const prior=await env.DB.prepare('SELECT status FROM registrations WHERE id=?').bind(id).first();
  if(prior)return statuses.includes(prior.status)?response({success:true,reference:id}):response({error:'Pengajuan sudah tercatat atau gagal. Hubungi admin sebelum mengulang.'},409);
  const now=Date.now(),l=limits(env);
  const files=docs.files.map(d=>({...d,key:"registrations/"+id+"/"+d.id}));
  // D1 batch is atomic; the INSERT...SELECT reserves space before any bytes are written.
  const reserve=env.DB.prepare(`INSERT INTO registrations(id,created_at,status,scheme,program,nama,nik,tempat_lahir,tanggal_lahir,email,nomor_wa,jumlah_bawahan,consent_at,reserved_bytes,reserved_objects)
    SELECT ?,?,'uploading',?,?,?,?,?,?,?,?,?,?,?,?
    WHERE (SELECT manual_pause FROM registration_guard WHERE singleton=1)=0
    AND EXISTS(SELECT 1 FROM registration_program_status WHERE program=? AND paused=0)
    AND (SELECT published_revision FROM registration_content WHERE singleton=1)=?
    AND (SELECT COALESCE(SUM(reserved_bytes),0) FROM registrations)+?<=?
    AND (SELECT COUNT(*) FROM registrations WHERE created_at>=?)<?
    AND (SELECT COUNT(*) FROM registrations WHERE created_at>=?)<?`).bind(id,now,data.scheme,data.programName,data.nama,data.nik,data.tempatLahir,data.tanggalLahir,data.email,data.nomorWa,data.jumlahBawahan,now,docs.total,files.length,data.program,availability.contentRevision,docs.total,l.bytes,dayStart(now),l.daily,monthStart(now),l.monthly);
  const statements=[reserve,...files.map(d=>env.DB.prepare("INSERT INTO registration_files(registration_id,kind,label,object_key,mime,bytes) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM registrations WHERE id=?)").bind(id,d.id,d.label,d.key,d.mime,d.size,id)),...data.extra.map(f=>env.DB.prepare("INSERT INTO registration_extra_values(registration_id,field_id,label,value) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM registrations WHERE id=?)").bind(id,f.id,f.label,f.value,id))];
  const results=await env.DB.batch(statements);
  if(results[0].meta.changes!==1)return response({error:"Program ditutup atau kuota pendaftaran tercapai. Silakan hubungi pengelola."},503);
  try{
    for(const d of files)await env.FILES.put(d.key,d.file.stream(),{httpMetadata:{contentType:"application/octet-stream",cacheControl:"no-store"}});
    const update=await env.DB.prepare("UPDATE registrations SET status='submitted',submitted_at=? WHERE id=? AND status='uploading'").bind(Date.now(),id).run();
    if(update.meta.changes!==1)throw Error("Registration not finalized");
    return response({success:true,reference:id},201);
  }catch{
    try{await env.DB.prepare("UPDATE registrations SET status='cleanup' WHERE id=? AND status='uploading'").bind(id).run();const row=await env.DB.prepare("SELECT status FROM registrations WHERE id=?").bind(id).first();if(row?.status==="cleanup")await cleanup(env,id);}catch{/* reserve stays charged until cleanup succeeds */}
    return response({error:"Pengiriman belum berhasil dikonfirmasi. Hubungi admin sebelum mengirim ulang."},503);
  }
}
const css=`.registration-programs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:13px;margin-top:14px}.registration-program{border:1px solid #dce4eb;border-radius:10px;padding:15px;display:flex;flex-direction:column;gap:8px;min-width:0}.registration-program h3{font-size:16px;margin:0;overflow-wrap:anywhere}.registration-program .reg-state{display:inline-flex;align-self:flex-start;padding:4px 9px;border-radius:20px;font-weight:650;font-size:12px;background:#e9edf2;color:#3f4d60}.registration-program .reg-state.open{background:#dcefe4;color:#145838}.registration-program .reg-state.blocked{background:#fff0cb;color:#805100}.registration-program form{margin-top:auto}.registration-program .close-program{background:#a72d31;color:#fff}.registration-program .open-program{background:#176b49;color:#fff}.registration-program .reg-meta{font-size:12px;color:#64748b;overflow-wrap:anywhere}.registration-program .reg-links{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.registration-program .reg-links a{font-size:13px}.registration-emergency details{margin-top:10px}.registration-emergency summary{cursor:pointer;font-weight:650}.registration-emergency button{background:#a72d31}.registration-audit li{overflow-wrap:anywhere}.upload-field{padding:12px;border:1px solid #e1e7ee;border-radius:8px;min-width:0;display:flex;flex-direction:column;justify-content:space-between;gap:4px}.upload-field small{font-weight:400}.upload-summary #upload-progress{font-weight:700;color:#176b49;overflow-wrap:anywhere}[hidden]{display:none!important}.requirement-panel ol,.requirement-panel ul{padding-left:24px;margin:8px 0 18px}.requirement-panel li{margin:6px 0}.requirement-panel .portfolio-list{list-style:none;padding:0}.portfolio-list li{display:flex;gap:12px;align-items:baseline;border-bottom:1px solid #e9edf2;padding:8px 0}.portfolio-list strong{flex:none;font-size:12px;background:#edf2f7;border-radius:4px;padding:2px 7px;color:#354862}*{box-sizing:border-box}body{margin:0;background:#f5f7fa;color:#20243c;font:15px/1.6 system-ui,sans-serif}header{background:#222244;color:white;padding:24px 5%;}header a{color:#86efac}main{max-width:1000px;margin:auto;padding:22px 16px 60px}h1{font-size:clamp(23px,3.5vw,32px);line-height:1.25;margin:0}h2{font-size:19px;margin:0 0 12px}h3{font-size:15px;margin:10px 0}p{margin:7px 0 14px}.card{background:white;border:1px solid #dce2e9;border-radius:12px;padding:20px;margin-bottom:16px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.wide{grid-column:1/-1}label{display:block;font-weight:600}input:not([type=checkbox]),select,textarea{margin:6px 0 0;width:100%;min-width:0;padding:10px;border:1px solid #b8c1cf;border-radius:7px;font:inherit}input[type=file]{padding:8px;font-size:13px;max-width:100%;background:#f7f9fb}button,.button{display:inline-block;font:inherit;font-weight:700;color:#fff;background:#176b49;border:0;border-radius:7px;padding:10px 16px;text-decoration:none;cursor:pointer}button:disabled{background:#b5bbc4;cursor:not-allowed}.notice{background:#fff4dc;color:#684807;border:1px solid #ebd49a;padding:14px;border-radius:8px}.ok{background:#e5f6ed;color:#14532d}.muted{color:#687181;font-size:13px}.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.table{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:10px;border-bottom:1px solid #e0e5ec;vertical-align:top}a{color:#176b49}fieldset{border:0;padding:0;margin:0;min-width:0}fieldset:disabled{opacity:.65}dl{display:grid;grid-template-columns:minmax(100px,1fr) 2fr;gap:8px;overflow-wrap:anywhere}dt{font-weight:600}dd{margin:0}.badge{padding:3px 9px;background:#e3f4eb;border-radius:16px;color:#176b49}.meter{height:12px;border-radius:6px;background:#e0e5ec;overflow:hidden}.meter i{display:block;height:100%;background:#176b49}@media(max-width:600px){.grid{grid-template-columns:1fr}.card{padding:14px}header{padding:20px 16px}dl{grid-template-columns:1fr}dd{margin-bottom:6px}}`;
function html(title,body,script,turnstile,page,chrome){
  const nonce=crypto.randomUUID().replaceAll("-","");
  const external=turnstile?'<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>':"";
  return new Response('<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style nonce="'+nonce+'">'+css+guideCSS+ak3uTemplateCSS+chromeCSS+'body{background:'+page.background+'}.registration-hero{background:'+page.headerColor+'}main button:not(.preview-remove),main .button{background:'+page.accentColor+'}</style>'+external+'</head><body>'+chrome.header+'<section class="registration-hero"><div><p class="reg-brand">'+esc(page.brand)+'</p><h1>'+esc(title)+'</h1><p>'+esc(page.intro)+'</p></div></section><main>'+body+'</main>'+chrome.footer+(script?'<script nonce="'+nonce+'">'+script+'</script>':"")+'</body></html>',{headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; style-src 'nonce-"+nonce+"' 'unsafe-inline'; script-src 'nonce-"+nonce+"'"+(turnstile?" https://challenges.cloudflare.com":"")+"; frame-src "+(turnstile?"https://challenges.cloudflare.com":"'none'")+"; connect-src 'self'"+(turnstile?" https://challenges.cloudflare.com":"")+"; img-src 'self' data: blob: "+marketingOrigin}});
}
function fields(docs,active,preview,defaults,ak3u=false){
 return docs.map(d=>{const format=ak3u?ak3uTemplate(d.id):'';return '<div class="upload-field"'+(d.companyOnly?' data-company-only hidden':'')+'><label><span>'+esc(d.label)+(d.required===false?' (opsional)':'')+'</span><input type="file" name="'+esc(d.id)+'" data-required="'+(d.required!==false?'1':'0')+'" '+(active&&!d.companyOnly?(d.required!==false?'required':''):'disabled')+' accept="'+(d.format==="image"?"image/jpeg,image/png":"application/pdf,image/jpeg,image/png")+'"><small class="muted">'+(d.format==="image"?"JPG atau PNG":"PDF, JPG, atau PNG")+' · Maks. 3 MB</small></label>'+(format?(format+(d.exampleImage?documentExample(d,preview,defaults):'')):documentExample(d,preview,defaults))+previewMarkup+'</div>'}).join("");
}
function fieldMarkup(f,enabled=true){
 const attrs=' name="'+esc(f.id)+'" data-required="'+(f.required?'1':'0')+'" '+(enabled?(f.required?'required':''):'disabled')+' maxlength="500"'+(f.type==="tel"?' pattern="\\+?[0-9]{8,15}"':f.id==="k3Deposit"?' min="0" step="1" max="999999999999"':'');
 return '<label>'+esc(f.label)+(f.required?' *':' (opsional)')+(f.type==="select"?'<select'+attrs+'><option value="">Pilih</option>'+f.options.map(o=>'<option value="'+esc(o)+'">'+esc(o)+'</option>').join("")+'</select>':f.type==="textarea"?'<textarea'+attrs+' rows="3"></textarea>':'<input type="'+esc(f.type)+'"'+attrs+'>')+'</label>';
}
const k3DocGroup=d=>["ekTP","pasFoto"].includes(d.id)?"personal":d.id==="suratKerja"?"work":["ijazah","cv","suratSehat","paktaIntegritas"].includes(d.id)?"education":"training";
function k3Sections(p,content,active,preview){
 const selections=content.k3Fields||[];
 return k3Groups.map(([id,title])=>{
  const docs=p.documents.filter(d=>k3DocGroup(d)===id),extra=selections.filter(f=>f.group===id);
  const notice=id==="education"?'<p class="muted">Pendidikan minimal D3. Surat keterangan sehat disediakan penyelenggara; pakta integritas opsional dan ditandatangani pada hari pertama pelatihan.</p>':id==="work"?'<p class="muted">Boleh dilewati bagi peserta yang belum bekerja. Unggah surat keterangan kerja hanya jika tersedia.</p>':id==="training"?'<p class="muted">Program: '+esc(p.name)+'. Lokasi, tanggal, biaya dan uang muka dikonfirmasi oleh admin. Formulir ini tidak memproses pembayaran.</p>':'';

  return '<section class="card"><h2>'+esc(title)+'</h2>'+notice+'<div class="grid">'+extra.map(f=>fieldMarkup(f,active)).join("")+fields(docs,active,preview,content.exampleDefaults,true)+'</div></section>';
 }).join("");
}
function uploadPanels(selected,content,preview){
 return content.programs.filter(p=>p.active).map(p=>{
  const active=p.id===selected,basic=p.documents.filter(d=>d.group==="basic"),evidence=p.documents.filter(d=>d.group==="evidence"),count=p.documents.filter(d=>d.required!==false&&!d.companyOnly).length;
  if(p.id===K3_UMUM)return '<div class="upload-panel" data-upload-program="'+esc(p.id)+'" data-upload-count="'+count+'"'+(active?'':' hidden')+'>'+k3Sections(p,content,active,preview)+'</div>';
  return '<div class="upload-panel" data-upload-program="'+esc(p.id)+'" data-upload-count="'+count+'"'+(active?'':' hidden')+'><section class="card"><h2>Unggah dokumen dasar'+(p.code?' — '+esc(p.code):'')+'</h2><p class="muted">'+esc(p.name)+' · '+basic.filter(d=>d.required&&!d.companyOnly).length+' berkas wajib'+(basic.some(d=>d.companyOnly)?' (tambahan untuk utusan perusahaan)':'')+'</p><div class="grid">'+fields(basic,active,preview,content.exampleDefaults)+'</div></section>'+
   (evidence.length?'<section class="card"><h2>Unggah bukti relevan'+(p.code?' — '+esc(p.code):'')+'</h2><div class="grid">'+fields(evidence,active,preview,content.exampleDefaults)+'</div></section>':'')+'</div>';
 }).join("");
}
function requirementPanels(selected,content){
 const list=items=>items.map(item=>'<li>'+esc(item)+'</li>').join("");
 const markup=content.programs.filter(p=>p.active).map(p=>{
  const basic=p.documents.filter(d=>d.group==="basic"),evidence=p.documents.filter(d=>d.group==="evidence");
  return '<section class="card requirement-panel" data-requirements-program="'+esc(p.id)+'"'+(selected===p.id?'':' hidden')+'><h2>'+esc(p.code?'Persyaratan pendaftaran dan portofolio '+p.code:'Persyaratan '+p.name)+'</h2><p class="muted">'+esc(p.name)+'</p>'+
   (p.alternative?'<p class="notice">Penuhi salah satu jalur persyaratan berikut:</p>':'')+
   (p.eligibility.length?'<h3>Persyaratan dasar</h3><ol>'+list(p.eligibility)+'</ol>':'')+
   (basic.length?'<h3>Dokumen dasar</h3><ul>'+list(basic.map(d=>d.label+(d.required===false?' (opsional)':'')))+'</ul>':'')+
   (p.id===K3_UMUM?ak3uTemplate('suratSehat'):'')+
   (evidence.length?'<h3>Bukti relevan (portofolio)</h3><ul class="portfolio-list">'+evidence.map((d,i)=>{const m=d.label.match(/^(BR-\d+)\s*[—–-]\s*(.+)$/);return '<li><strong>'+esc(m?.[1]||portfolioCode(i))+'</strong><span>'+esc(m?.[2]||d.label)+(d.required===false?' (opsional)':'')+'</span></li>'}).join("")+'</ul>':'')+
   (p.warning?'<p class="notice">'+esc(p.warning)+'</p>':'')+'</section>';
 }).join("");
 return '<div id="registration-requirements">'+markup+'<p class="card muted" id="requirements-prompt"'+(selected?' hidden':'')+'>Pilih program untuk melihat persyaratan sebelum mengisi identitas.</p></div>';
}
function extraFields(content){
 return content.extra.length?'<section class="card"><h2>Informasi tambahan</h2><div class="grid">'+content.extra.map(f=>{
  const attrs=' name="'+esc(f.id)+'" '+(f.required?' required':'')+' maxlength="500"';
  return '<label>'+esc(f.label)+(f.required?'':' (opsional)')+(f.type==="select"?'<select'+attrs+'><option value="">Pilih</option>'+f.options.map(o=>'<option value="'+esc(o)+'">'+esc(o)+'</option>').join("")+'</select>':f.type==="textarea"?'<textarea'+attrs+' rows="3"></textarea>':'<input type="'+esc(f.type)+'"'+attrs+'>')+'</label>';
 }).join("")+'</div></section>':"";
}
async function publicForm(url,env,g,preview=false){
  const content=g.content,p=url.searchParams.get("program")||"", selected=getProgram(content,p)?p:"";
  const options=groups(content).map(s=>'<optgroup label="'+esc(s.name)+'">'+s.courses.map(x=>'<option value="'+esc(x)+'"'+(x===selected?' selected':'')+'>'+esc(getProgram(content,x).name)+'</option>').join("")+'</optgroup>').join("");
  const open=!!g.open,selectedOpen=g.programs[selected]===true,initialUpload=getProgram(content,selected),initialSupervisor=!!initialUpload?.requiresSubordinates;
  const notice=selected?(selectedOpen?"Pendaftaran program ini dibuka. Lengkapi identitas dan semua berkas wajib.":"Pendaftaran program ini sedang ditutup. Anda tetap dapat membaca persyaratan."):(open?"Pilih program untuk melihat status pendaftaran.":"Pendaftaran belum dibuka atau sedang mencapai batas kuota. Belum ada data pribadi yang diterima.");
  const body=(preview?'<p class="notice">PRATINJAU DRAF — tidak menerima pendaftaran.</p>':"")+'<p class="notice" id="program-status" role="status" aria-live="polite">'+esc(notice)+'</p>'+
    '<p class="muted">Berkas diproses melalui penyimpanan privat. Maksimal 3 MB per berkas, total 20 MB.</p><form id="registration" method="post" action="'+(preview?'/admin/registration-editor/preview':'/api/registrations')+'" enctype="multipart/form-data"><input type="hidden" name="requestId" value="'+crypto.randomUUID()+'"><input type="hidden" name="contentRevision" value="'+g.contentRevision+'"><section class="card"><h2>Program pendaftaran</h2><label>Skema dan program<select name="program" id="program" required><option value="">Pilih program</option>'+options+'</select></label></section>'+requirementPanels(selected,content)+
    '<fieldset id="personal" '+(selectedOpen?"":"disabled")+'><section class="card"><h2>Identitas peserta</h2><div class="grid"><label class="wide">'+esc(content.labels.nama)+'<input name="nama" required maxlength="150" autocomplete="name" placeholder="Nama lengkap sesuai identitas"></label><label>'+esc(content.labels.nik)+'<input name="nik" required placeholder="16 digit sesuai KTP" inputmode="numeric" pattern="[0-9]{16}" maxlength="16"></label><label>'+esc(content.labels.tempatLahir)+'<input name="tempatLahir" required maxlength="100" placeholder="Kota/kabupaten sesuai identitas"></label><label>'+esc(content.labels.tanggalLahir)+'<input name="tanggalLahir" type="date" required max="'+new Date().toISOString().slice(0,10)+'"></label><label>'+esc(content.labels.email)+'<input name="email" type="email" required maxlength="254" placeholder="nama@email.com" autocomplete="email"></label><label>'+esc(content.labels.nomorWa)+'<input name="nomorWa" type="tel" required maxlength="16" placeholder="08xxxxxxxxxx" autocomplete="tel" pattern="\\+?[0-9]{8,15}"></label><label id="supervisor-field"'+(initialSupervisor?'':' hidden')+'>'+esc(content.labels.jumlahBawahan)+'<input name="jumlahBawahan" type="number" min="1" max="1000000" '+(initialSupervisor?'required':'disabled')+'></label></div><div id="company-fields"'+(initialUpload?.requiresCompanyChoice?'':' hidden')+'><label>Kategori peserta<select name="utusanPerusahaan" id="company-choice" '+(initialUpload?.requiresCompanyChoice?'required':'disabled')+'><option value="">Pilih kategori</option><option value="no">Mandiri / bukan utusan perusahaan</option><option value="yes">Utusan perusahaan</option></select></label><label><input type="checkbox" name="k3Eligibility" value="yes" '+(initialUpload?.requiresCompanyChoice?'required':'disabled')+'> '+(selected===K3_UMUM?'Saya memenuhi persyaratan pendidikan minimal D3 dan kemampuan mengoperasikan komputer, laptop, atau tablet.':'Saya memenuhi persyaratan peserta yang berlaku untuk program ini.')+'</label></div></section>'+
    '<section class="card upload-summary"><h2>Kelengkapan dokumen</h2><p id="upload-progress" role="status" aria-live="polite">Pilih program untuk mengetahui jumlah berkas wajib.</p><p class="muted">Maksimal 3 MB per berkas dan 20 MB untuk seluruh dokumen. Pas foto wajib JPG/PNG. Buka contoh unggahan pada setiap dokumen; gambar yang dipilih dapat diperiksa sebelum dikirim. Semua berkas diperiksa oleh admin.</p></section>'+uploadPanels(selected,content,preview)+extraFields(content)+'<section class="card"><label><input type="checkbox" name="consent" value="yes" required> '+esc(content.page.consent)+'</label>'+
    (open?'<div id="program-turnstile"'+(selectedOpen?'':' hidden')+'><div class="cf-turnstile" data-sitekey="'+esc(env.TURNSTILE_SITE_KEY)+'" data-action="registration" data-refresh-expired="auto" data-refresh-timeout="auto"></div></div>':"")+'<p id="message" role="status" aria-live="polite"></p><button id="submit" type="submit" '+(selectedOpen?"":"disabled")+'>'+esc(content.page.button)+'</button></section></fieldset></form>';
  const script=`const preview=${preview};const form=document.getElementById("registration"),program=document.getElementById("program"),msg=document.getElementById("message"),submit=document.getElementById("submit"),personal=document.getElementById("personal"),supervisor=document.getElementById("supervisor-field"),progress=document.getElementById("upload-progress"),companyFields=document.getElementById("company-fields"),company=document.getElementById("company-choice"),confirmK3=companyFields.querySelector('input[name="k3Eligibility"]'),panels=Array.from(document.querySelectorAll("[data-upload-program]"));let busy=false,completed=false;let availability=${JSON.stringify(g.programs)};const companyPrograms=${JSON.stringify(content.programs.filter(p=>p.requiresCompanyChoice).map(p=>p.id))},supervisorPrograms=${JSON.stringify(content.programs.filter(p=>p.requiresSubordinates).map(p=>p.id))};
${previewJS}
const activePanel=()=>panels.find(panel=>panel.dataset.uploadProgram===program.value);
const refresh=()=>{const panel=activePanel();let count=0,total=0,invalid=false;const inputs=panel?Array.from(panel.querySelectorAll('input[type="file"]:not([disabled])')):[];for(const input of inputs){const f=input.files[0];let error="";if(f){if(input.required)count++;total+=f.size;if(!f.size)error="Berkas kosong.";else if(f.size>${MAX_FILE})error="Maksimal 3 MB per berkas.";else if(!input.accept.split(",").includes(f.type))error="Format berkas tidak sesuai.";}input.setCustomValidity(error);if(error)invalid=true;}const tooLarge=total>${MAX_TOTAL};progress.textContent=panel?count+" / "+inputs.filter(i=>i.required).length+" berkas wajib dipilih · "+(total/1048576).toFixed(2)+" / 20 MB"+(tooLarge?" — Total melebihi 20 MB.":invalid?" — Periksa ukuran atau format berkas.":""):"Pilih program untuk mengetahui jumlah berkas wajib.";submit.disabled=preview||availability[program.value]!==true||!panel||busy||completed||tooLarge||invalid||(companyPrograms.includes(program.value)&&!company.value);syncPreviews();};
const update=()=>{const panel=activePanel(),isK3=companyPrograms.includes(program.value);companyFields.hidden=!isK3;company.disabled=!isK3;company.required=isK3;confirmK3.disabled=!isK3;confirmK3.required=isK3;if(!isK3){company.value="";confirmK3.checked=false;}for(const item of panels){const active=item===panel;item.hidden=!active;for(const input of item.querySelectorAll("input,select,textarea")){const conditional=input.closest("[data-company-only]"),enabled=active&&(!conditional||company.value==="yes");if(conditional)conditional.hidden=!enabled;if(!enabled){input.value="";input.setCustomValidity("");}input.disabled=!enabled;input.required=enabled&&input.dataset.required==="1";}}const needs=supervisorPrograms.includes(program.value),input=supervisor.querySelector("input");supervisor.hidden=!needs;input.disabled=!needs;input.required=needs;if(!needs)input.value="";document.querySelectorAll("[data-requirements-program]").forEach(p=>{p.hidden=p.dataset.requirementsProgram!==program.value});document.getElementById("requirements-prompt").hidden=!!program.value;const isOpen=availability[program.value]===true;personal.disabled=(!preview&&!isOpen)||!panel||completed;const widget=document.getElementById("program-turnstile");if(widget)widget.hidden=!isOpen;document.getElementById("program-status").textContent=program.value?(isOpen?"Pendaftaran program ini dibuka. Lengkapi identitas dan semua berkas wajib.":"Pendaftaran program ini sedang ditutup. Anda tetap dapat membaca persyaratan."):(Object.values(availability).some(Boolean)?"Pilih program untuk melihat status pendaftaran.":"Pendaftaran belum dibuka atau sedang mencapai batas kuota. Belum ada data pribadi yang diterima.");refresh();};const updateAvailability=async()=>{if(preview)return;try{const r=await fetch("/health",{cache:"no-store",credentials:"omit"});if(preview||!r.ok)return;const state=await r.json();if(busy||completed||!state.programs||typeof state.programs!=="object")return;const fresh=Object.fromEntries(Object.keys(availability).map(p=>[p,state.programs[p]===true]));if(!document.getElementById("program-turnstile")&&fresh[program.value]===true){document.getElementById("program-status").textContent="Program telah dibuka. Muat ulang halaman untuk mengisi formulir.";return;}availability=fresh;update();}catch{/* API still enforces the current policy. */}};program.addEventListener("change",()=>{update();updateAvailability();});window.addEventListener("focus",()=>{if(!busy&&!completed)updateAvailability()});company.addEventListener("change",update);form.addEventListener("change",e=>{if(e.target.matches('input[type="file"]'))refresh();});update();
const confirmed=ref=>{completed=true;form.reset();update();program.disabled=true;msg.textContent="Pendaftaran berhasil. Simpan nomor pendaftaran: "+ref+". Konfirmasi email masuk antrean; nomor referensi tetap berlaku meskipun email belum diterima.";msg.className="notice ok";};
const checkReceipt=async ref=>{try{const r=await fetch("/api/registrations/receipt",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({requestId:ref}),cache:"no-store",redirect:"error"});if(!r.ok)return null;return (await r.json()).state||null;}catch{return null;}};
const recovery=async(ref,detail)=>{const state=await checkReceipt(ref);if(state==="submitted"){confirmed(ref);return;}if(state==="processing"){msg.textContent="Berkas sedang diproses. Jangan kirim ulang dulu. Nomor rujukan: "+ref;return;}if(state==="failed"){msg.textContent="Pengajuan sebelumnya gagal. Hubungi admin dengan nomor rujukan: "+ref;return;}msg.textContent=detail+" Data dan berkas pada halaman ini tetap ada. "+(state==="missing"?"Belum ada pendaftaran tercatat; ulangi verifikasi lalu tekan Kirim Pendaftaran lagi.":"Periksa koneksi dan coba lagi dari halaman ini (tanpa memuat ulang).")+" Nomor rujukan: "+ref;};
form.addEventListener("submit",async e=>{e.preventDefault();if(preview||busy||personal.disabled||completed)return;const fd=new FormData(form);let total=0;for(const v of fd.values())if(v instanceof File){if(v.size>${MAX_FILE}){msg.textContent="Setiap berkas maksimal 3 MB.";return;}total+=v.size;}if(total>${MAX_TOTAL}){msg.textContent="Total berkas maksimal 20 MB.";return;}const token=fd.get("cf-turnstile-response"),ref=fd.get("requestId");if(!token){msg.textContent="Selesaikan verifikasi keamanan terlebih dahulu.";return;}busy=true;program.disabled=true;refresh();msg.className="";msg.textContent="Mengirim berkas, jangan tutup halaman…";try{const r=await fetch("/api/registrations",{method:"POST",body:fd,cache:"no-store",redirect:"error"});if(!r.headers.get("content-type")?.includes("application/json")){const ray=r.headers.get("cf-ray");await recovery(ref,"Pengiriman ditolak oleh jaringan/layanan (HTTP "+r.status+(ray?", kode "+ray:"")+").");return;}const out=await r.json();if(!r.ok||!out.success){if(r.status>=500||r.status===409){await recovery(ref,out.error||"Pengiriman belum dikonfirmasi.");return;}msg.textContent=out.error||"Pengiriman gagal. Periksa data dan verifikasi.";return;}if(out.reference!==ref){await recovery(ref,"Nomor konfirmasi tidak sesuai.");return;}confirmed(ref);}catch{await recovery(ref,"Koneksi pengiriman terputus.");}finally{busy=false;program.disabled=completed;refresh();if(!completed&&window.turnstile)try{window.turnstile.reset();}catch{}}});

`;
  return html(content.page.title,body,script,open&&!preview,content.page,await loadRegistrationChrome(env));
}
function adminPage(title,body,active="registration"){return adminShell('<h1>'+esc(title)+'</h1>'+body,{title,active,css,headers});}
function adminNav(){return "";}
const formatDate=ms=>ms?new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(new Date(ms)):"Belum diubah";
function programCards(g,user){
  const canWrite=has(user,"registration.write");
  return groups(g.content).flatMap(s=>s.courses.map(program=>{
    const setting=g.settings[program],configured=setting.paused===0,accepting=g.programs[program]===true;
    const state=accepting?"open":configured?"blocked":"closed";
    const label=accepting?"Dibuka":configured?"Tertahan pengaman":"Ditutup";
    const button=canWrite?'<form method="post" action="/admin/program-status"><input type="hidden" name="program" value="'+esc(program)+'"><input type="hidden" name="action" value="'+(configured?'close':'open')+'"><button class="'+(configured?'close-program':'open-program')+'" type="submit" aria-label="'+esc((configured?'Tutup ':'Buka ')+program)+'">'+(configured?'Tutup program':'Buka program')+'</button></form>':'';
    const preview="/pendaftaran?program="+encodeURIComponent(program);
    return '<article class="registration-program" data-registration-program="'+esc(program)+'"><small class="muted">'+esc(s.name)+'</small><h3>'+esc(getProgram(g.content,program).name)+'</h3><span class="reg-state '+state+'">'+label+'</span>'+(!accepting&&configured?'<small class="muted">Pilihan buka tersimpan; pengaman global/kuota masih menahan.</small>':'')+'<span class="reg-meta">'+esc(formatDate(setting.updated_at))+(setting.updated_by?' · '+esc(setting.updated_by):'')+'</span><div class="reg-links">'+button+'<a href="'+esc(preview)+'" target="_blank" rel="noopener">Lihat persyaratan &amp; status</a></div></article>';
  })).join("");
}

async function admin(request,env,url,actor){
  if(request.method==="POST"&&!sameOrigin(request))return response({error:"Permintaan tidak diizinkan."},403);
  const path=url.pathname;
  if((path==="/admin"||path==="/admin/registration-data"||path==="/admin/registration-status")&&request.method==="GET"){
    const g=await guard(env),offset=Math.max(0,Math.min(10000,Number.parseInt(url.searchParams.get("offset")||"0",10)||0));
    const rows=await env.DB.prepare("SELECT id,nama,program,status,submitted_at FROM registrations WHERE status IN ('submitted','review','revision','verified') ORDER BY submitted_at DESC LIMIT 25 OFFSET ?").bind(offset).all();
    const mb=(g.bytes/1048576).toFixed(1),total=(g.budgetBytes/1048576).toFixed(0);
    const user=env.CMS_CURRENT_USER,activity=(await env.DB.prepare("SELECT actor,action,created_at FROM registration_audit WHERE action LIKE 'program:%' OR action IN ('pause','resume') ORDER BY id DESC LIMIT 12").all()).results;
    const reason=!g.ready?"Konfigurasi belum lengkap atau batas aplikasi tercapai":g.paused===1?"Jeda darurat sedang aktif":"Pengaman siap menerima program yang dibuka";
    const emergency=user?.role==="super_admin"?'<details><summary>Pengaman global (darurat)</summary><p class="muted">Hentikan atau lanjutkan penerimaan seluruh program hanya jika diperlukan. Pengaturan masing-masing program tetap tersimpan.</p><form method="post" action="/admin/pause"><input type="hidden" name="pause" value="'+(g.paused===1?"0":"1")+'"><button type="submit">'+(g.paused===1?"Lanjutkan penerimaan sesuai program":"Jeda darurat seluruh program")+'</button></form></details>':'';
    const recent='<section class="card registration-audit"><h2>Riwayat pengaturan pendaftaran</h2>'+(activity.length?'<ul>'+activity.map(entry=>{const m=entry.action.match(/^program:(open|close):(.*)$/),label=m?(m[1]==="open"?"Membuka ":"Menutup ")+m[2]:entry.action==="pause"?"Mengaktifkan jeda darurat":"Melanjutkan pengaman global";return '<li>'+esc(label)+' — '+esc(entry.actor)+' · '+esc(formatDate(entry.created_at))+'</li>'}).join("")+'</ul>':'<p class="muted">Belum ada perubahan status.</p>')+'</section>';
    const whole=path==="/admin",showStatus=whole||path==="/admin/registration-status",showData=whole||path==="/admin/registration-data";
    return adminPage(whole?"Pendaftaran":showStatus?"Status pendaftaran":"Data pendaftar",adminNav()+(url.searchParams.get("saved")==="1"?'<p class="notice ok" role="status">Pengaturan pendaftaran berhasil disimpan.</p>':'')+(showStatus?'<section class="card"><h2>Buka / tutup pendaftaran per program</h2><p class="muted">Ubah status satu program tanpa memengaruhi program lainnya. Persyaratan tetap dapat dibaca saat ditutup.</p><div class="registration-programs">'+programCards(g,user)+'</div></section><section class="card registration-emergency"><h2>Zero Bill Guard</h2><p><strong>'+esc(reason)+'</strong></p><p>Penyimpanan terpesan: '+esc(mb)+' MB. Batas aplikasi: '+esc(total)+' MB.</p><p>Pengajuan hari ini: '+esc(g.daily)+' / '+limits(env).daily+' · bulan ini: '+esc(g.monthly)+' / '+limits(env).monthly+'</p><p class="muted">Batas aplikasi bukan pemantauan tagihan seluruh akun Cloudflare.</p>'+emergency+'</section>'+recent:'')+(showData?'<section class="card table"><h2>Daftar pendaftar</h2><table><thead><tr><th>Nama</th><th>Program</th><th>Status</th><th></th></tr></thead><tbody>'+rows.results.map(r=>'<tr><td>'+esc(r.nama)+'</td><td>'+esc(r.program)+'</td><td>'+esc(statusLabels[r.status])+'</td><td><a href="/admin/registrations/'+esc(r.id)+'">Detail</a></td></tr>').join("")+'</tbody></table>'+(!rows.results.length?'<p>Belum ada pendaftaran.</p>':"")+'<p class="row">'+(offset?'<a href="/admin/registration-data?offset='+Math.max(0,offset-25)+'">Sebelumnya</a>':"")+(rows.results.length===25?'<a href="/admin/registration-data?offset='+(offset+25)+'">Berikutnya</a>':"")+'</p></section>':''),whole?'registration':showStatus?'registration-status':'registration-data');
  }
  if(path==="/admin/program-status"&&request.method==="POST"){
    if(!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")||Number(request.headers.get("content-length")||0)>4096)return response({error:"Format permintaan tidak valid."},400);
    const form=await request.formData(),program=form.get("program"),action=form.get("action");
    if(typeof program!=="string"||!getProgram((await loadContent(env.DB)).published,program)||form.getAll("program").length!==1||form.getAll("action").length!==1||!["open","close"].includes(action))return response({error:"Program atau tindakan tidak valid."},400);
    if(action==="open"&&!enabled(env))return response({error:"Konfigurasi keamanan pendaftaran belum lengkap."},409);
    const now=Date.now(),paused=action==="open"?0:1;
    await env.DB.batch([
      env.DB.prepare("INSERT INTO registration_program_status(program,paused,updated_at,updated_by) VALUES(?,?,?,?) ON CONFLICT(program) DO UPDATE SET paused=excluded.paused,updated_at=excluded.updated_at,updated_by=excluded.updated_by WHERE registration_program_status.paused<>excluded.paused").bind(program,paused,now,actor),
      env.DB.prepare("INSERT INTO registration_audit(actor,action,created_at) SELECT ?,?,? WHERE changes()=1").bind(actor,"program:"+action+":"+program,now)
    ]);
    return new Response(null,{status:303,headers:{...headers,Location:"/admin/registration-status?saved=1"}});
  }
  if(path==="/admin/pause"&&request.method==="POST"){
    if(env.CMS_CURRENT_USER?.role!=="super_admin")return response({error:"Hanya Super Admin yang dapat mengubah jeda darurat."},403);
    const form=await request.formData(),value=form.get("pause");if(form.getAll("pause").length!==1||(value!=="0"&&value!=="1"))return response({error:"Tindakan tidak valid."},400);
    if(value==="0"&&!enabled(env))return response({error:"Konfigurasi belum lengkap."},409);
    await env.DB.batch([env.DB.prepare("UPDATE registration_guard SET manual_pause=? WHERE singleton=1 AND manual_pause<>?").bind(Number(value),Number(value)),env.DB.prepare("INSERT INTO registration_audit(actor,action,created_at) SELECT ?,?,? WHERE changes()=1").bind(actor,value==="1"?"pause":"resume",Date.now())]);return new Response(null,{status:303,headers:{...headers,Location:"/admin?saved=1"}});
  }
  const match=path.match(/^\/admin\/registrations\/([0-9a-f-]{36})(?:\/(file)\/([a-zA-Z0-9]+)|\/(status))?$/);
  if(!match)return response({error:"Tidak ditemukan."},404);
  const id=match[1];
  const row=await env.DB.prepare("SELECT * FROM registrations WHERE id=? AND status IN ('submitted','review','revision','verified')").bind(id).first();
  if(!row)return response({error:"Tidak ditemukan."},404);
  if(match[2]==="file"&&request.method==="GET"){
    const file=await env.DB.prepare("SELECT * FROM registration_files WHERE registration_id=? AND kind=?").bind(id,match[3]).first();if(!file)return response({error:"Berkas tidak ditemukan."},404);
    const now=Date.now();const download=await env.DB.prepare("INSERT INTO registration_audit(registration_id,actor,action,created_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM registration_audit WHERE action LIKE 'download:%' AND created_at>=?)<100 AND (SELECT COUNT(*) FROM registration_audit WHERE action LIKE 'download:%' AND created_at>=?)<3000").bind(id,actor,"download:"+file.kind,now,dayStart(now),monthStart(now)).run();
    if(download.meta.changes!==1)return response({error:"Batas unduhan aplikasi tercapai."},429);
    const obj=await env.FILES.get(file.object_key);if(!obj)return response({error:"Berkas tidak tersedia."},404);
    const ext=file.mime==="image/jpeg"?"jpg":file.mime==="image/png"?"png":"pdf";
    return new Response(obj.body,{headers:{...headers,"Content-Type":"application/octet-stream","Content-Disposition":'attachment; filename="'+file.kind+'.'+ext+'"'}});
  }
  if(match[4]==="status"&&request.method==="POST"){
    const form=await request.formData(),s=form.get("status");if(typeof s!=="string"||!statuses.includes(s))return response({error:"Status tidak valid."},400);
    await env.DB.batch([env.DB.prepare("UPDATE registrations SET status=? WHERE id=?").bind(s,id),env.DB.prepare("INSERT INTO registration_audit(registration_id,actor,action,created_at) VALUES(?,?,?,?)").bind(id,actor,"status:"+s,Date.now())]);return new Response(null,{status:303,headers:{...headers,Location:"/admin/registrations/"+id}});
  }
  if(match[2]||match[4]||request.method!=="GET")return response({error:"Tidak ditemukan."},404);
  const files=await env.DB.prepare("SELECT kind,label,bytes FROM registration_files WHERE registration_id=? ORDER BY kind").bind(id).all();
  await env.DB.prepare("INSERT INTO registration_audit(registration_id,actor,action,created_at) VALUES(?,?,?,?)").bind(id,actor,"view",Date.now()).run();
  const extra=(await env.DB.prepare("SELECT label,value FROM registration_extra_values WHERE registration_id=? ORDER BY field_id").bind(id).all()).results;
  const mail=await env.DB.prepare("SELECT admin_state,participant_state FROM registration_notifications WHERE registration_id=?").bind(id).first();
  const mailLabel=state=>({pending:"Menunggu pengiriman",sending:"Sedang diproses",sent:"Diterima layanan email",failed:"Perlu pemeriksaan"})[state]||"Tidak dijadwalkan";
  const details=[["Email notifikasi admin",mailLabel(mail?.admin_state)],["Email konfirmasi peserta",mailLabel(mail?.participant_state)],["Nomor pendaftaran",row.id],["Nama",row.nama],["NIK",row.nik],["Tempat lahir",row.tempat_lahir],["Tanggal lahir",row.tanggal_lahir],["Email",row.email],["Nomor HP/WA",row.nomor_wa],["Skema",row.scheme],["Program",row.program],["Jumlah bawahan",row.jumlah_bawahan===0&&getUploadRequirements(row.program)?.requiresSubordinates===false?"Tidak diwajibkan":row.jumlah_bawahan]];
  return adminPage("Detail pendaftaran",adminNav()+'<section class="card"><h2>Data peserta</h2><dl>'+[...details,...extra.map(f=>[f.label,f.value])].map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join("")+'</dl><form method="post" action="/admin/registrations/'+id+'/status"><label>Status<select name="status">'+statuses.map(s=>'<option value="'+s+'"'+(s===row.status?" selected":"")+'>'+esc(statusLabels[s])+'</option>').join("")+'</select></label><button>Simpan status</button></form></section><section class="card"><h2>Dokumen privat</h2>'+files.results.map(f=>'<p><a href="/admin/registrations/'+id+'/file/'+esc(f.kind)+'">'+esc(f.label)+'</a> <span class="muted">('+Math.ceil(f.bytes/1024)+' KB)</span></p>').join("")+'</section>');
}
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    // No workers.dev or unapproved hostname bypass.
    if(url.protocol!=="https:"||url.hostname!==env.PUBLIC_HOST)return response({error:"Alamat tidak diizinkan."},403);
    try{
      if(url.pathname==="/admin"||url.pathname.startsWith("/admin/")){
        const diagnostic={},identity=await verifiedIdentity(request,env,diagnostic);
        const user=await resolveUser(env,identity);
        if(!user)return new Response("Akses ditolak. Pastikan akun aktif dan login melalui Cloudflare Access.",{status:403,headers});
        const denied=await authorize(request,env,user,url);if(denied)return denied;
        const scoped={...env,CMS_CURRENT_USER:user};
        let page;
        if(url.pathname==="/admin/cms/key-status"){
          if(user.role!=="super_admin")return response({error:"Akses ditolak."},403);
          return response({source:diagnostic.source},200);
        }
        if([exampleAdminBase+"/example-upload",exampleAdminBase+"/example-preview",exampleAdminBase+"/example-library"].includes(url.pathname))page=await exampleAdmin(request,scoped,url,user);
        else if(url.pathname.startsWith("/admin/registration-editor/"))page=await registrationEditor(request,scoped,url,user,(content,rev,program)=>{const previewUrl=new URL(url);if(program)previewUrl.searchParams.set("program",program);return publicForm(previewUrl,scoped,{content,contentRevision:rev,programs:Object.fromEntries(content.programs.map(p=>[p.id,false])),open:false},true)});
        else if(/^\/admin\/cms\/(users|roles|activity)(\/|$)/.test(url.pathname))page=await systemAdmin(request,scoped,user,url);
        else if(url.pathname==="/admin/cms"||url.pathname.startsWith("/admin/cms/"))page=await cmsAdmin(request,scoped,user.email,url);
        else page=await admin(request,scoped,url,user.email);
        if(page.headers.get("Content-Type")?.includes("text/html")){
          const result=new Response(page.body,page);
          result.headers.set("Referrer-Policy","same-origin");
          return restrictUI(result,user,url);
        }
        return page;
      }
      if(url.pathname.startsWith("/registration-template/ak3u/"))return serveAk3uTemplate(request,url);
      if(url.pathname.startsWith("/registration-example/"))return await serveExample(request,env,url);
      // A receipt contains only the status for an unguessable per-form UUID,
      // never names or contact details. It resolves a lost submission response
      // without resending mail or creating another registration.
      if(url.pathname==="/api/registrations/receipt"&&request.method==="POST"){
        if(!sameOrigin(request))return response({error:"Permintaan tidak diizinkan."},403);
        if(!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return response({error:"Format tidak valid."},400);
        const len=Number(request.headers.get("content-length")||0);if(len>128||!request.body)return response({error:"Format tidak valid."},400);
        const reader=request.body.getReader();let body="",bytes=0;try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>128){await reader.cancel();return response({error:"Format tidak valid."},400);}body+=new TextDecoder().decode(value);}}finally{reader.releaseLock();}
        const form=new URLSearchParams(body),ref=form.get("requestId");
        if(!ref||form.getAll("requestId").length!==1||!(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/).test(ref))return response({error:"Format tidak valid."},400);
        const row=await env.DB.prepare("SELECT status FROM registrations WHERE id=?").bind(ref).first();
        return response({state:!row?"missing":statuses.includes(row.status)?"submitted":row.status==="uploading"?"processing":"failed"});
      }
      if(url.pathname==="/api/registrations"&&request.method==="POST")return await submit(request,env);
      if((url.pathname==="/"||url.pathname==="/pendaftaran")&&request.method==="GET")return await publicForm(url,env,await guard(env));
      if(url.pathname==="/registration-content"&&request.method==="GET"){const state=await guard(env);return response({page:state.content.page,programs:state.content.programs.filter(p=>p.active).map(p=>({id:p.id,name:p.name,scheme:p.scheme,code:p.code,alternative:p.alternative,requiresCompanyChoice:p.requiresCompanyChoice,requiresSubordinates:p.requiresSubordinates,eligibility:p.eligibility,warning:p.warning,documents:p.documents.map(d=>({label:d.label,required:d.required,companyOnly:d.companyOnly})),open:state.programs[p.id]===true}))});}
      if(url.pathname==="/health"&&request.method==="GET"){await env.DB.prepare("SELECT 1 FROM registration_guard WHERE singleton=1").first();const state=await guard(env);return response({ok:true,registrationOpen:state.open,registrationReady:state.ready,programs:state.programs});}
      return response({error:"Tidak ditemukan."},404);
    }catch{return response({error:"Layanan sementara tidak tersedia."},503);}
  },
  async scheduled(_event,env){
    // Only abandoned or failed uploads. Submitted records are never automatically deleted.
    const rows=await env.DB.prepare("SELECT id FROM registrations WHERE status='cleanup' OR (status='uploading' AND created_at<?) LIMIT 10").bind(Date.now()-2*HOUR).all();
    for(const row of rows.results){try{await env.DB.prepare("UPDATE registrations SET status='cleanup' WHERE id=? AND status IN ('uploading','cleanup')").bind(row.id).run();const current=await env.DB.prepare("SELECT status FROM registrations WHERE id=?").bind(row.id).first();if(current?.status==="cleanup")await cleanup(env,row.id);}catch{/* reservation retained */}}
  }
};

