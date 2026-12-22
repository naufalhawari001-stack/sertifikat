import {originalAdmin,ORIGINAL_ADMIN} from "./original-admin.mjs";
import {VISUAL_MEDIA_CSS,VISUAL_MEDIA_SCRIPT} from "../cms/visual-media.mjs";
import {has} from "../cms/rbac.mjs";
import {heroEditor,saveHero,HERO_URL} from "./hero-editor.mjs";
import {siteOverrides,legacyMenu,legacyFooter} from "./site-settings.mjs";
import {canvasData,canvasCatalog} from "./cms-data.mjs";
import {tokens} from "./experience-model.mjs";
import {esc,normalizeSlug,validSlug,validKey,pageKey,defaultSite,defaultPage,parseSite,parsePage,serialize,BLOCK_TYPES,MAX_BLOCKS,safeImage} from "./model.mjs";
import {articleEditUrl} from "./article.mjs";
import {adminShell} from "../cms/shell.mjs";
import {renderPage} from "./render.mjs";
import {STUDIO_CSS,STUDIO_SCRIPT,studioCanvas} from "./studio.mjs";
import {mediaAdmin} from "./media.mjs";
import {STYLE_OPTIONS,cleanDesign} from "./design.mjs";
import {COMPONENTS,TEMPLATES,templatePage,libraryOptions} from "./components.mjs";
import {legacyCatalogue} from "./legacy-pages.mjs";
import {analyticsAdmin} from "./analytics.mjs";
const BASE="/admin/cms/builder";
const WEB="https://www.solusi-sertifikat.com";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src "+WEB+"; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const error=(msg,status=400)=>new Response(msg,{status,headers});
const redirect=path=>new Response(null,{status:303,headers:{...headers,Location:path}});
const urlFor=k=>BASE+"/edit?key="+encodeURIComponent(k);
const css=`.create-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px;align-items:end}.page-create .row{justify-content:space-between}.page-filters{border-top:1px solid #e3e8f0;margin-top:20px;padding-top:10px}.page-filters label{flex:1;min-width:150px}.page-filters small{color:#64748b}.page-filters [hidden],.page-create [hidden],tr[hidden]{display:none!important}*{box-sizing:border-box}body{margin:0;background:#f4f6fa;color:#172b52;font:15px/1.5 system-ui,sans-serif}nav{background:#172b52;color:white;padding:16px 4%;display:flex;gap:20px;flex-wrap:wrap}nav a{color:white;text-decoration:none}main{max-width:1140px;margin:auto;padding:24px}section,details{border:1px solid #dae1eb;background:#fff;border-radius:10px;padding:20px;margin:14px 0}details summary{cursor:pointer;font-weight:700}label{display:block;margin:12px 0;color:#37465d;font-weight:600}input,textarea,select{font:inherit;display:block;width:100%;padding:10px;border:1px solid #b8c5d5;border-radius:6px;color:#172b52;background:#fff}input[type=color]{height:42px;padding:3px}button,.btn{background:#172b52;color:#fff;border:0;padding:10px 15px;border-radius:6px;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}button:disabled{opacity:.5}.sub{background:#e8edf4;color:#172b52}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,215px),1fr));gap:12px}.metric{font-size:30px;font-weight:800}.muted{color:#5c6c82}.note{background:#fff4d7;padding:12px;border-radius:6px;color:#593c00}.row{display:flex;gap:12px;flex-wrap:wrap;align-items:center}form.inline{display:inline}table{width:100%;border-collapse:collapse}td,th{padding:10px;text-align:left;border-bottom:1px solid #dfe5ed}a{color:#075b91}h1{margin-top:0}fieldset{border:1px solid #dfe5ed;border-radius:8px;margin:12px 0;padding:14px}small{color:#5c6c82}nav{position:sticky;top:0;z-index:5;background:#101c30;padding:18px 24px;align-items:center}nav a{padding:8px 12px;border-radius:8px}nav a:hover{background:#263953}main{max-width:1440px;padding:32px clamp(16px,4vw,56px)}section,details{border-radius:14px;box-shadow:0 3px 12px #15233a08}h1{font-size:32px;letter-spacing:-1px}.btn,button{background:#215dc2;border-radius:9px}.sub{background:#e8edf4;color:#172b52}.chart{display:flex;flex-direction:column;gap:8px}.chartrow{display:grid;grid-template-columns:100px 1fr 70px;gap:12px;align-items:center}.track{height:16px;background:#e9eef5;border-radius:5px;overflow:hidden}.bar{height:100%;background:#3478ed;border-radius:5px}.editorbar{position:sticky;top:76px;z-index:4;background:#fff;border:1px solid #dae1eb;border-radius:12px;padding:12px;margin:12px 0;display:flex;gap:12px;align-items:center;flex-wrap:wrap}@media(max-width:760px){nav{position:static;padding:12px;gap:4px}nav b{width:100%}.editorbar{position:static}.chartrow{grid-template-columns:85px 1fr 45px}}`;
function html(body,status=200,studio=false,active="pages",title="Halaman & Site Builder",scriptOverride=""){
 return adminShell(body,{status,active,title,css:css+(studio?STUDIO_CSS+VISUAL_MEDIA_CSS:""),script:studio?STUDIO_SCRIPT+VISUAL_MEDIA_SCRIPT:scriptOverride,preview:studio,headers});
}
const inp=(name,label,v="",type="text")=>'<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(v)+'"></label>';
const area=(name,label,v="",rows=3)=>'<label>'+esc(label)+'<textarea name="'+name+'" rows="'+rows+'">'+esc(v)+'</textarea></label>';
const hidden=(k,v)=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">';
const action=(name,label,key,revision,extra="")=>'<form class="inline" method="post" action="'+BASE+'/'+name+'">'+hidden("key",key)+hidden("revision",revision)+extra+'<button>'+esc(label)+'</button></form>';
const linkFields=(p,v={})=>'<div class="grid">'+inp(p+"label","Label",v.label)+inp(p+"href","URL",v.href)+'</div>';
const PAGE_LIST_SCRIPT=String.raw`
(()=>{
 const f=document.querySelector('#page-create');if(f){const title=f.elements.title,slug=f.elements.slug,output=f.querySelector('[data-page-url]'),error=f.querySelector('[data-create-error]');
 const normalize=v=>v.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80).replace(/-+$/,'');
 let edited=!!slug.value;function render(){output.textContent='/halaman/'+(slug.value||normalize(title.value)||'nama-halaman')+'/';error.hidden=true}
 title.addEventListener('input',()=>{if(!edited)slug.value=normalize(title.value);render()});
 slug.addEventListener('input',()=>{edited=!!slug.value;render()});slug.addEventListener('blur',()=>{slug.value=normalize(slug.value);render()});
 f.addEventListener('submit',e=>{const value=normalize(slug.value)||normalize(title.value);if(!value){e.preventDefault();error.textContent='Tulis judul halaman atau alamat URL terlebih dahulu.';error.hidden=false;title.focus();return}slug.value=value});
 }
 const search=document.querySelector('#page-search'),filter=document.querySelector('#page-filter'),rows=[...document.querySelectorAll('[data-page-row]')],counter=document.querySelector('#page-result-count');
 if(search&&filter){const update=()=>{let visible=0;for(const row of rows){const show=row.textContent.toLowerCase().includes(search.value.trim().toLowerCase())&&(filter.value==='all'||row.dataset.pageRow===filter.value);row.hidden=!show;if(show)visible++}counter.textContent=visible+' halaman'};search.addEventListener('input',update);filter.addEventListener('change',update);update()}
})();
`;
function createPageForm(writable,values={},message=""){
 return '<form id="page-create" class="page-create" method="post" action="'+BASE+'/create"><div class="create-grid"><label>Judul halaman<input name="title" maxlength="160" placeholder="Contoh: Profil Perusahaan" value="'+esc(values.title||"")+'"></label><label>Alamat URL (otomatis, bisa diedit)<input name="slug" maxlength="160" placeholder="profil-perusahaan" value="'+esc(values.slug||"")+'"></label>'+options("template","Template",TEMPLATES,values.template||"blank")+'</div><div class="row"><small class="muted" data-page-url>/halaman/'+esc(normalizeSlug(values.slug||values.title)||"nama-halaman")+'/</small><button '+(writable?"":"disabled")+'>Buat halaman</button></div><p class="note" role="alert" data-create-error '+(message?"":"hidden")+'>'+esc(message)+'</p></form>';
}
const MIME={"image/jpeg":"jpg","image/jpg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif","image/bmp":"bmp"};
export async function mediaOptions(db,includeReady=false){const r=await db.prepare("SELECT id,mime FROM cms_assets WHERE state='ready' AND mime LIKE 'image/%' ORDER BY id LIMIT 200").all();const newer=await db.prepare("SELECT id,ext,label,state FROM cms_builder_media WHERE state IN ('published','ready') AND (state='published' OR ?=1) ORDER BY created_at DESC LIMIT 250").bind(includeReady?1:0).all();return [{url:"/logo-ss-long.png",label:"Logo Solusi Sertifikat asli"},{url:"/neo.png",label:"Banner asli (neo.png)"},{url:"/solusi.jpeg",label:"Banner alternatif (solusi.jpeg)"},...newer.results.map(a=>({url:"/cms-media/"+a.id+"."+a.ext,label:a.label+(a.state==="ready"?" · draft privat":""),state:a.state})),...r.results.filter(a=>MIME[a.mime]&&/^[a-zA-Z0-9_.-]{1,200}$/.test(a.id)).map(a=>({url:"/migrated-media/"+a.id+"."+MIME[a.mime],label:a.id.slice(0,72)}))]}
function picker(name,label,current="",media=[]){if(safeImage(current)&&!media.some(m=>m.url===current))media=[{url:current,label:"Gambar saat ini (di luar daftar)"},...media];return '<label>'+esc(label)+'<select data-visual-media name="'+name+'"><option value="">Tanpa gambar</option>'+media.map(x=>'<option value="'+esc(x.url)+'"'+(current===x.url?" selected":"")+'>'+esc(x.label)+'</option>').join("")+'</select></label>'}
function options(name,label,choices,current){return '<label>'+esc(label)+'<select name="'+name+'">'+choices.map(([v,t])=>'<option value="'+v+'"'+(current===v?" selected":"")+'>'+esc(t)+'</option>').join("")+'</select></label>'}
function designFields(prefix,value={}){
 const d=cleanDesign(value),labels={align:"Perataan",width:"Lebar konten",surface:"Warna latar",columns:"Kolom",position:"Posisi gambar",heading:"Ukuran judul",crop:"Potongan gambar"};
 return '<div data-tab-panel="style"><div class="property-group"><h4>Layout & responsif</h4>'+Object.entries(STYLE_OPTIONS).map(([k,choices])=>options(prefix+"design_"+k,labels[k],choices,d[k]||"default")).join("")+'<div class="style-grid">'+[["padding","Jarak vertikal",160],["mobilePadding","Jarak mobile",100],["gap","Jarak antarelemen",80],["radius","Radius sudut",48]].map(([k,label,max])=>'<label>'+label+' <input type="number" name="'+prefix+'design_'+k+'" min="0" max="'+max+'" step="1" value="'+esc(d[k]??"")+'" placeholder="Auto · px"></label>').join("")+'</div></div><div class="property-group"><h4>Warna kustom</h4><label>Latar (#RRGGBB)<input name="'+prefix+'design_background" pattern="#[0-9A-Fa-f]{6}" maxlength="7" placeholder="#ffffff" value="'+esc(d.background||"")+'"></label><label>Teks (#RRGGBB)<input name="'+prefix+'design_foreground" pattern="#[0-9A-Fa-f]{6}" maxlength="7" placeholder="Otomatis" value="'+esc(d.foreground||"")+'"></label><small>Pilih Latar: Warna kustom untuk menggunakan warna latar di atas.</small></div></div>';
}
function heroFields(value={},media,global=false){
 const original={url:"/neo.png",label:"Banner beranda asli (neo.png)"};
 const collection=global?[original,...media.filter(m=>m.url!==original.url)]:media;
 const bannerOptions=global?'<p><a class="btn sub" href="'+HERO_URL+'">Buka editor gambar sederhana</a></p><p class="muted">Hero beranda aktif dapat diedit tanpa mengganti halaman. Banner asli adalah satu gambar dengan tulisan yang menyatu; ganti gambarnya atau gunakan mode Konten editable dengan foto tanpa tulisan.</p>'+options("hero_mode","Mode hero",[["banner","Banner gambar penuh (desain asli)"],["overlay","Banner dengan judul, deskripsi & tombol editable"]],value.mode==="overlay"?"overlay":"banner")+picker("hero_image","Gambar desktop (kosong = banner asli)",value.image,collection)+picker("hero_mobile_image","Gambar HP (opsional; kosong = gambar desktop)",value.mobile?.image,collection)+inp("hero_alt","Teks alternatif gambar",value.alt||"Banner Promo")+inp("hero_bannerLink","Tautan saat banner diklik (opsional)",value.bannerLink)+'<p><a href="'+BASE+'/media" target="_blank" rel="noopener">Unggah / kelola gambar di Pustaka Media ↗</a></p><small>Terbitkan gambar baru di Pustaka Media lalu muat ulang editor. Tidak perlu unggah ulang gambar yang sudah ada.</small><h4>Konten editable (mode kedua)</h4>':"";
 return '<section data-inspector="hero"><h3>'+(global?"Hero beranda":"Hero / banner")+'</h3><div data-tab-panel="content">'+bannerOptions+inp("hero_title","Judul hero",value.title)+area("hero_text","Deskripsi",value.text)+(global?"":picker("hero_image","Gambar hero",value.image,collection))+'<h4>Tombol utama</h4>'+linkFields("hero_button_",value.button)+'</div>'+(global?designFields("hero_",value.design).replace('<div data-tab-panel="style">','<div data-tab-panel="style"><p class="muted">Pada beranda asli, banner tetap full-width dan proporsi gambar dipertahankan. Posisi dan perataan berlaku untuk konten editable; pengaturan lainnya untuk beranda Site Builder.</p>'):designFields("hero_",value.design))+'</section>';
}
function siteFields(s,media,section,targets=[]){
 const flags=siteOverrides(s),override=(key,title,hint)=>'<div data-override-note>'+options("override_"+key,title,[["0","Pertahankan tampilan website lama"],["1","Gunakan pengaturan Studio"]],flags[key]?"1":"0")+'<small>'+esc(hint)+'</small></div>';
 const list=(kind,items,label)=>hidden("site_"+kind+"_json",JSON.stringify(items||[]))+'<div data-nav-list="'+kind+'"></div><button class="nav-add sub" type="button" data-nav-add="'+kind+'">+ Tambah '+label+'</button>';
 let out='<section data-inspector="identity"><h3>Identitas website</h3>'+override("identity","Tampilan header","Mengubah identitas, warna bar atas, logo, dan pengumuman. Navigasi dan informasi kontak lama tetap ada.")+inp("brand","Nama website",s.brand)+picker("logo","Logo dari media",s.logo,media)+inp("headerNote","Pengumuman di header",s.headerNote)+'<div class="grid">'+inp("primary","Warna utama",s.primary,"color")+inp("accent","Warna tombol",s.accent,"color")+inp("background","Latar halaman",s.background,"color")+'</div>'+inp("homeSlug","Slug beranda (kosong = beranda lama)",s.homeSlug)+'<p class="muted">Pilih slug halaman builder yang sudah terbit untuk mengganti beranda lama. Kosongkan untuk mempertahankan beranda asli.</p></section>'+heroFields(s.hero,media,true);
 out+='<section data-inspector="menu"><h3>Menu navigasi</h3><p class="muted">Klik Edit untuk mengubah tautan, atau gunakan panah untuk menyusun urutan. Tautan halaman yang sudah ada bisa dipilih dari saran alamat. Perubahan tetap draft sampai diterbitkan.</p>'+override("menu","Navigasi publik","Daftar awal mengikuti navigasi website lama. Perubahan menu berlaku setelah terbit; logo dan kontak tetap dipertahankan.")+list("menu",s.menu,"menu")+'</section><section data-inspector="tokens"><h3>Token desain global</h3><p class="muted">Ubah satu token untuk memperbarui semua layer yang terhubung. Publikasikan desain global agar berlaku di website.</p><div class="grid">'+Object.entries(tokens(s.tokens)).map(([k,v])=>typeof v==="number"?'<label>'+esc(({radius:"Radius",spacing:"Jarak",font:"Ukuran font"})[k])+' (px)<input type="number" min="'+(k==="font"?10:0)+'" max="'+(k==="spacing"?80:k==="font"?96:100)+'" name="token_'+k+'" value="'+v+'"></label>':inp("token_"+k,({primary:"Utama",accent:"Aksen",surface:"Permukaan",ink:"Teks",muted:"Teks sekunder",highlight:"Sorotan"})[k],v,"color")).join("")+'</div></section><section data-inspector="symbols"><h3>Pustaka komponen global</h3><p class="muted">Buat komponen, pilih varian, lalu edit layer langsung di kanvas. Perubahan global diterapkan pada instans setelah dipublikasikan.</p>'+hidden("site_symbols",JSON.stringify(s.symbols||[]))+'<div id="global-symbol-editor" class="free-editor"></div></section><section data-inspector="footer"><h3>Footer (bagian bawah)</h3>'+override("footer","Footer publik","Mengubah deskripsi dan tautan footer. Logo, kontak, media sosial, dan penghitung kunjungan lama dipertahankan.")+area("footerText","Deskripsi / keterangan",s.footerText,4)+'<h4>Tautan footer</h4>'+list("footer",s.footerLinks,"tautan")+'</section><template id="canvas-media-options">'+media.map(m=>'<option value="'+esc(m.url)+'">'+esc(m.label)+'</option>').join("")+'</template>';
 return out+'<datalist id="studio-nav-destinations">'+targets.map(x=>'<option value="'+esc(x.href)+'">'+esc(x.label)+'</option>').join("")+'</datalist>';
}
function blockFields(b={},i=0,media=[]){
 const q="block"+i+"_";
 let out='<details data-block data-inspector="block" open><summary>'+esc(COMPONENTS[b.type]?.[0]||"Komponen")+'</summary><div data-tab-panel="content"><div class="block-tools"><button type="button" class="sub" data-move="up">↑ Naik</button><button type="button" class="sub" data-move="down">↓ Turun</button><button type="button" class="sub" data-duplicate>Duplikat</button><button type="button" class="ss-danger" data-remove>Hapus</button></div><label>Jenis komponen<select name="'+q+'type"><option value="">Pilih komponen</option>'+BLOCK_TYPES.map(t=>'<option value="'+t+'"'+(t===b.type?" selected":"")+'>'+esc(COMPONENTS[t][0])+'</option>').join("")+'</select></label><div data-for-types="text image split cta cards faq gallery stats quote">'+inp(q+"title","Judul / nama",b.title)+area(q+"text","Isi teks",b.text,5)+'</div><div data-for-types="image split">'+picker(q+"image","Gambar",b.image,media)+'</div><div data-for-types="text split cta"><h4>Tombol</h4>'+linkFields(q+"button_",b.button)+'</div><div data-for-types="cards faq gallery stats"><h4>Item komponen</h4>';
 for(let j=0;j<3;j++)out+='<fieldset><legend>Item '+(j+1)+'</legend>'+inp(q+"item"+j+"_title","Judul / angka / pertanyaan",b.items?.[j]?.title)+area(q+"item"+j+"_text","Isi / label / jawaban",b.items?.[j]?.text)+'<div data-for-types="cards gallery">'+picker(q+"item"+j+"_image","Gambar item",b.items?.[j]?.image,media)+'</div></fieldset>';
 return out+'</div><input type="hidden" name="'+q+'canvas" value="'+esc(JSON.stringify(b.canvas||{}))+'"><div data-for-types="canvas"><div class="free-editor" data-canvas-editor></div></div></div>'+designFields(q,b.design)+'</details>'
}
function pageFields(p,media){
 return '<section data-inspector="page"><h3>Info halaman</h3>'+inp("title","Judul halaman",p.title)+'<details class="studio-optional"><summary>SEO, gambar saat dibagikan & URL</summary>'+inp("seoTitle","Judul SEO (opsional)",p.seoTitle)+area("description","Meta deskripsi",p.description)+inp("ogTitle","Judul saat dibagikan",p.ogTitle)+area("ogDescription","Deskripsi saat dibagikan",p.ogDescription)+picker("ogImage","Gambar Open Graph",p.ogImage,media)+inp("route","URL lama yang ingin diganti (opsional)",p.route)+'<p class="muted">Contoh /kontak, /layanan/pendirian-cv. Kosong = hanya /halaman/slug. URL pendaftaran tidak dapat diganti.</p></details></section>'+heroFields(p.hero,media)+'<div id="studio-blocks">'+(p.blocks||[]).slice(0,MAX_BLOCKS).map((b,i)=>blockFields(b,i,media)).join("")+'</div><template id="studio-block-template">'+blockFields({},0,media)+'</template><template id="canvas-media-options">'+media.map(m=>'<option value="'+esc(m.url)+'">'+esc(m.label)+'</option>').join('')+'</template>';
}
function studioLayers(isSite){
 return '<aside class="studio-layers"><div class="layer-heading"><b>'+(isSite?"Struktur website":"Bagian & widget")+'</b><p class="editor-help">Pilih bagian atau klik langsung di pratinjau.</p></div><div class="layer-fixed">'+(isSite?'<button type="button" data-select-node="identity">Identitas / tema</button><button type="button" data-select-node="menu">Menu navigasi</button><button type="button" data-select-node="hero">Hero / banner</button><button type="button" data-select-node="footer">Footer</button><button type="button" data-select-node="tokens">Token desain</button><button type="button" data-select-node="symbols">Pustaka komponen</button>':'<button type="button" data-select-node="page">Info halaman & SEO</button><button type="button" data-select-node="hero">Hero / banner</button><div id="studio-layers"></div><div class="component-library"><label for="component-type">Tambah widget</label><select id="component-type">'+libraryOptions()+'</select><small id="component-description">Teks dan judul</small><button type="button" id="add-block">+ Tambah blok</button><small id="block-count">0 / '+MAX_BLOCKS+' blok</small></div><a class="global-link" href="'+BASE+'/edit?key=site">Token & komponen global ↗</a>')+'</div></aside>';
}
async function navTargets(db){
 const known=[...legacyMenu().flatMap(x=>[x,...(x.children||[])]),...legacyFooter(),{label:"Galeri",href:"/gallery"}];
 const rows=(await db.prepare("SELECT key,json_extract(published_json,'$.title') title,json_extract(published_json,'$.route') route FROM cms_builder_items WHERE kind='page' AND published_json IS NOT NULL LIMIT 100").all()).results;
 for(const row of rows){const slug=row.key?.slice(5);if(validSlug(slug))known.push({label:row.title||slug,href:row.route||"/halaman/"+slug})}
 const seen=new Set();return known.filter(x=>x.href&&!seen.has(x.href)&&seen.add(x.href));
}
async function formData(request){
 if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get("Content-Type")||""))throw Error("Jenis formulir tidak valid.");
 const len=Number(request.headers.get("Content-Length"));if(!Number.isSafeInteger(len)||len<1||len>350000)throw Error("Ukuran formulir tidak valid.");
 const chunks=[];let n=0;const reader=request.body?.getReader();if(!reader)throw Error("Tidak ada permintaan.");
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>350000){await reader.cancel();throw Error("Ukuran berlebihan.")}chunks.push(value)}}finally{reader.releaseLock()}
 return new URLSearchParams(await new Blob(chunks).text())
}
function previewResponse(page,site,isSite,data={},legacyHome=false){
 const markup=renderPage(page,site,{preview:true,home:isSite,data,legacyHome}).replaceAll('src="/migrated-media/','src="'+WEB+'/migrated-media/').replaceAll('src="/cms-media/','src="'+WEB+'/cms-media/').replaceAll('src="/logo-ss-long.png','src="'+WEB+'/logo-ss-long.png').replaceAll('src="/neo.png','src="'+WEB+'/neo.png').replaceAll('src="/solusi.jpeg','src="'+WEB+'/solusi.jpeg');
 return new Response(markup,{headers:{...headers,"Content-Type":"text/html; charset=utf-8"}});
}
async function previewValues(db,value,isSite,symbol=""){
 const s=isSite?null:await db.prepare("SELECT draft_json,published_json FROM cms_builder_items WHERE key='site'").first();
 const site=isSite?value:s?JSON.parse(s.draft_json||s.published_json):defaultSite();
 let page=isSite?{...defaultPage(),title:site.brand,hero:site.hero}:value;
 if(isSite&&site.homeSlug){const p=await db.prepare("SELECT draft_json,published_json FROM cms_builder_items WHERE key=?").bind(pageKey(site.homeSlug)).first();if(p)page=JSON.parse(p.draft_json||p.published_json)}
 if(isSite&&symbol){const [id,vid]=symbol.split(":");const item=site.symbols?.find(x=>x.id===id),variant=item?.variants?.find(x=>x.id===vid);if(variant)page={...defaultPage(),title:item.name+" · "+variant.name,hero:{title:item.name},blocks:[{type:"canvas",canvas:{nodes:variant.nodes,height:variant.height,layouts:variant.layouts}}]};}
 return previewResponse(page,site,isSite,await canvasData(db,page,site),isSite&&!site.homeSlug&&!symbol);
}
const guardSQL="EXISTS(SELECT 1 FROM cms_builder_settings WHERE singleton=1 AND paused=0) AND EXISTS(SELECT 1 FROM cms_source_snapshot WHERE singleton=1 AND state='verified')";
const audit=(db,actor,action,key,now)=>db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) SELECT ?,?,?,? WHERE changes()=1").bind(actor,action,key,now);
export async function builderAdmin(request,env,actor,url){
 if(!actor)return error("Akses ditolak.",403);
 const db=env.CMS_DB;if(!db)return error("CMS belum tersedia.",503);
 const path=url.pathname;
 if(request.method==="POST"&&request.headers.get("Origin")!==url.origin)return error("Origin tidak diizinkan.",403);
 const settings=await db.prepare("SELECT paused,analytics_enabled FROM cms_builder_settings WHERE singleton=1").first();
 const snapshot=await db.prepare("SELECT state FROM cms_source_snapshot WHERE singleton=1").first();
 const ready=snapshot?.state==="verified",writable=ready&&settings?.paused===0&&env.BUILDER_WRITES_ENABLED==="true";
 if(path===ORIGINAL_ADMIN||path.startsWith(ORIGINAL_ADMIN+"/"))return originalAdmin(request,env,actor,url,writable,mediaOptions);
 if(path===BASE+"/media"||path.startsWith(BASE+"/media/"))return mediaAdmin(request,env,actor,url,writable);
 if(path===BASE&&request.method==="GET"){
  const rows=await db.prepare("SELECT key,draft_json,published_json,revision FROM cms_builder_items ORDER BY kind DESC,key LIMIT 101").all();
  const site=rows.results.find(r=>r.key==="site"),pages=rows.results.filter(r=>r.key!=="site"&&!JSON.parse(r.draft_json||r.published_json).article);
  const today=new Date().toISOString().slice(0,10),stats=await db.prepare("SELECT views FROM cms_pageviews_daily WHERE day=?").bind(today).first();
  const legacy=await legacyCatalogue(db,pages,writable,WEB);
  return html('<h1>Site Builder</h1><p class="muted">Kelola halaman, hero, navigasi, logo, tema dan footer tanpa kode.</p><p><a class="btn" href="/admin/cms/builder/original?key=site">Edit Website Asli</a></p><div class="grid"><section><div class="metric">'+pages.length+'</div>Halaman builder</section><section><div class="metric">'+(stats?.views||0)+'</div>Tayangan hari ini (UTC)</section><section><div class="metric">'+(writable?"Aktif":"Dikunci")+'</div>Status editorial</section></div>'+(writable?"":'<p class="note">Editor belum diaktifkan. Akses dan keamanan harus diverifikasi sebelum menulis.</p>')+'<section><h2>Desain global</h2><a class="btn" href="'+urlFor("site")+'">Desain website</a> <a class="btn sub" href="'+urlFor("site")+'&section=symbols">Pustaka komponen</a> <a class="btn sub" href="'+urlFor("site")+'&section=tokens">Token desain</a> <span class="muted">'+(site?.published_json?"Terbit":"Belum dipublikasikan")+'</span> <a class="btn sub" href="'+urlFor("site")+'&section=hero">Hero beranda</a></section><section><h2>Halaman</h2>'+createPageForm(writable)+'<div class="row page-filters"><label>Cari halaman<input id="page-search" placeholder="Cari judul atau URL"></label><label>Status<select id="page-filter"><option value="all">Semua</option><option value="draft">Draft</option><option value="published">Terbit</option></select></label><small id="page-result-count"></small></div><table><thead><tr><th>Judul</th><th>Status</th><th></th></tr></thead><tbody>'+pages.map(r=>{const p=JSON.parse(r.draft_json||r.published_json);return '<tr data-page-row="'+(r.draft_json?'draft':'published')+'"><td><b>'+esc(p.title||r.key.slice(5))+'</b><br><small class="muted">'+esc(p.route||('/halaman/'+r.key.slice(5)))+'</small></td><td>'+(r.published_json?"Terbit":"Draft")+(r.draft_json&&r.published_json?" • ada draft":"")+'</td><td><a href="'+urlFor(r.key)+'">Edit</a></td></tr>'}).join("")+'</tbody></table></section>'+legacy+'<p class="muted">Halaman baru tersedia di /halaman/slug. Situs lama tetap utuh sampai beranda builder dipilih dan dipublikasikan.</p>',200,false,"pages","Halaman & Site Builder",PAGE_LIST_SCRIPT);
 }
 if(path===BASE+"/analytics"&&request.method==="GET")return analyticsAdmin(db,url,settings?.analytics_enabled===1);
 if(request.method==="GET"&&(path===BASE+"/edit"||path===BASE+"/preview")){
  const key=url.searchParams.get("key");if(!validKey(key))return error("Halaman tidak ditemukan.",404);
  const row=await db.prepare("SELECT * FROM cms_builder_items WHERE key=?").bind(key).first();
  if(!row&&key!=="site")return error("Halaman tidak ditemukan.",404);
  const value=row?JSON.parse(row.draft_json||row.published_json):defaultSite(),rev=row?.revision||0,isSite=key==="site";
  if(path.endsWith("/preview")){
   return previewValues(db,value,isSite);
  }
  if(value.article)return redirect(articleEditUrl(key));
  if(isSite&&url.searchParams.get("section")==="hero"&&url.searchParams.get("advanced")!=="1")return heroEditor(row,await mediaOptions(db),writable,url.searchParams.get("saved"));
  const publishedSite=!isSite?await db.prepare("SELECT published_json FROM cms_builder_items WHERE key='site' AND published_json IS NOT NULL").first():null,library=publishedSite?JSON.parse(publishedSite.published_json).symbols||[]:[];
  const targets=isSite?await navTargets(db):[],catalog=await canvasCatalog(db),media=await mediaOptions(db),history=await db.prepare("SELECT revision,published_at FROM cms_builder_history WHERE item_key=? ORDER BY revision DESC LIMIT 10").bind(key).all();
  return html('<p><a href="'+BASE+'">← Site Builder</a></p><h1>'+esc(isSite?({menu:"Menu & navigasi",footer:"Footer",tokens:"Token desain",symbols:"Pustaka komponen",hero:"Hero beranda"}[url.searchParams.get("section")]||"Desain & pengaturan"):value.title||"Halaman baru")+'</h1>'+(isSite?'<p class="settings-preview-note">Kanvas menunjukkan pratinjau pengaturan Studio. Hero beranda dapat diedit tanpa mengganti halaman asli; bagian lain beranda tetap dipertahankan. <a href="'+WEB+'/" target="_blank" rel="noopener">Lihat website aktif ↗</a></p>':'')+'<div class="row"><a class="btn sub" href="'+BASE+'/preview?key='+encodeURIComponent(key)+'">Pratinjau tersimpan</a>'+(!isSite&&row?.published_json?'<a href="'+WEB+esc(value.route||("/halaman/"+key.slice(5)))+'/">Lihat halaman</a>':'')+'</div><form id="studio-form" data-media-upload="'+(writable&&(!env.CMS_CURRENT_USER||has(env.CMS_CURRENT_USER,"media.write")&&has(env.CMS_CURRENT_USER,"media.publish"))?"yes":"no")+'" data-initial="'+(isSite?(["identity","menu","hero","footer","tokens","symbols"].includes(url.searchParams.get("section"))?url.searchParams.get("section"):"identity"):"page")+'" data-preview="'+BASE+'/live-preview" method="post" action="'+BASE+'/save"><div class="editorbar"><div class="studio-history"><button type="button" class="sub" id="studio-undo" aria-label="Urungkan" disabled>↶</button><button type="button" class="sub" id="studio-redo" aria-label="Ulangi" disabled>↷</button></div><button type="button" class="sub" id="studio-simple-toggle" aria-pressed="'+String(url.searchParams.get("advanced")==="1")+'">'+(url.searchParams.get("advanced")==="1"?"Editor sederhana":"Editor lanjutan")+'</button><span class="status" id="studio-status" role="status">'+(url.searchParams.get("saved")==="published"||row?.published_json&&!row?.draft_json?"Halaman diterbitkan":row?.draft_json?"Draft tersimpan":"Belum tersimpan")+'</span><button type="submit" name="intent" value="draft" '+(writable?"":"disabled")+'>Simpan draft</button><button type="submit" name="intent" value="publish" '+(writable?"":"disabled")+'>Terbitkan</button><a class="btn sub" href="'+BASE+'/preview?key='+encodeURIComponent(key)+'" target="_blank" rel="noopener noreferrer">Buka pratinjau ↗</a></div>'+hidden("key",key)+hidden("revision",rev)+'<div class="studio'+(isSite?' site-settings':'')+(url.searchParams.get("advanced")==="1"?"":" studio-simple")+'">'+studioLayers(isSite)+studioCanvas()+'<div class="inspector"><div class="inspector-head"><b id="inspector-title">Properti</b><div class="inspector-tabs"><button type="button" data-inspector-tab="content" aria-pressed="true">Konten</button><button type="button" data-inspector-tab="style" aria-pressed="false">Desain</button></div></div>'+(isSite?siteFields(value,media,url.searchParams.get("section"),targets):pageFields(value,media))+'<input type="hidden" id="published-symbols" value="'+esc(JSON.stringify(library))+'"><input type="hidden" id="cms-binding-catalog" value="'+esc(JSON.stringify(catalog))+'"></div></div></form><section><h2>Publikasi & versi</h2>'+(!writable?'<p class="muted">Penulisan dikunci.</p>':(row?.draft_json?action("publish","Terbitkan draft",key,rev):"")+(row?.published_json?action("unpublish","Tarik publikasi",key,rev):""))+'<ul>'+history.results.map(h=>'<li>Versi '+h.revision+' — '+new Date(h.published_at).toISOString().slice(0,10)+(writable?action("restore","Pulihkan sebagai draft",key,rev,hidden("oldRevision",h.revision)):"")+'</li>').join("")+'</ul></section>',200,true,isSite?({menu:"navigation",footer:"footer",symbols:"symbols",tokens:"tokens",hero:"hero"}[url.searchParams.get("section")]||"settings"):"pages",isSite?"Desain & pengaturan":"Editor halaman");
 }
 if(request.method!=="POST")return error("Tidak ditemukan.",404);
 if(path===BASE+"/live-preview"){
  try{
   const f=await formData(request),key=f.get("key");
   if(!validKey(key))return error("Kunci halaman tidak valid.");
   const value=key==="site"?parseSite(f):parsePage(f);
   serialize(value); // enforce the same limit as a saved draft
   return await previewValues(db,value,key==="site",String(f.get("preview_symbol")||"").slice(0,50));
  }catch(e){return error(e.message||"Preview tidak valid.");}
 }
 if(!writable)return error("Penulisan builder masih dikunci.",503);
 let f;try{f=await formData(request)}catch(e){return error(e.message,413)}
 const now=Date.now();
 if(path===BASE+"/create"){
  const values={slug:String(f.get("slug")||"").slice(0,160),title:String(f.get("title")||"").slice(0,160),template:f.get("template")},slug=normalizeSlug(values.slug)||normalizeSlug(values.title),key=pageKey(slug);
  const retry=(message,status)=>html('<div class="ss-pagehead"><div><h1>Buat halaman baru</h1><p class="muted">Periksa informasi lalu coba lagi. Data yang Anda ketik tetap ada.</p></div><a class="btn sub" href="'+BASE+'">Kembali ke halaman</a></div><section>'+createPageForm(writable,values,message)+'</section>',status,false,"pages","Buat halaman",PAGE_LIST_SCRIPT);
  if(!key)return retry("Masukkan judul atau alamat halaman yang mengandung huruf atau angka.",400);
  const p=templatePage(String(f.get("title")||slug.replaceAll("-"," ")).trim().slice(0,160)||slug, f.get("template"));
  const res=await db.batch([db.prepare("INSERT OR IGNORE INTO cms_builder_items(key,kind,draft_json,updated_at) SELECT ?,'page',?,? WHERE "+guardSQL+" AND (SELECT COUNT(*) FROM cms_builder_items WHERE kind='page')<100").bind(key,serialize(p),now),audit(db,actor,"builder-create",key,now)]);
  return res[0].meta.changes===1?redirect(urlFor(key)):retry("Alamat halaman sudah dipakai atau batas halaman tercapai. Pilih alamat lain.",409);
 }
 const key=f.get("key"),rev=Number(f.get("revision"));if(!validKey(key)||!Number.isSafeInteger(rev)||rev<0)return error("Permintaan tidak valid.");
 const row=await db.prepare("SELECT * FROM cms_builder_items WHERE key=?").bind(key).first();if((row?.revision||0)!==rev)return error("Versi berubah. Muat ulang halaman.",409);
 if(path===BASE+"/hero-save"){
  if(key!=="site")return error("Permintaan tidak valid.");
  try{const result=await saveHero(db,actor,row,f);return result.status===303?redirect(HERO_URL+"&saved="+result.saved):error(result.message,result.status)}catch(e){return error(e.message||"Perubahan tidak valid.")}
 }
 const article=!!(row&&JSON.parse(row.draft_json||row.published_json).article),editLocation=article?articleEditUrl(key):urlFor(key);
 if(article&&path===BASE+"/save")return error("Gunakan editor artikel untuk menyimpan isi berita.",409);
 let stmt,actionName;
 if(path===BASE+"/save"){
  let body,value;try{value=key==="site"?parseSite(f):parsePage(f);body=serialize(value)}catch(e){return error(e.message)}
  if(f.get("intent")==="publish"){
   // Save and publish the currently edited form as one D1 transaction. Preserve the old public version.
   if(!row&&key!=="site")return error("Halaman tidak ditemukan.",404);
   const checks=[guardSQL,"NOT EXISTS(SELECT 1 FROM json_tree(?) j WHERE j.type='text' AND j.key IN ('image','logo','ogImage','href') AND j.value GLOB '/cms-media/*' AND NOT EXISTS(SELECT 1 FROM cms_builder_media m WHERE m.state='published' AND '/cms-media/'||m.id||'.'||m.ext=j.value))"];
   const args=[body];
   if(key!=="site"&&value.route){checks.push("NOT EXISTS(SELECT 1 FROM cms_builder_items WHERE key<>? AND kind='page' AND json_extract(published_json,'$.route')=?)");args.push(key,value.route)}
   if(key==="site"&&value.homeSlug){checks.push("EXISTS(SELECT 1 FROM cms_builder_items WHERE key=? AND published_json IS NOT NULL AND json_extract(published_json,'$.article') IS NULL)");args.push(pageKey(value.homeSlug))}
   const conditions=checks.join(" AND ");
   const ops=row?[
    db.prepare("INSERT OR IGNORE INTO cms_builder_history(item_key,revision,published_json,published_at) SELECT key,revision,published_json,? FROM cms_builder_items WHERE key=? AND revision=? AND published_json IS NOT NULL AND "+conditions).bind(now,key,rev,...args),
    db.prepare("UPDATE cms_builder_items SET published_json=?,draft_json=NULL,revision=revision+1,updated_at=? WHERE key=? AND revision=? AND "+conditions).bind(body,now,key,rev,...args)
   ]:[db.prepare("INSERT OR IGNORE INTO cms_builder_items(key,kind,published_json,updated_at) SELECT 'site','site',?,? WHERE "+conditions).bind(body,now,...args)];
   try{const result=await db.batch([...ops,audit(db,actor,"builder-publish",key,now)]);return result[ops.length-1].meta.changes===1?redirect(editLocation+"&saved=published"):error("Publikasi ditolak. Periksa versi, URL, media publik, dan halaman beranda.",409)}catch{return error("Publikasi ditolak. Tidak ada perubahan publikasi.",409)}
  }
  if(!row&&key==="site")stmt=db.prepare("INSERT OR IGNORE INTO cms_builder_items(key,kind,draft_json,updated_at) SELECT 'site','site',?,? WHERE "+guardSQL).bind(body,now);
  else if(row)stmt=db.prepare("UPDATE cms_builder_items SET draft_json=?,revision=revision+1,updated_at=? WHERE key=? AND revision=? AND "+guardSQL).bind(body,now,key,rev);
  else return error("Halaman tidak ditemukan.",404);
  actionName="builder-save";
 }else if(path===BASE+"/restore"){
  const old=Number(f.get("oldRevision"));if(!row||!Number.isSafeInteger(old))return error("Versi tidak valid.");
  const h=await db.prepare("SELECT published_json FROM cms_builder_history WHERE item_key=? AND revision=?").bind(key,old).first();if(!h)return error("Versi tidak ditemukan.",404);
  stmt=db.prepare("UPDATE cms_builder_items SET draft_json=?,revision=revision+1,updated_at=? WHERE key=? AND revision=? AND "+guardSQL).bind(h.published_json,now,key,rev);actionName="builder-restore";
 }else if(path===BASE+"/publish"||path===BASE+"/unpublish"){
  if(!row)return error("Tidak ditemukan.",404);
  const publish=path.endsWith("/publish");
  if(publish&&!row.draft_json)return error("Tidak ada draft.",409);
  if(!publish&&!row.published_json)return error("Belum terbit.",409);
  // Never leave a homepage pointer to an unpublished page.
  if(publish&&key!=="site"){const p=JSON.parse(row.draft_json);if(p.route&&await db.prepare("SELECT key FROM cms_builder_items WHERE key<>? AND kind='page' AND json_extract(published_json,'$.route')=?").bind(key,p.route).first())return error("URL lama sudah dipakai halaman lain.",409);}
  if(publish&&key==="site"){
   const s=JSON.parse(row.draft_json);
   if(s.homeSlug&&!await db.prepare("SELECT key FROM cms_builder_items WHERE key=? AND published_json IS NOT NULL").bind(pageKey(s.homeSlug)).first())return error("Terbitkan halaman beranda terlebih dahulu.",409);
  }
  if(!publish&&key!=="site"){
   const s=await db.prepare("SELECT published_json FROM cms_builder_items WHERE key='site'").first();
   if(s?.published_json&&JSON.parse(s.published_json).homeSlug===key.slice(5))return error("Ubah pilihan beranda terlebih dahulu.",409);
  }
  const update=publish?"published_json=draft_json,draft_json=NULL":"draft_json=COALESCE(draft_json,published_json),published_json=NULL";
  const mediaGuard=publish?" AND NOT EXISTS(SELECT 1 FROM json_tree(cms_builder_items.draft_json) j WHERE j.type='text' AND j.key IN ('image','logo','ogImage','href') AND j.value GLOB '/cms-media/*' AND NOT EXISTS(SELECT 1 FROM cms_builder_media m WHERE m.state='published' AND '/cms-media/'||m.id||'.'||m.ext=j.value))":"";

  let res;try{res=await db.batch([
   db.prepare("INSERT OR IGNORE INTO cms_builder_history(item_key,revision,published_json,published_at) SELECT key,revision,published_json,? FROM cms_builder_items WHERE key=? AND revision=? AND published_json IS NOT NULL AND "+guardSQL+mediaGuard).bind(now,key,rev),
   db.prepare("UPDATE cms_builder_items SET "+update+",revision=revision+1,updated_at=? WHERE key=? AND revision=? AND "+guardSQL+mediaGuard).bind(now,key,rev),
   audit(db,actor,publish?"builder-publish":"builder-unpublish",key,now)]);}catch{return error("Publikasi ditolak; periksa konflik URL atau status editor.",409)}
  return res[1].meta.changes===1?redirect(editLocation):error("Perubahan ditolak. Periksa versi, status editor dan publikasi media.",409);
 }else return error("Tidak ditemukan.",404);
 const res=await db.batch([stmt,audit(db,actor,actionName,key,now)]);
 return res[0].meta.changes===1?redirect(editLocation+"&saved=draft"):error("Perubahan ditolak atau versi berubah.",409);
}

