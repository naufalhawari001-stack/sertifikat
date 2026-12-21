import test from "node:test";
import assert from "node:assert/strict";
import {cleanCanvas,motion} from "./canvas-model.mjs";
import {parsePage,defaultSite} from "./model.mjs";
import {renderPage} from "./render.mjs";
import {STUDIO_SCRIPT} from "./studio.mjs";
const n=(id,type,parent="",props={})=>({id,type,parent,...props});
const page=nodes=>parsePage(new URLSearchParams({title:"Kanvas",block0_type:"canvas",block0_canvas:JSON.stringify({height:{desktop:640,phone:800},nodes})}));
test("canvas roundtrip nested groups and independent responsive coordinates",()=>{
 const p=page([n("ng","group"),n("ns","group","ng"),n("nt","text","ns",{desktop:{x:30,y:15,w:55,h:70},phone:{x:4,y:5,w:90,h:70},text:"Isi"})]);
 const c=p.blocks[0].canvas;assert.equal(c.nodes[2].parent,"ns");assert.deepEqual(c.nodes[2].desktop,{x:30,y:15,w:55,h:70});assert.equal(c.nodes[2].phone.w,90);assert.equal(c.height.phone,800);
 const html=renderPage(p,defaultSite(),{preview:true});assert.match(html,/data-canvas-node="ng".*data-canvas-node="ns".*data-canvas-node="nt"/s);assert.match(html,/--x-d:30%;.*--x-p:4%/);assert.match(html,/--height-p:800px/);
 const pub=renderPage(p);assert.ok(!pub.includes('data-canvas-node="nt"'));assert.ok(!pub.includes("data-canvas-resize"));assert.match(pub,/Isi/);
});
test("canvas invalid parent, cycles, excessive nesting and duplicate IDs fail closed",()=>{
 for(const nodes of [[n("na","group","nb"),n("nb","group","na")],[n("na","text","nb"),n("nb","image")],[n("na","text","nx")],[n("na","text"),n("na","group")],Array.from({length:7},(_,i)=>n("n"+i,"group",i?"n"+(i-1):"")),Array.from({length:33},(_,i)=>n("n"+i,"text"))])assert.throws(()=>page(nodes));
});
test("canvas restricts content, geometry, links, media, style and motion parameters",()=>{
 const p=page([n("na","button","",{text:"<script>alert(1)</script>",href:"javascript:alert(1)",image:"https://evil.test/x.png",background:"red;position:fixed",desktop:{x:90,y:-9,w:99,h:999},motion:{trigger:"scroll",duration:999999,easing:"linear;url(evil)",frames:[{at:0,opacity:-4,x:900},{at:50,rotate:99999,scale:8},{at:100}]}})]);
 const node=p.blocks[0].canvas.nodes[0];assert.equal(node.href,"");assert.equal(node.image,"");assert.equal(node.background,"#172b52");assert.deepEqual(node.desktop,{x:1,y:0,w:99,h:100});assert.equal(node.motion.duration,10000);assert.equal(node.motion.frames[0].opacity,0);assert.equal(node.motion.frames[1].scale,3);
 const html=renderPage(p);assert.match(html,/&lt;script&gt;/);assert.ok(!html.includes("javascript:alert"));assert.ok(!html.includes("position:fixed"));assert.ok(!html.includes("url(evil)"));assert.match(html,/@keyframes motion-0-na\{0%\{/);assert.match(html,/50%\{transform:/);assert.match(html,/data-trigger="scroll"/);assert.match(html,/prefers-reduced-motion/);
 assert.throws(()=>cleanCanvas("{bad"));
});
test("animation keyframes canonical, bounded, and inspector script compiles",()=>{
 const m=motion({trigger:"hover",frames:Array.from({length:8},(_,i)=>({at:10+i*10}))});assert.equal(m.frames.length,8);assert.equal(m.frames.at(0).at,0);assert.equal(m.frames.at(-1).at,100);assert.doesNotThrow(()=>new Function(STUDIO_SCRIPT));
});
