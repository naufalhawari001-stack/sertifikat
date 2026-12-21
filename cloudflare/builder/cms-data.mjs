import {safeImage,validSlug} from "./model.mjs";
import {needsNews} from "./experience-model.mjs";
const EXT={"image/jpeg":"jpg","image/jpg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif","image/bmp":"bmp"};
// Query only when a published page actually uses a news binding/collection.
// Never query private registration tables or draft JSON.
export async function canvasNews(db,page,site){
 if(!db||!needsNews(page,site))return [];
 try{
  const [latest,legacy,assets]=await Promise.all([
   db.prepare("SELECT json_extract(published_json,'$.route') route,json_extract(published_json,'$.title') title,json_extract(published_json,'$.description') description,json_extract(published_json,'$.hero.image') image,json_extract(published_json,'$.article.category') category,json_extract(published_json,'$.article.date') date,updated_at FROM cms_builder_items WHERE kind='page' AND published_json IS NOT NULL AND json_extract(published_json,'$.article') IS NOT NULL AND json_extract(published_json,'$.route') LIKE '/berita/%' ORDER BY updated_at DESC LIMIT 30").all(),
   db.prepare("SELECT COALESCE(json_extract(published_json,'$.slug.current'),json_extract(published_json,'$.slug')) slug,json_extract(published_json,'$.title') title,json_extract(published_json,'$.excerpt') description,json_extract(published_json,'$.category') category,json_extract(published_json,'$.publishedAt') date,json_extract(published_json,'$.mainImage.asset._ref') asset FROM cms_documents WHERE type='post' AND published_json IS NOT NULL LIMIT 100").all(),
   db.prepare("SELECT id,mime FROM cms_assets WHERE state='ready' AND mime LIKE 'image/%' LIMIT 250").all()
  ]);
  const media=new Map(assets.results.filter(x=>EXT[x.mime]).map(x=>[x.id,safeImage("/migrated-media/"+x.id+"."+EXT[x.mime])]));
  const map=new Map(),text=(v,n)=>typeof v==="string"?v.slice(0,n):"",make=(x,slug,img)=>({title:text(x.title,160)||slug,description:text(x.description,300),category:text(x.category,80),date:text(x.date,10),image:safeImage(img),href:"/berita/"+slug+"/"});
  for(const x of legacy.results)if(validSlug(x.slug))map.set(x.slug,make(x,x.slug,media.get(x.asset)));
  for(const x of latest.results){const slug=typeof x.route==="string"&&x.route.startsWith("/berita/")?x.route.slice(8):"";if(validSlug(slug))map.set(slug,make({...x,date:x.date||new Date(Number(x.updated_at)||0).toISOString()},slug,x.image))}
  return [...map.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title)).slice(0,6);
 }catch{return []}
}
