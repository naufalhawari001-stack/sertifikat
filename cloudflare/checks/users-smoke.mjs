import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
import {chromium} from "playwright-core";
import {systemAdmin} from "../cms/users.mjs";
import {resolveUser,authorize} from "../cms/rbac.mjs";
const db=new DatabaseSync(":memory:");
for(const file of ["cms/migrations/0001_cms.sql","cms/migrations/0002_source_snapshot.sql","builder/schema.sql","cms/migrations/0003_rbac.sql"])
 db.exec(readFileSync(new URL("../"+file,import.meta.url),"utf8"));
function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
const CMS_DB={prepare:prepared,async batch(stmts){db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out}catch(e){db.exec("ROLLBACK");throw e}}};
const env={CMS_DB,ADMIN_EMAILS:"owner@example.test"};
const owner=await resolveUser(env,{email:"owner@example.test",iat:Math.floor(Date.now()/1000)});
let origin;
const server=createServer(async (req,res)=>{
 try{
  const chunks=[];for await(const part of req)chunks.push(part);
  const url=new URL(req.url,origin);
  const request=new Request(url,{method:req.method,headers:req.headers,...(req.method==="POST"?{body:Buffer.concat(chunks)}:{})});
  const result=await authorize(request,env,owner,url)||await systemAdmin(request,env,owner,url);
  res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
 }catch(e){res.statusCode=500;res.end("Fixture error");console.error(e)}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
origin="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:"chrome"}),headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto(origin+"/admin/cms/users");
 await page.getByRole("heading",{name:"Manajemen Pengguna",exact:true}).waitFor();
 await page.getByRole("textbox",{name:"Nama lengkap"}).fill("Admin Uji");
 await page.getByRole("textbox",{name:"Email",exact:true}).fill("new@example.test");
 await page.getByRole("button",{name:"Tambah pengguna",exact:true}).click();
 const user=()=>page.getByRole("row").filter({hasText:"new@example.test"});
 await user().waitFor();
 assert.match(await user().textContent(),/Administrator.*Aktif/);
 await user().getByRole("link",{name:"Undang via email"}).click();
 assert.match(await page.getByRole("link",{name:"Buka email undangan"}).getAttribute("href"),/^mailto:new%40example.test/);
 await page.getByRole("link",{name:"Kembali",exact:true}).click();
 await user().getByRole("link",{name:"Edit",exact:true}).click();
 await page.getByLabel("Nama",{exact:true}).fill("Editor Uji");
 await page.getByLabel("Peran",{exact:true}).selectOption("editor");
 await page.getByRole("button",{name:"Simpan perubahan"}).click();
 assert.match(await user().textContent(),/Editor Uji.*Editor/);
 await user().getByRole("link",{name:"Nonaktifkan",exact:true}).click();
 await page.getByRole("link",{name:"Batal"}).click();
 assert.match(await user().textContent(),/Aktif/);
 await user().getByRole("link",{name:"Nonaktifkan",exact:true}).click();
 await page.getByRole("button",{name:"Ya, nonaktifkan",exact:true}).click();
 assert.match(await user().textContent(),/Nonaktif/);
 await user().getByRole("link",{name:"Aktifkan",exact:true}).click();
 await page.getByRole("button",{name:"Ya, aktifkan"}).click();
 assert.match(await user().textContent(),/Aktif/);
 await page.getByLabel("Cari nama atau email").fill("new@example.test");
 await page.getByRole("button",{name:"Cari",exact:true}).click();
 await user().waitFor();
 assert.equal(await page.getByRole("row").filter({hasText:"owner@example.test"}).count(),0);
 await user().getByRole("link",{name:"Hapus",exact:true}).click();
 await page.getByRole("button",{name:"Ya, hapus"}).click();
 assert.equal(await user().count(),0);
 await page.getByRole("link",{name:"Peran & Hak Akses",exact:true}).click();
 await page.getByLabel("Artikel & berita Publikasi").uncheck();
 await page.getByRole("button",{name:"Simpan hak akses"}).click();
 assert.equal(db.prepare("SELECT enabled FROM cms_role_permissions WHERE role='administrator' AND permission='articles.publish'").get().enabled,0);
 await page.getByRole("link",{name:"Riwayat Aktivitas",exact:true}).click();
 assert.match(await page.locator("main").textContent(),/user-delete/);
 await page.setViewportSize({width:390,height:844});
 await page.getByRole("button",{name:"Tampilkan menu"}).click();
 await page.getByRole("link",{name:"Manajemen Pengguna",exact:true}).click();
 await page.getByRole("heading",{name:"Manajemen Pengguna",exact:true}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Mobile viewport overflow");
 assert.deepEqual(errors,[]);
 console.log("User management browser smoke passed: desktop/mobile, CRUD, invite, roles, search, confirmation, audit.");
}finally{await browser?.close();server.close()}
