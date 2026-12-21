import {compose,composeForm} from "./editor.mjs";
import {TYPES,knownType,validId,editableDraft} from "./model.mjs";
import {builderAdmin} from "../builder/admin.mjs";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeHeaders={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const text=(message,status)=>new Response(message,{status,headers:safeHeaders});
const nav='<nav><b>Solusi Sertifikat CMS</b><a href="/admin">Pendaftaran &amp; Zero Bill Guard</a><a href="/admin/cms">Konten website</a><a href="/admin/cms/builder">Site Builder</a><a href="/admin/cms/builder/analytics">Statistik</a></nav>';
function html(body,status=200){
  return new Response('<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Solusi Sertifikat CMS</title><style>*{box-sizing:border-box}body{margin:0;background:#f5f7fa;color:#222244;font:15px system-ui,sans-serif}nav{padding:18px 5%;background:#222244;color:#fff;display:flex;gap:18px;flex-wrap:wrap}nav a{color:#fff}main{max-width:1120px;padding:24px;margin:auto}section{background:white;border:1px solid #dce2e8;border-radius:10px;padding:20px;margin:14px 0}a{color:#176c4d}ul{line-height:2}textarea,input,select{display:block;width:100%;font:inherit;padding:10px;border:1px solid #b8c2cc;border-radius:6px}button{background:#185a44;color:#fff;border:0;padding:12px 16px;border-radius:6px;font:bold 14px system-ui}button:disabled{opacity:.5}.note{color:#665021;background:#fff8e6;padding:14px;border-radius:6px}label{display:block;margin:12px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style>'+nav+'<main>'+body+'</main></html>',{status,headers:{...safeHeaders,"Content-Type":"text/html; charset=utf-8"}});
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
    return html('<h1>Pengelolaan konten website</h1>'+(!guard?.migration_verified?'<p class="note">Migrasi belum diverifikasi. Konten produksi lama tetap aktif; pengubahan dan publikasi dikunci.</p>':'')+'<section><h2>Site Builder</h2><p><a href="/admin/cms/builder">Kelola halaman, desain, hero, navigasi, footer dan statistik</a></p></section><section><h2>Menu CMS</h2><ul>'+Object.entries(TYPES).map(([type,fields])=>'<li><a href="/admin/cms/list?type='+type+'">'+esc(fields[0])+'</a> — '+(n[type]||0)+'</li>').join("")+'</ul></section>');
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

