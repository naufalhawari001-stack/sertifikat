import {esc} from "./model.mjs";
import {adminShell} from "../cms/shell.mjs";
import {has} from "../cms/rbac.mjs";
import {VISUAL_MEDIA_CSS,VISUAL_MEDIA_SCRIPT} from "../cms/visual-media.mjs";
import {originalKey,originalId,originalField,makeOriginalPatches,staticImage,ORIGINAL_WEB as WEB} from "./original-model.mjs";
import {ORIGINAL_DOM_SCRIPT} from "./original-runtime.mjs";
export const ORIGINAL_ADMIN="/admin/cms/builder/original";
const base=ORIGINAL_ADMIN,guard="EXISTS(SELECT 1 FROM cms_builder_settings WHERE singleton=1 AND paused=0) AND EXISTS(SELECT 1 FROM cms_source_snapshot WHERE singleton=1 AND state='verified')";
const mediaGuard="NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE json_extract(j.value,'$.kind') IN ('image','background') AND json_extract(j.value,'$.value') GLOB '/cms-media/*' AND NOT EXISTS(SELECT 1 FROM cms_builder_media m WHERE m.state='published' AND '/cms-media/'||m.id||'.'||m.ext=json_extract(j.value,'$.value')))";
const headers={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const fail=(msg,status=400)=>new Response(msg,{status,headers:{...headers,"Content-Type":"text/plain; charset=utf-8"}});
const hidden=(name,value)=>'<input type="hidden" name="'+name+'" value="'+esc(value)+'">';
const editUrl=id=>base+"?id="+encodeURIComponent(id)+"&key=site";
const pretty={text:"Teks",alt:"Deskripsi gambar",link:"Tautan",image:"Gambar",background:"Gambar latar",counter:"Angka statistik",video:"Video YouTube",embed:"Peta / video embed"};
const CSS=`
.original-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;flex-wrap:wrap}.original-head p{color:#65768b;max-width:720px}.original-index{display:grid;grid-template-columns:repeat(auto-fit,minmax(235px,1fr));gap:11px}.original-index a{display:block;background:white;padding:15px;border:1px solid #d9e3ed;border-radius:10px;color:#183752;text-decoration:none}.original-index a:hover{border-color:#215dc2;background:#f6faff}.original-index b{display:block;font-size:16px;overflow-wrap:anywhere}.original-index small{display:block;color:#63758b;margin-top:5px}.original-editor{max-width:1500px;margin:auto}.original-bar{position:sticky;top:75px;z-index:8;background:white;display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:11px;border:1px solid #dce4ee;border-radius:10px;margin:12px 0}.original-bar .row{display:flex;gap:7px;align-items:center;flex-wrap:wrap}.original-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(310px,405px);gap:14px;align-items:start}.original-layout>*{min-width:0}.original-preview{position:sticky;top:145px;border:1px solid #dce4ee;border-radius:12px;background:white;overflow:hidden}.original-preview-head{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:11px;flex-wrap:wrap;border-bottom:1px solid #dce4ee}.original-preview-head button{padding:6px 11px!important;font-size:12px!important}.original-preview-head button[aria-pressed=true]{background:#215dc2;color:white}.original-stage{height:min(73vh,820px);background:#eaf0f6;padding:8px;overflow:auto;display:flex;justify-content:center}.original-stage iframe{width:100%;height:100%;border:0;background:white;flex-shrink:0}.original-stage[data-device=phone] iframe{max-width:390px}.original-stage[data-device=tablet] iframe{max-width:768px}.original-inspector{background:white;border:1px solid #dce4ee;border-radius:12px;padding:14px}.original-inspector h2{margin:0 0 10px;font-size:16px}.original-inspector label{font-size:13px;font-weight:650;display:block;margin:10px 0}.original-inspector select,.original-inspector textarea,.original-inspector input:not([type=hidden]){display:block;width:100%;border:1px solid #b9c7d7;border-radius:7px;padding:9px;margin-top:5px;font:inherit}.original-fields{display:grid;gap:5px;max-height:260px;overflow:auto;border:1px solid #e1e7ef;padding:5px;border-radius:7px}.ss-main .original-fields button{background:white;color:#24374c;border:1px solid #e1e7ef;text-align:left;padding:8px;border-radius:6px;font-size:12px;font-weight:500;overflow-wrap:anywhere}.ss-main .original-fields button[aria-current=true]{background:#eaf2ff;border-color:#215dc2}.original-fields button span{display:block;font-size:11px;color:#60758d;font-weight:700}.original-field-box{padding:12px;border:1px solid #dce4ee;border-radius:8px;margin-top:12px;background:#fafbfd}.original-field-box textarea{min-height:92px}.original-original{padding:9px;background:white;border:1px solid #dce4ee;border-radius:5px;max-height:120px;overflow:auto;overflow-wrap:anywhere;white-space:pre-wrap;font-size:13px}.original-note{padding:9px;background:#fff3d8;border-radius:7px;color:#714900}.original-status{font-size:13px;color:#567085}.original-preview img{max-width:100%}.original-editor [hidden]{display:none!important}@media(max-width:1050px){.original-layout{grid-template-columns:1fr}.original-preview{position:static}.original-stage{height:450px}.original-bar{top:0;position:static}.original-inspector{grid-row:2}}
`;
async function asset(env,name,type){
 if(name!=="index.json"&&!/^[a-f0-9]{20}\.(?:json|html)$/.test(name))throw Error("Katalog tidak valid.");
 // Workers supports manual redirects without an extra compatibility flag.
 // Reject all non-2xx responses below, including redirect responses.
 const request=new Request(WEB+"/_ss/original/"+name,{method:"GET",redirect:"manual"});
 let r=env.SITE?await env.SITE.fetch(request):await fetch(request);
 if(!r.ok)throw Error("Katalog website asli belum tersedia. Tunggu proses deployment lalu muat ulang.");
 const body=await r.text();if(body.length>2400000)throw Error("Katalog terlalu besar.");
 return type==="json"?JSON.parse(body):body;
}
const publishedChanges=row=>{try{return JSON.parse(row?.published_json||"[]").length>0}catch{return false}};
const indexEntries=index=>Array.isArray(index?.entries)?index.entries.filter(e=>originalKey(e.key)&&originalId(e.id)&&typeof e.title==="string"&&typeof e.route==="string"&&Number.isSafeInteger(e.count)):[];
function currentPatches(row,fields){
 const raw=JSON.parse(row?.draft_json||row?.published_json||"[]"),lookup=new Map(fields.map(f=>[f.id,f]));
 const good=raw.filter(f=>lookup.get(f.id)?.source===f.source);return {good,stale:raw.length-good.length};
}
function listPage(index,rows){
 const state=new Map(rows.map(r=>[r.key,r]));
 const entries=indexEntries(index);
 return adminShell('<div class="original-head"><div><h1>Edit Website Asli</h1><p>Edit konten halaman asli tanpa mengganti layout. Pilih halaman atau bagian global, klik teks/gambar pada pratinjau, lalu terbitkan.</p></div><a href="/admin/cms/builder">Site Builder ↗</a></div><section><h2>Bagian global</h2><div class="original-index">'+entries.filter(e=>e.key.startsWith("@")).map(e=>card(e,state)).join("")+'<a href="/admin/cms/builder/edit?key=site&section=hero"><b>Banner utama beranda</b><small>Editor hero & gambar banner</small></a><a href="/admin/registration-editor/page"><b>Pendaftaran</b><small>Editor formulir dan program</small></a></div></section><section><h2>Halaman publik</h2><label>Cari halaman<input id="original-search" type="search" placeholder="Judul atau alamat halaman"></label><div class="original-index" id="original-index">'+entries.filter(e=>!e.key.startsWith("@")).map(e=>card(e,state)).join("")+'</div></section><p class="original-status">Halaman yang telah diganti dengan versi Site Builder atau Artikel menggunakan editor masing-masing. Perubahan di sini hanya berlaku pada layout website asli.</p>',{title:"Edit Website Asli",active:"original",css:CSS,script:`document.querySelector('#original-search')?.addEventListener('input',e=>{for(const a of document.querySelectorAll('#original-index a'))a.hidden=!a.textContent.toLowerCase().includes(e.target.value.toLowerCase())});`});
}
function card(e,state){const r=state.get(e.key);return '<a href="'+esc(editUrl(e.id))+'"><b>'+esc(e.key==="/"? "Beranda":e.title)+'</b><small>'+esc(e.key.startsWith("@")?"Semua halaman asli":e.route)+' · '+e.count+' elemen</small><small>'+(r?.draft_json?"Ada draf":publishedChanges(r)?"Perubahan terbit":"Desain asli")+'</small></a>'}
const SCRIPT=ORIGINAL_DOM_SCRIPT+String.raw`
(()=>{
 const form=document.querySelector('#studio-form');if(!form)return;
 const fields=JSON.parse(document.querySelector('#original-fields-data').value),changes=JSON.parse(form.elements.changes.value),frame=document.querySelector('#original-preview'),group=document.querySelector('#original-group'),search=document.querySelector('#original-field-search'),list=document.querySelector('#original-fields'),box=document.querySelector('#original-field-box'),label=document.querySelector('#original-kind'),source=document.querySelector('#original-source'),text=document.querySelector('#original-text'),media=document.querySelector('#original-image'),status=document.querySelector('#original-status'),stage=document.querySelector('.original-stage'),kinds={text:'Teks',alt:'Deskripsi gambar',link:'Tautan',image:'Gambar',background:'Gambar latar',counter:'Angka statistik',video:'Video YouTube',embed:'Peta / video embed'};
 let chosen=null,doc=null;
 const saved=JSON.stringify(changes);const current=f=>Object.hasOwn(changes,f.id)?changes[f.id]:f.source;
 const image=f=>['image','background'].includes(f.kind);
 const mediaPath=v=>{try{const u=new URL(v,'https://www.solusi-sertifikat.com');return v&&u.origin==='https://www.solusi-sertifikat.com'&&!u.search&&!u.hash?u.pathname:''}catch{return ''}};
 function setStatus(){form.elements.changes.value=JSON.stringify(changes);status.textContent=JSON.stringify(changes)===saved?'Draf / versi tersimpan':'Perubahan belum disimpan';}
 function resetOutline(){if(doc)for(const el of doc.querySelectorAll('[data-original-picked]')){el.removeAttribute('data-original-picked');el.style.outline=el.dataset.originalOldOutline||'';delete el.dataset.originalOldOutline}}
 function focusField(f,scroll){if(!doc)return;resetOutline();const el=OriginalDOM.element(doc,f);if(el){el.dataset.originalOldOutline=el.style.outline;el.setAttribute('data-original-picked','');el.style.outline='3px solid #2872d9';if(scroll){for(let p=el.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;el.scrollIntoView({block:'center',inline:'center',behavior:'smooth'})}}}
 function renderList(){const term=search.value.toLowerCase().trim();list.replaceChildren();let count=0;
  for(const f of fields){if(group.value&&f.group!==group.value)continue;const v=current(f);if(term&&!(f.source+' '+v+' '+kinds[f.kind]+' '+f.group).toLowerCase().includes(term))continue;
   const b=document.createElement('button');b.type='button';b.dataset.originalField=f.id;b.setAttribute('aria-current',String(chosen?.id===f.id));const s=document.createElement('span');s.textContent=kinds[f.kind]+(Object.hasOwn(changes,f.id)?' · Diubah':'');b.append(s,document.createTextNode(v.length>115?v.slice(0,115)+'…':v||'(kosong)'));list.append(b);count++}
  document.querySelector('#original-field-count').textContent=count+' elemen';
 }
 function choose(f,scroll=true){chosen=f;box.hidden=false;label.textContent=kinds[f.kind]+' · '+f.group;source.textContent=f.source;text.hidden=image(f);media.closest('[data-original-media]').hidden=!image(f);
  if(image(f)){const changed=Object.hasOwn(changes,f.id),val=mediaPath(current(f));if(val&&changed&&![...media.options].some(o=>o.value===val)){const o=document.createElement('option');o.value=val;o.textContent='Gambar tersimpan';media.append(o)}media.value=[...media.options].some(o=>o.value===val)?val:'';media.dataset.originalChanged=String(changed);document.dispatchEvent(new Event('visual-media-refresh'))}
  else{text.value=current(f);text.setAttribute('inputmode',f.kind==='counter'?'numeric':'text');text.maxLength=f.kind==='text'?6000:1000}
  renderList();focusField(f,scroll)
 }
 function update(value){if(!chosen)return;value=value.trim();if(value===chosen.source||image(chosen)&&(!value||mediaPath(value)&&mediaPath(value)===mediaPath(chosen.source)))delete changes[chosen.id];else changes[chosen.id]=value;
  if(doc)OriginalDOM.apply(doc,{...chosen,value:current(chosen)},true);setStatus();renderList()
 }
 text.addEventListener('input',()=>update(text.value));media.addEventListener('change',()=>{update(media.value);if(chosen&&image(chosen))choose(chosen,false)});
 document.querySelector('#original-restore').addEventListener('click',()=>{if(chosen){update(chosen.source);choose(chosen,false)}});
 list.addEventListener('click',e=>{const b=e.target.closest('[data-original-field]');if(b)choose(fields.find(f=>f.id===b.dataset.originalField))});
 search.addEventListener('input',renderList);group.addEventListener('change',()=>{renderList();const f=fields.find(f=>!group.value||f.group===group.value);if(f)choose(f,true)});
 function connectFrame(){if(!frame.contentDocument||doc===frame.contentDocument)return;doc=frame.contentDocument;OriginalDOM.reset();for(const f of fields)if(Object.hasOwn(changes,f.id)||f.kind==="counter")OriginalDOM.apply(doc,{...f,value:current(f)},true);
  doc.addEventListener('submit',e=>e.preventDefault(),true);doc.addEventListener('click',e=>{
   const a=e.target.closest?.('a,button');if(a)e.preventDefault();let el=e.target;
   for(let depth=0;el&&depth<12;depth++,el=el.parentElement){const matched=fields.filter(f=>OriginalDOM.element(doc,f)===el);if(matched.length){const f=matched.find(x=>x.kind==='image')||matched.find(x=>x.kind==='text')||matched[0];group.value=f.group;search.value='';choose(f,false);break}}
  },true);if(chosen)focusField(chosen,false);}
 frame.addEventListener('load',connectFrame);if(frame.contentDocument?.readyState==='complete'&&frame.contentDocument.URL!=='about:blank')connectFrame();
 for(const b of document.querySelectorAll('[data-original-device]'))b.addEventListener('click',()=>{stage.dataset.device=b.dataset.originalDevice;for(const x of document.querySelectorAll('[data-original-device]'))x.setAttribute('aria-pressed',String(x===b))});
 form.addEventListener('submit',e=>{form.elements.changes.value=JSON.stringify(changes);if(e.submitter?.value==='publish'&&!confirm('Terbitkan perubahan konten ini ke website publik?'))e.preventDefault()});
 // A single filtered selection is enough; avoid creating thousands of inputs.
 for(const g of [...new Set(fields.map(f=>f.group))]){const o=document.createElement('option');o.value=g;o.textContent=g;group.append(o)}
 renderList();if(fields[0])choose(fields[0],false);
})();
`;
function editPage(entry,fields,index,row,media,writable,canPublish,canUpload,saved,overridden){
 const {good,stale}=currentPatches(row,fields),changes=Object.fromEntries(good.map(x=>[x.id,x.value]));
 const items=[...media,...(index.images||[]).filter(staticImage).map(url=>({url,label:url.split("/").pop()}))].filter((m,i,a)=>a.findIndex(x=>x.url===m.url)===i);
 const mediaHtml=items.map(m=>'<option value="'+esc(m.url)+'">'+esc(m.label)+'</option>').join("");
 const fieldData=fields.map(f=>({...f,group:typeof f.group==="string"?f.group.slice(0,100):"Konten"}));
 const disabled=writable?"":" disabled";
 const body='<div class="original-editor"><div class="original-head"><div><a href="'+base+'?key=site">← Semua halaman asli</a><h1>'+esc(entry.key==="/"?"Beranda":entry.title)+'</h1><p>Klik bagian pada pratinjau atau pilih elemen dari daftar. Desain asli tetap dipertahankan.</p></div><a href="'+WEB+esc(entry.route)+'" target="_blank" rel="noopener">Lihat website ↗</a></div>'+(overridden?'<p class="original-note">URL ini sudah memakai versi Site Builder / Artikel. Perubahan editor asli baru terlihat jika versi asli digunakan kembali.</p>':"")+(stale?'<p class="original-note">'+stale+' perubahan lama tidak cocok dengan sumber versi terbaru; tinjau kembali sebelum menerbitkan.</p>':"")+'<form id="studio-form" data-original-editor="yes" data-media-upload="'+(canUpload?"yes":"no")+'" method="post" action="'+base+'/save?key=site">'+hidden("key","site")+hidden("id",entry.id)+hidden("revision",row?.revision||0)+hidden("changes",JSON.stringify(changes))+'<input type="hidden" id="original-fields-data" value="'+esc(JSON.stringify(fieldData))+'"><div class="original-bar"><span id="original-status" class="original-status" role="status">'+esc(saved==="published"?"Konten berhasil diterbitkan":saved==="draft"?"Draf tersimpan":row?.draft_json?"Ada draf":publishedChanges(row)?"Konten terbit":"Desain asli aktif")+'</span><div class="row"><button type="submit" name="intent" value="draft" class="ss-secondary"'+disabled+'>Simpan draf</button><button type="submit" name="intent" value="publish"'+(writable&&canPublish?"":" disabled")+'>Terbitkan</button></div></div><div class="original-layout"><aside class="original-preview"><div class="original-preview-head"><b>Pratinjau langsung</b><div class="row"><button type="button" class="ss-secondary" data-original-device="desktop" aria-pressed="true">Desktop</button><button type="button" class="ss-secondary" data-original-device="tablet" aria-pressed="false">Tablet</button><button type="button" class="ss-secondary" data-original-device="phone" aria-pressed="false">HP</button></div></div><div class="original-stage"><iframe id="original-preview" title="Pratinjau website asli" sandbox="allow-same-origin" src="'+base+'/preview?key=site&amp;id='+esc(entry.id)+'"></iframe></div></aside><aside class="original-inspector"><h2>Bagian & konten</h2><label>Bagian halaman<select id="original-group"><option value="">Semua bagian</option></select></label><label>Cari teks, gambar atau tautan<input type="search" id="original-field-search" placeholder="Cari konten…"></label><small id="original-field-count" class="original-status"></small><div id="original-fields" class="original-fields"></div><div id="original-field-box" class="original-field-box" hidden><h2 id="original-kind"></h2><label>Isi asli<div class="original-original" id="original-source"></div></label><label>Ubah konten<textarea id="original-text" rows="4"'+disabled+'></textarea></label><div data-original-media hidden><label>Pustaka Media<select id="original-image" data-visual-media'+disabled+'><option value="">Gunakan gambar asli</option>'+mediaHtml+'</select></label></div><button type="button" id="original-restore" class="ss-secondary"'+disabled+'>Kembalikan ke isi asli</button></div></aside></div></form></div>';
 return adminShell(body,{title:"Edit Website Asli",active:"original",css:CSS+VISUAL_MEDIA_CSS,script:SCRIPT+VISUAL_MEDIA_SCRIPT,preview:true});
}
export async function originalAdmin(request,env,actor,url,writable,mediaOptions){
 const user=env.CMS_CURRENT_USER,allow=p=>!user||has(user,p);
 if(!allow("site.read"))return fail("Akses situs ditolak.",403);
 const path=url.pathname,db=env.CMS_DB,canWrite=writable&&allow("site.write"),canPublish=allow("site.publish");
 if(request.method==="POST"&&(request.headers.get("Origin")!==url.origin||!canWrite))return fail("Akses perubahan ditolak.",403);
 try{
  const index=await asset(env,"index.json","json"),entries=indexEntries(index);
  if(!entries.length)return fail("Katalog website asli belum tersedia.",503);
  if(request.method==="GET"&&path===base&&!url.searchParams.has("id")){const rows=await db.prepare("SELECT key,draft_json,published_json FROM cms_original_content ORDER BY key").all();return listPage(index,rows.results)}
  if(request.method==="GET"&&path===base+"/preview"){
   const entry=entries.find(e=>e.id===url.searchParams.get("id"));if(!entry)return fail("Halaman tidak ditemukan.",404);
   const markup=await asset(env,entry.id+".html","html");
   return new Response(markup,{headers:{...headers,"Content-Type":"text/html; charset=utf-8","X-Frame-Options":"SAMEORIGIN","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline' https://www.solusi-sertifikat.com; img-src 'self' data: https://www.solusi-sertifikat.com; font-src https://www.solusi-sertifikat.com; script-src 'none'; form-action 'none'; connect-src 'none'; base-uri https://www.solusi-sertifikat.com; frame-ancestors 'self'; frame-src 'none'; sandbox allow-same-origin"}});
  }
  let f=null,id=url.searchParams.get("id");
  if(request.method==="POST"&&path===base+"/save"){
   if(!request.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded"))return fail("Formulir tidak valid.");
   const length=Number(request.headers.get("Content-Length"));if(!Number.isSafeInteger(length)||length<1||length>600000)return fail("Ukuran formulir tidak valid.",413);
   const raw=await request.text();if(raw.length>600000)return fail("Formulir terlalu besar.",413);f=new URLSearchParams(raw);id=f.get("id");if(f.get("key")!=="site")return fail("Akses ditolak.",403);
  }else if(request.method!=="GET"||path!==base)return fail("Tidak ditemukan.",404);
  const entry=entries.find(e=>e.id===id);if(!entry)return fail("Halaman tidak ditemukan.",404);
  const catalogue=await asset(env,entry.id+".json","json");
  if(catalogue.entry?.key!==entry.key||!Array.isArray(catalogue.fields))return fail("Katalog tidak valid.",503);
  const fields=catalogue.fields.filter(originalField),row=await db.prepare("SELECT * FROM cms_original_content WHERE key=?").bind(entry.key).first();
  if(!f){let overridden=false;if(!entry.key.startsWith("@")){const p=entry.key==="/"?await db.prepare("SELECT json_extract(published_json,'$.homeSlug') AS slug FROM cms_builder_items WHERE key='site'").first():await db.prepare("SELECT key FROM cms_builder_items WHERE kind='page' AND json_extract(published_json,'$.route')=? LIMIT 1").bind(entry.key).first();overridden=entry.key==="/"?!!p?.slug:!!p;}
   return editPage(entry,fields,index,row,await mediaOptions(db),canWrite,canPublish,canWrite&&allow("media.write")&&allow("media.publish"),url.searchParams.get("saved"),overridden);
  }
  const intent=f.get("intent"),rev=Number(f.get("revision"));if(!["draft","publish"].includes(intent)||intent==="publish"&&!canPublish)return fail("Akses publikasi ditolak.",403);
  if(!Number.isSafeInteger(rev)||rev!==(row?.revision||0))return fail("Draf berubah. Muat ulang halaman.",409);
  let patches;try{patches=makeOriginalPatches(fields,JSON.parse(f.get("changes")||"{}"),index.images||[])}catch(e){return fail(e.message)}
  const json=JSON.stringify(patches),publish=intent==="publish",now=Date.now(),conditions=guard+" AND "+mediaGuard;
  const ops=[];
  if(publish&&row?.published_json)ops.push(db.prepare("INSERT OR IGNORE INTO cms_original_history(item_key,revision,published_json,published_at) SELECT key,revision,published_json,? FROM cms_original_content WHERE key=? AND revision=? AND "+conditions).bind(now,entry.key,rev,json));
  ops.push(row?db.prepare("UPDATE cms_original_content SET draft_json=?,published_json=?,revision=revision+1,updated_at=? WHERE key=? AND revision=? AND "+conditions).bind(publish?null:json,publish?json:row.published_json,now,entry.key,rev,json):db.prepare("INSERT OR IGNORE INTO cms_original_content(key,draft_json,published_json,updated_at) SELECT ?,?,?,? WHERE "+conditions).bind(entry.key,publish?null:json,publish?json:null,now,json));
  ops.push(db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) SELECT ?,?,?,? WHERE changes()=1").bind(actor,publish?"original-publish":"original-save",entry.key,now));
  const result=await db.batch(ops);if(result[ops.length-2].meta.changes!==1)return fail("Versi berubah, media belum publik, atau editor dikunci.",409);
  return new Response(null,{status:303,headers:{...headers,Location:editUrl(entry.id)+"&saved="+(publish?"published":"draft")}});
 }catch(e){return fail(e.message||"Katalog website asli belum tersedia.",503)}
}
