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
   page.setDefaultTimeout(20000);
   page.setDefaultNavigationTimeout(30000);
   page.on("pageerror",e=>failures.push([host,e.name,e.message.slice(0,140)]));
   const scripts=new Set();
   page.on("response",r=>{
     const url=new URL(r.url());
     if(url.origin===host && (r.request().resourceType()==="script" || url.pathname==="/_ss/registration-status") && r.status()>=400)
       failures.push([url.pathname,r.status()]);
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
       const state=await (await get(base+"/_ss/registration-status")).json();
       const status=page.locator("main [role=status]").first();
       const label=state.open?"Pendaftaran dibuka":"Pendaftaran sedang ditutup";
       const registrationStatus=page.getByText(label,{exact:false}).first();
       try{await registrationStatus.waitFor({timeout:15000})}
       catch{
         // The static HTML and its Next.js chunks can propagate at different times
         // immediately after a release. Require the real hydrated status after one reload.
         console.log("Registration status not hydrated on first load; verifying once more");
         await page.reload({waitUntil:"domcontentloaded"});
         await registrationStatus.waitFor({timeout:20000});
       }
       console.log("Public status",await status.textContent({timeout:3000}).catch(()=>"missing"));
       const program=page.getByRole("combobox",{name:"Skema dan program"});
       await program.selectOption({label:"Pengawas Operasional Pertama (POP)"});
       const popOpen=state.programs?.["Pengawas Operasional Pertama (POP)"]??state.open;
       const button=page.getByRole("button",{name:popOpen?"Lanjut ke formulir aman":"Pendaftaran ditutup"});
       await page.getByText(popOpen?"Pendaftaran dibuka":"Pendaftaran sedang ditutup",{exact:false}).first().waitFor();
       await button.waitFor();
       if(await button.isEnabled()!==popOpen)failures.push("registration form gate mismatch");
       if(state.programs){
         for(const [name,open] of Object.entries(state.programs)){
           await program.selectOption(name);
           await page.getByText(open?"Pendaftaran dibuka":"Pendaftaran sedang ditutup",{exact:false}).first().waitFor();
           const next=page.getByRole("button",{name:open?"Lanjut ke formulir aman":"Pendaftaran ditutup"});
           await next.waitFor();
           assert.equal(await next.isEnabled(),open,name+" public gate");
         }
         await program.selectOption("Pengawas Operasional Pertama (POP)");
       }
       if(await page.locator("input[name=nik],input[type=file]").count())failures.push("sensitive fields rendered on public selector");
       // PR checks may run before deployment. The site's post-deploy workflow must
       // render the new requirements, and subsequent live runs exercise them too.
       if(process.env.GITHUB_WORKFLOW==="Build and deploy Cloudflare website"||await page.locator("[data-registration-requirements]").count()){
         const logo=await get(base+"/logo-ss.png");
         assert.equal(logo.status,200);assert.match(logo.headers.get("content-type"),/image\/png/i);await logo.body?.cancel();
         for(const [name,code,expected] of [["Pertama","POP","10 (sepuluh) tahun"],["Madya","POM","Pengawas Operasional Pertama (POP) yang masih aktif"],["Utama","POU","Pengawas Operasional Madya (POM) yang masih aktif"]]){
           await program.selectOption({label:"Pengawas Operasional "+name+" ("+code+")"});
           const panel=page.locator("[data-registration-requirements]");
           await panel.getByRole("heading",{name:"Persyaratan pendaftaran dan portofolio "+code,exact:true}).waitFor();
           assert.ok((await panel.textContent()).includes(expected),code+" eligibility missing");
           assert.equal(await panel.locator("li").filter({hasText:/BR-0[1-8]/}).count(),8);
           const uploadCount=await panel.getAttribute("data-upload-count");
           if(uploadCount!==null){
             verifySecureUploads=true;
             assert.equal(Number(uploadCount),{POP:17,POM:18,POU:16}[code]);
             assert.match(await panel.textContent(),new RegExp(uploadCount+" berkas wajib"));
           }

           assert.equal(await panel.getByText("Jika bekerja di bidang smelter/industri",{exact:false}).count(),code==="POP"?1:0);
           assert.ok(await panel.evaluate((p)=>!!(p.compareDocumentPosition(p.closest("form").querySelector("button[type=submit]"))&Node.DOCUMENT_POSITION_FOLLOWING)));
         }
         if(verifySecureUploads){
           await program.selectOption({label:"Ahli K3 Umum"});
           const panel=page.locator("[data-registration-requirements]");
           await panel.getByRole("heading",{name:"Persyaratan peserta Ahli K3 Umum",exact:true}).waitFor();
           assert.equal(await panel.locator("ol li").count(),7);
           assert.match(await panel.textContent(),/Surat sehat/);
           assert.match(await panel.textContent(),/utusan perusahaan/);
         }
         await page.setViewportSize({width:390,height:844});
         assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Registration mobile overflow");
         console.log("All three canonical registration requirement lists and logo verified");
       }
     }
     if(!response.ok())failures.push(host+path);
   }
   console.log(host,"scripts",scripts.size,"public.js",Array.from(scripts).filter(x=>x.endsWith("/public.js")));
   await page.close();
 }
 if(verifySecureUploads){
   const page=await browser.newPage({viewport:{width:390,height:844}});
   try{
     const health=await (await get(admin+"/health")).json();
     const programs=[["POP","Pengawas Operasional Pertama (POP)",17],["POM","Pengawas Operasional Madya (POM)",18],["POU","Pengawas Operasional Utama (POU)",16]];
     await page.goto(admin+"/pendaftaran?program="+encodeURIComponent(programs[0][1]),{waitUntil:"domcontentloaded"});
     const select=page.getByRole("combobox",{name:"Skema dan program"});
     for(const [code,program,count] of programs){
       await select.selectOption(program);
       const upload=page.locator(".upload-panel:visible");
       assert.equal(await upload.count(),1);
       assert.equal(await upload.locator('input[type="file"]').count(),count);
       assert.equal(await upload.locator('input[name^="br"]').count(),8);
       assert.equal(await upload.locator('input[name="sertifikatKompetensi"]').count(),code==="POP"?0:1);
       assert.equal(await upload.locator('input[name="ijazah"]').count(),code==="POU"?0:1);
       assert.equal(await upload.locator('input[name="skJabatan"]').count(),code==="POU"?0:1);
       assert.equal(await page.locator('input[name="nama"]').isEnabled(),(health.programs?.[program]??health.registrationOpen));
       assert.equal(await page.locator("#supervisor-field").isVisible(),code!=="POU");
       assert.equal(await page.locator('.upload-panel[hidden] input:not([disabled])').count(),0);
     }
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Secure registration mobile overflow");
     await select.selectOption("Ahli K3 Umum");
     const k3=page.locator(".upload-panel:visible");
     assert.equal(await page.locator(".requirement-panel:visible ol li").count(),7);
     assert.equal(await k3.locator('input[type="file"]:not([disabled])').count(),5);
     assert.ok(await k3.locator('input[name="suratSehat"]').isVisible());
     assert.ok(await page.locator("#company-choice").isVisible());
     assert.ok(!(await k3.locator('input[name="suratKerja"]').isVisible()));
     if(health.programs?.["Ahli K3 Umum"]??health.registrationOpen){
       await page.locator("#company-choice").selectOption("yes");
       assert.equal(await k3.locator('input[type="file"]:not([disabled])').count(),6);
       assert.ok(await k3.locator('input[name="suratKerja"]').isVisible());
     }
     if(health.programs){
       await select.selectOption("Petugas P3K");
       assert.equal(await page.locator('input[name="nama"]').isEnabled(),health.programs["Petugas P3K"]);
     }
     console.log("Canonical secure registration upload schemas: POP 17, POM 18, POU 16; K3 5/6; BR-01–BR-08 and production guard verified without submission");
   }finally{await page.close()}
 }
}finally{await browser.close()}
assert.ok(media.size>0);
assert.deepEqual(failures,[]);
