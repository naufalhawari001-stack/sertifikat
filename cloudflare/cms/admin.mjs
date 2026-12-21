import {compose,composeForm} from "./editor.mjs";
import {TYPES,knownType,validId,editableDraft} from "./model.mjs";
import {builderAdmin} from "../builder/admin.mjs";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeHeaders={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const text=(message,status)=>new Response(message,{status,headers:safeHeaders});
const nav='<nav><div class="brand"><span class="mark">S</span><div>Solusi Sertifikat<small>CONTENT STUDIO</small></div></div><small class="group">WORKSPACE</small><a href="/admin/cms">◈ &nbsp; Overview</a><a href="/admin/cms/builder">▦ &nbsp; Site Builder</a><a href="/admin/cms/list?type=post">▤ &nbsp; Artikel</a><a href="/admin/cms/list?type=page">▧ &nbsp; Halaman</a><a href="/admin/cms/list?type=navigation">☷ &nbsp; Navigasi</a><a href="/admin/cms/builder/media">▧ &nbsp; Pustaka media</a><a href="/admin/cms/builder/analytics">▥ &nbsp; Statistik</a><small class="group">OPERASIONAL</small><a href="/admin">◎ &nbsp; Pendaftaran &amp; Guard</a><a href="/admin/cms/list?type=settings">⚙ &nbsp; Pengaturan</a><a class="visit" href="https://solusi-sertifikat.com" target="_blank" rel="noopener noreferrer">↗ &nbsp; Lihat website</a></nav>';
function html(body,status=200){
  return new Response('<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Solusi Sertifikat CMS</title><style>*{box-sizing:border-box}body{margin:0;background:#f4f6fa;color:#18243b;font:14px system-ui,sans-serif}nav{position:fixed;inset:0 auto 0 0;width:248px;background:#101c30;color:#e1e9f5;display:flex;flex-direction:column;gap:5px;padding:24px 16px;overflow:auto}nav a{color:#c4d1e4;text-decoration:none;padding:12px;border-radius:9px}nav a:hover,nav a:focus-visible{background:#263953;color:white}.brand{display:flex;align-items:center;gap:12px;font-weight:750;font-size:16px;margin:0 0 24px}.brand small{display:block;font-size:9px;letter-spacing:2px;color:#9eafc8;margin-top:4px}.mark{display:grid;place-items:center;background:#3478ed;border-radius:12px;width:40px;height:40px;font-size:22px;color:white}.group{font-size:10px;letter-spacing:1.5px;color:#9eafc8;padding:16px 12px 4px}.visit{margin-top:auto}main{margin-left:248px;padding:36px clamp(20px,4vw,64px);max-width:1600px}h1{font-size:clamp(26px,3vw,38px);letter-spacing:-1.4px;margin:8px 0 12px}h2{font-size:18px;margin-top:0}p{line-height:1.6;color:#52627a}section{background:white;border:1px solid #e0e6ef;border-radius:16px;padding:24px;margin:18px 0;box-shadow:0 3px 12px #15233a08}a{color:#215dc2}ul{line-height:2}textarea,input,select{display:block;width:100%;font:inherit;padding:12px;border:1px solid #c5cfdd;border-radius:8px}button,.action{display:inline-block;background:#215dc2;color:#fff;border:0;padding:12px 16px;border-radius:9px;font:bold 14px system-ui;text-decoration:none;cursor:pointer}button:disabled{opacity:.5}.note{color:#665021;background:#fff8e6;padding:14px;border-radius:6px}label{display:block;margin:12px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere}.eyebrow{font-size:11px;font-weight:750;letter-spacing:1.5px;color:#52627a}.metrics,.modules{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:14px;margin:24px 0}.metric,.module{background:white;border:1px solid #e0e6ef;border-radius:14px;padding:20px}.metric strong{display:block;font-size:32px;letter-spacing:-1px;margin-top:8px}.module{text-decoration:none;color:#18243b;display:flex;flex-direction:column;gap:8px}.module:hover{border-color:#3478ed}.module span{color:#52627a;font-size:12px}.hero{background:#172e50;color:white;padding:28px;border-radius:18px;margin:24px 0}.hero p{color:#c6d6ed}.hero .action{background:#fff;color:#172e50}@media(max-width:760px){nav{position:static;width:auto;display:flex;flex-direction:row;flex-wrap:wrap;padding:14px;gap:4px}.brand{width:100%;margin-bottom:8px}.group{display:none}nav a{padding:8px;font-size:12px}.visit{margin:0}main{margin:0;padding:20px}.metrics,.modules{grid-template-columns:repeat(2,minmax(0,1fr))}}</style>'+nav+'<main>'+body+'</main></html>',{status,headers:{...safeHeaders,"Content-Type":"text/html; charset=utf-8"}});
}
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
  if(path==="/admin/cms/compose"&&request.method==="POST")return writable?compose(request,env,actor):text("Editor dikunci.",403);
  if(path==="/admin/cms"&&request.method==="GET"){
    const totals=await db.prepare("SELECT type,COUNT(*) AS count FROM cms_documents GROUP BY type").all();
    const n=Object.fromEntries(totals.results.map(x=>[x.type,x.count]));
    const total=totals.results.reduce((sum,row)=>sum+Number(row.count),0);
    const counts=await db.prepare("SELECT COUNT(CASE WHEN draft_json IS NOT NULL THEN 1 END) AS drafts,COUNT(CASE WHEN published_json IS NOT NULL THEN 1 END) AS published FROM cms_documents").first();
    return html('<div class="eyebrow">WORKSPACE / OVERVIEW</div><h1>Content Studio</h1><p>Kelola konten, desain dan publikasi Solusi Sertifikat dari satu workspace.</p>'+(!guard?.migration_verified?'<p class="note">Migrasi belum diverifikasi. Pengubahan dan publikasi dikunci.</p>':'')+'<div class="metrics"><div class="metric">Total konten<strong>'+total+'</strong></div><div class="metric">Terbit<strong>'+Number(counts?.published||0)+'</strong></div><div class="metric">Draft konten<strong>'+Number(counts?.drafts||0)+'</strong></div><div class="metric">Artikel<strong>'+Number(n.post||0)+'</strong></div></div><div class="hero"><div class="eyebrow" style="color:#b8cbea">DESIGN WORKSPACE</div><h2>Bangun pengalaman website Anda</h2><p>Kelola halaman, hero, navigasi, footer dan desain melalui Site Builder.</p><a class="action" href="/admin/cms/builder">Buka Site Builder →</a></div><h2>Content collections</h2><div class="modules">'+Object.entries(TYPES).map(([type,fields])=>'<a class="module" href="/admin/cms/list?type='+encodeURIComponent(type)+'"><b>'+esc(fields[0])+'</b><span>'+Number(n[type]||0)+' konten · Kelola →</span></a>').join("")+'</div>');

  }
  if(path==="/admin/cms/list"&&request.method==="GET"){
    const type=url.searchParams.get("type");if(!knownType(type))return text("Jenis konten tidak valid.",400);
    const offset=Math.min(10000,Math.max(0,Number.parseInt(url.searchParams.get("offset")||"0",10)||0));
    const rows=await db.prepare("SELECT id,published_json,draft_json FROM cms_documents WHERE type=? ORDER BY updated_at DESC,id LIMIT 25 OFFSET ?").bind(type,offset).all();
    return html('<h1>'+esc(TYPES[type][0])+'</h1>'+(writable?composeForm(type):'')+'<section><ul>'+rows.results.map(r=>'<li><a href="/admin/cms/edit?id='+encodeURIComponent(r.id)+'">'+esc(title(r))+'</a> — '+(r.draft_json?"Draft":"Terbit")+'</li>').join("")+'</ul>'+(!rows.results.length?'<p>Belum ada konten.</p>':'')+(offset?'<a href="?type='+type+'&amp;offset='+Math.max(0,offset-25)+'">Sebelumnya</a> ':'')+(rows.results.length===25?'<a href="?type='+type+'&amp;offset='+(offset+25)+'">Berikutnya</a>':'')+'</section>');
  }
  if(path==="/admin/cms/edit"&&request.method==="GET"){
    const id=url.searchParams.get("id");if(!validId(id))return text("Tidak ditemukan.",404);
    const row=await db.prepare("SELECT * FROM cms_documents WHERE id=?").bind(id).first();if(!row)return text("Tidak ditemukan.",404);
    return html('<h1>'+esc(title(row))+'</h1>'+(writable?composeForm(row.type,id):'')+'<section><p>Editor arsip teknis. Publikasi halaman dilakukan melalui Site Builder. Format Portable Text dan referensi aset dipertahankan.</p><form method="post" action="/admin/cms/draft"><input type="hidden" name="id" value="'+esc(id)+'"><input type="hidden" name="revision" value="'+row.revision+'"><label>Isi konten<textarea name="body" rows="20" required '+(!writable?"readonly":"")+'>'+esc(JSON.stringify(JSON.parse(row.draft_json||row.published_json),null,2))+'</textarea></label><button '+(!writable?"disabled":"")+'>Simpan draft</button></form></section>');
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
    return new Response(null,{status:303,headers:{...safeHeaders,Location:"/admin/cms/edit?id="+encodeURIComponent(id)}});
  }
  return text("Tidak ditemukan.",404);
}

