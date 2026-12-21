import {safeImage,validSlug,legacyRoute} from "./model.mjs";
import {neededSources,CMS_SOURCES} from "./experience-model.mjs";
const EXT={"image/jpeg":"jpg","image/jpg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif","image/bmp":"bmp"};
const text=(v,n)=>typeof v==="string"?v.slice(0,n):"";
const date=x=>text(x.date,10)||new Date(Math.max(0,Math.min(8640000000000000,Number(x.updated_at)||0))).toISOString().slice(0,10);
const record=(x,slug,href,img)=>({slug,title:text(x.title,160)||slug,description:text(x.description,300),category:text(x.category,80),date:date(x),image:safeImage(img),href});
const sorted=map=>[...map.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title)).slice(0,100);
async function assets(db){const r=await db.prepare("SELECT id,mime FROM cms_assets WHERE state='ready' AND mime LIKE 'image/%' LIMIT 250").all();return new Map(r.results.filter(x=>EXT[x.mime]).map(x=>[x.id,safeImage("/migrated-media/"+x.id+"."+EXT[x.mime])]))}
async function newsRecords(db,media){
 const [latest,legacy,images]=await Promise.all([
  db.prepare("SELECT json_extract(published_json,'$.route') route,json_extract(published_json,'$.title') title,json_extract(published_json,'$.description') description,json_extract(published_json,'$.hero.image') image,json_extract(published_json,'$.article.category') category,json_extract(published_json,'$.article.date') date,updated_at FROM cms_builder_items WHERE kind='page' AND published_json IS NOT NULL AND json_extract(published_json,'$.article') IS NOT NULL AND json_extract(published_json,'$.route') LIKE '/berita/%' ORDER BY updated_at DESC LIMIT 100").all(),
  db.prepare("SELECT COALESCE(json_extract(published_json,'$.slug.current'),json_extract(published_json,'$.slug')) slug,json_extract(published_json,'$.title') title,json_extract(published_json,'$.excerpt') description,json_extract(published_json,'$.category') category,json_extract(published_json,'$.publishedAt') date,json_extract(published_json,'$.mainImage.asset._ref') asset FROM cms_documents WHERE type='post' AND published_json IS NOT NULL LIMIT 100").all(),media]);
 const map=new Map();
 for(const x of legacy.results)if(validSlug(x.slug))map.set(x.slug,record(x,x.slug,"/berita/"+x.slug+"/",images.get(x.asset)));
 for(const x of latest.results){const slug=typeof x.route==="string"&&x.route.startsWith("/berita/")?x.route.slice(8):"";if(validSlug(slug))map.set(slug,record(x,slug,"/berita/"+slug+"/",x.image))}
 return sorted(map);
}
async function sectionRecords(db,media,type){
 const prefix="/"+type+"/";
 const [legacy,latest,images]=await Promise.all([
  db.prepare("SELECT COALESCE(json_extract(published_json,'$.slug.current'),json_extract(published_json,'$.slug')) slug,json_extract(published_json,'$.title') title,COALESCE(json_extract(published_json,'$.shortDesc'),json_extract(published_json,'$.description')) description,json_extract(published_json,'$.period') category,COALESCE(json_extract(published_json,'$.image.asset._ref'),json_extract(published_json,'$.icon.asset._ref')) asset,updated_at FROM cms_documents WHERE type=? AND published_json IS NOT NULL LIMIT 100").bind(type).all(),
  db.prepare("SELECT json_extract(published_json,'$.route') route,json_extract(published_json,'$.title') title,json_extract(published_json,'$.description') description,json_extract(published_json,'$.hero.image') image,updated_at FROM cms_builder_items WHERE kind='page' AND published_json IS NOT NULL AND json_extract(published_json,'$.route') LIKE ? ORDER BY updated_at DESC LIMIT 100").bind(prefix+"%").all(),media]);
 const map=new Map();
 for(const x of legacy.results)if(validSlug(x.slug))map.set(x.slug,record(x,x.slug,prefix+x.slug+"/",images.get(x.asset)));
 for(const x of latest.results){const slug=typeof x.route==="string"&&x.route.startsWith(prefix)?x.route.slice(prefix.length):"";if(validSlug(slug))map.set(slug,record(x,slug,prefix+slug+"/",x.image))}
 return sorted(map);
}
async function pageRecords(db){
 const r=await db.prepare("SELECT key,json_extract(published_json,'$.route') route,json_extract(published_json,'$.title') title,json_extract(published_json,'$.description') description,COALESCE(NULLIF(json_extract(published_json,'$.ogImage'),''),json_extract(published_json,'$.hero.image')) image,updated_at FROM cms_builder_items WHERE kind='page' AND published_json IS NOT NULL AND json_extract(published_json,'$.article') IS NULL ORDER BY updated_at DESC LIMIT 100").all();
 const map=new Map();for(const x of r.results){const slug=x.key?.slice(5);if(!validSlug(slug))continue;const route=legacyRoute(x.route);map.set(slug,record(x,slug,route?route+"/":"/halaman/"+slug+"/",x.image))}return sorted(map)
}
// Lazily query only public source types required by the current rendered page.
export async function canvasData(db,page,site,all=false){
 const keys=all?CMS_SOURCES:neededSources(page,site);if(!db||!keys.length)return {};
 const media=keys.some(k=>k!=="pages")?assets(db).catch(()=>new Map()):Promise.resolve(new Map());
 const result=await Promise.all(keys.map(async key=>{try{const r=key==="news"?await newsRecords(db,media):key==="pages"?await pageRecords(db):await sectionRecords(db,media,key==="services"?"layanan":"promo");return [key,r]}catch{return [key,[]]}}));
 return Object.fromEntries(result)
}
export async function canvasNews(db,page,site){return (await canvasData(db,page,site)).news?.slice(0,6)||[]}
export async function canvasCatalog(db){const data=await canvasData(db,null,null,true);return Object.fromEntries(Object.entries(data).map(([k,v])=>[k,v.map(x=>({slug:x.slug,title:x.title,category:x.category}))]))}
