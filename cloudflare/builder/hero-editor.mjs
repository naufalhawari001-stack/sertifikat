import {esc,safeImage,safeLink,defaultSite,serialize} from "./model.mjs";
import {adminShell} from "../cms/shell.mjs";

const BASE="/admin/cms/builder", WEB="https://www.solusi-sertifikat.com";
export const HERO_URL=BASE+"/edit?key=site&section=hero";
const ORIGINAL="/neo.png", ALTERNATIVE="/solusi.jpeg";
const guard="EXISTS(SELECT 1 FROM cms_builder_settings WHERE singleton=1 AND paused=0) AND EXISTS(SELECT 1 FROM cms_source_snapshot WHERE singleton=1 AND state='verified')";
const mediaGuard="NOT EXISTS(SELECT 1 FROM json_tree(?) j WHERE j.type='text' AND j.key='image' AND j.value GLOB '/cms-media/*' AND NOT EXISTS(SELECT 1 FROM cms_builder_media m WHERE m.state='published' AND '/cms-media/'||m.id||'.'||m.ext=j.value))";
const hidden=(k,v)=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">';
const field=(name,label,value,max)=>'<label>'+label+'<input name="'+name+'" value="'+esc(value)+'" maxlength="'+max+'"></label>';
const trim=(v,n)=>String(v??"").trim().slice(0,n);
const styles=`
.hero-edit{max-width:1050px;margin:auto}.hero-edit h1{margin:0;font-size:30px}.hero-edit h2{margin:0;font-size:19px}.hero-edit p{margin:6px 0 14px}.hero-edit .hero-muted{color:#64748b;font-size:14px}
.hero-edit section,.hero-edit details{background:#fff;border:1px solid #dde5ee;border-radius:12px;padding:20px;margin:16px 0}.hero-edit summary{font-weight:700;cursor:pointer}.hero-head,.hero-actions,.hero-image-actions,.hero-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.hero-actions{position:sticky;top:0;background:#fff;padding:12px 16px;border:1px solid #dce4ed;border-radius:10px;z-index:3}.hero-buttons{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.hero-edit button,.hero-edit .hero-button,.hero-dialog button{border:1px solid #1d5db8;border-radius:7px;background:#215dc2;color:#fff;padding:10px 16px;font:600 14px system-ui;cursor:pointer;text-decoration:none}.hero-edit button.hero-secondary,.hero-dialog button.hero-secondary,.hero-edit .hero-secondary{color:#21466c;background:white;border-color:#b6c8df}.hero-edit button:disabled,.hero-dialog button:disabled{opacity:.5;cursor:not-allowed}
.hero-preview{position:relative;background:#eef3f8;border:1px solid #dce4ed;border-radius:8px;overflow:hidden;margin:14px 0}.hero-preview img{width:100%;height:auto;display:block;min-height:65px;object-fit:contain}.hero-preview.mobile{max-width:340px}.hero-preview .hero-overlay{position:absolute;top:50%;left:5%;transform:translateY(-50%);width:min(46%,540px);max-height:95%;overflow:auto;background:#182b49ed;color:#fff;border-radius:10px;padding:12px;overflow-wrap:anywhere}.hero-overlay strong{font-size:clamp(15px,2.4vw,26px);display:block}.hero-overlay p{white-space:pre-line;font-size:14px;margin:6px 0}.hero-overlay span{display:inline-block;background:white;color:#172b52;border-radius:5px;padding:7px 12px}.hero-preview .hero-overlay[data-position=right]{left:auto;right:5%}.hero-preview .hero-overlay[data-align=center]{text-align:center}.hero-preview .hero-overlay[data-align=right]{text-align:right}
.hero-edit label,.hero-dialog label{display:block;font-weight:600;margin:12px 0}.hero-edit input:not([type=hidden]),.hero-edit textarea,.hero-edit select,.hero-dialog input:not([type=checkbox]){display:block;width:100%;padding:10px;border:1px solid #b8c5d5;border-radius:6px;font:inherit;margin-top:5px}.hero-edit [hidden],.hero-dialog [hidden]{display:none!important}.hero-edit .hero-notice{background:#eaf5ef;color:#196143;padding:10px 14px;border-radius:8px}.hero-edit .hero-warning,.hero-dialog .hero-warning{background:#fff3d8;color:#754800;padding:10px;border-radius:6px}
.hero-dialog{border:1px solid #ccd6e2;border-radius:14px;width:min(900px,94vw);max-height:90dvh;padding:20px;color:#172b52;background:white;box-shadow:0 12px 65px #15233a45;overflow:auto}.hero-dialog::backdrop{background:#10203b9c}.hero-dialog h2{margin:0}.hero-gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(135px,1fr));gap:10px;max-height:45vh;overflow:auto;padding:4px}.hero-dialog button.hero-tile{display:flex;flex-direction:column;gap:6px;align-items:stretch;text-align:left;background:#fff;color:#172b52;border:2px solid #dce4ed;padding:6px;overflow:hidden}.hero-tile img{width:100%;height:94px;object-fit:contain;background:#f1f5f9;border-radius:3px}.hero-tile span{font-size:12px;overflow-wrap:anywhere}.hero-dialog button.hero-tile[aria-pressed=true]{border-color:#215dc2;box-shadow:0 0 0 2px #d9e8fd;background:#edf5ff}.hero-dialog .hero-tabs{display:flex;gap:8px;margin:16px 0}.hero-dialog .hero-dialog-footer{position:sticky;bottom:-20px;background:white;border-top:1px solid #dce4ed;padding:12px 0;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.hero-dialog .hero-upload{padding:16px;background:#f1f5f9;border-radius:8px}.hero-dialog input[type=checkbox]{width:auto;display:inline;margin-right:6px}.hero-dialog .hero-upload button{margin-top:10px}@media(max-width:650px){.hero-edit section,.hero-edit details{padding:14px}.hero-actions{position:static}.hero-preview .hero-overlay{position:relative;left:auto!important;right:auto!important;top:auto;transform:none;width:auto;max-height:none;border-radius:0}.hero-gallery{grid-template-columns:repeat(2,minmax(0,1fr))}.hero-dialog{padding:14px}}
`;
const script=String.raw`
(()=>{
const form=document.querySelector('#hero-form'),dialog=document.querySelector('#hero-media');if(!form||!dialog)return;
const web="https://www.solusi-sertifikat.com",original="/neo.png",gallery=dialog.querySelector('.hero-gallery'),search=dialog.querySelector('#hero-search'),msg=dialog.querySelector('#hero-media-message'),use=dialog.querySelector('#hero-use'),upload=dialog.querySelector('#hero-upload'),file=dialog.querySelector('#hero-file'),consent=dialog.querySelector('#hero-public'),uploadButton=dialog.querySelector('#hero-upload-button');
let target="hero_image",selected="",busy=false;
const input=n=>form.elements.namedItem(n),status=document.querySelector('#hero-status');
const tiles=()=>Array.from(gallery.querySelectorAll('[data-media]'));
function name(path){return tiles().find(t=>t.dataset.media===path)?.dataset.name||path.split('/').pop()}
function paint(){
 const desktop=input('hero_image').value||original,mobile=input('hero_mobile_image').value;
 for(const [key,path] of [['desktop',desktop],['mobile',mobile||desktop]]){
  const img=form.querySelector('[data-hero-preview='+key+']');img.src=web+path;
  img.alt=input('hero_alt').value||'Banner beranda';
  form.querySelector('[data-hero-name='+key+']').textContent=key==='mobile'&&!mobile?'Mengikuti gambar desktop':name(path);
 }
 const overlay=form.querySelector('.hero-overlay'),title=input('hero_title').value,text=input('hero_text').value,cta=input('hero_button_label').value;
 overlay.hidden=input('hero_mode').value!=='overlay'||!(title||text||cta);
 overlay.querySelector('strong').textContent=title;overlay.querySelector('p').textContent=text;overlay.querySelector('span').textContent=cta;overlay.querySelector('span').hidden=!cta||!input('hero_button_href').value;
 form.querySelector('#hero-copy-fields').hidden=input('hero_mode').value!=='overlay';
}
function changed(){status.textContent='Perubahan belum disimpan';paint()}
function select(path){selected=path;for(const tile of tiles())tile.setAttribute('aria-pressed',String(tile.dataset.media===path));use.disabled=!path||busy;dialog.querySelector('#hero-selection').textContent=path?name(path):'Pilih salah satu gambar';}
function tab(which){dialog.querySelector('#hero-library').hidden=which!=='library';upload.hidden=which!=='upload';dialog.querySelector('.hero-dialog-footer').hidden=which!=='library';for(const b of dialog.querySelectorAll('[data-hero-tab]'))b.setAttribute('aria-pressed',String(b.dataset.heroTab===which));msg.textContent='';}
function apply(path){input(target).value=path;changed();dialog.close()}
form.addEventListener('input',changed);
form.querySelectorAll('[data-change-image]').forEach(b=>b.addEventListener('click',()=>{target=b.dataset.changeImage;search.value='';tiles().forEach(t=>t.hidden=false);dialog.querySelector('#hero-no-results').hidden=true;tab('library');select(input(target).value||(target==='hero_image'?original:input('hero_image').value||original));dialog.showModal();search.focus()}));
form.querySelectorAll('[data-reset-image]').forEach(b=>b.addEventListener('click',()=>{input(b.dataset.resetImage).value='';changed()}));
dialog.querySelectorAll('[data-hero-tab]').forEach(b=>b.addEventListener('click',()=>{if(!busy)tab(b.dataset.heroTab)}));
gallery.addEventListener('click',e=>{const tile=e.target.closest('[data-media]');if(tile&&!busy)select(tile.dataset.media)});
search.addEventListener('input',()=>{const q=search.value.toLowerCase().trim();let visible=0;for(const tile of tiles()){tile.hidden=!tile.dataset.name.toLowerCase().includes(q);if(!tile.hidden)visible++}dialog.querySelector('#hero-no-results').hidden=visible>0});
use.addEventListener('click',()=>{if(selected&&!busy)apply(selected)});
dialog.querySelector('#hero-close').addEventListener('click',()=>{if(!busy)dialog.close()});
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
if(uploadButton)uploadButton.addEventListener('click',async()=>{
 if(busy)return;const image=file.files[0];if(!image||!consent.checked){msg.textContent='Pilih file dan setujui bahwa gambar akan menjadi media publik.';return}
 if(image.size>3*1024*1024){msg.textContent='Ukuran gambar maksimal 3 MB.';return}
 busy=true;uploadButton.disabled=true;use.disabled=true;msg.textContent='Mengunggah gambar…';
 let uploaded=false;
 try{const body=new FormData();body.append('file',image);body.append('label',image.name);let r=await fetch('/admin/cms/builder/media/upload-inline',{method:'POST',body});if(!r.ok)throw Error('Unggahan gagal. Periksa format, kuota, atau izin media.');const m=await r.json();uploaded=true;
 r=await fetch('/admin/cms/builder/media/publish?inline=1',{method:'POST',body:new URLSearchParams({id:m.id,public:'yes'})});if(!r.ok)throw Error('Gambar sudah tersimpan privat. Terbitkan melalui Pustaka Media, lalu muat ulang halaman.');
 const published=await r.json();if(published.url!==m.url||published.state!=='published')throw Error('Status publikasi media tidak dapat dikonfirmasi.');
 const tile=document.createElement('button');tile.type='button';tile.className='hero-tile';tile.dataset.media=m.url;tile.dataset.name=m.label;tile.setAttribute('aria-pressed','false');const img=document.createElement('img');img.src=web+m.url;img.alt='';const label=document.createElement('span');label.textContent=m.label;tile.append(img,label);gallery.prepend(tile);file.value='';consent.checked=false;apply(m.url);
 }catch(e){msg.textContent=e.message|| (uploaded?'Periksa media yang telah diunggah.':'Unggahan gagal. Coba lagi.');}finally{busy=false;uploadButton.disabled=false;use.disabled=!selected}
});
paint();
})();
`;
export function heroEditor(row,media,writable,saved=""){
 const live=row?.published_json?JSON.parse(row.published_json):defaultSite(),draft=row?.draft_json?JSON.parse(row.draft_json):live,h=draft.hero||{},pub=live.hero||{};
 const desktop=safeImage(h.image)||ORIGINAL,mobile=safeImage(h.mobile?.image),mode=h.mode==="overlay"?"overlay":"banner";
 const collection=[{url:ORIGINAL,label:"Banner asli (neo.png)"},{url:ALTERNATIVE,label:"Banner alternatif (solusi.jpeg)"},...media].filter(m=>safeImage(m.url));
 for(const path of [desktop,mobile])if(path&&!collection.some(m=>m.url===path))collection.push({url:path,label:"Gambar tersimpan"});
 const label=path=>collection.find(m=>m.url===path)?.label||path;
 const disabled=writable?"":" disabled",imageCard=(key,caption,path,reset)=>'<div class="hero-preview '+(key==="mobile"?"mobile":"")+'"><img data-hero-preview="'+key+'" src="'+WEB+esc(path||desktop)+'" alt="'+esc(h.alt||"Banner beranda")+'">'+(key==="desktop"?'<div class="hero-overlay" data-position="'+(h.design?.position==="right"?"right":"left")+'" data-align="'+(["center","right"].includes(h.design?.align)?h.design.align:"left")+'" hidden><strong></strong><p></p><span></span></div>':"")+'</div><div class="hero-image-actions"><div><b data-hero-name="'+key+'">'+esc(path?label(path):"Mengikuti gambar desktop")+'</b><div class="hero-muted">'+caption+'</div></div><div class="hero-buttons"><button type="button" data-change-image="'+(key==="desktop"?"hero_image":"hero_mobile_image")+'"'+disabled+'>Ganti gambar</button><button type="button" class="hero-secondary" data-reset-image="'+(key==="desktop"?"hero_image":"hero_mobile_image")+'"'+disabled+'>'+reset+'</button></div></div>';
 const status=saved==="published"?"Banner berhasil diterbitkan":saved==="draft"?"Draf banner tersimpan":JSON.stringify(h)!==JSON.stringify(pub)?"Ada draf banner belum terbit":"Banner aktif di website";
 const tiles=collection.map(m=>'<button type="button" class="hero-tile" data-media="'+esc(m.url)+'" data-name="'+esc(m.label)+'" aria-pressed="false"><img loading="lazy" src="'+WEB+esc(m.url)+'" alt=""><span>'+esc(m.label)+'</span></button>').join("");
 return adminShell('<div class="hero-edit"><div class="hero-head"><div><h1>Hero beranda</h1><p class="hero-muted">Ganti gambar banner utama website tanpa coding.</p></div><a href="'+WEB+'/" target="_blank" rel="noopener">Lihat website ↗</a></div>'+(!writable?'<p class="hero-warning">Editor sedang dikunci.</p>':"")+(live.homeSlug?'<p class="hero-warning">Beranda aktif menggunakan halaman Site Builder. Banner ini berlaku untuk beranda asli.</p>':"")+'<form id="hero-form" method="post" action="'+BASE+'/hero-save?key=site">'+hidden("key","site")+hidden("revision",row?.revision||0)+hidden("hero_image",safeImage(h.image))+hidden("hero_mobile_image",mobile)+'<div class="hero-actions"><span role="status" id="hero-status" class="hero-muted">'+esc(status)+'</span><div class="hero-buttons"><button type="submit" class="hero-secondary" name="intent" value="draft"'+disabled+'>Simpan draf</button><button type="submit" name="intent" value="publish"'+disabled+'>Terbitkan</button></div></div><section><h2>Gambar banner utama</h2>'+imageCard("desktop","Pratinjau banner desktop",desktop,"Kembalikan ke banner asli")+'</section><details><summary>Gambar khusus HP (opsional)</summary><p class="hero-muted">Jika tidak diatur, HP memakai gambar banner utama.</p>'+imageCard("mobile","Pratinjau gambar HP",mobile,"Gunakan gambar desktop")+'</details><details'+(mode==="overlay"?" open":"")+'><summary>Judul, deskripsi, tombol & tautan (opsional)</summary><p class="hero-muted">Tulisan di dalam file gambar tidak dapat diedit secara terpisah. Untuk membuat tulisan baru dari CMS, pilih mode gambar + teks.</p><label>Tampilan banner<select name="hero_mode"><option value="banner"'+(mode==="banner"?" selected":"")+'>Gambar saja (desain asli)</option><option value="overlay"'+(mode==="overlay"?" selected":"")+'>Gambar + teks yang dapat diedit</option></select></label><div id="hero-copy-fields">'+field("hero_title","Judul",h.title,160)+'<label>Deskripsi<textarea name="hero_text" rows="4" maxlength="1200">'+esc(h.text)+'</textarea></label>'+field("hero_button_label","Tulisan tombol",h.button?.label,80)+field("hero_button_href","Tautan tombol",h.button?.href,500)+'</div>'+field("hero_alt","Deskripsi alternatif gambar",h.alt,180)+field("hero_bannerLink","Tautan ketika gambar diklik",h.bannerLink,500)+'</details></form><p><a href="'+HERO_URL+'&amp;advanced=1">Buka editor desain lanjutan ↗</a></p></div><dialog id="hero-media" class="hero-dialog" aria-labelledby="hero-media-title"><div class="hero-dialog-head"><h2 id="hero-media-title">Pilih gambar banner</h2><button type="button" class="hero-secondary" id="hero-close" aria-label="Tutup pustaka media">Tutup ×</button></div><div class="hero-tabs"><button type="button" data-hero-tab="library" aria-pressed="true">Pustaka Media</button><button type="button" data-hero-tab="upload" class="hero-secondary" aria-pressed="false">Unggah gambar</button></div><div id="hero-library"><label>Cari gambar<input id="hero-search" type="search" placeholder="Cari nama gambar…"></label><div class="hero-gallery">'+tiles+'</div><p id="hero-no-results" hidden>Tidak ada gambar yang cocok.</p></div><div class="hero-upload" id="hero-upload" hidden><label>Pilih gambar dari komputer<input id="hero-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif"></label><p>JPG, PNG, WebP atau GIF · maksimal 3 MB.</p><label><input type="checkbox" id="hero-public"> Saya setuju gambar ini menjadi media publik. Jangan unggah dokumen pribadi.</label><button type="button" id="hero-upload-button" data-image-upload'+disabled+'>Unggah &amp; gunakan gambar</button></div><p id="hero-media-message" role="status"></p><div class="hero-dialog-footer"><span id="hero-selection">Pilih salah satu gambar</span><button id="hero-use" type="button" disabled>Gunakan gambar</button></div></dialog>',{title:"Hero beranda",active:"hero",css:styles,script});
}

