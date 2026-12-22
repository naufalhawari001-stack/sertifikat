import {rasterType} from "../builder/media.mjs";
import {has} from "../cms/rbac.mjs";
import {exampleRef} from "./content.mjs";
const MAX=1048576,BUDGET=128*MAX,COUNT=250,DAILY=30;
export const exampleAdminBase="/admin/registration-editor";
export const examplePreviewUrl=ref=>exampleAdminBase+"/example-preview?ref="+encodeURIComponent(ref);
export const examplePublicUrl=ref=>"/registration-example/"+ref;
const h={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none'; sandbox"};
const result=(data,status=200)=>Response.json(data,{status,headers:h});
const fail=(error,status=400)=>result({error},status);
const key=ref=>"registration-examples/"+ref;
async function bounded(request){
 const declared=request.headers.get("Content-Length");
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>MAX||Number(declared)<16))throw Error("Invalid size");
 const reader=request.body?.getReader();if(!reader)throw Error("Empty");
 const chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX){await reader.cancel();throw Error("Too large")}chunks.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}return bytes;
}
async function sendImage(request,env,ref,publicView){
 if(!exampleRef(ref)||!["GET","HEAD"].includes(request.method))return fail("Gambar tidak ditemukan.",404);
 if(!env.DB||!env.CMS_MEDIA)return fail("Gambar belum tersedia.",503);
 // Only a referenced illustration of an ACTIVE program in the published
 // registration JSON is exposed; draft images remain behind Access.
 const published=" AND EXISTS(SELECT 1 FROM registration_content c, json_each(c.published_json,'$.programs') p, json_each(p.value,'$.documents') d WHERE c.singleton=1 AND json_extract(p.value,'$.active')=1 AND json_extract(d.value,'$.exampleImage')=m.ref)";
 const row=await env.DB.prepare("SELECT m.ref,m.mime,m.bytes FROM registration_example_media m WHERE m.ref=? AND m.state='ready'"+(publicView?published:"")).bind(ref).first();
 if(!row)return fail("Gambar tidak ditemukan.",404);
 const obj=await (request.method==="HEAD"?env.CMS_MEDIA.head(key(ref)):env.CMS_MEDIA.get(key(ref)));
 if(!obj||obj.size!==row.bytes)return fail("Gambar tidak ditemukan.",404);
 return new Response(request.method==="HEAD"?null:obj.body,{headers:{...h,"Content-Type":row.mime,"Content-Length":String(row.bytes),"Content-Disposition":"inline"}});
}
export const serveExample=(request,env,url)=>sendImage(request,env,url.pathname.slice("/registration-example/".length),true);
export async function exampleAdmin(request,env,url,user){
 if(!has(user,"registration.read"))return fail("Akses ditolak.",403);
 if(url.pathname===exampleAdminBase+"/example-preview"&&request.method==="GET")return sendImage(request,env,url.searchParams.get("ref"),false);
 if(url.pathname!==exampleAdminBase+"/example-upload"||request.method!=="POST")return fail("Tidak ditemukan.",404);
 if(!has(user,"registration.write")||request.headers.get("Origin")!==url.origin)return fail("Akses ditolak.",403);
 if(!env.CMS_MEDIA)return fail("Penyimpanan media belum tersedia.",503);
 if(request.headers.get("X-Example-Public")!=="yes")return fail("Konfirmasi bahwa gambar fiktif/tersamarkan diperlukan.");
 const mime=request.headers.get("Content-Type")||"";
 if(!["image/jpeg","image/png","image/webp"].includes(mime))return fail("Gunakan JPG, PNG atau WebP.",415);
 let bytes;try{bytes=await bounded(request)}catch{return fail("Ukuran gambar maksimal 1 MB.",413)}
 const kind=rasterType(bytes);if(!kind||kind[0]!==mime)return fail("Isi gambar tidak sesuai format.",415);
 const ref=crypto.randomUUID()+"."+kind[1],now=Date.now(),day=new Date(now).toISOString().slice(0,10);
 // Atomic reservation prevents simultaneous uploads from exceeding budget.
 const r=await env.DB.prepare("INSERT INTO registration_example_media(ref,mime,bytes,state,created_at,created_by,day) SELECT ?,?,?,'reserved',?,?,? WHERE (SELECT COALESCE(SUM(bytes),0) FROM registration_example_media)+?<=? AND (SELECT COUNT(*) FROM registration_example_media)< ? AND (SELECT COUNT(*) FROM registration_example_media WHERE day=?)< ?").bind(ref,mime,bytes.length,now,user.email,day,bytes.length,BUDGET,COUNT,day,DAILY).run();
 if(r.meta.changes!==1)return fail("Kuota gambar contoh tercapai (maksimal 30 unggahan/hari, 250 gambar, 128 MB tersimpan). Hubungi pengelola.",409);
 try{
   const obj=await env.CMS_MEDIA.put(key(ref),bytes,{httpMetadata:{contentType:mime}});
   if(!obj||obj.size!==bytes.length)throw Error("R2 write not verified");
   const changed=await env.DB.prepare("UPDATE registration_example_media SET state='ready' WHERE ref=? AND state='reserved'").bind(ref).run();
   if(changed.meta.changes!==1)throw Error("Reservation unavailable");
 }catch{return fail("Unggahan belum terverifikasi. Coba lagi atau hubungi pengelola.",503)}
 return result({ref,preview:examplePreviewUrl(ref)},201);
}
export async function verifyExampleReferences(db,content){
 const refs=new Set(content.programs.flatMap(p=>p.documents.map(d=>d.exampleImage).filter(Boolean)));
 if(!refs.size)return;
 const rows=(await db.prepare("SELECT ref FROM registration_example_media WHERE state='ready'").all()).results;
 const ready=new Set(rows.map(r=>r.ref));
 if([...refs].some(ref=>!ready.has(ref)))throw Error("Gambar contoh belum terverifikasi. Unggah kembali.");
}
