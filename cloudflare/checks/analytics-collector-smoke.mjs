// Synthetic browser against intercepted first-party requests. Never sends a production visit.
import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {execFileSync} from "node:child_process";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL,fileURLToPath} from "node:url";
// Run the actual public Worker bundle with keepNames enabled (the production
// bundler previously added unresolved helpers to Function.toString() output).
const bundleDir=mkdtempSync(join(tmpdir(),"ss-analytics-bundle-"));
let VISIT_SCRIPT;
try{
 const entry=fileURLToPath(new URL("../site/production.mjs",import.meta.url)),out=join(bundleDir,"production.mjs");
 execFileSync("npx",["--yes","esbuild@0.25.12",entry,"--bundle","--keep-names","--platform=browser","--format=esm","--outfile="+out],{stdio:"inherit",timeout:120000});
 const {default:worker}=await import(pathToFileURL(out).href);
 const response=await worker.fetch(new Request("https://www.solusi-sertifikat.com/_ss/visit.js?v=4"),{});
 assert.equal(response.status,200);VISIT_SCRIPT=await response.text();assert.doesNotMatch(VISIT_SCRIPT,/__name\s*\(/);
}finally{rmSync(bundleDir,{recursive:true,force:true})}
const domain="https://www.solusi-sertifikat.com";
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:"chrome"}),headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),visits=[],heartbeats=[],errors=[];
 await page.clock.install();
 page.on("pageerror",e=>errors.push(e.message));
 await page.route(domain+"/**",async route=>{
  const u=new URL(route.request().url());
  if(u.pathname==="/_ss/visit.js")return route.fulfill({contentType:"application/javascript",body:VISIT_SCRIPT});
  if(u.pathname==="/_ss/live"){heartbeats.push(route.request().postDataJSON());assert.equal(route.request().headers()["cookie"],undefined);return route.fulfill({status:204})}
  if(u.pathname==="/_ss/visit"){visits.push(route.request().postDataJSON());assert.equal(route.request().headers()["cookie"],undefined);return route.fulfill({status:204})}
  return route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="id"><head><title>Fixture</title></head><body><h1>Fixture</h1><script src="/_ss/visit.js" defer></script></body></html>'});
 });
 const waitLive=async n=>{for(let i=0;i<50&&heartbeats.length<n;i++)await page.waitForTimeout(100);assert.equal(heartbeats.length,n)};
 const wait=async n=>{for(let i=0;i<50&&visits.length<n;i++)await page.waitForTimeout(100);assert.equal(visits.length,n)};
 await page.goto(domain+"/?utm_source=google&private=secret");
 await wait(1);assert.equal(heartbeats.length,0);assert.deepEqual(visits[0],{path:"/",source:"Google"});
 assert.ok(await page.getByRole("button",{name:"Izinkan ID anonim"}).isVisible());
 assert.equal(await page.evaluate(()=>localStorage.getItem("ss-analytics-id-v1")),null);
 assert.ok(await page.locator("#ss-stat-choices").evaluate(e=>e.getBoundingClientRect().right<=innerWidth));
 await page.getByRole("button",{name:"Izinkan ID anonim"}).click();await waitLive(1);assert.deepEqual(Object.keys(heartbeats[0]),["visitor"]);
 await page.evaluate(()=>history.pushState({},"","/kontak/?email=secret"));await wait(2);assert.match(visits[1].visitor,/^[a-f0-9]{32}$/);assert.equal(visits[1].path,"/kontak/");assert.equal(visits[1].source,"Internal");
 await page.goto(domain+"/layanan/");await wait(3);assert.equal(visits[2].visitor,visits[1].visitor);assert.equal(heartbeats[0].visitor,visits[1].visitor);
 await page.clock.fastForward(125000);await waitLive(2);assert.equal(heartbeats[1].visitor,heartbeats[0].visitor);assert.equal(visits.length,3);
 await page.getByRole("button",{name:"Pengaturan statistik"}).click();await page.getByRole("button",{name:"Tanpa ID"}).click();
 assert.equal(await page.evaluate(()=>localStorage.getItem("ss-analytics-id-v1")),null);
 assert.equal(heartbeats.length,2);await page.clock.fastForward(125000);assert.equal(heartbeats.length,2);
 await page.evaluate(()=>history.pushState({},"","/berita/"));await wait(4);assert.ok(!("visitor" in visits[3]));
 await page.getByRole("button",{name:"Pengaturan statistik"}).click();await page.getByRole("button",{name:"Tolak semua"}).click();
 await page.goto(domain+"/promo/");await page.waitForTimeout(500);assert.equal(visits.length,4);assert.equal(heartbeats.length,2);
 assert.ok(!JSON.stringify(visits).includes("secret"));assert.deepEqual(errors,[]);
 console.log("Public analytics E2E passed: consent, dedup ID persistence, source classification, no raw query/cookie, mobile preference controls, and opt-out.");
}finally{await browser.close()}
