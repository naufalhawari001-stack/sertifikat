import {trainingSchemes, programRequirements, getUploadRequirements, K3_UMUM, k3ParticipantRequirements, portfolioCode} from "../../lib/training-registration.ts";

export const coreLabels={nama:"Nama lengkap",nik:"NIK",tempatLahir:"Tempat lahir",tanggalLahir:"Tanggal lahir",email:"Email aktif",nomorWa:"Nomor HP/WA aktif",jumlahBawahan:"Jumlah bawahan sesuai SK jabatan"};
export const k3Groups=[["personal","Data pribadi"],["education","Data pendidikan"],["work","Data pekerjaan"],["training","Program pelatihan"]];
const k3Field=(id,label,type,group,required=false,options=[])=>({id:"k3"+id,label,type,group,required,options});
export const k3FieldDefaults=()=>[
 k3Field("Gender","Jenis kelamin","select","personal",true,["Laki-laki","Perempuan"]),
 k3Field("Blood","Golongan darah","select","personal",false,["A","B","AB","O"]),
 k3Field("DiplomaNo","Nomor ijazah terakhir","text","education"),
 k3Field("DiplomaDate","Tanggal ijazah terakhir","date","education"),
 k3Field("Shirt","Ukuran kemeja safety","select","personal",false,["S","M","L","XL","2XL","3XL","4XL"]),
 k3Field("Source","Sumber informasi","select","personal",false,["Website","Media sosial","Teman","Lainnya"]),
 k3Field("Referral","Referensi","text","personal"),
 k3Field("Education","Pendidikan terakhir (minimal D3)","select","education",true,["D3","D4","S1","S2","S3"]),
 k3Field("School","Nama perguruan tinggi / sekolah","text","education",true),
 k3Field("Major","Jurusan / peminatan","text","education"),
 k3Field("Company","Nama perusahaan","text","work"),
 k3Field("CompanyAddress","Alamat perusahaan","textarea","work"),
 k3Field("PIC","Nama PIC perusahaan","text","work"),
 k3Field("PICPhone","Nomor WhatsApp PIC perusahaan","tel","work"),
 k3Field("Location","Lokasi pelatihan yang diinginkan","text","training"),
 k3Field("TrainingDate","Tanggal pelatihan yang diinginkan","date","training"),
 k3Field("PaymentMethod","Pilihan metode pembayaran","select","training",false,["Transfer bank / QRIS / e-wallet","Tunai"]),
 k3Field("Deposit","Rencana uang muka (Rp)","number","training")
];
export const pageDefaults={brand:"Solusi Sertifikasi Sulteng",title:"Pendaftaran Training dan Uji Kompetensi",intro:"Pilih program dan siapkan berkas persyaratan pendaftaran Anda.",button:"Kirim Pendaftaran",headerColor:"#222244",accentColor:"#176b49",background:"#f5f7fa",consent:"Saya menyatakan data benar dan setuju data digunakan untuk proses pendaftaran, pemeriksaan berkas, dan komunikasi terkait program."};
export function defaultContent(){
 return {page:{...pageDefaults},exampleDefaults:{},labels:{...coreLabels},extra:[],k3Fields:k3FieldDefaults(),mail:{adminEmail:"naufalhawari001@gmail.com",adminEnabled:true,participantEnabled:true},programs:trainingSchemes.flatMap(s=>s.courses.map(id=>{
  const r=programRequirements[id],u=getUploadRequirements(id);
  return {id,name:id,scheme:s.name,active:true,code:r?.code||"",eligibility:r?.eligibility|| (id===K3_UMUM?k3ParticipantRequirements:[]),warning:r?.warning||"",alternative:!!r?.alternativeEligibility,requiresSubordinates:u.requiresSubordinates,requiresCompanyChoice:!!u.requiresCompanyChoice,
  documents:[...u.basic.map(d=>({...d,group:"basic",required:d.required!==false})),...u.evidence.map(d=>({...d,group:"evidence",required:true}))].map(d=>({...d,companyOnly:!!d.companyOnly,format:d.id==="pasFoto"?"image":"document",...(d.id==="paktaIntegritas"?{exampleType:"letter"}:{})}))};
 }))};
}
export const getProgram=(content,id)=>content.programs.find(p=>p.id===id&&p.active);
export const groups=content=>Array.from(new Set(content.programs.filter(p=>p.active).map(p=>p.scheme))).map(name=>({name,courses:content.programs.filter(p=>p.active&&p.scheme===name).map(p=>p.id)}));
// References are namespaced identifiers, not arbitrary URLs or R2 paths.
export function parseExampleRef(v){
 if(typeof v!=="string")return null;
 const uploaded=v.match(/^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.(jpg|png|webp)$/);
 if(uploaded)return {source:"example",id:uploaded[1],ext:uploaded[2]};
 const library=v.match(/^cms-([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.(jpg|png|webp|gif)$/);
 if(library)return {source:"cms",id:library[1],ext:library[2]};
 const migrated=v.match(/^legacy-([a-zA-Z0-9_.-]{1,200})\.(jpg|png|webp|gif|avif|bmp)$/);
 if(migrated)return {source:"legacy",id:migrated[1],ext:migrated[2]};
 return null;
}
export const exampleRef=v=>!!parseExampleRef(v);
export const exampleKinds=["identity","photo","certificate","letter","cv","report","chart","document"];
export function documentExampleType(d){
 if(exampleKinds.includes(d.exampleType))return d.exampleType;
 const name=d.id+" "+d.label;
 if(/\b(?:e-?ktp|ktp|kartu identitas|paspor|sim)\b/i.test(name))return "identity";
 if(/pas\s*foto|pasFoto/i.test(name))return "photo";
 if(/ijazah|sertifikat|\bskl\b/i.test(name))return "certificate";
 if(/struktur\s*organisasi|strukturOrganisasi/i.test(name))return "chart";
 if(/\bcv\b|curriculum|riwayat hidup/i.test(name))return "cv";
 if(/surat|paklaring|skJabatan|\bsk\b/i.test(name))return "letter";
 if(d.group==="evidence"||/laporan|job description/i.test(name))return "report";
 if(d.format==="image")return "photo";
 return "document";
}
export const effectiveExample=(d,defaults={})=>d.exampleImage||defaults?.[documentExampleType(d)]||"";

export const singleEmail=v=>typeof v==="string"&&v.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(v);
const str=(v,max,label,empty=false)=>{if(typeof v!=="string"||v.length>max||(!empty&&!v.trim())||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))throw Error("Periksa "+label+".");return v.trim()};
const bool=v=>v===true;
const color=v=>{if(typeof v!=="string"||!/^#[0-9a-f]{6}$/i.test(v))throw Error("Warna tidak valid.");return v};
const ids=new Set(["program","nama","nik","tempatLahir","tanggalLahir","email","nomorWa","jumlahBawahan","utusanPerusahaan","k3Eligibility","consent","requestId","contentRevision","cf-turnstile-response"]);
export function validateContent(input){
 const c=structuredClone(input),defaults=defaultContent();
 if(!c||!Array.isArray(c.programs)||c.programs.length<1||c.programs.length>30||!Array.isArray(c.extra)||c.extra.length>12)throw Error("Maksimal 30 program dan 12 kolom tambahan.");
 if(c.exampleDefaults!==undefined&&(!c.exampleDefaults||typeof c.exampleDefaults!=="object"||Array.isArray(c.exampleDefaults)))throw Error("Pengaturan contoh default tidak valid.");
 c.exampleDefaults=Object.fromEntries(Object.entries(c.exampleDefaults||{}).filter(([type,ref])=>{
  if(!exampleKinds.includes(type)||typeof ref!=="string"||ref&&!exampleRef(ref))throw Error("Referensi contoh default tidak valid.");
  return !!ref;
 }));
 for(const [k,v] of Object.entries(pageDefaults))c.page[k]=k.endsWith("Color")||k==="background"?color(c.page[k]):str(c.page[k],k==="consent"?600:k==="intro"?500:150,k);
 for(const k of Object.keys(coreLabels))c.labels[k]=str(c.labels[k],90,"label formulir");
 if(!singleEmail(c.mail.adminEmail))throw Error("Alamat email admin tidak valid.");
 c.mail={adminEmail:c.mail.adminEmail.trim().toLowerCase(),adminEnabled:bool(c.mail.adminEnabled),participantEnabled:bool(c.mail.participantEnabled)};
 const legacyK3=c.k3Fields===undefined;
 if(legacyK3)c.k3Fields=k3FieldDefaults();
 if(!Array.isArray(c.k3Fields)||c.k3Fields.length>24)throw Error("Maksimal 24 kolom Ahli K3 Umum.");
 const k3Ids=new Set();
 c.k3Fields=c.k3Fields.map(f=>{
  if(typeof f.id!=="string"||!/^k3[A-Za-z0-9]{1,38}$/.test(f.id)||k3Ids.has(f.id)||!["text","textarea","number","date","select","tel"].includes(f.type)||!k3Groups.some(([id])=>id===f.group))throw Error("Kolom Ahli K3 Umum tidak valid.");
  k3Ids.add(f.id);const options=f.type==="select"&&Array.isArray(f.options)&&f.options.length<=15?f.options.map(x=>str(x,100,"pilihan")):[];
  if(f.type==="select"&&(!options.length||new Set(options).size!==options.length))throw Error("Isi pilihan yang berbeda.");
  return {id:f.id,label:str(f.label,100,"label tambahan"),type:f.type,group:f.group,required:bool(f.required),options};
 });
 const programIds=new Set(),names=new Set();
 c.programs=c.programs.map(p=>{
  const id=str(p.id,100,"ID program");if(programIds.has(id)||(!defaults.programs.some(x=>x.id===id)&&!/^custom-[a-f0-9]{16}$/.test(id)))throw Error("ID program tidak valid.");programIds.add(id);
  const name=str(p.name,100,"nama program"),scheme=str(p.scheme,80,"skema");if(/[<>\r\n]/.test(name))throw Error("Nama program tidak valid.");if(p.active&&names.has(name.toLowerCase()))throw Error("Nama program aktif harus berbeda.");if(p.active)names.add(name.toLowerCase());
  if(!Array.isArray(p.eligibility)||p.eligibility.length>30||!Array.isArray(p.documents)||p.documents.length>24)throw Error("Maksimal 30 persyaratan dan 24 dokumen per program.");
  if(legacyK3&&id===K3_UMUM){
   p.eligibility=[...k3ParticipantRequirements];
   const official=getUploadRequirements(K3_UMUM).basic;
   const old=p.documents;
   p.documents=official.map(d=>({...old.find(x=>x.id===d.id),...d,group:"basic",format:d.id==="pasFoto"?"image":"document",required:d.required!==false,companyOnly:false,...(d.id==="paktaIntegritas"?{exampleType:"letter"}:{})}));
   p.documents.push(...old.filter(d=>d.id!=="suratSehat"&&!official.some(x=>x.id===d.id)));
  }
  const seen=new Set([...ids,...k3Ids]);
  const documents=p.documents.map(d=>{
   const id=str(d.id,40,"ID dokumen");if(!/^[A-Za-z][A-Za-z0-9]{0,39}$/.test(id)||seen.has(id)||id.startsWith("extra")||id.startsWith("k3"))throw Error("ID dokumen ganda atau tidak valid.");seen.add(id);
   if(!["basic","evidence"].includes(d.group)||!["image","document"].includes(d.format))throw Error("Jenis dokumen tidak valid.");
   const exampleType=d.exampleType||"auto";if(!["auto","identity","photo","certificate","letter","cv","report","chart","document"].includes(exampleType))throw Error("Jenis contoh dokumen tidak valid.");
   const guidance=str(d.guidance||"",500,"petunjuk unggahan",true);
   const exampleImage=d.exampleImage||"";if(exampleImage&&!exampleRef(exampleImage))throw Error("Referensi gambar contoh tidak valid.");
   return {id,...(exampleImage?{exampleImage}:{}),...(exampleType!=="auto"?{exampleType}:{}),...(guidance?{guidance}:{}),label:str(d.label,200,"nama dokumen"),group:d.group,format:id==="pasFoto"?"image":d.format,required:bool(d.required),companyOnly:bool(p.requiresCompanyChoice)&&bool(d.companyOnly)};
  });
  return {id,name,scheme,active:bool(p.active),code:str(p.code||"",20,"kode",true),eligibility:p.eligibility.map(v=>str(v,450,"persyaratan")),warning:str(p.warning||"",500,"catatan",true),alternative:bool(p.alternative),requiresSubordinates:bool(p.requiresSubordinates),requiresCompanyChoice:bool(p.requiresCompanyChoice),documents};
 });
 if(defaults.programs.some(p=>!programIds.has(p.id)))throw Error("Program lama tidak boleh dihapus; nonaktifkan bila tidak digunakan.");
 const extraIds=new Set();
 c.extra=c.extra.map(f=>{if(!/^extra[a-f0-9]{16}$/.test(f.id)||extraIds.has(f.id)||!["text","textarea","number","date","select"].includes(f.type))throw Error("Kolom tambahan tidak valid.");extraIds.add(f.id);const options=f.type==="select"?(Array.isArray(f.options)&&f.options.length<=15?f.options.map(x=>str(x,100,"pilihan")):[]):[];if(f.type==="select"&&(!options.length||new Set(options).size!==options.length))throw Error("Isi pilihan yang berbeda.");return {id:f.id,label:str(f.label,100,"label tambahan"),type:f.type,required:bool(f.required),options}});
 if(JSON.stringify(c).length>200000)throw Error("Konten terlalu besar.");
 return c;
}
export async function loadContent(db){
 const row=await db.prepare("SELECT * FROM registration_content WHERE singleton=1").first();
 if(!row)throw Error("Konfigurasi pendaftaran belum tersedia");
 const published=row.published_json?validateContent(JSON.parse(row.published_json)):defaultContent();
 return {published,draft:row.draft_json?validateContent(JSON.parse(row.draft_json)):published,revision:row.revision,publishedRevision:row.published_revision,updatedAt:row.updated_at,updatedBy:row.updated_by};
}
export function readExtra(form,content,program){
 const scoped=content.k3Fields||[];
 if(program!==K3_UMUM&&scoped.some(f=>form.has(f.id)))throw Error("Kolom Ahli K3 Umum tidak berlaku untuk program ini.");
 return [...content.extra,...(program===K3_UMUM?scoped:[])].map(f=>{
  const items=form.getAll(f.id);if(items.length>1||items.some(x=>typeof x!=="string"))throw Error("Kolom tambahan tidak valid.");
  const value=(items[0]||"").trim();if(!value&&!f.required)return null;
  if(!value||value.length>500||f.type==="select"&&!f.options.includes(value)||f.type==="number"&&!(f.id==="k3Deposit"?/^\d{1,12}$/:/^-?\d+(?:\.\d+)?$/).test(value)||f.type==="tel"&&!/^\+?\d{8,15}$/.test(value)||f.type==="date"&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))throw Error("Periksa "+f.label+".");
  return {id:f.id,label:f.label,value};
 }).filter(Boolean);
}
