import { z } from "zod";
import { trainingSchemes, basicDocuments, relevantEvidence } from "./training-registration";

export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
export const POP = "Pengawas Operasional Pertama (POP)";
export const documentTypes = [...basicDocuments, ...relevantEvidence];
export const requiredDocuments = (program: string) => program === POP ? documentTypes : basicDocuments;

const cleanText = (max: number) => z.string().trim().min(1).max(max);
export const registrationInput = z.object({
  program: z.string().refine((value) => trainingSchemes.some((scheme) => scheme.courses.includes(value))),
  nama: cleanText(150),
  nik: z.string().regex(/^\d{16}$/),
  tempatLahir: cleanText(100),
  tanggalLahir: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
    const date = new Date(value + "T00:00:00.000Z");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && date.getTime() <= Date.now();
  }),
  email: z.string().trim().email().max(254),
  nomorWa: z.string().trim().regex(/^\+?[0-9]{8,15}$/),
  jumlahBawahan: z.number().int().min(1).max(1000000),
  consent: z.literal(true),
}).strict();

export function validateDocumentBytes(kind: string, bytes: Uint8Array, mime: string) {
  if (!documentTypes.some((entry) => entry.id === kind) || bytes.length === 0 || bytes.length > MAX_DOCUMENT_BYTES) return false;
  const jpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((byte, index) => byte === bytes[index]);
  const pdf = bytes.length >= 5 && [37,80,68,70,45].every((byte, index) => byte === bytes[index]);
  return (mime === "image/jpeg" && jpeg) || (mime === "image/png" && png) || (kind !== "pasFoto" && mime === "application/pdf" && pdf);
}
