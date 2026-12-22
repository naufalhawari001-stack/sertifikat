"use client";
import { createContext, useContext, useEffect, useState } from "react";
import Header from "./Header";
import Footer from "./Footer";

type LinkItem={label:string; href:string; children?:LinkItem[]};
type Site={brand:string;logo:string;primary:string;accent:string;background:string;headerNote:string;footerText:string;footerLinks:LinkItem[];menu:LinkItem[];homeSlug:string;hero?:unknown;overrides?:{identity?:boolean;menu?:boolean;footer?:boolean}};
type Design={site:Site|null;routes:string[]};
const HomeHeroContext=createContext<unknown>(null);
export const usePublishedHomeHero=()=>useContext(HomeHeroContext);
const color=(value:string,fallback:string)=>/^#[0-9a-f]{6}$/i.test(value||"")?value:fallback;
const img=(value:string)=>value==="/logo-ss-long.png"||/^\/migrated-media\/[a-zA-Z0-9_.-]{1,220}\.(jpg|jpeg|png|webp|gif|avif|bmp)$/i.test(value)||/^\/cms-media\/[0-9a-f-]{36}\.(jpg|png|webp|gif)$/.test(value)?value:"";
function href(value:string){if(typeof value!=="string")return "";if(/^\/(?!\/)[\w/?.&=%#-]*$/.test(value))return value;try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password?u.href:""}catch{return ""}}
function validLinks(links:LinkItem[]=[]):LinkItem[]{return links.flatMap(item=>{const children=(item.children||[]).map(child=>({label:child.label,href:href(child.href)})).filter(child=>child.label&&child.href);const target=href(item.href);return item.label&&(target||children.length)?[{label:item.label,href:target,children}]:[]})}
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
 if(!s)return <HomeHeroContext.Provider value={null}><Header/>{children}<Footer/></HomeHeroContext.Provider>;
 const flag=s.overrides||{identity:true,menu:true,footer:true};
 const customMenu=flag.menu?validLinks(s.menu):undefined;
 const settings=flag.identity?{brand:s.brand,logo:img(s.logo)||"/logo-ss-long.png",primary:color(s.primary,"#222244"),headerNote:s.headerNote}:undefined;
 const footer=flag.footer?{text:s.footerText||"",links:validLinks(s.footerLinks)}:undefined;
 return <HomeHeroContext.Provider value={s.hero}><div style={flag.identity?{backgroundColor:color(s.background,"#ffffff")}:undefined}><Header customMenu={customMenu} settings={settings}/>{children}<Footer settings={footer}/></div></HomeHeroContext.Provider>
}


