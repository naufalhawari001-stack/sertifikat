import assert from "node:assert/strict";
import {chromium} from "playwright-core";
const browser=await chromium.launch({channel:"chrome",headless:true});
const base=process.env.PUBLIC_MOBILE_HOST||"https://www.solusi-sertifikat.com";
const secure="https://solusi-sertifikat-registration.naufalhawari001.workers.dev/pendaftaran?program=Ahli%20K3%20Umum";
const page=await browser.newPage({viewport:{width:320,height:800}});
const assertFits=async(label)=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),label+" overflowing viewport");
const errors=[];
page.on("pageerror",e=>errors.push(e.message));
try{
 // Synthetic browser reading only; do not contaminate analytics, submit or solve Turnstile.
 await page.route("**/*",route=>route.request().method()!=="GET"||new URL(route.request().url()).hostname==="challenges.cloudflare.com"?route.abort():route.continue());
 for(const path of ["/","/layanan/","/pendaftaran/","/berita/","/kontak/","/dokumen/",secure]){
  await page.setViewportSize({width:320,height:800});
  assert.ok((await page.goto(path===secure?path:base+path,{waitUntil:"domcontentloaded"})).ok(),path);
  for(const width of [320,360,390,768,1280]){
   await page.setViewportSize({width,height:800});
   await assertFits(path+" @ "+width);
  }
  if(path===secure){
   await page.setViewportSize({width:320,height:800});
   assert.equal(await page.locator('#program').inputValue(),"Ahli K3 Umum");
   const menu=page.locator('.site-mobile-menu>summary');
   await menu.click();assert.ok(await page.locator('.site-mobile-menu nav').isVisible());
   await assertFits('secure open menu');
   await menu.click();
   assert.ok(await page.locator('#registration input[type=file]:enabled').count()>0);
   // A normal 300px widget occupies real space even when CAPTCHA is blocked.
   await page.locator('#program-turnstile .cf-turnstile').evaluate(el=>{const mock=document.createElement('div');mock.style.cssText='width:300px;height:65px';mock.dataset.qaWidget='';el.append(mock)});
   const box=await page.locator('[data-qa-widget]').boundingBox();assert.ok(box&&box.x>=0&&box.x+box.width<=322,'320px security widget clipped');
  }else if(path==="/"){
   await page.setViewportSize({width:320,height:800});
   const mobile=page.getByRole('button',{name:'Buka menu'});
   await mobile.click();assert.ok(await page.getByRole('button',{name:'Tutup menu'}).isVisible());await assertFits('main open menu');
   await page.getByRole('button',{name:'Tutup menu'}).click();
  }
  console.log('Mobile widths 320, 360, 390, 768, 1280 passed:',path);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
