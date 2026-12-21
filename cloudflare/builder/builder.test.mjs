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
