import {cleanCanvas} from "./canvas-model.mjs";
import {tokens,layout} from "./experience-model.mjs";
import {esc,safeImage,safeLink} from "./model.mjs";
export const CANVAS_CSS=`
.free-canvas{position:relative;height:var(--height-d);isolation:isolate;overflow:hidden}
.free-node{position:absolute;left:var(--x-d);top:var(--y-d);width:var(--w-d);height:var(--h-d);min-width:0;min-height:0}
.free-motion,.free-inner{width:100%;height:100%;position:relative}.free-inner{display:flex;align-items:center;justify-content:var(--justify);text-align:var(--align);font-size:var(--font);font-weight:var(--weight);background:var(--surface);color:var(--color);border-radius:var(--radius);opacity:var(--opacity);transform:rotate(var(--rotation));white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.18}
.free-inner:not(.free-group){overflow:hidden}.free-inner img{width:100%;height:100%;object-fit:cover;border-radius:inherit}.free-inner a,.free-inner button.free-action{display:flex;align-items:center;justify-content:center;width:100%;height:100%;padding:5px;text-decoration:none;color:inherit}.free-inner button.free-action{border:0;background:transparent;font:inherit;cursor:pointer}
.free-node[data-trigger="load"]>.free-motion,.free-node[data-trigger="scroll"].motion-visible>.free-motion,.free-node[data-trigger="hover"]:hover>.free-motion,.free-node[data-trigger="hover"]:focus-within>.free-motion,.free-node.motion-test>.free-motion{animation:var(--animation)}
body.free-preview .free-node>.free-motion{animation:none}
body.free-preview .free-node.motion-test>.free-motion{animation:var(--animation)}
.free-node[hidden]{display:none!important}.free-node[data-interaction-event="click"]{cursor:pointer}.free-node:focus-visible{outline:2px solid currentColor;outline-offset:3px}.free-preview .free-node[data-start-hidden="1"]{outline-style:dotted}
.free-preview .free-node[data-canvas-node]{cursor:move;touch-action:none;outline:1px dashed #7698cf;outline-offset:-1px}
.free-preview .free-node[data-picked="1"]{outline:2px solid #245df0;outline-offset:0;z-index:100}
.free-preview .free-node[data-picked="1"]> .free-resize{display:block}.free-resize{display:none;position:absolute;right:-2px;bottom:-2px;width:26px;height:26px;background:#245df0;color:#fff;border:2px solid white;border-radius:4px;cursor:nwse-resize;z-index:102;touch-action:none;text-align:center;font:18px/22px system-ui}
.free-collection{display:grid;grid-template-columns:repeat(var(--collection-cols),minmax(0,1fr));gap:var(--token-spacing,12px);width:100%;height:100%;overflow:auto;padding:4px;text-align:left;align-content:start;white-space:normal}.free-collection article{border:1px solid #dce3ed;border-radius:var(--token-radius,12px);overflow:hidden;background:var(--token-surface,#fff);color:var(--token-ink,#172b52);font-size:14px}.free-collection img{width:100%;height:120px;object-fit:cover}.free-collection h3{font-size:16px;margin:10px}.free-collection p{margin:10px;font-size:13px}.free-collection article a{display:block;height:auto;text-decoration:none;padding:0}

@media(prefers-reduced-motion:reduce){.free-node>.free-motion,body.free-preview .free-node.motion-test>.free-motion{animation:none!important}}
`;
const flexAlign={start:"flex-start",end:"flex-end",center:"center",stretch:"stretch",between:"space-between"};
const deviceLayouts=(l={})=>[l.desktop||layout(),l.tablet||l.desktop||layout(),l.phone||l.tablet||l.desktop||layout()];
function rules(scope,container,layouts){
 return deviceLayouts(layouts).map((l,i)=>{
  const d=["d","t","p"][i],selector=scope+' [data-layout-container="'+container+'"]',root=container==="root"?scope:selector;
  const gap=l.tokenGap?"var(--token-spacing)":l.gap+"px",flow=l.mode!=="free";
  const common=root+"{display:"+(l.mode==="grid"?"grid":flow?"flex":"block")+";padding:"+(flow?l.padding:0)+"px;gap:"+gap+";align-items:"+flexAlign[l.align]+";justify-content:"+flexAlign[l.justify]+";flex-direction:"+(l.mode==="column"?"column":"row")+";flex-wrap:"+(l.wrap?"wrap":"nowrap")+";grid-template-columns:repeat("+l.columns+",minmax(0,1fr));grid-auto-rows:minmax(40px,1fr);}";
  return common+root+">.free-node{position:"+(flow?"relative":"absolute")+";left:"+(flow?"auto":"var(--x-"+d+")")+";top:"+(flow?"auto":"var(--y-"+d+")")+";width:"+(l.mode==="grid"?"100%":"var(--w-"+d+")")+";height:"+(l.mode==="grid"?"100%":"var(--h-"+d+")")+";flex:0 0 auto;}";
 });
}
function value(path,context,fallback,record){if(!path)return fallback;const [source,field]=path.split(".");const list=context.data?.[source]||(source==="news"?context.news:undefined);if(list){const item=record?list.find(x=>x.slug===record):list[0],v=item?.[field];return typeof v==="string"&&v?v:fallback}const map={"page.title":context.page?.title,"page.description":context.page?.description,"page.hero.title":context.page?.hero?.title,"page.ogImage":context.page?.ogImage,"page.hero.image":context.page?.hero?.image,"page.hero.button.href":context.page?.hero?.button?.href,"page.route":context.page?.route,"site.brand":context.site?.brand,"site.headerNote":context.site?.headerNote,"site.logo":context.site?.logo,"news.title":context.news?.[0]?.title,"news.description":context.news?.[0]?.description,"news.category":context.news?.[0]?.category,"news.date":context.news?.[0]?.date,"news.image":context.news?.[0]?.image,"news.href":context.news?.[0]?.href};return typeof map[path]==="string"&&map[path]?map[path]:fallback}
function newsCards(n,context,preview){const c=n.collection,needle=c.search.toLowerCase(),source=context.data?.[c.source]||(c.source==="news"?context.news:[])||[];const list=source.filter(p=>(!c.category||p.category.toLowerCase()===c.category.toLowerCase())&&(!needle||[p.title,p.description,p.category].some(v=>String(v||"").toLowerCase().includes(needle)))).sort((a,b)=>c.sort==="title-asc"?a.title.localeCompare(b.title):c.sort==="title-desc"?b.title.localeCompare(a.title):c.sort==="oldest"?a.date.localeCompare(b.date):b.date.localeCompare(a.date)).slice(0,c.limit);return '<div class="free-collection" style="--collection-cols:'+n.collection.columns+'">'+(list.length?list.map(p=>'<article><a href="'+esc(safeLink(p.href)||"/")+'">'+(n.collection.image&&safeImage(p.image)?'<img loading="lazy" src="'+esc(safeImage(p.image))+'" alt="">':"")+'<h3>'+esc(p.title)+'</h3>'+(n.collection.description?'<p>'+esc(p.description||"")+'</p>':"")+'</a></article>').join(""):(preview?'<p>Tidak ada konten publik yang cocok dengan koleksi ini.</p>':""))+'</div>'}
export function renderCanvas(raw,index,preview,context={}){
 let c;try{c=cleanCanvas(raw,{safeLink,safeImage})}catch{return preview?'<p>Struktur kanvas tidak valid.</p>':""}
 const styles=[],scope='.free-canvas[data-canvas-scope="c'+index+'"]',designTokens=tokens(context.site?.tokens),cssRules=rules(scope,"root",c.layouts);
 const tokenStyle=Object.entries(designTokens).map(([k,v])=>"--token-"+k+":"+v+(typeof v==="number"?"px":"")).join(";");
 function tree(nodes,parent="",prefix="",editable=true){
  return nodes.filter(n=>n.parent===parent).map(n=>{
   const key=prefix+n.id,a=n.desktop,t=n.tablet||a,p=n.phone||t;
   const v=[["d",a],["t",t],["p",p]].map(([d,r])=>Object.entries(r).map(([k,x])=>"--"+k+"-"+d+":"+x+"%").join(";")).join(";");
   const id="motion-"+index+"-"+key,m=n.motion;
   if(m.trigger!=="none")styles.push("@keyframes "+id+"{"+m.frames.map(f=>f.at+"%{transform:translate("+f.x+"px,"+f.y+"px) scale("+f.scale+") rotate("+f.rotate+"deg);opacity:"+f.opacity+"}").join("")+"}");
   const color=n.tokens.color?"var(--token-"+n.tokens.color+")":n.color,surface=n.transparent?"transparent":n.tokens.background?"var(--token-"+n.tokens.background+")":n.background;
   const style=v+";--surface:"+surface+";--color:"+color+";--radius:"+(n.tokens.radius?"var(--token-radius)":n.radius+"px")+";--font:"+(n.tokens.font?"var(--token-font)":n.font+"px")+";--weight:"+n.weight+";--align:"+n.align+";--justify:"+({left:"flex-start",center:"center",right:"flex-end"}[n.align])+";--opacity:"+n.opacity+";--rotation:"+n.rotation+"deg;--animation:"+(m.trigger==="none"?"none":id+" "+m.duration+"ms "+m.easing+" "+m.delay+"ms "+m.iterations+" "+m.direction+" both");
   const text=value(n.binding.text,context,n.text,n.binding.record),image=safeImage(value(n.binding.image,context,n.image,n.binding.record)),href=safeLink(value(n.binding.href,context,n.href,n.binding.record));
   let content="",layoutId="",layoutSettings=n.layouts;
   if(n.type==="group"){content=tree(nodes,n.id,prefix,editable);layoutId=key}
   else if(n.type==="instance"){
    const variant=context.site?.symbols?.find(s=>s.id===n.component)?.variants?.find(x=>x.id===n.variant);
    let source=n.snapshot;try{if(variant)source=cleanCanvas({nodes:variant.nodes},{safeImage,safeLink,allowInstances:false}).nodes}catch{}
    content=tree(source,"",key+"-",false);layoutId=key;layoutSettings=variant?.layouts||n.snapshotLayout; // one bounded, non-recursive definition expansion
   }else if(n.type==="collection")content=newsCards(n,context,preview);
   else if(n.type==="image")content=image?'<img src="'+esc(image)+'" alt="'+esc(text||n.name)+'" loading="lazy">':preview?"Pilih gambar":"";
   else if(n.type==="button")content=n.interaction.event==="click"?'<button class="free-action" type="button">'+esc(text)+'</button>':href?'<a href="'+esc(href)+'">'+esc(text)+'</a>':esc(text);
   else if(n.type!=="shape")content=esc(text);
   if(layoutId){const rs=rules(scope,layoutId,layoutSettings);rs.forEach((s,i)=>cssRules[i]+=s)}
   if(preview&&!content)content='<span aria-hidden="true">'+esc(n.name||n.type)+'</span>';
   const it=n.interaction,inter=it.event!=="none"?' data-interaction-event="'+it.event+'" data-interaction-target="'+prefix+it.target+'" data-interaction-action="'+it.action+'"'+(!preview&&it.event==="click"&&n.type!=="button"?' tabindex="0" role="button"':!preview&&it.event==="focus"?' tabindex="0"':""):"";
   return '<div class="free-node" data-node-key="'+key+'" data-trigger="'+m.trigger+'"'+inter+(n.hiddenInitially?' data-start-hidden="1"'+(!preview?' hidden':''):"")+(preview&&editable?' data-canvas-node="'+n.id+'"':'')+' style="'+esc(style)+'"><div class="free-motion"><div class="free-inner'+(layoutId?" free-group":"")+'"'+(layoutId?' data-layout-container="'+layoutId+'"':"")+'>'+content+'</div></div>'+(preview&&editable?'<span data-canvas-resize class="free-resize" aria-hidden="true">↘</span>':'')+'</div>';
  }).join("");
 }
 const html=tree(c.nodes);
 const media=scope+"{height:var(--height-d)}"+cssRules[0]+"@media(max-width:"+c.breakpoints.tablet+"px){"+scope+"{height:var(--height-t)}"+cssRules[1]+"}@media(max-width:"+c.breakpoints.phone+"px){"+scope+"{height:var(--height-p)}"+cssRules[2]+scope+" .free-collection{grid-template-columns:1fr}}";
 return '<style>'+media+styles.join("")+'</style><div class="free-canvas" data-canvas-scope="c'+index+'" data-layout-container="root" style="--height-d:'+c.height.desktop+'px;--height-t:'+c.height.tablet+'px;--height-p:'+c.height.phone+'px;'+tokenStyle+'">'+(html||(preview?'<p style="padding:20px">Tambahkan layer dari panel properti.</p>':""))+'</div>';
}
