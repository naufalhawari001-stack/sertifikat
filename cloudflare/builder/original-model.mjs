// Original content fields are generated from the same static HTML as the site.
// Only known catalogue IDs and typed, bounded values may be persisted.
export const ORIGINAL_WEB="https://www.solusi-sertifikat.com";
export const originalKey=v=>typeof v==="string"&&(v==="@header"||v==="@footer"||/^\/(?:[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*)?$/.test(v))&&v.length<=240;
export const originalId=v=>typeof v==="string"&&/^[a-f0-9]{20}$/.test(v);
export const fieldId=v=>typeof v==="string"&&/^[a-f0-9]{24}$/.test(v);
const pathPart=/^[a-z][a-z0-9-]{0,30}:(0|[1-9][0-9]{0,3})$/;
export const originalField=f=>f&&fieldId(f.id)&&["main","body","header","footer"].includes(f.scope)&&Array.isArray(f.path)&&f.path.length<=45&&f.path.every(x=>pathPart.test(x))&&/^[a-z][a-z0-9-]{0,30}$/.test(f.tag)&&["text","alt","link","image","background","counter","video","embed"].includes(f.kind)&&Number.isInteger(f.index)&&f.index>=0&&f.index<=100&&typeof f.source==="string"&&f.source.length<=6000;
export function staticImage(v){
 if(typeof v!=="string"||!/^\/[a-zA-Z0-9_./%()+ -]{1,240}\.(?:jpe?g|png|webp|gif|avif|bmp|svg|ico)$/i.test(v)||v.startsWith("//")||/^\/(?:admin|api|_ss)(?:\/|$)/i.test(v))return "";
 try{if(decodeURIComponent(v).split("/").includes("..")||decodeURIComponent(v).includes("\\"))return ""}catch{return ""}
 return v;
}
export function originalLink(v){
 if(typeof v!=="string"||v.length>1000||/[\x00-\x20\\]/.test(v))return "";
 if(/^\/(?!\/)[a-zA-Z0-9/_?&=.%#~+!,:@-]*$/.test(v)||/^#[a-zA-Z0-9_.:-]+$/.test(v))return v;
 if(/^mailto:[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(v)||/^tel:\+?[0-9-]{6,22}$/.test(v))return v;
 try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password?v:""}catch{return ""}
}
export function originalVideo(v){
 const link=originalLink(v);if(!link)return "";
 try{const u=new URL(link);let id="";if(u.hostname==="youtu.be")id=u.pathname.slice(1);else if(["www.youtube.com","youtube.com","m.youtube.com","www.youtube-nocookie.com"].includes(u.hostname))id=u.searchParams.get("v")||u.pathname.match(/^\/(?:embed|shorts)\/([^/]+)$/)?.[1]||"";return /^[A-Za-z0-9_-]{11}$/.test(id)?link:""}catch{return ""}
}
export function makeOriginalPatches(fields,changes,images=[]){
 const catalog=new Map(fields.filter(originalField).map(f=>[f.id,f])),allowed=new Set(images.filter(staticImage));
 if(!changes||typeof changes!=="object"||Array.isArray(changes)||Object.keys(changes).length>1800)throw Error("Pilihan konten tidak valid.");
 const result=[];
 for(const [id,raw] of Object.entries(changes)){
  const f=catalog.get(id);if(!f||typeof raw!=="string")throw Error("Konten sumber berubah. Muat ulang editor.");
  const v=raw.trim();if(v===f.source)continue;
  if(v.length>6000)throw Error("Teks terlalu panjang.");
  if(f.kind==="link"&&!originalLink(v))throw Error("Tautan harus berupa URL HTTPS, alamat halaman, email, atau telepon.");
  if(f.kind==="video"&&!originalVideo(v))throw Error("Gunakan tautan video YouTube yang valid.");
  if(f.kind==="embed"){let u;try{u=new URL(v)}catch{throw Error("Gunakan tautan embed Google Maps atau YouTube.")}if(u.protocol!=="https:"||u.username||u.password||!((u.hostname==="www.google.com"&&u.pathname.startsWith("/maps/embed"))||(u.hostname==="maps.google.com"&&u.pathname.startsWith("/maps"))||(["www.youtube.com","www.youtube-nocookie.com"].includes(u.hostname)&&/^\/embed\/[A-Za-z0-9_-]{11}$/.test(u.pathname))))throw Error("Gunakan tautan embed Google Maps atau YouTube.");}
  if(f.kind==="counter"&&(!/^\d{1,9}$/.test(v)||Number(v)>100000000))throw Error("Jumlah harus berupa angka 0–100 juta.");
  if(["image","background"].includes(f.kind)&&!(allowed.has(v)||/^\/cms-media\/[0-9a-f-]{36}\.(?:jpg|png|webp|gif)$/.test(v)||/^\/migrated-media\/[A-Za-z0-9_.-]{1,220}\.(?:jpg|jpeg|png|webp|gif|avif|bmp)$/i.test(v)||["/logo-ss-long.png","/neo.png","/solusi.jpeg"].includes(v)))throw Error("Pilih gambar dari Pustaka Media.");
  result.push({id:f.id,scope:f.scope,path:f.path,tag:f.tag,index:f.index,kind:f.kind,source:f.source,value:v});
 }
 const json=JSON.stringify(result);if(new TextEncoder().encode(json).length>160000)throw Error("Perubahan melebihi kapasitas editor.");
 return result;
}
