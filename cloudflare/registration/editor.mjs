import {exampleTypes} from "./guide.mjs";
import {esc} from "./validation.mjs";
import {adminShell} from "../cms/shell.mjs";
import {has} from "../cms/rbac.mjs";
import {loadContent,validateContent,coreLabels,pageDefaults} from "./content.mjs";
const base="/admin/registration-editor";
const nav=[["page","Edit halaman pendaftaran"],["programs","Kelola program & persyaratan"],["fields","Kolom formulir"],["email","Pengaturan email & notifikasi"]];
const flags=(name,label,checked)=>'<label class="check"><input type="checkbox" name="'+name+'" value="1" '+(checked?"checked":"")+'> '+esc(label)+'</label>';
const input=(name,label,value,type="text",max=200)=>'<label>'+esc(label)+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" maxlength="'+max+'" required></label>';
const area=(name,label,value,max=600)=>'<label>'+esc(label)+'<textarea name="'+name+'" rows="4" maxlength="'+max+'">'+esc(value)+'</textarea></label>';
const hidden=(name,value)=>'<input type="hidden" name="'+name+'" value="'+esc(value)+'">';
const select=(name,label,options,value)=>'<label>'+esc(label)+'<select name="'+name+'">'+options.map(([k,t])=>'<option value="'+esc(k)+'" '+(k===value?"selected":"")+'>'+esc(t)+'</option>').join("")+'</select></label>';
const randomId=prefix=>prefix+crypto.randomUUID().replaceAll("-","").slice(0,16);
const rowId=(row,prefix)=>row.has("id")&&row.get("id")?String(row.get("id")):randomId(prefix);
const css=`.reg-edit form{display:grid;gap:12px}.reg-edit .edit-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:12px}.reg-edit .check{display:flex;gap:7px;align-items:center}.reg-edit textarea{width:100%}.reg-edit .item{border:1px solid #e0e6ef;padding:14px;border-radius:8px;display:grid;gap:10px;margin:10px 0}.reg-edit .edit-actions{display:flex;flex-wrap:wrap;gap:9px;align-items:center}.reg-edit .reg-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.reg-edit .reg-tabs a{background:#edf5fb;padding:8px 12px;border-radius:7px}.reg-edit .reg-tabs a[aria-current]{background:#d3e7f6;font-weight:700}.reg-edit .draft-status{font-size:13px;color:#536a80}.reg-edit .item button[data-remove]{justify-self:start}.reg-edit .program-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.reg-edit .program-list a{display:block;padding:12px;border:1px solid #e0e6ef;border-radius:8px}.reg-edit .preview-swatch{padding:20px;border-radius:9px;color:white}.reg-edit .error{background:#fff1ef;color:#922;padding:12px;border-radius:8px}.reg-edit .success{background:#e5f6ed;color:#14532d;padding:12px;border-radius:8px}`;
const rowScript=`(()=>{const list=document.querySelector("[data-rows]"),tpl=document.querySelector("template[data-row]");if(!list||!tpl)return;document.querySelector("[data-add]")?.addEventListener("click",()=>{if(list.children.length>=24)return;const clone=tpl.content.cloneNode(true);list.append(clone);renumber()});list.addEventListener("click",e=>{const btn=e.target.closest("[data-remove]");if(btn){btn.closest(".item").remove();renumber()}});function renumber(){Array.from(list.children).forEach((row,i)=>{for(const el of row.querySelectorAll("[data-key]"))el.name="row"+i+"_"+el.dataset.key});document.querySelector("[name=rowCount]").value=list.children.length}renumber()})();`;
const docRow=d=>'<div class="item">'+hidden("id",d?.id||"")+'<div class="edit-grid">'+input("label","Nama dokumen",d?.label||"","text",200)+select("group","Kelompok",[["basic","Dokumen dasar"],["evidence","Portofolio"]],d?.group||"basic")+select("format","Format berkas",[["document","PDF, JPG, PNG"],["image","JPG, PNG"]],d?.format||"document")+select("exampleType","Jenis contoh visual",exampleTypes,d?.exampleType||"auto")+'</div>'+area("guidance","Petunjuk unggahan (opsional, kosongkan untuk panduan otomatis)",d?.guidance||"",500)+flags("required","Wajib diunggah",d?.required!==false)+flags("companyOnly","Hanya utusan perusahaan",!!d?.companyOnly)+'<button type="button" class="ss-danger" data-remove>Hapus dokumen</button></div>';
const extraRow=f=>'<div class="item">'+hidden("id",f?.id||"")+'<div class="edit-grid">'+input("label","Label kolom",f?.label||"","text",100)+select("type","Jenis",[["text","Jawaban singkat"],["textarea","Paragraf"],["number","Angka"],["date","Tanggal"],["select","Pilihan"]],f?.type||"text")+'</div>'+area("options","Pilihan (satu per baris, khusus jenis Pilihan)",f?.options?.join("\n")||"",1800)+flags("required","Wajib diisi",!!f?.required)+'<button type="button" class="ss-danger" data-remove>Hapus kolom</button></div>';
const keyRows=markup=>markup.replace(/ name="([^"]+)"/g,' data-key="$1"');
function rowsMarkup(items,row,add){return hidden("rowCount",items.length)+'<div data-rows>'+items.map((item,i)=>keyRows(row(item)).replace(/data-key="([^"]+)"/g,'data-key="$1" name="row'+i+'_$1"')).join("")+'</div><template data-row>'+keyRows(row(null))+'</template><button type="button" class="ss-secondary" data-add>'+esc(add)+'</button>'}
function links(tab){return '<div class="reg-tabs">'+nav.map(([id,label])=>'<a '+(id===tab?'aria-current="page" ':'')+'href="'+base+'/'+id+'">'+esc(label)+'</a>').join("")+'</div>'}
function show(tab,state,user,url,message="",status=200){
 const c=state.draft,p=c.page,route=base+"/"+tab,can=has(user,"registration.write"),program=url.searchParams.get("program"),selected=c.programs.find(x=>x.id===program),isNew=program==="new",title=nav.find(([id])=>id===tab)?.[1]||"Pendaftaran";
 let fields="",script="";
 if(tab==="page")fields='<section><h2>Isi & tampilan</h2>'+input("brand","Nama penyelenggara",p.brand)+input("title","Judul halaman",p.title)+area("intro","Deskripsi pembuka",p.intro,500)+input("button","Tulisan tombol kirim",p.button)+area("consent","Pernyataan persetujuan peserta",p.consent)+
 '<div class="edit-grid">'+input("headerColor","Warna panel judul pendaftaran",p.headerColor,"color")+input("accentColor","Warna tombol",p.accentColor,"color")+input("background","Warna latar",p.background,"color")+'</div></section>';
 if(tab==="programs"){
  fields='<section><h2>Daftar program</h2><div class="program-list">'+c.programs.map(x=>'<a href="'+route+'?program='+encodeURIComponent(x.id)+'"><strong>'+esc(x.name)+'</strong><br><small>'+esc(x.scheme)+' · '+(x.active?"Tampil":"Disembunyikan")+'</small></a>').join("")+'</div><p><a class="btn ss-secondary" href="'+route+'?program=new">+ Tambah program</a></p></section>';
  if(selected||isNew){
   const x=selected||{id:"new",name:"",scheme:"Skema BNSP",active:true,code:"",eligibility:[],warning:"",documents:[]};
   fields+='<section><h2>'+esc(isNew?"Program baru":x.name)+'</h2>'+hidden("programId",x.id)+'<div class="edit-grid">'+input("name","Nama program",x.name,"text",100)+input("scheme","Nama skema",x.scheme,"text",80)+'</div><label>Kode program (opsional)<input name="code" maxlength="20" value="'+esc(x.code)+'"></label>'+flags("active","Tampilkan di halaman pendaftaran",x.active)+area("eligibility","Persyaratan peserta (satu per baris)",x.eligibility.join("\n"),13500)+area("warning","Catatan atau peringatan",x.warning,500)+flags("alternative","Persyaratan berupa pilihan alternatif",x.alternative)+flags("requiresSubordinates","Minta jumlah bawahan",x.requiresSubordinates)+flags("requiresCompanyChoice","Minta kategori peserta/utusan perusahaan",x.requiresCompanyChoice)+'</section><section><h2>Dokumen unggahan</h2><p>Dokumen wajib/opsional dan format berkas berlaku juga pada validasi server. Atur jenis contoh visual dan petunjuk unggahan untuk setiap dokumen.</p>'+rowsMarkup(x.documents,docRow,"+ Tambah dokumen")+'</section>';script=rowScript;
  }
 }
 if(tab==="fields"){fields='<section><h2>Label identitas standar</h2><p>Kolom pokok identitas dan pemeriksaan keamanan tetap wajib untuk validitas pendaftaran.</p><div class="edit-grid">'+Object.entries(coreLabels).map(([k,label])=>input(k,label,c.labels[k],"text",90)).join("")+'</div></section><section><h2>Kolom tambahan</h2>'+rowsMarkup(c.extra,extraRow,"+ Tambah kolom")+'</section>';script=rowScript}
 if(tab==="email")fields='<section><h2>Email notifikasi admin</h2>'+input("adminEmail","Email penerima (harus terverifikasi di Cloudflare)",c.mail.adminEmail,"email",254)+flags("adminEnabled","Kirim notifikasi saat ada pendaftar",c.mail.adminEnabled)+flags("participantEnabled","Kirim email konfirmasi peserta (jika relay Gmail telah aktif)",c.mail.participantEnabled)+'<p class="muted">Pengaturan tidak mengubah email forwarding domain. Pengiriman peserta menggunakan relay yang dikonfigurasi pengelola. Alamat baru harus diverifikasi sebelum digunakan.</p></section>';
 const editable=tab!=="programs"||selected||isNew;
 const actions=can&&editable?'<div class="edit-actions"><button name="operation" value="save">Simpan draf</button><button name="operation" value="publish" type="submit">Simpan & publikasikan semua draf</button><a class="btn ss-secondary" href="'+base+'/preview" target="_blank" rel="noopener">Pratinjau draf tersimpan</a></div>':"";
 const statusText=state.revision===state.publishedRevision?"Tidak ada draf yang belum diterbitkan.":"Ada perubahan draf yang belum diterbitkan.";
 const publish=can&&state.revision!==state.publishedRevision?'<form action="'+base+'/publish-all" method="post">'+hidden("revision",state.revision)+'<button>Publikasikan semua draf tersimpan</button></form>':"";
 const body='<div class="reg-edit"><h1>'+esc(title)+'</h1>'+links(tab)+'<p class="draft-status">'+esc(statusText)+' Perubahan draf tidak memengaruhi peserta sampai dipublikasikan.</p>'+(message?'<p class="'+(status>=400?"error":"success")+'" role="status">'+esc(message)+'</p>':"")+'<form method="post" action="'+route+'">'+hidden("revision",state.revision)+fields+actions+'</form><div class="edit-actions">'+publish+'<a href="'+base+'/preview" target="_blank" rel="noopener">Pratinjau draf</a><a href="/pendaftaran" target="_blank" rel="noopener">Halaman publik</a></div></div>';
 return adminShell(body,{title,active:"registration-"+tab,css,script,status});
}
function readRows(form,type){
 const n=Number(form.get("rowCount"));if(!Number.isInteger(n)||n<0||n>(type==="doc"?24:12))throw Error("Jumlah kolom melebihi batas.");
 return Array.from({length:n},(_,i)=>{const key="row"+i+"_",g=k=>String(form.get(key+k)||""),b=k=>form.get(key+k)==="1";
 return type==="doc"?{id:g("id")||randomId("doc"),label:g("label"),group:g("group"),format:g("format"),exampleType:g("exampleType")||"auto",guidance:g("guidance"),required:b("required"),companyOnly:b("companyOnly")}:{id:g("id")||randomId("extra"),label:g("label"),type:g("type"),options:g("options").split(/\r?\n/).map(x=>x.trim()).filter(Boolean),required:b("required")};});
}
export async function registrationEditor(request,env,url,user,renderPreview){
 const tab=url.pathname.slice(base.length+1),state=await loadContent(env.DB);
 if(tab==="preview"&&request.method==="GET")return renderPreview(state.draft,state.revision);
 if(!nav.some(([id])=>id===tab)&&tab!=="publish-all")return new Response("Tidak ditemukan.",{status:404});
 if(request.method==="GET")return show(tab,state,user,url);
 if(request.method!=="POST"||!has(user,"registration.write")||request.headers.get("Origin")!==url.origin)return new Response("Akses ditolak.",{status:403});
 if(!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return new Response("Format tidak didukung.",{status:400});
 let form;
 try{
  const raw=await request.text();if(raw.length>250000)throw Error("Permintaan terlalu besar.");form=new URLSearchParams(raw);
  if(form.get("revision")!==String(state.revision))throw Error("Draf telah diubah oleh pengguna lain. Muat ulang halaman.");
  const c=structuredClone(state.draft),g=k=>String(form.get(k)||""),b=k=>form.get(k)==="1";let selected="";
  if(tab==="page")for(const key of Object.keys(pageDefaults))c.page[key]=g(key);
  if(tab==="fields"){for(const key of Object.keys(coreLabels))c.labels[key]=g(key);c.extra=readRows(form,"extra")}
  if(tab==="email")c.mail={adminEmail:g("adminEmail"),adminEnabled:b("adminEnabled"),participantEnabled:b("participantEnabled")};
  if(tab==="programs"){
   const id=g("programId"),i=c.programs.findIndex(p=>p.id===id);
   if(id!=="new"&&i<0)throw Error("Program tidak ditemukan.");
   const p={id:id==="new"?randomId("custom-"):id,name:g("name"),scheme:g("scheme"),code:g("code"),active:b("active"),eligibility:g("eligibility").split(/\r?\n/).map(s=>s.trim()).filter(Boolean),warning:g("warning"),alternative:b("alternative"),requiresSubordinates:b("requiresSubordinates"),requiresCompanyChoice:b("requiresCompanyChoice"),documents:readRows(form,"doc")};
   selected=p.id;if(i<0)c.programs.push(p);else c.programs[i]=p;
  }
  const value=JSON.stringify(validateContent(c)),publish=tab==="publish-all"||g("operation")==="publish",now=Date.now(),rev=state.revision+1;
  const sql=publish?"UPDATE registration_content SET draft_json=?,published_json=?,revision=?,published_revision=?,updated_at=?,updated_by=? WHERE singleton=1 AND revision=?":"UPDATE registration_content SET draft_json=?,revision=?,updated_at=?,updated_by=? WHERE singleton=1 AND revision=?";
  const params=publish?[value,value,rev,rev,now,user.email,state.revision]:[value,rev,now,user.email,state.revision];
  const result=await env.DB.prepare(sql).bind(...params).run();if(result.meta.changes!==1)throw Error("Draf berubah. Muat ulang.");
  // New programs begin closed; previously published statuses are not overwritten.
  return new Response(null,{status:303,headers:{Location:base+"/"+(tab==="publish-all"?"page":tab)+(selected?"?program="+encodeURIComponent(selected):""),"Cache-Control":"no-store"}});
 }catch(e){return show(tab==="publish-all"?"page":tab,state,user,url,e instanceof Error?e.message:"Perubahan tidak tersimpan.",400)}
}
