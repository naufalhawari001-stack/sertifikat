import {homeHeroConfig,HOME_HERO_CSS} from "../../lib/home-hero.ts";
import {esc,safeLink,safeColor,safeImage,defaultSite} from "./model.mjs";
import {articleContent,newsContent,ARTICLE_PUBLIC_CSS} from "./article.mjs";
import {renderCanvas,CANVAS_CSS} from "./canvas-render.mjs";
import {DESIGN_CSS,designAttributes} from "./design.mjs";
const text=v=>esc(v).replace(/\n/g,"<br>");
const anchor=(b,className="")=>b?.label&&safeLink(b.href)?'<a class="'+className+'" href="'+esc(safeLink(b.href))+'">'+esc(b.label)+'</a>':"";
const image=(v,alt="")=>safeImage(v)?'<img loading="lazy" src="'+esc(safeImage(v))+'" alt="'+esc(alt)+'">':"";
const CSS=`*{box-sizing:border-box}body{margin:0;color:#243247;font:16px/1.65 system-ui,sans-serif;background:var(--bg)}a{color:inherit}header{background:var(--primary);color:white}.wrap{max-width:1180px;margin:auto;padding:0 24px}.bar{display:flex;align-items:center;justify-content:space-between;gap:24px;min-height:78px;flex-wrap:wrap;padding-block:12px}.brand{font-size:22px;font-weight:800;text-decoration:none}.brand img{max-width:240px;max-height:64px;object-fit:contain}.nav{display:flex;align-items:center;gap:22px;flex-wrap:wrap}.nav a{text-decoration:none}.nav details{position:relative}.nav summary{cursor:pointer}.nav details div{position:absolute;z-index:5;background:var(--primary);padding:12px;min-width:190px;display:grid;gap:8px}.notice{padding:6px 20px;text-align:center;font-size:14px;background:#0003}.hero{color:white;background:var(--primary);padding:80px 0}.hero .wrap{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));align-items:center;gap:40px}.hero h1{font-size:clamp(2rem,5vw,3.7rem);line-height:1.12;margin:0 0 20px}.hero img{width:100%;border-radius:16px;max-height:480px;object-fit:cover}.hero p{font-size:18px}.section{padding:36px 0}.section h2{font-size:clamp(1.5rem,3vw,2.3rem);line-height:1.2}.section img{max-width:100%;max-height:600px;object-fit:contain;border-radius:12px}.cta{background:var(--primary);color:white;border-radius:14px;padding:30px}.btn{background:var(--accent);color:white;font-weight:700;display:inline-block;text-decoration:none;padding:12px 22px;border-radius:7px}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr));gap:18px}.card{background:white;color:#243247;border:1px solid #dce3eb;padding:20px;border-radius:10px}.faq{border-bottom:1px solid #ddd;padding:12px}.faq summary{font-weight:700;cursor:pointer}footer{background:var(--primary);color:white;padding:40px 0;margin-top:36px}.footlinks{display:flex;flex-wrap:wrap;gap:18px}.preview{padding:12px;background:#fff3cd;color:#342800;text-align:center}@media(max-width:680px){.nav{gap:12px}.nav details div{position:static}.hero{padding:40px 0}.bar{align-items:flex-start}.nav{width:100%}}`;
function navigation(menu){return (menu||[]).map(m=>m.children?.length?'<details><summary>'+esc(m.label)+'</summary><div>'+anchor(m)+m.children.map(x=>anchor(x)).join("")+'</div></details>':anchor(m)).join("")}
function block(b,preview=false,index=0,context={}){
 const attr=field=>preview?' data-studio-field="'+field+'"':"";
 const h=b.title?'<h2'+attr("title")+'>'+esc(b.title)+'</h2>':"",p=b.text?'<p'+attr("text")+'>'+text(b.text)+'</p>':"";
 switch(b.type){
 case "canvas":return renderCanvas(b.canvas,index,preview,context);
 case "divider":return '<hr>';
 case "image":return h+image(b.image,b.title)+p;
 case "split":return '<div class="split-layout"><div>'+h+p+anchor(b.button,"btn")+'</div>'+image(b.image,b.title)+'</div>';
 case "gallery":return h+p+'<div class="gallery-grid">'+(b.items||[]).filter(x=>safeImage(x.image)).map(x=>'<figure>'+image(x.image,x.title)+(x.title||x.text?'<figcaption><strong>'+esc(x.title)+'</strong><p>'+text(x.text)+'</p></figcaption>':'')+'</figure>').join("")+'</div>';
 case "stats":return h+p+'<div class="stats-grid">'+(b.items||[]).map(x=>'<div><strong>'+esc(x.title)+'</strong><span>'+text(x.text)+'</span></div>').join("")+'</div>';
 case "quote":return '<blockquote class="quote-panel">'+p+'<cite>'+esc(b.title)+'</cite></blockquote>';
 case "cta":return '<div class="cta">'+h+p+anchor(b.button,"btn")+'</div>';
 case "cards":return h+p+'<div class="cards">'+(b.items||[]).map(x=>'<article class="card">'+image(x.image,x.title)+'<h3>'+esc(x.title)+'</h3><p>'+text(x.text)+'</p></article>').join("")+'</div>';
 case "faq":return h+p+(b.items||[]).map(x=>'<details class="faq"><summary>'+esc(x.title)+'</summary><p>'+text(x.text)+'</p></details>').join("");
 default:return h+p+anchor(b.button,"btn");
 }
}
// Full-width original banner preview mirrors the public React component.
function legacyHero(raw,preview){
 const h=homeHeroConfig(raw),src=v=>esc(preview?"https://www.solusi-sertifikat.com"+v:v),field=name=>preview?' data-studio-field="'+name+'"':"";
 const picture='<picture class="ss-home-hero-picture">'+(h.mobileImage?'<source media="(max-width: 760px)" srcset="'+src(h.mobileImage)+'">':"")+'<img class="ss-home-hero-image" src="'+src(h.image)+'" alt="'+esc(h.alt)+'" width="1920" height="800"></picture>';
 const copy=h.mode==="overlay"&&(h.title||h.text||h.button)?'<div class="ss-home-hero-copy" data-position="'+h.position+'" data-align="'+h.align+'">'+(h.title?'<h1'+field("title")+'>'+esc(h.title)+'</h1>':"")+(h.text?'<p'+field("text")+'>'+esc(h.text)+'</p>':"")+(h.button?'<a class="ss-home-hero-cta" href="'+esc(h.button.href)+'">'+esc(h.button.label)+'</a>':"")+'</div>':"";
 return '<section class="ss-home-hero" data-home-hero'+(preview?' data-studio-node="hero"':"")+'><div class="ss-home-hero-body">'+(h.bannerLink?'<a class="ss-home-hero-link" href="'+esc(h.bannerLink)+'">'+picture+'</a>':picture)+copy+'</div></section>';
}
export function renderPage(page,site=defaultSite(),{preview=false,home=false,canonical="",newsList=null,query="",news=[],data={},legacyHome=false}={}){
 const hero=home&&site.hero?.title?site.hero:page.hero||{};
 const title=hero.title||page.title||site.brand;
 const seoTitle=page.seoTitle||page.title||site.brand;
 const description=page.description||hero.text||"";
 const ogImage=safeImage(page.ogImage)||safeImage(hero.image)||safeImage(site.logo)||"/logo-ss-long.png";
 const meta=(name,value,property=false)=>'<meta '+(property?'property':'name')+'="'+name+'" content="'+esc(value)+'">';
 const social=canonical&&!preview?'<link rel="canonical" href="'+esc(canonical)+'">'+meta("og:type",page.article?"article":"website",true)+meta("og:url",canonical,true)+meta("og:site_name",site.brand,true)+meta("og:title",page.ogTitle||seoTitle,true)+meta("og:description",page.ogDescription||description,true)+meta("og:image",new URL(ogImage,canonical).href,true)+meta("twitter:card","summary_large_image"): "";
 const menu=(page.article||newsList)&&!site.menu?.length?[{label:"Beranda",href:"/"},{label:"Layanan",href:"/layanan/"},{label:"Berita",href:"/berita/"},{label:"Kontak",href:"/kontak/"}]:site.menu;
 const node=id=>preview?' data-studio-node="'+id+'"':"";
 const hd=designAttributes(hero.design);
 const content=legacyHome?legacyHero(site.hero,preview)+'<section class="section" style="text-align:center;padding:42px 24px;background:#f8fafc;color:#64748b"><strong>Beranda website lama tetap aktif</strong><p>Bagian lain beranda asli tetap dipertahankan. Perubahan hero baru berlaku setelah terbit.</p></section>' :page.article?articleContent(page):newsList?newsContent(newsList,query):'<section class="hero'+hd.classes+'"'+hd.style+node("hero")+'><div class="wrap"><div><h1'+(preview?' data-studio-field="title"':"")+'>'+esc(title)+'</h1><p'+(preview?' data-studio-field="text"':"")+'>'+text(hero.text)+'</p>'+anchor(hero.button,"btn")+'</div>'+image(hero.image,title)+'</div></section>'+ (page.blocks||[]).map((b,i)=>{const d=designAttributes(b.design);return '<section class="section builder-section'+d.classes+'"'+d.style+node("block-"+i)+'><div class="section-inner">'+block(b,preview,i,{page,site,news,data})+'</div></section>'}).join("");
 const style='--primary:'+safeColor(site.primary,"#172b52")+';--accent:'+safeColor(site.accent,"#0d7490")+';--bg:'+safeColor(site.background,"#ffffff");
 return '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(seoTitle)+' | '+esc(site.brand)+'</title>'+meta("description",description)+social+(preview?'<meta name="robots" content="noindex,nofollow">':'')+'<style>'+CSS+DESIGN_CSS+CANVAS_CSS+HOME_HERO_CSS+(preview?'[data-studio-node]{cursor:pointer;position:relative}[data-studio-node]:hover{outline:3px solid #6097ec;outline-offset:-3px}[data-studio-node].studio-picked{outline:4px solid #3478ed;outline-offset:-4px}[data-studio-field][contenteditable=true]{cursor:text;outline:2px dashed #3478ed;outline-offset:4px}':'')+((page.article||newsList)?ARTICLE_PUBLIC_CSS:"")+'</style></head><body'+(preview?' class="free-preview"':'')+' style="'+style+'">'+(preview?'<div class="preview">Preview draft — belum dipublikasikan</div>':'')+'<header'+node("header")+'>'+(site.headerNote?'<div class="notice">'+esc(site.headerNote)+'</div>':'')+'<div class="wrap bar"><a class="brand" href="/">'+(image(site.logo||((page.article||newsList)?"/logo-ss-long.png":""),site.brand)||esc(site.brand))+'</a><nav class="nav" aria-label="Navigasi utama"'+node("menu")+'>'+navigation(menu)+'</nav></div></header><main>'+content+'</main><footer'+node("footer")+'><div class="wrap"><strong>'+esc(site.brand)+'</strong><p>'+text(site.footerText)+'</p><div class="footlinks">'+(site.footerLinks||[]).map(x=>anchor(x)).join("")+'</div></div></footer>'+(preview?"":'<script src="/_ss/visit.js?v=4" defer></script>')+'</body></html>';
}

