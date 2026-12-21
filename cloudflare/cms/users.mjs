import {adminShell} from "./shell.mjs";
import {esc} from "../builder/model.mjs";
import {ROLES,FEATURES,PERMISSIONS,rolePermissions,normalizeEmail,validEmail,has} from "./rbac.mjs";
const BASE="/admin/cms",USERS=BASE+"/users",ROLES_URL=BASE+"/roles",ACTIVITY=BASE+"/activity";
const response=(text,status=400)=>new Response(text,{status,headers:{"Cache-Control":"private, no-store","Content-Type":"text/plain; charset=utf-8"}});
const redirect=(path,msg)=>new Response(null,{status:303,headers:{"Cache-Control":"no-store",Location:path+"?message="+encodeURIComponent(msg)}});
const h=(name,value)=>'<input type="hidden" name="'+esc(name)+'" value="'+esc(value)+'">';
const date=v=>v?new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(v)+" WIB":"Belum login";
const CSS=`.system-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin:16px 0}.system-kpi{padding:16px;background:#fff;border:1px solid #e0e6ef;border-radius:12px;color:#64748b}.system-kpi strong{display:block;font-size:26px;color:#18253b}.system-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;align-items:end}.system-form label{display:block}.system-form label input,.system-form label select{margin-top:5px}.sys-tag{display:inline-block;border-radius:18px;padding:4px 9px;background:#edf1f7;font-size:12px;white-space:nowrap}.sys-active{color:#08684a;background:#e7f7ee}.sys-disabled{color:#a53a2e;background:#fff1ef}.system-notice{border:1px solid #b4ded0;background:#eefaf4;color:#136349;padding:13px;border-radius:10px;margin:12px 0}.system-actions{display:flex;gap:7px;flex-wrap:wrap}.system-actions a,.system-actions button{padding:7px 11px;font-size:12px}.system-actions form{margin:0}.system-table th{white-space:nowrap}.system-table td{vertical-align:middle}.system-table small{display:block;color:#64748b}.system-permissions{min-width:590px}.system-permissions th:not(:first-child),.system-permissions td:not(:first-child){text-align:center}.system-permissions input[type=checkbox]{width:19px;height:19px;accent-color:#215dc2}.system-permissions .resource td{background:#f1f5f9;font-weight:700}.system-muted{color:#64748b}.system-form .btn{align-self:end}.system-confirm{max-width:660px}.system-confirm button{margin-right:8px}`;
function page(body,title,active,url,status=200){
 const message=url.searchParams.get("message");
 return adminShell('<div class="ss-pagehead"><div><h1>'+esc(title)+'</h1></div></div>'+(message?'<div role="status" class="system-notice">'+esc(message.slice(0,300))+'</div>':"")+body,{title,active,css:CSS,status});
}
const selectRole=role=>'<select required name="role" aria-label="Peran">'+Object.entries(ROLES).filter(([r])=>r!=="super_admin").map(([r,label])=>'<option value="'+r+'"'+(role===r?" selected":"")+'>'+label+'</option>').join("")+'</select>';
const statusName=s=>({active:"Aktif",disabled:"Nonaktif",deleted:"Dihapus"}[s]||s);
const audit=(db,actor,action,target,now)=>db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) SELECT ?,?,?,? WHERE changes()=1").bind(actor,action,target,now);
function invitation(email,origin){
 const link=origin+"/admin/cms";
 const subject="Undangan Content Studio · Solusi Sertifikat";
 const body="Halo, Anda telah diundang ke Content Studio Solusi Sertifikat. Buka "+link+" dan masuk menggunakan email "+email+". Pilih kode OTP yang dikirim Cloudflare Access. Jangan bagikan kode kepada siapa pun. Jika akses belum tersedia, tunggu sinkronisasi daftar pengguna beberapa menit.";
 return {subject,body,link:"mailto:"+encodeURIComponent(email)+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body)};
}
async function list(db,url,origin){
 const q=(url.searchParams.get("q")||"").trim().slice(0,120),status=["active","disabled","deleted"].includes(url.searchParams.get("status"))?url.searchParams.get("status"):"all";
 const stats=(await db.prepare("SELECT status,COUNT(*) AS n FROM cms_users GROUP BY status").all()).results;
 const counts=Object.fromEntries(stats.map(r=>[r.status,r.n]));
 const rows=(await db.prepare("SELECT email,name,role,status,protected,last_login FROM cms_users WHERE (?='all' AND status<>'deleted' OR status=?) AND (?='' OR instr(lower(email),lower(?))>0 OR instr(lower(name),lower(?))>0) ORDER BY protected DESC,name,email LIMIT 200").bind(status,status,q,q,q).all()).results;
 return page('<p class="ss-subtitle">Atur siapa yang dapat masuk ke Content Studio dan apa yang dapat mereka kerjakan.</p><div class="system-grid">'+["active","disabled","deleted"].map(s=>'<div class="system-kpi">'+statusName(s)+'<strong>'+Number(counts[s]||0)+'</strong></div>').join("")+'</div><section><h2>Tambah pengguna</h2><p class="muted">Undang anggota tim dengan alamat email mereka. Login tetap menggunakan OTP Cloudflare Access.</p><form method="post" action="'+USERS+'/add" class="system-form"><label>Nama lengkap<input required name="name" maxlength="100" placeholder="Nama pengguna" autocomplete="name"></label><label>Email<input required type="email" name="email" maxlength="254" placeholder="nama@perusahaan.com" autocomplete="email"></label><label>Peran'+selectRole("administrator")+'</label><button>Tambah pengguna</button></form></section><section><div class="ss-pagehead"><h2>Daftar pengguna</h2></div><form method="get" action="'+USERS+'" class="system-form"><label>Cari nama atau email<input name="q" value="'+esc(q)+'" placeholder="Cari pengguna"></label><label>Status<select name="status" aria-label="Status">'+[["all","Semua pengguna"],["active","Aktif"],["disabled","Nonaktif"],["deleted","Dihapus"]].map(([s,n])=>'<option value="'+s+'"'+(status===s?" selected":"")+'>'+n+'</option>').join("")+'</select></label><button class="ss-secondary">Cari</button></form><p class="muted">'+rows.length+' pengguna ditampilkan.</p><div class="ss-table"><table class="system-table"><thead><tr><th>Pengguna</th><th>Peran</th><th>Status</th><th>Login terakhir</th><th>Tindakan</th></tr></thead><tbody>'+rows.map(r=>'<tr><td><b>'+esc(r.name)+'</b><small>'+esc(r.email)+'</small>'+(r.protected?'<small>🔒 Akun utama</small>':"")+'</td><td>'+esc(ROLES[r.role])+'</td><td><span class="sys-tag '+(r.status==="active"?"sys-active":"sys-disabled")+'">'+statusName(r.status)+'</span></td><td>'+esc(date(r.last_login))+'</td><td><div class="system-actions">'+(r.protected||r.status==="deleted"?"—":'<a class="btn ss-secondary" href="'+USERS+'/edit?email='+encodeURIComponent(r.email)+'">Edit</a><a class="btn ss-secondary" href="'+USERS+'/confirm?email='+encodeURIComponent(r.email)+'&amp;action='+(r.status==="active"?"disable":"enable")+'">'+(r.status==="active"?"Nonaktifkan":"Aktifkan")+'</a><a class="btn ss-danger" href="'+USERS+'/confirm?email='+encodeURIComponent(r.email)+'&amp;action=delete">Hapus</a>'+(r.status==="active"?'<a class="btn ss-secondary" href="'+USERS+'/invite?email='+encodeURIComponent(r.email)+'">Undang via email</a>':""))+'</div></td></tr>').join("")+'</tbody></table>'+(!rows.length?'<p>Tidak ada pengguna yang cocok.</p>':"")+'</div></section>',"Manajemen Pengguna","users",url);
}
function edit(row,url){
 return page('<section class="system-confirm"><p><a href="'+USERS+'">← Daftar pengguna</a></p><form method="post" action="'+USERS+'/edit">'+h("email",row.email)+'<p><b>'+esc(row.email)+'</b><br><span class="muted">Alamat email adalah identitas OTP dan tidak dapat diganti. Tambahkan akun baru jika email berubah.</span></p><label>Nama<input required maxlength="100" name="name" value="'+esc(row.name)+'"></label><p><label>Peran'+selectRole(row.role)+'</label></p><button>Simpan perubahan</button> <a href="'+USERS+'">Batal</a></form></section>',"Edit pengguna","users",url);
}
function confirm(row,url,action){
 const descriptions={disable:"Akses akan ditolak, termasuk pada sesi yang masih berlaku.",enable:"Pengguna perlu melakukan login OTP baru setelah akses diaktifkan kembali.",delete:"Akun akan dihapus dari daftar aktif. Riwayat dan kepemilikan konten tetap disimpan."};
 return page('<section class="system-confirm"><h2>'+({disable:"Nonaktifkan",enable:"Aktifkan",delete:"Hapus"}[action])+' pengguna?</h2><p>'+esc(row.name)+' · '+esc(row.email)+'</p><p>'+descriptions[action]+'</p><form action="'+USERS+'/status" method="post">'+h("email",row.email)+h("action",action)+'<button class="'+(action==="enable"?"":"ss-danger")+'">Ya, '+({disable:"nonaktifkan",enable:"aktifkan",delete:"hapus"}[action])+'</button><a href="'+USERS+'">Batal</a></form></section>',"Konfirmasi tindakan","users",url);
}
function rolePage(url,rows){
 const role=url.searchParams.get("role")||"administrator";
 if(!["administrator","editor","author"].includes(role))return response("Peran tidak valid.");
 const p=rolePermissions(role,rows.filter(x=>x.role===role));
 const labels={read:"Lihat",write:"Kelola / edit",publish:"Publikasi"};
 return page('<p class="ss-subtitle">Super Admin memiliki akses penuh dan tidak dapat dibatasi. Hak akses berikut berlaku untuk seluruh anggota setiap peran.</p><section><form class="system-form" method="get" action="'+ROLES_URL+'"><label>Peran'+selectRole(role)+'</label><button class="ss-secondary">Pilih peran</button></form></section><section><h2>'+esc(ROLES[role])+'</h2>'+(role==="author"?'<p class="muted">Author hanya boleh membuat dan mengedit artikel miliknya sendiri, tanpa hak publikasi.</p>':"")+'<form method="post" action="'+ROLES_URL+'">'+h("role",role)+'<div class="ss-table"><table class="system-permissions"><thead><tr><th>Menu / fitur</th>'+Object.values(labels).map(l=>'<th>'+l+'</th>').join("")+'</tr></thead><tbody>'+Object.entries(FEATURES).map(([k,label])=>'<tr><td><b>'+esc(label)+'</b></td>'+Object.keys(labels).map(a=>{const perm=k+"."+a;return '<td>'+(PERMISSIONS.includes(perm)&&(role!=="author"||["dashboard.read","articles.read","articles.write","media.read"].includes(perm))?'<input aria-label="'+esc(label+" "+labels[a])+'" type="checkbox" name="permission" value="'+perm+'"'+(p.has(perm)?" checked":"")+'>':"—")+'</td>'}).join("")+'</tr>').join("")+'</tbody></table></div><p class="muted">Menu Manajemen Pengguna dan Peran &amp; Hak Akses tetap khusus Super Admin. Menu pengaturan desain, navigasi, footer, komponen dan token menggunakan satu dokumen pengaturan bersama. Aktifkan izin Lihat untuk mengaktifkan izin lainnya.</p><button>Simpan hak akses</button></form></section>',"Peran & Hak Akses","roles",url);
}
async function activity(env,url){
 const q=(url.searchParams.get("q")||"").trim().slice(0,120),offset=Math.max(0,Math.min(10000,Number(url.searchParams.get("offset"))||0));
 const rows=(await env.CMS_DB.prepare("SELECT actor,action,document_id,created_at FROM cms_audit WHERE (?='' OR instr(lower(actor),lower(?))>0 OR instr(lower(action),lower(?))>0) ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ?").bind(q,q,q,offset).all()).results;
 const reg=env.DB?(await env.DB.prepare("SELECT actor,action,registration_id AS document_id,created_at FROM registration_audit WHERE (?='' OR instr(lower(actor),lower(?))>0 OR instr(lower(action),lower(?))>0) ORDER BY created_at DESC,id DESC LIMIT 50").bind(q,q,q).all()).results:[];
 const table=rs=>'<div class="ss-table"><table><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aktivitas</th><th>Target</th></tr></thead><tbody>'+rs.map(r=>'<tr><td>'+esc(date(r.created_at))+'</td><td>'+esc(r.actor)+'</td><td>'+esc(r.action)+'</td><td>'+esc(r.document_id||"—")+'</td></tr>').join("")+'</tbody></table></div>'+(rs.length?"":"<p>Belum ada aktivitas.</p>");
 return page('<p class="ss-subtitle">Riwayat login, perubahan akun, konten, media, pengaturan dan pendaftaran.</p><section><form class="system-form" method="get" action="'+ACTIVITY+'"><label>Cari pengguna atau aktivitas<input name="q" value="'+esc(q)+'"></label><button>Cari</button></form><h2>Aktivitas CMS</h2>'+table(rows.slice(0,50))+'<div class="row">'+(offset?'<a href="?q='+encodeURIComponent(q)+'&offset='+Math.max(0,offset-50)+'">Sebelumnya</a>':"")+(rows.length>50?'<a href="?q='+encodeURIComponent(q)+'&offset='+(offset+50)+'">Berikutnya</a>':"")+'</div></section><section><h2>50 aktivitas pendaftaran terakhir</h2>'+table(reg)+'</section>',"Riwayat Aktivitas","audit",url);
}
export async function systemAdmin(request,env,user,url){
 const db=env.CMS_DB,path=url.pathname,now=Date.now();
 if(path===ACTIVITY&&request.method==="GET"&&has(user,"audit.read"))return activity(env,url);
 if(user.role!=="super_admin")return response("Akses ditolak.",403);
 if(request.method==="GET"){
  if(path===USERS)return list(db,url,url.origin);
  if(path===ROLES_URL)return rolePage(url,(await db.prepare("SELECT * FROM cms_role_permissions").all()).results);
  const email=normalizeEmail(url.searchParams.get("email")),row=await db.prepare("SELECT * FROM cms_users WHERE email=?").bind(email).first();
  if(!row||row.protected||row.status==="deleted")return response("Pengguna tidak ditemukan atau dilindungi.",404);
  if(path===USERS+"/edit")return edit(row,url);
  if(path===USERS+"/confirm"&&["disable","enable","delete"].includes(url.searchParams.get("action")))return confirm(row,url,url.searchParams.get("action"));
  if(path===USERS+"/invite"&&row.status==="active"){
   const inv=invitation(email,url.origin);
   return page('<section class="system-confirm"><h2>Undang '+esc(row.name)+'</h2><p>'+esc(email)+'</p><p>'+esc(inv.body)+'</p>'+(env.CMS_EMAIL&&env.CMS_EMAIL_FROM?'<form method="post" action="'+USERS+'/invite">'+h("email",email)+'<button>Kirim undangan</button></form>':'<p class="muted">Pengiriman otomatis belum tersedia. Buka aplikasi email untuk mengirim undangan yang sudah disiapkan.</p>')+'<p><a class="btn ss-secondary" href="'+esc(inv.link)+'">Buka email undangan</a> <a href="'+USERS+'">Kembali</a></p></section>',"Undangan pengguna","users",url);
  }
  return response("Tidak ditemukan.",404);
 }
 if(request.method!=="POST"||request.headers.get("Origin")!==url.origin)return response("Origin tidak diizinkan.",403);
 const size=Number(request.headers.get("Content-Length"));if(!Number.isSafeInteger(size)||size<1||size>16384)return response("Ukuran permintaan tidak valid.",413);
 let f;try{f=await request.formData()}catch{return response("Formulir tidak valid.")}
 if(path===ROLES_URL){
  const role=f.get("role");if(!["administrator","editor","author"].includes(role))return response("Peran tidak valid.");
  const requested=f.getAll("permission");if(requested.some(p=>!PERMISSIONS.includes(p)))return response("Hak akses tidak valid.");
  const selected=rolePermissions(role,PERMISSIONS.map(permission=>({permission,enabled:requested.includes(permission)?1:0})));
  await db.batch([...PERMISSIONS.map(p=>db.prepare("INSERT INTO cms_role_permissions(role,permission,enabled) VALUES(?,?,?) ON CONFLICT(role,permission) DO UPDATE SET enabled=excluded.enabled").bind(role,p,selected.has(p)?1:0)),db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) VALUES(?,?,?,?)").bind(user.email,"role-permissions",role,now)]);
  return redirect(ROLES_URL,"Hak akses berhasil diperbarui.");
 }
 const email=normalizeEmail(f.get("email"));if(!validEmail(email))return response("Email tidak valid.");
 if(path===USERS+"/add"||path===USERS+"/edit"){
  const name=String(f.get("name")||"").trim(),role=f.get("role");if(!name||name.length>100||!["administrator","editor","author"].includes(role))return response("Nama atau peran tidak valid.");
  const stmt=path.endsWith("/add")?db.prepare("INSERT OR IGNORE INTO cms_users(email,name,role,status,created_at,updated_at,session_after) SELECT ?,?,?,'active',?,?,? WHERE (SELECT COUNT(*) FROM cms_users WHERE status='active')<44").bind(email,name,role,now,now,now):db.prepare("UPDATE cms_users SET name=?,role=?,updated_at=? WHERE email=? AND protected=0 AND status<>'deleted'").bind(name,role,now,email);
  const r=await db.batch([stmt,audit(db,user.email,path.endsWith("/add")?"user-add":"user-edit",email,now)]);
  if(r[0].meta.changes!==1)return response("Email sudah digunakan, akun dilindungi, atau batas pengguna aktif tercapai.",409);
  return redirect(USERS,path.endsWith("/add")?"Pengguna ditambahkan. OTP dapat digunakan setelah daftar Access tersinkronisasi.":"Pengguna diperbarui.");
 }
 if(path===USERS+"/status"){
  const action=f.get("action"),status={disable:"disabled",enable:"active",delete:"deleted"}[action];
  if(!status)return response("Tindakan tidak valid.");
  const r=await db.batch([db.prepare("UPDATE cms_users SET status=?,updated_at=?,session_after=? WHERE email=? AND protected=0 AND status<>'deleted' AND status<>? AND (?<>'active' OR (SELECT COUNT(*) FROM cms_users WHERE status='active')<44)").bind(status,now,now,email,status,status),audit(db,user.email,"user-"+action,email,now)]);
  return r[0].meta.changes===1?redirect(USERS,"Status pengguna diperbarui."):response("Akun dilindungi atau status sudah berubah.",409);
 }
 if(path===USERS+"/invite"){
  const row=await db.prepare("SELECT status FROM cms_users WHERE email=?").bind(email).first();
  if(row?.status!=="active")return response("Pengguna tidak aktif.",409);
  if(!env.CMS_EMAIL||!env.CMS_EMAIL_FROM)return response("Pengiriman email otomatis belum dikonfigurasi.",503);
  const inv=invitation(email,url.origin);
  try{await env.CMS_EMAIL.send({from:env.CMS_EMAIL_FROM,to:email,subject:inv.subject,text:inv.body})}catch{return response("Email gagal dikirim. Gunakan opsi buka email undangan.",502)}
  await db.prepare("INSERT INTO cms_audit(actor,action,document_id,created_at) VALUES(?,?,?,?)").bind(user.email,"user-invite-sent",email,now).run();
  return redirect(USERS,"Undangan email berhasil dikirim.");
 }
 return response("Tidak ditemukan.",404);
}
