import {estimateUnique} from "../builder/analytics-collector.mjs";
const headers={"Cache-Control":"public, max-age=120, s-maxage=120","X-Robots-Tag":"noindex","X-Content-Type-Options":"nosniff"};
const endpoint="https://www.solusi-sertifikat.com/_ss/footer-stats";
export async function footerStats(env,clock=new Date()){
 // Only aggregate, bounded, opt-in data; no geography, identifiers or raw events.
 const day=clock.toISOString().slice(0,10),month=day.slice(0,7)+"-01";
 const row=await env.CMS_DB.prepare("SELECT COALESCE(SUM(views),0) total, COALESCE(SUM(CASE WHEN day=? THEN views ELSE 0 END),0) today, COALESCE(SUM(CASE WHEN day BETWEEN ? AND ? THEN views ELSE 0 END),0) month FROM cms_pageviews_daily WHERE day<=?").bind(day,month,day,day).first();
 const uniques=(await env.CMS_DB.prepare("SELECT bucket,rank FROM cms_analytics_unique WHERE day=?").bind(day).all()).results;
 const setting=await env.CMS_DB.prepare("SELECT analytics_enabled FROM cms_builder_settings WHERE singleton=1").first();
 return {today:Number(row?.today||0),month:Number(row?.month||0),total:Number(row?.total||0),uniqueToday:uniques.length?estimateUnique(uniques):0,recording:setting?.analytics_enabled===1,day};
}
export async function publicStats(request,env){
 if(request.method!=="GET")return new Response(null,{status:405,headers:{"Cache-Control":"no-store"}});
 // Cache by canonical path, never visitor headers/query or identity.
 const cache=globalThis.caches?.default,key=new Request(endpoint);
 try{
  if(cache){const saved=await cache.match(key);if(saved)return saved}
  if(!env.CMS_DB)throw Error("Database unavailable");
  const out=Response.json(await footerStats(env),{headers});
  if(cache)try{await cache.put(key,out.clone())}catch{}
  return out;
 }catch{return new Response(null,{status:503,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}})}
}
export const FOOTER_CSS=`
.ss-footer-stats{box-sizing:border-box;width:min(calc(100% - 32px),1120px);margin:20px auto 12px;padding:18px 20px;border:1px solid #c7d3e0;border-radius:12px;background:#f7fafc;color:#1b3049;font:14px/1.5 system-ui,sans-serif;text-align:left}
.ss-footer-stats *{box-sizing:border-box}.ss-footer-stats h2{font:700 16px/1.4 system-ui,sans-serif;color:#1b3049;margin:0 0 12px;letter-spacing:normal}.ss-footer-stats dl{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0}.ss-footer-stats dl>div{min-width:0;background:#fff;border:1px solid #dae2eb;border-radius:8px;padding:11px 13px}.ss-footer-stats dt{color:#52667d;font-size:12px;font-weight:600}.ss-footer-stats dd{color:#154d6b;font-size:clamp(20px,3vw,30px);line-height:1.25;font-weight:780;margin:5px 0 0;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.ss-footer-stats p{color:#52667d;font-size:11px;margin:10px 0 0;line-height:1.55}
@media(max-width:650px){.ss-footer-stats{padding:14px;width:calc(100% - 24px)}.ss-footer-stats dl{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;
export const FOOTER_JS=String.raw`(()=>{"use strict";if(location.hostname!=="www.solusi-sertifikat.com")return;const mount=()=>{if(document.querySelector("[data-ss-footer-stats]"))return;const footer=document.querySelector("footer");if(!footer)return;const box=document.createElement("section");box.className="ss-footer-stats";box.dataset.ssFooterStats="";box.setAttribute("aria-labelledby","ss-footer-stat-title");
 box.innerHTML='<h2 id="ss-footer-stat-title">Statistik pengunjung</h2><dl><div><dt>Tayangan hari ini</dt><dd data-stat="today">—</dd></div><div><dt>Tayangan bulan ini</dt><dd data-stat="month">—</dd></div><div><dt>Total tayangan</dt><dd data-stat="total">—</dd></div><div><dt>Pengunjung unik hari ini</dt><dd data-stat="uniqueToday">—</dd></div></dl><p data-stat-note>Memuat statistik publik…</p>';
 footer.append(box);
 let busy=false,done=false;const formatter=new Intl.NumberFormat("id-ID");
 async function refresh(){if(busy||done||!box.isConnected)return;busy=true;try{const r=await fetch("/_ss/footer-stats",{credentials:"omit"});if(!r.ok)throw Error();const d=await r.json();for(const key of ["today","month","total","uniqueToday"]){if(!Number.isSafeInteger(d[key])||d[key]<0)throw Error();box.querySelector('[data-stat="'+key+'"]').textContent=formatter.format(d[key]);}box.querySelector("[data-stat-note]").textContent="Data agregat · UTC · Pengunjung unik adalah estimasi browser yang mengizinkan ID anonim."+(d.recording?"":" Pencatatan sedang dijeda.");done=true;}catch{box.querySelector("[data-stat-note]").textContent="Statistik belum tersedia.";done=true;}finally{busy=false}}
 if("IntersectionObserver" in window){const observer=new IntersectionObserver(items=>{if(items.some(x=>x.isIntersecting)){observer.disconnect();refresh();}},{rootMargin:"300px"});observer.observe(box)}else refresh();
 };const start=()=>{setTimeout(()=>{mount();const observer=new MutationObserver(()=>{if(!document.querySelector("[data-ss-footer-stats]"))mount()});observer.observe(document.body,{childList:true,subtree:true});},500);};if(document.readyState==="complete")start();else window.addEventListener("load",start,{once:true});})()`;
