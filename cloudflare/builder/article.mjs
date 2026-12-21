import {esc,safeLink,safeImage,validSlug,defaultPage} from "./model.mjs";
import {validateRich,richHTML,richPlain,richHasContent} from "./rich.mjs";

export const ARTICLE_BASE="/admin/cms/articles";
export const articlesRoute=path=>typeof path==="string"&&/^\/berita\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path)&&path.length<=88;
export const articleEditUrl=key=>ARTICLE_BASE+"/edit?key="+encodeURIComponent(key);
const limit=(v,n)=>String(v??"").trim().slice(0,n);
export const validDate=value=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+"T00:00:00Z"))&&new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value;
export const slugOf=doc=>typeof doc?.slug==="string"?doc.slug:doc?.slug?.current;
export const articleSlug=page=>articlesRoute(page?.route)?page.route.slice(8):"";
export const coverFor=(doc,media)=>{const ref=doc?.mainImage?.asset?._ref;return typeof ref==="string"?media.find(x=>x.url.startsWith("/migrated-media/"+ref+"."))?.url||"":"";};
function inline(input){
 const value=String(input??""),pattern=/\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|~~([^~\n]+)~~|`([^`\n]+)`|\[([^\]\n]+)\]\(([^\s)]+)\)/g;
 let out="",end=0;
 for(const m of value.matchAll(pattern)){
  out+=esc(value.slice(end,m.index));
  if(m[1]!==undefined)out+="<strong>"+esc(m[1])+"</strong>";
  else if(m[2]!==undefined)out+="<em>"+esc(m[2])+"</em>";
  else if(m[3]!==undefined)out+="<s>"+esc(m[3])+"</s>";
  else if(m[4]!==undefined)out+="<code>"+esc(m[4])+"</code>";
  else {const href=safeLink(m[6]);out+=href?'<a href="'+esc(href)+'" rel="noopener noreferrer">'+esc(m[5])+'</a>':esc(m[5]);}
  end=m.index+m[0].length;
 }
 return out+esc(value.slice(end));
}
export function renderArticleBody(body){
 const lines=String(body||"").slice(0,60000).replace(/\r\n?/g,"\n").split("\n");
 let out="",paragraph=[],list="",quote=[];
 const flush=()=>{if(paragraph.length){out+="<p>"+paragraph.map(inline).join("<br>")+"</p>";paragraph=[]}if(list){out+="</"+list+">";list=""}if(quote.length){out+="<blockquote>"+quote.map(inline).join("<br>")+"</blockquote>";quote=[]}};
 for(const line of lines){
  if(!line.trim()){flush();continue}
  const heading=line.match(/^#{1,3}\s+(.+)$/),bullet=line.match(/^\s*[-*+]\s+(.+)$/),number=line.match(/^\s*\d+\.\s+(.+)$/),q=line.match(/^>\s?(.*)$/);
  if(heading){flush();const level=line.startsWith("###")?3:2;out+="<h"+level+">"+inline(heading[1])+"</h"+level+">";continue}
  if(bullet||number){const kind=bullet?"ul":"ol";if(list!==kind){flush();out+="<"+kind+">";list=kind}out+="<li>"+inline((bullet||number)[1])+"</li>";continue}
  if(q){if(paragraph.length||list)flush();quote.push(q[1]);continue}
  if(list||quote.length)flush();
  paragraph.push(line);
 }
 flush();return out;
}
export function portableMarkdown(value){
 if(typeof value==="string")return value;
 if(!Array.isArray(value))return "";
 return value.filter(b=>b?._type==="block"||Array.isArray(b?.children)).map(b=>{
  const defs=new Map((b.markDefs||[]).map(d=>[d._key,d]));
  const body=(b.children||[]).map(c=>{
   let t=String(c.text??"");if(!t)return "";
   for(const mark of c.marks||[]){
    if(mark==="strong")t="**"+t+"**";else if(mark==="em")t="*"+t+"*";else if(mark==="strike-through")t="~~"+t+"~~";else if(mark==="code")t="`"+t+"`";else{const href=safeLink(defs.get(mark)?.href);if(href)t="["+t+"]("+href+")"}
   }
   return t;
  }).join("");
  if(!body)return "";
  if(b.listItem==="bullet")return "- "+body;
  if(b.listItem==="number")return "1. "+body;
  if(b.style==="blockquote")return "> "+body;
  if(/^h[123456]$/.test(b.style||""))return (b.style==="h1"||b.style==="h2"?"## ":"### ")+body;
  return body;
 }).filter(Boolean).join("\n");
}
export function articleFromLegacy(doc,media){
 const slug=slugOf(doc);
 if(!validSlug(slug)||!doc.title)throw Error("Judul atau URL arsip tidak valid.");
 const cover=coverFor(doc,media),date=String(doc.publishedAt||"").slice(0,10);
 return {...defaultPage(),title:limit(doc.title,160),route:"/berita/"+slug,description:limit(doc.excerpt,300),hero:{...defaultPage().hero,image:cover},article:{body:portableMarkdown(doc.body),category:limit(doc.category,80),author:"",date:validDate(date)?date:"",alt:limit(doc.mainImage?.alt,160)}};
}
export function parseArticle(form,{publish=false}={}){
 const title=limit(form.get("title"),160),slug=String(form.get("slug")||"").trim();
 if(!title)throw Error("Judul artikel wajib diisi.");
 if(!validSlug(slug))throw Error("URL artikel tidak valid. Gunakan huruf kecil, angka dan tanda hubung.");
 let rich=null;
 const raw=form.get("rich");
 if(raw){try{rich=validateRich(JSON.parse(raw))}catch(e){throw Error("Editor visual: "+e.message)}}
 const body=rich?richPlain(rich):String(form.get("content")||"").replace(/\r\n?/g,"\n").trim();
 if(body.length>60000)throw Error("Isi artikel maksimal 60.000 karakter.");
 if(publish&&!(rich?richHasContent(rich):body))throw Error("Isi artikel wajib diisi sebelum diterbitkan.");
 let date=String(form.get("date")||"");if(date&&!validDate(date))throw Error("Tanggal artikel tidak valid.");
 if(publish&&!date)date=new Date().toISOString().slice(0,10);
 const cover=safeImage(form.get("cover"));
 if(form.get("cover")&&!cover)throw Error("Gambar sampul tidak valid.");
 const ogImage=safeImage(form.get("ogImage"));if(form.get("ogImage")&&!ogImage)throw Error("Gambar Open Graph tidak valid.");
 return {...defaultPage(),title,route:"/berita/"+slug,description:limit(form.get("excerpt"),300),seoTitle:limit(form.get("seoTitle"),160),ogTitle:limit(form.get("ogTitle"),160),ogDescription:limit(form.get("ogDescription"),300),ogImage,hero:{...defaultPage().hero,image:cover},article:{body,...(rich?{rich}:{}),category:limit(form.get("category"),80),author:limit(form.get("author"),80),date,alt:limit(form.get("alt"),160)}};
}
export function articleContent(page){
 const a=page.article||{},cover=safeImage(page.hero?.image),date=validDate(a.date)?new Date(a.date+"T00:00:00Z").toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}):"";
 const meta=[a.category,a.author,date].filter(Boolean).map(esc).join(" · ");
 return '<article class="ss-public-article"><div class="article-title"><div class="wrap"><div class="article-crumb"><a href="/">Beranda</a> / <a href="/berita/">Berita</a></div><h1>'+esc(page.title)+'</h1>'+(page.description?'<p>'+esc(page.description)+'</p>':'')+'</div></div><div class="article-reading">'+(meta?'<p class="article-meta">'+meta+'</p>':'')+(cover?'<img class="article-cover" src="'+esc(cover)+'" alt="'+esc(a.alt||page.title)+'">':'')+'<div class="article-prose">'+(Array.isArray(a.rich)?richHTML(a.rich):renderArticleBody(a.body))+'</div><div class="article-back"><a href="/berita/">← Kembali ke berita</a></div></div></article>';
}
export const ARTICLE_PUBLIC_CSS=`
.article-title{background:#1e2338;color:white;padding:46px 0}.article-title h1{font-size:clamp(1.95rem,4vw,3.2rem);line-height:1.18;margin:14px 0}.article-title p{max-width:820px;font-size:1.1rem;color:#dce3ee}.article-crumb{font-size:13px;color:#c8d5e5}.article-crumb a{color:#dce8f5}.article-reading{max-width:900px;margin:auto;padding:30px 24px 52px}.article-meta{font-size:14px;font-weight:650;color:#52647b;margin:0 0 18px}.article-cover{display:block;width:100%;max-height:480px;object-fit:cover;border-radius:12px;margin-bottom:30px}.article-prose{font-size:18px;line-height:1.8;color:#34445a;overflow-wrap:anywhere}.article-prose h2,.article-prose h3{color:#1e2338;line-height:1.3;margin:1.7em 0 .6em}.article-prose p{margin:0 0 1.2em}.article-prose ul,.article-prose ol{padding-left:1.6em}.article-prose blockquote{border-left:4px solid var(--accent);padding:12px 18px;background:#f2f6fa;margin:18px 0}.article-prose a{color:#095ca2;text-decoration:underline}.article-prose figure{margin:24px 0}.article-prose figure img{max-width:100%;height:auto;display:block;margin:auto;border-radius:8px}.article-prose figcaption{font-size:.84em;color:#64748b;text-align:center;margin-top:7px}.article-prose code{background:#edf0f5;padding:2px 5px;border-radius:4px}.article-back{margin-top:36px;border-top:1px solid #dae2e9;padding-top:20px;color:#095ca2}.news-list{padding:40px 24px 65px;max-width:1180px;margin:auto}.news-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:22px}.news-card{display:flex;flex-direction:column;border:1px solid #dfe5ec;border-radius:13px;overflow:hidden;background:white;text-decoration:none;color:#1e2338}.news-card:hover{box-shadow:0 6px 22px #14213618}.news-card img{width:100%;height:190px;object-fit:cover}.news-card .news-no-image{height:190px;background:#e9edf3;display:grid;place-items:center;color:#64748b}.news-card .news-copy{padding:20px;flex:1}.news-copy small{color:#167252;font-weight:700}.news-copy h2{font-size:1.23rem;line-height:1.35;margin:10px 0}.news-copy p{font-size:15px;color:#637084}.news-search{display:flex;gap:8px;margin:0 0 24px;max-width:520px}.news-search input{font:inherit;border:1px solid #c5d0dc;border-radius:7px;padding:10px;min-width:0;flex:1}.news-search button{background:#1e2338;color:white;border:0;border-radius:7px;padding:10px 16px;font:inherit;cursor:pointer}
`;
export function newsContent(items,q=""){
 return '<section class="article-title"><div class="wrap"><div class="article-crumb"><a href="/">Beranda</a> / Berita</div><h1>Berita &amp; Artikel</h1><p>Informasi terbaru seputar regulasi, sertifikasi, dan dunia konstruksi.</p></div></section><div class="news-list"><form class="news-search" method="get" action="/berita/"><input aria-label="Cari berita" name="q" value="'+esc(q)+'" maxlength="120" placeholder="Cari berita…"><button>Cari</button></form><div class="news-grid">'+items.map(x=>'<a class="news-card" href="'+esc(x.route)+'/">'+(safeImage(x.image)?'<img loading="lazy" src="'+esc(x.image)+'" alt="'+esc(x.title)+'">':'<div class="news-no-image">Berita</div>')+'<div class="news-copy"><small>'+esc([x.category||"Berita",x.date].filter(Boolean).join(" · "))+'</small><h2>'+esc(x.title)+'</h2><p>'+esc(x.description)+'</p><b>Baca selengkapnya →</b></div></a>').join("")+'</div>'+(!items.length?'<p>Tidak ada berita yang cocok.</p>':'')+'</div>';
}
