"use client";

import { useEffect, useState } from "react";
import { basicDocuments, relevantEvidence, trainingSchemes } from "~/lib/training-registration";

const registration = "https://solusi-sertifikat-registration.naufalhawari001.workers.dev/pendaftaran";
const panel = "rounded-lg border border-slate-200 bg-white p-5 shadow-sm md:p-7";

export default function RegistrationForm({ initialCourse }: { initialCourse: string }) {
  const [course, setCourse] = useState(initialCourse);
  const [status, setStatus] = useState<"checking"|"closed"|"open"|"unknown">("checking");
  const pop = course === "Pengawas Operasional Pertama (POP)";
  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get("program");
    if (selected && trainingSchemes.some(s => s.courses.includes(selected))) setCourse(selected);
    if (window.location.hostname !== "www.solusi-sertifikat.com") { setStatus("closed"); return; }
    const controller = new AbortController();
    fetch("/_ss/registration-status", { signal: controller.signal, credentials: "omit", cache: "no-store" })
      .then(async r => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (typeof data.open !== "boolean") throw Error();
        setStatus(data.open ? "open" : "closed");
      }).catch(() => { if (!controller.signal.aborted) setStatus("unknown"); });
    return () => controller.abort();
  }, []);
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-3 pt-6 sm:px-5 md:pt-8">
      <section className={panel}>
        <h2 className="text-lg font-extrabold text-[#222244]">Program pendaftaran</h2>
        <p role="status" className="my-4 rounded-md bg-slate-50 p-4 text-sm text-slate-800">
          {status === "checking" && "Memeriksa ketersediaan pendaftaran…"}
          {status === "closed" && "Pendaftaran sedang ditutup. Anda tetap dapat melihat persyaratan. NIK dan dokumen belum dapat dikirim."}
          {status === "open" && "Pendaftaran dibuka. Pilih program dan lanjutkan ke formulir aman untuk mengirim dokumen."}
          {status === "unknown" && "Periksa ketersediaan langsung di formulir aman sebelum mengisi data pribadi."}
        </p>
        <form method="get" action={registration}>
          <label htmlFor="program" className="block text-sm font-semibold text-slate-800">Skema dan program</label>
          <select id="program" name="program" className="mt-2 block w-full rounded-md border border-slate-300 px-3 py-3 text-sm" value={course} onChange={e=>setCourse(e.target.value)} required>
            <option value="">Pilih program</option>
            {trainingSchemes.map(s=><optgroup key={s.name} label={s.name}>{s.courses.map(c=><option key={c} value={c}>{c}</option>)}</optgroup>)}
          </select>
          <button type="submit" disabled={!course || status==="closed" || status==="checking"} className="mt-5 rounded-md bg-green-800 px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-500">
            {status==="closed" ? "Pendaftaran ditutup" : "Lanjut ke formulir aman"}
          </button>
        </form>
      </section>
      <section className={panel}>
        <h2 className="text-lg font-extrabold text-[#222244]">Dokumen persyaratan dasar</h2>
        <p className="my-3 text-sm text-slate-600">Siapkan PDF, JPG, atau PNG. Pas foto harus berupa JPG atau PNG. Batas 3 MB per berkas dan 20 MB untuk seluruh dokumen.</p>
        <ul className="list-disc space-y-2 pl-5">{basicDocuments.map(d=><li key={d.id}>{d.label}</li>)}</ul>
        {(pop || !course) && <><h3 className="my-4 font-bold">Bukti tambahan khusus skema POP</h3>
          <ul className="list-disc space-y-2 pl-5">{relevantEvidence.map(d=><li key={d.id}>{d.label}</li>)}</ul></>}
      </section>
    </div>
  );
}
