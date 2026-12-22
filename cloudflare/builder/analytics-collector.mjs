import {shouldCount,legacyRoute,validSlug,pageKey} from "./model.mjs";
const BASE="INSERT INTO cms_pageviews_daily(day,views) SELECT ?,1 WHERE EXISTS(SELECT 1 FROM cms_builder_settings WHERE singleton=1 AND analytics_enabled=1) ON CONFLICT(day) DO UPDATE SET views=views+1 WHERE views<20000";
const SOURCES=["Direct","Internal","Google","Bing","DuckDuckGo","Yahoo","Facebook","Instagram","TikTok","LinkedIn","YouTube","X","WhatsApp","Other referral","Other campaign"];
// Literal browser source, never Function.toString(): esbuild keepNames can inject out-of-scope helpers.
export const SOURCE_CLASSIFIER=String.raw`function classifySource(referrer,source,host){
 // Never transmit referrer URLs or arbitrary query parameters.
 const alias={google:"Google",bing:"Bing",duckduckgo:"DuckDuckGo",yahoo:"Yahoo",facebook:"Facebook",fb:"Facebook",instagram:"Instagram",ig:"Instagram",tiktok:"TikTok",linkedin:"LinkedIn",youtube:"YouTube",twitter:"X",x:"X",whatsapp:"WhatsApp",wa:"WhatsApp"};
 if(source){const key=String(source).toLowerCase();return Object.hasOwn(alias,key)?alias[key]:"Other campaign"}
 let h="";try{h=new URL(referrer).hostname.toLowerCase()}catch{return "Direct"}
 if(!h)return "Direct";
 if(h===host||h==="solusi-sertifikat.com"||h==="www.solusi-sertifikat.com")return "Internal";
 const match=d=>h===d||h.endsWith("."+d);
 if(/(^|\.)google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(h))return "Google";
 for(const [d,label] of [["bing.com","Bing"],["duckduckgo.com","DuckDuckGo"],["yahoo.com","Yahoo"],["facebook.com","Facebook"],["fb.com","Facebook"],["instagram.com","Instagram"],["tiktok.com","TikTok"],["linkedin.com","LinkedIn"],["youtube.com","YouTube"],["youtu.be","YouTube"],["twitter.com","X"],["x.com","X"],["t.co","X"],["whatsapp.com","WhatsApp"],["wa.me","WhatsApp"]])if(match(d))return label;
 return "Other referral";
}`;
export function deviceType(ua){
 if(!ua)return "Unknown";
 if(/ipad|tablet|kindle|silk|android(?!.*mobile)/i.test(ua))return "Tablet";
 if(/mobile|iphone|ipod|android|windows phone/i.test(ua))return "Mobile";
 return /windows|macintosh|linux|cros/i.test(ua)?"Desktop":"Unknown";
}
const REGIONS=["Aceh","Bali","Banten","Bengkulu","DI Yogyakarta","DKI Jakarta","Gorontalo","Jambi","Jawa Barat","Jawa Tengah","Jawa Timur","Kalimantan Barat","Kalimantan Selatan","Kalimantan Tengah","Kalimantan Timur","Kalimantan Utara","Kepulauan Bangka Belitung","Kepulauan Riau","Lampung","Maluku","Maluku Utara","Nusa Tenggara Barat","Nusa Tenggara Timur","Papua","Papua Barat","Papua Barat Daya","Papua Pegunungan","Papua Selatan","Papua Tengah","Riau","Sulawesi Barat","Sulawesi Selatan","Sulawesi Tengah","Sulawesi Tenggara","Sulawesi Utara","Sumatera Barat","Sumatera Selatan","Sumatera Utara"];
const REGION_ALIASES={"central java":"Jawa Tengah","east java":"Jawa Timur","west java":"Jawa Barat","jakarta":"DKI Jakarta","jakarta special capital region":"DKI Jakarta","yogyakarta":"DI Yogyakarta","special region of yogyakarta":"DI Yogyakarta","north sumatra":"Sumatera Utara","south sumatra":"Sumatera Selatan","west sumatra":"Sumatera Barat","bangka belitung islands":"Kepulauan Bangka Belitung","riau islands":"Kepulauan Riau","west nusa tenggara":"Nusa Tenggara Barat","east nusa tenggara":"Nusa Tenggara Timur","north maluku":"Maluku Utara","west papua":"Papua Barat","southwest papua":"Papua Barat Daya","highland papua":"Papua Pegunungan","south papua":"Papua Selatan","central papua":"Papua Tengah"};
for(const [en,id] of [["kalimantan","Kalimantan"],["sulawesi","Sulawesi"]])for(const [direction,indo] of [["north","Utara"],["south","Selatan"],["east","Timur"],["west","Barat"],["central","Tengah"],["southeast","Tenggara"]])if(REGIONS.includes(id+" "+indo))REGION_ALIASES[direction+" "+en]=id+" "+indo;
export function geography(cf={}){
 const country=/^[A-Z]{2}$/.test(cf.country||"")&&!["XX","T1"].includes(cf.country)?cf.country:"Unknown";
 const r=String(cf.region||"").toLowerCase().trim();
 return {country,region:country==="ID"?(REGIONS.find(x=>x.toLowerCase()===r)||(Object.hasOwn(REGION_ALIASES,r)?REGION_ALIASES[r]:"Unknown")):null};
}
export function canonicalPath(path){
 if(typeof path!=="string"||path.length>180||path.trim()!==path||/[?#%\\]/.test(path))return null;
 if(path==="/")return "/";
 if(path==="/pendaftaran"||path==="/pendaftaran/")return "/pendaftaran/";
 const route=legacyRoute(path);if(route)return route+"/";
 const m=path.match(/^\/halaman\/([a-z0-9-]+)\/?$/);return m&&validSlug(m[1])?"/halaman/"+m[1]+"/":null;
}
async function isPublished(db,assets,request,path){
 if(path==="/"||path==="/pendaftaran/")return true;
 if(path.startsWith("/halaman/"))return !!await db.prepare("SELECT 1 FROM cms_builder_items WHERE key=? AND published_json IS NOT NULL").bind(pageKey(path.split("/")[2])).first();
 if(assets){const r=await assets.fetch(new Request(new URL(path,request.url),{method:"HEAD"}));if(r.ok&&r.headers.get("Content-Type")?.includes("text/html"))return true}
 return !!await db.prepare("SELECT 1 FROM cms_builder_items WHERE kind='page' AND published_json IS NOT NULL AND json_extract(published_json,'$.route')=? LIMIT 1").bind(path.slice(0,-1)).first();
}
// Sparse daily HyperLogLog: only bucket and maximum rank survive ingestion.
export async function visitorRegister(id){
 const h=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(id)));
 const bucket=(h[0]<<2)|(h[1]>>6);let rank=1;
 for(let i=10;i<256;i++,rank++)if(h[i>>3]&(1<<(7-(i&7))))break;
 return {bucket,rank};
}
export function estimateUnique(rows){
 const m=1024;let missing=m,inv=m;
 for(const r of rows){missing--;inv+=2**(-Number(r.rank))-1}
 const raw=(0.7213/(1+1.079/m))*m*m/inv;
 return Math.round(raw<=2.5*m&&missing>0?m*Math.log(m/missing):raw);
}
async function smallJSON(request){
 if(!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")||Number(request.headers.get("Content-Length")||0)>1024)return null;
 const reader=request.body?.getReader();if(!reader)return null;
 let bytes=0;const decoder=new TextDecoder();let s="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>1024){await reader.cancel();return null}s+=decoder.decode(value,{stream:true})}return JSON.parse(s+decoder.decode())}catch{return null}
}
export async function recordVisit(db,request,assets=null,clock=new Date()){
 if(!shouldCount(request)||request.headers.get("DNT")==="1"||request.headers.get("Sec-GPC")==="1")return false;
 const day=clock.toISOString().slice(0,10);
 // Older cached scripts still count plain pageviews.
 if(!request.body&&Number(request.headers.get("Content-Length")||0)===0){await db.prepare(BASE).bind(day).run();return true}
 const body=await smallJSON(request);
 if(!body||typeof body!=="object"||Object.keys(body).some(k=>!["path","source","visitor"].includes(k))||!SOURCES.includes(body.source)||("visitor" in body&&!/^[a-f0-9]{32}$/.test(body.visitor||"")))return false;
 const path=canonicalPath(body.path);
 if(!path||!await isPublished(db,assets,request,path))return false;
 const {country,region}=geography(request.cf);
 const id=typeof body.visitor==="string"?body.visitor:null;
 const register=id?await visitorRegister(id):null;
 const dimensions=[["page",path,id?1:0],["source",body.source,0],["country",country,0],["device",deviceType(request.headers.get("User-Agent")),0],...(region?[["region",region,0]]:[])];
 const detail=db.prepare("WITH d(dimension,value,identified) AS (VALUES "+dimensions.map(()=>"(?,?,?)").join(",")+") INSERT INTO cms_analytics_dimensions(day,dimension,value,views,identified) SELECT ?,dimension,value,1,identified FROM d WHERE changes()=1 AND (SELECT views FROM cms_pageviews_daily WHERE day=?)<=5000 ON CONFLICT(day,dimension,value) DO UPDATE SET views=views+1,identified=identified+excluded.identified").bind(...dimensions.flat(),day,day);
 const batch=[db.prepare(BASE).bind(day),detail];
 if(register)batch.push(db.prepare("INSERT INTO cms_analytics_unique(day,bucket,rank) SELECT ?,?,? WHERE changes()>0 ON CONFLICT(day,bucket) DO UPDATE SET rank=MAX(rank,excluded.rank)").bind(day,register.bucket,register.rank));
 await db.batch(batch);
 return true;
}
// A separate heartbeat does not increment pageviews. The global daily budget and
// ring slots bound writes/storage, even if a client misbehaves.
export async function recordLive(db,request,clock=new Date()){
 if(!shouldCount(request)||request.headers.get("DNT")==="1"||request.headers.get("Sec-GPC")==="1")return false;
 const body=await smallJSON(request);
 if(!body||typeof body!=="object"||Object.keys(body).length!==1||typeof body.visitor!=="string"||!(/^[a-f0-9]{32}$/).test(body.visitor))return false;
 const day=clock.toISOString().slice(0,10),minute=Math.floor(clock.getTime()/60000),slot=minute%30;
 const {bucket,rank}=await visitorRegister(body.visitor);
 await db.batch([
  db.prepare("INSERT INTO cms_analytics_live_budget(singleton,day,events) SELECT 1,?,1 WHERE EXISTS(SELECT 1 FROM cms_builder_settings WHERE singleton=1 AND analytics_enabled=1) ON CONFLICT(singleton) DO UPDATE SET day=excluded.day,events=CASE WHEN day=excluded.day THEN events+1 ELSE 1 END WHERE day<excluded.day OR (day=excluded.day AND events<4000)").bind(day),
  db.prepare("INSERT INTO cms_analytics_live(slot,bucket,minute,rank) SELECT ?,?,?,? WHERE changes()=1 ON CONFLICT(slot,bucket) DO UPDATE SET minute=excluded.minute,rank=CASE WHEN minute=excluded.minute THEN MAX(rank,excluded.rank) ELSE excluded.rank END WHERE excluded.minute>=minute").bind(slot,bucket,minute,rank)
 ]);
 return true;
}
// Keep client code as literal source so the Worker bundler cannot inject private helpers into it.
export const VISIT_SCRIPT="(()=>{"+SOURCE_CLASSIFIER+";\n"+String.raw`(function browserTracking(classifySource){
 if(location.hostname!=="www.solusi-sertifikat.com"||navigator.globalPrivacyControl===true||navigator.doNotTrack==="1")return;
 const prefKey="ss-analytics-pref-v1",idKey="ss-analytics-id-v1",ttl=90*86400000;
 let pref="";try{pref=localStorage.getItem(prefKey)||""}catch{}
 let panel,settings,last="",lastActivity=Date.now(),lastSent=0;
 const liveKey="ss-analytics-live-tick-v1";
 function token(){
  if(pref!=="allow")return null;
  try{let saved=JSON.parse(localStorage.getItem(idKey)||"null");if(!saved||!(/^[a-f0-9]{32}$/).test(saved.id)||saved.expires<Date.now()){saved={id:Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join(""),expires:Date.now()+ttl};localStorage.setItem(idKey,JSON.stringify(saved))}return saved.id}catch{return null}
 }
 function choose(value){
  pref=value;try{localStorage.setItem(prefKey,value);if(value!=="allow"){localStorage.removeItem(idKey);localStorage.removeItem(liveKey)}}catch{}
  panel.hidden=true;settings.hidden=false;settings.focus();
  if(pref==="allow"){lastActivity=Date.now();heartbeat()}
 }
 function mount(){
  const style=document.createElement("style");style.textContent="#ss-stat-choices,#ss-stat-settings{font:14px/1.5 system-ui,sans-serif;position:fixed;z-index:9000;color:#172943}#ss-stat-choices[hidden],#ss-stat-settings[hidden]{display:none!important}#ss-stat-choices{left:16px;bottom:16px;width:min(360px,calc(100vw - 32px));box-sizing:border-box;border:1px solid #dbe3ed;border-radius:14px;padding:16px;background:#fff;box-shadow:0 6px 30px #17294325}#ss-stat-choices p{margin:6px 0 12px;color:#52647a;font-size:13px}#ss-stat-choices button,#ss-stat-settings{border:1px solid #d8e2ee;background:white;border-radius:8px;padding:8px 10px;font:600 12px system-ui;cursor:pointer}#ss-stat-choices button{margin:3px 4px 3px 0;color:#263e5b}#ss-stat-choices button:first-of-type{background:#2463ce;color:white;border-color:#2463ce}#ss-stat-settings{left:10px;bottom:10px;color:#52647a;background:#fff;box-shadow:0 2px 8px #17294315}";
  document.head.append(style);
  panel=document.createElement("aside");panel.id="ss-stat-choices";panel.setAttribute("aria-label","Preferensi statistik");panel.innerHTML='<strong>Statistik & privasi</strong><p>Kami mengukur tayangan, halaman, sumber, perangkat dan lokasi perkiraan. ID browser acak opsional membantu memperkirakan pengunjung unik dan aktivitas realtime; berlaku 90 hari. IP dan ID mentah tidak disimpan.</p><button type="button">Izinkan ID anonim</button><button type="button">Tanpa ID</button><button type="button">Tolak semua</button>';
  ["allow","aggregate","off"].forEach((v,i)=>panel.querySelectorAll("button")[i].addEventListener("click",()=>choose(v)));
  settings=document.createElement("button");settings.id="ss-stat-settings";settings.type="button";settings.textContent="Pengaturan statistik";settings.addEventListener("click",()=>{panel.hidden=false;settings.hidden=true;panel.querySelector("button").focus()});
  panel.hidden=!!pref;settings.hidden=!pref;document.body.append(panel,settings);
 }
 function heartbeat(){
  if(pref!=="allow"||document.visibilityState==="hidden"||Date.now()-lastActivity>300000)return;
  const now=Date.now();if(now-lastSent<120000)return;let previous=lastSent;try{previous=Math.max(previous,Number(localStorage.getItem(liveKey)||0))}catch{}
  if(now-previous<120000){lastSent=previous;return;}
  const visitor=token();if(!visitor)return;
  lastSent=now;try{localStorage.setItem(liveKey,String(now))}catch{}
  fetch("/_ss/live",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({visitor}),credentials:"omit",keepalive:true,cache:"no-store"}).catch(()=>{});
 }
 function activity(){lastActivity=Date.now();heartbeat()}
 function visit(){
  if(document.visibilityState==="hidden"||pref==="off")return;
  const path=location.pathname;if(last===path)return;const internal=!!last;last=path;
  const source=internal?"Internal":classifySource(document.referrer,new URL(location.href).searchParams.get("utm_source"),location.hostname);
  const data={path,source},id=token();if(id)data.visitor=id;
  fetch("/_ss/visit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),credentials:"omit",keepalive:true,cache:"no-store"}).catch(()=>{});
 }
 mount();
 // A preference change in another tab takes effect here, too.
 addEventListener("storage",e=>{if(e.key===prefKey){pref=e.newValue||"";panel.hidden=!!pref;settings.hidden=!pref;if(pref==="allow")activity()}});
 for(const event of ["pointerdown","keydown","scroll","touchstart"])addEventListener(event,activity,{passive:true});
 setInterval(heartbeat,120000);
 for(const method of ["pushState","replaceState"]){const original=history[method];history[method]=function(...args){const result=original.apply(this,args);queueMicrotask(visit);return result}}
 addEventListener("popstate",()=>{visit();activity()});document.addEventListener("visibilitychange",()=>{visit();if(document.visibilityState==="visible")activity()});visit();heartbeat();
})(classifySource);`+"})();";
