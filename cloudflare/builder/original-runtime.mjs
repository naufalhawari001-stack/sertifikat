// Shared DOM applicator used in the original-site editor and the public site.
// Never inserts HTML or evaluates code. Source equality is checked before
// applying an override, so a rebuilt or restructured page fails closed.
export const ORIGINAL_DOM_SCRIPT=String.raw`
const OriginalDOM=(()=>{
 const web="https://www.solusi-sertifikat.com",prior=new Map();
 const root=(doc,scope)=>scope==="body"?doc.body:doc.querySelector(scope);
 function element(doc,f){let e=root(doc,f.scope);if(!e)return null;for(const part of f.path){const [tag,n]=part.split(":");e=Array.from(e.children).filter(x=>x.localName===tag)[Number(n)];if(!e)return null}return e.localName===f.tag?e:null}
 function target(doc,f){const el=element(doc,f);if(!el)return null;if(f.kind==="text"){const node=Array.from(el.childNodes).filter(x=>x.nodeType===3)[f.index];return node?{el,node}:null}return {el,node:el}}
 function background(el){return (el.style.backgroundImage.match(/url\(\s*["']?([^)"']+)["']?\s*\)/)||String(el.className).match(/bg-\[url\(["']?([^)"']+)["']?\)\]/)||[])[1]||""}
 const attr={image:"src",alt:"alt",link:"href",counter:"data-original-count",video:"data-original-video",embed:"src"};
 function read(t,f){if(f.kind==="text")return t.node.nodeValue.trim();if(f.kind==="background")return background(t.el);return t.el.getAttribute(attr[f.kind])||""}
 const comparable=v=>{try{const u=new URL(v,web);return u.origin===web?u.pathname+u.search+u.hash:v}catch{return v}};
 const imageURL=(v,preview)=>preview&&v.startsWith("/")?web+v:v;
 function write(t,f,v,preview=false){
  const e=t.el;
  if(f.kind==="text"){const old=t.node.nodeValue;if(old.trim()!==v)t.node.nodeValue=(old.match(/^\s*/)?.[0]||"")+v+(old.match(/\s*$/)?.[0]||"");return}
  if(f.kind==="image"){const url=imageURL(v,preview);if(e.getAttribute("src")!==url)e.setAttribute("src",url);e.removeAttribute("srcset");e.removeAttribute("sizes");return}
  if(f.kind==="background"){const url=imageURL(v,preview);if(comparable(background(e))!==comparable(v))e.style.backgroundImage='url("'+url.replace(/["\\]/g,"")+'")';return}
  if(f.kind==="counter"){if(preview)e.textContent=(e.getAttribute("data-count-prefix")||"")+v+(e.getAttribute("data-count-suffix")||"");else if(e.getAttribute("data-cms-count")!==v)e.setAttribute("data-cms-count",v);return}
  if(f.kind==="video"){if(e.getAttribute("data-cms-video")!==v)e.setAttribute("data-cms-video",v);return}
  if(f.kind==="link"){if(e.getAttribute("href")!==v)e.setAttribute("href",v);if(!preview)e.setAttribute("data-cms-link","1");return}
  if(f.kind==="alt"&&e.getAttribute("alt")!==v)e.setAttribute("alt",v);
  if(f.kind==="embed"&&e.getAttribute("src")!==v)e.setAttribute("src",v);
 }
 function apply(doc,f,preview=false){
  const t=target(doc,f);if(!t)return false;
  const current=read(t,f),old=prior.get(f.id),isMedia=f.kind==="image"||f.kind==="background";
  const equal=(a,b)=>isMedia?comparable(a)===comparable(b):a===b;
  if(!equal(current,f.source)&&!(old?.node===t.node&&equal(current,old.value))){return equal(current,f.value)}
  if(f.value===f.source){if(old?.node===t.node){restoreOne(old);prior.delete(f.id)}else if(preview&&f.kind==="counter")write(t,f,f.source,true);return true}
  if(!old||old.node!==t.node){prior.set(f.id,{node:t.node,el:t.el,field:f,value:f.value,preview,originalText:f.kind==="text"?t.node.nodeValue:null,srcset:t.el.getAttribute("srcset"),sizes:t.el.getAttribute("sizes"),style:t.el.style.backgroundImage});}
  else old.value=f.value;
  // Avoid rewriting a React-controlled node if no change is necessary.
  write(t,f,f.value,preview);return true;
 }
 function restoreOne(old){const t={node:old.node,el:old.el},f=old.field;if(!old.node.isConnected)return;
  if(f.kind==="counter"){old.el.removeAttribute("data-cms-count");if(old.preview)write(t,f,f.source,true);return}
  if(f.kind==="video"){old.el.removeAttribute("data-cms-video");return}
  const now=read(t,f);if(now!==old.value&&comparable(now)!==comparable(old.value))return;
  if(f.kind==="text"){old.node.nodeValue=old.originalText;return}
  if(f.kind==="image"){write(t,f,f.source,old.preview);for(const [name,value] of [["srcset",old.srcset],["sizes",old.sizes]])if(value!==null)old.el.setAttribute(name,value);return}
  if(f.kind==="background"){old.el.style.backgroundImage=old.style;return}
  write(t,f,f.source,old.preview);if(f.kind==="link")old.el.removeAttribute("data-cms-link")
 }
 function reset(){for(const old of prior.values())restoreOne(old);prior.clear()}
 return {element,target,read,apply,reset};
})();
`;
export const ORIGINAL_PUBLIC_SCRIPT=ORIGINAL_DOM_SCRIPT+String.raw`
(()=>{
 if(document.querySelector('meta[name="ss-builder-rendered"]'))return;
 let route=null,records=[],generation=0,timer=null;
 const normalized=()=>location.pathname.replace(/\/$/,"")||"/";
 async function load(){const next=normalized();if(route===next)return;OriginalDOM.reset();route=next;records=[];const g=++generation;
  if(next==="/pendaftaran"||next.startsWith("/halaman/"))return;
  try{const response=await fetch("/_ss/original-content?route="+encodeURIComponent(next),{credentials:"omit",cache:"no-store"});if(!response.ok)return;const data=await response.json();if(g!==generation||!Array.isArray(data.patches))return;records=data.patches;apply()}catch{}
 }
 function apply(){if(normalized()!==route){load();return}for(const f of records)OriginalDOM.apply(document,f)}
 function schedule(){if(timer!==null)return;timer=setTimeout(()=>{timer=null;apply()},180)}
 // React/Swiper may restore a previously edited text or image on navigation;
 // observe only the relevant mutations and never replace layout elements.
 function start(){load();new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["src","srcset","href","alt","style"]});window.addEventListener("popstate",schedule)}
 if(document.readyState==="complete")setTimeout(start,250);else window.addEventListener("load",()=>setTimeout(start,250),{once:true});
 document.addEventListener("click",e=>{const a=e.target instanceof Element?e.target.closest("a[data-cms-link]"):null;if(!a||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;if(a.download||a.target&&a.target!=="_self"){e.stopPropagation();return}e.preventDefault();e.stopImmediatePropagation();location.assign(a.href)},true);
})();
`;
