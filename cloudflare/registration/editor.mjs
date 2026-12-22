import {examplePreviewUrl,verifyExampleReferences} from "./example-media.mjs";
import {exampleTypes} from "./guide.mjs";
import {esc} from "./validation.mjs";
import {adminShell} from "../cms/shell.mjs";
import {has} from "../cms/rbac.mjs";
import {loadContent,validateContent,coreLabels,pageDefaults,exampleRef} from "./content.mjs";
const base="/admin/registration-editor";
const nav=[["page","Edit halaman pendaftaran"],["programs","Kelola program & persyaratan"],["fields","Kolom formulir"],["email","Pengaturan email & notifikasi"]];
const flags=(name,label,checked)=>'<label class="check"><input type="checkbox" name="'+name+'" value="1" '+(checked?"checked":"")+'> '+esc(label)+'</label>';
const input=(name,label,value,type="text",max=200)=>'<label>'+esc(label)+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" maxlength="'+max+'" required></label>';
const area=(name,label,value,max=600)=>'<label>'+esc(label)+'<textarea name="'+name+'" rows="4" maxlength="'+max+'">'+esc(value)+'</textarea></label>';
const hidden=(name,value)=>'<input type="hidden" name="'+name+'" value="'+esc(value)+'">';
const select=(name,label,options,value)=>'<label>'+esc(label)+'<select name="'+name+'">'+options.map(([k,t])=>'<option value="'+esc(k)+'" '+(k===value?"selected":"")+'>'+esc(t)+'</option>').join("")+'</select></label>';
const randomId=prefix=>prefix+crypto.randomUUID().replaceAll("-","").slice(0,16);
const rowId=(row,prefix)=>row.has("id")&&row.get("id")?String(row.get("id")):randomId(prefix);
const css=`.reg-edit form{display:grid;gap:12px}.reg-edit .edit-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:12px}.reg-edit .check{display:flex;gap:7px;align-items:center}.reg-edit textarea{width:100%}.reg-edit .item{border:1px solid #e0e6ef;padding:14px;border-radius:8px;display:grid;gap:10px;margin:10px 0}.reg-edit .edit-actions{display:flex;flex-wrap:wrap;gap:9px;align-items:center}.reg-edit .reg-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.reg-edit .reg-tabs a{background:#edf5fb;padding:8px 12px;border-radius:7px}.reg-edit .reg-tabs a[aria-current]{background:#d3e7f6;font-weight:700}.reg-edit .draft-status{font-size:13px;color:#536a80}.reg-edit .item button[data-remove]{justify-self:start}.reg-edit .program-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.reg-edit .program-list a{display:block;padding:12px;border:1px solid #e0e6ef;border-radius:8px}.reg-edit .preview-swatch{padding:20px;border-radius:9px;color:white}.reg-edit .error{background:#fff1ef;color:#922;padding:12px;border-radius:8px}.reg-edit .success{background:#e5f6ed;color:#14532d;padding:12px;border-radius:8px}.reg-example{border:1px solid #dce9ed;background:#f4f8fb;border-radius:8px;padding:12px;display:grid;gap:8px}.reg-example h3{margin:0;font-size:14px;color:#28536c}.reg-example .example-thumb{display:block;max-width:min(100%,300px);max-height:180px;object-fit:contain;border:1px solid #ccdbe3;background:white;border-radius:6px}.reg-example [hidden]{display:none!important}.reg-example .example-controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.reg-example .example-status{font-size:13px;color:#31566b;margin:0}.reg-example .example-status.error{color:#922;background:transparent;padding:0}.reg-example .example-note{font-size:12px;color:#576b7a;margin:0}`;
const rowScript=`(()=>{const list=document.querySelector("[data-rows]"),tpl=document.querySelector("template[data-row]");if(!list||!tpl)return;document.querySelector("[data-add]")?.addEventListener("click",()=>{if(list.children.length>=24)return;const clone=tpl.content.cloneNode(true);list.append(clone);renumber()});list.addEventListener("click",e=>{const btn=e.target.closest("[data-remove]");if(btn){btn.closest(".item").remove();renumber()}});function renumber(){Array.from(list.children).forEach((row,i)=>{for(const el of row.querySelectorAll("[data-key]"))el.name="row"+i+"_"+el.dataset.key});document.querySelector("[name=rowCount]").value=list.children.length}renumber()})();`;
const exampleEditor=d=>{
 const ref=exampleRef(d?.exampleImage)?d.exampleImage:"";
 return '<div class="reg-example" data-example-editor><h3>Gambar contoh dokumen (opsional)</h3>'+hidden("exampleImage",ref)+
 '<img class="example-thumb" data-example-thumb '+(ref?'src="'+esc(examplePreviewUrl(ref))+'"':'hidden')+' alt="Pratinjau gambar contoh">'+
 '<p class="example-note" data-example-default'+(ref?' hidden':'')+'>Menggunakan ilustrasi otomatis.</p>'+
 '<label>Pilih gambar contoh baru<input type="file" data-example-file accept="image/jpeg,image/png,image/webp"></label>'+
 '<p class="example-note">JPG, PNG, WebP. Gambar diperkecil otomatis (maksimal 1 MB tersimpan). Gunakan gambar fiktif atau sudah disamarkan, tanpa NIK, wajah, tanda tangan, nama, alamat atau data pribadi asli.</p>'+
 '<label class="check"><input type="checkbox" data-example-confirm> Saya memastikan gambar ini aman untuk ditampilkan ke publik.</label>'+
 '<div class="example-controls"><button type="button" class="ss-secondary" data-example-upload>Unggah gambar contoh</button><button type="button" class="ss-secondary" data-example-reset>Gunakan ilustrasi bawaan</button></div>'+
 '<p class="example-status" data-example-status role="status" aria-live="polite"></p></div>';
};
const exampleScript=String.raw`(()=>{
 const list=document.querySelector("[data-rows]"),form=list?.closest("form");if(!form)return;let pending=0;
 const status=(box,message,error=false)=>{const label=box.querySelector("[data-example-status]");label.textContent=message;label.classList.toggle("error",error)};
 function show(box,ref,src){box.querySelector('input[data-key="exampleImage"]').value=ref;const img=box.querySelector("[data-example-thumb]");img.hidden=!ref;if(ref)img.src=src;else img.removeAttribute("src");box.querySelector("[data-example-default]").hidden=!!ref}
 async function prepare(file){if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Pilih JPG, PNG, atau WebP.");if(file.size>8*1048576)throw Error("Ukuran gambar sumber maksimal 8 MB.");
  // Render the image into a fresh JPEG: strips original EXIF/GPS and other metadata.
  let image;try{image=await createImageBitmap(file)}catch{throw Error("Gambar tidak dapat dibuka.")}try{
   if(!image.width||!image.height||image.width*image.height>40000000)throw Error("Resolusi gambar terlalu besar.");
   const scale=Math.min(1,1600/Math.max(image.width,image.height)),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));const ctx=canvas.getContext("2d");if(!ctx)throw Error("Pratinjau gambar tidak didukung.");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
   for(const quality of [.92,.82,.70,.55]){const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));if(blob&&blob.size<=1048576)return blob}throw Error("Gambar masih terlalu besar; gunakan ukuran lebih kecil.");
  }finally{image.close()}}
 list.addEventListener("click",async e=>{
  const button=e.target.closest("[data-example-upload],[data-example-reset]");if(!button)return;const box=button.closest("[data-example-editor]"),input=box.querySelector("[data-example-file]"),confirm=box.querySelector("[data-example-confirm]");
  if(button.hasAttribute("data-example-reset")){show(box,"","");input.value="";confirm.checked=false;status(box,"Ilustrasi bawaan dipilih. Simpan draf lalu publikasikan untuk menerapkan.");return}
  if(!input.files[0]){status(box,"Pilih gambar terlebih dahulu.",true);return}
  if(!confirm.checked){status(box,"Centang konfirmasi bahwa gambar aman dipublikasikan.",true);return}
  const controls=[...box.querySelectorAll("button,input"),button.closest(".item").querySelector("[data-remove]")].filter(el=>el&&el.type!=="hidden");controls.forEach(el=>el.disabled=true);pending++;status(box,"Menyiapkan dan mengunggah gambar…");
  try{const blob=await prepare(input.files[0]);const response=await fetch("/admin/registration-editor/example-upload",{method:"POST",headers:{"Content-Type":"image/jpeg","X-Example-Public":"yes"},body:blob});const data=await response.json();if(!response.ok||!data.ref||!data.preview)throw Error(data.error||"Unggahan gagal.");show(box,data.ref,data.preview);input.value="";confirm.checked=false;status(box,"Gambar berhasil diunggah. Simpan draf atau publikasikan agar digunakan.");}
  catch(err){status(box,err.message||"Unggahan gagal.",true)}finally{pending--;controls.forEach(el=>el.disabled=false)}
 });
 form.addEventListener("submit",e=>{if(pending){e.preventDefault();return}const unfinished=[...list.querySelectorAll("[data-example-file]")].find(input=>input.files.length);if(unfinished){e.preventDefault();const box=unfinished.closest("[data-example-editor]");status(box,"Unggah gambar yang dipilih atau gunakan ilustrasi bawaan sebelum menyimpan.",true);unfinished.focus()}});
})();`;
const docRow=d=>'<div class="item">'+hidden("id",d?.id||"")+'<div class="edit-grid">'+input("label","Nama dokumen",d?.label||"","text",200)+select("group","Kelompok",[["basic","Dokumen dasar"],["evidence","Portofolio"]],d?.group||"basic")+select("format","Format berkas",[["document","PDF, JPG, PNG"],["image","JPG, PNG"]],d?.format||"document")+select("exampleType","Jenis contoh visual",exampleTypes,d?.exampleType||"auto")+'</div>'+area("guidance","Petunjuk unggahan (opsional, kosongkan untuk panduan otomatis)",d?.guidance||"",500)+exampleEditor(d)+flags("required","Wajib diunggah",d?.required!==false)+flags("companyOnly","Hanya utusan perusahaan",!!d?.companyOnly)+'<button type="button" class="ss-danger" data-remove>Hapus dokumen</button></div>';
const extraRow=f=>'<div class="item">'+hidden("id",f?.id||"")+'<div class="edit-grid">'+input("label","Label kolom",f?.label||"","text",100)+select("type","Jenis",[["text","Jawaban singkat"],["textarea","Paragraf"],["number","Angka"],["date","Tanggal"],["select","Pilihan"]],f?.type||"text")+'</div>'+area("options","Pilihan (satu per baris, khusus jenis Pilihan)",f?.options?.join("\n")||"",1800)+flags("required","Wajib diisi",!!f?.required)+'<button type="button" class="ss-danger" data-remove>Hapus kolom</button></div>';
const keyRows=markup=>markup.replace(/ name="([^"]+)"/g,' data-key="$1"');
function rowsMarkup(items,row,add){return hidden("rowCount",items.length)+'<div data-rows>'+items.map((item,i)=>keyRows(row(item)).replace(/data-key="([^"]+)"/g,'data-key="$1" name="row'+i+'_$1"')).join("")+'</div><template data-row>'+keyRows(row(null))+'</template><button type="button" class="ss-secondary" data-add>'+esc(add)+'</button>'}
function links(tab){return '<div class="reg-tabs">'+nav.map(([id,label])=>'<a '+(id===tab?'aria-current="page" ':'')+'href="'+base+'/'+id+'">'+esc(label)+'</a>').join("")+'</div>'}
function show(tab,state,user,url,message="",status=200){
 const c=state.draft,p=c.page,route=base+"/"+tab,can=has(user,"registration.write"),program=url.searchParams.get("program"),selected=c.programs.find(x=>x.id===program),isNew=program==="new",title=nav.find(([id])=>id===tab)?.[1]||"Pendaftaran";
 const previewHref=base+"/preview"+(selected?"?program="+encodeURIComponent(selected.id):"");
 let fields="",script="";
 if(tab==="page")fields='<section><h2>Isi & tampilan</h2>'+input("brand","Nama penyelenggara",p.brand)+input("title","Judul halaman",p.title)+area("intro","Deskripsi pembuka",p.intro,500)+input("button","Tulisan tombol kirim",p.button)+area("consent","Pernyataan persetujuan peserta",p.consent)+
 '<div class="edit-grid">'+input("headerColor","Warna panel judul pendaftaran",p.headerColor,"color")+input("accentColor","Warna tombol",p.accentColor,"color")+input("background","Warna latar",p.background,"color")+'</div></section>';
 if(tab==="programs"){
  fields='<section><h2>Daftar program</h2><div class="program-list">'+c.programs.map(x=>'<a href="'+route+'?program='+encodeURIComponent(x.id)+'"><strong>'+esc(x.name)+'</strong><br><small>'+esc(x.scheme)+' · '+(x.active?"Tampil":"Disembunyikan")+'</small></a>').join("")+'</div><p><a class="btn ss-secondary" href="'+route+'?program=new">+ Tambah program</a></p></section>';
  if(selected||isNew){
   const x=selected||{id:"new",name:"",scheme:"Skema BNSP",active:true,code:"",eligibility:[],warning:"",documents:[]};
   fields+='<section><h2>'+esc(isNew?"Program baru":x.name)+'</h2>'+hidden("programId",x.id)+'<div class="edit-grid">'+input("name","Nama program",x.name,"text",100)+input("scheme","Nama skema",x.scheme,"text",80)+'</div><label>Kode program (opsional)<input name="code" maxlength="20" value="'+esc(x.code)+'"></label>'+flags("active","Tampilkan di halaman pendaftaran",x.active)+area("eligibility","Persyaratan peserta (satu per baris)",x.eligibility.join("\n"),13500)+area("warning","Catatan atau peringatan",x.warning,500)+flags("alternative","Persyaratan berupa pilihan alternatif",x.alternative)+flags("requiresSubordinates","Minta jumlah bawahan",x.requiresSubordinates)+flags("requiresCompanyChoice","Minta kategori peserta/utusan perusahaan",x.requiresCompanyChoice)+'</section><section><h2>Dokumen unggahan</h2><p>Dokumen wajib/opsional dan format berkas berlaku juga pada validasi server. Atur jenis contoh, gambar dan petunjuk unggahan per dokumen. Gambar unggahan bersifat privat sampai draf diterbitkan.</p>'+rowsMarkup(x.documents,docRow,"+ Tambah dokumen")+'</section>';script=rowScript+exampleScript;
  }
 }
 if(tab==="fields"){fields='<section><h2>Label identitas standar</h2><p>Kolom pokok identitas dan pemeriksaan keamanan tetap wajib untuk validitas pendaftaran.</p><div class="edit-grid">'+Object.entries(coreLabels).map(([k,label])=>input(k,label,c.labels[k],"text",90)).join("")+'</div></section><section><h2>Kolom tambahan</h2>'+rowsMarkup(c.extra,extraRow,"+ Tambah kolom")+'</section>';script=rowScript}
 if(tab==="email")fields='<section><h2>Email notifikasi admin</h2>'+input("adminEmail","Email penerima (harus terverifikasi di Cloudflare)",c.mail.adminEmail,"email",254)+flags("adminEnabled","Kirim notifikasi saat ada pendaftar",c.mail.adminEnabled)+flags("participantEnabled","Kirim email konfirmasi peserta (jika relay Gmail telah aktif)",c.mail.participantEnabled)+'<p class="muted">Pengaturan tidak mengubah email forwarding domain. Pengiriman peserta menggunakan relay yang dikonfigurasi pengelola. Alamat baru harus diverifikasi sebelum digunakan.</p></section>';
 const editable=tab!=="programs"||selected||isNew;
 const actions=can&&editable?'<div class="edit-actions"><button name="operation" value="save">Simpan draf</button><button name="operation" value="publish" type="submit">Simpan & publikasikan semua draf</button><a class="btn ss-secondary" href="'+previewHref+'" target="_blank" rel="noopener">Pratinjau draf tersimpan</a></div>':"";
 const statusText=state.revision===state.publishedRevision?"Tidak ada draf yang belum diterbitkan.":"Ada perubahan draf yang belum diterbitkan.";
 const publish=can&&state.revision!==state.publishedRevision?'<form action="'+base+'/publish-all" method="post">'+hidden("revision",state.revision)+'<button>Publikasikan semua draf tersimpan</button></form>':"";
 const body='<div class="reg-edit"><h1>'+esc(title)+'</h1>'+links(tab)+'<p class="draft-status">'+esc(statusText)+' Perubahan draf tidak memengaruhi peserta sampai dipublikasikan.</p>'+(message?'<p class="'+(status>=400?"error":"success")+'" role="status">'+esc(message)+'</p>':"")+'<form method="post" action="'+route+'">'+hidden("revision",state.revision)+fields+actions+'</form><div class="edit-actions">'+publish+'<a href="'+previewHref+'" target="_blank" rel="noopener">Pratinjau draf</a><a href="/pendaftaran" target="_blank" rel="noopener">Halaman publik</a></div></div>';
 return adminShell(body,{title,active:"registration-"+tab,css,script,status});
}
function readRows(form,type,previous=[]){
 const n=Number(form.get("rowCount"));if(!Number.isInteger(n)||n<0||n>(type==="doc"?24:12))throw Error("Jumlah kolom melebihi batas.");
 return Array.from({length:n},(_,i)=>{const key="row"+i+"_",g=k=>String(form.get(key+k)||""),b=k=>form.get(key+k)==="1";
 return type==="doc"?{id:g("id")||randomId("doc"),label:g("label"),group:g("group"),format:g("format"),exampleType:g("exampleType")||"auto",guidance:g("guidance"),exampleImage:form.has(key+"exampleImage")?g("exampleImage"):(previous.find(d=>d.id===g("id"))?.exampleImage||""),required:b("required"),companyOnly:b("companyOnly")}:{id:g("id")||randomId("extra"),label:g("label"),type:g("type"),options:g("options").split(/\r?\n/).map(x=>x.trim()).filter(Boolean),required:b("required")};});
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
   const p={id:id==="new"?randomId("custom-"):id,name:g("name"),scheme:g("scheme"),code:g("code"),active:b("active"),eligibility:g("eligibility").split(/\r?\n/).map(s=>s.trim()).filter(Boolean),warning:g("warning"),alternative:b("alternative"),requiresSubordinates:b("requiresSubordinates"),requiresCompanyChoice:b("requiresCompanyChoice"),documents:readRows(form,"doc",c.programs[i]?.documents||[])};
   selected=p.id;if(i<0)c.programs.push(p);else c.programs[i]=p;
  }
  const validated=validateContent(c);await verifyExampleReferences(env.DB,validated);
  const value=JSON.stringify(validated),publish=tab==="publish-all"||g("operation")==="publish",now=Date.now(),rev=state.revision+1;
  const sql=publish?"UPDATE registration_content SET draft_json=?,published_json=?,revision=?,published_revision=?,updated_at=?,updated_by=? WHERE singleton=1 AND revision=?":"UPDATE registration_content SET draft_json=?,revision=?,updated_at=?,updated_by=? WHERE singleton=1 AND revision=?";
  const params=publish?[value,value,rev,rev,now,user.email,state.revision]:[value,rev,now,user.email,state.revision];
  const result=await env.DB.prepare(sql).bind(...params).run();if(result.meta.changes!==1)throw Error("Draf berubah. Muat ulang.");
  // New programs begin closed; previously published statuses are not overwritten.
  return new Response(null,{status:303,headers:{Location:base+"/"+(tab==="publish-all"?"page":tab)+(selected?"?program="+encodeURIComponent(selected):""),"Cache-Control":"no-store"}});
 }catch(e){return show(tab==="publish-all"?"page":tab,state,user,url,e instanceof Error?e.message:"Perubahan tidak tersimpan.",400)}
}
