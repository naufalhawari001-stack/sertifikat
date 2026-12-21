import {defaultSite,pageKey,shouldCount,legacyRoute} from "./model.mjs";
import {renderPage} from "./render.mjs";
import {serveMedia} from "./media.mjs";
const JS=`(()=>{let last="";function visit(){if(document.visibilityState==="hidden")return;const path=location.pathname;if(last===path)return;last=path;fetch("/_ss/visit",{method:"POST",credentials:"omit",keepalive:true,cache:"no-store"}).catch(()=>{})}for(const method of ["pushState","replaceState"]){const original=history[method];history[method]=function(...args){const result=original.apply(this,args);queueMicrotask(visit);return result}}addEventListener("popstate",visit);document.addEventListener("visibilitychange",visit);visit()})();`;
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
export default {async fetch(request,env){
 const url=new URL(request.url),path=url.pathname;
 if(path.startsWith("/cms-media/")){try{return await serveMedia(request,env)}catch{return empty(503)}}
 if(path==="/_ss/design"&&request.method==="GET"){
  try{const s=await env.CMS_DB.prepare("SELECT published_json FROM cms_builder_items WHERE key='site' AND published_json IS NOT NULL").first();
   const rows=await env.CMS_DB.prepare("SELECT json_extract(published_json,'$.route') AS route FROM cms_builder_items WHERE kind='page' AND published_json IS NOT NULL AND json_extract(published_json,'$.route')<>'' LIMIT 100").all();
   return Response.json({site:s?JSON.parse(s.published_json):null,routes:rows.results.map(x=>legacyRoute(x.route)).filter(Boolean)},{headers:{...common,"Cache-Control":"public, max-age=30"}});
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
 if(request.method!=="GET"&&request.method!=="HEAD")return env.ASSETS.fetch(request);
 const home=path==="/",match=path.match(/^\/halaman\/([a-z0-9-]+)\/?$/),route=legacyRoute(path);
 if(!home&&!match&&!route)return env.ASSETS.fetch(request);
 if(route&&(url.searchParams.has("_rsc")||request.headers.get("RSC")==="1"))return env.ASSETS.fetch(request);
 if(!env.CMS_DB)return home||route?env.ASSETS.fetch(request):empty(503);
 try{
  let alias=null;if(route){alias=await env.CMS_DB.prepare("SELECT published_json FROM cms_builder_items WHERE kind='page' AND published_json IS NOT NULL AND json_extract(published_json,'$.route')=?").bind(route).first();if(!alias)return env.ASSETS.fetch(request);}
  const row=await env.CMS_DB.prepare("SELECT published_json FROM cms_builder_items WHERE key='site' AND published_json IS NOT NULL").first();
  const site=row?JSON.parse(row.published_json):defaultSite(),key=pageKey(home?site.homeSlug:match?.[1]);
  if(!key&&!alias)return home||route?env.ASSETS.fetch(request):empty(404);
  const p=alias||await env.CMS_DB.prepare("SELECT published_json FROM cms_builder_items WHERE key=? AND published_json IS NOT NULL").bind(key).first();
  if(!p)return home?env.ASSETS.fetch(request):empty(404);
  return new Response(request.method==="HEAD"?null:renderPage(JSON.parse(p.published_json),site,{home}),{headers:htmlHeaders});
 }catch{return home||route?env.ASSETS.fetch(request):empty(503)}
}};
