"use client";

import { useEffect, useState } from "react";
import { trainingSchemes, getUploadRequirements, getProgramRequirements, K3_UMUM, k3ParticipantRequirements } from "~/lib/training-registration";

const registration = "https://solusi-sertifikat-registration.naufalhawari001.workers.dev/pendaftaran";
type Program = {id:string;name:string;scheme:string;code?:string;alternative?:boolean;eligibility:string[];warning:string;documents:{label:string;required:boolean;companyOnly:boolean}[];open:boolean};
type Page = {brand:string;title:string;intro:string;button:string;headerColor:string;accentColor:string;background:string};
type Content={page:Page;programs:Program[]};
const fallback:Content={page:{brand:"Solusi Sertifikasi Sulteng",title:"Pendaftaran Training dan Uji Kompetensi",intro:"Pilih skema dan siapkan berkas persyaratan pendaftaran Anda.",button:"Kirim Pendaftaran",headerColor:"#222244",accentColor:"#176b49",background:"#f5f7fa"},programs:trainingSchemes.flatMap(s=>s.courses.map(id=>{const upload=getUploadRequirements(id);return {id,name:id,scheme:s.name,code:getProgramRequirements(id)?.code,alternative:getProgramRequirements(id)?.alternativeEligibility,eligibility:[...(getProgramRequirements(id)?.eligibility||(id===K3_UMUM?k3ParticipantRequirements:[]))],warning:getProgramRequirements(id)?.warning||"",documents:[...(upload?.basic||[]),...(upload?.evidence||[])].map(d=>({label:d.label,required:d.required!==false,companyOnly:!!d.companyOnly})),open:false}}))};
const panel="rounded-lg border border-slate-200 bg-white p-5 shadow-sm md:p-7";
const safeColor=(v:string,f:string)=>/^#[0-9a-f]{6}$/i.test(v)?v:f;
export default function RegistrationForm({initialCourse}:{initialCourse:string}){
 const [course,setCourse]=useState(initialCourse),[content,setContent]=useState<Content>(fallback),[status,setStatus]=useState<"checking"|"ready"|"unknown">("checking");
 useEffect(()=>{
  let controller:AbortController|undefined;
  const initial=new URLSearchParams(window.location.search).get("program")||"";
  const refresh=()=>{
   controller?.abort();const current=new AbortController();controller=current;
   fetch("/_ss/registration-content",{credentials:"omit",cache:"no-store",signal:current.signal}).then(async r=>{
    if(!r.ok)throw Error();const data=await r.json() as Content;
    if(!data.page||!Array.isArray(data.programs))throw Error();
    if(current.signal.aborted)return;
    setContent(data);setCourse(old=>data.programs.some(p=>p.id===old)?old:data.programs.some(p=>p.id===initial)?initial:"");setStatus("ready");
   }).catch(()=>{if(!current.signal.aborted)setStatus("unknown")});
  };
  refresh();window.addEventListener("focus",refresh);
  return()=>{controller?.abort();window.removeEventListener("focus",refresh)};
 },[]);
 const p=content.page,program=content.programs.find(x=>x.id===course),schemes=Array.from(new Set(content.programs.map(x=>x.scheme)));
 const isOpen=status==="ready"&&(program?program.open:content.programs.some(x=>x.open));
 return <main className="min-h-screen pb-16" style={{background:safeColor(p.background,fallback.page.background)}}>
  <div className="px-4 py-12 text-white md:py-16" style={{background:safeColor(p.headerColor,fallback.page.headerColor)}}><div className="mx-auto max-w-4xl"><p className="mb-3 text-sm font-semibold text-[#4ade80]">{p.brand}</p><h1 className="text-2xl font-extrabold leading-tight md:text-4xl">{p.title}</h1><p className="mt-3 text-sm text-gray-200 md:text-base">{p.intro}</p></div></div>
  <div className="mx-auto max-w-4xl space-y-5 px-3 pt-6 sm:px-5 md:pt-8">
   <section className={panel}>
    <h2 className="text-lg font-extrabold text-[#222244]">Program pendaftaran</h2>
    <p role="status" className="my-4 rounded-md bg-slate-50 p-4 text-sm text-slate-800">{status==="checking"?"Memeriksa ketersediaan pendaftaran…":status==="unknown"?"Status belum tersedia. Buka formulir aman untuk melihat informasi terbaru.":isOpen?"Pendaftaran dibuka. Pilih program untuk melanjutkan.":"Pendaftaran sedang ditutup untuk program ini. Persyaratan tetap dapat dibaca."}</p>
    <form method="get" action={registration}>
     <label htmlFor="program" className="block text-sm font-semibold text-slate-800">Skema dan program</label>
     <select id="program" name="program" className="mt-2 block w-full rounded-md border border-slate-300 px-3 py-3 text-sm" value={course} onChange={e=>setCourse(e.target.value)} required><option value="">Pilih program</option>{schemes.map(s=><optgroup key={s} label={s}>{content.programs.filter(x=>x.scheme===s).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}</select>
     {status==="ready"&&<ul aria-label="Status setiap program" className="mt-4 grid gap-2 sm:grid-cols-2">{content.programs.map(x=><li key={x.id} className="flex items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2 text-xs"><span>{x.name}</span><span className={x.open?"shrink-0 rounded bg-emerald-100 px-2 py-1 font-semibold text-emerald-800":"shrink-0 rounded bg-slate-100 px-2 py-1 font-semibold text-slate-700"}>{x.open?"Dibuka":"Ditutup"}</span></li>)}</ul>}
     {program&&<section data-registration-requirements data-upload-count={program.documents.filter(d=>d.required&&!d.companyOnly).length} className="mt-6 overflow-hidden rounded-lg border border-slate-200"><div className="border-b border-slate-200 bg-slate-50 p-5"><h2 className="text-lg font-extrabold text-[#222244]">{program.code?"Persyaratan pendaftaran dan portofolio "+program.code:"Persyaratan peserta "+program.name}</h2><p className="mt-1 text-sm text-slate-600">{program.name}</p></div><div className="space-y-5 p-4 sm:p-6">{program.eligibility.length>0&&<><h3 className="font-bold">Persyaratan dasar</h3>{program.alternative&&<p className="rounded bg-slate-50 p-3 text-sm">Penuhi salah satu jalur persyaratan berikut:</p>}<ol className="list-decimal space-y-2 pl-6 text-sm">{program.eligibility.map((x,i)=><li key={i}>{x}</li>)}</ol></>}{program.documents.length>0&&<><h3 className="font-bold">Dokumen unggah</h3><ul className="list-disc space-y-2 pl-6 text-sm">{program.documents.map((d,i)=><li key={i}>{d.label}{!d.required?" (opsional)":""}{d.companyOnly?" — utusan perusahaan":""}</li>)}</ul></>}{program.warning&&<p className="rounded-md bg-amber-50 p-4 text-sm text-amber-900">{program.warning}</p>}<p className="text-sm text-slate-600">Siapkan {program.documents.filter(d=>d.required&&!d.companyOnly).length} berkas wajib{program.documents.some(d=>d.required&&d.companyOnly)?" (tambahan untuk utusan perusahaan)":""}. Maksimal 3 MB per berkas dan 20 MB seluruh dokumen. Formulir aman memvalidasi persyaratan terkini.</p></div></section>}
     <button type="submit" disabled={!course||status==="checking"||status==="ready"&&!isOpen} className="mt-5 rounded-md px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50" style={{background:safeColor(p.accentColor,fallback.page.accentColor)}}>{status==="ready"&&course&&!isOpen?"Pendaftaran ditutup":"Lanjut ke formulir aman"}</button>
    </form>
   </section>
  </div>
 </main>;
}
