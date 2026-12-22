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
     if(host===base&&path==="/pendaftaran/"){
       const state=await (await get(base+"/_ss/registration-status")).json();
       const status=page.locator("main [role=status]").first();
       const label=state.open?"Pendaftaran dibuka":"Pendaftaran sedang ditutup";
       await page.getByText(label,{exact:false}).first().waitFor({timeout:12000}).catch(()=>failures.push("status not rendered"));
       console.log("Public status",await status.textContent({timeout:3000}).catch(()=>"missing"));
       const program=page.getByRole("combobox",{name:"Skema dan program"});
       await program.selectOption({label:"Pengawas Operasional Pertama (POP)"});
       const button=page.getByRole("button",{name:state.open?"Lanjut ke formulir aman":"Pendaftaran ditutup"});
       if(await button.count()!==1||await button.isEnabled()!==state.open)failures.push("registration form gate mismatch");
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
           assert.equal(await panel.getByText("Jika bekerja di bidang smelter/industri",{exact:false}).count(),code==="POP"?1:0);
           assert.ok(await panel.evaluate((p)=>!!(p.compareDocumentPosition(p.closest("form").querySelector("button[type=submit]"))&Node.DOCUMENT_POSITION_FOLLOWING)));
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
}finally{await browser.close()}
assert.ok(media.size>0);
assert.deepEqual(failures,[]);
