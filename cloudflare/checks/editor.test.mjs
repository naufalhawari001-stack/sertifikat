import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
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
 db.close();
});
