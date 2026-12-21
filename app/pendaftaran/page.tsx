import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
import RegistrationForm from "~/components/RegistrationForm";
import { trainingSchemes } from "~/lib/training-registration";

export const metadata: Metadata = {
  title: "Pendaftaran Training dan Uji Kompetensi",
  description: "Formulir pendaftaran training dan uji kompetensi Solusi Sertifikasi Sulteng.",
};

export default function RegistrationPage({ searchParams }: { searchParams?: { program?: string | string[] } }) {
  const requested = searchParams?.program;
  const initialCourse = typeof requested === "string" && trainingSchemes.some((scheme) => scheme.courses.includes(requested)) ? requested : "";
  // Keep sensitive inputs on the isolated Worker origin, not the analytics-enabled CMS site.
  const registrationHost = process.env.REGISTRATION_PUBLIC_URL;
  if (registrationHost) {
    let target: URL | null = null;
    try { target = new URL(registrationHost); } catch { /* preview stays available */ }
    if (target?.protocol === "https:" && target.hostname === "pendaftaran.solusi-sertifikat.com" && !target.username && !target.password) {
      const url = new URL("/pendaftaran", target.origin);
      if (initialCourse) url.searchParams.set("program", initialCourse);
      redirect(url.toString());
    }
  }
  return (
    <main className="min-h-screen bg-slate-50 pb-16">
      <div className="bg-[#222244] px-4 py-12 text-white md:py-16">
        <div className="mx-auto max-w-4xl">
          <p className="mb-3 text-sm font-semibold text-[#4ade80]">Solusi Sertifikasi Sulteng</p>
          <h1 className="text-2xl font-extrabold leading-tight md:text-4xl">Pendaftaran Training dan Uji Kompetensi</h1>
          <p className="mt-3 text-sm leading-relaxed text-gray-200 md:text-base">Pilih skema dan siapkan berkas persyaratan pendaftaran Anda.</p>
        </div>
      </div>
      <RegistrationForm initialCourse={initialCourse} />
    </main>
  );
}
