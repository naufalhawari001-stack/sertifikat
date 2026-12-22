import {adminShell} from "../cms/shell.mjs";
import {esc} from "./model.mjs";
const MAX=3*1024*1024, BUDGET=512*1024*1024;
const BASE="/admin/cms/builder/media";
const MEDIA_ID=/^[0-9a-f-]{36}$/;
const LEGACY_ID=/^[a-zA-Z0-9_.-]{1,200}$/;
const RASTER_MIME=new Set(["image/jpeg","image/jpg","image/png","image/webp","image/gif","image/avif","image/bmp"]);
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
  const rows=r.results.map(x=>{
   const available=x.state==="ready"||x.state==="published";
   const change=writable&&available?'<form method="post" action="'+BASE+'/rename"><input type="hidden" name="id" value="'+esc(x.id)+'"><label>Nama <input name="label" value="'+esc(x.label)+'" maxlength="120" required></label><button>Ubah nama</button></form>':'';
   const publish=x.state==="ready"&&writable?'<form method="post" action="'+BASE+'/publish"><input type="hidden" name="id" value="'+esc(x.id)+'"><label><input type="checkbox" name="public" value="yes" required> Saya setuju gambar ini publik</label> <button>Terbitkan media</button></form>':x.state==="published"?'<code>/cms-media/'+esc(x.id)+'.'+esc(x.ext)+'</code>':'—';
   const hide=x.state==="published"&&writable?'<form method="post" action="'+BASE+'/privatize"><input type="hidden" name="id" value="'+esc(x.id)+'"><label><input type="checkbox" name="confirm" value="yes" required> Tarik dari website (file tetap tersimpan)</label><button>Jadikan privat</button></form>':'';
   return '<tr><td>'+(available?'<img width="72" height="56" style="object-fit:contain" src="'+BASE+'/preview?id='+esc(x.id)+'" alt="">':'—')+'</td><td>'+esc(x.label)+'<br><small>'+Math.ceil(x.bytes/1024)+' KB</small>'+change+'</td><td>'+esc(x.state)+'</td><td>'+publish+hide+'</td></tr>';
  }).join("");
  const legacy=await db.prepare("SELECT id,mime,bytes FROM cms_assets WHERE state='ready' ORDER BY id LIMIT 250").all();
  const legacyRows=legacy.results.map(x=>'<tr><td>'+(RASTER_MIME.has(x.mime)&&LEGACY_ID.test(x.id)?'<img loading="lazy" width="72" height="56" style="object-fit:contain" src="'+BASE+'/migrated-preview?id='+encodeURIComponent(x.id)+'" alt="">':'—')+'</td><td>'+esc(x.id)+'</td><td>'+esc(x.mime)+'</td><td>'+Math.ceil(x.bytes/1024)+' KB</td></tr>').join("");
  return adminShell('<h1>Pustaka media</h1><section><b>'+Math.ceil((used?.n||0)/1024/1024)+' / 512 MiB</b><p>JPEG, PNG, WebP atau GIF, maksimal 3 MiB per gambar dan 30 unggahan per hari. Jangan unggah KTP, berkas pendaftar, atau gambar rahasia: hanya media untuk website publik. Metadata gambar asli dapat ikut tersimpan.</p><form method="post" enctype="multipart/form-data" action="'+BASE+'/upload"><label>Nama gambar <input name="label" maxlength="120" required></label><label>File <input type="file" name="file" accept="image/jpeg,image/png,image/webp,image/gif" required></label><button '+(writable?"":"disabled")+'>Unggah ke penyimpanan privat</button></form></section><section><h2>Media baru</h2><table><thead><tr><th>Gambar</th><th>Nama</th><th>Status</th><th>Publikasi</th></tr></thead><tbody>'+rows+'</tbody></table>'+(!rows?'<p>Belum ada unggahan baru.</p>':"")+'</section><section><h2>Media migrasi ('+legacy.results.length+')</h2><p>Arsip asli dari migrasi. Data dan backup tidak dapat dihapus dari sini.</p><table><thead><tr><th>Preview</th><th>ID aset</th><th>Format</th><th>Ukuran</th></tr></thead><tbody>'+legacyRows+'</tbody></table></section>',{title:"Pustaka media",active:"media",css:`*{box-sizing:border-box}body{font:15px system-ui,sans-serif;color:#172b52;background:#f4f6fa;margin:0}main{max-width:1100px;margin:auto;padding:24px}section{background:white;padding:20px;border-radius:10px;margin:16px 0}input,button{font:inherit;margin:8px;padding:8px}button{background:#172b52;color:white;border:0;border-radius:5px}table{width:100%;border-collapse:collapse}td,th{padding:10px;border-bottom:1px solid #ddd;text-align:left;overflow-wrap:anywhere}small{color:#566}code{font-size:12px}`,headers:h});
 }
 if(request.method==="GET"&&url.pathname===BASE+"/preview"){
  const id=url.searchParams.get("id");if(!/^[a-f0-9-]{36}$/.test(id||""))return fail("Tidak ditemukan.",404);
  const row=await db.prepare("SELECT id,ext,mime,bytes FROM cms_builder_media WHERE id=? AND state IN ('ready','published')").bind(id).first();
  if(!row)return fail("Tidak ditemukan.",404);return imageResponse(await env.CMS_MEDIA.get("builder/"+row.id+"."+row.ext),row,true);
 }
 if(request.method==="GET"&&url.pathname===BASE+"/migrated-preview"){
  const id=url.searchParams.get("id");if(!LEGACY_ID.test(id||""))return fail("Tidak ditemukan.",404);
  const row=await db.prepare("SELECT object_key,mime,bytes FROM cms_assets WHERE id=? AND state='ready'").bind(id).first();
  if(!row||!RASTER_MIME.has(row.mime))return fail("Tidak ditemukan.",404);
  return imageResponse(await env.CMS_MEDIA.get(row.object_key),row,true);
 }
 if(!writable||request.method!=="POST")return fail("Penulisan media masih dikunci.",503);
 const now=Date.now();
 if([BASE+"/upload",BASE+"/upload-inline"].includes(url.pathname)){
  const type=request.headers.get("Content-Type")||"";if(!/^multipart\/form-data;\s*boundary=/i.test(type))return fail("Formulir tidak valid.");
  let form;try{form=await new Response(await limitedBody(request,MAX+16384),{headers:{"Content-Type":type}}).formData()}catch{return fail("Ukuran atau format unggahan tidak valid.",413)}
  const file=form.get("file"),label=String(form.get("label")||file?.name||"").trim().slice(0,120);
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
  if(url.pathname.endsWith("/upload-inline"))return Response.json({id,url:"/cms-media/"+id+"."+ext,label,state:"ready"},{headers:h});
  return go();
 }
 if(url.pathname===BASE+"/rename"||url.pathname===BASE+"/privatize"){
  if(!request.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded"))return fail("Formulir tidak valid.",415);
  let f;try{f=new URLSearchParams(await (await limitedBody(request,4096)).text())}catch{return fail("Permintaan tidak valid.",413)}
  const id=f.get("id");if(!MEDIA_ID.test(id||""))return fail("Media tidak ditemukan.",404);
  let stmt,activity;
  if(url.pathname.endsWith("/rename")){
   const label=String(f.get("label")||"").trim();
   if(!label||label.length>120)return fail("Nama tidak valid.");
   stmt=db.prepare("UPDATE cms_builder_media SET label=? WHERE id=? AND state IN ('ready','published') AND "+guard).bind(label,id);activity="media-rename";
  }else{
   if(f.get("confirm")!=="yes")return fail("Konfirmasi diperlukan.");
   const row=await db.prepare("SELECT ext FROM cms_builder_media WHERE id=? AND state='published'").bind(id).first();
   if(!row)return fail("Media tidak ditemukan.",404);
   const link="/cms-media/"+id+"."+row.ext;
   // Keep the object, and never privatize a referenced media item.
   stmt=db.prepare("UPDATE cms_builder_media SET state='ready' WHERE id=? AND state='published' AND "+guard+" AND NOT EXISTS(SELECT 1 FROM cms_builder_items i,json_tree(i.published_json) j WHERE j.type='text' AND j.value=?) AND NOT EXISTS(SELECT 1 FROM cms_builder_items i,json_tree(i.draft_json) j WHERE j.type='text' AND j.value=?) AND NOT EXISTS(SELECT 1 FROM cms_original_content i,json_tree(i.published_json) j WHERE j.type='text' AND j.value=?) AND NOT EXISTS(SELECT 1 FROM cms_original_content i,json_tree(i.draft_json) j WHERE j.type='text' AND j.value=?)").bind(id,link,link,link,link);
   activity="media-privatize";
  }
  const res=await db.batch([stmt,db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) SELECT ?,?,?,? WHERE changes()=1").bind(actor,activity,id,now)]);
  return res[0].meta.changes===1?go():fail("Perubahan ditolak. Media masih digunakan atau editor dikunci.",409);
 }
 if(url.pathname===BASE+"/publish"){
  let f;try{f=new URLSearchParams(await (await limitedBody(request,4096)).text())}catch{return fail("Permintaan tidak valid.",413)}
  const id=f.get("id");if(f.get("public")!=="yes"||!/^[0-9a-f-]{36}$/.test(id||""))return fail("Konfirmasi publikasi diperlukan.");
  const row=await db.prepare("SELECT id,ext,bytes FROM cms_builder_media WHERE id=? AND state='ready'").bind(id).first();
  if(!row)return fail("Media belum siap.",409);
  const object=await env.CMS_MEDIA.head("builder/"+row.id+"."+row.ext);if(!object||object.size!==row.bytes)return fail("Media belum terverifikasi.",503);
  const res=await db.batch([db.prepare("UPDATE cms_builder_media SET state='published' WHERE id=? AND state='ready' AND "+guard).bind(id),db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) SELECT ?,?,?,? WHERE changes()=1").bind(actor,"media-publish",id,now)]);
  return res[0].meta.changes===1?(url.searchParams.get("inline")==="1"?Response.json({id,url:"/cms-media/"+id+"."+row.ext,state:"published"},{headers:h}):go()):fail("Publikasi ditolak.",409);
 }
 return fail("Tidak ditemukan.",404);
}
