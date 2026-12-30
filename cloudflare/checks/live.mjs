import assert from "node:assert/strict";
import {chromium} from "playwright-core";
const base="https://www.solusi-sertifikat.com";
const preview="https://solusi-sertifikat-web-preview.naufalhawari001.workers.dev";
const admin="https://solusi-sertifikat-registration.naufalhawari001.workers.dev";
const get=url=>fetch(url,{redirect:"manual",signal:AbortSignal.timeout(20000)});
const apex=await get("https://solusi-sertifikat.com/berita/?check=1");
assert.equal(apex.status,308);assert.equal(apex.headers.get("location"),base+"/berita/?check=1");
for(const path of ["/admin","/admin/cms","/admin/cms/builder","/admin/cms/builder/media","/admin/cms/users","/admin/cms/roles","/admin/cms/activity"]){
 const r=await get(admin+path);
 assert.ok([302,303,307,308].includes(r.status));
 assert.ok(new URL(r.headers.get("location")).origin==="https://spring-hill-ca5a.cloudflareaccess.com");
}
console.log("Apex 308 and seven anonymous Access redirects passed");
const xml=await (await get(base+"/sitemap.xml")).text();
const urls=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1]);
assert.ok(urls.length>=32);
const media=new Set(),failures=[];
for(const url of urls){
 assert.equal(new URL(url).origin,base);
 const r=await get(url),body=await r.text();
 if(r.status!==200||r.headers.get("X-Solusi-Site")!=="cloudflare"||/noindex/i.test(r.headers.get("X-Robots-Tag")||"")||!body.includes('rel="canonical"')||body.includes("cdn.sanity.io"))failures.push(url+" "+r.status);
 for(const m of body.matchAll(/\/migrated-media\/[a-zA-Z0-9_.-]+/g))media.add(m[0]);
}
for(const path of media){
 const r=await get(base+path);
 if(!r.ok||r.headers.get("content-type")?.includes("text/html"))failures.push(path);
 await r.body?.cancel();
}
console.log("Checked",urls.length,"production pages and",media.size,"media URLs",failures);
const browser=await chromium.launch({channel:"chrome",headless:true});
let verifySecureUploads=false;
try{
 for(const host of [base,preview]){
   const page=await browser.newPage();
   // Synthetic browser visits must not record analytics or submit data.
   await page.route("**/*",route=>["GET","HEAD"].includes(route.request().method())?route.continue():route.abort());
   page.setDefaultTimeout(20000);
   page.setDefaultNavigationTimeout(30000);
   page.on("pageerror",e=>failures.push([host,e.name,e.message.slice(0,140)]));
   const scripts=new Set();
   page.on("response",r=>{
     const url=new URL(r.url());
     if(url.origin===host && (r.request().resourceType()==="script" || url.pathname==="/_ss/registration-status") && r.status()>=400)
       failures.push([host,url.href,r.status()]);
   });
   page.on("request",r=>{if(r.resourceType()==="script")scripts.add(new URL(r.url()).pathname)});
   for(const path of ["/","/berita/","/layanan/","/pendaftaran/","/kontak/"]){
     const response=await page.goto(host+path,{waitUntil:"domcontentloaded"});
     if(host===base&&path==="/"){
       const stats=await get(base+"/_ss/footer-stats");
       if(stats.ok){
         assert.deepEqual(Object.keys(await stats.json()).sort(),["day","month","recording","today","total","uniqueToday"]);
         const widget=page.locator("[data-ss-footer-stats]");
         await widget.waitFor({timeout:15000});await widget.scrollIntoViewIfNeeded();
         await page.waitForFunction(()=>[...document.querySelectorAll("[data-ss-footer-stats] dd")].length===4&&[...document.querySelectorAll("[data-ss-footer-stats] dd")].every(x=>/\d/.test(x.textContent)),{},{timeout:15000});
         assert.equal(await widget.getByRole("heading",{name:"Statistik pengunjung"}).count(),1);
         await page.setViewportSize({width:390,height:844});
         assert.ok(await widget.evaluate(el=>el.scrollWidth<=el.clientWidth+2),"Footer statistics mobile overflow");
         await page.setViewportSize({width:1280,height:720});
         console.log("Production aggregate footer statistics and responsive layout verified");
       }
     }
     if(host===base&&path==="/pendaftaran/"){
       const data=await (await get(base+"/_ss/registration-content")).json();
       assert.ok(Array.isArray(data.programs),"Published registration catalog missing");
       const status=page.locator("main [role=status]").first(),program=page.getByRole("combobox",{name:"Skema dan program"});
       const label=data.programs.some(p=>p.open)?"Pendaftaran dibuka":"Pendaftaran sedang ditutup";
       try{await page.getByText(label,{exact:false}).first().waitFor({timeout:15000})}
       catch{await page.reload({waitUntil:"domcontentloaded"});await page.getByText(label,{exact:false}).first().waitFor({timeout:20000})}
       console.log("Public status",await status.textContent());
       for(const p of data.programs){
         await program.selectOption(p.id);
         const button=page.getByRole("button",{name:p.open?"Lanjut ke formulir aman":"Pendaftaran ditutup"});
         await button.waitFor();
         assert.equal(await button.isEnabled(),p.open,p.id+" public gate");
         const panel=page.locator("[data-registration-requirements]");
         await panel.waitFor();
         assert.equal(Number(await panel.getAttribute("data-upload-count")),p.documents.filter(d=>d.required&&!d.companyOnly).length);
         assert.equal(await panel.locator("ol li").count(),p.eligibility.length);
         assert.equal(await panel.locator("ul li").count(),p.documents.length);
         assert.ok(await panel.evaluate((p)=>!!(p.compareDocumentPosition(p.closest("form").querySelector("button[type=submit]"))&Node.DOCUMENT_POSITION_FOLLOWING)));
       }
       if(await page.locator("input[name=nik],input[type=file]").count())failures.push("sensitive fields rendered on public selector");
       const logo=await get(base+"/logo-ss.png");assert.equal(logo.status,200);assert.match(logo.headers.get("content-type"),/image\/png/i);await logo.body?.cancel();
       await page.setViewportSize({width:390,height:844});
       assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Registration mobile overflow");
       verifySecureUploads=data.programs.length>0;
       console.log("Published registration catalog, statuses, requirements and logo verified");
     }
     if(!response.ok())failures.push(host+path);
   }
   console.log(host,"scripts",scripts.size,"public.js",Array.from(scripts).filter(x=>x.endsWith("/public.js")));
   await page.close();
 }
 // Exercise the production browser component with an intercepted published-design
 // response only. This does not write to the live CMS or change the actual banner.
 if(process.env.VERIFY_HOME_HERO==="1"){
 const heroPage=await browser.newPage({viewport:{width:1280,height:720}});
 const heroErrors=[];heroPage.on("pageerror",e=>heroErrors.push(e.message));
 try{
   const design=await (await get(base+"/_ss/design")).json();
   if(!design.site?.homeSlug){
    await heroPage.route("**/*",route=>["GET","HEAD"].includes(route.request().method())?route.continue():route.abort());
    await heroPage.route("**/_ss/visit",route=>route.abort());
    await heroPage.route("**/_ss/live",route=>route.abort());
    await heroPage.route("**/_ss/design",route=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({routes:[],site:{...(design.site||{}),homeSlug:"",overrides:{identity:false,menu:false,footer:false},hero:{mode:"overlay",image:"/logo-ss-long.png",mobile:{image:"/neo.png"},title:"Hero CMS synthetic fixture",text:"Editable body",alt:"Banner fixture",button:{label:"Daftar",href:"/pendaftaran"}}}})}));
    await heroPage.goto(base+"/",{waitUntil:"domcontentloaded"});
    const hero=heroPage.locator("[data-home-hero]");await hero.getByRole("heading",{name:"Hero CMS synthetic fixture"}).waitFor({timeout:20000});
    assert.equal(await hero.locator("img").getAttribute("src"),"/logo-ss-long.png");
    assert.equal(await hero.getByRole("link",{name:"Daftar"}).getAttribute("href"),"/pendaftaran");
    await hero.locator("img").evaluate(img=>img.decode());
    await heroPage.setViewportSize({width:390,height:844});
    await heroPage.waitForFunction(()=>document.querySelector("[data-home-hero] img")?.currentSrc.endsWith("/neo.png"));
    assert.ok(await hero.evaluate(el=>el.scrollWidth<=innerWidth+2));
    assert.deepEqual(heroErrors,[],"Homepage hero must hydrate without React errors");
    console.log("Homepage CMS hero: browser consumes published design, image, title, button and phone source; no live data changed");
   }
 }finally{await heroPage.close()}
 }
 if(verifySecureUploads){
   const page=await browser.newPage({viewport:{width:390,height:844}});
   try{
     await page.route("**/*",route=>["GET","HEAD"].includes(route.request().method())?route.continue():route.abort());
     const content=await (await get(admin+"/registration-content")).json();
     const programs=content.programs;
     assert.ok(programs.length);
     await page.goto(admin+"/pendaftaran?program="+encodeURIComponent(programs[0].id),{waitUntil:"domcontentloaded"});
     const select=page.getByRole("combobox",{name:"Skema dan program"});
     for(const p of programs){
       await select.selectOption(p.id);
       const upload=page.locator(".upload-panel:visible");
       assert.equal(await upload.count(),1);
       assert.equal(await upload.locator('input[type="file"]').count(),p.documents.length);
       assert.equal(await page.locator('input[name="nama"]').isEnabled(),p.open);
       assert.equal(await page.locator('.upload-panel[hidden] input:not([disabled])').count(),0);
       if(typeof p.requiresSubordinates==="boolean")assert.equal(await page.locator("#supervisor-field").isVisible(),p.requiresSubordinates);
       if(p.requiresCompanyChoice&&p.open){
         await page.locator("#company-choice").selectOption("yes");
         assert.equal(await upload.locator('input[type="file"]:not([disabled])').count(),p.documents.length);
       }
     }
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Secure registration mobile overflow");
     console.log("Canonical secure registration upload schemas and production guard match published CMS; no submissions");
   }finally{await page.close()}
 }
}finally{await browser.close()}
assert.ok(media.size>0);
assert.deepEqual(failures,[]);

