import {esc,safeImage,safeLink} from "./model.mjs";
const marksAllowed=["bold","italic","strike","underline","code"];
const kinds=["paragraph","h2","h3","quote","ul","ol","image"];
export function validateRich(input){
 if(!Array.isArray(input)||input.length>400)throw Error("Format atau jumlah blok artikel tidak valid.");
 let chars=0,runs=0;
 function textRuns(values){
  if(!Array.isArray(values)||values.length>500)throw Error("Format teks artikel tidak valid.");
  return values.map(v=>{
   if(!v||typeof v.text!=="string"||v.text.length>60000)throw Error("Format teks artikel tidak valid.");
   if(++runs>2500||(chars+=v.text.length)>60000)throw Error("Isi artikel terlalu panjang atau kompleks.");
   const marks=Array.isArray(v.marks)?marksAllowed.filter(m=>v.marks.includes(m)):[];
   const href=v.href?safeLink(v.href):"";if(v.href&&!href)throw Error("Tautan artikel harus HTTPS atau URL internal.");
   return {text:v.text,...(marks.length?{marks}:{}),...(href?{href}:{})};
  });
 }
 return input.map(b=>{
  if(!b||!kinds.includes(b.type))throw Error("Jenis blok artikel tidak valid.");
  if(b.type==="image"){
   const image=safeImage(b.image);if(!image)throw Error("Gambar isi artikel tidak valid.");
   return {type:"image",image,alt:String(b.alt||"").trim().slice(0,160)};
  }
  if(b.type==="ul"||b.type==="ol"){
   if(!Array.isArray(b.items)||b.items.length>150)throw Error("Daftar artikel tidak valid.");
   return {type:b.type,items:b.items.map(textRuns)};
  }
  return {type:b.type,runs:textRuns(b.runs)};
 });
}
export function richPlain(blocks){
 return blocks.map(b=>b.type==="image"?"":b.items?b.items.map(r=>r.map(x=>x.text).join("")).join("\n"):b.runs.map(r=>r.text).join("")).join("\n").trim();
}
export const richHasContent=blocks=>Boolean(richPlain(blocks)||blocks.some(b=>b.type==="image"));
function runsHTML(runs){
 return runs.map(r=>{
  let content=esc(r.text).replace(/\n/g,"<br>");
  const tag={bold:"strong",italic:"em",strike:"s",underline:"u",code:"code"};
  for(const m of marksAllowed)if(r.marks?.includes(m))content="<"+tag[m]+">"+content+"</"+tag[m]+">";
  const href=safeLink(r.href);if(href)content='<a href="'+esc(href)+'" rel="noopener noreferrer">'+content+'</a>';
  return content;
 }).join("");
}
export function richHTML(blocks,{editor=false,web=""}={}){
 return validateRich(blocks).map(b=>{
  if(b.type==="image")return '<figure'+(editor?' data-rich-image="'+esc(b.image)+'" contenteditable="false"':'')+'><img src="'+esc(editor&&b.image.startsWith("/cms-media/")?"/admin/cms/builder/media/preview?id="+b.image.split("/").at(-1).split(".")[0]:web+b.image)+'" alt="'+esc(b.alt)+'"'+(editor?' draggable="false"':' loading="lazy"')+'>'+(b.alt?'<figcaption>'+esc(b.alt)+'</figcaption>':'')+(editor?'<button type="button" data-remove-rich-image aria-label="Hapus gambar">Hapus gambar</button>':'')+'</figure>';
  if(b.items)return "<"+b.type+">"+b.items.map(i=>"<li>"+(runsHTML(i)||"<br>")+"</li>").join("")+"</"+b.type+">";
  const tag=b.type==="paragraph"?"p":b.type==="quote"?"blockquote":b.type;
  return "<"+tag+">"+(runsHTML(b.runs)||"<br>")+"</"+tag+">";
 }).join("");
}
