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
