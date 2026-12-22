import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {cmsAdmin} from "./admin.mjs";
import {rolePermissions} from "./rbac.mjs";
const fixture=()=>{
 const db=new DatabaseSync(":memory:");
 for(const p of ["cms/migrations/0001_cms.sql","builder/schema.sql","cms/migrations/0003_rbac.sql"])db.exec(readFileSync(new URL("../"+p,import.meta.url),"utf8"));
 db.exec("UPDATE cms_settings SET migration_verified=1,writes_paused=0; UPDATE cms_builder_settings SET paused=0; INSERT INTO cms_pageviews_daily VALUES('2026-12-21',30)");
 const insert=db.prepare("INSERT INTO cms_builder_items(key,kind,draft_json,published_json,updated_at) VALUES(?,'page',?,?,?)");
 insert.run("page:secret-page",JSON.stringify({title:"Private page <script>",route:"/halaman/secret-page"}),null,Date.now());
 insert.run("page:news",null,JSON.stringify({title:"Article sample",article:{date:"2026-12-20"}}),Date.now());
 const prepare=(q,a=[])=>({bind(...b){return prepare(q,b)},async first(){return db.prepare(q).get(...a)},async all(){return {results:db.prepare(q).all(...a)}}});
 return {db,env:{CMS_DB:{prepare},CMS_WRITES_ENABLED:"true",BUILDER_WRITES_ENABLED:"true"}};
};
test("dashboard shows functional grouped CMS links, escaped recent items, and official logout",async()=>{
 const f=fixture();try{
  const url=new URL("https://cms.test/admin/cms"),user={role:"super_admin",permissions:rolePermissions("super_admin")};
  const res=await cmsAdmin(new Request(url),{...f.env,CMS_CURRENT_USER:user},"test@example.test",url),html=await res.text();
  assert.equal(res.status,200);assert.match(html,/Kelola konten/);assert.match(html,/Website &amp; desain/);assert.match(html,/Status sistem/);assert.match(html,/Private page &lt;script&gt;/);assert.match(html,/Article sample/);assert.match(html,/href="\/cdn-cgi\/access\/logout"/);assert.match(html,/data-shell-toggle/);assert.match(html,/href="\/admin\/cms\/articles\/new"/);assert.match(html,/href="\/admin\/cms\/builder#page-create"/);
  assert.match(html,/class="ss-mark ss-brand-logo" src="https:\/\/www\.solusi-sertifikat\.com\/logo-ss\.png"/);
  assert.match(res.headers.get("content-security-policy"),/img-src 'self' https:\/\/www\.solusi-sertifikat\.com/);
  assert.match(res.headers.get("content-security-policy"),/script-src 'nonce-/);assert.equal(res.headers.get("cache-control"),"private, no-store");
 }finally{f.db.close()}
});
test("dashboard does not query or expose unauthorized recent page data, system content, or create shortcuts",async()=>{
 const f=fixture();try{
  const url=new URL("https://cms.test/admin/cms"),user={role:"editor",permissions:new Set(["dashboard.read","articles.read"])};
  const html=await (await cmsAdmin(new Request(url),{...f.env,CMS_CURRENT_USER:user},"test@example.test",url)).text();
  const main=html.match(/<main[\s\S]+?<\/main>/)[0];assert.match(main,/Article sample/);assert.doesNotMatch(main,/Private page|Manajemen Pengguna|Tayangan hari ini|Buat halaman baru|Tulis artikel baru/);
  assert.match(html,/href="\/cdn-cgi\/access\/logout"/);
 }finally{f.db.close()}
});
