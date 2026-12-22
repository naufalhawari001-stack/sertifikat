import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import {cmsAdmin} from "../cms/admin.mjs";
import {builderAdmin} from "../builder/admin.mjs";
import site from "../site/production.mjs";
test("editorial lifecycle, pause, stale revisions and draft isolation",async()=>{
 const db=new DatabaseSync(":memory:");
 for(const path of ["cms/migrations/0001_cms.sql","cms/migrations/0002_source_snapshot.sql","builder/schema.sql"])
   db.exec(readFileSync(new URL("../"+path,import.meta.url),"utf8"));
 db.exec("INSERT INTO cms_source_snapshot VALUES(1,'fixture',1,0,0,'verified',1)");
  function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
  const DB={prepare:prepared,async batch(stmts){db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out;}catch(e){db.exec("ROLLBACK");throw e;}}};
 const env={CMS_DB:DB,BUILDER_WRITES_ENABLED:"true"};
 const post=async(action,values,origin="https://cms.test")=>{
   const url=new URL("https://cms.test/admin/cms/builder/"+action);
   const body=new URLSearchParams(values);
   const request=new Request(url,{method:"POST",headers:{Origin:origin,"Content-Length":String(body.toString().length)},body});
   return (await builderAdmin(request,env,"test@example.test",url)).status;
 };
 const read=()=>site.fetch(new Request("https://www.solusi-sertifikat.com/halaman/example"),env);
 const slug="example",key="page:"+slug;
 assert.equal(await post("create",{slug}),503);
 db.exec("UPDATE cms_builder_settings SET paused=0");
 assert.equal(await post("create",{slug},"null"),403);
 assert.equal(await post("create",{slug}),303);
 const previewUrl=new URL("https://cms.test/admin/cms/builder/live-preview");
 const unsaved=new URLSearchParams({key,revision:1,title:"Unsaved <script>alert(1)</script>",block0_type:"text",block0_title:"Second block",block1_type:"cta",block1_title:"First block"});
 const previewReq=origin=>new Request(previewUrl,{method:"POST",headers:{Origin:origin,"Content-Length":String(unsaved.toString().length)},body:unsaved});
 assert.equal((await builderAdmin(previewReq(previewUrl.origin),env,null,previewUrl)).status,403);
 assert.equal((await builderAdmin(previewReq("https://evil.test"),env,"test@example.test",previewUrl)).status,403);
 const preview=await builderAdmin(previewReq(previewUrl.origin),env,"test@example.test",previewUrl);
 assert.equal(preview.status,200);
 assert.equal(preview.headers.get("Cache-Control"),"private, no-store");
 const markup=await preview.text();
 assert.match(markup,/Unsaved &lt;script&gt;/);assert.doesNotMatch(markup,/<script>|_ss\/visit.js/);
 assert.ok(markup.indexOf("Second block")<markup.indexOf("First block"));
 assert.equal(db.prepare("SELECT revision FROM cms_builder_items WHERE key=?").get(key).revision,1);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM cms_audit").get().n,1);
 const editUrl=new URL("https://cms.test/admin/cms/builder/edit?key="+encodeURIComponent(key));
 const edit=await builderAdmin(new Request(editUrl),env,"test@example.test",editUrl);
 const editMarkup=await edit.text();
 assert.match(editMarkup,/sandbox="allow-same-origin"/);
 assert.doesNotMatch(editMarkup,/sandbox="[^"]*allow-scripts/);
 assert.match(editMarkup,/data-device="phone"/);
 assert.match(editMarkup,/data-move="up"/);
 const nonce=editMarkup.match(/<script nonce="([a-z0-9-]+)">/)[1];
 assert.ok(edit.headers.get("Content-Security-Policy").includes("'nonce-"+nonce+"'"));
 assert.equal(await post("save",{key,revision:1,title:"Published sample"}),303);
 assert.equal((await read()).status,404);
 assert.equal(await post("publish",{key,revision:1}),409);
 assert.equal(await post("publish",{key,revision:2}),303);
 assert.match(await (await read()).text(),/Published sample/);
 assert.equal(await post("save",{key,revision:3,title:"Private changes"}),303);
 assert.doesNotMatch(await (await read()).text(),/Private changes/);
 assert.equal(await post("unpublish",{key,revision:4}),303);
 assert.equal((await read()).status,404);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cms_audit").get().n,5);
 db.exec("UPDATE cms_settings SET migration_verified=1,writes_paused=0");
 const createNews=async()=>{
   const body=new URLSearchParams({type:"post",title:"Example",slug:"example"});
   return compose(new Request("https://cms.test/admin/cms/compose",{method:"POST",headers:{Origin:"https://cms.test","Content-Length":String(body.toString().length)},body}),env,"test@example.test");
 };
 const created=await createNews();
 assert.equal(created.status,303);
 assert.equal((await createNews()).headers.get("Location"),created.headers.get("Location"));
 const newsKey=new URL(created.headers.get("Location"),"https://cms.test").searchParams.get("key");
 assert.equal(await post("publish",{key:newsKey,revision:1}),303);
 const news=await site.fetch(new Request("https://www.solusi-sertifikat.com/berita/example/"),env);
 assert.match(await news.text(),/Example/);
 // Search and overview operate on real SQLite queries and escaped titles.
 db.prepare("INSERT INTO cms_documents(id,type,published_json,revision,updated_at) VALUES(?, ?, ?, 1, 1)").run("test-record","post",JSON.stringify({title:"Artikel unik <script>"}));
 const cmsGet=async path=>{const url=new URL("https://cms.test"+path);return cmsAdmin(new Request(url),env,"test@example.test",url)};
 assert.match(await (await cmsGet("/admin/cms")).text(),/Halaman terakhir dikerjakan/);
 const search=await (await cmsGet("/admin/cms/list?type=post&q=unik&status=published")).text();
 assert.match(search,/Artikel unik &lt;script&gt;/);
 assert.match(await (await cmsGet("/admin/cms/list?type=post&q=missing")).text(),/Tidak ada konten yang cocok/);
 // Media lifecycle is exercised solely against temporary R2-like objects.
 const objects=new Map();
 env.CMS_MEDIA={put:async(k,bytes)=>{objects.set(k,bytes);return {size:bytes.length}},head:async k=>{const x=objects.get(k);return x?{size:x.length}:null},get:async k=>{const x=objects.get(k);return x?{size:x.length,body:x}:null}};
 const form=new FormData();form.append("label","Fixture artwork");form.append("file",new File([Uint8Array.from([255,216,255,0,0,0,0,0,0,0,0,0,0,0,255,217])],"fixture.jpg",{type:"image/jpeg"}));
 const uploadUrl=new URL("https://cms.test/admin/cms/builder/media/upload");
 const encoded=new Request(uploadUrl,{method:"POST",body:form}),uploadedBytes=await encoded.arrayBuffer();
 const upload=new Request(uploadUrl,{method:"POST",headers:{Origin:uploadUrl.origin,"Content-Type":encoded.headers.get("Content-Type"),"Content-Length":String(uploadedBytes.byteLength)},body:uploadedBytes});
 assert.equal((await builderAdmin(upload,env,"test@example.test",uploadUrl)).status,303);
 const media=db.prepare("SELECT id,ext,state FROM cms_builder_media").get();assert.equal(media.state,"ready");
 assert.equal(await post("media/publish",{id:media.id,public:"yes"}),303);
 assert.equal(await post("media/rename",{id:media.id,label:"Renamed"}),303);
 assert.equal(db.prepare("SELECT label FROM cms_builder_media").get().label,"Renamed");
 const mediaLink="/cms-media/"+media.id+"."+media.ext;
 assert.equal(await post("create",{slug:"media-page"}),303);
 assert.equal(await post("save",{key:"page:media-page",revision:1,title:"Media",hero_image:mediaLink}),303);
 assert.equal(await post("media/privatize",{id:media.id,confirm:"yes"}),409);
 assert.equal(await post("save",{key:"page:media-page",revision:2,title:"No media"}),303);
 assert.equal(await post("media/privatize",{id:media.id,confirm:"yes"}),303);
 assert.equal(db.prepare("SELECT state FROM cms_builder_media").get().state,"ready");
 assert.equal(objects.size,1);
 assert.equal(await post("save",{key:"page:media-page",revision:3,title:"Broken media",hero_image:mediaLink}),303);
 assert.equal(await post("publish",{key:"page:media-page",revision:4}),409);
 assert.equal(db.prepare("SELECT revision FROM cms_builder_items WHERE key='page:media-page'").get().revision,4);
 db.close();
});
import {initialPage,compose} from "../cms/editor.mjs";
test("compose preserves legacy detail routes, rejects unsafe slugs and opaque requests",async()=>{
 const p=initialPage("post",{title:"Artikel",slug:{current:"contoh"},body:[{children:[{text:"Teks"}]}]});
 assert.equal(p.route,"/berita/contoh");assert.equal(p.blocks[0].text,"Teks");
 assert.equal(initialPage("layanan",{title:"CV",slug:"cv"}).route,"/layanan/cv");
 assert.throws(()=>initialPage("post",{title:"Bad",slug:"../admin"}));
 assert.equal((await compose(new Request("https://test.invalid/admin/cms/compose",{method:"POST"}),{},"actor")).status,403);
});
test("templates and atomic direct publishing preserve previous version and reject unpublished images",async()=>{
 const db=new DatabaseSync(":memory:");
 for(const path of ["cms/migrations/0001_cms.sql","cms/migrations/0002_source_snapshot.sql","builder/schema.sql"])db.exec(readFileSync(new URL("../"+path,import.meta.url),"utf8"));
 db.exec("INSERT INTO cms_source_snapshot VALUES(1,'fixture',1,0,0,'verified',1);UPDATE cms_builder_settings SET paused=0");
 function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
 const env={CMS_DB:{prepare:prepared,async batch(stmts){db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out}catch(e){db.exec("ROLLBACK");throw e}}},BUILDER_WRITES_ENABLED:"true",ASSETS:{fetch:()=>new Response("legacy",{status:404})}};
 const post=async(action,fields)=>{const url=new URL("https://cms.test/admin/cms/builder/"+action),body=new URLSearchParams(fields);return builderAdmin(new Request(url,{method:"POST",headers:{Origin:url.origin,"Content-Length":String(body.toString().length)},body}),env,"test@example.test",url)};
 try{
  assert.equal((await post("create",{slug:"service",title:"Layanan",template:"service"})).status,303);
  const key="page:service",row=()=>db.prepare("SELECT * FROM cms_builder_items WHERE key=?").get(key);
  assert.deepEqual(JSON.parse(row().draft_json).blocks.map(b=>b.type),["text","cards","faq","cta"]);
  assert.equal((await site.fetch(new Request("https://www.solusi-sertifikat.com/halaman/service/"),env)).status,404);
  const fields={key,revision:1,title:"Public version",intent:"publish",block0_type:"split",block0_design_padding:"64"};
  assert.equal((await post("save",fields)).status,303);assert.equal(row().draft_json,null);assert.equal(JSON.parse(row().published_json).title,"Public version");
  assert.equal((await post("save",{...fields,revision:2,title:"Update",block0_image:"/cms-media/12345678-1234-4123-8123-123456789abc.jpg"})).status,409);
  assert.equal(row().revision,2);
  assert.equal((await post("save",{...fields,revision:2,title:"Updated version"})).status,303);
  assert.equal(JSON.parse(db.prepare("SELECT published_json FROM cms_builder_history WHERE item_key=?").get(key).published_json).title,"Public version");
  assert.equal((await post("save",{...fields,revision:2,title:"Stale update"})).status,409);
  assert.match(await (await site.fetch(new Request("https://www.solusi-sertifikat.com/halaman/service/"),env)).text(),/Updated version/);
 }finally{db.close()}
});
test("legacy catalogue creates one editable draft with original text and asset; keeps public source unchanged",async()=>{
 const db=new DatabaseSync(":memory:");
 for(const path of ["cms/migrations/0001_cms.sql","cms/migrations/0002_source_snapshot.sql","builder/schema.sql"])db.exec(readFileSync(new URL("../"+path,import.meta.url),"utf8"));
 db.exec("INSERT INTO cms_source_snapshot VALUES(1,'fixture',1,0,0,'verified',1);UPDATE cms_builder_settings SET paused=0;UPDATE cms_settings SET migration_verified=1,writes_paused=0");
 const source={title:"Layanan lama",slug:{current:"layanan-lama"},shortDesc:"Ringkasan asli",icon:{asset:{_ref:"image-fixture"}},description:[{_type:"block",children:[{text:"Isi asli"}]}]};
 db.prepare("INSERT INTO cms_documents(id,type,published_json,revision,updated_at) VALUES(?, 'layanan', ?, 1, 1)").run("legacy-service",JSON.stringify(source));
 // Builder must obtain media references from the ready asset registry. Test mapping independently of the source.
 const initial=initialPage("layanan",source,[{id:"image-fixture",url:"/migrated-media/image-fixture.png"}]);
 assert.equal(initial.hero.image,"/migrated-media/image-fixture.png");assert.equal(initial.hero.text,"Ringkasan asli");assert.equal(initial.blocks[0].text,"Isi asli");
 function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
 const env={CMS_DB:{prepare:prepared,async batch(stmts){db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out}catch(e){db.exec("ROLLBACK");throw e}}},BUILDER_WRITES_ENABLED:"true",CMS_WRITES_ENABLED:"true",ASSETS:{fetch:()=>new Response("Legacy original")}};
 const path="https://cms.test/admin/cms/builder";
 const list=()=>builderAdmin(new Request(path),env,"test@example.test",new URL(path));
 const open=()=>{const url=new URL("https://cms.test/admin/cms/compose"),body=new URLSearchParams({type:"layanan",id:"legacy-service"});return cmsAdmin(new Request(url,{method:"POST",headers:{Origin:url.origin,"Content-Length":String(body.toString().length)},body}),env,"test@example.test",url)};
 try{
  assert.match(await (await list()).text(),/Layanan lama[\s\S]*Buka sebagai draft/);
  const draft=await open();assert.equal(draft.status,303);
  assert.equal((await open()).headers.get("Location"),draft.headers.get("Location"));
  const row=db.prepare("SELECT draft_json,published_json FROM cms_builder_items WHERE kind='page'").get();assert.equal(row.published_json,null);assert.equal(JSON.parse(row.draft_json).blocks[0].text,"Isi asli");
  assert.equal(JSON.parse(db.prepare("SELECT published_json FROM cms_documents WHERE id='legacy-service'").get().published_json).title,"Layanan lama");
  assert.match(await (await list()).text(),/Layanan lama[\s\S]*Draft editor[\s\S]*Buka editor/);
  const pub=await site.fetch(new Request("https://www.solusi-sertifikat.com/layanan/layanan-lama/"),env);assert.equal(await pub.text(),"Legacy original");
 }finally{db.close()}
});

