import {defaultPage,validSlug,legacyRoute,serialize,esc,safeImage} from "../builder/model.mjs";
import {validId} from "./model.mjs";

const sections=new Map([["post","berita"],["layanan","layanan"],["promo","promo"]]);
const endpoint="/admin/cms/compose";
const reject=(message,status=400)=>new Response(message,{status,headers:{"Cache-Control":"no-store","Content-Type":"text/plain; charset=utf-8"}});
const hidden=(name,value)=>'<input type="hidden" name="'+name+'" value="'+esc(value)+'">';
export function composeForm(type,id=""){
  if(!sections.has(type))return "";
  const fields=id?hidden("id",id)+'<p>Salin judul dan teks ke Site Builder untuk mengubah halaman di URL lama. Periksa gambar, tautan, dan format sebelum menerbitkan. Arsip asli tetap tersimpan.</p>':
    '<h2>Buat '+sections.get(type)+' baru</h2><label>Judul<input name="title" required maxlength="160"></label><label>Slug untuk /'+sections.get(type)+'/ <input name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" maxlength="70" required></label><p>Setelah terbit, tambahkan tautan ke menu atau halaman daftar melalui Site Builder.</p>';
  return '<section><form method="post" action="'+endpoint+'">'+hidden("type",type)+fields+'<button>'+(id?'Buka di Site Builder':'Buat draft')+'</button></form></section>';
}
function plain(value){
  if(typeof value==="string")return value;
  if(!Array.isArray(value))return "";
  return value.map(b=>Array.isArray(b?.children)?b.children.map(c=>typeof c?.text==="string"?c.text:"").join(""):"").filter(Boolean).join("\n\n");
}
export function initialPage(type,doc,media=[]){
  const section=sections.get(type);
  const slug=typeof doc.slug==="string"?doc.slug:doc.slug?.current;
  const route=legacyRoute("/"+section+"/"+slug);
  if(!section||!validSlug(slug)||!route||typeof doc.title!=="string"||!doc.title.trim())throw Error("Judul atau slug tidak sesuai.");
  const page={...defaultPage(),title:doc.title.trim(),route,description:plain(doc.excerpt||doc.shortDesc).slice(0,300)};
  const ref=(type==="layanan"?doc.icon:type==="promo"?doc.image:doc.mainImage)?.asset?._ref;
  const cover=typeof ref==="string"?media.find(m=>m.id===ref)?.url:"";
  if(safeImage(cover))page.hero.image=cover;
  if(type==="layanan"&&typeof doc.shortDesc==="string")page.hero.text=doc.shortDesc.slice(0,1200);
  if(type==="promo"&&typeof doc.period==="string")page.hero.text=doc.period.slice(0,1200);
  const body=plain(doc.body||doc.description);
  if(page.title.length>160||body.length>72000)throw Error("Konten terlalu panjang untuk editor blok.");
  for(let i=0;i<body.length;i+=6000)page.blocks.push({type:"text",text:body.slice(i,i+6000)});
  return page;
}
export async function compose(request,env,actor){
  if(!actor||request.headers.get("Origin")!==new URL(request.url).origin)return reject("Akses ditolak.",403);
  if(request.method!=="POST"||env.BUILDER_WRITES_ENABLED!=="true")return reject("Editor dikunci.",403);
  const size=Number(request.headers.get("Content-Length"));
  if(!Number.isSafeInteger(size)||size<1||size>4096||!request.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded"))return reject("Formulir tidak valid.");
  const db=env.CMS_DB,form=new URLSearchParams(await request.text()),type=form.get("type"),id=form.get("id");
  if(!sections.has(type))return reject("Jenis konten tidak valid.");
  let doc;
  if(id){
    if(!validId(id))return reject("ID tidak valid.");
    const row=await db.prepare("SELECT draft_json,published_json FROM cms_documents WHERE id=? AND type=?").bind(id,type).first();
    if(!row)return reject("Konten tidak ditemukan.",404);
    doc=JSON.parse(row.draft_json||row.published_json);
  }else doc={slug:form.get("slug"),title:form.get("title")};
  let page,body;
  try{
   const MIME={"image/jpeg":"jpg","image/jpg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif","image/bmp":"bmp"};
   const media=id?(await db.prepare("SELECT id,mime FROM cms_assets WHERE state='ready' AND mime LIKE 'image/%' LIMIT 1000").all()).results.filter(x=>MIME[x.mime]).map(x=>({id:x.id,url:"/migrated-media/"+x.id+"."+MIME[x.mime]})):[];
   page=initialPage(type,doc,media);body=serialize(page)
  }catch{return reject("Periksa judul, panjang teks, dan slug. Arsip asli tidak diubah.")}
  const key="page:"+sections.get(type)+"-"+crypto.randomUUID();
  const open=k=>new Response(null,{status:303,headers:{Location:"/admin/cms/builder/edit?key="+encodeURIComponent(k),"Cache-Control":"no-store"}});
  const existing=await db.prepare("SELECT key FROM cms_builder_items WHERE json_extract(draft_json,'$.route')=? OR json_extract(published_json,'$.route')=? LIMIT 1").bind(page.route,page.route).first();
  if(existing)return open(existing.key);
  const now=Date.now();
  const result=await db.batch([
    db.prepare(`INSERT INTO cms_builder_items(key,kind,draft_json,updated_at)
      SELECT ?,'page',?,? WHERE EXISTS(SELECT 1 FROM cms_settings WHERE singleton=1 AND migration_verified=1 AND writes_paused=0)
      AND EXISTS(SELECT 1 FROM cms_source_snapshot WHERE singleton=1 AND state='verified')
      AND EXISTS(SELECT 1 FROM cms_builder_settings WHERE singleton=1 AND paused=0)
      AND (SELECT COUNT(*) FROM cms_builder_items WHERE kind='page')<100
      AND NOT EXISTS(SELECT 1 FROM cms_builder_items WHERE json_extract(draft_json,'$.route')=? OR json_extract(published_json,'$.route')=?)`).bind(key,body,now,page.route,page.route),
    db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) SELECT ?,'builder-compose',?,? WHERE changes()=1").bind(actor,key,now)
  ]);
  return result[0].meta.changes===1?open(key):reject("Editor dijeda, URL telah digunakan, atau kuota halaman penuh.",409);
}
