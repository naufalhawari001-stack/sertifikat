import {rasterType} from "../builder/media.mjs";
import {has} from "../cms/rbac.mjs";
import {exampleRef,parseExampleRef,loadContent,effectiveExample,validateContent} from "./content.mjs";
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
const EXT={"image/jpeg":"jpg","image/jpg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif","image/bmp":"bmp"};
// The verified migration archive is a selectable source in the existing Site Builder.
// Unlike new builder media, these records have no published/privatized state.
const verifiedArchive="EXISTS(SELECT 1 FROM cms_source_snapshot s WHERE s.singleton=1 AND s.state='verified')";
const builderRef=row=>"cms-"+row.id+"."+row.ext;
const migratedRef=row=>"legacy-"+row.id+"."+EXT[row.mime];
async function lookupImage(env,ref){
 const parsed=parseExampleRef(ref);if(!parsed)return null;
 if(parsed.source==="example"){
  const row=await env.DB.prepare("SELECT mime,bytes FROM registration_example_media WHERE ref=? AND state='ready'").bind(ref).first();
  return row?{...row,objectKey:key(ref)}:null;
 }
 if(!env.CMS_DB)return null;
 if(parsed.source==="cms"){
  const row=await env.CMS_DB.prepare("SELECT id,ext,mime,bytes FROM cms_builder_media WHERE id=? AND ext=? AND state='published'").bind(parsed.id,parsed.ext).first();
  return row&&EXT[row.mime]===parsed.ext?{...row,objectKey:"builder/"+row.id+"."+row.ext}:null;
 }
 const row=await env.CMS_DB.prepare("SELECT object_key,mime,bytes FROM cms_assets a WHERE a.id=? AND a.state='ready' AND "+verifiedArchive).bind(parsed.id).first();
 return row&&EXT[row.mime]===parsed.ext?{...row,objectKey:row.object_key}:null;
}
async function sendImage(request,env,ref,publicView){
 if(!exampleRef(ref)||!["GET","HEAD"].includes(request.method))return fail("Gambar tidak ditemukan.",404);
 if(!env.DB||!env.CMS_MEDIA)return fail("Gambar belum tersedia.",503);
 // New CMS media additionally has to remain published at the source; removing
 // a program reference or privatizing media immediately stops this route.
 if(publicView){
  const allowed=await env.DB.prepare("SELECT 1 ok FROM registration_content c, json_each(c.published_json,'$.programs') p, json_each(p.value,'$.documents') d WHERE c.singleton=1 AND json_extract(p.value,'$.active')=1 AND json_extract(d.value,'$.exampleImage')=? LIMIT 1").bind(ref).first();
  if(!allowed){
   // A default is public only when published and used by an active document.
   const row=await env.DB.prepare("SELECT published_json FROM registration_content WHERE singleton=1 AND EXISTS(SELECT 1 FROM json_each(published_json,'$.exampleDefaults') WHERE value=?)").bind(ref).first();
   const content=row?.published_json?validateContent(JSON.parse(row.published_json)):null;
   if(!content?.programs.some(p=>p.active&&p.documents.some(d=>effectiveExample(d,content.exampleDefaults)===ref)))return fail("Gambar tidak ditemukan.",404);
  }
 }
 const row=await lookupImage(env,ref);if(!row)return fail("Gambar tidak ditemukan.",404);
 const obj=await (request.method==="HEAD"?env.CMS_MEDIA.head(row.objectKey):env.CMS_MEDIA.get(row.objectKey));
 if(!obj||obj.size!==row.bytes)return fail("Gambar tidak ditemukan.",404);
 return new Response(request.method==="HEAD"?null:obj.body,{headers:{...h,"Content-Type":row.mime==="image/jpg"?"image/jpeg":row.mime,"Content-Length":String(row.bytes),"Content-Disposition":"inline"}});
}
async function exampleLibrary(env,user){
 if(!has(user,"registration.write"))return fail("Akses ditolak.",403);
 const rows=(await env.DB.prepare("SELECT ref,bytes,created_at FROM registration_example_media WHERE state='ready' ORDER BY created_at DESC,ref LIMIT 250").all()).results;
 const {draft,published}=await loadContent(env.DB),labels=new Map();
 for(const c of [draft,published])for(const p of c.programs)for(const d of p.documents)if(d.exampleImage&&parseExampleRef(d.exampleImage)?.source==="example"&&!labels.has(d.exampleImage))labels.set(d.exampleImage,d.label+" · "+p.name);
 for(const c of [draft,published])for(const [type,ref] of Object.entries(c.exampleDefaults||{}))if(!labels.has(ref))labels.set(ref,"Contoh default · "+type);
 const items=rows.filter(r=>parseExampleRef(r.ref)?.source==="example").map(r=>({ref:r.ref,label:labels.get(r.ref)||"Contoh "+new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"short",year:"numeric"}).format(new Date(r.created_at))+" · "+r.ref.slice(0,8),kind:"example",bytes:r.bytes}));
 // Only published new CMS media and verified migration archive images are
 // selectable. The archive remains inaccessible publicly unless assigned and published.
 if(env.CMS_DB&&has(user,"media.read")){
  const newer=(await env.CMS_DB.prepare("SELECT id,ext,mime,bytes,label FROM cms_builder_media WHERE state='published' ORDER BY created_at DESC,id LIMIT 250").all()).results;
  const legacy=(await env.CMS_DB.prepare("SELECT id,mime,bytes FROM cms_assets a WHERE a.state='ready' AND "+verifiedArchive+" AND mime IN ('image/jpeg','image/jpg','image/png','image/webp','image/gif','image/avif','image/bmp') ORDER BY id LIMIT 250").all()).results;
  items.push(...newer.filter(r=>EXT[r.mime]===r.ext&&parseExampleRef(builderRef(r))?.source==="cms").map(r=>({ref:builderRef(r),label:r.label,kind:"cms",bytes:r.bytes})));
  items.push(...legacy.filter(r=>EXT[r.mime]&&parseExampleRef(migratedRef(r))?.source==="legacy").map(r=>({ref:migratedRef(r),label:r.id,kind:"legacy",bytes:r.bytes})));
 }
 return result({items:items.map(item=>({...item,preview:examplePreviewUrl(item.ref)}))});
}
export const serveExample=(request,env,url)=>sendImage(request,env,url.pathname.slice("/registration-example/".length),true);
export async function exampleAdmin(request,env,url,user){
 if(!has(user,"registration.read"))return fail("Akses ditolak.",403);
 if(url.pathname===exampleAdminBase+"/example-library"&&request.method==="GET")return exampleLibrary(env,user);
 if(url.pathname===exampleAdminBase+"/example-preview"&&request.method==="GET"){
  const ref=url.searchParams.get("ref"),parsed=parseExampleRef(ref);
  // Do not allow a registration-only role to browse arbitrary archived media.
  // It can still preview an image already assigned to its registration content.
  if(parsed&&parsed.source!=="example"&&!has(user,"media.read")){
   const {draft,published}=await loadContent(env.DB);
   if(![draft,published].some(c=>(Object.values(c.exampleDefaults||{}).includes(ref)||c.programs.some(p=>p.documents.some(d=>d.exampleImage===ref)))))return fail("Akses ditolak.",403);
  }
  return sendImage(request,env,ref,false);
 }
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
export async function verifyExampleReferences(env,content,previous,user){
 // Existing references may disappear later (e.g. source media privatized);
 // the public route suppresses them and the form restores its illustration.
 // Verify new or changed selections, without blocking unrelated CMS edits.
 const prior=new Map(previous?.programs.flatMap(p=>p.documents.map(d=>[JSON.stringify([p.id,d.id]),d.exampleImage]))||[]);
 const refs=new Set(content.programs.flatMap(p=>p.documents.filter(d=>d.exampleImage&&prior.get(JSON.stringify([p.id,d.id]))!==d.exampleImage).map(d=>d.exampleImage)));
 for(const [type,ref] of Object.entries(content.exampleDefaults||{}))if(ref&&previous?.exampleDefaults?.[type]!==ref)refs.add(ref);
 if(!refs.size)return;
 const uploaded=[],builder=[],legacy=[];
 for(const ref of refs){
  const parsed=parseExampleRef(ref);if(!parsed)throw Error("Referensi gambar contoh tidak valid.");
  if(parsed.source==="example")uploaded.push(ref);
  else{
   if(!env.CMS_DB||!has(user,"media.read"))throw Error("Tidak memiliki akses Pustaka Media.");
   (parsed.source==="cms"?builder:legacy).push(ref);
  }
 }
 const ready=new Set();
 if(uploaded.length)for(const row of (await env.DB.prepare("SELECT ref FROM registration_example_media WHERE state='ready' AND ref IN (SELECT value FROM json_each(?))").bind(JSON.stringify(uploaded)).all()).results)ready.add(row.ref);
 if(builder.length)for(const row of (await env.CMS_DB.prepare("SELECT id,ext,mime FROM cms_builder_media WHERE state='published' AND 'cms-'||id||'.'||ext IN (SELECT value FROM json_each(?))").bind(JSON.stringify(builder)).all()).results)if(EXT[row.mime]===row.ext)ready.add(builderRef(row));
 if(legacy.length)for(const row of (await env.CMS_DB.prepare("SELECT id,mime FROM cms_assets a WHERE a.state='ready' AND "+verifiedArchive+" AND a.id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(legacy.map(ref=>parseExampleRef(ref).id))).all()).results)if(EXT[row.mime])ready.add(migratedRef(row));
 if([...refs].some(ref=>!ready.has(ref)))throw Error("Gambar contoh belum tersedia atau masih privat. Pilih gambar lain, atau terbitkan dahulu di Pustaka Media.");
}
