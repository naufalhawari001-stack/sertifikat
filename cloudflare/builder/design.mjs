// Strict, bounded design tokens; never store or render arbitrary user CSS.
const options=(values,fallback,value)=>values.includes(value)?value:fallback;
const int=(v,low,high,otherwise)=>{if(v===""||v===undefined||v===null)return otherwise;const n=Number(v);return Number.isInteger(n)&&n>=low&&n<=high?n:otherwise};
const color=v=>typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v)?v:"";
export const STYLE_OPTIONS={
 align:[["default","Otomatis"],["left","Kiri"],["center","Tengah"],["right","Kanan"]],
 width:[["default","Standar"],["narrow","Sempit · 720 px"],["wide","Luas · 1320 px"],["full","Lebar penuh"]],
 surface:[["default","Otomatis"],["white","Putih"],["soft","Abu lembut"],["primary","Warna utama"],["accent","Warna aksen"],["custom","Warna kustom"]],
 columns:[["default","Otomatis"],["1","1 kolom"],["2","2 kolom"],["3","3 kolom"]],
 position:[["default","Otomatis"],["left","Gambar kiri"],["right","Gambar kanan"],["top","Gambar di atas"]],
 heading:[["default","Otomatis"],["small","Kecil"],["medium","Sedang"],["large","Besar"]],
 crop:[["default","Otomatis"],["contain","Utuh"],["cover","Penuhi area"]],
};
export function cleanDesign(v={}){
 const o={};
 for(const [field,choices] of Object.entries(STYLE_OPTIONS)){const value=options(choices.map(x=>x[0]),"default",v[field]);if(value!=="default")o[field]=value}
 for(const [field,min,max] of [["padding",0,160],["mobilePadding",0,100],["gap",0,80],["radius",0,48]]){const value=int(v[field],min,max,undefined);if(value!==undefined)o[field]=value}
 for(const field of ["background","foreground"]) {const value=color(v[field]);if(value)o[field]=value}
 return o;
}
export function parseDesign(form,prefix){
 const fields={};for(const k of [...Object.keys(STYLE_OPTIONS),"padding","mobilePadding","gap","radius","background","foreground"])fields[k]=form.get(prefix+"design_"+k);
 return cleanDesign(fields);
}
export function designAttributes(raw){
 const d=cleanDesign(raw),classes=[],vars=[];
 for(const k of Object.keys(STYLE_OPTIONS))if(d[k])classes.push("d-"+k+"-"+d[k]);
 for(const k of ["padding","mobilePadding","gap","radius"])if(d[k]!==undefined)vars.push("--d-"+k.replace(/[A-Z]/g,x=>"-"+x.toLowerCase())+":"+d[k]+"px");
 if(d.background)vars.push("--d-custom-bg:"+d.background);
 if(d.foreground)vars.push("--d-custom-fg:"+d.foreground);
 return {classes:classes.length?" "+classes.join(" "):"",style:vars.length?' style="'+vars.join(";")+'"':""};
}
export const DESIGN_CSS=`
.builder-section{padding-block:var(--d-padding,36px);color:var(--d-custom-fg,inherit)}
.builder-section>.section-inner{max-width:var(--d-width,1180px);margin:auto;padding-inline:24px}
.builder-section.d-width-narrow,.hero.d-width-narrow{--d-width:720px}.builder-section.d-width-wide,.hero.d-width-wide{--d-width:1320px}.builder-section.d-width-full,.hero.d-width-full{--d-width:100%}
.builder-section.d-align-left,.hero.d-align-left{text-align:left}.builder-section.d-align-center,.hero.d-align-center{text-align:center}.builder-section.d-align-right,.hero.d-align-right{text-align:right}
.d-surface-white{background:#fff;color:var(--d-custom-fg,#243247)}.d-surface-soft{background:#f0f4f9;color:var(--d-custom-fg,#243247)}.d-surface-primary{background:var(--primary);color:var(--d-custom-fg,#fff)}.d-surface-accent{background:var(--accent);color:var(--d-custom-fg,#fff)}.d-surface-custom{background:var(--d-custom-bg,transparent);color:var(--d-custom-fg,inherit)}
.builder-section h2,.hero h1{overflow-wrap:anywhere}.d-heading-small h2{font-size:1.5rem}.d-heading-medium h2{font-size:clamp(1.6rem,3vw,2.2rem)}.d-heading-large h2{font-size:clamp(2rem,4.5vw,3.5rem)}.hero.d-heading-small h1{font-size:2rem}.hero.d-heading-medium h1{font-size:clamp(2rem,4vw,3rem)}.hero.d-heading-large h1{font-size:clamp(2.3rem,5vw,4.6rem)}
.builder-section .cards,.builder-section .gallery-grid,.builder-section .stats-grid{gap:var(--d-gap,18px)}.builder-section .card{border-radius:var(--d-radius,10px)}.builder-section .cta{border-radius:var(--d-radius,14px)}.builder-section img,.builder-section .gallery-grid figure{border-radius:var(--d-radius,12px)}.hero img{border-radius:var(--d-radius,16px)}.builder-section:not(.d-surface-default)[class*="d-surface-"] .cta{background:transparent;color:inherit}
.d-columns-1 .cards,.d-columns-1 .gallery-grid,.d-columns-1 .stats-grid{grid-template-columns:1fr}.d-columns-2 .cards,.d-columns-2 .gallery-grid,.d-columns-2 .stats-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.d-columns-3 .cards,.d-columns-3 .gallery-grid,.d-columns-3 .stats-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
.split-layout{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--d-gap,32px);align-items:center}.split-layout img{width:100%;max-height:520px;object-fit:contain}.d-position-left .split-layout img,.hero.d-position-left .wrap>img{order:-1}.d-position-top .split-layout,.hero.d-position-top .wrap{grid-template-columns:1fr}.d-position-top .split-layout img,.hero.d-position-top .wrap>img{order:-1}
.d-crop-cover img{object-fit:cover;aspect-ratio:16/10}.d-crop-contain img{object-fit:contain}
.gallery-grid,.stats-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr))}.gallery-grid figure{margin:0;overflow:hidden;border:1px solid #dce3eb;background:#fff;color:#243247}.gallery-grid img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block;border-radius:0}.gallery-grid figcaption{padding:12px}.stats-grid>div{padding:22px;background:#ffffff12;border:1px solid #8899a344;border-radius:var(--d-radius,12px)}.stats-grid strong{font-size:clamp(1.8rem,4vw,3rem);display:block;font-weight:800}.quote-panel{max-width:760px;margin:auto;padding:24px;border-left:5px solid var(--accent);font-size:1.25rem}.quote-panel cite{display:block;font-size:.9rem;margin-top:15px;font-style:normal}
.hero{padding-block:var(--d-padding,80px)}.hero>.wrap{max-width:var(--d-width,1180px);gap:var(--d-gap,40px);color:var(--d-custom-fg,inherit)}
@media(max-width:680px){.builder-section{padding-block:var(--d-mobile-padding,var(--d-padding,36px))}.hero{padding-block:var(--d-mobile-padding,var(--d-padding,40px))}.builder-section .cards,.builder-section .gallery-grid,.builder-section .stats-grid,.builder-section .split-layout,.hero>.wrap{grid-template-columns:1fr}.builder-section>.section-inner{padding-inline:18px}}
`;
