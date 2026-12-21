import {obj as object,layouts,breakpoints,binding,collection,interaction,nodeTokens,SYMBOL_ID} from "./experience-model.mjs";
// Bounded visual document; no user-supplied CSS, HTML or executable expressions.
export const CANVAS_LIMIT=32;
export const CANVAS_TYPES=["group","text","image","button","shape","instance","collection"];
export const CANVAS_DEVICES=["desktop","tablet","phone"];
export const EASINGS=["linear","ease","ease-in","ease-out","ease-in-out","cubic-bezier(0.22,1,0.36,1)"];
export const number=(v,min,max,d)=>typeof v==="number"&&Number.isFinite(v)?Math.round(Math.max(min,Math.min(max,v))*100)/100:d;
const color=(v,d)=>typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v)?v:d;
const str=(v,n)=>typeof v==="string"?v.slice(0,n):"";
const obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
export function rect(value,fallback={x:5,y:5,w:40,h:22}){
 const r=obj(value),w=number(r.w,2,100,fallback.w),h=number(r.h,2,100,fallback.h);
 return {x:number(r.x,0,100-w,Math.min(fallback.x,100-w)),y:number(r.y,0,100-h,Math.min(fallback.y,100-h)),w,h};
}
export function motion(value){
 const m=obj(value),trigger=["none","load","hover","scroll","interaction"].includes(m.trigger)?m.trigger:"none";
 const frames=Array.isArray(m.frames)?m.frames.slice(0,8).map(f=>{f=obj(f);return {at:number(f.at,0,100,0),x:number(f.x,-300,300,0),y:number(f.y,-300,300,0),scale:number(f.scale,.1,3,1),rotate:number(f.rotate,-720,720,0),opacity:number(f.opacity,0,1,1)}}):[];
 const byTime=new Map(frames.map(f=>[f.at,f]));const neutral={x:0,y:0,scale:1,rotate:0,opacity:1};
 for(const at of [0,100])if(!byTime.has(at))byTime.set(at,{at,...neutral});
 return {trigger,duration:number(m.duration,100,10000,800),delay:number(m.delay,0,5000,0),iterations:number(m.iterations,1,10,1),easing:EASINGS.includes(m.easing)?m.easing:"ease-out",direction:["normal","alternate","reverse","alternate-reverse"].includes(m.direction)?m.direction:"normal",frames:[...byTime.values()].sort((a,b)=>a.at-b.at).filter((f,i,a)=>i===0||i===a.length-1||i<=6)};
}
export function cleanCanvas(raw,{safeImage=()=>"",safeLink=()=>"",allowInstances=true}={}){
 if(typeof raw==="string"){if(raw.length>95000)throw Error("Kanvas terlalu besar.");try{raw=JSON.parse(raw||"{}")}catch{throw Error("Data kanvas tidak valid.")}}
 const c=obj(raw);if(c.nodes!==undefined&&!Array.isArray(c.nodes))throw Error("Layer kanvas tidak valid.");
 const nodes=c.nodes||[];if(nodes.length>CANVAS_LIMIT)throw Error("Maksimal 32 layer per kanvas.");
 const ids=new Map();let instances=0;
 for(const rawNode of nodes){
  const n=obj(rawNode);
  if(typeof n.id!=="string"||!/^n[a-z0-9]{1,20}$/.test(n.id)||ids.has(n.id)||!CANVAS_TYPES.includes(n.type))throw Error("Identitas layer tidak valid.");
  const desktop=rect(n.desktop),parent=str(n.parent,21);
  const clean={id:n.id,parent,type:n.type,name:str(n.name,80),text:str(n.text,2000),image:safeImage(n.image),href:safeLink(n.href),desktop,tablet:n.tablet?rect(n.tablet,desktop):null,phone:n.phone?rect(n.phone,n.tablet?rect(n.tablet,desktop):desktop):null,background:color(n.background,n.type==="shape"||n.type==="button"?"#172b52":"#ffffff"),transparent:n.transparent===true||n.transparent!==false&&["group","text","image"].includes(n.type),color:color(n.color,n.type==="button"?"#ffffff":"#172b52"),radius:number(n.radius,0,100,0),font:number(n.font,10,96,24),weight:[400,500,600,700,800].includes(n.weight)?n.weight:600,align:["left","center","right"].includes(n.align)?n.align:"left",opacity:number(n.opacity,0,1,1),rotation:number(n.rotation,-180,180,0),motion:motion(n.motion)};
  if(n.type==="group")clean.layouts=layouts(n.layouts);
  clean.tokens=nodeTokens(n.tokens);clean.binding=binding(n.binding);clean.interaction=interaction(n.interaction);clean.hiddenInitially=n.hiddenInitially===true;
  if(n.type==="collection")clean.collection=collection(n.collection);
  if(n.type==="instance"){
   if(!allowInstances||++instances>8||!SYMBOL_ID.test(n.component||"")||!SYMBOL_ID.test(n.variant||"")||!Array.isArray(n.snapshot)||n.snapshot.length<1||n.snapshot.length>12)throw Error("Instans komponen tidak valid (maksimal 8 instans/kanvas dan 12 layer/varian).");
   clean.component=n.component;clean.variant=n.variant;clean.snapshotLayout=layouts(n.snapshotLayout);clean.snapshot=cleanCanvas({nodes:n.snapshot},{safeImage,safeLink,allowInstances:false}).nodes;
  }
  ids.set(clean.id,clean);
 }
 for(const n of ids.values()){
  if(n.interaction.event!=="none"&&(!n.interaction.target||!ids.has(n.interaction.target)||n.interaction.target===n.id||n.hiddenInitially))n.interaction={event:"none",action:"play",target:""};
  let p=n.parent;const seen=new Set([n.id]);let depth=0;
  while(p){const parent=ids.get(p);if(!parent||parent.type!=="group"||seen.has(p)||++depth>4)throw Error("Struktur layer tidak valid (maksimal 4 tingkat).");seen.add(p);p=parent.parent}
 }
 return {layouts:layouts(c.layouts),breakpoints:breakpoints(c.breakpoints),height:{desktop:number(c.height?.desktop,160,1800,480),tablet:number(c.height?.tablet,160,1800,480),phone:number(c.height?.phone,160,1800,560)},nodes:[...ids.values()]};
}

export function cleanSymbols(raw,options){
 if(typeof raw==="string"){if(raw.length>90000)throw Error("Pustaka terlalu besar.");try{raw=JSON.parse(raw||"[]")}catch{throw Error("Pustaka tidak valid.")}}
 if(!Array.isArray(raw)||raw.length>12)throw Error("Maksimal 12 komponen global.");
 const used=new Set();
 return raw.map(s=>{if(!s||!SYMBOL_ID.test(s.id||"")||used.has(s.id)||!Array.isArray(s.variants)||s.variants.length<1||s.variants.length>4)throw Error("Komponen global tidak valid.");used.add(s.id);
 const vs=new Set();return {id:s.id,name:str(s.name,80)||"Komponen",archived:s.archived===true,variants:s.variants.map(v=>{
  if(!v||!SYMBOL_ID.test(v.id||"")||vs.has(v.id)||!Array.isArray(v.nodes)||v.nodes.length<1||v.nodes.length>12)throw Error("Varian tidak valid (maksimal 12 layer).");vs.add(v.id);
  const c=cleanCanvas({nodes:v.nodes,height:v.height,layouts:v.layouts},{...options,allowInstances:false});return {id:v.id,name:str(v.name,60)||"Default",nodes:c.nodes,height:c.height,layouts:c.layouts};
 })};
 });
}
