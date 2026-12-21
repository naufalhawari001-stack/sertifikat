"use client";

import { useState } from "react";
import { basicDocuments, relevantEvidence, trainingSchemes } from "~/lib/training-registration";

const inputClass = "mt-2 block w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-500/20 disabled:bg-slate-50 disabled:text-slate-500";
const labelClass = "block text-sm font-semibold text-slate-800";
const panelClass = "rounded-lg border border-slate-200 bg-white p-5 shadow-sm md:p-7";

function DocumentField({ id, label }: { id: string; label: string }) {
  return (
    <label htmlFor={id} className={labelClass + " rounded-md border border-slate-200 p-3"}>
      {label}
      <input id={id} name={id} type="file" accept={id === "pasFoto" ? "image/jpeg,image/png" : "application/pdf,image/jpeg,image/png"} className={inputClass + " file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-2 file:py-1"} />
    </label>
  );
}

export default function RegistrationForm({ initialCourse }: { initialCourse: string }) {
  const [course, setCourse] = useState(initialCourse);
  const selectedScheme = trainingSchemes.find((scheme) => scheme.courses.includes(course));
  const isPOP = course === "Pengawas Operasional Pertama (POP)";

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-3 pt-6 sm:px-5 md:pt-8">
      <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
        <strong>Formulir sedang disiapkan.</strong> Pengisian data pribadi dan pengiriman dokumen akan dibuka setelah penyimpanan privat siap. Belum ada data yang dikirim atau disimpan.
      </div>
      <form className="space-y-5" onSubmit={(event) => event.preventDefault()}>
        <section className={panelClass}>
          <h2 className="mb-4 text-lg font-extrabold text-[#222244]">Program pendaftaran</h2>
          <label htmlFor="program" className={labelClass}>Skema dan program
            <select id="program" name="program" className={inputClass} value={course} onChange={(event) => setCourse(event.target.value)} required>
              <option value="">Pilih program</option>
              {trainingSchemes.map((scheme) => (
                <optgroup key={scheme.name} label={scheme.name}>
                  {scheme.courses.map((item) => <option key={item} value={item}>{item}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          {selectedScheme && <p className="mt-3 text-sm font-medium text-green-700">{selectedScheme.name}</p>}
        </section>

        <fieldset disabled className="space-y-5 min-w-0">
          <section className={panelClass}>
            <h2 className="mb-5 text-lg font-extrabold text-[#222244]">Persyaratan dasar — Identitas peserta</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass + " sm:col-span-2"} htmlFor="nama">Nama lengkap
                <input className={inputClass} id="nama" name="nama" autoComplete="name" required />
              </label>
              <label className={labelClass + " sm:col-span-2"} htmlFor="nik">NIK
                <input className={inputClass} id="nik" name="nik" inputMode="numeric" pattern="[0-9]{16}" minLength={16} maxLength={16} required placeholder="16 digit NIK" />
              </label>
              <label className={labelClass} htmlFor="tempatLahir">Tempat lahir
                <input className={inputClass} id="tempatLahir" name="tempatLahir" required />
              </label>
              <label className={labelClass} htmlFor="tanggalLahir">Tanggal lahir
                <input className={inputClass} id="tanggalLahir" name="tanggalLahir" type="date" required />
              </label>
              <label className={labelClass} htmlFor="email">Email aktif
                <input className={inputClass} id="email" name="email" type="email" autoComplete="email" required />
              </label>
              <label className={labelClass} htmlFor="nomorWa">Nomor HP/WA aktif
                <input className={inputClass} id="nomorWa" name="nomorWa" type="tel" autoComplete="tel" required />
              </label>
            </div>
          </section>
          <section className={panelClass}>
            <h2 className="mb-2 text-lg font-extrabold text-[#222244]">Dokumen persyaratan dasar</h2>
            <p className="mb-5 text-sm text-slate-600">Siapkan dokumen PDF, JPG, atau PNG; pas foto dalam JPG atau PNG.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {basicDocuments.map((document) => <DocumentField key={document.id} {...document} />)}
            </div>
            <label className={labelClass + " mt-5"} htmlFor="jumlahBawahan">Jumlah bawahan sesuai SK jabatan
              <input id="jumlahBawahan" name="jumlahBawahan" className={inputClass} type="number" min={1} required />
            </label>
          </section>
          {(isPOP || !course) && <section className={panelClass}>
            <h2 className="mb-2 text-lg font-extrabold text-[#222244]">Bukti relevan — Skema POP</h2>
            <p className="mb-5 text-sm text-slate-600">Dokumen BR-01 sampai BR-08 sesuai daftar persyaratan POP.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {relevantEvidence.map((document) => <DocumentField key={document.id} {...document} />)}
            </div>
          </section>}
          {course && !isPOP && <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">Persyaratan bukti relevan untuk program ini menunggu konfirmasi penyelenggara.</div>}
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <label className="flex items-start gap-3 text-sm text-slate-700">
              <input type="checkbox" required className="mt-1" />
              <span>Saya menyatakan data dan dokumen yang akan saya sampaikan benar dan memahami bahwa data tersebut digunakan untuk proses pendaftaran.</span>
            </label>
            <button type="submit" disabled className="mt-5 w-full cursor-not-allowed rounded-md bg-slate-300 px-5 py-3 text-sm font-bold text-slate-700">Kirim Pendaftaran — belum tersedia</button>
          </div>
        </fieldset>
      </form>
    </div>
  );
}
