import {cleanCanvas} from "./canvas-model.mjs";
import {esc,safeImage,safeLink} from "./model.mjs";
export const CANVAS_CSS=`
.free-canvas{position:relative;height:var(--height-d);isolation:isolate;overflow:hidden}
.free-node{position:absolute;left:var(--x-d);top:var(--y-d);width:var(--w-d);height:var(--h-d);min-width:0;min-height:0}
.free-motion,.free-inner{width:100%;height:100%;position:relative}.free-inner{display:flex;align-items:center;justify-content:var(--justify);text-align:var(--align);font-size:var(--font);font-weight:var(--weight);background:var(--surface);color:var(--color);border-radius:var(--radius);opacity:var(--opacity);transform:rotate(var(--rotation));white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.18}
.free-inner:not(.free-group){overflow:hidden}.free-inner img{width:100%;height:100%;object-fit:cover;border-radius:inherit}.free-inner a{display:flex;align-items:center;justify-content:center;width:100%;height:100%;padding:5px;text-decoration:none;color:inherit}
.free-node[data-trigger="load"]>.free-motion,.free-node[data-trigger="scroll"].motion-visible>.free-motion,.free-node[data-trigger="hover"]:hover>.free-motion,.free-node[data-trigger="hover"]:focus-within>.free-motion{animation:var(--animation)}
body.free-preview .free-node>.free-motion{animation:none}
body.free-preview .free-node.motion-test>.free-motion{animation:var(--animation)}
.free-preview .free-node{cursor:move;touch-action:none;outline:1px dashed #7698cf;outline-offset:-1px}
.free-preview .free-node[data-picked="1"]{outline:2px solid #245df0;outline-offset:0;z-index:100}
.free-preview .free-node[data-picked="1"]> .free-resize{display:block}.free-resize{display:none;position:absolute;right:-2px;bottom:-2px;width:26px;height:26px;background:#245df0;color:#fff;border:2px solid white;border-radius:4px;cursor:nwse-resize;z-index:102;touch-action:none;text-align:center;font:18px/22px system-ui}
@media(max-width:1024px){.free-canvas{height:var(--height-t)}.free-node{left:var(--x-t);top:var(--y-t);width:var(--w-t);height:var(--h-t)}}
@media(max-width:680px){.free-canvas{height:var(--height-p)}.free-node{left:var(--x-p);top:var(--y-p);width:var(--w-p);height:var(--h-p)}}
@media(prefers-reduced-motion:reduce){.free-node>.free-motion,body.free-preview .free-node.motion-test>.free-motion{animation:none!important}}
`;
export function renderCanvas(raw,index,preview){
 let c;try{c=cleanCanvas(raw,{safeLink,safeImage})}catch{return preview?'<p>Struktur kanvas tidak valid.</p>':""}
 const styles=[],children=new Map();for(const n of c.nodes){const a=children.get(n.parent)||[];a.push(n);children.set(n.parent,a)}
 function render(parent){return (children.get(parent)||[]).map(n=>{
  const a=n.desktop,t=n.tablet||a,p=n.phone||t;
  const v=[["d",a],["t",t],["p",p]].map(([d,r])=>Object.entries(r).map(([k,x])=>"--"+k+"-"+d+":"+x+"%").join(";")).join(";");
  const id="motion-"+index+"-"+n.id,m=n.motion;
  if(m.trigger!=="none")styles.push("@keyframes "+id+"{"+m.frames.map(f=>f.at+"%{transform:translate("+f.x+"px,"+f.y+"px) scale("+f.scale+") rotate("+f.rotate+"deg);opacity:"+f.opacity+"}").join("")+"}");
  const style=v+";--surface:"+(n.transparent?"transparent":n.background)+";--color:"+n.color+";--radius:"+n.radius+"px;--font:"+n.font+"px;--weight:"+n.weight+";--align:"+n.align+";--justify:"+({left:"flex-start",center:"center",right:"flex-end"}[n.align])+";--opacity:"+n.opacity+";--rotation:"+n.rotation+"deg;--animation:"+(m.trigger==="none"?"none":id+" "+m.duration+"ms "+m.easing+" "+m.delay+"ms "+m.iterations+" "+m.direction+" both");
  let content=n.type==="group"?render(n.id):n.type==="image"?(n.image?'<img src="'+esc(n.image)+'" alt="'+esc(n.text||n.name)+'" loading="lazy">':preview?"Pilih gambar":""):n.type==="button"&&n.href?'<a href="'+esc(n.href)+'">'+esc(n.text)+'</a>':n.type==="shape"?"":esc(n.text);
  if(preview&&!content)content='<span aria-hidden="true">'+esc(n.name||n.type)+'</span>';
  return '<div class="free-node" data-trigger="'+m.trigger+'"'+(preview?' data-canvas-node="'+n.id+'"':'')+' style="'+esc(style)+'"><div class="free-motion"><div class="free-inner'+(n.type==="group"?" free-group":"")+'">'+content+'</div></div>'+(preview?'<span data-canvas-resize class="free-resize" aria-hidden="true">↘</span>':'')+'</div>';
 }).join("")}
 const html=render("");
 return (styles.length?"<style>"+styles.join("")+"</style>":"")+'<div class="free-canvas" style="--height-d:'+c.height.desktop+'px;--height-t:'+c.height.tablet+'px;--height-p:'+c.height.phone+'px">'+(html||(preview?'<p style="padding:20px">Tambahkan layer dari panel properti.</p>':""))+'</div>';
}
