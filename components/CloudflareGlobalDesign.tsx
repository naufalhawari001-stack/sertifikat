"use client";
import { useEffect, useState } from "react";
import Header from "./Header";
import Footer from "./Footer";

type LinkItem={label:string; href:string; children?:LinkItem[]};
type Site={brand:string;logo:string;primary:string;accent:string;background:string;headerNote:string;footerText:string;footerLinks:LinkItem[];menu:LinkItem[];homeSlug:string};
type Design={site:Site|null;routes:string[]};
const color=(value:string,fallback:string)=>/^#[0-9a-f]{6}$/i.test(value||"")?value:fallback;
const img=(value:string)=>value==="/logo-ss-long.png"||/^\/migrated-media\/[a-zA-Z0-9_.-]{1,220}\.(jpg|jpeg|png|webp|gif|avif|bmp)$/i.test(value)||/^\/cms-media\/[0-9a-f-]{36}\.(jpg|png|webp|gif)$/.test(value)?value:"";
function href(value:string){if(typeof value!=="string")return "";if(/^\/(?!\/)[\w/?.&=%#-]*$/.test(value))return value;try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password?u.href:""}catch{return ""}}
function Links({links}:{links:LinkItem[]}){return <>{(links||[]).map((item,i)=>item.children?.length?<details key={i} className="relative"><summary className="cursor-pointer font-semibold">{item.label}</summary><div className="grid gap-2 pt-2 pb-2 md:min-w-48">{href(item.href)&&<a href={href(item.href)}>{item.label}</a>}<Links links={item.children}/></div></details>:href(item.href)?<a key={i} className="font-semibold hover:underline" href={href(item.href)}>{item.label}</a>:null)}</>}
export default function CloudflareGlobalDesign({children}:{children:React.ReactNode}){
 const [design,setDesign]=useState<Design|null>(null);
 useEffect(()=>{let cancelled=false;fetch("/_ss/design",{credentials:"omit"}).then(r=>r.ok?r.json():null).then((v:Design|null)=>{if(!cancelled&&v&&Array.isArray(v.routes))setDesign(v)}).catch(()=>{});return()=>{cancelled=true}},[]);
 useEffect(()=>{
  if(!design)return;
  const routes=new Set(design.routes.map(v=>v.replace(/\/$/,"")));
  if(design.site?.homeSlug)routes.add("");
  function click(e:MouseEvent){
   if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
   const target=e.target instanceof Element?e.target.closest("a[href]"):null;
   if(!(target instanceof HTMLAnchorElement)||target.download||target.target&&target.target!=="_self")return;
   const u=new URL(target.href);if(u.origin!==location.origin||!routes.has(u.pathname.replace(/\/$/,"")))return;
   e.preventDefault();e.stopPropagation();location.assign(u.href);
  }
  document.addEventListener("click",click,true);return()=>document.removeEventListener("click",click,true);
 },[design]);
 const s=design?.site;
 if(!s)return <><Header/>{children}<Footer/></>;
 const logo=img(s.logo)||"/logo-ss-long.png";
 return <div style={{backgroundColor:color(s.background,"#ffffff")}}><header className="text-white shadow-sm" style={{backgroundColor:color(s.primary,"#172b52")}}>
 {s.headerNote&&<div className="text-center text-sm p-2 border-b border-white/20">{s.headerNote}</div>}
 <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between px-5 py-4 gap-5"><a href="/" className="shrink-0"><img src={logo} alt={s.brand} className="w-52 max-w-full h-auto"/></a><nav aria-label="Navigasi utama" className="flex flex-wrap gap-5 items-start text-sm"><Links links={s.menu}/></nav></div>
 </header>{children}<footer className="text-white py-12" style={{backgroundColor:color(s.primary,"#172b52")}}><div className="max-w-7xl mx-auto px-5"><strong className="text-xl">{s.brand}</strong><p className="whitespace-pre-wrap mt-3">{s.footerText}</p><div className="flex flex-wrap gap-5 mt-6 text-sm"><Links links={s.footerLinks}/></div></div></footer></div>
}
