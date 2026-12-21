// Synthetic browser against intercepted first-party requests. Never sends a production visit.
import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {VISIT_SCRIPT} from "../builder/analytics-collector.mjs";
const domain="https://www.solusi-sertifikat.com";
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:"chrome"}),headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),visits=[],errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.route(domain+"/**",async route=>{
  const u=new URL(route.request().url());
  if(u.pathname==="/_ss/visit.js")return route.fulfill({contentType:"application/javascript",body:VISIT_SCRIPT});
  if(u.pathname==="/_ss/visit"){visits.push(route.request().postDataJSON());assert.equal(route.request().headers()["cookie"],undefined);return route.fulfill({status:204})}
  return route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="id"><head><title>Fixture</title></head><body><h1>Fixture</h1><script src="/_ss/visit.js" defer></script></body></html>'});
 });
 const wait=async n=>{for(let i=0;i<50&&visits.length<n;i++)await page.waitForTimeout(100);assert.equal(visits.length,n)};
 await page.goto(domain+"/?utm_source=google&private=secret");
 await wait(1);assert.deepEqual(visits[0],{path:"/",source:"Google"});
 assert.ok(await page.getByRole("button",{name:"Izinkan ID anonim"}).isVisible());
 assert.equal(await page.evaluate(()=>localStorage.getItem("ss-analytics-id-v1")),null);
 assert.ok(await page.locator("#ss-stat-choices").evaluate(e=>e.getBoundingClientRect().right<=innerWidth));
 await page.getByRole("button",{name:"Izinkan ID anonim"}).click();
 await page.evaluate(()=>history.pushState({},"","/kontak/?email=secret"));await wait(2);assert.match(visits[1].visitor,/^[a-f0-9]{32}$/);assert.equal(visits[1].path,"/kontak/");assert.equal(visits[1].source,"Internal");
 await page.goto(domain+"/layanan/");await wait(3);assert.equal(visits[2].visitor,visits[1].visitor);
 await page.getByRole("button",{name:"Pengaturan statistik"}).click();await page.getByRole("button",{name:"Tanpa ID"}).click();
 assert.equal(await page.evaluate(()=>localStorage.getItem("ss-analytics-id-v1")),null);
 await page.evaluate(()=>history.pushState({},"","/berita/"));await wait(4);assert.ok(!("visitor" in visits[3]));
 await page.getByRole("button",{name:"Pengaturan statistik"}).click();await page.getByRole("button",{name:"Tolak semua"}).click();
 await page.goto(domain+"/promo/");await page.waitForTimeout(500);assert.equal(visits.length,4);
 assert.ok(!JSON.stringify(visits).includes("secret"));assert.deepEqual(errors,[]);
 console.log("Public analytics E2E passed: consent, dedup ID persistence, source classification, no raw query/cookie, mobile preference controls, and opt-out.");
}finally{await browser.close()}
