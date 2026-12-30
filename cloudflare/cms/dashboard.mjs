import {adminShell,shellIcon} from "./shell.mjs";
import {esc} from "../builder/model.mjs";
import {has} from "./rbac.mjs";
const BASE="/admin/cms",B=BASE+"/builder",A=BASE+"/articles",R="/admin/registration-data",number=x=>new Intl.NumberFormat("id-ID").format(Number(x)||0);
const date=x=>Number.isFinite(Number(x))?new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(Number(x))):"—";
const registrationStatus={submitted:"Baru masuk",review:"Sedang diperiksa",revision:"Perlu perbaikan",verified:"Terverifikasi"};
const registrationFilter="status IN ('submitted','review','revision','verified')";
const CSS=`
.ss-main .dash{max-width:1420px;margin:auto;color:#24374c}
.ss-main .dash h2{letter-spacing:-.25px}
.dash .dash-header{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:22px}
.dash .dash-kicker{display:block;color:#397399;letter-spacing:1.4px;text-transform:uppercase;font-size:11px;font-weight:750;margin-bottom:5px}
.ss-main .dash .dash-header h1{font-size:clamp(29px,3vw,38px);margin:0 0 7px;letter-spacing:-1px;color:#173953}
.dash .dash-header p{font-size:14px;color:#64778d;margin:0;max-width:570px}
.dash .dash-header a,.dash .dash-panel-head a{display:inline-flex;align-items:center;gap:6px;color:#246c96;font-size:12px;font-weight:700;text-decoration:none}
.dash .dash-header a{padding:10px 14px;border:1px solid #dbe5ee;background:#fff;border-radius:8px}
.ss-main .dash .dash-overview{background:linear-gradient(120deg,#153e60,#1a577b);border:0;border-radius:14px;color:#fff;margin:0 0 18px;padding:20px}
.dash .dash-overview-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:15px}
.ss-main .dash .dash-overview-heading h2{font-size:20px;color:#fff;margin:0 0 4px}
.dash .dash-overview-heading p{margin:0;color:#deeaf3;font-size:12px}
.dash .dash-overview-heading>a{color:#163e60;background:#fff;font-weight:750;display:inline-flex;align-items:center;gap:6px;padding:9px 12px;border-radius:7px;text-decoration:none;font-size:12px}
.dash .dash-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:9px;margin:0}
.dash .dash-metric{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #dce5ed;border-radius:10px;padding:14px;min-width:0}
.dash .dash-overview .dash-metric{flex-direction:column;align-items:flex-start;gap:0;border:0;padding:13px 14px;background:#f7fbff;min-height:92px}
.dash .dash-overview .dash-metric:first-child{background:#fff}
.dash .dash-overview .dash-metric:nth-child(2){background:#fff2da}
.dash .dash-overview .dash-metric:nth-child(3){background:#eaf2ff}
.dash .dash-overview .dash-metric:nth-child(4){background:#ffefea}
.dash .dash-overview .dash-metric:nth-child(5){background:#e7f6ed}
.dash .dash-metric-icon{width:36px;height:36px;flex:none;border-radius:9px;background:#e9f4fa;color:#216d96;display:grid;place-items:center}
.dash .dash-overview .dash-metric-icon{display:none}
.dash .dash-metric b{display:block;font-size:25px;line-height:1.08;color:#203d54;font-weight:750;font-variant-numeric:tabular-nums;letter-spacing:-.6px}
.dash .dash-overview .dash-metric b{font-size:30px}
.dash .dash-metric span{display:block;color:#61788b;font-size:11px;line-height:1.35;margin-top:5px;font-weight:620}
.dash .dash-grid{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,.85fr);gap:16px;align-items:start}
.dash .dash-column{min-width:0;display:grid;gap:15px}.dash .dash-grid:has(.dash-column:empty){grid-template-columns:1fr}.dash .dash-column:empty{display:none}
.ss-main .dash .dash-panel{border:1px solid #dce5ed;background:#fff;padding:0;margin:0;border-radius:12px;overflow:hidden;box-shadow:0 3px 15px #193f5b08}
.dash .dash-panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:15px 17px;border-bottom:1px solid #e7edf3;flex-wrap:wrap}
.ss-main .dash .dash-panel-head h2{display:flex;align-items:center;gap:8px;margin:0;color:#28475e;font-size:15px;font-weight:750}
.dash .dash-panel-head h2 svg{color:#477591;flex:none;width:19px;height:19px}
.ss-main .dash .dash-fold{padding:0;margin:0}.dash .dash-fold>summary{cursor:pointer;list-style:none}.dash .dash-fold>summary::-webkit-details-marker{display:none}.dash .dash-fold>summary::marker{content:""}.dash .dash-fold>summary>svg{width:16px;height:16px;color:#678297;transition:transform .15s}.dash .dash-fold:not([open])>summary{border-bottom:0}.dash .dash-fold:not([open])>summary>svg{transform:rotate(-90deg)}
.dash .dash-panel-head a:hover,.dash .dash-header a:hover{text-decoration:underline}
.ss-main .dash .dash-quick{margin:0 0 18px}
.dash .dash-quick-actions{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;padding:13px 16px 16px}
.dash .dash-quick-card{display:flex;gap:11px;align-items:flex-start;min-width:0;padding:12px;border:1px solid #dce5ed;border-radius:9px;background:#f7fafc;color:#23465e;text-decoration:none}
.dash .dash-quick-card:hover{background:#e9f5fc;border-color:#94bdd6;text-decoration:none}
.dash .dash-quick-card svg{width:21px;height:21px;flex:none;color:#2978a3;margin-top:2px}
.dash .dash-quick-card strong{display:block;font-size:13px;line-height:1.3}
.dash .dash-quick-card small{display:block;font-size:11px;color:#62778d;margin-top:4px;line-height:1.4}
.dash .dash-tile-grid{display:grid;grid-template-columns:1fr;gap:0;padding:4px 13px}
.dash .dash-tile{min-width:0;display:flex;align-items:center;position:relative;border-bottom:1px solid #edf2f6}
.dash .dash-tile:last-child{border-bottom:0}
.dash .dash-tile-main{display:flex;align-items:center;gap:11px;padding:11px 6px;width:100%;min-width:0;color:#365b75;text-decoration:none!important;font-size:13px;font-weight:650;line-height:1.4}
.dash .dash-tile-main:hover{color:#155780}
.dash .dash-tile-main svg{height:21px;width:21px;flex:none;color:#3e7293}
.dash .dash-tile-add{display:flex;align-items:center;justify-content:center;width:31px;height:31px;flex:none;color:#276b96;background:#e5eff6;border-radius:7px;text-decoration:none!important}
.dash .dash-tile-add:hover{background:#cde5f6}
.dash .dash-tile-add svg{width:16px;height:16px}
.dash .dash-status-grid{padding:10px 14px;display:grid;gap:6px}
.dash .dash-status{padding:9px 11px;display:flex;align-items:center;gap:9px;background:#f0f8f3;border:1px solid #dcebe1;border-radius:7px;color:#287557}
.dash .dash-status.off{background:#fff6e6;color:#936119;border-color:#f1e2c9}
.dash .dash-status strong{font-size:12px;line-height:1.35;margin-left:auto;order:3;text-align:right}
.dash .dash-status span{font-size:12px;color:#52677d;text-align:left}
.dash .dash-status svg{width:18px;height:18px;flex:none}
.dash .dash-recent{width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px}
.ss-main .dash .dash-recent th{color:#5c7186;background:#f7f9fc;font-size:11px;text-align:left;padding:10px 14px}
.dash .dash-recent th:nth-child(1){width:52%}.dash .dash-recent th:nth-child(2){width:27%}.dash .dash-recent th:nth-child(3){width:21%}
.ss-main .dash .dash-recent td{padding:13px 14px;vertical-align:middle;border-bottom:1px solid #eef2f6}
.dash .dash-recent td a{display:block;white-space:normal!important;overflow-wrap:anywhere;color:#20628b;font-weight:700}
.dash .dash-recent small{display:block;color:#657a8c;font-size:11px;margin-top:4px;line-height:1.3}
.dash .dash-state{display:inline-flex;max-width:100%;color:#1d7958;background:#e9f6ef;font-weight:650;font-size:10px;border-radius:5px;padding:4px 6px;line-height:1.25;overflow-wrap:anywhere}
.dash .dash-state.draft,.dash .dash-state.revision{color:#8b511d;background:#fff2d9}
.dash .dash-state.submitted{color:#885c06;background:#fff1c9}
.dash .dash-state.review{color:#245b91;background:#e7f1ff}
.dash .dash-empty{padding:22px 17px;color:#64778d;font-size:13px;margin:0}
.dash .dash-footer{padding:14px 17px;color:#62778d;font-size:12px}.dash .dash-footer p{margin:0 0 8px}.dash .dash-footer a{font-weight:650;color:#216d96}
.dash .dash-content-metrics{padding:13px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.dash .dash-content-metrics .dash-metric{padding:10px}.dash .dash-content-metrics .dash-metric b{font-size:22px}
@media(max-width:1100px){.dash .dash-overview .dash-metric{padding:10px}.dash .dash-metrics{grid-template-columns:repeat(auto-fit,minmax(105px,1fr))}.dash .dash-grid{gap:12px}.ss-main .dash .dash-recent td,.ss-main .dash .dash-recent th{padding:10px 9px}}
@media(max-width:950px){.dash .dash-grid{grid-template-columns:1fr}}
@media(max-width:630px){.ss-main .dash .dash-overview{padding:14px}.dash .dash-metrics{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.dash .dash-overview .dash-metric:first-child{grid-column:1/-1;min-height:65px}.dash .dash-overview .dash-metric{min-height:70px}.dash .dash-overview .dash-metric b{font-size:26px}.dash .dash-quick-actions{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;padding:11px}.dash .dash-quick-card{padding:9px;gap:6px}.dash .dash-quick-card svg{width:17px;height:17px}.dash .dash-quick-card strong{font-size:12px}.dash .dash-panel-head{padding:12px}.ss-main .dash .dash-recent td,.ss-main .dash .dash-recent th{padding:9px 7px;font-size:11px}.dash .dash-recent small{font-size:10px}.dash .dash-content-metrics .dash-metric-icon{display:none}}
`;
function panel(title,ic,body,link=null){return '<section class="dash-panel"><div class="dash-panel-head"><h2>'+shellIcon(ic)+esc(title)+'</h2>'+(link?'<a href="'+esc(link[0])+'">'+esc(link[1])+' →</a>':'')+'</div>'+body+'</section>'}
function foldPanel(title,ic,body){return '<details class="dash-panel dash-fold"><summary class="dash-panel-head"><h2>'+shellIcon(ic)+esc(title)+'</h2>'+shellIcon("chevron")+'</summary>'+body+'</details>'}
function tiles(items){return items.length?'<div class="dash-tile-grid">'+items.map(([label,href,ic,add])=>'<div class="dash-tile"><a class="dash-tile-main" href="'+esc(href)+'">'+shellIcon(ic)+'<span>'+esc(label)+'</span></a>'+(add?'<a class="dash-tile-add" href="'+esc(add[0])+'" title="'+esc(add[1])+'" aria-label="'+esc(add[1])+'">'+shellIcon("plus")+'</a>':'')+'</div>').join("")+'</div>':'<p class="dash-empty">Belum ada menu yang dapat diakses.</p>'}
function metric(label,value,ic){return '<div class="dash-metric"><div class="dash-metric-icon">'+shellIcon(ic)+'</div><div><b>'+number(value)+'</b><span>'+esc(label)+'</span></div></div>'}
function status(label,active,yes,no){return '<div class="dash-status'+(!active?' off':'')+'">'+shellIcon(active?"check":"clock")+'<strong>'+esc(active?yes:no)+'</strong><span>'+esc(label)+'</span></div>'}
export async function dashboardAdmin(env,guard,writable){
 const db=env.CMS_DB,user=env.CMS_CURRENT_USER;
 const read=f=>has(user,f+".read"),write=f=>has(user,f+".write"),isSuper=user?.role==="super_admin";
 const canPages=read("pages"),canArticles=read("articles"),canMedia=read("media"),canSite=read("site"),canStats=read("analytics"),canArchive=read("archive"),canRegistration=read("registration");
 const content=[...(canArticles?[["Artikel & berita",A,"file",writable&&write("articles")?[A+"/new","Tulis artikel baru"]:null]]:[]),...(canPages?[["Halaman website",B,"layers",writable&&write("pages")?[B+"#page-create","Buat halaman baru"]:null]]:[]),...(canMedia?[["Pustaka media",B+"/media","image",null]]:[])];
 const website=canSite?[["Edit website asli",B+"/original?key=site","file"],["Hero beranda",B+"/edit?key=site&section=hero","image"],["Menu & navigasi",B+"/edit?key=site&section=menu","menu"],["Desain website",B+"/edit?key=site","settings"],["Footer",B+"/edit?key=site&section=footer","layers"],["Komponen",B+"/edit?key=site&section=symbols","layers"],["Token desain",B+"/edit?key=site&section=tokens","settings"]]:[];
 const system=[...(isSuper?[["Manajemen Pengguna",BASE+"/users","users"],["Peran & Hak Akses",BASE+"/roles","settings"]]:[]),...(read("audit")?[["Riwayat Aktivitas",BASE+"/activity","archive"]]:[]),...(canRegistration?[["Pendaftaran","/admin","users"],["Data pendaftar",R,"users"]]:[]),...(canStats?[["Statistik kunjungan",B+"/analytics","chart"]]:[])];
 const metrics=[],registrationMetrics=[];
 let recentRows=[],totalArchive=0;
 const articleCondition="COALESCE(json_type(COALESCE(draft_json,published_json),'$.article'),'')='object'";
 const filter=canPages&&canArticles?"1=1":canPages?"NOT ("+articleCondition+")":canArticles?articleCondition:"0=1";
 if(canPages||canArticles){
  const q="kind='page' AND ("+filter+")";
  const counts=await db.prepare("SELECT COUNT(draft_json) AS drafts,COUNT(published_json) AS published FROM cms_builder_items WHERE "+q).first();
  metrics.push(metric("Konten terbit",counts?.published,"file"),metric("Draft konten",counts?.drafts,"layers"));
  recentRows=(await db.prepare("SELECT key,draft_json,published_json,updated_at FROM cms_builder_items WHERE "+q+" ORDER BY updated_at DESC,key LIMIT 8").all()).results;
 }
 if(canMedia){const a=await db.prepare("SELECT COUNT(*) AS n FROM cms_assets WHERE state='ready'").first(),b=await db.prepare("SELECT COUNT(*) AS n FROM cms_builder_media WHERE state IN ('ready','published')").first();metrics.push(metric("Aset media",Number(a?.n||0)+Number(b?.n||0),"image"));}
 if(canStats){const v=await db.prepare("SELECT views FROM cms_pageviews_daily WHERE day=?").bind(new Date().toISOString().slice(0,10)).first();metrics.push(metric("Tayangan hari ini (UTC)",v?.views||0,"chart"));}
 if(canArchive){const a=await db.prepare("SELECT COUNT(*) AS n FROM cms_documents").first();totalArchive=Number(a?.n||0);metrics.push(metric("Konten arsip",totalArchive,"archive"));}
 // The registration database is separate from CMS_DB. No registration query
 // (including counts) is made without registration.read. The dashboard only
 // selects the operational fields needed to summarize completed submissions.
 let registrationPanel="",registrationSummary="";
 if(canRegistration){
  let body;
  try{
   const counts=await env.DB.prepare("SELECT COUNT(*) AS total,COUNT(CASE WHEN status='submitted' THEN 1 END) AS fresh,COUNT(CASE WHEN status='review' THEN 1 END) AS in_review,COUNT(CASE WHEN status='revision' THEN 1 END) AS revisions,COUNT(CASE WHEN status='verified' THEN 1 END) AS verified FROM registrations WHERE "+registrationFilter).first();
   const latest=(await env.DB.prepare("SELECT id,nama,program,status,submitted_at FROM registrations WHERE "+registrationFilter+" ORDER BY submitted_at DESC,id DESC LIMIT 5").all()).results;
   registrationMetrics.push(metric("Total pendaftar",counts?.total,"users"),metric("Pendaftar baru",counts?.fresh,"users"),metric("Sedang diperiksa",counts?.in_review,"clock"),metric("Perlu perbaikan",counts?.revisions,"file"),metric("Terverifikasi",counts?.verified,"check"));
   body=latest.length?'<table class="dash-recent"><thead><tr><th>Nama / Program</th><th>Status</th><th>Masuk (WIB)</th></tr></thead><tbody>'+latest.map(r=>'<tr><td><a href="/admin/registrations/'+encodeURIComponent(r.id)+'">'+esc(r.nama)+'</a><small>'+esc(r.program)+'</small></td><td><span class="dash-state'+' '+esc(r.status)+'">'+esc(registrationStatus[r.status])+'</span></td><td>'+esc(r.submitted_at?date(r.submitted_at):"—")+'</td></tr>').join("")+'</tbody></table>':'<p class="dash-empty">Belum ada pendaftaran.</p>';
  }catch{
   body='<p class="dash-empty">Ringkasan pendaftaran sementara tidak tersedia. Buka Data pendaftar untuk memeriksa kembali.</p>';
  }
  registrationPanel=panel("Pendaftaran terbaru","users",body,[R,"Lihat semua pendaftar"]);
  registrationSummary='<section class="dash-overview" aria-label="Ringkasan pendaftaran"><div class="dash-overview-heading"><div><h2>Ringkasan pendaftaran</h2><p>Data pengajuan yang telah berhasil masuk. Periksa antrean dan status peserta di sini.</p></div><a href="'+R+'">Kelola pendaftar →</a></div>'+(registrationMetrics.length?'<div class="dash-metrics">'+registrationMetrics.join("")+'</div>':'<p>Ringkasan sementara tidak tersedia.</p>')+'</section>';
 }
 const rows=recentRows.map(row=>{let data;try{data=JSON.parse(row.draft_json||row.published_json)}catch{return ""}const link=(data.article?A:B)+"/edit?key="+encodeURIComponent(row.key),state=row.draft_json?(row.published_json?"Draft + terbit":"Draft"):"Terbit";
 return '<tr><td><a href="'+esc(link)+'">'+esc(data.title||row.key.slice(5))+'</a><small>'+esc(data.article?"Artikel":"Halaman")+'</small></td><td><span class="dash-state'+(row.draft_json?' draft':'')+'">'+state+'</span></td><td>'+esc(date(row.updated_at))+'</td></tr>'}).join("");
 const settings=(canPages||canArticles||canSite||canStats||isSuper)?await db.prepare("SELECT paused,analytics_enabled FROM cms_builder_settings WHERE singleton=1").first():null;
 const states=[...(canPages||canArticles||canSite||isSuper?[status("Editor konten",writable&&settings?.paused===0&&env.BUILDER_WRITES_ENABLED==="true","Aktif","Dikunci"),status("Migrasi",guard?.migration_verified===1,"Terverifikasi","Belum terverifikasi")]:[]),...(canStats?[status("Pencatatan statistik",settings?.analytics_enabled===1,"Aktif","Dijeda")]:[])];
 const recent=rows?'<table class="dash-recent"><thead><tr><th>Judul konten</th><th>Status</th><th>Diubah</th></tr></thead><tbody>'+rows+'</tbody></table>':'<p class="dash-empty">Belum ada konten terbaru yang dapat ditampilkan.</p>';
 const actions=[
  ...(canRegistration?[["Data pendaftar",R,"users","Lihat dan periksa peserta"],["Status pendaftaran","/admin/registration-status","check","Lihat program yang dibuka"],["Email & notifikasi","/admin/registration-editor/email","settings","Kelola pengaturan email pendaftaran"]]:[]),
  ...(canSite?[["Edit website asli",B+"/original?key=site","file","Ubah konten website langsung"]]:[]),
  ...(canPages?[["Halaman website",B,"layers","Edit dan lihat halaman"]]:[]),
  ...(canArticles?[["Artikel & berita",A,"file","Kelola berita website"]]:[])
 ];
 const quick=actions.length?'<section class="dash-panel dash-quick"><div class="dash-panel-head"><h2>'+shellIcon("plus")+'Akses cepat</h2></div><div class="dash-quick-actions">'+actions.map(([label,href,ic,desc])=>'<a class="dash-quick-card" href="'+esc(href)+'">'+shellIcon(ic)+'<span><strong>'+esc(label)+'</strong><small>'+esc(desc)+'</small></span></a>').join("")+'</div></section>':"";
 const left=registrationPanel+(canPages||canArticles||!user?panel("Halaman terakhir dikerjakan","clock",recent,canPages?[B,"Lihat semua"]:canArticles?[A,"Lihat semua"]:null):"")+(metrics.length?panel("Ringkasan website","chart",'<div class="dash-content-metrics">'+metrics.join("")+'</div>'):"")+(states.length?panel("Status sistem","check",'<div class="dash-status-grid">'+states.join("")+'</div>'):"");
 const right=(content.length?panel("Kelola konten","file",tiles(content)):"")+(website.length?foldPanel("Website & desain","layers",tiles(website)):"")+(system.length?foldPanel("Sistem & operasional","settings",tiles(system)):"")+(canArchive?panel("Arsip migrasi","archive",'<div class="dash-footer"><p>'+number(totalArchive)+' konten asli tetap tersedia dari sistem sebelumnya.</p><a href="'+BASE+'/archive">Buka arsip migrasi →</a></div>'):"");
 return adminShell('<div class="dash"><div class="dash-header"><div><span class="dash-kicker">Content Studio</span><h1>Dashboard</h1><p>'+(canRegistration?"Kelola pendaftaran, konten dan pengaturan website Solusi Sertifikat dari satu tempat.":"Kelola konten dan akses menu yang tersedia untuk peran Anda.")+'</p></div><a href="https://www.solusi-sertifikat.com" target="_blank" rel="noopener noreferrer">'+shellIcon("external")+' Lihat website</a></div>'+registrationSummary+quick+'<div class="dash-grid"><div class="dash-column">'+left+'</div><div class="dash-column">'+right+'</div></div></div>',{title:"Dashboard",active:"dashboard",css:CSS});
}
