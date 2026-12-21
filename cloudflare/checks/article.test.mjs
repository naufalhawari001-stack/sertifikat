import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {cmsAdmin} from "../cms/admin.mjs";
import {renderArticleBody,portableMarkdown} from "../builder/article.mjs";
import site from "../site/production.mjs";

function fixture(){
 const db=new DatabaseSync(":memory:");
 for(const file of ["cms/migrations/0001_cms.sql","cms/migrations/0002_source_snapshot.sql","builder/schema.sql"])
  db.exec(readFileSync(new URL("../"+file,import.meta.url),"utf8"));
 db.exec("INSERT INTO cms_source_snapshot VALUES(1,'fixture',1,0,0,'verified',1);UPDATE cms_builder_settings SET paused=0;UPDATE cms_settings SET migration_verified=1,writes_paused=0");
 function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
 const CMS_DB={prepare:prepared,async batch(stmts){db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out}catch(e){db.exec("ROLLBACK");throw e}}};
 const env={CMS_DB,BUILDER_WRITES_ENABLED:"true",CMS_WRITES_ENABLED:"true",CMS_MEDIA:{},ASSETS:{fetch:request=>new Response(new URL(request.url).pathname==="/berita/"?"Legacy news":"legacy or missing",{status:new URL(request.url).pathname==="/berita/"?200:404})}};
 const legacy={title:"Berita lama",slug:{current:"berita-lama"},excerpt:"Ringkasan lama",category:"Sertifikasi",publishedAt:"2025-01-01T00:00:00Z",body:[{_type:"block",children:[{text:"Konten lama",marks:["strong"]}]}]};
 db.prepare("INSERT INTO cms_documents(id,type,published_json,revision,updated_at) VALUES(?, 'post', ?, 1, 1)").run("legacy-post",JSON.stringify(legacy));
 const get=async(path,actor="test@example.test")=>{const url=new URL("https://cms.test"+path);return cmsAdmin(new Request(url),env,actor,url)};
 const post=async(path,fields,origin="https://cms.test",actor="test@example.test")=>{
  const url=new URL("https://cms.test"+path),body=new URLSearchParams(fields);
  return cmsAdmin(new Request(url,{method:"POST",headers:{Origin:origin,"Content-Length":String(body.toString().length)},body}),env,actor,url);
 };
 const read=path=>site.fetch(new Request("https://www.solusi-sertifikat.com"+path),env);
 return {db,env,get,post,read};
}
test("single sidebar on all CMS screens and rich editor prefills legacy article",async()=>{
 const {db,get}=fixture();
 try{
  const routes=[["/admin/cms","Dashboard"],["/admin/cms/articles","Artikel &amp; berita"],["/admin/cms/articles/new","Artikel &amp; berita"],["/admin/cms/builder","Halaman &amp; Site Builder"],["/admin/cms/builder/analytics","Statistik"],["/admin/cms/builder/media","Pustaka media"],["/admin/cms/builder/edit?key=site&section=menu","Menu &amp; navigasi"],["/admin/cms/builder/edit?key=site","Desain &amp; pengaturan"],["/admin/cms/archive","Arsip migrasi"]];
  let nav;
  for(const [path,link] of routes){
   const r=await get(path),html=await r.text();
   assert.equal(r.status,200,path);
   const sidebar=html.match(/<aside class="ss-sidebar" data-cms-sidebar>[\s\S]*?<\/aside>/)?.[0];assert.ok(sidebar,path);
   assert.ok(sidebar.includes('aria-current="page"'));
   assert.match(sidebar,new RegExp('aria-current="page"[^>]*>[\\s\\S]*?<span>'+link.replace(/[.*+?^$(){}|[\]\\]/g,"\\$&")+'</span>'));
   const allLinks=[...sidebar.matchAll(/href="([^"]+)"/g)].map(m=>m[1]);if(nav)assert.deepEqual(allLinks,nav);else nav=allLinks;
  }
  const newArticle=await (await get("/admin/cms/articles/new")).text();
  for(const name of ["title","slug","excerpt","content","category","author","date","cover","seoTitle","ogDescription","ogImage"])assert.match(newArticle,new RegExp('name="'+name+'"'));
  assert.match(newArticle,/Simpan draft/);assert.match(newArticle,/Terbitkan/);assert.match(newArticle,/data-format="bold"/);
  const legacy=await (await get("/admin/cms/articles/edit?id=legacy-post")).text();assert.match(legacy,/Berita lama/);assert.match(legacy,/\*\*Konten lama\*\*/);assert.match(legacy,/Ringkasan lama/);
  assert.equal((await get("/admin/cms/articles/new",null)).status,403);
 }finally{db.close()}
});
test("article preview, draft privacy, atomic publication, listing, updates, rollback and legacy preservation",async()=>{
 const {db,env,get,post,read}=fixture(),save="/admin/cms/articles/save",preview="/admin/cms/articles/preview";
 try{
  const fields={key:"",sourceId:"",revision:0,title:"Judul Baru",slug:"berita-baru",excerpt:"Ringkasan",content:"## Subjudul\n\n**Tebal** dan *miring*\n\n- Poin\n\n<script>alert(1)</script>",category:"Regulasi",author:"Redaksi",seoTitle:"SEO baru"};
  assert.equal((await post(save,{...fields,intent:"publish",content:""})).status,400);
  assert.equal((await post(preview,fields,"https://evil.test")).status,403);
  const pre=await post(preview,fields);assert.equal(pre.status,200);
  const html=await pre.text();assert.match(html,/<strong>Tebal<\/strong>/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM cms_builder_items").get().n,0);
  const draft=await post(save,{...fields,intent:"draft"});
  assert.equal(draft.status,303);const key=new URL(draft.headers.get("Location"),"https://cms.test").searchParams.get("key");
  assert.equal((await read("/berita/berita-baru/")).status,404);
  assert.equal(await (await read("/berita/")).text(),"Legacy news");
  assert.equal((await post(save,{...fields,intent:"draft"})).status,409);
  assert.equal((await post(save,{...fields,key,revision:1,slug:"changed",intent:"publish"})).status,400);
  const published=await post(save,{...fields,key,revision:1,intent:"publish"});
  assert.equal(published.status,303);
  const pub=await read("/berita/berita-baru/");assert.equal(pub.status,200);
  const article=await pub.text();assert.match(article,/Judul Baru/);assert.match(article,/<strong>Tebal<\/strong>/);assert.match(article,/property="og:type" content="article"/);assert.match(article,/SEO baru/);
  const list=await (await read("/berita/")).text();assert.match(list,/Judul Baru/);assert.match(list,/Berita lama/);assert.match(list,/href="\/berita\/berita-baru\/"/);
  const filtered=await (await read("/berita/?q=Regulasi")).text();assert.match(filtered,/Judul Baru/);assert.doesNotMatch(filtered,/Berita lama/);
  const editDraft=await post(save,{...fields,key,revision:2,intent:"draft",content:"Konten privat baru"});assert.equal(editDraft.status,303);
  assert.doesNotMatch(await (await read("/berita/berita-baru/")).text(),/Konten privat baru/);
  assert.equal((await post(save,{...fields,key,revision:2,intent:"publish"})).status,409);
  assert.equal((await post(save,{...fields,key,revision:3,intent:"publish",content:"Konten diperbarui"})).status,303);
  assert.match(await (await read("/berita/berita-baru/")).text(),/Konten diperbarui/);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM cms_builder_history WHERE item_key=?").get(key).n,1);
  assert.equal((await post("/admin/cms/builder/save",{key,revision:4,title:"Do not erase article"})).status,409);
  const unpub=await post("/admin/cms/builder/unpublish",{key,revision:4});assert.equal(unpub.status,303);assert.match(unpub.headers.get("Location"),/\/admin\/cms\/articles\/edit/);
  assert.equal((await read("/berita/berita-baru/")).status,404);
  assert.equal((await post(save,{...fields,slug:"berita-lama",intent:"publish"})).status,409);
  const old=await post(save,{...fields,sourceId:"legacy-post",slug:"berita-lama",title:"Revisi berita lama",intent:"publish"});
  assert.equal(old.status,303);
  assert.equal(JSON.parse(db.prepare("SELECT published_json FROM cms_documents WHERE id='legacy-post'").get().published_json).title,"Berita lama");
  const merged=await (await read("/berita/")).text();assert.match(merged,/Revisi berita lama/);assert.equal((merged.match(/href="\/berita\/berita-lama\/"/g)||[]).length,1);
  const admin=await (await get("/admin/cms/articles")).text();assert.match(admin,/Revisi berita lama/);assert.match(admin,/Judul Baru/);
  const privateMedia="/cms-media/12345678-1234-4123-8123-123456789abc.jpg";
  assert.equal((await post(save,{...fields,slug:"blocked-media",cover:privateMedia,intent:"publish"})).status,409);
  env.BUILDER_WRITES_ENABLED="false";assert.equal((await post(save,{...fields,slug:"blocked",intent:"publish"})).status,503);
 }finally{db.close()}
});
test("article formatting cannot emit HTML or unsafe URLs",()=>{
 const out=renderArticleBody('## Heading\n\n**Bold** *Italic*\n\n[unsafe](javascript:alert(1)) [safe](https://example.test)\n\n<img onerror=alert(1)>');
 assert.match(out,/<h2>Heading<\/h2>/);assert.match(out,/<strong>Bold<\/strong>/);assert.match(out,/<em>Italic<\/em>/);assert.match(out,/href="https:\/\/example.test\//);assert.doesNotMatch(out,/href="javascript/);assert.doesNotMatch(out,/<img/);
 assert.equal(portableMarkdown([{_type:"block",style:"h2",children:[{text:"Legacy"}]}]),"## Legacy");
});
test("structured visual article supports nested formatting and images while enforcing media privacy",async()=>{
 const {db,post,read}=fixture();
 try {
  const rich=[{type:"h2",runs:[{text:"Judul bagian"}]},{type:"paragraph",runs:[{text:"Bold and italic",marks:["bold","italic","arbitrary"]},{text:"<script>alert(1)</script>"},{text:"Tautan",href:"https://example.test/"}]},{type:"ul",items:[[{text:"Poin daftar"}]]},{type:"image",image:"/logo-ss-long.png",alt:"Gambar <uji>"}];
  const fields={title:"Artikel visual",slug:"artikel-visual",revision:"0",rich:JSON.stringify(rich),intent:"publish"};
  const preview=await post("/admin/cms/articles/preview",fields);assert.equal(preview.status,200);
  const html=await preview.text();assert.match(html,/<em><strong>Bold and italic<\/strong><\/em>/);assert.match(html,/&lt;script&gt;/);assert.match(html,/Gambar &lt;uji&gt;/);assert.doesNotMatch(html,/<script>/);
  assert.equal((await post("/admin/cms/articles/save",{...fields,rich:JSON.stringify([{type:"paragraph",runs:[{text:"Bad",href:"javascript:alert(1)"}]}])})).status,400);
  assert.equal((await post("/admin/cms/articles/save",{...fields,rich:JSON.stringify([{type:"image",image:"https://malicious.test/tracker.jpg"}])})).status,400);
  assert.equal((await post("/admin/cms/articles/save",{...fields,rich:JSON.stringify([{type:"image",image:"/cms-media/12345678-1234-4123-8123-123456789abc.jpg"}])})).status,409);
  const save=await post("/admin/cms/articles/save",fields);assert.equal(save.status,303);
  const article=JSON.parse(db.prepare("SELECT published_json FROM cms_builder_items WHERE kind='page'").get().published_json).article;
  assert.deepEqual(article.rich[1].runs[0].marks,["bold","italic"]);
  assert.equal(article.rich[3].image,"/logo-ss-long.png");
  const pub=await read("/berita/artikel-visual/");assert.equal(pub.status,200);assert.match(await pub.text(),/Gambar &lt;uji&gt;/);
 }finally{db.close()}
});

test("page creation derives a safe slug from title and shows recoverable validation",async()=>{
 const {db,post,get}=fixture();try{
  const invalid=await post("/admin/cms/builder/create",{title:"!!!",slug:"",template:"blank"});assert.equal(invalid.status,400);const body=await invalid.text();assert.match(body,/data-cms-sidebar/);assert.match(body,/data-create-error/);assert.match(body,/value="!!!"/);
  const created=await post("/admin/cms/builder/create",{title:"Profil & Layanan  Baru",slug:"",template:"blank"});assert.equal(created.status,303);assert.match(created.headers.get("Location"),/page%3Aprofil-layanan-baru/);
  const conflict=await post("/admin/cms/builder/create",{title:"Profil & Layanan  Baru",slug:"Profil Layanan Baru",template:"blank"});assert.equal(conflict.status,409);assert.match(await conflict.text(),/Alamat halaman sudah dipakai/);
  const list=await (await get("/admin/cms/builder")).text();assert.match(list,/id="page-create"/);assert.match(list,/data-page-row="draft"/);
 }finally{db.close()}
});
test("computer upload keeps images private until atomic article publish; conflicts do not expose media",async()=>{
 const {db,env,post,read}=fixture();
 const objects=new Map();env.CMS_MEDIA={async put(k,v){objects.set(k,v);return {size:v.length}},async get(k){const v=objects.get(k);return v?{size:v.length,body:v}:null},async head(k){const v=objects.get(k);return v?{size:v.length}:null}};
 const bytes=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMQ1w4CAADxAJUIq1TrAAAAAElFTkSuQmCC","base64");
 const upload=async(origin="https://cms.test",actor="test@example.test",data=bytes,mime="image/png")=>{
  const url=new URL("https://cms.test/admin/cms/articles/upload"),f=new FormData();f.set("file",new Blob([data],{type:mime}),"computer.png");
  const temp=new Request(url,{method:"POST",body:f}),body=await temp.arrayBuffer();
  return cmsAdmin(new Request(url,{method:"POST",headers:{Origin:origin,"Content-Type":temp.headers.get("Content-Type"),"Content-Length":String(body.byteLength)},body}),env,actor,url);
 };
 try{
  assert.equal((await upload("https://evil.test")).status,403);assert.equal((await upload("https://cms.test",null)).status,403);
  assert.equal((await upload("https://cms.test","test@example.test",Buffer.from("<svg>not a safe image</svg>"))).status,415);
  const a=await upload();assert.equal(a.status,200);const media=await a.json();assert.equal(media.state,"ready");assert.equal((await read(media.url)).status,404);
  const base={title:"Unggah komputer",slug:"upload-komputer",revision:0,content:"Artikel",cover:media.url,excerpt:"Ringkasan",intent:"draft"};
  const draft=await post("/admin/cms/articles/save",base);assert.equal(draft.status,303);const key=new URL(draft.headers.get("Location"),"https://cms.test").searchParams.get("key");
  assert.equal(db.prepare("SELECT state FROM cms_builder_media WHERE id=?").get(media.id).state,"ready");
  assert.equal((await post("/admin/cms/articles/save",{...base,key,revision:0,intent:"publish"})).status,409);
  assert.equal((await read(media.url)).status,404);
  assert.equal((await post("/admin/cms/articles/save",{...base,key,revision:1,intent:"publish"})).status,303);
  assert.equal(db.prepare("SELECT state FROM cms_builder_media WHERE id=?").get(media.id).state,"published");
  assert.equal((await read(media.url)).status,200);
 }finally{db.close()}
});
