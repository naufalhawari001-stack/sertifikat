import test from "node:test";
import assert from "node:assert/strict";
import {parseSite,parsePage,defaultSite} from "./model.mjs";
import {renderPage} from "./render.mjs";
import {canvasNews} from "./cms-data.mjs";
import {needsNews} from "./experience-model.mjs";
import {STUDIO_SCRIPT} from "./studio.mjs";
const n=(id,type,parent="",props={})=>({id,type,parent,...props});
const parse=(nodes,config={})=>parsePage(new URLSearchParams({title:"Judul Binding",description:"Deskripsi halaman",block0_type:"canvas",block0_canvas:JSON.stringify({...config,nodes})}));
const variant=[n("na","group","",{desktop:{x:0,y:0,w:100,h:100},layouts:{desktop:{mode:"column",gap:8}}}),n("nb","text","na",{text:"Variant A",tokens:{color:"accent",font:true},binding:{text:"page.title"}})];
test("global component variants validate and update existing instance, with fallback",()=>{
 const site=parseSite(new URLSearchParams({brand:"Brand",token_accent:"#aa2244",token_font:"32",site_symbols:JSON.stringify([{id:"c1",name:"Feature",variants:[{id:"v1",name:"A",nodes:variant},{id:"v2",name:"B",nodes:[n("nq","text","",{text:"Variant B"})]}]}])}));
 const p=parse([n("ni","instance","",{component:"c1",variant:"v1",snapshot:[n("nf","text","",{text:"Fallback"})]})]);
 const html=renderPage(p,site);assert.match(html,/--token-accent:#aa2244/);assert.match(html,/--color:var\(--token-accent\)/);assert.match(html,/--font:var\(--token-font\)/);assert.match(html,/data-node-key="ni-nb"/);assert.match(html,/Judul Binding/);assert.match(html,/flex-direction:column/);
 const altered=structuredClone(site);altered.symbols[0].variants[0].nodes[1].binding={text:""};altered.symbols[0].variants[0].nodes[1].text="Updated globally";
 assert.match(renderPage(p,altered),/Updated globally/);assert.match(renderPage(p,defaultSite()),/Fallback/);
 const evil={id:"c1",variants:[{id:"v1",nodes:[n("ni","instance","",{component:"c1",variant:"v1",snapshot:variant})]}]};
 assert.throws(()=>parseSite(new URLSearchParams({site_symbols:JSON.stringify([evil])})));
});
test("auto layout and custom breakpoints scoped, binding allows only whitelisted public fields",()=>{
 const p=parse([n("ng","group","",{layouts:{desktop:{mode:"grid",columns:4,tokenGap:true},phone:{mode:"column"}}}),n("nx","text","ng",{binding:{text:"page.description",image:"secret.token"},interaction:{event:"click",target:"ny",action:"toggle"}}),n("ny","text","ng",{text:"Panel",hiddenInitially:true,motion:{trigger:"interaction"}})],{breakpoints:{tablet:1200,phone:570},layouts:{desktop:{mode:"row",wrap:true},tablet:{mode:"grid",columns:2},phone:{mode:"free"}}});
 const h=renderPage(p);assert.match(h,/@media\(max-width:1200px\)/);assert.match(h,/@media\(max-width:570px\)/);assert.match(h,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);assert.match(h,/gap:var\(--token-spacing\)/);assert.match(h,/Deskripsi halaman/);assert.match(h,/data-interaction-target="ny"/);assert.match(h,/data-start-hidden="1" hidden/);assert.match(h,/data-trigger="interaction"/);assert.ok(!h.includes("secret.token"));assert.match(h,/visit\.js\?v=2/);
 const c=p.blocks[0].canvas;assert.equal(c.nodes[1].binding.image,"");assert.equal(c.layouts.phone.mode,"free");assert.equal(c.breakpoints.tablet,1200);
 const invalid=parse([n("na","text","",{interaction:{event:"click",target:"nmissing",action:"hide"}})]);assert.equal(invalid.blocks[0].canvas.nodes[0].interaction.event,"none");
});
test("CMS collections use only published data, avoid reads when unnecessary and escape fields",async()=>{
 const page=parse([n("nc","collection","",{collection:{limit:2,columns:3}}),n("nt","text","",{binding:{text:"news.title"}}),n("nb","button","",{text:"Lanjut",binding:{href:"news.href"}})]);
 let queries=[];const db={prepare:sql=>{queries.push(sql);return {all:async()=>({results:sql.includes("cms_builder_items")?[{route:"/berita/public",title:"<script>alert(1)</script>",description:"Public only",date:"2026-12-01"}]:sql.includes("cms_documents")?[{slug:"old",title:"Old article",date:"2025-01-01"}]:[]})}}};
 const news=await canvasNews(db,page,defaultSite());assert.equal(news.length,2);assert.equal(queries.length,3);assert.ok(queries.filter(q=>!q.includes("cms_assets")).every(q=>q.includes("published_json IS NOT NULL")&&!q.includes("draft_json")));
 const h=renderPage(page,defaultSite(),{news});assert.match(h,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);assert.ok(!h.includes("<script>alert"));assert.match(h,/href="\/berita\/public\//);assert.match(h,/Old article/);assert.equal(needsNews(parse([n("na","text")]),defaultSite()),false);
 queries=[];assert.deepEqual(await canvasNews(db,parse([n("na","text")]),defaultSite()),[]);assert.equal(queries.length,0);assert.doesNotThrow(()=>new Function(STUDIO_SCRIPT));
});

test("extended CMS record selectors and filters render only allowlisted datasets",()=>{
 const p=parse([n("nt","text","",{binding:{text:"services.title",record:"layanan-b"}}),n("nc","collection","",{collection:{source:"promos",category:"Aktif",search:"diskon",sort:"title-asc",limit:12}}),n("nb","button","",{text:"Buka",binding:{href:"pages.href",record:"profil"}})]);
 const data={services:[{slug:"layanan-a",title:"Layanan A"},{slug:"layanan-b",title:"Layanan terpilih"}],promos:[{slug:"z",title:"Z Promo",category:"Aktif",description:"diskon",date:"2026-01-01",href:"/promo/z/"},{slug:"a",title:"A Promo",category:"Aktif",description:"diskon",date:"2026-01-02",href:"/promo/a/"},{slug:"hide",title:"Promo lama",category:"Berakhir",description:"diskon",href:"/promo/hide/"}],pages:[{slug:"profil",href:"/halaman/profil/"}]};
 const html=renderPage(p,defaultSite(),{data});assert.match(html,/Layanan terpilih/);assert.ok(!html.includes("Layanan A"));assert.ok(html.indexOf("A Promo")<html.indexOf("Z Promo"));assert.ok(!html.includes("Promo lama"));assert.match(html,/href="\/halaman\/profil\//);
 const c=p.blocks[0].canvas;assert.equal(c.nodes[1].collection.limit,12);assert.equal(c.nodes[0].binding.record,"layanan-b");
});
