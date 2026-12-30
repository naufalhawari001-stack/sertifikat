import { trainingSchemes, basicDocuments, relevantEvidence, getUploadRequirements } from "../../lib/training-registration.ts";
import {defaultContent,getProgram,readExtra} from "./content.mjs";
export const POP = "Pengawas Operasional Pertama (POP)";
export const MAX_FILE = 3 * 1024 * 1024;
export const MAX_TOTAL = 20 * 1024 * 1024;
export const MAX_BODY = MAX_TOTAL + 128 * 1024;
export { trainingSchemes, basicDocuments, relevantEvidence };
export function requirements(program,company=false,content=defaultContent()) {
  const p=getProgram(content,program);
  return p ? {scheme:p.scheme,programName:p.name,docs:p.documents.filter(d=>!d.companyOnly||company),requiresSubordinates:p.requiresSubordinates,requiresCompanyChoice:p.requiresCompanyChoice} : null;
}
export function identity(form,content=defaultContent()) {
  const val=(k,max)=>{const items=form.getAll(k);if(items.length!==1||typeof items[0]!=="string")throw Error("Data tidak lengkap.");const s=items[0].trim();if(!s||s.length>max)throw Error("Periksa data identitas.");return s;};
  const p={program:val("program",100),nama:val("nama",150),nik:val("nik",16),tempatLahir:val("tempatLahir",100),tanggalLahir:val("tanggalLahir",10),email:val("email",254),nomorWa:val("nomorWa",16),jumlahBawahan:0};
  let req=requirements(p.program,false,content);
  if(!req)throw Error("Program pendaftaran tidak valid.");
  if(req.requiresCompanyChoice){
    const category=val("utusanPerusahaan",3);
    if(category!=="yes"&&category!=="no")throw Error("Pilih kategori peserta Ahli K3 Umum.");
    if(val("k3Eligibility",3)!=="yes")throw Error("Konfirmasi persyaratan pendidikan dan kemampuan komputer.");
    req=requirements(p.program,category==="yes",content);
  }
  // POU dan Ahli K3 Umum tidak mewajibkan SK jabatan atau jumlah bawahan. Simpan 0 bila tidak diisi, tanpa mengubah data lama.
  const jumlah=(!req.requiresSubordinates&&form.getAll("jumlahBawahan").length===0)?0:Number(val("jumlahBawahan",7));
  p.jumlahBawahan=jumlah;
  const date=new Date(p.tanggalLahir+"T00:00:00Z");
  if(!req||!/^\d{16}$/.test(p.nik)||!/^\d{4}-\d{2}-\d{2}$/.test(p.tanggalLahir)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==p.tanggalLahir||date.getTime()>Date.now()||! /^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(p.email)||!/^\+?\d{8,15}$/.test(p.nomorWa)||!Number.isInteger(p.jumlahBawahan)||p.jumlahBawahan<(req.requiresSubordinates?1:0)||p.jumlahBawahan>1000000||form.getAll("consent").length!==1||form.get("consent")!=="yes")throw Error("Periksa kembali identitas dan persetujuan.");
  return {...p,...req,extra:readExtra(form,content,p.program)};
}
export function validSignature(bytes,mime,kind) {
  const same=(signature)=>bytes.length>=signature.length&&signature.every((b,i)=>bytes[i]===b);
  return (mime==="image/jpeg"&&same([255,216,255]))||(mime==="image/png"&&same([137,80,78,71,13,10,26,10]))||(kind!=="pasFoto"&&mime==="application/pdf"&&same([37,80,68,70,45]));
}
export async function validatedFiles(form,docs) {
  const accepted=new Set(docs.map(d=>d.id)); let total=0; const files=[];
  for(const [key,value] of form.entries())if(typeof value!=="string"&&!accepted.has(key))throw Error("Berkas tidak dikenali.");
  for(const doc of docs){
    const values=form.getAll(doc.id),f=values[0];
    if(doc.required===false&&(values.length===0||values.length===1&&typeof f!=="string"&&f.size===0))continue;
    if(values.length!==1||typeof f==="string"||!f||f.size<1||f.size>MAX_FILE)throw Error("Berkas wajib belum lengkap atau melebihi 3 MB: "+doc.label+".");
    total+=f.size;if(total>MAX_TOTAL)throw Error("Total berkas maksimal 20 MB.");
    const prefix=new Uint8Array(await f.slice(0,8).arrayBuffer());
    if(!validSignature(prefix,f.type,doc.format==="image"?"pasFoto":doc.id))throw Error("Format berkas tidak sesuai: "+doc.label+".");
    files.push({...doc,file:f,mime:f.type,size:f.size});
  }
  return {total,files};
}
export function esc(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
