import {articleAdmin} from "./articles.mjs";
import {adminShell} from "./shell.mjs";
import {compose,composeForm} from "./editor.mjs";
import {TYPES,knownType,validId,editableDraft} from "./model.mjs";
import {builderAdmin} from "../builder/admin.mjs";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeHeaders={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const text=(message,status)=>new Response(message,{status,headers:safeHeaders});
const css=`h1{font-size:clamp(26px,3vw,38px);letter-spacing:-1.4px;margin:8px 0 12px}h2{font-size:18px;margin-top:0}p{line-height:1.6;color:#52627a}section{background:white;border:1px solid #e0e6ef;border-radius:16px;padding:24px;margin:18px 0;box-shadow:0 3px 12px #15233a08}a{color:#215dc2}ul{line-height:2}textarea,input,select{display:block;width:100%;font:inherit;padding:12px;border:1px solid #c5cfdd;border-radius:8px}button,.action{display:inline-block;background:#215dc2;color:#fff;border:0;padding:12px 16px;border-radius:9px;font:bold 14px system-ui;text-decoration:none;cursor:pointer}button:disabled{opacity:.5}.note{color:#665021;background:#fff8e6;padding:14px;border-radius:6px}label{display:block;margin:12px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere}.eyebrow{font-size:11px;font-weight:750;letter-spacing:1.5px;color:#52627a}.metrics,.modules{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:14px;margin:24px 0}.metric,.module{background:white;border:1px solid #e0e6ef;border-radius:14px;padding:20px}.metric strong{display:block;font-size:32px;letter-spacing:-1px;margin-top:8px}.module{text-decoration:none;color:#18243b;display:flex;flex-direction:column;gap:8px}.module:hover{border-color:#3478ed}.quick{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0}.quick a{padding:9px 13px;border-radius:8px;border:1px solid #d8e1ee;text-decoration:none;font-weight:600;background:#fff}.recent{display:grid;gap:10px}.recent a{color:#18243b;text-decoration:none;border:1px solid #e0e6ef;border-radius:10px;padding:14px;display:flex;justify-content:space-between;gap:12px}.recent small{color:#52627a}.filters{display:grid;grid-template-columns:minmax(130px,1fr) minmax(110px,200px) auto;align-items:end;gap:10px}.filters label{margin:0}.filters button{height:42px}.collection-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #e5e9ef}.state{font-size:12px;padding:5px 9px;background:#eef3f8;border-radius:15px;color:#2b4e75}.state.draft{background:#fff3d7;color:#805c10}@media(max-width:600px){.filters{grid-template-columns:1fr}}.module span{color:#52627a;font-size:12px}.hero{background:#172e50;color:white;padding:28px;border-radius:18px;margin:24px 0}.hero p{color:#c6d6ed}.hero .action{background:#fff;color:#172e50}`;
const html=(body,status=200,active="archive",title="Arsip migrasi")=>adminShell(body,{status,active,title,css});
function title(row){
  try{const value=JSON.parse(row.draft_json||row.published_json);return value.title||value.name||value.caption||row.id}catch{return row.id}
}
export async function cmsAdmin(request,env,actor,url){
  if(!actor)return text("Akses admin ditolak.",403);
  if(url.pathname==="/admin/cms/builder"||url.pathname.startsWith("/admin/cms/builder/"))return builderAdmin(request,env,actor,url);
  if(!env.CMS_DB)return text("Database CMS belum terhubung.",503);
  const db=env.CMS_DB,path=url.pathname;
  const guard=await db.prepare("SELECT writes_paused,migration_verified FROM cms_settings WHERE singleton=1").first();
  const writable=env.CMS_WRITES_ENABLED==="true"&&guard?.writes_paused===0&&guard?.migration_verified===1;
  if(request.method==="POST"&&request.headers.get("Origin")!==url.origin)return text("Permintaan tidak diizinkan.",403);
  if(path==="/admin/cms/articles"||path.startsWith("/admin/cms/articles/"))return articleAdmin(request,env,actor,url,writable);
  if(path==="/admin/cms/compose"&&request.method==="POST")return writable?compose(request,env,actor):text("Editor dikunci.",403);
  if(path==="/admin/cms"&&request.method==="GET"){
    const totals=await db.prepare("SELECT type,COUNT(*) AS count FROM cms_documents GROUP BY type").all();
    const n=Object.fromEntries(totals.results.map(x=>[x.type,x.count]));
    const total=totals.results.reduce((sum,row)=>sum+Number(row.count),0);
    const counts=await db.prepare("SELECT COUNT(CASE WHEN draft_json IS NOT NULL THEN 1 END) AS drafts,COUNT(CASE WHEN published_json IS NOT NULL THEN 1 END) AS published FROM cms_documents").first();
    const builder=await db.prepare("SELECT COUNT(*) AS total,COUNT(draft_json) AS drafts,COUNT(published_json) AS published FROM cms_builder_items WHERE kind='page'").first();
    const media=await db.prepare("SELECT COUNT(*) AS n FROM cms_assets WHERE state='ready'").first();
    const newMedia=await db.prepare("SELECT COUNT(*) AS n FROM cms_builder_media WHERE state IN ('ready','published')").first();
    const recent=await db.prepare("SELECT key,draft_json,published_json,revision FROM cms_builder_items WHERE kind='page' ORDER BY updated_at DESC,key LIMIT 6").all();
    const views=await db.prepare("SELECT views FROM cms_pageviews_daily WHERE day=?").bind(new Date().toISOString().slice(0,10)).first();
    const recentHtml=recent.results.map(row=>{const page=JSON.parse(row.draft_json||row.published_json);return '<a href="'+(page.article?"/admin/cms/articles/edit?key=":"/admin/cms/builder/edit?key=")+encodeURIComponent(row.key)+'"><div><b>'+esc(page.title||row.key.slice(5))+'</b><br><small>'+esc(page.route||"/halaman/"+row.key.slice(5))+' · versi '+Number(row.revision)+'</small></div><span class="state '+(row.draft_json?"draft":"")+'">'+(row.draft_json?"Draft":"Terbit")+'</span></a>'}).join("");
    return html('<div class="ss-pagehead"><div><h1>Dashboard</h1><p class="ss-subtitle">Kelola dan publikasikan konten Solusi Sertifikat.</p></div><div class="row"><a class="action ss-secondary" href="/admin/cms/builder#page-create">+ Halaman baru</a><a class="action" href="/admin/cms/articles/new">+ Tulis artikel</a></div></div>'+(!guard?.migration_verified?'<p class="note">Migrasi belum diverifikasi. Pengubahan dan publikasi dikunci.</p>':'')+'<div class="metrics"><div class="metric">Konten lama terbit<strong>'+Number(counts?.published||0)+'</strong></div><div class="metric">Draft belum terbit<strong>'+Number(builder?.drafts||0)+'</strong></div><div class="metric">Konten baru terbit<strong>'+Number(builder?.published||0)+'</strong></div><div class="metric">Pustaka media<strong>'+(Number(media?.n||0)+Number(newMedia?.n||0))+'</strong></div><div class="metric">Tayangan hari ini<strong>'+Number(views?.views||0)+'</strong></div></div><h2>Mulai bekerja</h2><div class="modules"><a class="module" href="/admin/cms/articles"><b>Artikel & berita</b><span>Tulis, edit dan terbitkan berita.</span></a><a class="module" href="/admin/cms/builder"><b>Halaman website</b><span>Atur desain dan konten halaman.</span></a><a class="module" href="/admin/cms/builder/edit?key=site&amp;section=symbols"><b>Komponen &amp; varian</b><span>Desain komponen reusable secara visual.</span></a><a class="module" href="/admin/cms/builder/edit?key=site&amp;section=tokens"><b>Token desain</b><span>Atur warna, ukuran, dan jarak global.</span></a><a class="module" href="/admin/cms/builder/media"><b>Pustaka media</b><span>Kelola gambar dan aset website.</span></a><a class="module" href="/admin/cms/builder/edit?key=site&amp;section=menu#site-menu"><b>Menu & navigasi</b><span>Kelola tautan dan struktur menu.</span></a></div><section><h2>Halaman terakhir dikerjakan</h2><div class="recent">'+(recentHtml||'<p>Belum ada halaman.</p>')+'</div></section><section><h2>Arsip migrasi</h2><p>'+total+' konten asli telah disimpan. Buka arsip hanya jika perlu melihat data lama.</p><a href="/admin/cms/archive">Lihat arsip migrasi →</a></section>',200,"dashboard","Dashboard");

  }
  if(path==="/admin/cms/archive"&&request.method==="GET"){
    const totals=await db.prepare("SELECT type,COUNT(*) AS count FROM cms_documents GROUP BY type").all();
    const n=Object.fromEntries(totals.results.map(x=>[x.type,x.count]));
    return html('<h1>Arsip migrasi</h1><p class="ss-subtitle">Data asli yang dipertahankan dari sistem lama. Untuk menulis berita gunakan menu Artikel &amp; berita.</p><div class="modules">'+Object.entries(TYPES).map(([type,fields])=>'<a class="module" href="/admin/cms/list?type='+encodeURIComponent(type)+'&amp;archive=1"><b>'+esc(fields[0])+'</b><span>'+Number(n[type]||0)+' konten</span></a>').join("")+'</div>',200,"archive","Arsip migrasi");
  }
  if(path==="/admin/cms/list"&&request.method==="GET"){
    const type=url.searchParams.get("type");if(type==="post"&&!url.searchParams.has("archive")&&!url.searchParams.has("q")&&!url.searchParams.has("status"))return new Response(null,{status:303,headers:{...safeHeaders,Location:"/admin/cms/articles"}});if(!knownType(type))return text("Jenis konten tidak valid.",400);
    const offset=Math.min(10000,Math.max(0,Number.parseInt(url.searchParams.get("offset")||"0",10)||0));
    const q=(url.searchParams.get("q")||"").trim().slice(0,120),status=["draft","published"].includes(url.searchParams.get("status"))?url.searchParams.get("status"):"all";
    const where="type=? AND (?='' OR instr(lower(COALESCE(json_extract(COALESCE(draft_json,published_json),'$.title'),json_extract(COALESCE(draft_json,published_json),'$.name'),json_extract(COALESCE(draft_json,published_json),'$.caption'),id)),lower(?))>0)"+(status==="draft"?" AND draft_json IS NOT NULL":status==="published"?" AND published_json IS NOT NULL":"");
    const rows=await db.prepare("SELECT id,published_json,draft_json FROM cms_documents WHERE "+where+" ORDER BY updated_at DESC,id LIMIT 25 OFFSET ?").bind(type,q,q,offset).all();
    const count=await db.prepare("SELECT COUNT(*) n FROM cms_documents WHERE "+where).bind(type,q,q).first();
    const link=n=>'?'+esc(new URLSearchParams({type,q,status,archive:"1",offset:String(n)}).toString());
    const options=[["all","Semua status"],["published","Terbit"],["draft","Draft"]].map(([v,label])=>'<option value="'+v+'"'+(status===v?" selected":"")+'>'+label+'</option>').join("");
    return html('<h1>'+esc(TYPES[type][0])+'</h1><p>Arsip konten migrasi. Artikel dan halaman baru dikelola di <a href="/admin/cms/builder">Site Builder</a>.</p>'+(writable&&type!=="post"?composeForm(type):type==="post"?'<p><a class="action" href="/admin/cms/articles">Buka pengelola artikel</a></p>':"")+'<section><form class="filters" method="get" action="/admin/cms/list"><input type="hidden" name="type" value="'+esc(type)+'"><input type="hidden" name="archive" value="1"><label>Cari judul<input name="q" value="'+esc(q)+'" placeholder="Cari konten…"></label><label>Status<select name="status">'+options+'</select></label><button>Cari</button></form><p>'+Number(count?.n||0)+' hasil</p>'+rows.results.map(r=>'<div class="collection-row"><a href="/admin/cms/edit?archive=1&amp;id='+encodeURIComponent(r.id)+'">'+esc(title(r))+'</a><span class="state '+(r.draft_json?"draft":"")+'">'+(r.draft_json?(r.published_json?"Draft + terbit":"Draft"):"Terbit")+'</span></div>').join("")+(!rows.results.length?'<p>Tidak ada konten yang cocok.</p>':'')+(offset?'<a href="'+link(Math.max(0,offset-25))+'">Sebelumnya</a> ':'')+(offset+25<Number(count?.n||0)?'<a href="'+link(offset+25)+'">Berikutnya</a>':'')+'</section>');
  }
  if(path==="/admin/cms/edit"&&request.method==="GET"){
    const id=url.searchParams.get("id");if(!validId(id))return text("Tidak ditemukan.",404);
    const row=await db.prepare("SELECT * FROM cms_documents WHERE id=?").bind(id).first();if(!row)return text("Tidak ditemukan.",404);if(row.type==="post"&&!url.searchParams.has("archive"))return new Response(null,{status:303,headers:{...safeHeaders,Location:"/admin/cms/articles/edit?id="+encodeURIComponent(id)}});
    return html('<h1>'+esc(title(row))+'</h1>'+(writable&&row.type==="post"?'<p><a class="action" href="/admin/cms/articles/edit?id='+encodeURIComponent(id)+'">Edit artikel</a></p>':writable?composeForm(row.type,id):"")+'<section><details><summary>Data arsip teknis (lanjutan)</summary><p>Editor arsip teknis. Publikasi halaman dilakukan melalui Site Builder. Format Portable Text dan referensi aset dipertahankan.</p><form method="post" action="/admin/cms/draft"><input type="hidden" name="id" value="'+esc(id)+'"><input type="hidden" name="revision" value="'+row.revision+'"><label>Isi konten<textarea name="body" rows="20" required '+(!writable?"readonly":"")+'>'+esc(JSON.stringify(JSON.parse(row.draft_json||row.published_json),null,2))+'</textarea></label><button '+(!writable?"disabled":"")+'>Simpan draft</button></form></details></section>');
  }
  if(path==="/admin/cms/draft"&&request.method==="POST"){
    if(!writable)return text("Penulisan CMS masih dikunci.",503);
    const length=Number(request.headers.get("Content-Length"));if(!Number.isSafeInteger(length)||length<1||length>450000)return text("Ukuran tidak valid.",413);
    const reader=request.body?.getReader(); if(!reader)return text("Body tidak tersedia.",400);
    let n=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>450000){await reader.cancel();return text("Ukuran terlalu besar.",413)}chunks.push(value)}}finally{reader.releaseLock()}
    const form=new URLSearchParams(await new Blob(chunks).text()),id=form.get("id"),rev=Number(form.get("revision"));
    if(!validId(id)||!Number.isSafeInteger(rev)||rev<1)return text("Permintaan tidak valid.",400);
    const row=await db.prepare("SELECT type FROM cms_documents WHERE id=?").bind(id).first();if(!row)return text("Tidak ditemukan.",404);
    let draft;try{draft=editableDraft(row.type,id,JSON.parse(form.get("body")))}catch{return text("Format konten tidak valid.",400)}
    const now=Date.now();
    const result=await db.batch([db.prepare("UPDATE cms_documents SET draft_json=?,revision=revision+1,updated_at=? WHERE id=? AND revision=? AND EXISTS(SELECT 1 FROM cms_settings WHERE singleton=1 AND writes_paused=0 AND migration_verified=1)").bind(JSON.stringify(draft),now,id,rev),db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) SELECT ?,?,?,? WHERE changes()=1").bind(actor,"save-draft",id,now)]);
    if(result[0].meta.changes!==1)return text("Konten berubah atau penulisan dijeda. Muat ulang.",409);
    return new Response(null,{status:303,headers:{...safeHeaders,Location:"/admin/cms/edit?archive=1&id="+encodeURIComponent(id)}});
  }
  return text("Tidak ditemukan.",404);
}

