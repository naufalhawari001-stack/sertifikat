import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {analyticsReport,analyticsAdmin,analyticsCSV,selectedPeriod,selectedRange} from "./analytics.mjs";
const fixture=rows=>{
 const db=new DatabaseSync(":memory:");
 db.exec("CREATE TABLE cms_pageviews_daily(day TEXT PRIMARY KEY,views INTEGER NOT NULL CHECK(views BETWEEN 0 AND 20000))");
 db.exec(readFileSync(new URL("../cms/migrations/0005_analytics_details.sql",import.meta.url),"utf8"));
 db.exec(readFileSync(new URL("../cms/migrations/0006_analytics_realtime.sql",import.meta.url),"utf8"));
 for(const row of rows)db.prepare("INSERT INTO cms_pageviews_daily VALUES(?,?)").run(...row);
 const prepared=(sql,args=[])=>({bind(...p){return prepared(sql,p)},async all(){return {results:db.prepare(sql).all(...args)}},async first(){return db.prepare(sql).get(...args)}});
 return {prepare:prepared,close:()=>db.close(),sql:db,data:()=>db.prepare("SELECT * FROM cms_pageviews_daily ORDER BY day").all()};
};
const clock=new Date("2026-12-22T01:00:00Z");
test("statistics keep the exact existing data and distinguish pre-tracking dates from zero",async()=>{
 const db=fixture([["2026-12-21",30]]);
 try{
  const before=db.data(),r=await analyticsReport(db,30,clock);
  assert.equal(r.start,"2026-11-23");assert.equal(r.days.length,30);assert.equal(r.days[0].views,null);
  assert.deepEqual(r.days.slice(-2),[{day:"2026-12-21",views:30},{day:"2026-12-22",views:0}]);
  assert.equal(r.covered,2);assert.equal(r.total,30);assert.equal(r.month,30);assert.equal(r.views,30);assert.equal(r.average,15);assert.equal(r.active,1);
  assert.equal(r.previousCovered,0);assert.equal(r.peak.day,"2026-12-21");assert.equal(r.weekdaysData[0].label,"Senin");assert.equal(r.weekdaysData[0].views,30);
  assert.deepEqual(db.data(),before);
 }finally{db.close()}
});
test("period totals, previous period, monthly total and lifetime remain independent",async()=>{
 const db=fixture([["2026-10-01",100],["2026-12-01",9],["2026-12-09",11],["2026-12-12",17],["2026-12-16",25],["2026-12-22",40]]);
 try{const r=await analyticsReport(db,7,clock);assert.equal(r.views,65);assert.equal(r.prior,28);assert.equal(r.month,102);assert.equal(r.total,202);assert.equal(r.covered,7);assert.equal(r.previousCovered,7);assert.equal(r.todayViews,40);assert.equal(r.yesterdayViews,0);assert.equal(r.peak.views,40);assert.equal(r.active,2);assert.equal(r.weekdaysData.reduce((a,x)=>a+x.views,0),65)}finally{db.close()}
});
test("empty analytics has no fabricated coverage or comparison, validates periods",async()=>{
 const db=fixture([]);
 try{const r=await analyticsReport(db,90,clock);assert.equal(r.views,0);assert.equal(r.covered,0);assert.equal(r.previousCovered,0);assert.ok(r.days.every(d=>d.views===null));assert.equal(r.average,null);assert.equal(r.peak,null);assert.equal(r.todayViews,null);
 for(const p of ["999999","<script>",null,"7 OR 1=1","7.1"])assert.equal(selectedPeriod(p),30);
 assert.equal(selectedPeriod("7"),7);
 const html=await (await analyticsAdmin(db,new URL("https://example.test/admin/cms/builder/analytics?period=7"),false,clock)).text();assert.match(html,/Pencatatan dijeda/);assert.match(html,/Belum ada tayangan tercatat/);assert.equal((html.match(/ data-point data-date=/g)||[]).length,7);
 }finally{db.close()}
});
test("CSV export is period-bounded, noncacheable and distinguishes no data",async()=>{
 const db=fixture([["2026-12-21",30]]);
 try{const r=await analyticsAdmin(db,new URL("https://example.test/admin/cms/builder/analytics?period=7&export=csv"),true,clock);assert.equal(r.status,200);assert.match(r.headers.get("content-type"),/text\/csv/);assert.match(r.headers.get("content-disposition"),/attachment/);assert.equal(r.headers.get("cache-control"),"private, no-store");const csv=await r.text();assert.match(csv,/2026-12-20,,Belum tercatat/);assert.match(csv,/2026-12-21,30,Tercatat/);assert.match(csv,/2026-12-22,0,Tercatat/);assert.equal(csv.trim().split(/\r?\n/).length,8)}finally{db.close()}
});
test("rendered analytics preserves shared sidebar and honest sparse graph",async()=>{
 const db=fixture([["2026-12-21",30]]);
 try{const res=await analyticsAdmin(db,new URL("https://example.test/admin/cms/builder/analytics?period=90"),true,clock),html=await res.text();assert.equal(res.status,200);assert.match(html,/Pencatatan aktif/);assert.match(html,/Pencatatan dimulai 21 Des 2026/);assert.match(html,/data-analytics-chart/);assert.match(html,/data-cms-sidebar/);assert.match(html,/Ekspor CSV/);assert.match(html,/Belum ada pembanding/);assert.match(res.headers.get("content-security-policy"),/script-src 'nonce-/);assert.equal((html.match(/ data-point data-date=/g)||[]).length,90);assert.match(html,/Pengunjung unik/);assert.match(html,/Belum ada data rinci/)}finally{db.close()}
});

import {authorize,rolePermissions} from "../cms/rbac.mjs";
test("statistics and CSV export require the same backend RBAC permission",async()=>{
 for(const suffix of ["","?period=90&export=csv","?period=7&export=detail","?live=1","?start=2026-12-01&end=2026-12-10"]){
  const url=new URL("https://example.test/admin/cms/builder/analytics"+suffix),req=new Request(url);
  assert.equal((await authorize(req,{}, {role:"author",permissions:rolePermissions("author")},url)).status,403);
  assert.equal((await authorize(req,{}, {role:"editor",permissions:new Set(["dashboard.read"])},url)).status,403);
  assert.equal(await authorize(req,{}, {role:"administrator",permissions:new Set(["analytics.read"])},url),null);
 }
});

import {comparisonReport} from "./analytics-comparison.mjs";
import {analyticsDetails} from "./analytics-details.mjs";
test("custom date range includes both endpoints, equal preceding days, today KPI remains current, exports follow filter",async()=>{
 const db=fixture([["2026-12-01",3],["2026-12-02",6],["2026-12-03",10],["2026-12-04",20],["2026-12-22",44]]);
 try{
  const range=selectedRange(new URLSearchParams("start=2026-12-03&end=2026-12-04"),clock),r=await analyticsReport(db,range,clock);
  assert.equal(r.period,2);assert.equal(r.end,"2026-12-04");assert.equal(r.prevStart,"2026-12-01");assert.equal(r.prevEnd,"2026-12-02");assert.equal(r.views,30);assert.equal(r.prior,9);assert.equal(r.todayViews,44);assert.equal(r.total,83);
  const res=await analyticsAdmin(db,new URL("https://example.test/admin/cms/builder/analytics?start=2026-12-03&end=2026-12-04&export=csv"),true,clock);
  assert.match(res.headers.get("content-disposition"),/2026-12-03-2026-12-04/);const csv=await res.text();assert.match(csv,/2026-12-03,10/);assert.match(csv,/2026-12-04,20/);assert.doesNotMatch(csv,/2026-12-22/);
  const html=await (await analyticsAdmin(db,new URL("https://example.test/admin/cms/builder/analytics?start=2026-12-03&end=2026-12-04"),true,clock)).text();
  assert.match(html,/start=2026-12-03&amp;end=2026-12-04&amp;export=detail/);assert.match(html,/Perbandingan periode/);assert.match(html,/Pengunjung aktif/);
  const script=html.match(/<script nonce="[^"]+">([\s\S]+)<\/script>/)[1];assert.doesNotThrow(()=>new Function(script));
 }finally{db.close()}
});
test("custom dates enforce strict UTC date, nonfuture, 1–90 days; invalid CSV cannot silently use fallback",async()=>{
 for(const q of ["start=2026-12-22","end=2026-12-22","start=2026-02-30&end=2026-03-01","start=2026-12-20&end=2026-12-23","start=2026-12-10&end=2026-12-01","start=2025-01-01&end=2026-12-22","start=<script>&end=2026-12-22"]){const r=selectedRange(new URLSearchParams(q),clock);assert.ok(r.error);assert.equal(r.period,30);assert.equal(r.custom,false)}
 assert.equal(selectedRange(new URLSearchParams("start=2026-12-22&end=2026-12-22"),clock).period,1);
 const db=fixture([]);try{const res=await analyticsAdmin(db,new URL("https://example.test/admin/cms/builder/analytics?start=invalid&end=2026-12-22&export=detail"),true,clock);assert.equal(res.status,400)}finally{db.close()}
});
test("comparison shows deduplicated period uniques, matched daily points, unknown days and missing comparison",async()=>{
 const db=fixture([["2026-12-01",10],["2026-12-02",5],["2026-12-03",7],["2026-12-04",9]]);
 try{
  db.sql.exec("INSERT INTO cms_analytics_dimensions(day,dimension,value,views,identified) VALUES ('2026-12-01','page','/',10,2),('2026-12-03','page','/',7,2),('2026-12-04','page','/',9,3); INSERT INTO cms_analytics_unique VALUES ('2026-12-01',1,1),('2026-12-03',1,1),('2026-12-03',2,2),('2026-12-04',1,1),('2026-12-04',3,1)");
  const r=await analyticsReport(db,selectedRange(new URLSearchParams("start=2026-12-03&end=2026-12-04"),clock),clock),d=await analyticsDetails(db,r.start,r.end),c=await comparisonReport(db,r,d);
  assert.equal(c.currentUnique,3);assert.equal(c.previousUnique,1);assert.deepEqual(c.current.map(x=>x.unique),[2,2]);assert.deepEqual(c.previous.map(x=>x.unique),[1,null]);assert.equal(c.currentUniqueDays,2);assert.equal(c.previousUniqueDays,1);
 }finally{db.close()}
});
test("realtime JSON is private, not filtered by custom dates, and marks pause",async()=>{
 const db=fixture([]);try{const url=new URL("https://example.test/admin/cms/builder/analytics?live=1&start=2026-01-01&end=2026-01-01");const res=await analyticsAdmin(db,url,true,clock);assert.equal(res.headers.get("cache-control"),"private, no-store");assert.match(res.headers.get("content-type"),/application\/json/);const json=await res.json();assert.equal(json.active,0);assert.equal(json.minutes.length,30);assert.equal(json.updatedAt,clock.toISOString());const paused=await (await analyticsAdmin(db,url,false,clock)).json();assert.equal(paused.active,null);assert.equal(paused.enabled,false)}finally{db.close()}
});
