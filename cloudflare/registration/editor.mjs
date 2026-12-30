import {examplePreviewUrl,verifyExampleReferences} from "./example-media.mjs";
import {exampleTypes} from "./guide.mjs";
import {esc} from "./validation.mjs";
import {adminShell} from "../cms/shell.mjs";
import {has} from "../cms/rbac.mjs";
import {loadContent,validateContent,coreLabels,pageDefaults,exampleRef,parseExampleRef,exampleKinds,k3Groups} from "./content.mjs";
const base="/admin/registration-editor";
const nav=[["page","Edit halaman pendaftaran"],["programs","Kelola program & persyaratan"],["examples","Contoh dokumen default"],["fields","Kolom formulir"],["k3-fields","Kolom Ahli K3 Umum"],["email","Pengaturan email & notifikasi"]];
const flags=(name,label,checked)=>'<label class="check"><input type="checkbox" name="'+name+'" value="1" '+(checked?"checked":"")+'> '+esc(label)+'</label>';
const input=(name,label,value,type="text",max=200)=>'<label>'+esc(label)+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" maxlength="'+max+'" required></label>';
const area=(name,label,value,max=600)=>'<label>'+esc(label)+'<textarea name="'+name+'" rows="4" maxlength="'+max+'">'+esc(value)+'</textarea></label>';
const hidden=(name,value)=>'<input type="hidden" name="'+name+'" value="'+esc(value)+'">';
const select=(name,label,options,value)=>'<label>'+esc(label)+'<select name="'+name+'">'+options.map(([k,t])=>'<option value="'+esc(k)+'" '+(k===value?"selected":"")+'>'+esc(t)+'</option>').join("")+'</select></label>';
const randomId=prefix=>prefix+crypto.randomUUID().replaceAll("-","").slice(0,16);
const rowId=(row,prefix)=>row.has("id")&&row.get("id")?String(row.get("id")):randomId(prefix);
const css=`.reg-edit form{display:grid;gap:12px}.reg-edit .edit-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:12px}.reg-edit .check{display:flex;gap:7px;align-items:center}.reg-edit textarea{width:100%}.reg-edit .item{border:1px solid #e0e6ef;padding:14px;border-radius:8px;display:grid;gap:10px;margin:10px 0}.reg-edit .edit-actions{display:flex;flex-wrap:wrap;gap:9px;align-items:center}.reg-edit .reg-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.reg-edit .reg-tabs a{background:#edf5fb;padding:8px 12px;border-radius:7px}.reg-edit .reg-tabs a[aria-current]{background:#d3e7f6;font-weight:700}.reg-edit .draft-status{font-size:13px;color:#536a80}.reg-edit .item button[data-remove]{justify-self:start}.reg-edit .program-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.reg-edit .program-list a{display:block;padding:12px;border:1px solid #e0e6ef;border-radius:8px}.reg-edit .preview-swatch{padding:20px;border-radius:9px;color:white}.reg-edit .error{background:#fff1ef;color:#922;padding:12px;border-radius:8px}.reg-edit .success{background:#e5f6ed;color:#14532d;padding:12px;border-radius:8px}.reg-example{border:1px solid #dce9ed;background:#f4f8fb;border-radius:8px;padding:12px;display:grid;gap:8px}.reg-example h3{margin:0;font-size:14px;color:#28536c}.reg-example .example-thumb{display:block;max-width:min(100%,300px);max-height:180px;object-fit:contain;border:1px solid #ccdbe3;background:white;border-radius:6px}.reg-example [hidden]{display:none!important}.reg-example .example-controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.reg-example .example-status{font-size:13px;color:#31566b;margin:0}.reg-example .example-status.error{color:#922;background:transparent;padding:0}.reg-example .example-note{font-size:12px;color:#576b7a;margin:0}`;
const libraryCSS=`
.reg-edit .example-library{border:1px solid #cfdee7;border-radius:14px;padding:20px;width:min(820px,calc(100% - 28px));max-height:calc(100dvh - 28px);overflow:auto;color:#163451;background:#fff;box-shadow:0 18px 48px #0c253b44}
.reg-edit .example-library::backdrop{background:rgba(20,39,55,.52)}
.example-library h2{margin:0;font-size:20px}.example-library-head,.example-library-footer{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px}
.example-library-search{display:grid;grid-template-columns:2fr 1fr;gap:10px;margin:12px 0}
.example-library-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:9px;max-height:45vh;overflow:auto;padding:4px;margin:10px 0}
.reg-edit .example-library-card{padding:8px;display:flex;flex-direction:column;gap:6px;text-align:left;border:1px solid #d7e5ee;border-radius:8px;background:#fff;color:#254865;white-space:normal;overflow-wrap:anywhere;font:inherit;font-size:12px;min-width:0}
.reg-edit .example-library-card[aria-pressed="true"]{outline:2px solid #237752;background:#eaf6ef;border-color:#237752}.example-library-card img{width:100%;height:86px;object-fit:contain;background:#f2f5f8;border-radius:4px}.example-library-card strong{font-size:12px}.example-library-card small{color:#59748a;font-weight:400}
.example-library .check{padding:10px 0;align-items:start}.example-library p{font-size:13px;color:#576b7a;margin:8px 0}.example-library [hidden]{display:none!important}.example-library .example-library-footer{border-top:1px solid #e1e8ec;padding-top:10px}
@media(max-width:540px){.example-library-search{grid-template-columns:1fr}.example-library-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.example-library{padding:12px!important}}
`;
const libraryDialog='<dialog class="example-library" data-example-dialog aria-labelledby="example-library-title"><div class="example-library-head"><h2 id="example-library-title">Pilih dari Pustaka Media</h2><button type="button" class="ss-secondary" data-library-close>Tutup</button></div><p>Pilih gambar yang sudah tersedia. Satu gambar bisa digunakan di beberapa program tanpa disalin atau diunggah ulang.</p><div class="example-library-search"><label>Cari gambar<input type="search" data-library-search placeholder="Nama gambar atau program"></label><label>Sumber<select data-library-source><option value="">Semua gambar</option><option value="example">Contoh dokumen</option><option value="cms">Pustaka media terbit</option><option value="legacy">Media arsip migrasi</option></select></label></div><p data-library-status role="status" aria-live="polite"></p><div class="example-library-grid" data-library-grid></div><button type="button" class="ss-secondary" data-library-more hidden>Tampilkan lebih banyak</button><p>Gambar CMS baru yang masih privat tidak ditampilkan. Gambar arsip baru ditampilkan pada formulir setelah draf pendaftaran diterbitkan. <a href="/admin/cms/builder/media" target="_blank" rel="noopener">Buka Pustaka Media</a> untuk menerbitkan gambar yang aman.</p><label class="check"><input type="checkbox" data-library-confirm> Saya memastikan gambar pilihan aman ditampilkan ke publik (fiktif atau disamarkan).</label><div class="example-library-footer"><span data-library-selected>Belum ada gambar dipilih.</span><button type="button" data-library-apply disabled>Gunakan gambar</button></div></dialog>';
const rowScript=`(()=>{const list=document.querySelector("[data-rows]"),tpl=document.querySelector("template[data-row]");if(!list||!tpl)return;document.querySelector("[data-add]")?.addEventListener("click",()=>{if(list.children.length>=24)return;const clone=tpl.content.cloneNode(true);list.append(clone);renumber()});list.addEventListener("click",e=>{const btn=e.target.closest("[data-remove]");if(btn){btn.closest(".item").remove();renumber()}});function renumber(){Array.from(list.children).forEach((row,i)=>{for(const el of row.querySelectorAll("[data-key]"))el.name="row"+i+"_"+el.dataset.key});document.querySelector("[name=rowCount]").value=list.children.length}renumber()})();`;
const exampleEditor=(d,isDefault=false)=>{
 const ref=exampleRef(d?.exampleImage)?d.exampleImage:"";
 return '<div class="reg-example" data-example-editor><h3>Gambar contoh dokumen (opsional)</h3>'+hidden("exampleImage",ref)+hidden("exampleConfirmed","")+
 '<img class="example-thumb" data-example-thumb '+(ref?'src="'+esc(examplePreviewUrl(ref))+'"':'hidden')+' alt="Pratinjau gambar contoh">'+
 '<p class="example-note" data-example-default'+(ref?' hidden':'')+'>'+(isDefault?"Menggunakan ilustrasi otomatis.":"Mengikuti contoh default jenis dokumen jika tersedia, atau ilustrasi otomatis.")+'</p>'+
 '<label>Pilih gambar contoh baru<input type="file" data-example-file accept="image/jpeg,image/png,image/webp"></label>'+
 '<p class="example-note">JPG, PNG, WebP. Gambar diperkecil otomatis (maksimal 1 MB tersimpan). Gunakan gambar fiktif atau sudah disamarkan, tanpa NIK, wajah, tanda tangan, nama, alamat atau data pribadi asli.</p>'+
 '<label class="check"><input type="checkbox" data-example-confirm> Saya memastikan gambar ini aman untuk ditampilkan ke publik.</label>'+
 '<div class="example-controls"><button type="button" class="ss-secondary" data-example-upload>Unggah gambar contoh</button><button type="button" class="ss-secondary" data-example-library>Pilih dari Pustaka Media</button><button type="button" class="ss-secondary" data-example-reset>'+(isDefault?"Gunakan ilustrasi bawaan":"Gunakan contoh default / ilustrasi bawaan")+'</button></div>'+
 '<p class="example-status" data-example-status role="status" aria-live="polite"></p></div>';
};
const exampleScript=String.raw`(()=>{
 const list=document.querySelector("[data-rows]"),form=list?.closest("form"),dialog=document.querySelector("[data-example-dialog]");if(!form||!dialog)return;let pending=0;
 let libraryItems=null,targetBox=null,chosen=null,limit=48,loading=false;
 const grid=dialog.querySelector("[data-library-grid]"),search=dialog.querySelector("[data-library-search]"),source=dialog.querySelector("[data-library-source]"),note=dialog.querySelector("[data-library-status]"),selected=dialog.querySelector("[data-library-selected]"),apply=dialog.querySelector("[data-library-apply]"),safe=dialog.querySelector("[data-library-confirm]"),more=dialog.querySelector("[data-library-more]");
 const sourceNames={example:"Contoh dokumen",cms:"Pustaka media terbit",legacy:"Media arsip migrasi"};
 function updateApply(){selected.textContent=chosen?chosen.label:"Belum ada gambar dipilih.";apply.disabled=!chosen||!safe.checked;}
 function renderLibrary(){if(!libraryItems)return;const term=search.value.trim().toLowerCase(),matches=libraryItems.filter(i=>(!source.value||i.kind===source.value)&&(!term||i.label.toLowerCase().includes(term)||i.ref.toLowerCase().includes(term)));grid.replaceChildren();
  for(const item of matches.slice(0,limit)){const card=document.createElement("button");card.type="button";card.className="example-library-card";card.dataset.libraryRef=item.ref;card.setAttribute("aria-pressed",String(chosen?.ref===item.ref));const img=document.createElement("img");img.src=item.preview;img.alt="";img.loading="lazy";img.decoding="async";const title=document.createElement("strong");title.textContent=item.label;const detail=document.createElement("small");detail.textContent=(sourceNames[item.kind]||"Gambar")+" · "+Math.ceil(item.bytes/1024)+" KB";card.append(img,title,detail);grid.append(card)}
  note.textContent=matches.length?matches.length+" gambar tersedia":term||source.value?"Tidak ada gambar yang cocok.":"Belum ada gambar contoh atau media terbit.";more.hidden=matches.length<=limit;
 }
 async function openLibrary(box){targetBox=box;chosen=null;limit=48;search.value="";source.value="";safe.checked=false;updateApply();dialog.showModal();if(libraryItems){renderLibrary();return}grid.replaceChildren();more.hidden=true;note.textContent="Memuat Pustaka Media…";loading=true;
  try{const r=await fetch("/admin/registration-editor/example-library",{credentials:"same-origin"}),data=await r.json();if(!r.ok||!Array.isArray(data.items))throw Error(data.error||"Pustaka media gagal dimuat.");libraryItems=data.items;if(dialog.open)renderLibrary()}catch(e){note.textContent=e.message||"Pustaka media gagal dimuat. Tutup kemudian coba lagi."}finally{loading=false}
 }
 search.addEventListener("input",()=>{limit=48;renderLibrary()});source.addEventListener("change",()=>{limit=48;renderLibrary()});
 more.addEventListener("click",()=>{limit+=48;renderLibrary()});safe.addEventListener("change",updateApply);
 grid.addEventListener("click",e=>{const card=e.target.closest("[data-library-ref]");if(!card||!libraryItems)return;chosen=libraryItems.find(i=>i.ref===card.dataset.libraryRef)||null;for(const other of grid.querySelectorAll("[data-library-ref]"))other.setAttribute("aria-pressed",String(other===card));updateApply()});
 dialog.querySelector("[data-library-close]").addEventListener("click",()=>dialog.close());dialog.addEventListener("close",()=>{targetBox=null;chosen=null;safe.checked=false});
 apply.addEventListener("click",()=>{if(!chosen||!safe.checked||!targetBox?.isConnected)return;const box=targetBox;show(box,chosen.ref,chosen.preview);box.querySelector('input[data-key="exampleConfirmed"]').value="yes";box.querySelector("[data-example-file]").value="";box.querySelector("[data-example-confirm]").checked=false;status(box,"Gambar dari Pustaka Media dipilih. Simpan draf atau publikasikan agar digunakan.");dialog.close()});
 function previewError(img){if(img.hasAttribute("data-example-thumb")&&img.getAttribute("src"))status(img.closest("[data-example-editor]"),"Gambar saat ini tidak tersedia atau sudah privat. Pilih gambar lain atau gunakan ilustrasi bawaan.",true)}
 list.addEventListener("error",e=>{if(e.target instanceof HTMLImageElement)previewError(e.target)},true);for(const img of list.querySelectorAll("[data-example-thumb][src]"))if(img.complete&&!img.naturalWidth)previewError(img);
 const status=(box,message,error=false)=>{const label=box.querySelector("[data-example-status]");label.textContent=message;label.classList.toggle("error",error)};
 function show(box,ref,src){box.querySelector('input[data-key="exampleConfirmed"]').value="";box.querySelector('input[data-key="exampleImage"]').value=ref;const img=box.querySelector("[data-example-thumb]");img.hidden=!ref;if(ref)img.src=src;else img.removeAttribute("src");box.querySelector("[data-example-default]").hidden=!!ref}
 async function prepare(file){if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Pilih JPG, PNG, atau WebP.");if(file.size>8*1048576)throw Error("Ukuran gambar sumber maksimal 8 MB.");
  // Render the image into a fresh JPEG: strips original EXIF/GPS and other metadata.
  let image;try{image=await createImageBitmap(file)}catch{throw Error("Gambar tidak dapat dibuka.")}try{
   if(!image.width||!image.height||image.width*image.height>40000000)throw Error("Resolusi gambar terlalu besar.");
   const scale=Math.min(1,1600/Math.max(image.width,image.height)),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));const ctx=canvas.getContext("2d");if(!ctx)throw Error("Pratinjau gambar tidak didukung.");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
   for(const quality of [.92,.82,.70,.55]){const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));if(blob&&blob.size<=1048576)return blob}throw Error("Gambar masih terlalu besar; gunakan ukuran lebih kecil.");
  }finally{image.close()}}
 list.addEventListener("click",async e=>{
  const button=e.target.closest("[data-example-upload],[data-example-reset],[data-example-library]");if(!button)return;const box=button.closest("[data-example-editor]"),input=box.querySelector("[data-example-file]"),confirm=box.querySelector("[data-example-confirm]");
  if(button.hasAttribute("data-example-library")){if(!loading)openLibrary(box);return}
  if(button.hasAttribute("data-example-reset")){show(box,"","");input.value="";confirm.checked=false;status(box,"Contoh default / ilustrasi dipilih. Simpan draf lalu publikasikan untuk menerapkan.");return}
  if(!input.files[0]){status(box,"Pilih gambar terlebih dahulu.",true);return}
  if(!confirm.checked){status(box,"Centang konfirmasi bahwa gambar aman dipublikasikan.",true);return}
  const controls=[...box.querySelectorAll("button,input"),button.closest(".item").querySelector("[data-remove]")].filter(el=>el&&el.type!=="hidden");controls.forEach(el=>el.disabled=true);pending++;status(box,"Menyiapkan dan mengunggah gambar…");
  try{const blob=await prepare(input.files[0]);const response=await fetch("/admin/registration-editor/example-upload",{method:"POST",headers:{"Content-Type":"image/jpeg","X-Example-Public":"yes"},body:blob});const data=await response.json();if(!response.ok||!data.ref||!data.preview)throw Error(data.error||"Unggahan gagal.");show(box,data.ref,data.preview);libraryItems=null;input.value="";confirm.checked=false;status(box,"Gambar berhasil diunggah. Simpan draf atau publikasikan agar digunakan.");}
  catch(err){status(box,err.message||"Unggahan gagal.",true)}finally{pending--;controls.forEach(el=>el.disabled=false)}
 });
 form.addEventListener("submit",e=>{if(pending){e.preventDefault();return}const unfinished=[...list.querySelectorAll("[data-example-file]")].find(input=>input.files.length);if(unfinished){e.preventDefault();const box=unfinished.closest("[data-example-editor]");status(box,"Unggah gambar yang dipilih atau gunakan ilustrasi bawaan sebelum menyimpan.",true);unfinished.focus()}});
})();`;
const docRow=d=>'<div class="item">'+hidden("id",d?.id||"")+'<div class="edit-grid">'+input("label","Nama dokumen",d?.label||"","text",200)+select("group","Kelompok",[["basic","Dokumen dasar"],["evidence","Portofolio"]],d?.group||"basic")+select("format","Format berkas",[["document","PDF, JPG, PNG"],["image","JPG, PNG"]],d?.format||"document")+select("exampleType","Jenis contoh visual",exampleTypes,d?.exampleType||"auto")+'</div>'+area("guidance","Petunjuk unggahan (opsional, kosongkan untuk panduan otomatis)",d?.guidance||"",500)+exampleEditor(d)+flags("required","Wajib diunggah",d?.required!==false)+flags("companyOnly","Hanya utusan perusahaan",!!d?.companyOnly)+'<button type="button" class="ss-danger" data-remove>Hapus dokumen</button></div>';
const extraRow=f=>'<div class="item">'+hidden("id",f?.id||"")+'<div class="edit-grid">'+input("label","Label kolom",f?.label||"","text",100)+select("type","Jenis",[["text","Jawaban singkat"],["textarea","Paragraf"],["number","Angka"],["date","Tanggal"],["select","Pilihan"]],f?.type||"text")+'</div>'+area("options","Pilihan (satu per baris, khusus jenis Pilihan)",f?.options?.join("\n")||"",1800)+flags("required","Wajib diisi",!!f?.required)+'<button type="button" class="ss-danger" data-remove>Hapus kolom</button></div>';
const k3Row=f=>'<div class="item">'+hidden("id",f?.id||"")+'<div class="edit-grid">'+input("label","Label kolom",f?.label||"","text",100)+select("group","Bagian formulir",k3Groups,f?.group||"personal")+select("type","Jenis",[["text","Jawaban singkat"],["textarea","Paragraf"],["number","Angka"],["date","Tanggal"],["select","Pilihan"],["tel","Nomor HP"]],f?.type||"text")+'</div>'+area("options","Pilihan (satu per baris)",f?.options?.join("\n")||"",1800)+flags("required","Wajib diisi",!!f?.required)+'<button type="button" class="ss-danger" data-remove>Hapus kolom</button></div>';
const keyRows=markup=>markup.replace(/ name="([^"]+)"/g,' data-key="$1"');
function rowsMarkup(items,row,add){return hidden("rowCount",items.length)+'<div data-rows>'+items.map((item,i)=>keyRows(row(item)).replace(/data-key="([^"]+)"/g,'data-key="$1" name="row'+i+'_$1"')).join("")+'</div><template data-row>'+keyRows(row(null))+'</template><button type="button" class="ss-secondary" data-add>'+esc(add)+'</button>'}
function links(tab){return '<div class="reg-tabs">'+nav.map(([id,label])=>'<a '+(id===tab?'aria-current="page" ':'')+'href="'+base+'/'+id+'">'+esc(label)+'</a>').join("")+'</div>'}

const liveCSS=`
.reg-visual-layout{display:grid;grid-template-columns:minmax(300px,1fr) minmax(0,1.1fr);gap:16px;align-items:start}.reg-visual-layout>*{min-width:0}.reg-visual-layout .reg-preview{position:sticky;top:75px;margin:0;background:white;border:1px solid #dce4ee;border-radius:12px;overflow:hidden}.reg-preview-head{display:flex;flex-direction:column;gap:8px;padding:13px;border-bottom:1px solid #dce4ee}.reg-preview-head h2{margin:0;font-size:17px}.reg-preview-head label{font-size:13px}.reg-preview-head select{font-size:13px}.reg-preview-status{font-size:12px;color:#64748b;margin:0}.reg-preview-stage{background:#eaf0f6;padding:8px;overflow:auto;height:min(70vh,780px);display:flex;justify-content:center}.reg-preview-stage iframe{width:100%;height:100%;border:0;background:white;display:block}.reg-preview-stage[data-device=phone] iframe{max-width:390px}.reg-editor-form .edit-actions{position:sticky;bottom:0;padding:12px;background:#fff;border:1px solid #dce4ee;border-radius:8px;z-index:2}.reg-preview-devices{display:flex;gap:6px;flex-wrap:wrap}.reg-preview-devices button{font-size:12px;padding:7px 10px}.reg-preview-devices button[aria-pressed=true]{background:#215dc2!important;color:white!important}@media(max-width:1080px){.reg-visual-layout{grid-template-columns:1fr}.reg-visual-layout .reg-preview{position:static;grid-row:1}.reg-preview-stage{height:480px}.reg-editor-form .edit-actions{position:static}}
`;
const liveScript=String.raw`
(()=>{
 const form=document.querySelector('.reg-editor-form'),frame=document.querySelector('#reg-live-preview'),status=document.querySelector('#reg-live-status'),program=document.querySelector('#reg-preview-program'),stage=document.querySelector('.reg-preview-stage');if(!form||!frame)return;
 let timer,controller;
 const schedule=()=>{clearTimeout(timer);controller?.abort();timer=setTimeout(update,700)};
 async function update(){const data=new URLSearchParams(new FormData(form));data.set('operation','preview');if(program)data.set('previewProgram',program.value);controller?.abort();const c=new AbortController();controller=c;status.textContent='Memperbarui pratinjau…';
 try{const r=await fetch(form.action,{method:'POST',credentials:'same-origin',body:data,signal:c.signal,redirect:'error'});if(!r.ok)throw Error(await r.text());const html=await r.text();if(c!==controller)return;frame.srcdoc=html;status.textContent='Pratinjau langsung · belum terbit';}catch(e){if(e.name!=='AbortError')status.textContent='Pratinjau belum tersedia. Periksa isian yang wajib.'}}
 form.addEventListener('input',schedule);form.addEventListener('change',schedule);program?.addEventListener('change',schedule);
 const rows=form.querySelector('[data-rows]');if(rows)new MutationObserver(records=>{if(records.some(r=>r.type==='attributes'||r.target===rows))schedule()}).observe(rows,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
 for(const b of document.querySelectorAll('[data-reg-device]'))b.addEventListener('click',()=>{stage.dataset.device=b.dataset.regDevice;for(const x of document.querySelectorAll('[data-reg-device]'))x.setAttribute('aria-pressed',String(x===b))});
 form.addEventListener('submit',()=>{clearTimeout(timer);controller?.abort()});update();
})();
`;
function show(tab,state,user,url,message="",status=200){
 const c=state.draft,p=c.page,route=base+"/"+tab,can=has(user,"registration.write"),program=url.searchParams.get("program"),selected=c.programs.find(x=>x.id===program),isNew=program==="new",title=nav.find(([id])=>id===tab)?.[1]||"Pendaftaran";
 const previewHref=base+"/preview"+(tab==="k3-fields"?"?program="+encodeURIComponent("Ahli K3 Umum"):selected?"?program="+encodeURIComponent(selected.id):"");
 let fields="",script="";
 if(tab==="page")fields='<section><h2>Isi & tampilan</h2>'+input("brand","Nama penyelenggara",p.brand)+input("title","Judul halaman",p.title)+area("intro","Deskripsi pembuka",p.intro,500)+input("button","Tulisan tombol kirim",p.button)+area("consent","Pernyataan persetujuan peserta",p.consent)+
 '<div class="edit-grid">'+input("headerColor","Warna panel judul pendaftaran",p.headerColor,"color")+input("accentColor","Warna tombol",p.accentColor,"color")+input("background","Warna latar",p.background,"color")+'</div></section>';
 if(tab==="programs"){
  fields='<section><h2>Daftar program</h2><div class="program-list">'+c.programs.map(x=>'<a href="'+route+'?program='+encodeURIComponent(x.id)+'"><strong>'+esc(x.name)+'</strong><br><small>'+esc(x.scheme)+' · '+(x.active?"Tampil":"Disembunyikan")+'</small></a>').join("")+'</div><p><a class="btn ss-secondary" href="'+route+'?program=new">+ Tambah program</a></p></section>';
  if(selected||isNew){
   const x=selected||{id:"new",name:"",scheme:"Skema BNSP",active:true,code:"",eligibility:[],warning:"",documents:[]};
   fields+='<section><h2>'+esc(isNew?"Program baru":x.name)+'</h2>'+hidden("programId",x.id)+'<div class="edit-grid">'+input("name","Nama program",x.name,"text",100)+input("scheme","Nama skema",x.scheme,"text",80)+'</div><label>Kode program (opsional)<input name="code" maxlength="20" value="'+esc(x.code)+'"></label>'+flags("active","Tampilkan di halaman pendaftaran",x.active)+area("eligibility","Persyaratan peserta (satu per baris)",x.eligibility.join("\n"),13500)+area("warning","Catatan atau peringatan",x.warning,500)+flags("alternative","Persyaratan berupa pilihan alternatif",x.alternative)+flags("requiresSubordinates","Minta jumlah bawahan",x.requiresSubordinates)+flags("requiresCompanyChoice","Minta kategori peserta/utusan perusahaan",x.requiresCompanyChoice)+'</section><section><h2>Dokumen unggahan</h2><p>Dokumen wajib/opsional dan format berkas berlaku juga pada validasi server. Atur jenis contoh, gambar dan petunjuk unggahan per dokumen. Gunakan kembali gambar contoh atau Pustaka Media terbit tanpa mengunggah ulang. Gambar contoh baru bersifat privat sampai draf diterbitkan.</p>'+rowsMarkup(x.documents,docRow,"+ Tambah dokumen")+'</section>';script=rowScript+exampleScript;
  }
 }
 if(tab==="examples"){
  fields='<section><h2>Gambar contoh default per jenis dokumen</h2><p>Pilih satu contoh untuk setiap jenis dokumen. Semua program yang tidak memiliki gambar khusus akan menggunakannya. Gambar khusus program tetap memiliki prioritas.</p><div data-rows>'+exampleTypes.filter(([type])=>type!=="auto").map(([type,label],i)=>'<div class="item"><h2>'+esc(label)+'</h2>'+keyRows(exampleEditor({exampleImage:c.exampleDefaults?.[type]},true)).replace(/data-key="([^"]+)"/g,'data-key="$1" name="row'+i+'_$1"')+'</div>').join("")+'</div></section>';script=exampleScript;
 }
 if(tab==="fields"){fields='<section><h2>Label identitas standar</h2><p>Kolom pokok identitas dan pemeriksaan keamanan tetap wajib untuk validitas pendaftaran.</p><div class="edit-grid">'+Object.entries(coreLabels).map(([k,label])=>input(k,label,c.labels[k],"text",90)).join("")+'</div></section><section><h2>Kolom tambahan</h2>'+rowsMarkup(c.extra,extraRow,"+ Tambah kolom")+'</section>';script=rowScript}
 if(tab==="k3-fields"){fields='<section><h2>Kolom khusus Ahli K3 Umum</h2><p>Atur data pribadi, pendidikan, pekerjaan dan pelatihan. Kolom ini hanya berlaku untuk Ahli K3 Umum. Dokumen, contoh file, dan persyaratan tetap dikelola pada menu Program &amp; persyaratan.</p>'+rowsMarkup(c.k3Fields,k3Row,"+ Tambah kolom K3")+'</section>';script=rowScript}
 if(tab==="email")fields='<section><h2>Email notifikasi admin</h2>'+input("adminEmail","Email penerima (harus terverifikasi di Cloudflare)",c.mail.adminEmail,"email",254)+flags("adminEnabled","Kirim notifikasi saat ada pendaftar",c.mail.adminEnabled)+flags("participantEnabled","Kirim email konfirmasi peserta (jika relay Gmail telah aktif)",c.mail.participantEnabled)+'<p class="muted">Pengaturan tidak mengubah email forwarding domain. Pengiriman peserta menggunakan relay yang dikonfigurasi pengelola. Alamat baru harus diverifikasi sebelum digunakan.</p></section>';
 const editable=tab!=="programs"||selected||isNew;
 const visual=Boolean(can&&editable&&tab!=="email");
 const previewProgram=tab==="k3-fields"?"Ahli K3 Umum":selected?.id||c.programs.find(p=>p.active)?.id||"";
 const previewPanel=visual?'<aside class="reg-preview"><div class="reg-preview-head"><h2>Pratinjau langsung</h2>'+((tab==="programs"||tab==="k3-fields")?"":'<label>Program yang ditampilkan<select id="reg-preview-program">'+c.programs.filter(x=>x.active).map(x=>'<option value="'+esc(x.id)+'"'+(x.id===previewProgram?" selected":"")+'>'+esc(x.name)+'</option>').join("")+'</select></label>')+'<div class="reg-preview-devices"><button type="button" class="ss-secondary" data-reg-device="desktop" aria-pressed="true">Desktop</button><button type="button" class="ss-secondary" data-reg-device="phone" aria-pressed="false">Ponsel</button></div><p id="reg-live-status" class="reg-preview-status" role="status">Memuat pratinjau…</p></div><div class="reg-preview-stage"><iframe id="reg-live-preview" title="Pratinjau formulir pendaftaran" sandbox="allow-same-origin" referrerpolicy="no-referrer"></iframe></div></aside>':"";
 const actions=can&&editable?'<div class="edit-actions"><button name="operation" value="save">Simpan draf</button><button name="operation" value="publish" type="submit">Simpan & publikasikan semua draf</button><a class="btn ss-secondary" href="'+previewHref+'" target="_blank" rel="noopener">Pratinjau draf tersimpan</a></div>':"";
 const statusText=state.revision===state.publishedRevision?"Tidak ada draf yang belum diterbitkan.":"Ada perubahan draf yang belum diterbitkan.";
 const publish=can&&state.revision!==state.publishedRevision?'<form action="'+base+'/publish-all" method="post">'+hidden("revision",state.revision)+'<button>Publikasikan semua draf tersimpan</button></form>':"";
 const body='<div class="reg-edit"><h1>'+esc(title)+'</h1>'+links(tab)+'<p class="draft-status">'+esc(statusText)+' Perubahan draf tidak memengaruhi peserta sampai dipublikasikan.</p>'+(message?'<p class="'+(status>=400?"error":"success")+'" role="status">'+esc(message)+'</p>':"")+(visual?'<div class="reg-visual-layout">':'')+'<form class="reg-editor-form" method="post" action="'+route+'">'+hidden("revision",state.revision)+fields+actions+'</form>'+previewPanel+(visual?'</div>':'')+'<div class="edit-actions">'+publish+'<a href="'+previewHref+'" target="_blank" rel="noopener">Pratinjau draf</a><a href="/pendaftaran" target="_blank" rel="noopener">Halaman publik</a></div>'+((tab==="examples"||tab==="programs"&&(selected||isNew))?libraryDialog:"")+'</div>';
 return adminShell(body,{title,active:"registration-"+tab,css:css+libraryCSS+liveCSS,script:script+(visual?liveScript:''),preview:visual,status});
}
function readRows(form,type,previous=[]){
 const n=Number(form.get("rowCount"));if(!Number.isInteger(n)||n<0||n>(type==="doc"||type==="k3"?24:12))throw Error("Jumlah kolom melebihi batas.");
 return Array.from({length:n},(_,i)=>{const key="row"+i+"_",g=k=>String(form.get(key+k)||""),b=k=>form.get(key+k)==="1";
 const before=previous.find(d=>d.id===g("id"))?.exampleImage||"",ref=form.has(key+"exampleImage")?g("exampleImage"):before;
 if(type==="doc"&&ref!==before&&parseExampleRef(ref)?.source==="legacy"&&g("exampleConfirmed")!=="yes")throw Error("Konfirmasi bahwa gambar arsip aman dipublikasikan diperlukan.");
 return type==="doc"?{id:g("id")||randomId("doc"),label:g("label"),group:g("group"),format:g("format"),exampleType:g("exampleType")||"auto",guidance:g("guidance"),exampleImage:ref,required:b("required"),companyOnly:b("companyOnly")}:{id:g("id")||randomId(type==="k3"?"k3":"extra"),...(type==="k3"?{group:g("group")} : {}),label:g("label"),type:g("type"),options:g("options").split(/\r?\n/).map(x=>x.trim()).filter(Boolean),required:b("required")};});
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
  if(tab==="examples"){
   c.exampleDefaults={...c.exampleDefaults};
   for(const [i,type] of exampleKinds.entries()){
    if(!form.has("row"+i+"_exampleImage"))throw Error("Lengkapi pengaturan contoh default.");
    const ref=g("row"+i+"_exampleImage"),before=c.exampleDefaults[type]||"";
    if(ref!==before&&parseExampleRef(ref)?.source==="legacy"&&g("row"+i+"_exampleConfirmed")!=="yes")throw Error("Konfirmasi bahwa gambar arsip aman dipublikasikan diperlukan.");
    if(ref)c.exampleDefaults[type]=ref;else delete c.exampleDefaults[type];
   }
  }
  if(tab==="fields"){for(const key of Object.keys(coreLabels))c.labels[key]=g(key);c.extra=readRows(form,"extra")}
  if(tab==="k3-fields"){c.k3Fields=readRows(form,"k3");selected="Ahli K3 Umum";}
  if(tab==="email")c.mail={adminEmail:g("adminEmail"),adminEnabled:b("adminEnabled"),participantEnabled:b("participantEnabled")};
  if(tab==="programs"){
   const id=g("programId"),i=c.programs.findIndex(p=>p.id===id);
   if(id!=="new"&&i<0)throw Error("Program tidak ditemukan.");
   const p={id:id==="new"?randomId("custom-"):id,name:g("name"),scheme:g("scheme"),code:g("code"),active:b("active"),eligibility:g("eligibility").split(/\r?\n/).map(s=>s.trim()).filter(Boolean),warning:g("warning"),alternative:b("alternative"),requiresSubordinates:b("requiresSubordinates"),requiresCompanyChoice:b("requiresCompanyChoice"),documents:readRows(form,"doc",c.programs[i]?.documents||[])};
   selected=p.id;if(i<0)c.programs.push(p);else c.programs[i]=p;
  }
  const validated=validateContent(c);await verifyExampleReferences(env,validated,state.draft,user);
  if(g("operation")==="preview"){
   if(!["page","fields","programs","examples","k3-fields"].includes(tab))return new Response("Pratinjau tidak tersedia.",{status:400});
   const requested=selected||g("previewProgram"),program=validated.programs.find(x=>x.id===requested&&x.active)?.id||validated.programs.find(x=>x.active)?.id||"";
   return renderPreview(validated,state.revision,program);
  }
  const value=JSON.stringify(validated),publish=tab==="publish-all"||g("operation")==="publish",now=Date.now(),rev=state.revision+1;
  const sql=publish?"UPDATE registration_content SET draft_json=?,published_json=?,revision=?,published_revision=?,updated_at=?,updated_by=? WHERE singleton=1 AND revision=?":"UPDATE registration_content SET draft_json=?,revision=?,updated_at=?,updated_by=? WHERE singleton=1 AND revision=?";
  const params=publish?[value,value,rev,rev,now,user.email,state.revision]:[value,rev,now,user.email,state.revision];
  const result=await env.DB.prepare(sql).bind(...params).run();if(result.meta.changes!==1)throw Error("Draf berubah. Muat ulang.");
  // New programs begin closed; previously published statuses are not overwritten.
  return new Response(null,{status:303,headers:{Location:base+"/"+(tab==="publish-all"?"page":tab)+(selected?"?program="+encodeURIComponent(selected):""),"Cache-Control":"no-store"}});
 }catch(e){if(form?.get("operation")==="preview")return new Response(e instanceof Error?e.message:"Pratinjau tidak tersedia.",{status:400,headers:{"Cache-Control":"no-store"}});return show(tab==="publish-all"?"page":tab,state,user,url,e instanceof Error?e.message:"Perubahan tidak tersimpan.",400)}
}
