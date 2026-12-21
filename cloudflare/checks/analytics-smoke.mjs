// The entire dashboard is exercised with isolated synthetic data, never real analytics.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createServer} from "node:http";
import {chromium} from "playwright-core";
import {analyticsAdmin} from "../builder/analytics.mjs";
const db=new DatabaseSync(":memory:");
db.exec("CREATE TABLE cms_pageviews_daily(day TEXT PRIMARY KEY,views INTEGER NOT NULL)");
const add=db.prepare("INSERT INTO cms_pageviews_daily VALUES(?,?)");
for(let n=1;n<=30;n++)add.run("2026-11-"+String(n).padStart(2,"0"),n);
for(let n=1;n<=22;n++)add.run("2026-12-"+String(n).padStart(2,"0"),n*2);
const p=(sql,args=[])=>({bind(...a){return p(sql,a)},async first(){return db.prepare(sql).get(...args)},async all(){return {results:db.prepare(sql).all(...args)}}});
const env={prepare:p};
const clock=new Date("2026-12-22T01:00:00Z");
let origin;
const server=createServer(async(req,res)=>{
 try{const url=new URL(req.url,origin);const out=await analyticsAdmin(env,url,true,clock);
 res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()))}
 catch(e){console.error(e);res.statusCode=500;res.end("Fixture error")}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));origin="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch({channel:"chrome",headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.setDefaultTimeout(15000);page.setDefaultNavigationTimeout(20000);
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto(origin+"/admin/cms/builder/analytics");
 await page.getByRole("heading",{name:"Statistik kunjungan",exact:true}).waitFor();
 assert.equal(await page.locator("[data-point]").count(),30);
 assert.equal(await page.locator(".an-kpi").count(),4);
 assert.equal(await page.getByText("Pencatatan aktif",{exact:true}).count(),1);
 assert.equal(await page.locator(".an-table tbody tr:not([hidden])").count(),10);
 await page.getByRole("button",{name:"Tampilkan semua 30 hari"}).click();
 assert.equal(await page.locator(".an-table tbody tr:not([hidden])").count(),30);
 await page.getByRole("button",{name:"Tampilkan lebih sedikit"}).click();
 assert.equal(await page.locator(".an-table tbody tr:not([hidden])").count(),10);
 await page.locator("[data-point]").first().hover();
 assert.equal(await page.locator("[data-chart-value]").textContent(),"23 tayangan");
 await page.locator("[data-point]").last().focus();
 assert.equal(await page.locator("[data-chart-value]").textContent(),"44 tayangan");
 await page.getByRole("link",{name:"7 hari",exact:true}).click();
 assert.equal(await page.locator("[data-point]").count(),7);
 assert.equal(await page.locator(".an-segment [aria-current=page]").textContent(),"7 hari");
 assert.equal(await page.locator(".an-kpi .an-number").first().textContent(),"266");
 const downloadPromise=page.waitForEvent("download");
 await page.getByRole("link",{name:"Ekspor CSV"}).click();
 const download=await downloadPromise;
 assert.match(download.suggestedFilename(),/statistik-solusi-sertifikat-2026-12-16-2026-12-22\.csv/);
 assert.equal(await download.failure(),null);
 const csv=await fetch(origin+"/admin/cms/builder/analytics?period=7&export=csv");
 assert.match(await csv.text(),/2026-12-22,44,Tercatat/);
 await page.getByRole("link",{name:"90 hari",exact:true}).click();
 assert.equal(await page.locator("[data-point]").count(),90);
 assert.ok(await page.locator(".an-unknown").count()>0);
 assert.ok(await page.getByText(/Pencatatan dimulai/).isVisible());
 for(const width of [1440,1024,768,390,320]){
  await page.setViewportSize({width,height:900});
  assert.ok(await page.locator(".an").evaluate(el=>el.scrollWidth<=el.clientWidth+2),"dashboard overflows at "+width);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"page overflows at "+width);
  assert.equal(await page.locator(".an-panel").count(),4);
 }
 assert.deepEqual(errors,[]);
 console.log("Analytics browser passed: periods, actual chart tooltip, table expansion, CSV download, sparse history, and 1440/1024/768/390/320 responsive layouts.");
}finally{await browser?.close();server.closeAllConnections();server.close();db.close()}
