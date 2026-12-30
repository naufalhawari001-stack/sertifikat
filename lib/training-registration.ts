export const trainingSchemes = [
  { name: "Skema Kemnaker", courses: ["Ahli K3 Umum", "Petugas P3K"] },
  { name: "Skema BNSP", courses: [
    "Pengawas Operasional Pertama (POP)",
    "Pengawas Operasional Madya (POM)",
    "Pengawas Operasional Utama (POU)",
  ] },
];

export const registrationHref = (course: string) =>
  `/pendaftaran?program=${encodeURIComponent(course)}`;

export const basicDocuments = [
  { id: "ekTP", label: "E-KTP asli (berwarna)" },
  { id: "ijazah", label: "Ijazah terakhir" },
  { id: "pasFoto", label: "Pas foto berwarna terbaru ukuran 3 × 4, latar belakang merah" },
  { id: "cv", label: "Curriculum Vitae (CV)" },
  { id: "suratKerja", label: "Surat keterangan kerja (saat ini di perusahaan tambang)" },
  { id: "paklaring", label: "Surat pengalaman kerja dari perusahaan tambang (paklaring)" },
  { id: "skJabatan", label: "SK jabatan yang menjelaskan peserta mempunyai bawahan dan menyebutkan jumlahnya" },
  { id: "jobDescription", label: "Job description" },
  { id: "strukturOrganisasi", label: "Struktur organisasi" },
];

export const relevantEvidence = [
  { id: "br01", label: "BR-01 — Sertifikat pelatihan di bidang Pengawas Operasional Pertama (POP)" },
  { id: "br02", label: "BR-02 — Laporan penerapan peraturan perundang-undangan" },
  { id: "br03", label: "BR-03 — Laporan kegiatan komunikasi K3 pertambangan" },
  { id: "br04", label: "BR-04 — Laporan pelaksanaan investigasi kecelakaan kerja" },
  { id: "br05", label: "BR-05 — Laporan penilaian risiko dalam IBPR" },
  { id: "br06", label: "BR-06 — Laporan pelaksanaan inspeksi" },
  { id: "br07", label: "BR-07 — Laporan analisa keselamatan kerja" },
  { id: "br08", label: "BR-08 — Laporan peraturan perundang-undangan terkait perlindungan lingkungan" },
];

// Persyaratan program dari dokumen pendaftaran resmi yang diberikan pengelola.
type ProgramRequirements = {
  code: "POP" | "POM" | "POU";
  eligibility: readonly string[];
  alternativeEligibility?: boolean;
  documents: readonly string[];
  evidence: readonly string[];
  warning?: string;
};
const identityDocuments = [
  "Fotokopi E-KTP/SIM/paspor",
  "Pas foto berwarna terbaru ukuran 3 × 4, latar belakang merah",
  "Curriculum Vitae (CV)",
  "Surat keterangan kerja (saat ini di perusahaan tambang)",
  "Surat pengalaman kerja dari perusahaan tambang (paklaring)",
];
const supervisorDocument = "SK jabatan yang menjelaskan peserta mempunyai bawahan dan menyebutkan jumlahnya (wajib)";
const roleDocuments = ["Job description", "Struktur organisasi"];

export const programRequirements: Record<string, ProgramRequirements> = {
  "Pengawas Operasional Pertama (POP)": {
    code: "POP",
    alternativeEligibility: true,
    eligibility: [
      "Ijazah SLTA/SMA sederajat dengan pengalaman minimal 10 (sepuluh) tahun di pertambangan mineral dan/atau batubara.",
      "Ijazah SLTA/SMA sederajat dengan pengalaman minimal 10 (sepuluh) tahun di luar pertambangan mineral dan/atau untuk area kerja tertentu (bagian dari perusahaan/vendor yang bekerja sama dengan perusahaan pertambangan).",
      "Ijazah Sarjana Muda/D3 dengan pengalaman di pertambangan mineral dan/atau batubara minimal 3 (tiga) tahun.",
      "Ijazah S1/S2/S3 dengan pengalaman di pertambangan mineral dan/atau batubara minimal 1 (satu) tahun.",
    ],
    documents: [...identityDocuments, supervisorDocument, ...roleDocuments],
    evidence: relevantEvidence.map(d => d.label.replace(/^BR-\d+ — /, "")),
    warning: "Jika bekerja di bidang smelter/industri, permohonan uji tidak dapat dilanjutkan.",
  },
  "Pengawas Operasional Madya (POM)": {
    code: "POM",
    eligibility: [
      "Pendidikan SLTA/D3/S1/S2/S3 semua jurusan.",
      "Pengalaman minimal 1 (satu) tahun sebagai Pengawas Operasional Pertama.",
      "Memiliki Sertifikat Kompetensi Pengawas Operasional Pertama (POP) yang masih aktif.",
    ],
    documents: [...identityDocuments, supervisorDocument, ...roleDocuments],
    evidence: [
      "Laporan kerja pengawasan POP",
      "Laporan pengelolaan keselamatan pertambangan",
      "Laporan program pengelolaan lingkungan tambang",
      "Laporan kegiatan tanggap darurat",
      "Laporan kerja konservasi pertambangan mineral dan batu bara",
      "Laporan penerapan kaidah teknis pertambangan mineral dan batu bara",
      "Laporan pengawasan kegiatan usaha jasa pertambangan mineral dan batu bara",
      "Laporan pengawasan standarisasi pertambangan mineral dan batu bara",
    ],
  },
  "Pengawas Operasional Utama (POU)": {
    code: "POU",
    eligibility: [
      "Memiliki sertifikat kompetensi Pengawas Operasional Madya dan pengalaman minimal 1 (satu) tahun sebagai Pengawas Operasional Madya.",
      "Memiliki Sertifikat Kompetensi Pengawas Operasional Madya (POM) yang masih aktif.",
    ],
    documents: [...identityDocuments, ...roleDocuments],
    evidence: [
      "Laporan kerja pengawasan POM",
      "Laporan pengawasan pengelolaan usaha pertambangan",
      "Laporan hasil pengawasan keselamatan pertambangan",
      "Laporan kewajiban lindungan lingkungan pertambangan",
      "Laporan kerja konservasi pertambangan mineral dan batubara",
      "Laporan penerapan kaidah teknis pertambangan mineral dan batu bara",
      "Laporan perencanaan penggunaan usaha jasa pertambangan",
      "Laporan perencanaan standarisasi pertambangan mineral dan batubara",
    ],
  },
};

