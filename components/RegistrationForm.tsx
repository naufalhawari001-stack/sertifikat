"use client";

import { useEffect, useState } from "react";
import { basicDocuments, getProgramRequirements, getUploadRequirements, portfolioCode, trainingSchemes, K3_UMUM, k3ParticipantRequirements } from "~/lib/training-registration";

const registration = "https://solusi-sertifikat-registration.naufalhawari001.workers.dev/pendaftaran";
const panel = "rounded-lg border border-slate-200 bg-white p-5 shadow-sm md:p-7";

export default function RegistrationForm({ initialCourse }: { initialCourse: string }) {
  const [course, setCourse] = useState(initialCourse);
  const [availability, setAvailability] = useState<Record<string, boolean> | null>(null);
  const [statusState, setStatusState] = useState<"checking"|"ready"|"unknown">("checking");
  const status = statusState === "ready" ? ((course ? availability?.[course] === true : Object.values(availability || {}).some(Boolean)) ? "open" : "closed") : statusState;
  const requirements = getProgramRequirements(course);
  const upload = getUploadRequirements(course);
  const k3 = course === K3_UMUM;
  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get("program");
    if (selected && trainingSchemes.some(s => s.courses.includes(selected))) setCourse(selected);
  }, []);
  useEffect(() => {
    const names = trainingSchemes.flatMap(s => s.courses);
    if (window.location.hostname !== "www.solusi-sertifikat.com") {
      setAvailability(Object.fromEntries(names.map(name=>[name,false])));
      setStatusState("ready");
      return;
    }
    let controller: AbortController | undefined;
    const refresh = () => {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      setStatusState("checking");
      fetch("/_ss/registration-status", { signal: current.signal, credentials: "omit", cache: "no-store" })
        .then(async r => {
          if (!r.ok) throw Error();
          const data = await r.json();
          if (!data.programs || typeof data.programs !== "object") throw Error();
          if (current.signal.aborted) return;
          setAvailability(Object.fromEntries(names.map(name=>[name,data.programs[name] === true])));
          setStatusState("ready");
        }).catch(() => { if (!current.signal.aborted) setStatusState("unknown"); });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => { controller?.abort(); window.removeEventListener("focus", refresh); };
  }, [course]);
  return () => controller.abort();
  }, []);
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-3 pt-6 sm:px-5 md:pt-8">
      <section className={panel}>
        <h2 className="text-lg font-extrabold text-[#222244]">Program pendaftaran</h2>
        <p role="status" className="my-4 rounded-md bg-slate-50 p-4 text-sm text-slate-800">
          {status === "checking" && "Memeriksa ketersediaan pendaftaran…"}
          {status === "closed" && (course ? "Pendaftaran sedang ditutup untuk program ini. Persyaratan tetap dapat dibaca." : "Pendaftaran sedang ditutup untuk seluruh program. Persyaratan tetap dapat dibaca.")}
          {status === "open" && (course ? "Pendaftaran dibuka untuk program ini. Lanjutkan ke formulir aman untuk mengirim dokumen." : "Pendaftaran dibuka untuk program tertentu. Pilih program untuk memeriksa status.")}
          {status === "unknown" && "Status pendaftaran belum dapat diperiksa. Muat ulang halaman atau pilih program kembali."}
        </p>
        <form method="get" action={registration}>
          <label htmlFor="program" className="block text-sm font-semibold text-slate-800">Skema dan program</label>
          <select id="program" name="program" className="mt-2 block w-full rounded-md border border-slate-300 px-3 py-3 text-sm" value={course} onChange={e=>setCourse(e.target.value)} required>
            <option value="">Pilih program</option>
            {trainingSchemes.map(s=><optgroup key={s.name} label={s.name}>{s.courses.map(c=><option key={c} value={c}>{c}</option>)}</optgroup>)}
          </select>
          {statusState === "ready" && availability && <ul aria-label="Status setiap program" className="mt-4 grid gap-2 sm:grid-cols-2">
            {trainingSchemes.flatMap(s=>s.courses).map(name=><li key={name} className="flex items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2 text-xs"><span>{name}</span><span className={availability[name] ? "shrink-0 rounded bg-emerald-100 px-2 py-1 font-semibold text-emerald-800" : "shrink-0 rounded bg-slate-100 px-2 py-1 font-semibold text-slate-700"}>{availability[name] ? "Dibuka" : "Ditutup"}</span></li>)}
          </ul>}
          {course && (
            <section data-registration-requirements data-upload-count={upload ? upload.basic.filter(d=>!d.companyOnly).length + upload.evidence.length : undefined} className="mt-6 overflow-hidden rounded-lg border border-slate-200" aria-labelledby="requirements-title">
              <div className="border-b border-slate-200 bg-slate-50 p-5">
                <h2 id="requirements-title" className="text-lg font-extrabold text-[#222244]">Persyaratan pendaftaran{requirements ? " dan portofolio " + requirements.code : ""}</h2>
                <p className="mt-1 text-sm text-slate-600">{course}</p>
              </div>
              <div className="space-y-6 p-4 sm:p-6">
                {requirements ? <>
                  <div>
                    <h3 className="mb-3 font-bold text-slate-900">Persyaratan dasar</h3>
                    {requirements.alternativeEligibility && <p className="mb-3 rounded-md bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800">Penuhi salah satu dari empat jalur pendidikan dan pengalaman berikut:</p>}
                    <ol className="list-decimal space-y-2 pl-6 text-sm leading-relaxed text-slate-800">{requirements.eligibility.map(item=><li key={item}>{item}</li>)}</ol>
                    <h4 className="mb-2 mt-5 font-semibold text-slate-900">Dokumen dasar yang wajib diunggah</h4>
                    <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-800">{upload?.basic.map(item=><li key={item.id}>{item.label}</li>)}</ul>
                  </div>
                  <div className="border-t border-slate-200 pt-5">
                    <h3 className="mb-3 font-bold text-slate-900">Bukti relevan (portofolio)</h3>
                    <ul className="divide-y divide-slate-100">{requirements.evidence.map((item,i)=><li key={portfolioCode(i)} className="flex items-start gap-3 py-3 text-sm leading-relaxed"><span className="shrink-0 rounded bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700">{portfolioCode(i)}</span><span>{item}</span></li>)}</ul>
                  </div>
                  {requirements.warning && <p className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-900">{requirements.warning}</p>}
                  <p className="text-sm text-slate-600">Seluruh dokumen dasar, sertifikat yang dipersyaratkan, dan delapan bukti relevan diunggah di formulir aman sesuai program yang dipilih.</p>
                </> : k3 ? <>
                  <h3 className="font-bold text-slate-900">Persyaratan peserta Ahli K3 Umum</h3>
                  <ol className="list-decimal space-y-2 pl-6 text-sm leading-relaxed text-slate-800">{k3ParticipantRequirements.map(item=><li key={item}>{item}</li>)}</ol>
                  <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-700">Peserta mandiri menyiapkan 5 berkas wajib. Utusan perusahaan menyiapkan 6 berkas, termasuk surat keterangan kerja.</p>
                </> : <>
                  <h3 className="font-bold text-slate-900">Dokumen persyaratan dasar</h3>
                  <ul className="list-disc space-y-2 pl-5 text-sm text-slate-800">{basicDocuments.map(d=><li key={d.id}>{d.label}</li>)}</ul>
                </>}
                <div className="border-t border-slate-200 pt-4">
                  <h3 className="mb-2 font-semibold text-slate-900">Ketentuan unggah formulir online</h3>
                  <p className="text-sm leading-relaxed text-slate-600">Siapkan PDF, JPG, atau PNG. Pas foto harus berupa JPG atau PNG. Maksimal 3 MB per berkas dan 20 MB seluruh dokumen. {k3 ? "Siapkan 5 berkas wajib (6 untuk utusan perusahaan)." : upload ? "Siapkan "+(upload.basic.length+upload.evidence.length)+" berkas wajib sesuai program." : ""}</p>
                </div>
              </div>
            </section>
          )}
          {!course && <p className="mt-4 text-sm text-slate-600">Pilih program untuk melihat persyaratan lengkap sebelum melanjutkan.</p>}
          <button type="submit" disabled={!course || status!=="open"} className="mt-5 rounded-md bg-green-800 px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-500">
            {status==="closed" ? "Pendaftaran ditutup" : status==="unknown" ? "Status belum tersedia" : "Lanjut ke formulir aman"}
          </button>
        </form>
      </section>
    </div>
  );
}
