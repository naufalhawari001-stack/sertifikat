import {esc,validSlug,legacyRoute} from "./model.mjs";
export const legacyDetailRoute=(type,doc)=>{
 const section=type==="layanan"?"layanan":type==="promo"?"promo":"";
 const slug=typeof doc?.slug==="string"?doc.slug:doc?.slug?.current;
 return section&&validSlug(slug)?legacyRoute("/"+section+"/"+slug):"";
};
export async function legacyCatalogue(db,pages,writable,web){
 const source=(await db.prepare("SELECT id,type,published_json FROM cms_documents WHERE type IN ('layanan','promo') AND published_json IS NOT NULL ORDER BY type,id LIMIT 100").all()).results;
 const overlays=new Map();
 for(const row of pages){const p=JSON.parse(row.draft_json||row.published_json);if(p.route)overlays.set(p.route,row)}
 const list=source.map(r=>{const doc=JSON.parse(r.published_json),route=legacyDetailRoute(r.type,doc);return {...r,route,title:doc.title||route}}).filter(r=>r.route).sort((a,b)=>String(a.title).localeCompare(String(b.title)));
 const rows=list.map(r=>{
  const draft=overlays.get(r.route);
  const action=draft?'<a class="btn sub" href="/admin/cms/builder/edit?key='+encodeURIComponent(draft.key)+'">Buka editor</a>':writable?'<form class="inline" method="post" action="/admin/cms/compose"><input type="hidden" name="type" value="'+esc(r.type)+'"><input type="hidden" name="id" value="'+esc(r.id)+'"><button type="submit" class="sub">Buka sebagai draft</button></form>':'<small>Editor dikunci</small>';
  return '<tr><td><b>'+esc(r.title)+'</b><br><small>'+esc(r.route)+'</small></td><td>'+esc(r.type==="layanan"?"Layanan":"Promo")+'</td><td>'+esc(draft?(draft.published_json?(draft.draft_json?"Terbit + draft":"Terbit di builder"):"Draft editor"):"Versi asli terbit")+'</td><td>'+action+' <a href="'+web+esc(r.route)+'/" target="_blank" rel="noopener noreferrer">Lihat ↗</a></td></tr>';
 }).join("");
 return '<section><h2>Halaman layanan &amp; promo yang sudah ada</h2><p class="muted">Buka draft dari konten asli. Judul, isi dan gambar yang didukung disalin ke editor. Versi publik tidak berubah hingga Anda menerbitkan; tinjau layout dan tautan sebelum publikasi.</p><div class="ss-table"><table><thead><tr><th>Halaman</th><th>Jenis</th><th>Status</th><th>Tindakan</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+(!list.length?'<p>Belum ada layanan atau promo hasil migrasi.</p>':'')+'</section>';
}
