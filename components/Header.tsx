"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { 
  FaPhoneAlt, FaEnvelope, FaRegClock, FaFacebookF, 
  FaInstagram, FaLinkedinIn, FaYoutube, FaChevronDown, FaBars, FaTimes 
} from 'react-icons/fa';

const trainingSchemes = [
  {
    name: "Skema Kemnaker",
    courses: ["Ahli K3 Umum", "Petugas P3K"],
  },
  {
    name: "Skema BNSP",
    courses: [
      "Pengawas Operasional Pertama (POP)",
      "Pengawas Operasional Madya (POM)",
      "Pengawas Operasional Utama (POU)",
    ],
  },
];

function trainingWhatsApp(scheme: string, course: string) {
  return `https://wa.me/6289527862303?text=${encodeURIComponent(
    `Halo Admin Solusi Sertifikat, saya ingin mendaftar training dan uji kompetensi ${scheme} - ${course}. Mohon informasi jadwal, persyaratan, dan biaya. Terima kasih.`
  )}`;
}

export default function Header() {
  const [currentDate, setCurrentDate] = useState("");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isTrainingMenuOpen, setIsTrainingMenuOpen] = useState(false);

  useEffect(() => {
    const dateStr = new Date().toLocaleDateString('id-ID', { 
        weekday: 'long', 
        day: 'numeric',   
        month: 'short',   
        year: 'numeric',  
        timeZone: 'Asia/Jakarta' 
    });
    setCurrentDate(dateStr);
  }, []);

  return (
    <>
      {/* === TOP BAR (HITAM KEBIRUAN) === */}
      <div className="bg-[#222244] text-white text-xs py-2.5 transition-all z-50 relative">
        <div className="w-full px-4 md:px-8 flex justify-start md:justify-between items-center gap-4">
           
           {/* KIRI: Jam / Tanggal */}
           <div className="flex items-center space-x-2 shrink-0">
              <FaRegClock className="text-[#fca311]"/>
              <span className="font-medium">{currentDate || "..."}</span>
           </div>

           {/* ICON KONTAK */}
           <div className="flex items-center gap-4 pl-2 md:pl-0 border-l border-gray-600 md:border-none">
              
              {/* TAMPILAN HP: Ikon Saja (Warna Hijau) */}
              <div className="flex md:hidden gap-4">
                  <a href="tel:+6289527862303" className="text-[#4ade80] hover:text-white transition">
                    <FaPhoneAlt className="text-sm" />
                  </a>
                  <a href="mailto:ss.sulteng@gmail.com" className="text-[#4ade80] hover:text-white transition">
                    <FaEnvelope className="text-sm" />
                  </a>
              </div>

              {/* TAMPILAN DESKTOP: Teks Lengkap */}
              <div className="hidden md:flex items-center space-x-6">
                  <div className="flex items-center space-x-2">
                    <FaPhoneAlt className="text-[#4ade80]"/>
                    <span className="font-bold">+62 895-2786-2303</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <FaEnvelope className="text-[#4ade80]"/>
                    <span className="font-bold">ss.sulteng@gmail.com</span>
                  </div>
              </div>
           </div>
        </div>
      </div>

      {/* === NAVBAR (EFEK KACA LEBIH TRANSPARAN) === */}
      {/* bg-white/30 = Transparan 30% */}
      {/* backdrop-blur-lg = Efek buram kaca kamar mandi */}
      <header className="bg-white/30 backdrop-blur-lg shadow-sm sticky top-0 z-40 border-b border-white/20 transition-all">
        <div className="w-full px-4 md:px-8 py-2 md:py-4 flex justify-between items-center gap-2">
          
          {/* LOGO */}
          <Link href="/" className="flex min-w-0 items-center mr-3">
             <Image 
               src="/logo-ss-long.png" 
               alt="Solusi Sertifikasi Sulteng" 
               width={1137} 
               height={279} 
               sizes="(min-width: 1536px) 280px, (min-width: 640px) 220px, 180px"
               className="h-auto w-[180px] sm:w-[220px] 2xl:w-[280px] max-w-full object-contain" 
               priority 
             />
          </Link>
          
          {/* MENU DESKTOP */}
          <nav className="hidden xl:flex shrink-0 items-center text-[12px] 2xl:text-[13px] font-bold text-gray-800 space-x-1 uppercase tracking-wide">
            <Link href="/" className="hover:text-green-600 px-3 py-2">Beranda</Link>
            <span className="text-gray-400">|</span>
            
            {/* LAYANAN (Masih Dropdown) */}
            <div className="relative group">
                <Link href="/layanan" className="flex items-center hover:text-green-600 px-3 py-2 group-hover:text-green-600 cursor-pointer">
                    Layanan <FaChevronDown className="ml-1 text-[10px] opacity-70" />
                </Link>
                <div className="absolute top-full left-0 w-80 bg-[#222244] shadow-2xl rounded-b-lg border-t-4 border-green-500 hidden group-hover:block transition-all duration-300 z-50">
                    <div className="px-6 py-4 border-b border-gray-600/50">
                        <span className="text-xs font-extrabold text-[#4ade80] uppercase tracking-widest mb-3 block opacity-80">Pendirian & Perubahan</span>
                        <Link href="/layanan/pendirian-cv" className="block text-white hover:text-[#4ade80] text-sm font-bold py-1.5 transition">Pendirian / Perubahan CV</Link>
                        <Link href="/layanan/pendirian-pt" className="block text-white hover:text-[#4ade80] text-sm font-bold py-1.5 transition">Pendirian / Perubahan PT</Link>
                        <Link href="/layanan/pendirian-pt-perorangan" className="block text-white hover:text-[#4ade80] text-sm font-bold py-1.5 transition">PT Perorangan</Link>
                    </div>
                    <div className="px-6 py-4 border-b border-gray-600/50">
                        <span className="text-xs font-extrabold text-[#4ade80] uppercase tracking-widest mb-3 block opacity-80">Konstruksi</span>
                        <Link href="/layanan/sbu-konstruksi" className="block text-white hover:text-[#4ade80] text-sm font-bold py-1.5 transition">SBU Konstruksi</Link>
                        <Link href="/layanan/skk-konstruksi" className="block text-white hover:text-[#4ade80] text-sm font-bold py-1.5 transition">SKK Konstruksi</Link>
                    </div>
                    <div className="px-6 py-4">
                        <span className="text-xs font-extrabold text-[#4ade80] uppercase tracking-widest mb-3 block opacity-80">Kelistrikan</span>
                        <Link href="/layanan/skttk" className="block text-white hover:text-[#4ade80] text-sm font-bold py-1.5 transition">SKTTK (SERKOM)</Link>
                        <Link href="/layanan/sbujptl" className="block text-white hover:text-[#4ade80] text-sm font-bold py-1.5 transition">SBUJPTL</Link>
                        <Link href="/layanan/iujptl" className="block text-white hover:text-[#4ade80] text-sm font-bold py-1.5 transition">IUJPTL</Link>
                    </div>
                </div>
            </div>
            
            <span className="text-gray-400">|</span>
            
            {/* PENDAFTARAN TRAINING DAN UJI KOMPETENSI */}
            <div
              className="relative"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setIsTrainingMenuOpen(false);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setIsTrainingMenuOpen(false);
                  event.currentTarget.querySelector("button")?.focus();
                }
              }}
            >
              <button
                type="button"
                aria-expanded={isTrainingMenuOpen}
                aria-controls="training-menu-desktop"
                onClick={() => setIsTrainingMenuOpen(!isTrainingMenuOpen)}
                className="flex items-center gap-1 px-2 py-2 text-left uppercase tracking-wide leading-tight hover:text-green-600"
              >
                <span>Pendaftaran Training<br />dan Uji Kompetensi</span>
                <FaChevronDown aria-hidden="true" className={`shrink-0 text-[10px] transition-transform ${isTrainingMenuOpen ? "rotate-180" : ""}`} />
              </button>
              {isTrainingMenuOpen && (
                <div id="training-menu-desktop" className="absolute top-full left-0 w-[340px] max-h-[70vh] overflow-y-auto bg-[#222244] shadow-2xl rounded-b-lg border-t-4 border-green-500 z-50 normal-case tracking-normal">
                  {trainingSchemes.map((scheme) => (
                    <div key={scheme.name} className="px-5 py-4 border-b border-gray-600/50">
                      <span className="block text-xs font-extrabold text-[#4ade80] uppercase tracking-widest mb-2">{scheme.name}</span>
                      {scheme.courses.map((course) => (
                        <a key={course} href={trainingWhatsApp(scheme.name, course)} target="_blank" rel="noopener noreferrer" onClick={() => setIsTrainingMenuOpen(false)} className="block rounded px-1 py-2 text-sm text-white hover:text-[#4ade80] focus:text-[#4ade80]">
                          {course}
                        </a>
                      ))}
                    </div>
                  ))}
                  <p className="px-5 py-3 text-xs font-medium text-gray-300">Pendaftaran melalui WhatsApp</p>
                </div>
              )}
            </div>
            <span className="text-gray-400">|</span>

            {/* PROMO (Sudah Tidak Dropdown) */}
            <Link href="/promo" className="hover:text-green-600 px-3 py-2">Promo</Link>
            
            <span className="text-gray-400">|</span>
            <Link href="/kontak" className="hover:text-green-600 px-3 py-2">Kontak</Link>
            <span className="text-gray-400">|</span>
            
            {/* DOKUMEN (Sudah Tidak Dropdown) */}
            <Link href="/dokumen" className="hover:text-green-600 px-3 py-2">Dokumen</Link>
            
            <span className="text-gray-400">|</span>
            <Link href="/berita" className="hover:text-green-600 px-3 py-2">Berita</Link>
            <span className="text-gray-400">|</span>
            <Link href="/daftar-klien" className="hover:text-green-600 px-3 py-2">Klien Kami</Link>
          </nav>

          {/* SOSMED (Desktop Only) */}
          <div className="hidden 2xl:flex shrink-0 items-center space-x-2 ml-2">
              <a href="https://www.facebook.com/profile.php?id=61584794602126" className="h-8 w-8 bg-gray-100/80 rounded-full flex items-center justify-center text-gray-600 hover:bg-blue-600 hover:text-white transition"><FaFacebookF className="text-xs" /></a>
              <a href="#" className="h-8 w-8 bg-gray-100/80 rounded-full flex items-center justify-center text-gray-600 hover:bg-pink-600 hover:text-white transition"><FaInstagram className="text-xs" /></a>
              <a href="#" className="h-8 w-8 bg-gray-100/80 rounded-full flex items-center justify-center text-gray-600 hover:bg-blue-800 hover:text-white transition"><FaLinkedinIn className="text-xs" /></a>
          </div>

          {/* TOMBOL MOBILE (KANAN) */}
          <div className="flex shrink-0 items-center gap-3 xl:hidden">
              <a href="tel:+6289527862303" className="bg-[#222244] text-white p-2.5 rounded-md hover:bg-blue-900 transition shadow-sm flex items-center justify-center">
                  <FaPhoneAlt className="text-sm" />
              </a>
              <button 
                aria-label={isMobileMenuOpen ? "Tutup menu" : "Buka menu"}
                aria-expanded={isMobileMenuOpen}
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="bg-[#222244] text-white p-2.5 rounded-md hover:bg-blue-900 transition shadow-sm flex items-center justify-center"
              >
                  {isMobileMenuOpen ? <FaTimes className="text-lg" /> : <FaBars className="text-lg" />}
              </button>
          </div>
        </div>

        {/* MOBILE MENU DROPDOWN */}
        {isMobileMenuOpen && (
            <div className="xl:hidden w-full bg-white shadow-xl border-t border-gray-100 absolute top-full left-0 max-h-[calc(100dvh-110px)] overflow-y-auto pb-20 animate-fade-in-down z-50">
                <div className="flex flex-col p-6 space-y-4 font-bold text-[#222244]">
                    <Link href="/" onClick={() => setIsMobileMenuOpen(false)} className="border-b border-gray-100 pb-2 hover:text-green-600">BERANDA</Link>
                    <Link href="/layanan" onClick={() => setIsMobileMenuOpen(false)} className="border-b border-gray-100 pb-2 hover:text-green-600">LAYANAN</Link>
                    <details className="group border-b border-gray-100 pb-2">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 uppercase hover:text-green-600 [&::-webkit-details-marker]:hidden">
                        Pendaftaran Training dan Uji Kompetensi
                        <FaChevronDown aria-hidden="true" className="shrink-0 text-xs transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="mt-3 space-y-4 pl-3 border-l-2 border-green-500">
                        {trainingSchemes.map((scheme) => (
                          <div key={scheme.name}>
                            <p className="mb-1 text-xs font-extrabold uppercase tracking-wide text-green-700">{scheme.name}</p>
                            {scheme.courses.map((course) => (
                              <a key={course} href={trainingWhatsApp(scheme.name, course)} target="_blank" rel="noopener noreferrer" onClick={() => setIsMobileMenuOpen(false)} className="block py-2 text-sm font-semibold hover:text-green-600">
                                {course}
                              </a>
                            ))}
                          </div>
                        ))}
                        <p className="text-xs font-normal text-gray-500">Pendaftaran melalui WhatsApp</p>
                      </div>
                    </details>
                    <Link href="/promo" onClick={() => setIsMobileMenuOpen(false)} className="border-b border-gray-100 pb-2 hover:text-green-600">PROMO</Link>
                    <Link href="/dokumen" onClick={() => setIsMobileMenuOpen(false)} className="border-b border-gray-100 pb-2 hover:text-green-600">DOKUMEN</Link>
                    <Link href="/berita" onClick={() => setIsMobileMenuOpen(false)} className="border-b border-gray-100 pb-2 hover:text-green-600">BERITA</Link>
                    <Link href="/kontak" onClick={() => setIsMobileMenuOpen(false)} className="border-b border-gray-100 pb-2 hover:text-green-600">KONTAK</Link>
					<Link href="/klien-kami" onClick={() => setIsMobileMenuOpen(false)} className="border-b border-gray-100 pb-2 hover:text-green-600">Klien Kami</Link>
                </div>
            </div>
        )}
      </header>
    </>
  );
}