test("homepage banner editor publishes only approved references and preserves legacy homepage route",async()=>{
 const db=new DatabaseSync(":memory:");
 for(const path of ["cms/migrations/0001_cms.sql","cms/migrations/0002_source_snapshot.sql","builder/schema.sql"])db.exec(readFileSync(new URL("../"+path,import.meta.url),"utf8"));
 db.exec("INSERT INTO cms_source_snapshot VALUES(1,'fixture',1,0,0,'verified',1); UPDATE cms_builder_settings SET paused=0");
 function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
 const env={CMS_DB:{prepare:prepared,async batch(stmts){db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out}catch(e){db.exec("ROLLBACK");throw e}}},BUILDER_WRITES_ENABLED:"true",ASSETS:{fetch:()=>new Response("<main>Original homepage and sections</main>",{headers:{"Content-Type":"text/html"}})}};
 const route="https://cms.test/admin/cms/builder/",user="owner@example.test";
 const get=async path=>{const url=new URL(route+path);return builderAdmin(new Request(url),env,user,url)};
 const post=async(path,data)=>{const url=new URL(route+path),body=new URLSearchParams(data);return builderAdmin(new Request(url,{method:"POST",headers:{Origin:url.origin,"Content-Length":String(body.toString().length)},body}),env,user,url)};
 const design=async()=> (await (await site.fetch(new Request("https://www.solusi-sertifikat.com/_ss/design"),env)).json()).site;
 const mediaId=crypto.randomUUID(),media="/cms-media/"+mediaId+".png";
 db.prepare("INSERT INTO cms_builder_media(id,ext,mime,bytes,label,state,created_at,day) VALUES(?,'png','image/png',100,'Hero fixture','ready',1,'2026-12-23')").run(mediaId);
 const fields={key:"site",revision:"0",override_menu:"0",override_footer:"0",override_identity:"0",hero_mode:"overlay",hero_title:"Hero baru",hero_text:"Konten baru",hero_image:"/neo.png",hero_mobile_image:media,hero_alt:"Banner uji",hero_button_label:"Daftar",hero_button_href:"/pendaftaran"};
 try{
  assert.match(await (await get("edit?key=site&section=hero")).text(),/name="hero_mobile_image"/);
  assert.match(await (await get("preview?key=site")).text(),/www.solusi-sertifikat.com\/neo.png/);
  assert.equal((await post("save",{...fields,intent:"publish"})).status,409);
  assert.equal((await post("save",{...fields,intent:"draft"})).status,303);
  assert.equal(await design(),null);
  assert.match(await (await get("preview?key=site")).text(),/Hero baru/);
  assert.equal((await post("publish",{key:"site",revision:"1"})).status,409);
  db.prepare("UPDATE cms_builder_media SET state='published' WHERE id=?").run(mediaId);
  assert.equal((await post("publish",{key:"site",revision:"1"})).status,303);
  const live=await design();assert.equal(live.hero.title,"Hero baru");assert.equal(live.hero.mobile.image,media);assert.equal(live.homeSlug,"");assert.deepEqual(live.overrides,{identity:false,menu:false,footer:false});
  assert.match(await (await site.fetch(new Request("https://www.solusi-sertifikat.com/"),env)).text(),/Original homepage and sections/);
  assert.equal((await post("save",{...fields,revision:"2",hero_title:"Draft private",intent:"draft"})).status,303);assert.equal((await design()).hero.title,"Hero baru");
  assert.equal((await post("save",{...fields,revision:"3",hero_image:"",hero_mobile_image:"",hero_mode:"banner",hero_title:"",hero_text:"",hero_button_label:"",hero_button_href:"",intent:"publish"})).status,303);
  assert.equal((await design()).hero.mode,"banner");assert.equal((await design()).hero.image,"");
  // Simple editor: default image is visible, media choices are images, and only
  // hero is published even if a separate global draft is waiting.
  const simple=await (await get("edit?key=site&section=hero")).text();
  assert.match(simple,/data-hero-preview="desktop" src="https:\/\/www.solusi-sertifikat.com\/neo.png"/);
  assert.match(simple,/Ganti gambar/);assert.match(simple,/data-media="\/solusi.jpeg"/);assert.match(simple,/hero-save\?key=site/);
  const old=await design();
  db.prepare("UPDATE cms_builder_items SET draft_json=? WHERE key='site'").run(JSON.stringify({...old,brand:"Unpublished brand",footerText:"Unpublished footer"}));
  const quick={key:"site",revision:"4",hero_image:"/solusi.jpeg",hero_mobile_image:"",hero_mode:"banner",intent:"draft"};
  assert.equal((await post("hero-save",quick)).status,303);
  assert.equal((await design()).hero.image,"");
  assert.equal((await post("hero-save",{...quick,intent:"publish"})).status,409);
  assert.equal((await post("hero-save",{...quick,revision:"5",intent:"publish",hero_image:"https://evil.test/image.png"})).status,400);
  db.prepare("UPDATE cms_builder_media SET state='ready' WHERE id=?").run(mediaId);
  assert.equal((await post("hero-save",{...quick,revision:"5",intent:"publish",hero_image:media})).status,409);
  assert.equal((await post("hero-save",{...quick,revision:"5",intent:"publish"})).status,303);
  const quickLive=await design();
  assert.equal(quickLive.hero.image,"/solusi.jpeg");assert.equal(quickLive.brand,old.brand);assert.equal(quickLive.footerText,old.footerText);
  const pending=JSON.parse(db.prepare("SELECT draft_json FROM cms_builder_items WHERE key='site'").get().draft_json);
  assert.equal(pending.brand,"Unpublished brand");assert.equal(pending.footerText,"Unpublished footer");assert.equal(pending.hero.image,"/solusi.jpeg");

 }finally{db.close()}
});
