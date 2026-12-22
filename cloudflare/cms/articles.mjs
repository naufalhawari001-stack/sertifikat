import {VISUAL_MEDIA_CSS,VISUAL_MEDIA_SCRIPT} from "./visual-media.mjs";
import {has} from "./rbac.mjs";
import {adminShell} from "./shell.mjs";
import {validId} from "./model.mjs";
import {esc,validKey,defaultPage,defaultSite,serialize,validSlug,safeImage} from "../builder/model.mjs";
import {ARTICLE_BASE as BASE,articleEditUrl,articleSlug,articlesRoute,articleFromLegacy,parseArticle,slugOf} from "../builder/article.mjs";
import {renderPage} from "../builder/render.mjs";
import {renderArticleBody} from "../builder/article.mjs";
import {richHTML} from "../builder/rich.mjs";
import {RICH_SCRIPT,RICH_CSS} from "./rich-editor.mjs";
import {mediaAdmin,MEDIA_PATH} from "../builder/media.mjs";
import {mediaOptions} from "../builder/admin.mjs";

const WEB="https://www.solusi-sertifikat.com",BUILDER="/admin/cms/builder";
const safe={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"same-origin"};
const fail=(message,status=400)=>new Response(message,{status,headers:{...safe,"Content-Type":"text/plain; charset=utf-8"}});
const go=location=>new Response(null,{status:303,headers:{...safe,Location:location}});
const builderEdit=key=>BUILDER+"/edit?key="+encodeURIComponent(key);
const guard="EXISTS(SELECT 1 FROM cms_settings WHERE singleton=1 AND migration_verified=1 AND writes_paused=0) AND EXISTS(SELECT 1 FROM cms_source_snapshot WHERE singleton=1 AND state='verified') AND EXISTS(SELECT 1 FROM cms_builder_settings WHERE singleton=1 AND paused=0)";
const uniqueRoute="NOT EXISTS(SELECT 1 FROM cms_builder_items i WHERE i.key<>? AND (json_extract(i.draft_json,'$.route')=? OR json_extract(i.published_json,'$.route')=?))";
const mediaGuard="NOT EXISTS(SELECT 1 FROM json_tree(?) j WHERE j.type='text' AND j.key IN ('image','logo','ogImage','href') AND j.value GLOB '/cms-media/*' AND NOT EXISTS(SELECT 1 FROM cms_builder_media m WHERE m.state IN ('ready','published') AND '/cms-media/'||m.id||'.'||m.ext=j.value))";
const value=row=>JSON.parse(row.draft_json||row.published_json);
const editRow=row=>value(row).article?articleEditUrl(row.key):builderEdit(row.key);
const hidden=(name,v)=>'<input type="hidden" name="'+name+'" value="'+esc(v)+'">';
const input=(name,label,v="",max=160,extras="")=>'<label>'+esc(label)+'<input name="'+name+'" value="'+esc(v)+'" maxlength="'+max+'" '+extras+'></label>';
const area=(name,label,v="",rows=3,max=300,extras="")=>'<label>'+esc(label)+'<textarea name="'+name+'" rows="'+rows+'" maxlength="'+max+'" '+extras+'>'+esc(v)+'</textarea></label>';
function picker(name,label,current,items){
 if(safeImage(current)&&!items.some(x=>x.url===current))items=[{url:current,label:"Gambar tersimpan"},...items];
 return '<label>'+esc(label)+'<select data-visual-media name="'+name+'" id="article-'+name+'"><option value="">Tanpa gambar</option>'+items.map(x=>'<option value="'+esc(x.url)+'"'+(x.url===current?" selected":"")+'>'+esc(x.label)+'</option>').join("")+'</select></label>';
}
const CSS=VISUAL_MEDIA_CSS+RICH_CSS+`.article-live-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:14px 0 8px}.article-live-bar small{color:#64748b}.article-live-bar button{font-size:12px}.article-upload{border:1px dashed #9aafc7;border-radius:8px;padding:10px;background:#fafbfd;margin:10px 0;display:grid;gap:5px}.article-upload label{margin:0!important;font-size:12px}.article-upload input[type=file]{font-size:12px;padding:7px}.article-upload input::file-selector-button{border:0;border-radius:5px;background:#dbe8fb;color:#173c79;padding:7px;font-weight:650;cursor:pointer}.article-upload small{font-size:11px;color:#64748b}.article-image-controls>.article-upload{grid-column:1/-1}.article-upload-status{min-height:1em;overflow-wrap:anywhere} 
.article-head{margin-bottom:18px}.article-list-counts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:14px}.article-list-counts>div{background:#fff;border:1px solid #dfe6ee;padding:18px;border-radius:12px;color:#62728a}.article-list-counts strong{display:block;font-size:27px;color:#18253b;letter-spacing:-.8px}.article-filter{display:grid;grid-template-columns:minmax(0,1fr) 160px auto;gap:10px;align-items:end;margin-bottom:16px}.article-filter label{font-size:12px}.article-filter button{height:44px}.article-table td{vertical-align:middle}.article-table td:first-child{min-width:240px}.article-table small{display:block;color:#65758b;margin-top:3px}.article-state{display:inline-block;padding:4px 9px;border-radius:15px;background:#e8f4ec;color:#19634a;font-size:12px;font-weight:650;white-space:nowrap}.article-state.draft{background:#fff4db;color:#80590e}.article-state.change{background:#e9edfc;color:#4156a1}.article-rows .edit-link{font-weight:700;color:#215dc2}.article-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(245px,310px);gap:18px;align-items:start}.article-layout .writing,.article-layout .article-props{min-width:0}.article-layout section{margin-top:0}.article-layout label{display:block;margin:13px 0}.article-layout label:first-child{margin-top:0}.article-layout .article-title-input{font-size:25px;font-weight:680;letter-spacing:-.5px;padding:12px 14px}.article-layout .article-slugline{font-size:12px;overflow-wrap:anywhere;color:#697b92;margin-top:-6px}.article-tools{display:flex;flex-wrap:wrap;gap:5px;padding:8px 9px;border:1px solid #d9e2ed;border-radius:9px 9px 0 0;background:#f6f8fb;align-items:center}.ss-main .article-tools button{background:#fff;color:#253b56;border:1px solid #dae2ed;padding:6px 10px;font-size:13px;min-height:34px}.ss-main .article-tools button:hover{border-color:#3b76c7;background:#edf4ff}.ss-main .article-writing textarea{border-top:0;border-radius:0 0 8px 8px;min-height:360px;padding:19px 14px;font:16px/1.7 system-ui;resize:vertical}.article-editor-tabs{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:5px 0 12px}.ss-main .article-editor-tabs button{background:#edf1f7;color:#38506d;padding:8px 13px}.ss-main .article-editor-tabs button[aria-pressed=true]{background:#215dc2;color:white}.article-preview-frame{width:100%;height:680px;border:1px solid #cbd5e1;border-radius:9px;background:white}.article-cover-preview{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:#eff3f7;border-radius:9px;margin:6px 0 12px}.article-props section{padding:18px}.article-props small{color:#68778c}.article-props h2{margin-top:0}.article-props details summary{cursor:pointer;font-weight:700;color:#243852}.article-toolbar{position:sticky;top:60px;z-index:10;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 0;background:#f5f7fb;margin:0 0 12px}.article-toolbar .row{justify-content:flex-end}.article-toolbar strong{font-size:13px;color:#53647b}.article-panel-note{font-size:12px;color:#62728a}.article-wordcount{display:flex;justify-content:space-between;color:#64748b;font-size:12px;margin-top:8px}.article-version{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #e4e9ef}.article-version form{margin:0}.article-version button{font-size:12px}.article-layout .ss-error{margin-bottom:12px}.ss-main .article-state{font-size:12px}.article-history{max-width:900px}
@media(max-width:1050px){.article-layout{grid-template-columns:1fr}.article-props{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.article-props section{margin:0}}@media(max-width:760px){.article-toolbar{position:static}.article-filter{grid-template-columns:1fr}.article-list-counts{gap:7px}.article-list-counts>div{padding:10px;font-size:12px}.article-list-counts strong{font-size:22px}.article-props{grid-template-columns:1fr}.article-preview-frame{height:480px}.article-layout .article-title-input{font-size:20px}.article-toolbar .row{justify-content:flex-start}}
`;
const SCRIPT=String.raw`
(()=>{
 const form=document.querySelector('#article-form');if(!form)return;
 const title=form.elements.title,slug=form.elements.slug,body=form.elements.content,cover=form.elements.cover,word=document.querySelector('#article-word-count'),status=document.querySelector('#article-status'),message=document.querySelector('#article-message'),frame=document.querySelector('#article-preview'),write=document.querySelector('#article-write'),previewTab=document.querySelector('#article-preview-tab'),writeTab=document.querySelector('#article-write-tab'),coverPic=document.querySelector('#article-cover-preview');
 let slugTouched=slug.readOnly||!!slug.value,dirty=false,busy=false,previewRequest;
 const liveControl=document.querySelector('#article-live-toggle'),liveStatus=document.querySelector('#article-live-status');let live=true,fullPreview=false,liveTimer;
 function scheduleLive(){clearTimeout(liveTimer);if(!live||fullPreview||busy)return;previewRequest?.abort();liveTimer=setTimeout(async()=>{
  if(!live||fullPreview||busy)return;if(!title.value.trim()||!slug.value.trim()){frame.hidden=true;liveStatus.textContent='Isi judul untuk melihat pratinjau.';return}
  syncContent();const controller=new AbortController();previewRequest=controller;liveStatus.textContent='Memperbarui pratinjau…';
  try{const r=await fetch(form.dataset.preview,{method:'POST',credentials:'same-origin',body:new URLSearchParams(new FormData(form)),signal:controller.signal,redirect:'error'});if(!r.ok)throw Error(await r.text());const markup=await r.text();if(previewRequest!==controller||!live||fullPreview)return;frame.srcdoc=markup;frame.hidden=false;liveStatus.textContent='Pratinjau langsung · belum terbit';}catch(e){if(e.name!=='AbortError')liveStatus.textContent='Pratinjau belum tersedia: '+String(e.message).slice(0,120)}
 },850)}
 const counter=()=>{const t=visual.hidden?body.value:visual.innerText.replace(/Hapus gambar\n?/g,"");word.textContent=(t.trim()?t.trim().split(/\s+/).length:0)+' kata · '+t.length.toLocaleString('id-ID')+' karakter'};
 const imageUrl=p=>/^\/cms-media\/[0-9a-f-]{36}\.(jpg|png|webp|gif)$/.test(p)?'/admin/cms/builder/media/preview?id='+p.split('/').pop().split('.')[0]:'https://www.solusi-sertifikat.com'+p;
 const coverUpdate=()=>{const p=cover.value;coverPic.hidden=!p;if(p&&p.startsWith('/'))coverPic.src=imageUrl(p);else coverPic.removeAttribute('src')};
 function change(){dirty=true;status.textContent='Perubahan belum disimpan';counter();coverUpdate();document.querySelector('#article-url').textContent='/berita/'+slug.value+'/';scheduleLive()}
 title.addEventListener('input',()=>{if(!slugTouched)slug.value=title.value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80).replace(/-+$/,'');change()});
 slug.addEventListener('input',()=>{slugTouched=true;change()});form.addEventListener('input',change);form.addEventListener('change',change);
 ${RICH_SCRIPT}
 let uploadPending=0;
 for(const upload of form.querySelectorAll('[data-image-upload]'))upload.addEventListener('change',async()=>{
  const file=upload.files?.[0];if(!file)return;const target=upload.dataset.imageUpload,box=upload.closest('.article-upload'),notice=box.querySelector('[data-upload-status]');
  if(file.size>3*1024*1024||file.size<16){notice.textContent='Ukuran gambar harus maksimal 3 MiB.';upload.value='';return}
  uploadPending++;dirty=true;upload.disabled=true;notice.textContent='Mengunggah gambar…';const fd=new FormData();fd.set('file',file);fd.set('label',file.name.slice(0,120)||'Gambar artikel');
  try{const r=await fetch('/admin/cms/articles/upload',{method:'POST',credentials:'same-origin',body:fd,redirect:'error'});if(!r.ok)throw Error((await r.text()).slice(0,200));const item=await r.json();if(!/^\/cms-media\/[0-9a-f-]{36}\.(jpg|png|webp|gif)$/.test(item.url)||item.state!=='ready')throw Error('Hasil unggahan tidak valid.');
   const selects=[cover,form.elements.ogImage,imageSelect];for(const select of selects){if(![...select.options].some(o=>o.value===item.url)){const option=document.createElement('option');option.value=item.url;option.textContent=item.label+' · draft privat';select.append(option)}}
   const select=target==='inline'?imageSelect:target==='ogImage'?form.elements.ogImage:cover;select.value=item.url;select.dispatchEvent(new Event('change',{bubbles:true}));
   notice.textContent=target==='inline'?'Tersimpan privat. Klik Sisipkan gambar.':'Gambar terpilih dan tersimpan privat. Terbit bersama artikel.';
  }catch(e){notice.textContent='Unggah gagal: '+String(e.message).slice(0,180)}
  finally{uploadPending--;upload.disabled=false;upload.value=''}
 });
 function setTab(preview){fullPreview=preview;write.hidden=preview;frame.hidden=!preview&&!live;previewTab.setAttribute('aria-pressed',String(preview));writeTab.setAttribute('aria-pressed',String(!preview));if(!preview)scheduleLive()}
 liveControl.addEventListener('click',()=>{live=!live;liveControl.setAttribute('aria-pressed',String(live));liveControl.textContent=live?'Pratinjau langsung: aktif':'Pratinjau langsung: nonaktif';if(!live){clearTimeout(liveTimer);if(!fullPreview){previewRequest?.abort();frame.hidden=true;liveStatus.textContent='Pratinjau langsung dijeda.'}}else scheduleLive()});
 writeTab.addEventListener('click',()=>{previewRequest?.abort();setTab(false);(visual.hidden?body:visual).focus()});
 previewTab.addEventListener('click',async()=>{
  if(uploadPending){message.hidden=false;message.textContent='Tunggu unggahan selesai.';return;}if(!title.value.trim()||!slug.value.trim()){message.hidden=false;message.textContent='Isi judul dan URL artikel sebelum pratinjau.';return;}
  clearTimeout(liveTimer);syncContent();previewRequest?.abort();const controller=new AbortController();previewRequest=controller;message.hidden=false;message.textContent='Memuat pratinjau…';
  try{const response=await fetch(form.dataset.preview,{method:'POST',credentials:'same-origin',body:new URLSearchParams(new FormData(form)),signal:controller.signal,redirect:'error'});if(!response.ok)throw Error(await response.text());frame.srcdoc=await response.text();setTab(true);message.hidden=true;}
  catch(error){if(error.name!=='AbortError'){message.hidden=false;message.textContent='Pratinjau gagal: '+String(error.message).slice(0,180)}}
 });
 form.addEventListener('submit',async event=>{
  if(busy||uploadPending){event.preventDefault();message.hidden=false;message.textContent='Tunggu penyimpanan atau unggahan selesai.';return}event.preventDefault();const intent=event.submitter?.value||'draft';
  if(intent==='publish'&&!hasContent()){message.hidden=false;message.textContent='Isi artikel wajib diisi sebelum terbit.';setTab(false);(visual.hidden?body:visual).focus();return}
  if(intent==='publish'&&!confirm('Terbitkan artikel beserta semua gambar terpilih ke website publik?'))return;
  busy=true;dirty=true;message.hidden=true;status.textContent=intent==='publish'?'Menerbitkan…':'Menyimpan draft…';
  syncContent();const fd=new FormData(form);fd.set('intent',intent);const buttons=[...form.querySelectorAll('button[type=submit]')];buttons.forEach(b=>b.disabled=true);
  try{const response=await fetch(form.action,{method:'POST',credentials:'same-origin',body:new URLSearchParams(fd)});
   if(!response.ok)throw Error(await response.text());
   if(!response.redirected||!response.url.startsWith(location.origin+'/admin/cms/articles/edit?'))throw Error('Sesi admin atau hasil penyimpanan tidak dapat dipastikan. Jangan tutup editor; cek daftar artikel.');
   dirty=false;location.assign(response.url);
  }catch(error){message.hidden=false;message.textContent=String(error.message).slice(0,250);status.textContent='Belum tersimpan';buttons.forEach(b=>b.disabled=false);busy=false;}
 });
 for(const f of document.querySelectorAll('.article-history form'))f.addEventListener('submit',e=>{if(dirty&&!confirm('Perubahan yang belum disimpan akan hilang. Lanjutkan?'))e.preventDefault();else dirty=false;});
 window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true;}});
 counter();coverUpdate();document.querySelector('#article-url').textContent='/berita/'+slug.value+'/';scheduleLive();
})();
`;
const shell=(body,title="Artikel & berita",opts={})=>adminShell(body,{title,active:"articles",css:CSS,...opts});
function action(name,label,key,revision,extra="",cls="ss-secondary"){
 return '<form method="post" action="'+BUILDER+'/'+name+'">'+hidden("key",key)+hidden("revision",revision)+extra+'<button class="'+cls+'">'+esc(label)+'</button></form>';
}
const uploadField=(target,writable)=>'<div class="article-upload"><label>Pilih gambar dari komputer<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-image-upload="'+target+'" ' +(writable?"":"disabled")+'></label><small>JPG, PNG, WebP, GIF · maks. 3 MiB. Hanya gambar untuk publikasi, bukan dokumen pribadi.</small><small data-upload-status class="article-upload-status" role="status" aria-live="polite"></small></div>';
function editor(page,media,{row=null,sourceId="",writable=true,message="",history=[]}={}){
 const a=page.article||{},slug=articleSlug(page),key=row?.key||"",locked=Boolean(row||sourceId),published=Boolean(row?.published_json),draft=Boolean(row?.draft_json),state=published?(draft?"Draft perubahan · versi lama masih terbit":"Terbit"):row?"Draft tersimpan":sourceId?"Artikel migrasi · versi asli tetap terbit":"Artikel baru";
 const disabled=writable?"":" disabled";
 const rich=Array.isArray(a.rich),visualHTML=rich?richHTML(a.rich,{editor:true,web:WEB}):renderArticleBody(a.body);
 const imageOptions='<option value="">Pilih gambar…</option>'+media.map(m=>'<option value="'+esc(m.url)+'">'+esc(m.label)+'</option>').join("");
 return shell('<div class="article-head"><a href="'+BASE+'">← Semua artikel</a><h1>'+(row||sourceId?"Edit artikel":"Tulis artikel baru")+'</h1><p class="ss-subtitle">Tulis artikel, atur gambar dan SEO, lalu simpan sebagai draft atau publikasikan.</p></div>'+(!writable?'<p class="ss-error">Editor dikunci. Konten belum dapat diubah.</p>':'')+'<form id="article-form" method="post" action="'+BASE+'/save" data-preview="'+BASE+'/preview">'+hidden("key",key)+hidden("sourceId",sourceId)+hidden("revision",row?.revision||0)+hidden("rich",rich?JSON.stringify(a.rich):"")+'<div class="article-toolbar"><strong id="article-status" role="status">'+esc(message||state)+'</strong><div class="row">'+(published||sourceId?'<a class="btn sub" href="'+WEB+esc(page.route)+'/" target="_blank" rel="noopener noreferrer">Lihat versi publik ↗</a>':'')+'<button class="ss-secondary" type="submit" name="intent" value="draft"'+disabled+'>Simpan draft</button><button type="submit" name="intent" value="publish"'+disabled+'>Terbitkan</button></div></div><div id="article-message" class="ss-error" role="status" hidden></div><div class="article-layout"><div class="writing"><section>'+input("title","Judul artikel",page.title,160,'class="article-title-input" placeholder="Tulis judul berita…" required')+input("slug","URL / slug",slug,80,'pattern="[a-z0-9]+(-[a-z0-9]+)*" required '+(locked?"readonly":""))+'<div class="article-slugline">'+WEB+'<span id="article-url">'+esc(page.route||"/berita/")+'</span></div>'+area("excerpt","Ringkasan",page.description,3,300,'placeholder="Ringkasan singkat untuk daftar berita dan hasil pencarian"')+'<label>Isi artikel</label><div class="article-editor-tabs"><button type="button" id="article-write-tab" aria-pressed="true">Tulis</button><button type="button" id="article-preview-tab" aria-pressed="false">Pratinjau</button></div><div id="article-write" class="article-writing"><div class="article-tools" role="toolbar" aria-label="Format artikel"><button type="button" data-format="bold" aria-label="Tebal"><b>B</b></button><button type="button" data-format="italic" aria-label="Miring"><i>I</i></button><button type="button" data-format="strike" aria-label="Coret"><s>S</s></button><button type="button" data-format="underline" aria-label="Garis bawah"><u>U</u></button><button type="button" data-format="paragraph">Paragraf</button><button type="button" data-format="h2">H2</button><button type="button" data-format="h3">H3</button><button type="button" data-format="bullet" aria-label="Daftar poin">• Daftar</button><button type="button" data-format="number" aria-label="Daftar nomor">1. Daftar</button><button type="button" data-format="quote">Kutipan</button><button type="button" data-format="link">Tautan</button><button type="button" data-format="image">+ Gambar</button><button type="button" data-format="undo" aria-label="Urungkan">↶</button><button type="button" data-format="redo" aria-label="Ulangi">↷</button></div><div id="article-image-controls" class="article-image-controls" hidden><label>Gambar di pustaka<select id="article-inline-image">'+imageOptions+'</select></label>'+uploadField('inline',writable)+'<label>Teks alternatif / keterangan<input id="article-inline-alt" maxlength="160" placeholder="Deskripsi gambar"></label><button type="button" id="article-insert-image">Sisipkan gambar</button><img id="article-inline-preview" class="article-inline-preview" alt="Pratinjau gambar terpilih" hidden></div><div id="article-visual" class="article-visual" role="textbox" aria-label="Editor visual isi artikel" aria-multiline="true" contenteditable="'+(writable?"true":"false")+'" data-placeholder="Mulai menulis artikel di sini…" hidden>'+visualHTML+'</div><textarea name="content" aria-label="Isi artikel" maxlength="60000" rows="20" placeholder="Mulai menulis artikel di sini…">'+esc(a.body)+'</textarea><div class="article-wordcount"><span>Format teks langsung, sisipkan gambar, atau lihat tampilan publik di Pratinjau.</span><span id="article-word-count"></span></div></div><div class="article-live-bar"><button type="button" class="ss-secondary" id="article-live-toggle" aria-pressed="true">Pratinjau langsung: aktif</button><small role="status" id="article-live-status">Isi judul untuk melihat pratinjau.</small></div><iframe id="article-preview" class="article-preview-frame" title="Pratinjau artikel" sandbox="allow-same-origin" referrerpolicy="no-referrer" hidden></iframe></section></div><aside class="article-props"><section><h2>Informasi artikel</h2>'+input("category","Kategori",a.category,80,'placeholder="Contoh: Sertifikasi"')+input("author","Penulis",a.author,80)+input("date","Tanggal terbit",a.date,10,'type="date"')+'<small>Jika tanggal kosong, tanggal publikasi diisi otomatis saat terbit.</small></section><section><h2>Gambar sampul</h2><img id="article-cover-preview" class="article-cover-preview" alt="Pratinjau sampul" hidden>'+picker("cover","Pilih dari pustaka media",page.hero?.image,media)+uploadField('cover',writable)+input("alt","Teks alternatif",a.alt,160)+'<p class="article-panel-note">Gambar baru tersimpan privat sampai artikel diterbitkan.</p></section><section><details><summary>SEO &amp; Open Graph</summary>'+input("seoTitle","Judul SEO",page.seoTitle,160)+input("ogTitle","Judul saat dibagikan",page.ogTitle,160)+area("ogDescription","Deskripsi saat dibagikan",page.ogDescription,3,300)+picker("ogImage","Gambar Open Graph",page.ogImage,media)+uploadField("ogImage",writable)+'<small>Jika kosong, judul, ringkasan dan sampul artikel akan dipakai.</small></details></section></aside></div></form>'+(row?'<section class="article-history"><h2>Publikasi &amp; riwayat versi</h2><p class="muted">'+esc(state)+'</p>'+(published&&writable?action("unpublish","Tarik publikasi",key,row.revision,"","ss-danger"):'')+(sourceId||row&&row.published_json?'<p class="article-panel-note">Artikel dari migrasi tetap memiliki arsip asli; menarik override dapat menampilkan versi website lama.</p>':'')+history.map(h=>'<div class="article-version"><span>Versi '+Number(h.revision)+' · '+new Date(h.published_at).toISOString().slice(0,10)+'</span>'+(writable?action("restore","Pulihkan sebagai draft",key,row.revision,hidden("oldRevision",h.revision)):'')+'</div>').join("")+(!history.length?'<p class="muted">Belum ada versi sebelumnya.</p>':'')+'</section>':''),row||sourceId?"Editor artikel":"Tulis artikel",{script:SCRIPT+VISUAL_MEDIA_SCRIPT,preview:true});
}
async function bounded(request){
 if(!request.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded"))throw Error("Format formulir tidak valid.");
 const size=Number(request.headers.get("Content-Length"));if(!Number.isSafeInteger(size)||size<1||size>350000||!request.body)throw Error("Ukuran permintaan tidak valid.");
 const chunks=[];let total=0;const reader=request.body.getReader();
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>350000){await reader.cancel();throw Error("Isi artikel terlalu besar.")}chunks.push(value)}}finally{reader.releaseLock()}
 return new URLSearchParams(await new Blob(chunks).text());
}
async function legacyPosts(db){return (await db.prepare("SELECT id,published_json,draft_json FROM cms_documents WHERE type='post' ORDER BY updated_at DESC,id LIMIT 100").all()).results;}
async function builderPosts(db){return (await db.prepare("SELECT key,draft_json,published_json,revision,updated_at FROM cms_builder_items WHERE kind='page' AND (json_extract(draft_json,'$.route') LIKE '/berita/%' OR json_extract(published_json,'$.route') LIKE '/berita/%') ORDER BY updated_at DESC,key LIMIT 100").all()).results;}
async function overview(db,url,writable,user){
 const own=user?.role==="author";
 const old=own?[]:await legacyPosts(db),now=own?(await db.prepare("SELECT i.key,i.draft_json,i.published_json,i.revision,i.updated_at FROM cms_builder_items i JOIN cms_content_owners o ON o.item_key=i.key WHERE o.owner_email=? AND i.kind='page' AND json_extract(COALESCE(i.draft_json,i.published_json),'$.article') IS NOT NULL ORDER BY i.updated_at DESC LIMIT 100").bind(user.email).all()).results:await builderPosts(db),byRoute=new Map();
 for(const row of old){
  const doc=JSON.parse(row.draft_json||row.published_json),slug=slugOf(doc);
  if(validSlug(slug))byRoute.set("/berita/"+slug,{title:doc.title||slug,category:doc.category||"",route:"/berita/"+slug,link:BASE+"/edit?id="+encodeURIComponent(row.id),published:!!row.published_json,draft:!!row.draft_json,date:String(doc.publishedAt||"").slice(0,10)});
 }
 for(const row of now){
  const p=value(row);if(!articlesRoute(p.route))continue;
  const prior=byRoute.get(p.route);
  byRoute.set(p.route,{title:p.title||p.route,category:p.article?.category||prior?.category||"",date:p.article?.date||prior?.date||"",route:p.route,link:editRow(row),published:!!(row.published_json||prior?.published),draft:!!row.draft_json,legacyVisual:!p.article});
 }
 const all=[...byRoute.values()].sort((a,b)=>(b.date||"").localeCompare(a.date||"")||a.title.localeCompare(b.title));
 const q=(url.searchParams.get("q")||"").trim().slice(0,120),status=["published","draft"].includes(url.searchParams.get("status"))?url.searchParams.get("status"):"all",needle=q.toLowerCase();
 const filtered=all.filter(x=>(status==="all"||x[status])&&(!needle||[x.title,x.category,x.route].some(v=>String(v).toLowerCase().includes(needle))));
 const opts=[["all","Semua status"],["published","Terbit"],["draft","Draft"]].map(([v,t])=>'<option value="'+v+'"'+(status===v?" selected":"")+'>'+t+'</option>').join("");
 return shell('<div class="ss-pagehead"><div><h1>Artikel &amp; berita</h1><p class="ss-subtitle">Kelola artikel baru dan artikel hasil migrasi dari satu tempat.</p></div>'+(writable?'<a class="action" href="'+BASE+'/new">+ Tulis artikel</a>':'')+'</div><div class="article-list-counts"><div>Semua artikel<strong>'+all.length+'</strong></div><div>Terbit<strong>'+all.filter(x=>x.published).length+'</strong></div><div>Memiliki draft<strong>'+all.filter(x=>x.draft).length+'</strong></div></div><section><form method="get" action="'+BASE+'" class="article-filter"><label>Cari artikel<input name="q" value="'+esc(q)+'" placeholder="Judul, kategori, atau URL"></label><label>Status<select name="status">'+opts+'</select></label><button>Cari</button></form><p class="muted">'+filtered.length+' artikel</p><div class="ss-table"><table class="article-table"><thead><tr><th>Judul</th><th>Kategori</th><th>Status</th><th>Tanggal</th><th>Tindakan</th></tr></thead><tbody class="article-rows">'+filtered.map(x=>'<tr><td><a class="edit-link" href="'+esc(x.link)+'">'+esc(x.title)+'</a><small>'+esc(x.route)+'</small></td><td>'+esc(x.category||"—")+'</td><td><span class="article-state '+(x.draft?(x.published?"change":"draft"):"")+'">'+(x.draft?(x.published?"Draft perubahan":"Draft"):x.published?"Terbit":"Draft")+'</span></td><td>'+esc(x.date||"—")+'</td><td><a href="'+esc(x.link)+'">'+(x.legacyVisual?"Edit visual":"Edit")+'</a>'+(x.published?' · <a href="'+WEB+esc(x.route)+'/" target="_blank" rel="noopener noreferrer">Lihat ↗</a>':'')+'</td></tr>').join("")+'</tbody></table></div>'+(!filtered.length?'<p>Tidak ada artikel yang cocok. <a href="'+BASE+'/new">Tulis artikel baru</a>.</p>':'')+'</section>');
}
export async function articleAdmin(request,env,actor,url,cmsWritable){
 if(!actor)return fail("Akses ditolak.",403);
 const db=env.CMS_DB;if(!db)return fail("CMS tidak tersedia.",503);
 const path=url.pathname;
 if(request.method==="POST"&&request.headers.get("Origin")!==url.origin)return fail("Origin tidak diizinkan.",403);
 const flags=await db.prepare("SELECT paused FROM cms_builder_settings WHERE singleton=1").first(),snapshot=await db.prepare("SELECT state FROM cms_source_snapshot WHERE singleton=1").first();
 const writable=cmsWritable&&env.BUILDER_WRITES_ENABLED==="true"&&flags?.paused===0&&snapshot?.state==="verified"&&(!env.CMS_CURRENT_USER||has(env.CMS_CURRENT_USER,"articles.write"));
 if(path===BASE+"/upload"&&request.method==="POST"){const target=new URL(url);target.pathname=BUILDER+"/media/upload-inline";return mediaAdmin(request,env,actor,target,writable)}
 if(path===BASE&&request.method==="GET")return overview(db,url,writable,env.CMS_CURRENT_USER);
 if(path===BASE+"/new"&&request.method==="GET")return editor({...defaultPage(),article:{body:""}},await mediaOptions(db,env.CMS_CURRENT_USER?.role!=="author"),{writable});
 if(path===BASE+"/edit"&&request.method==="GET"){
  const k=url.searchParams.get("key"),id=url.searchParams.get("id");
  if(k){
   if(!validKey(k)||k==="site")return fail("Artikel tidak ditemukan.",404);
   const row=await db.prepare("SELECT * FROM cms_builder_items WHERE key=?").bind(k).first();
   if(!row)return fail("Artikel tidak ditemukan.",404);
   const page=value(row);if(!articlesRoute(page.route))return fail("Artikel tidak ditemukan.",404);
   if(!page.article)return go(builderEdit(k));
   const history=(await db.prepare("SELECT revision,published_at FROM cms_builder_history WHERE item_key=? ORDER BY revision DESC LIMIT 30").bind(k).all()).results;
   const notice=url.searchParams.get("saved")==="published"?"Artikel berhasil diterbitkan.":url.searchParams.get("saved")==="draft"?"Draft berhasil disimpan.":"";
   return editor(page,await mediaOptions(db,env.CMS_CURRENT_USER?.role!=="author"),{row,writable,history,message:notice});
  }
  if(!validId(id))return fail("Artikel tidak ditemukan.",404);
  const old=await db.prepare("SELECT published_json,draft_json FROM cms_documents WHERE id=? AND type='post'").bind(id).first();if(!old)return fail("Artikel tidak ditemukan.",404);
  const media=await mediaOptions(db,env.CMS_CURRENT_USER?.role!=="author");let page;try{page=articleFromLegacy(value(old),media)}catch(e){return fail(e.message)}
  const existing=await db.prepare("SELECT key,draft_json,published_json FROM cms_builder_items WHERE json_extract(draft_json,'$.route')=? OR json_extract(published_json,'$.route')=? LIMIT 1").bind(page.route,page.route).first();
  if(existing)return go(editRow(existing));
  return editor(page,media,{sourceId:id,writable});
 }
 if(request.method!=="POST"||![BASE+"/save",BASE+"/preview"].includes(path))return fail("Tidak ditemukan.",404);
 let f;try{f=await bounded(request)}catch(e){return fail(e.message,413)}
 if(path===BASE+"/preview"){
  try{
   const page=parseArticle(f);serialize(page);
   const row=await db.prepare("SELECT draft_json,published_json FROM cms_builder_items WHERE key='site'").first();
   const site=row?value(row):defaultSite();
   const content=renderPage(page,site,{preview:true}).replaceAll('src="/migrated-media/','src="'+WEB+'/migrated-media/').replace(/src="(\/cms-media\/[0-9a-f-]{36}\.(?:jpg|png|webp|gif))"/g,(_,img)=>'src="'+url.origin+BUILDER+'/media/preview?id='+img.split('/').at(-1).split('.')[0]+'"').replaceAll('src="/logo-ss-long.png','src="'+WEB+'/logo-ss-long.png').replaceAll('src="/neo.png','src="'+WEB+'/neo.png').replaceAll('src="/solusi.jpeg','src="'+WEB+'/solusi.jpeg');
   return new Response(content,{headers:{...safe,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self' "+WEB+" "+url.origin+"; form-action 'none'; base-uri 'none'; sandbox"}});
  }catch(e){return fail(e.message)}
 }
 if(!writable)return fail("Editor dikunci.",503);
 const intent=f.get("intent");if(!["draft","publish"].includes(intent))return fail("Tindakan tidak valid.");
 const publish=intent==="publish",k=f.get("key")||"",sourceId=f.get("sourceId")||"",rev=Number(f.get("revision"));
 if(k&&(!validKey(k)||k==="site")||!Number.isSafeInteger(rev)||rev<0||(!k&&rev!==0))return fail("Versi artikel tidak valid.");
 let page,body;try{page=parseArticle(f,{publish});body=serialize(page)}catch(e){return fail(e.message)}
 let row=null;
 if(k){
  row=await db.prepare("SELECT * FROM cms_builder_items WHERE key=?").bind(k).first();
  if(!row||!value(row).article)return fail("Artikel tidak ditemukan.",404);
  if(row.revision!==rev)return fail("Versi artikel sudah berubah. Simpan salinan tulisan Anda, kemudian muat ulang.",409);
  if(value(row).route!==page.route)return fail("URL artikel yang sudah tersimpan tidak dapat diubah.");
 }else if(sourceId){
  if(!validId(sourceId))return fail("Arsip tidak valid.");
  const old=await db.prepare("SELECT draft_json,published_json FROM cms_documents WHERE id=? AND type='post'").bind(sourceId).first();
  if(!old||"/berita/"+slugOf(value(old))!==page.route)return fail("URL artikel migrasi harus tetap sama.");
 }else{
  const slug=articleSlug(page);
  const collision=await db.prepare("SELECT id FROM cms_documents WHERE type='post' AND COALESCE(json_extract(COALESCE(draft_json,published_json),'$.slug.current'),json_extract(COALESCE(draft_json,published_json),'$.slug'))=? LIMIT 1").bind(slug).first();
  if(collision)return fail("URL telah digunakan artikel lama. Buka artikel itu dari daftar untuk mengedit.",409);
 }
 const key=k||"page:berita-"+crypto.randomUUID(),now=Date.now(),conditions=guard+" AND "+uniqueRoute+(publish?" AND "+mediaGuard:""),args=[key,page.route,page.route,...(publish?[body]:[])];
 const audit=db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) SELECT ?,?,?,? WHERE changes()=1").bind(actor,publish?"article-publish":"article-save",key,now);
 let stmts;
 if(row){
  const update=publish?"published_json=?,draft_json=NULL":"draft_json=?";
  stmts=[...(publish?[db.prepare("INSERT OR IGNORE INTO cms_builder_history(item_key,revision,published_json,published_at) SELECT key,revision,published_json,? FROM cms_builder_items WHERE key=? AND revision=? AND published_json IS NOT NULL AND "+conditions).bind(now,key,rev,...args)]:[]),db.prepare("UPDATE cms_builder_items SET "+update+",revision=revision+1,updated_at=? WHERE key=? AND revision=? AND "+conditions).bind(body,now,key,rev,...args),audit];
 }else{
  const col=publish?"published_json":"draft_json";
  stmts=[db.prepare("INSERT INTO cms_builder_items(key,kind,"+col+",updated_at) SELECT ?,'page',?,? WHERE "+conditions+" AND (SELECT COUNT(*) FROM cms_builder_items WHERE kind='page')<100").bind(key,body,now,...args),audit];
 }
 if(publish){
  const expectedRevision=row?rev+1:1;
  stmts.push(db.prepare("UPDATE cms_builder_media SET state='published' WHERE state='ready' AND "+guard+" AND EXISTS(SELECT 1 FROM cms_builder_items WHERE key=? AND revision=? AND published_json=? AND updated_at=?) AND '/cms-media/'||id||'.'||ext IN (SELECT j.value FROM json_tree(?) j WHERE j.type='text' AND j.key IN ('image','logo','ogImage','href'))").bind(key,expectedRevision,body,now,body));
  stmts.push(db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) SELECT ?,?,?,? WHERE changes()>0").bind(actor,"article-publish-media",key,now));
 }
 try{const result=await db.batch(stmts);if(result[row&&publish?1:0].meta.changes!==1)return fail("Penyimpanan ditolak. Cek URL duplikat, status media, versi, atau batas kuota halaman.",409)}
 catch{return fail("Artikel tidak dapat disimpan. Periksa URL dan versi artikel.",409)}
 return go(articleEditUrl(key)+"&saved="+(publish?"published":"draft"));
}
