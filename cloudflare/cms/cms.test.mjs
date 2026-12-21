import {test} from "node:test";import assert from "node:assert/strict";
import {sourceIdentity, assetReferences, editableDraft, knownType} from "./model.mjs";
import {cmsAdmin} from "./admin.mjs";
test("Sanity draft and published versions retain separate state and stable id",()=>{
 assert.deepEqual(sourceIdentity({_id:"drafts.abc",_type:"post"}),{id:"abc",state:"draft",type:"post"});
 assert.equal(sourceIdentity({_id:"abc",_type:"post"}).state,"published");
 assert.equal(sourceIdentity({_id:"versions.release.abc",_type:"post"}).state,"release-version");
});
test("Portable Text asset references keep nested refs, deduplicated",()=>assert.deepEqual(assetReferences({image:{asset:{_ref:"image-aaa"}},body:[{asset:{_ref:"image-aaa"}},{file:{_ref:"file-bbb"}}]}),["image-aaa","file-bbb"]));
test("Draft editing rejects unknown fields and types",()=>{
 assert.equal(knownType("constructor"),false);
 assert.throws(()=>editableDraft("post","abc",{secret:"private"}));
 assert.throws(()=>editableDraft("post","drafts.abc",{}));
 assert.deepEqual(editableDraft("post","abc",{title:"Berita"}),{_id:"drafts.abc",_type:"post",title:"Berita"});
});
test("CMS denies unauthenticated users before database access",async()=>{
 const url=new URL("https://example.com/admin/cms");const result=await cmsAdmin(new Request(url),{},null,url);
 assert.equal(result.status,403);assert.equal(result.headers.get("Cache-Control"),"private, no-store");
});
test("CMS fails closed without database",async()=>{
 const url=new URL("https://example.com/admin/cms");assert.equal((await cmsAdmin(new Request(url),{},"test@example.com",url)).status,503);
});
