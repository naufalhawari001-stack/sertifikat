import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {makeOriginalPatches,originalLink,originalVideo} from "./original-model.mjs";
import {originalAdmin} from "./original-admin.mjs";
import {originalPublic} from "../site/original-public.mjs";
const text={id:"aaaaaaaaaaaaaaaaaaaaaaaa",scope:"main",path:["section:0","h2:0"],tag:"h2",kind:"text",source:"Title",index:0,group:"Hero"};
const image={...text,id:"bbbbbbbbbbbbbbbbbbbbbbbb",kind:"image",tag:"img",source:"/neo.png",path:["img:0"]};
const video={...text,id:"cccccccccccccccccccccccc",kind:"video",source:"https://youtu.be/dQw4w9WgXcQ"};
test("original content fields only accept catalogue IDs and typed safe values",()=>{
 assert.equal(makeOriginalPatches([text],{[text.id]:"<script>alert(1)</script>"})[0].value,"<script>alert(1)</script>"); // rendered only as a text node
 assert.throws(()=>makeOriginalPatches([text],{"bad":"x"}));
 assert.throws(()=>makeOriginalPatches([image],{[image.id]:"https://bad.test/x.png"}));
 assert.equal(makeOriginalPatches([image],{[image.id]:"/neo.webp"},["/neo.webp"])[0].value,"/neo.webp");
 assert.equal(originalLink("javascript:alert(1)"),"");assert.equal(originalLink("//attacker.test"),"");assert.equal(originalVideo("https://attacker.test/embed/dQw4w9WgXcQ"),"");
 assert.throws(()=>makeOriginalPatches([video],{[video.id]:"https://attacker.test"}));
 assert.deepEqual(makeOriginalPatches([text],{[text.id]:text.source}),[]);
});
test("original draft privacy, stale revision, public media guard and separate publication",async()=>{
 const db=new DatabaseSync(":memory:");
 for(const p of ["cms/migrations/0001_cms.sql","cms/migrations/0002_source_snapshot.sql","builder/schema.sql"])db.exec(readFileSync(new URL("../"+p,import.meta.url),"utf8"));
 db.exec("INSERT INTO cms_source_snapshot VALUES(1,'fixture',1,0,0,'verified',1); UPDATE cms_builder_settings SET paused=0");
 const prepare=(sql,args=[])=>({bind(...a){return prepare(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}});
 const entry={id:"11111111111111111111",key:"/",title:"Beranda",route:"/",count:2},env={CMS_DB:{prepare,async batch(stmts){db.exec("BEGIN");try{const result=[];for(const s of stmts)result.push(await s.run());db.exec("COMMIT");return result}catch(e){db.exec("ROLLBACK");throw e}}},SITE:{fetch:async req=>new URL(req.url).pathname.endsWith("index.json")?Response.json({entries:[entry],images:["/neo.webp"]}):Response.json({entry,fields:[text,image]})}};
 const route="https://cms.test/admin/cms/builder/original/save?key=site";
 const post=async(data,user)=>{const url=new URL(route),body=new URLSearchParams({id:entry.id,key:"site",...data});return originalAdmin(new Request(url,{method:"POST",headers:{Origin:url.origin,"Content-Length":String(body.toString().length)},body}),{...env,CMS_CURRENT_USER:user},"actor@test",url,true,async()=>[])};
 const pub=async()=>{const url=new URL("https://www.solusi-sertifikat.com/_ss/original-content?route=/");return (await (await originalPublic(new Request(url),env,url)).json()).patches};
 try{
  const changes=JSON.stringify({[text.id]:"Published copy"});
  assert.equal((await post({intent:"draft",revision:0,changes})).status,303);assert.deepEqual(await pub(),[]);
  assert.equal((await post({intent:"publish",revision:0,changes})).status,409);
  const privateID=crypto.randomUUID(),path="/cms-media/"+privateID+".png";
  db.prepare("INSERT INTO cms_builder_media(id,ext,mime,bytes,label,state,created_at,day) VALUES(?,'png','image/png',100,'private','ready',1,'2026-12-23')").run(privateID);
  assert.equal((await post({intent:"publish",revision:1,changes:JSON.stringify({[image.id]:path})})).status,409);
  assert.equal((await post({intent:"publish",revision:1,changes},{role:"editor",permissions:new Set(["pages.read","pages.publish"])})).status,403);
  assert.equal((await post({intent:"publish",revision:1,changes})).status,303);assert.equal((await pub())[0].value,"Published copy");
  assert.equal((await post({intent:"draft",revision:2,changes:"{}"})).status,303);assert.equal((await pub())[0].value,"Published copy");
  assert.equal((await post({intent:"publish",revision:3,changes:"{}"})).status,303);assert.deepEqual(await pub(),[]);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM cms_original_history").get().n,1);
 }finally{db.close()}
});
