"use client";

import { NextStudio } from "next-sanity/studio";
import { defineConfig } from "sanity";
import { deskTool } from "sanity/desk";
import trainingRegistration from "~/schemas/trainingRegistration";

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
const publicDataset = process.env.NEXT_PUBLIC_SANITY_DATASET;
const registrationDataset = process.env.NEXT_PUBLIC_SANITY_REGISTRATION_DATASET;
const config = projectId && registrationDataset && registrationDataset !== publicDataset
  ? defineConfig({
      name: "registration",
      title: "Admin Pendaftaran — Solusi Sertifikasi",
      basePath: "/studio-pendaftaran",
      projectId,
      dataset: registrationDataset,
      schema: { types: [trainingRegistration] },
      plugins: [deskTool({
        structure: (S) => S.list().title("Pendaftaran Training").items([
          S.documentTypeListItem("trainingRegistration").title("Daftar Pendaftar"),
        ]),
      })],
    })
  : null;

export default function RegistrationStudio() {
  if (!config) return <main className="mx-auto max-w-xl p-8"><h1 className="text-xl font-bold">Studio pendaftaran belum dikonfigurasi</h1><p className="mt-3">Hubungi pengelola untuk menyiapkan dataset privat khusus pendaftaran.</p></main>;
  return <NextStudio config={config} />;
}
