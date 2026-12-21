import {canvasNews} from "./cms-data.mjs";
import {INTERACTION_SCRIPT} from "./interactions.mjs";
import {defaultSite,pageKey,shouldCount,legacyRoute,validSlug,esc,safeImage,defaultPage} from "./model.mjs";
import {articlesRoute,validDate} from "./article.mjs";
import {renderPage} from "./render.mjs";
import {serveMedia} from "./media.mjs";
const JS=`(()=>{${INTERACTION_SCRIPT} wireCanvasInteractions(document);let last="";function visit(){if(document.visibilityState==="hidden")return;const path=location.pathname;if(last===path)return;last=path;fetch("/_ss/visit",{method:"POST",credentials:"omit",keepalive:true,cache:"no-store"}).catch(()=>{})}for(const method of ["pushState","replaceState"]){const original=history[method];history[method]=function(...args){const result=original.apply(this,args);queueMicrotask(visit);return result}}addEventListener("popstate",visit);document.addEventListener("visibilitychange",visit);visit();if("IntersectionObserver" in window){const o=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){e.target.classList.add("motion-visible");o.unobserve(e.target)}},{threshold:0.15});document.querySelectorAll('.free-node[data-trigger="scroll"]').forEach(el=>o.observe(el))}})();`;
const common={"X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin"};
const htmlHeaders={...common,"Content-Type":"text/html; charset=utf-8","Cache-Control":"public, max-age=60","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
const empty=(status=204)=>new Response(null,{status,headers:{...common,"Cache-Control":"no-store"}});
export async function recordVisit(db,request){
 if(!shouldCount(request)||Number(request.headers.get("Content-Length")||0)!==0)return false;
 // One aggregate row/day; no IP, cookie, UA or URL saved. Ignore over-cap writes.
 const day=new Date().toISOString().slice(0,10);
 await db.prepare("INSERT INTO cms_pageviews_daily(day,views) SELECT ?,1 WHERE EXISTS(SELECT 1 FROM cms_builder_settings WHERE singleton=1 AND analytics_enabled=1) ON CONFLICT(day) DO UPDATE SET views=views+1 WHERE views<20000").bind(day).run();
 return true;
}
const WEB="https://www.solusi-sertifikat.com";
function publicPath(page,slug,homeSlug){
 if(slug&&slug===homeSlug)return "/";
 const route=legacyRoute(page?.route);
 return route?route+"/":validSlug(slug)?"/halaman/"+slug+"/":"/";
}
export async function builderSitemap(request,env){
 // Preserve the established static sitemap. Never inspect or expose drafts.
 const requestHeaders=new Headers(request.headers);
 for(const header of ["if-none-match","if-modified-since","range"])requestHeaders.delete(header);
 const get=await env.ASSETS.fetch(new Request(request.url,{method:"GET",headers:requestHeaders}));
 if(!get.ok||!env.CMS_DB)return request.method==="HEAD"?new Response(null,get):get;
 const original=await get.text(),fallback=()=>new Response(request.method==="HEAD"?null:original,get);
 if(!/<\/urlset>\s*$/.test(original))return fallback();
 try{
  const site=await env.CMS_DB.prepare("SELECT published_json FROM cms_builder_items WHERE key='site' AND published_json IS NOT NULL").first();
  const home=site?JSON.parse(site.published_json).homeSlug:"";
  const rows=await env.CMS_DB.prepare("SELECT key, json_extract(published_json,'$.route') AS route FROM cms_builder_items WHERE kind='page' AND published_json IS NOT NULL LIMIT 100").all();
  const existing=new Set([...original.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1].replace(/\/$/,"")));
  const additions=[];
  for(const row of rows.results){
   const slug=row.key?.slice(5);if(!validSlug(slug))continue;
   const url=WEB+publicPath({route:row.route},slug,home);
   if(existing.has(url.replace(/\/$/,"")))continue;
   existing.add(url.replace(/\/$/,""));additions.push("<url><loc>"+esc(url)+"</loc></url>");
  }
  const result=new Response(request.method==="HEAD"?null:original.replace(/<\/urlset>\s*$/,additions.join("")+"</urlset>"),get);
  result.headers.delete("Content-Length");result.headers.delete("Content-Encoding");result.headers.delete("ETag");result.headers.delete("Last-Modified");result.headers.set("Content-Type","application/xml; charset=utf-8");result.headers.set("Cache-Control","public, max-age=60");
  return result;
 }catch{return fallback()}
}
const EXT={"image/jpeg":"jpg","image/jpg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif","image/bmp":"bmp"};
async function dynamicNews(request,env,url){
 const db=env.CMS_DB;
 const newer=(await db.prepare("SELECT json_extract(published_json,'$.route') route,json_extract(published_json,'$.title') title,json_extract(published_json,'$.description') description,json_extract(published_json,'$.hero.image') image,json_extract(published_json,'$.article.category') category,json_extract(published_json,'$.article.date') date,updated_at FROM cms_builder_items WHERE kind='page' AND published_json IS NOT NULL AND json_extract(published_json,'$.route') LIKE '/berita/%' ORDER BY updated_at DESC LIMIT 100").all()).results.filter(x=>articlesRoute(x.route));
 if(!newer.length)return null; // Do not change the established public listing until a CMS article is published.
 const old=(await db.prepare("SELECT COALESCE(json_extract(published_json,'$.slug.current'),json_extract(published_json,'$.slug')) slug,json_extract(published_json,'$.title') title,json_extract(published_json,'$.excerpt') description,json_extract(published_json,'$.category') category,json_extract(published_json,'$.publishedAt') date,json_extract(published_json,'$.mainImage.asset._ref') asset FROM cms_documents WHERE type='post' AND published_json IS NOT NULL LIMIT 100").all()).results;
 const assets=(await db.prepare("SELECT id,mime FROM cms_assets WHERE state='ready' AND mime LIKE 'image/%' LIMIT 250").all()).results;
 const media=new Map(assets.filter(x=>EXT[x.mime]).map(x=>[x.id,safeImage("/migrated-media/"+x.id+"."+EXT[x.mime])]));
 const items=new Map();
 for(const p of old)if(validSlug(p.slug))items.set("/berita/"+p.slug,{route:"/berita/"+p.slug,title:p.title||p.slug,description:p.description||"",category:p.category||"",date:String(p.date||"").slice(0,10),image:media.get(p.asset)||""});
 for(const p of newer){const old=items.get(p.route);items.set(p.route,{route:p.route,title:p.title||old?.title||p.route,description:p.description||old?.description||"",category:p.category||old?.category||"",date:validDate(p.date)?p.date:old?.date||new Date(p.updated_at).toISOString().slice(0,10),image:safeImage(p.image)||old?.image||""})}
 const q=(url.searchParams.get("q")||"").trim().slice(0,120),needle=q.toLowerCase();
 const all=[...items.values()].sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(a.title).localeCompare(String(b.title))).filter(x=>!needle||[x.title,x.description,x.category].some(v=>String(v).toLowerCase().includes(needle)));
 const s=await db.prepare("SELECT published_json FROM cms_builder_items WHERE key='site' AND published_json IS NOT NULL").first(),site=s?JSON.parse(s.published_json):defaultSite();
 const page={...defaultPage(),title:"Berita & Artikel",description:"Informasi terbaru seputar regulasi, sertifikasi, dan dunia konstruksi."};
 const body=request.method==="HEAD"?null:renderPage(page,site,{canonical:WEB+"/berita/",newsList:all,query:q});
 return new Response(body,{headers:{...htmlHeaders,"Content-Security-Policy":htmlHeaders["Content-Security-Policy"].replace("form-action 'none'","form-action 'self'"),"Cache-Control":"public, max-age=0, must-revalidate"}});
}
export default {async fetch(request,env){
 const url=new URL(request.url),path=url.pathname;
 if(path.startsWith("/cms-media/")){try{return await serveMedia(request,env)}catch{return empty(503)}}
 if(path==="/_ss/design"&&request.method==="GET"){
  try{const s=await env.CMS_DB.prepare("SELECT published_json FROM cms_builder_items WHERE key='site' AND published_json IS NOT NULL").first();
   const rows=await env.CMS_DB.prepare("SELECT json_extract(published_json,'$.route') AS route FROM cms_builder_items WHERE kind='page' AND published_json IS NOT NULL AND json_extract(published_json,'$.route')<>'' LIMIT 100").all();
   const routes=rows.results.map(x=>legacyRoute(x.route)).filter(Boolean);if(routes.some(articlesRoute)&&!routes.includes("/berita"))routes.push("/berita");
   return Response.json({site:s?JSON.parse(s.published_json):null,routes},{headers:{...common,"Cache-Control":"public, max-age=30"}});
  }catch{return empty(503)}
 }
 if(path==="/_ss/visit.js"&&request.method==="GET")return new Response(JS,{headers:{...common,"Content-Type":"application/javascript; charset=utf-8","Cache-Control":"public, max-age=3600"}});
 if(path==="/_ss/visit"){
  if(request.method!=="POST")return empty(405);
  if(!env.CMS_DB||!shouldCount(request))return empty(403);
  try{await recordVisit(env.CMS_DB,request)}catch{} // Analytics must never break website.
  return empty();
 }
 if(path.startsWith("/_ss/"))return empty(404);
 if(path==="/sitemap.xml"&&["GET","HEAD"].includes(request.method))return builderSitemap(request,env);
 if(request.method!=="GET"&&request.method!=="HEAD")return env.ASSETS.fetch(request);
 const home=path==="/",match=path.match(/^\/halaman\/([a-z0-9-]+)\/?$/),route=legacyRoute(path);
 if(!home&&!match&&!route)return env.ASSETS.fetch(request);
 if(route&&(url.searchParams.has("_rsc")||request.headers.get("RSC")==="1"))return env.ASSETS.fetch(request);
 if(!env.CMS_DB)return home||route?env.ASSETS.fetch(request):empty(503);
 try{
  let alias=null;if(route){alias=await env.CMS_DB.prepare("SELECT key,published_json FROM cms_builder_items WHERE kind='page' AND published_json IS NOT NULL AND json_extract(published_json,'$.route')=?").bind(route).first();if(!alias){if(route==="/berita"){const news=await dynamicNews(request,env,url);if(news)return news}return env.ASSETS.fetch(request);}}
  const row=await env.CMS_DB.prepare("SELECT published_json FROM cms_builder_items WHERE key='site' AND published_json IS NOT NULL").first();
  const site=row?JSON.parse(row.published_json):defaultSite(),key=pageKey(home?site.homeSlug:match?.[1]);
  if(!key&&!alias)return home||route?env.ASSETS.fetch(request):empty(404);
  const p=alias||await env.CMS_DB.prepare("SELECT published_json FROM cms_builder_items WHERE key=? AND published_json IS NOT NULL").bind(key).first();
  if(!p)return home?env.ASSETS.fetch(request):empty(404);
  const page=JSON.parse(p.published_json),slug=alias?.key?.slice(5)||key?.slice(5);
  const canonical=WEB+(home?"/":publicPath(page,slug,site.homeSlug));
  return new Response(request.method==="HEAD"?null:renderPage(page,site,{home,canonical,news:await canvasNews(env.CMS_DB,page,site)}),{headers:htmlHeaders});
 }catch{return home||route?env.ASSETS.fetch(request):empty(503)}
}};
