import {legacyMenu,legacyFooter,defaultOverrides,parseNavJson} from "./site-settings.mjs";
import {tokens,defaultTokens} from "./experience-model.mjs";
import {cleanCanvas,cleanSymbols} from "./canvas-model.mjs";
import {parseDesign} from "./design.mjs";
export const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const SITE_KEY="site";
export const validSlug=s=>typeof s==="string"&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)&&s.length<=80;
export const normalizeSlug=v=>String(v??"").normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,80).replace(/-+$/,"");
export const pageKey=s=>validSlug(s)?"page:"+s:null;
export const validKey=k=>k===SITE_KEY||(typeof k==="string"&&k.startsWith("page:")&&validSlug(k.slice(5)));
const str=(v,max=200)=>String(v??"").trim().slice(0,max);
export function safeLink(v){
 const s=str(v,500);
 if(!s)return "";
 if(/^\/(?!\/)[a-zA-Z0-9/_?&=.%#-]*$/.test(s)&&!s.includes("\\"))return s;
 try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password?u.href:""}catch{return ""}
}
export const safeColor=(v,fallback)=>/^#[0-9a-f]{6}$/i.test(v||"")?v:fallback;
export const safeImage=v=>typeof v==="string"&&(v==="/logo-ss-long.png"||v==="/neo.png"||v==="/solusi.jpeg"||/^\/cms-media\/[0-9a-f-]{36}\.(jpg|png|webp|gif)$/.test(v)||/^\/migrated-media\/[a-zA-Z0-9_.-]{1,220}\.(?:jpg|jpeg|png|webp|gif|avif|bmp)$/i.test(v))?v:"";
const link=(f,p)=>({label:str(f.get(p+"label"),80),href:safeLink(f.get(p+"href"))});
const links=(f,p,n)=>Array.from({length:n},(_,i)=>link(f,p+i+"_")).filter(x=>x.label&&x.href);
export const defaultSite=()=>({brand:"Solusi Sertifikat",logo:"/logo-ss-long.png",primary:"#172b52",accent:"#0d7490",background:"#ffffff",headerNote:"",footerText:"Kami adalah mitra terpercaya Anda dalam mengurus segala kebutuhan legalitas.",footerLinks:legacyFooter(),menu:legacyMenu(),overrides:defaultOverrides(),tokens:defaultTokens(),symbols:[],homeSlug:"",hero:{title:"",text:"",image:"",button:{label:"",href:""}}});
export const defaultPage=()=>({title:"",description:"",route:"",seoTitle:"",ogTitle:"",ogDescription:"",ogImage:"",hero:{title:"",text:"",image:"",button:{label:"",href:""}},blocks:[]});
function hero(f,global=false){return {title:str(f.get("hero_title"),160),text:str(f.get("hero_text"),1200),image:safeImage(f.get("hero_image")),button:link(f,"hero_button_"),design:parseDesign(f,"hero_"),...(global?{mode:f.get("hero_mode")==="overlay"?"overlay":"banner",alt:str(f.get("hero_alt"),180),bannerLink:safeLink(f.get("hero_bannerLink")),mobile:{image:safeImage(f.get("hero_mobile_image"))}}:{})}}
export const MAX_BLOCKS=24;
export const BLOCK_TYPES=["text","image","split","cta","cards","faq","gallery","stats","quote","divider","canvas"];
export function parseSite(f){
 const s=defaultSite();
 const menu=f.has("site_menu_json")?parseNavJson(f.get("site_menu_json"),{menu:true,safeLink}):Array.from({length:8},(_,i)=>({...link(f,"nav"+i+"_"),children:links(f,"nav"+i+"_child",3)})).filter(x=>x.label&&(x.href||x.children.length));
 if(f.has("site_menu_json")&&f.get("override_menu")==="1"&&!menu.length)throw Error("Menu publik perlu setidaknya satu tautan. Tambahkan menu atau pertahankan navigasi lama.");
 const homeSlug=str(f.get("homeSlug"),80);
 if(homeSlug&&!validSlug(homeSlug))throw Error("Alamat beranda tidak valid. Pilih slug halaman yang sudah terbit.");
 const tokenValues=Object.fromEntries(Object.keys(defaultTokens()).map(k=>[k,["radius","spacing","font"].includes(k)?(f.get("token_"+k)==null?undefined:Number(f.get("token_"+k))):f.get("token_"+k)]));
 return {...s,tokens:tokens(tokenValues),symbols:cleanSymbols(f.get("site_symbols")||"[]",{safeImage,safeLink}),brand:str(f.get("brand"),100)||s.brand,logo:safeImage(f.get("logo")),primary:safeColor(f.get("primary"),s.primary),accent:safeColor(f.get("accent"),s.accent),background:safeColor(f.get("background"),s.background),headerNote:str(f.get("headerNote"),200),footerText:str(f.get("footerText"),2000),footerLinks:f.has("site_footer_json")?parseNavJson(f.get("site_footer_json"),{menu:false,safeLink}):links(f,"foot",8),menu,overrides:f.has("override_menu")?Object.fromEntries(["identity","menu","footer"].map(k=>[k,f.get("override_"+k)==="1"])):{identity:true,menu:true,footer:true},hero:hero(f,true),homeSlug:validSlug(homeSlug)?homeSlug:""};
}
export const legacyRoute=v=>{const s=String(v??"").trim().replace(/\/$/,"");return /^\/(tentang-kami|kontak|daftar-klien|gallery|berita|layanan|promo|dokumen)$/.test(s)||/^\/(berita|layanan|promo|dokumen)\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)&&s.length<=180?s:""};
export function parsePage(f){
 const title=str(f.get("title"),160);if(!title)throw Error("Judul wajib diisi.");
 const blocks=[];
 for(let i=0;i<MAX_BLOCKS;i++){
  const p="block"+i+"_",type=f.get(p+"type");if(!BLOCK_TYPES.includes(type))continue;
  blocks.push({type,...(type==="canvas"?{canvas:cleanCanvas(f.get(p+"canvas")||"{}",{safeImage,safeLink})}:{}),title:str(f.get(p+"title"),160),text:str(f.get(p+"text"),6000),image:safeImage(f.get(p+"image")),button:link(f,p+"button_"),design:parseDesign(f,p),items:Array.from({length:3},(_,j)=>({title:str(f.get(p+"item"+j+"_title"),120),text:str(f.get(p+"item"+j+"_text"),1000),image:safeImage(f.get(p+"item"+j+"_image"))})).filter(x=>x.title||x.text||x.image)});
 }
 const route=legacyRoute(f.get("route"));if(String(f.get("route")||"").trim()&&!route)throw Error("URL halaman lama tidak diizinkan.");
 return {title,description:str(f.get("description"),300),route,seoTitle:str(f.get("seoTitle"),160),ogTitle:str(f.get("ogTitle"),160),ogDescription:str(f.get("ogDescription"),300),ogImage:safeImage(f.get("ogImage")),hero:hero(f),blocks};
}
export function serialize(value){const s=JSON.stringify(value);if(new TextEncoder().encode(s).length>100000)throw Error("Konten terlalu besar.");return s}
export function shouldCount(request){
 if(request.method!=="POST")return false;
 const u=new URL(request.url);
 if(request.headers.get("Origin")!==u.origin)return false;
 const ua=request.headers.get("User-Agent")||"";
 return Boolean(ua)&&!/bot|crawler|spider|headless|preview|slurp/i.test(ua);
}

