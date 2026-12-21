// Defaults from the established marketing Header.tsx and Footer.tsx. No D1 writes.
const link=(label,href)=>({label,href});
export const legacyMenu=()=>[
 link("Beranda","/"),
 {...link("Layanan","/layanan"),children:[
 link("Pendirian / Perubahan CV","/layanan/pendirian-cv"),link("Pendirian / Perubahan PT","/layanan/pendirian-pt"),link("PT Perorangan","/layanan/pendirian-pt-perorangan"),link("SBU Konstruksi","/layanan/sbu-konstruksi"),link("SKK Konstruksi","/layanan/skk-konstruksi"),link("SKTTK (SERKOM)","/layanan/skttk"),link("SBUJPTL","/layanan/sbujptl"),link("IUJPTL","/layanan/iujptl")]},
 {label:"Pendaftaran Training & Ujikom",href:"",children:[link("Pendaftaran","/pendaftaran")]},
 link("Promo","/promo"),link("Kontak","/kontak"),link("Dokumen","/dokumen"),link("Berita","/berita"),link("Klien Kami","/daftar-klien")
];
export const legacyFooter=()=>[
 link("Pendirian PT","/layanan/pendirian-pt"),link("SBU Konstruksi","/layanan/sbu-konstruksi"),link("Sertifikasi ISO","/layanan/sertifikasi-iso"),link("Perubahan Akta","/layanan/perubahan-akta-pt-atau-cv"),link("Tentang Kami","/tentang-kami"),link("Hubungi Kami","/kontak"),link("Blog & Berita","/berita"),link("Daftar Klien","/daftar-klien")
];
export const MAX_MENU=16,MAX_CHILDREN=16,MAX_FOOTER=24;
export const defaultOverrides=()=>({identity:false,menu:false,footer:false});
// Old published configurations previously replaced the entire global layout.
export function siteOverrides(site){return site?.overrides?Object.fromEntries(Object.keys(defaultOverrides()).map(key=>[key,site.overrides[key]===true])):{identity:true,menu:true,footer:true}}
export function parseNavJson(raw,{menu,safeLink}){
 let values;try{values=JSON.parse(raw)}catch{throw Error("Daftar tautan tidak dapat dibaca. Muat ulang editor.")}
 if(!Array.isArray(values)||values.length>(menu?MAX_MENU:MAX_FOOTER))throw Error("Jumlah tautan melebihi batas.");
 function clean(item,where,childrenAllowed){
  if(!item||typeof item!=="object"||Array.isArray(item))throw Error("Tautan tidak valid: "+where);
  const label=typeof item.label==="string"?item.label.trim().slice(0,80):"",rawHref=typeof item.href==="string"?item.href.trim():"",href=safeLink(rawHref);
  let children=[];
  if(childrenAllowed&&item.children!=null){if(!Array.isArray(item.children)||item.children.length>MAX_CHILDREN)throw Error("Terlalu banyak submenu: "+where);children=item.children.map((x,i)=>clean(x,where+" · submenu "+(i+1),false))}
  if(!label||rawHref&&!href||!href&&!children.length)throw Error(where+": isi nama dan alamat tautan yang valid (path /... atau https://...).");
  return {label,href,...(childrenAllowed?{children}:{})};
 }
 return values.map((item,i)=>clean(item,(menu?"Menu ":"Tautan footer ")+(i+1),menu))
}
