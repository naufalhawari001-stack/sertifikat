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

test("registration dashboard uses the separate binding, filters unfinished submissions, limits latest rows and omits private fields",async()=>{
 const f=fixture(),reg=new DatabaseSync(":memory:");
 try{
  reg.exec(readFileSync(new URL("../registration/migrations/0001_registration.sql",import.meta.url),"utf8"));
  const insert=reg.prepare("INSERT INTO registrations VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  const states=["submitted","review","revision","verified","submitted","review","uploading","cleanup","failed"];
  states.forEach((state,i)=>insert.run("ref-"+i,1000+i,1730000000000+i*1000,state,"test","Program <fixture "+i+">","Peserta <uji "+i+">","PRIVATE-NIK","PRIVATE-BIRTHPLACE","PRIVATE-BIRTHDATE","PRIVATE-EMAIL","PRIVATE-PHONE",0,0,0,0));
  const queries=[],prepare=(q)=>({async first(){queries.push(q);return reg.prepare(q).get()},async all(){queries.push(q);return {results:reg.prepare(q).all()}}});
  const env={...f.env,DB:{prepare}},url=new URL("https://cms.test/admin/cms");
  const get=async(permissions)=>await (await cmsAdmin(new Request(url),{...env,CMS_CURRENT_USER:{role:"editor",permissions:new Set(permissions)}},"test@example.test",url)).text();
  let html=await get(["dashboard.read","registration.read"]),main=html.match(/<main[\s\S]+?<\/main>/)[0];
  assert.match(main,/<b>6<\/b><span>Total pendaftar/);assert.match(main,/<b>2<\/b><span>Pendaftar baru/);assert.match(main,/<b>2<\/b><span>Sedang diperiksa/);assert.match(main,/<b>1<\/b><span>Perlu perbaikan/);assert.match(main,/<b>1<\/b><span>Terverifikasi/);assert.match(main,/href="\/admin\/registration-editor\/email"/);
  assert.match(main,/Pendaftaran terbaru/);assert.match(main,/href="\/admin\/registration-data">Lihat semua pendaftar/);
  assert.match(main,/Program &lt;fixture 5&gt;/);assert.match(main,/Peserta &lt;uji 5&gt;/);assert.match(main,/href="\/admin\/registrations\/ref-5"/);assert.equal((main.match(/href="\/admin\/registrations\/ref-/g)||[]).length,5);
  assert.doesNotMatch(main,/PRIVATE-|fixture [0678]&gt;|uji [0678]&gt;/);assert.ok(main.indexOf("fixture 5&gt;")<main.indexOf("fixture 1&gt;"));
  assert.equal(queries.length,2);assert.doesNotMatch(queries.join(" "),/\bnik\b|email|nomor_wa|tanggal_lahir|registration_files/i);
  html=await get(["dashboard.read"]);main=html.match(/<main[\s\S]+?<\/main>/)[0];
  assert.doesNotMatch(main,/Total pendaftar|Pendaftar baru|Pendaftaran terbaru|Data pendaftar|ref-|fixture|Peserta &lt;uji/);assert.equal(queries.length,2,"No registration queries without read permission");
  reg.exec("DELETE FROM registrations");
  assert.match(await get(["dashboard.read","registration.read"]),/<b>0<\/b><span>Total pendaftar/);
  assert.match(await get(["dashboard.read","registration.read"]),/Belum ada pendaftaran/);
  reg.close();assert.match(await get(["dashboard.read","registration.read"]),/Ringkasan pendaftaran sementara tidak tersedia/);
 }finally{if(reg.isOpen)reg.close();f.db.close()}
});
