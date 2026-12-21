import { defineField, defineType } from "sanity";
import { trainingSchemes } from "~/lib/training-registration";

export default defineType({
  name: "trainingRegistration",
  title: "Pendaftaran Training dan Uji Kompetensi",
  type: "document",
  fields: [
    defineField({ name: "reference", title: "Nomor pendaftaran", type: "string", readOnly: true }),
    defineField({ name: "status", title: "Status", type: "string", initialValue: "submitted", options: { list: [
      { title: "Berkas belum lengkap", value: "uploading" },
      { title: "Baru masuk", value: "submitted" },
      { title: "Sedang diverifikasi", value: "review" },
      { title: "Perlu perbaikan berkas", value: "revision" },
      { title: "Berkas terverifikasi", value: "verified" },
    ] }, validation: (rule) => rule.required() }),
    defineField({ name: "scheme", title: "Skema", type: "string", readOnly: true }),
    defineField({ name: "program", title: "Program", type: "string", readOnly: true, options: { list: trainingSchemes.flatMap((scheme) => scheme.courses) } }),
    defineField({ name: "nama", title: "Nama lengkap", type: "string", readOnly: true }),
    defineField({ name: "nik", title: "NIK", type: "string", readOnly: true }),
    defineField({ name: "tempatLahir", title: "Tempat lahir", type: "string", readOnly: true }),
    defineField({ name: "tanggalLahir", title: "Tanggal lahir", type: "date", readOnly: true }),
    defineField({ name: "email", title: "Email aktif", type: "string", readOnly: true }),
    defineField({ name: "nomorWa", title: "Nomor HP/WA aktif", type: "string", readOnly: true }),
    defineField({ name: "jumlahBawahan", title: "Jumlah bawahan", type: "number", readOnly: true }),
    defineField({ name: "consentedAt", title: "Waktu persetujuan penggunaan data", type: "datetime", readOnly: true }),
    defineField({ name: "submittedAt", title: "Waktu pendaftaran", type: "datetime", readOnly: true }),
    defineField({
      name: "documents", title: "Dokumen dalam R2 privat", type: "array", readOnly: true,
      description: "Referensi objek privat, bukan tautan publik. Unduh hanya melalui akun Cloudflare yang berwenang.",
      of: [{
        type: "object",
        fields: [
          defineField({ name: "kind", title: "Kode berkas", type: "string" }),
          defineField({ name: "label", title: "Jenis berkas", type: "string" }),
          defineField({ name: "objectKey", title: "Object key R2", type: "string" }),
          defineField({ name: "mimeType", title: "Format", type: "string" }),
          defineField({ name: "size", title: "Ukuran (byte)", type: "number" }),
        ],
        preview: { select: { title: "label", subtitle: "objectKey" } },
      }],
    }),
    defineField({ name: "reviewNotes", title: "Catatan internal admin", type: "text" }),
  ],
  orderings: [{ title: "Pendaftaran terbaru", name: "newest", by: [{ field: "submittedAt", direction: "desc" }] }],
  preview: { select: { title: "reference", subtitle: "program" } },
});
