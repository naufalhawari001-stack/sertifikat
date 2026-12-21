export const TYPES = Object.freeze({
  post: ["Berita & Artikel", "title", "slug", "publishedAt", "category", "mainImage", "excerpt", "body", "categories", "author"],
  layanan: ["Layanan Kami", "title", "slug", "shortDesc", "icon", "description"],
  gallery: ["Galeri Foto", "caption", "image"],
  videoDoc: ["Video YouTube", "title", "thumbnail", "youtubeUrl"],
  promo: ["Promo Spesial", "title", "slug", "image", "period", "description"],
  dokumen: ["Dokumen Download", "title", "category", "file"],
  contact: ["Kontak", "title", "address", "email", "phone"],
  client: ["Daftar Klien", "name", "logo", "orderRank"],
  about: ["Tentang Kami", "title", "heroImage", "overview", "vision", "mission", "ceoName", "ceoMessage", "ceoImage"],
  home: ["Beranda", "title", "description", "heroImage"],
  page: ["Halaman", "title", "slug", "content", "seo"],
  settings: ["Pengaturan", "menuItems", "footer", "ogImage"],
  navigation: ["Navigasi", "title", "has_external_link", "external_link", "main_page", "has_secondary_pages", "secondary_pages"]
});
export const knownType=t=>Object.hasOwn(TYPES,t);
export const validId=id=>typeof id==="string"&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,199}$/.test(id)&&!id.startsWith("drafts.")&&!id.startsWith("versions.");
export function sourceIdentity(doc) {
  if (!doc || typeof doc._id!=="string" || typeof doc._type!=="string") throw Error("Invalid source document");
  if(doc._id.startsWith("versions."))return {id:doc._id,state:"release-version",type:doc._type};
  const draft=doc._id.startsWith("drafts.");
  const id=draft?doc._id.slice(7):doc._id;
  if(!validId(id))throw Error("Invalid source document ID");
  return {id,state:draft?"draft":"published",type:doc._type};
}
export function assetReferences(value) {
  const refs=new Set();
  function walk(v,depth=0) {
    if(depth>60)throw Error("Document nesting too deep");
    if(!v||typeof v!=="object")return;
    if(Object.hasOwn(v,"_ref")&&typeof v._ref==="string"&&/^(image|file)-/.test(v._ref))refs.add(v._ref);
    for(const child of Object.values(v))walk(child,depth+1);
  }
  walk(value);return [...refs];
}
export function editableDraft(type,id,value) {
  if(!knownType(type)||!validId(id)||!value||typeof value!=="object"||Array.isArray(value))throw Error("Invalid CMS document");
  const allowed=new Set(TYPES[type].slice(1));
  const result={_id:"drafts."+id,_type:type};
  for(const [key,v] of Object.entries(value)){
    if(key==="_id"||key==="_type"||key==="_rev"||key==="_createdAt"||key==="_updatedAt")continue;
    if(!allowed.has(key))throw Error("Unknown CMS field: "+key);
    if(key==="__proto__"||key==="constructor"||key==="prototype")throw Error("Invalid field");
    result[key]=v;
  }
  if(new TextEncoder().encode(JSON.stringify(result)).length>131072)throw Error("Document exceeds 128 KiB");
  assetReferences(result);
  return result;
}
