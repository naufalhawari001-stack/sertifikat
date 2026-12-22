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
.ss-footer-stats{box-sizing:border-box;min-width:0;width:100%;text-align:left;color:inherit;font-family:inherit}
.ss-footer-stats *{box-sizing:border-box}
.ss-footer-stats h4{color:inherit;font-size:1.125rem;line-height:1.5rem;font-weight:700;margin:0 0 1.5rem;overflow-wrap:break-word}
footer [data-ss-stats-slot] .ss-footer-stats h4,footer .ss-footer-stats--column h4{color:#fff}
.ss-footer-stats dl{margin:0;padding:0;font-size:.875rem;line-height:1.25rem}
.ss-footer-stats dl>div{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;column-gap:6px;row-gap:0;margin:0 0 .75rem}
.ss-footer-stats dt{min-width:0;flex:1 1 90px;font-weight:400;overflow-wrap:break-word}
.ss-footer-stats dd{margin:0;font-size:inherit;font-weight:600;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;min-width:0}
.ss-footer-stats p{font-size:.6875rem;line-height:1rem;margin:.5rem 0 0;opacity:.85}
.ss-footer-stats--standalone{width:min(100%,15rem);margin:1.25rem 0 0}
@media(max-width:639px){.ss-footer-stats h4{margin-bottom:1rem}}
`;
export const FOOTER_JS=String.raw`(()=>{"use strict";if(location.hostname!=="www.solusi-sertifikat.com")return;const mount=()=>{if(document.querySelector("[data-ss-footer-stats]"))return;const footer=document.querySelector("footer");if(!footer)return;const box=document.createElement("section");box.className="ss-footer-stats";box.dataset.ssFooterStats="";box.setAttribute("aria-labelledby","ss-footer-stat-title");
 box.innerHTML='<h4 id="ss-footer-stat-title">Statistik Pengunjung</h4><dl><div><dt>Tayangan hari ini</dt><dd data-stat="today">—</dd></div><div><dt>Tayangan bulan ini</dt><dd data-stat="month">—</dd></div><div><dt>Total tayangan</dt><dd data-stat="total">—</dd></div><div><dt>Unik hari ini</dt><dd data-stat="uniqueToday">—</dd></div></dl><p data-stat-note>Memuat statistik publik…</p>';
 // The existing footer has a dedicated fifth column immediately after Hubungi.
 const slot=footer.querySelector("[data-ss-stats-slot]");
 if(slot){slot.append(box);}
 else{
  const heading=[...footer.querySelectorAll("h2,h3,h4,h5")].find(h=>h.textContent.trim().toLowerCase()==="hubungi");
  const contact=heading?.parentElement,next=contact?.nextElementSibling;
  if(contact&&next&&!next.textContent.trim()&&!next.children.length){box.classList.add("ss-footer-stats--column");next.append(box);}
  else if(contact){box.classList.add("ss-footer-stats--column");contact.after(box);}
  else{box.classList.add("ss-footer-stats--standalone");(footer.querySelector(":scope > .wrap")||footer).append(box);}
 }
 let busy=false,done=false;const formatter=new Intl.NumberFormat("id-ID");
 async function refresh(){if(busy||done||!box.isConnected)return;busy=true;try{const r=await fetch("/_ss/footer-stats",{credentials:"omit"});if(!r.ok)throw Error();const d=await r.json();for(const key of ["today","month","total","uniqueToday"]){if(!Number.isSafeInteger(d[key])||d[key]<0)throw Error();box.querySelector('[data-stat="'+key+'"]').textContent=formatter.format(d[key]);}box.querySelector("[data-stat-note]").textContent="UTC · Unik: estimasi browser dengan ID anonim."+(d.recording?"":" Pencatatan sedang dijeda.");done=true;}catch{box.querySelector("[data-stat-note]").textContent="Statistik belum tersedia.";done=true;}finally{busy=false}}
 if("IntersectionObserver" in window){const observer=new IntersectionObserver(items=>{if(items.some(x=>x.isIntersecting)){observer.disconnect();refresh();}},{rootMargin:"300px"});observer.observe(box)}else refresh();
 };const start=()=>{setTimeout(()=>{mount();const observer=new MutationObserver(()=>{if(!document.querySelector("[data-ss-footer-stats]"))mount()});observer.observe(document.body,{childList:true,subtree:true});},500);};if(document.readyState==="complete")start();else window.addEventListener("load",start,{once:true});})()`;
