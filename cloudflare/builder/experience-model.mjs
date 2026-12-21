// Strict enumerations and numerical limits. No arbitrary CSS, selectors or database queries.
export const obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
export const string=(v,n)=>typeof v==="string"?v.slice(0,n):"";
export const num=(v,min,max,f)=>typeof v==="number"&&Number.isFinite(v)?Math.round(Math.max(min,Math.min(max,v))*100)/100:f;
export const one=(v,values,f)=>values.includes(v)?v:f;
export const hex=(v,f)=>typeof v==="string"&&/^#[a-f0-9]{6}$/i.test(v)?v:f;
export const ID=/^n[a-z0-9]{1,20}$/;
export const SYMBOL_ID=/^[cv][a-z0-9]{1,20}$/;
export const TOKEN_KEYS=["primary","accent","surface","ink","muted","highlight"];
export const defaultTokens=()=>({primary:"#172b52",accent:"#0d7490",surface:"#ffffff",ink:"#172b52",muted:"#64748b",highlight:"#e6f3fb",radius:12,spacing:16,font:24});
export function tokens(raw){const x=obj(raw),d=defaultTokens();return {...Object.fromEntries(TOKEN_KEYS.map(k=>[k,hex(x[k],d[k])])),radius:num(x.radius,0,100,d.radius),spacing:num(x.spacing,0,80,d.spacing),font:num(x.font,10,96,d.font)}}
export const defaultLayout=()=>({mode:"free",gap:12,padding:0,columns:3,align:"start",justify:"start",wrap:false,tokenGap:false});
export function layout(raw){const v=obj(raw);return {mode:one(v.mode,["free","row","column","grid"],"free"),gap:num(v.gap,0,80,12),padding:num(v.padding,0,80,0),columns:Math.round(num(v.columns,1,6,3)),align:one(v.align,["start","center","end","stretch"],"start"),justify:one(v.justify,["start","center","end","between"],"start"),wrap:v.wrap===true,tokenGap:v.tokenGap===true}}
export function layouts(raw){const v=obj(raw);return {desktop:layout(v.desktop),tablet:v.tablet?layout(v.tablet):null,phone:v.phone?layout(v.phone):null}}
export function breakpoints(raw){const x=obj(raw),tablet=Math.round(num(x.tablet,640,1600,1024)),phone=Math.round(num(x.phone,320,Math.min(tablet-40,900),Math.min(680,tablet-40)));return {tablet,phone}}
export const CMS_SOURCES=["news","services","promos","pages"];
const dynamic=(fields)=>CMS_SOURCES.flatMap(s=>fields.map(f=>s+"."+f));
export const TEXT_BINDINGS=["","page.title","page.description","page.hero.title","site.brand","site.headerNote",...dynamic(["title","description","category","date"])];
export const IMAGE_BINDINGS=["","page.ogImage","page.hero.image","site.logo",...dynamic(["image"])];
export const LINK_BINDINGS=["","page.hero.button.href","page.route",...dynamic(["href"])];
export function binding(raw){const x=obj(raw);return {text:one(x.text,TEXT_BINDINGS,""),image:one(x.image,IMAGE_BINDINGS,""),href:one(x.href,LINK_BINDINGS,""),record:typeof x.record==="string"&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x.record)&&x.record.length<=80?x.record:""}}
export function collection(raw){const x=obj(raw);return {source:one(x.source,CMS_SOURCES,"news"),sort:one(x.sort,["newest","oldest","title-asc","title-desc"],"newest"),category:string(x.category,80).trim(),search:string(x.search,120).trim(),limit:Math.round(num(x.limit,1,12,3)),columns:Math.round(num(x.columns,1,3,2)),image:x.image!==false,description:x.description!==false}}
export function interaction(raw){const x=obj(raw);return {event:one(x.event,["none","click","hover","focus"],"none"),action:one(x.action,["play","toggle","show","hide"],"play"),target:typeof x.target==="string"&&ID.test(x.target)?x.target:""}}
export function nodeTokens(raw){const x=obj(raw);return {background:one(x.background,["",...TOKEN_KEYS],""),color:one(x.color,["",...TOKEN_KEYS],""),radius:x.radius===true,font:x.font===true}}
export function neededSources(page,site){
 const result=new Set(),check=x=>{if(x.type==="collection")result.add(one(x.collection?.source,CMS_SOURCES,"news"));for(const v of [x.binding?.text,x.binding?.image,x.binding?.href])if(typeof v==="string"){const prefix=v.split(".")[0];if(CMS_SOURCES.includes(prefix))result.add(prefix)}};
 for(const b of page?.blocks||[])if(b.type==="canvas")for(const n of b.canvas?.nodes||[]){
  check(n);if(n.type==="instance"){
   const variant=site?.symbols?.find(s=>s.id===n.component)?.variants?.find(v=>v.id===n.variant);
   for(const x of variant?.nodes||n.snapshot||[])check(x);
  }
 }
 return [...result];
}
export const needsNews=(page,site)=>neededSources(page,site).includes("news");
