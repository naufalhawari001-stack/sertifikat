import test from "node:test";
import assert from "node:assert/strict";
import {safeLink,parsePage,parseSite,pageKey,shouldCount,defaultSite} from "./model.mjs";
import {renderPage} from "./render.mjs";
import {builderAdmin} from "./admin.mjs";
import publicWorker,{recordVisit} from "./public.mjs";
test("builder rejects unsafe schemes, malformed slug and escapes content",()=>{
 assert.equal(safeLink("javascript:alert(1)"),"");assert.equal(safeLink("//evil.test"),"");assert.equal(safeLink("https://x:y@evil.test"),"");assert.equal(pageKey("../admin"),null);
 const p=parsePage(new URLSearchParams({title:"<script>alert(1)</script>",block0_type:"text",block0_text:"<img onerror=alert(1)>",block0_button_label:"click",block0_button_href:"javascript:alert(1)"}));
 const h=renderPage(p,defaultSite(),{preview:true});assert.match(h,/&lt;script&gt;/);assert.ok(!h.includes("<script>alert"));assert.ok(!h.includes("javascript:"));assert.ok(!h.includes("/_ss/visit.js"));
});
test("structured menus, hero and sections roundtrip",()=>{
 const s=parseSite(new URLSearchParams({brand:"Client",nav0_label:"Training",nav0_child0_label:"Pendaftaran",nav0_child0_href:"/pendaftaran",hero_title:"Selamat datang",primary:"#123456",homeSlug:"profil"}));
 const p=parsePage(new URLSearchParams({title:"Profil",block0_type:"cards",block0_item0_title:"Kartu",block0_item0_text:"Layanan"}));
 const html=renderPage(p,s,{home:true});assert.match(html,/Selamat datang/);assert.match(html,/Pendaftaran/);assert.match(html,/Kartu/);assert.match(html,/--primary:#123456/);
});
test("anonymous admin denied before database access",async()=>{const r=await builderAdmin(new Request("https://admin.test/admin/cms/builder"),{},null,new URL("https://admin.test/admin/cms/builder"));assert.equal(r.status,403)});
test("cross origin and crawler visits rejected; no personal data in SQL",async()=>{
 const mk=(origin,ua)=>new Request("https://site.test/_ss/visit",{method:"POST",headers:{Origin:origin,"User-Agent":ua}});
 assert.equal(shouldCount(mk("https://evil.test","Mozilla")),false);
 assert.equal(shouldCount(mk("https://site.test","Googlebot")),false);
 let sql,params;const db={prepare:s=>(sql=s,{bind:(...p)=>(params=p,{run:async()=>({})})})};
 await recordVisit(db,mk("https://site.test","Mozilla"));assert.match(sql,/views<20000/);assert.equal(params.length,1);assert.match(params[0],/^\d{4}-\d{2}-\d{2}$/);
});
test("public reader uses only published data and falls back",async()=>{
 const ASSETS={fetch:()=>new Response("legacy")};
 const reads=[];
 const CMS_DB={prepare:s=>(reads.push(s),{first:async()=>null,bind:()=>({first:async()=>null})})};
 assert.equal(await (await publicWorker.fetch(new Request("https://site.test/"),{ASSETS,CMS_DB})).text(),"legacy");
 assert.equal((await publicWorker.fetch(new Request("https://site.test/halaman/draft"),{ASSETS,CMS_DB})).status,404);
 assert.ok(reads.every(s=>s.includes("published_json")&&!s.includes("draft_json")));
});
import {legacyRoute,safeImage} from "./model.mjs";
import {rasterType,serveMedia} from "./media.mjs";
test("legacy overrides only approved public paths; registration stays reserved",()=>{
 assert.equal(legacyRoute("/kontak/"),"/kontak");assert.equal(legacyRoute("/layanan/pendirian-cv"),"/layanan/pendirian-cv");
 for(const route of ["/admin","/pendaftaran","/_ss/design","/layanan/../admin","https://evil.test"])assert.equal(legacyRoute(route),"");
 assert.throws(()=>parsePage(new URLSearchParams({title:"Test",route:"/pendaftaran"})));
 assert.equal(safeImage("/logo-ss-long.png"),"/logo-ss-long.png");
 assert.equal(safeImage("https://evil.test/x.jpg"),"");
});
test("media type signatures and unpublished media boundary",async()=>{
 assert.equal(rasterType(new TextEncoder().encode("<svg><script>alert(1)</script></svg>")),null);
 assert.deepEqual(rasterType(Uint8Array.from([255,216,255,0,0,0,0,0,0,0,0,0,0,0,255,217])),["image/jpeg","jpg"]);
 let queried=false;const CMS_DB={prepare:s=>{assert.match(s,/state='published'/);queried=true;return {bind:()=>({first:async()=>null})}}};
 const r=await serveMedia(new Request("https://example.test/cms-media/12345678-1234-4123-8123-123456789abc.jpg"),{CMS_DB,CMS_MEDIA:{get(){throw Error("Private object accessed")}}});assert.equal(r.status,404);assert.ok(queried);
});
test("published legacy alias renders and no draft data is requested",async()=>{
 const reads=[];const page={title:"Kontak baru",route:"/kontak",description:"",hero:{},blocks:[]};
 const CMS_DB={prepare:s=>{reads.push(s);return {first:async()=>null,bind:()=>({first:async()=>({published_json:JSON.stringify(page)})})}}};
 const r=await publicWorker.fetch(new Request("https://site.test/kontak/"),{CMS_DB,ASSETS:{fetch:()=>new Response("legacy")}});
 assert.equal(r.status,200);assert.match(await r.text(),/Kontak baru/);assert.ok(reads.every(s=>s.includes("published_json")&&!s.includes("draft_json")));
});

test("SEO metadata is escaped, uses absolute public URLs and previews stay noindex",()=>{
 const canonical="https://www.solusi-sertifikat.com/halaman/contoh/";
 const p=parsePage(new URLSearchParams({title:"Contoh",seoTitle:"SEO",ogTitle:"A\" <script>",ogDescription:"Ringkasan",ogImage:"/logo-ss-long.png"}));
 const output=renderPage(p,defaultSite(),{canonical});
 assert.match(output,/<title>SEO \| Solusi Sertifikat<\/title>/);
 assert.match(output,/<link rel="canonical" href="https:\/\/www.solusi-sertifikat.com\/halaman\/contoh\/"/);
 assert.match(output,/property="og:title" content="A&quot; &lt;script&gt;"/);
 assert.match(output,/property="og:image" content="https:\/\/www.solusi-sertifikat.com\/logo-ss-long.png"/);
 assert.doesNotMatch(renderPage(p,defaultSite(),{canonical,preview:true}),/rel="canonical"|property="og:/);
});
test("sitemap combines legacy and published builder paths without duplicate or draft entries",async()=>{
 const reads=[],legacy='<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://www.solusi-sertifikat.com/</loc></url><url><loc>https://www.solusi-sertifikat.com/kontak/</loc></url></urlset>';
 const CMS_DB={prepare:s=>(reads.push(s),{first:async()=>({published_json:JSON.stringify({homeSlug:"home"})}),all:async()=>({results:[{key:"page:kontak",route:"/kontak"},{key:"page:home",route:""},{key:"page:baru",route:""},{key:"page:invalid",route:"/admin"}]})})};
 const res=await publicWorker.fetch(new Request("https://www.solusi-sertifikat.com/sitemap.xml"),{CMS_DB,ASSETS:{fetch:()=>new Response(legacy,{headers:{"Content-Type":"application/xml"}})}});
 const xml=await res.text();
 assert.equal(res.status,200);assert.equal((xml.match(/<loc>https:\/\/www.solusi-sertifikat.com\/kontak\/<\/loc>/g)||[]).length,1);
 assert.match(xml,/halaman\/baru\//);assert.doesNotMatch(xml,/\/admin|draft/);
 assert.ok(reads.every(s=>s.includes("published_json")&&!s.includes("draft_json")));
});

test("design system renders safe responsive tokens and all component types, without edit hints on public pages",()=>{
 const f=new URLSearchParams({title:"Studio",hero_title:"Hero",hero_design_position:"left",hero_design_padding:"100"});
 const specs=[["text","Text"],["image","Image"],["split","Split"],["cta","CTA"],["cards","Cards"],["faq","FAQ"],["gallery","Gallery"],["stats","Stats"],["quote","Quote"],["divider","Divider"]];
 specs.forEach(([type,title],i)=>{f.set("block"+i+"_type",type);f.set("block"+i+"_title",title);f.set("block"+i+"_text","Description");f.set("block"+i+"_image","/logo-ss-long.png");f.set("block"+i+"_item0_image","/logo-ss-long.png");f.set("block"+i+"_item0_title","Item");f.set("block"+i+"_item0_text","Value")});
 f.set("block0_design_padding","64");f.set("block0_design_mobilePadding","22");f.set("block0_design_background","#111111");f.set("block0_design_surface","custom");f.set("block0_design_align","center");f.set("block0_design_radius","99");f.set("block0_design_foreground","red;position:fixed");
 const p=parsePage(f);assert.equal(p.blocks.length,10);assert.deepEqual(p.blocks[0].design,{align:"center",surface:"custom",padding:64,mobilePadding:22,background:"#111111"});
 const publicHTML=renderPage(p,defaultSite());assert.match(publicHTML,/--d-padding:64px;--d-mobile-padding:22px;--d-custom-bg:#111111/);assert.match(publicHTML,/split-layout/);assert.match(publicHTML,/gallery-grid/);assert.match(publicHTML,/stats-grid/);assert.match(publicHTML,/quote-panel/);assert.doesNotMatch(publicHTML,/data-studio-node=|data-studio-field=|red;position:fixed/);
 const preview=renderPage(p,defaultSite(),{preview:true});assert.match(preview,/data-studio-node="block-0"/);assert.match(preview,/data-studio-field="title"/);assert.doesNotMatch(preview,/<script/);
});
test("global settings start with legacy menu and footer without activating layout overrides",()=>{
 const d=defaultSite();
 assert.equal(d.menu.length,8);assert.equal(d.menu[1].children.length,8);assert.equal(d.footerLinks.length,8);
 const form=new URLSearchParams({site_menu_json:JSON.stringify(d.menu),site_footer_json:JSON.stringify(d.footerLinks),override_menu:"0",override_footer:"0",override_identity:"0",token_accent:"#aa2244"});
 const result=parseSite(form);assert.deepEqual(result.overrides,{identity:false,menu:false,footer:false});assert.equal(result.menu[1].children.length,8);
 form.set("override_menu","1");assert.equal(parseSite(form).overrides.menu,true);
 form.set("site_menu_json",JSON.stringify([{label:"Unsafe",href:"javascript:alert(1)"}]));assert.throws(()=>parseSite(form),/alamat tautan/);
 form.set("site_menu_json","[]");assert.throws(()=>parseSite(form),/setidaknya satu/);
 form.set("site_menu_json",JSON.stringify([{label:"Submenu only",href:"",children:[{label:"Page",href:"/berita"}]}]));
 assert.equal(parseSite(form).menu[0].children[0].href,"/berita");
});
test("legacy home preview distinguishes unchanged public content",()=>{
 const html=renderPage({title:"Site",hero:{},blocks:[]},defaultSite(),{preview:true,home:true,legacyHome:true});
 assert.match(html,/Beranda website lama tetap aktif/);assert.match(html,/data-studio-node="menu"/);
 assert.match(html,/Pendaftaran Training &amp; Ujikom/);
});


test("home hero keeps original full-width image and supports editable content safely",async()=>{
 const {homeHeroConfig,ORIGINAL_HOME_BANNER}=await import("../../lib/home-hero.ts");
 const defaultHero=homeHeroConfig(defaultSite().hero);
 assert.equal(defaultHero.image,ORIGINAL_HOME_BANNER);assert.equal(defaultHero.mode,"banner");assert.equal(defaultHero.alt,"Banner Promo");
 const form=new URLSearchParams({override_menu:"0",override_footer:"0",override_identity:"0",hero_mode:"overlay",hero_image:"/neo.png",hero_mobile_image:"/logo-ss-long.png",hero_alt:"Training <aman>",hero_title:"Judul <script>",hero_text:"Deskripsi baru",hero_button_label:"Daftar",hero_button_href:"/pendaftaran",hero_bannerLink:"/layanan",hero_design_position:"right",hero_design_align:"center"});
 const settings=parseSite(form),hero=homeHeroConfig(settings.hero);
 assert.equal(settings.homeSlug,"");assert.deepEqual(settings.overrides,{identity:false,menu:false,footer:false});
 assert.equal(hero.image,"/neo.png");assert.equal(hero.mobileImage,"/logo-ss-long.png");assert.equal(hero.position,"right");assert.equal(hero.align,"center");assert.deepEqual(hero.button,{label:"Daftar",href:"/pendaftaran"});
 const preview=renderPage({title:"Beranda",blocks:[]},settings,{preview:true,home:true,legacyHome:true});
 assert.match(preview,/data-home-hero data-studio-node="hero"/);assert.match(preview,/src="https:\/\/www.solusi-sertifikat.com\/neo.png"/);assert.match(preview,/srcset="https:\/\/www.solusi-sertifikat.com\/logo-ss-long.png"/);assert.match(preview,/Judul &lt;script&gt;/);assert.match(preview,/alt="Training &lt;aman&gt;"/);assert.match(preview,/class="ss-home-hero-cta" href="\/pendaftaran"/);
 assert.doesNotMatch(preview,/<script>|<h1>Judul <script>/);
 const imageOnly=renderPage({title:"Beranda"},parseSite(new URLSearchParams({...Object.fromEntries(form),hero_mode:"banner"})),{preview:true,home:true,legacyHome:true});
 assert.doesNotMatch(imageOnly,/class="ss-home-hero-copy"|class="ss-home-hero-cta"/);
 const unsafe=homeHeroConfig({image:"https://evil.test/a.png",mobile:{image:"//evil.test/b.png"},bannerLink:"javascript:alert(1)",button:{label:"Bad",href:"data:text/html,evil"},mode:"unknown"});
 assert.equal(unsafe.image,ORIGINAL_HOME_BANNER);assert.equal(unsafe.mobileImage,"");assert.equal(unsafe.bannerLink,"");assert.equal(unsafe.button,null);assert.equal(unsafe.mode,"banner");
});
