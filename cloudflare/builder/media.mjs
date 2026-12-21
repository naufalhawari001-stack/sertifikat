import {esc} from "./model.mjs";
const MAX=3*1024*1024, BUDGET=512*1024*1024;
const BASE="/admin/cms/builder/media";
export const MEDIA_PATH=/^\/cms-media\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.(jpg|png|webp|gif)$/;
const h={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const fail=(t,s=400)=>new Response(t,{status:s,headers:h});
const go=()=>new Response(null,{status:303,headers:{...h,Location:BASE}});
const guard="EXISTS(SELECT 1 FROM cms_builder_settings WHERE singleton=1 AND paused=0) AND EXISTS(SELECT 1 FROM cms_source_snapshot WHERE singleton=1 AND state='verified')";
export function rasterType(b){
 if(b.length<16)return null;
 const a=(start,str)=>[...str].every((x,i)=>b[start+i]===x.charCodeAt(0));
 if(b[0]===255&&b[1]===216&&b[2]===255&&b[b.length-2]===255&&b[b.length-1]===217)return ["image/jpeg","jpg"];
 if([137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x)&&a(12,"IHDR")&&a(b.length-8,"IEND"))return ["image/png","png"];
 if(a(0,"RIFF")&&a(8,"WEBP")&&(a(12,"VP8 ")||a(12,"VP8L")||a(12,"VP8X"))&&new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(4,true)+8===b.length)return ["image/webp","webp"];
 if((a(0,"GIF87a")||a(0,"GIF89a"))&&b[b.length-1]===59)return ["image/gif","gif"];
 return null;
}
async function limitedBody(request,max){
 const n=Number(request.headers.get("Content-Length"));if(!Number.isSafeInteger(n)||n<1||n>max)throw Error("Ukuran tidak valid");
 const reader=request.body?.getReader();if(!reader)throw Error("Body kosong");
 let total=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw Error("Ukuran berlebihan")}chunks.push(value)}}finally{reader.releaseLock()}
 return new Blob(chunks);
}
function imageResponse(object,row,privateView=false,head=false){
 if(!object||object.size!==row.bytes)return fail("Tidak ditemukan.",404);
 return new Response(head?null:object.body,{headers:{...h,"Content-Type":row.mime,"Content-Length":String(row.bytes),"Content-Disposition":"inline","Cache-Control":privateView?"private, no-store":"public, max-age=86400","Content-Security-Policy":"default-src 'none'; sandbox"}});
}
export async function serveMedia(request,env){
 const match=new URL(request.url).pathname.match(MEDIA_PATH);if(!match||!["GET","HEAD"].includes(request.method))return fail("Tidak ditemukan.",404);
 if(!env.CMS_DB||!env.CMS_MEDIA)return fail("Tidak tersedia.",503);
 const row=await env.CMS_DB.prepare("SELECT id,ext,mime,bytes FROM cms_builder_media WHERE id=? AND ext=? AND state='published'").bind(match[1],match[2]).first();
 if(!row)return fail("Tidak ditemukan.",404);
 const obj=await (request.method==="HEAD"?env.CMS_MEDIA.head("builder/"+row.id+"."+row.ext):env.CMS_MEDIA.get("builder/"+row.id+"."+row.ext));
 return imageResponse(obj,row,false,request.method==="HEAD");
}
export async function mediaAdmin(request,env,actor,url,writable){
 if(!actor)return fail("Akses ditolak.",403);
 const db=env.CMS_DB;if(!db||!env.CMS_MEDIA)return fail("Penyimpanan belum tersedia.",503);
 if(request.method==="POST"&&request.headers.get("Origin")!==url.origin)return fail("Origin tidak diizinkan.",403);
 if(request.method==="GET"&&url.pathname===BASE){
  const r=await db.prepare("SELECT id,ext,mime,bytes,label,state,created_at FROM cms_builder_media ORDER BY created_at DESC LIMIT 250").all();
  const used=await db.prepare("SELECT COALESCE(SUM(bytes),0) n FROM cms_builder_media").first();
  const rows=r.results.map(x=>'<tr><td><img width="72" height="56" style="object-fit:contain" src="'+BASE+'/preview?id='+esc(x.id)+'"></td><td>'+esc(x.label)+'<br><small>'+Math.ceil(x.bytes/1024)+' KB</small></td><td>'+esc(x.state)+'</td><td>'+(x.state==="ready"&&writable?'<form method="post" action="'+BASE+'/publish"><input type="hidden" name="id" value="'+esc(x.id)+'"><label><input type="checkbox" name="public" value="yes" required> Saya setuju gambar ini publik</label> <button>Terbitkan media</button></form>':x.state==="published"?'<code>/cms-media/'+esc(x.id)+'.'+esc(x.ext)+'</code>':'—')+'</td></tr>').join("");
  return new Response('<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pustaka media</title><style>*{box-sizing:border-box}body{font:15px system-ui,sans-serif;color:#172b52;background:#f4f6fa;margin:0}main{max-width:1100px;margin:auto;padding:24px}section{background:white;padding:20px;border-radius:10px;margin:16px 0}input,button{font:inherit;margin:8px;padding:8px}button{background:#172b52;color:white;border:0;border-radius:5px}table{width:100%;border-collapse:collapse}td,th{padding:10px;border-bottom:1px solid #ddd;text-align:left;overflow-wrap:anywhere}small{color:#566}code{font-size:12px}</style><main><a href="/admin/cms/builder">← Site Builder</a><h1>Pustaka media</h1><section><b>'+Math.ceil((used?.n||0)/1024/1024)+' / 512 MiB</b><p>JPEG, PNG, WebP atau GIF, maksimal 3 MiB per gambar dan 30 unggahan per hari. Jangan unggah KTP, berkas pendaftar, atau gambar rahasia: hanya media untuk website publik. Metadata gambar asli dapat ikut tersimpan.</p><form method="post" enctype="multipart/form-data" action="'+BASE+'/upload"><label>Nama gambar <input name="label" maxlength="120" required></label><label>File <input type="file" name="file" accept="image/jpeg,image/png,image/webp,image/gif" required></label><button '+(writable?"":"disabled")+'>Unggah ke penyimpanan privat</button></form></section><section><table><thead><tr><th>Gambar</th><th>Nama</th><th>Status</th><th>Publikasi</th></tr></thead><tbody>'+rows+'</tbody></table></section></main></html>',{headers:{...h,"Content-Type":"text/html; charset=utf-8"}});
 }
 if(request.method==="GET"&&url.pathname===BASE+"/preview"){
  const id=url.searchParams.get("id");if(!/^[a-f0-9-]{36}$/.test(id||""))return fail("Tidak ditemukan.",404);
  const row=await db.prepare("SELECT id,ext,mime,bytes FROM cms_builder_media WHERE id=? AND state IN ('ready','published')").bind(id).first();
  if(!row)return fail("Tidak ditemukan.",404);return imageResponse(await env.CMS_MEDIA.get("builder/"+row.id+"."+row.ext),row,true);
 }
 if(!writable||request.method!=="POST")return fail("Penulisan media masih dikunci.",503);
 const now=Date.now();
 if(url.pathname===BASE+"/upload"){
  const type=request.headers.get("Content-Type")||"";if(!/^multipart\/form-data;\s*boundary=/i.test(type))return fail("Formulir tidak valid.");
  let form;try{form=await new Response(await limitedBody(request,MAX+16384),{headers:{"Content-Type":type}}).formData()}catch{return fail("Ukuran atau format unggahan tidak valid.",413)}
  const file=form.get("file"),label=String(form.get("label")||"").trim().slice(0,120);
  if(!label||!file||typeof file.arrayBuffer!=="function"||file.size>MAX||file.size<16)return fail("File atau nama tidak valid.",400);
  const bytes=new Uint8Array(await file.arrayBuffer()),kind=rasterType(bytes);if(!kind||file.type!==kind[0])return fail("Format gambar tidak didukung.",415);
  const [mime,ext]=kind,id=crypto.randomUUID(),day=new Date().toISOString().slice(0,10);
  const r=await db.prepare("INSERT INTO cms_builder_media(id,ext,mime,bytes,label,state,created_at,day) SELECT ?,?,?,?,?,'reserved',?,? WHERE "+guard+" AND (SELECT COALESCE(SUM(bytes),0) FROM cms_builder_media)+?<=? AND (SELECT COUNT(*) FROM cms_builder_media WHERE day=?)<30 AND (SELECT COUNT(*) FROM cms_builder_media)<250").bind(id,ext,mime,bytes.length,label,now,day,bytes.length,BUDGET,day).run();
  if(r.meta.changes!==1)return fail("Kuota media atau status editor tidak mengizinkan unggahan.",409);
  try{
   const obj=await env.CMS_MEDIA.put("builder/"+id+"."+ext,bytes,{httpMetadata:{contentType:mime}});
   if(!obj||obj.size!==bytes.length)throw Error("R2 write failed");
   await db.batch([db.prepare("UPDATE cms_builder_media SET state='ready' WHERE id=? AND state='reserved'").bind(id),db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) VALUES(?,?,?,?)").bind(actor,"media-upload",id,now)]);
  }catch{return fail("Unggahan belum terverifikasi. Reservasi kuota dipertahankan agar aman.",503)}
  return go();
 }
 if(url.pathname===BASE+"/publish"){
  let f;try{f=new URLSearchParams(await (await limitedBody(request,4096)).text())}catch{return fail("Permintaan tidak valid.",413)}
  const id=f.get("id");if(f.get("public")!=="yes"||!/^[0-9a-f-]{36}$/.test(id||""))return fail("Konfirmasi publikasi diperlukan.");
  const row=await db.prepare("SELECT id,ext,bytes FROM cms_builder_media WHERE id=? AND state='ready'").bind(id).first();
  if(!row)return fail("Media belum siap.",409);
  const object=await env.CMS_MEDIA.head("builder/"+row.id+"."+row.ext);if(!object||object.size!==row.bytes)return fail("Media belum terverifikasi.",503);
  const res=await db.batch([db.prepare("UPDATE cms_builder_media SET state='published' WHERE id=? AND state='ready' AND "+guard).bind(id),db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) SELECT ?,?,?,? WHERE changes()=1").bind(actor,"media-publish",id,now)]);
  return res[0].meta.changes===1?go():fail("Publikasi ditolak.",409);
 }
 return fail("Tidak ditemukan.",404);
}
