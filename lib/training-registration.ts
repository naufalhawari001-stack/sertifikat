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