// Hindari properti prototipe untuk program yang berasal dari query string.
export function getProgramRequirements(course: string): ProgramRequirements | undefined {
  return Object.prototype.hasOwnProperty.call(programRequirements, course) ? programRequirements[course] : undefined;
}

export const portfolioCode = (index: number) => "BR-" + String(index + 1).padStart(2, "0");

// Satu sumber kebenaran untuk kolom unggah, daftar persiapan dan validasi API.
export const K3_UMUM = "Ahli K3 Umum";
export const k3ParticipantRequirements = [
  "Mampu mengoperasikan komputer, laptop, atau tablet.",
  "Scan ijazah berwarna minimal D3 (Diploma).",
  "Scan E-KTP berwarna.",
  "Pas foto terbaru dengan latar belakang merah.",
  "Surat keterangan sehat disediakan penyelenggara.",
  "Pakta integritas opsional, ditandatangani pada hari pertama pelatihan.",
  "Surat keterangan kerja jika ada.",
  "Curriculum Vitae (CV).",
];
export type UploadDocument = { id: string; label: string; companyOnly?: boolean; required?: boolean };
export type UploadRequirements = {
  basic: UploadDocument[];
  evidence: UploadDocument[];
  requiresSubordinates: boolean;
  requiresCompanyChoice?: boolean;
};
export function getUploadRequirements(course: string): UploadRequirements | undefined {
  if (!trainingSchemes.some(s => s.courses.includes(course))) return undefined;
  if (course === K3_UMUM) return {
    basic: [
      { id: "ijazah", label: "Scan ijazah berwarna minimal D3 (Diploma)" },
      { id: "ekTP", label: "Scan E-KTP berwarna" },
      { id: "pasFoto", label: "Pas foto terbaru dengan latar belakang merah" },
      { id: "cv", label: "Curriculum Vitae (CV)" },
      { id: "paktaIntegritas", label: "Pakta integritas (ditandatangani pada hari pertama pelatihan)", required: false },
      { id: "suratKerja", label: "Surat keterangan kerja (jika ada)", required: false },
    ],
    evidence: [], requiresSubordinates: false, requiresCompanyChoice: true,
  };
  const req = getProgramRequirements(course);
  if (!req) return { basic: basicDocuments, evidence: [], requiresSubordinates: true };
  const basic: UploadDocument[] = basicDocuments
    .filter(d => req.code !== "POU" || (d.id !== "ijazah" && d.id !== "skJabatan"))
    .map(d => d.id === "ekTP" ? { ...d, label: "Fotokopi E-KTP / SIM / paspor (salah satu)" }
      : d.id === "ijazah" ? { ...d, label: req.code === "POP" ? "Ijazah terakhir sesuai jalur pendidikan dan pengalaman POP" : "Ijazah terakhir sebagai bukti pendidikan" } : d);
  if (req.code !== "POP") {
    basic.unshift({ id: "sertifikatKompetensi", label: req.code === "POM"
      ? "Sertifikat Kompetensi Pengawas Operasional Pertama (POP) yang masih aktif"
      : "Sertifikat Kompetensi Pengawas Operasional Madya (POM) yang masih aktif" });
  }
  return {
    basic,
    evidence: req.evidence.map((label, i) => ({ id: "br" + String(i + 1).padStart(2, "0"), label: portfolioCode(i) + " — " + label })),
    requiresSubordinates: req.code !== "POU",
  };
}