// A hero publication changes only the hero in the public site document. Other
// global drafts (menu, header, footer, etc.) remain drafts.
export async function saveHero(db,actor,row,f){
 if(f.get("key")!=="site"||!["draft","publish"].includes(f.get("intent")))return {status:400,message:"Permintaan tidak valid."};
 const live=row?.published_json?JSON.parse(row.published_json):defaultSite(),draft=row?.draft_json?JSON.parse(row.draft_json):live;
 const image=f.get("hero_image")||"",mobile=f.get("hero_mobile_image")||"";
 if((image&&!safeImage(image))||(mobile&&!safeImage(mobile)))return {status:400,message:"Gambar tidak valid."};
 const bannerLink=trim(f.get("hero_bannerLink"),500),buttonHref=trim(f.get("hero_button_href"),500);
 if((bannerLink&&!safeLink(bannerLink))||(buttonHref&&!safeLink(buttonHref)))return {status:400,message:"Tautan tidak valid. Gunakan URL HTTPS atau alamat halaman website."};
 const hero={...draft.hero,image,mobile:{image:mobile},mode:f.get("hero_mode")==="overlay"?"overlay":"banner",title:trim(f.get("hero_title"),160),text:trim(f.get("hero_text"),1200),alt:trim(f.get("hero_alt"),180),bannerLink:safeLink(bannerLink),button:{label:trim(f.get("hero_button_label"),80),href:safeLink(buttonHref)}};
 const publish=f.get("intent")==="publish",now=Date.now(),rev=row?.revision||0;
 let draftJSON=serialize({...draft,hero}),publicJSON=publish?serialize({...live,hero}):row?.published_json||null;
 if(publish&&draftJSON===publicJSON)draftJSON=null;
 const conditions=guard+" AND "+mediaGuard,args=[serialize(hero)];
 const statements=[];
 if(publish&&row?.published_json)statements.push(db.prepare("INSERT OR IGNORE INTO cms_builder_history(item_key,revision,published_json,published_at) SELECT key,revision,published_json,? FROM cms_builder_items WHERE key='site' AND revision=? AND "+conditions).bind(now,rev,...args));
 const update=row?db.prepare("UPDATE cms_builder_items SET draft_json=?,published_json=?,revision=revision+1,updated_at=? WHERE key='site' AND revision=? AND "+conditions).bind(draftJSON,publicJSON,now,rev,...args):db.prepare("INSERT OR IGNORE INTO cms_builder_items(key,kind,draft_json,published_json,updated_at) SELECT 'site','site',?,?,? WHERE "+conditions).bind(draftJSON,publicJSON,now,...args);
 statements.push(update,db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) SELECT ?,?,'site',? WHERE changes()=1").bind(actor,publish?"hero-publish":"hero-save",now));
 try{const r=await db.batch(statements);if(r[statements.length-2].meta.changes!==1)return {status:409,message:"Gambar harus terbit di Pustaka Media. Periksa juga versi dan status editor."}}catch{return {status:409,message:"Perubahan ditolak. Muat ulang editor dan coba lagi."}}
 return {status:303,saved:publish?"published":"draft"};
}
