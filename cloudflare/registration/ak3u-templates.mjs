import {templateAssets} from "./ak3u-template-assets.mjs";
import {esc} from "./validation.mjs";

// Only these four intentionally public blank templates are served. No D1/R2
// or dynamic filename lookup, so participant uploads cannot be exposed here.
const base="/registration-template/ak3u/v1/";
const guidance={
 cv:"Isi daftar riwayat hidup sesuai data pribadi, pendidikan dan pengalaman Anda, lalu unggah CV yang sudah dilengkapi.",
 paktaIntegritas:"Format kosong untuk dipelajari. Ditandatangani pada hari pertama pelatihan; unggahan ini opsional.",
 suratKerja:"Gunakan bila tersedia. Lengkapi dan mintakan pengesahan dari instansi/perusahaan.",
 suratSehat:"Disediakan penyelenggara. Format ini hanya untuk informasi; peserta tidak wajib mengunggah surat sehat."
};
const entries=Object.entries(templateAssets);
export function ak3uTemplate(id){
 if(!Object.hasOwn(templateAssets,id))return "";
 const t=templateAssets[id],pdf=base+t.slug+".pdf",thumbnail=base+t.slug+".webp";
 const img=small=>'<img class="ak3u-template-preview'+(small?' ak3u-template-mini':'')+'" src="'+thumbnail+'" width="'+(small?'48':'650')+'" height="'+(small?'68':'920')+'" alt="'+(small?'':esc("Pratinjau "+t.title))+'" loading="lazy" decoding="async">';
 return '<details class="upload-example ak3u-template" data-ak3u-template="'+id+'"><summary>'+img(true)+'<span><strong>'+esc(t.title)+'</strong><small>PDF · lihat dan unduh format</small></span></summary><div class="sample-expanded">'+img(false)+'<p>'+esc(guidance[id])+'</p><a class="ak3u-template-download" href="'+pdf+'" download="'+t.slug+'.pdf">Unduh Format PDF <span>('+Math.ceil(t.pdf.bytes/1024)+' KB)</span></a><small>Dokumen format kosong, bukan berkas peserta.</small></div></details>';
}
export const ak3uTemplateCSS=`
.ak3u-template-preview{display:block;width:auto;height:auto;max-height:440px;max-width:100%;object-fit:contain;border:1px solid #d7e0ea;border-radius:5px;background:#fff}.ak3u-template-mini{width:48px;height:62px;flex:none}.ak3u-template-download{display:inline-flex;flex-wrap:wrap;align-items:center;gap:5px;max-width:100%;padding:9px 12px;background:#176b49;color:#fff;border-radius:7px;text-decoration:none;font-size:13px;font-weight:700;overflow-wrap:anywhere;min-height:44px}.ak3u-template-download span{font-weight:400}.ak3u-template-download:focus-visible{outline:2px solid #1f4f73;outline-offset:3px}
`;
export function serveAk3uTemplate(request,url){
 if(!["GET","HEAD"].includes(request.method))return new Response(null,{status:405,headers:{Allow:"GET, HEAD","Cache-Control":"no-store"}});
 const path=url.pathname.slice(base.length);
 if(!url.pathname.startsWith(base))return new Response(null,{status:404});
 const match=entries.find(([,t])=>path===t.slug+".pdf"||path===t.slug+".webp");
 if(!match)return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});
 const t=match[1],pdf=path.endsWith(".pdf"),file=pdf?t.pdf:t.webp;
 const headers={"Content-Type":pdf?"application/pdf":"image/webp","Content-Length":String(file.bytes),"Content-Disposition":pdf?'attachment; filename="'+t.slug+'.pdf"':"inline","Cache-Control":"public, max-age=86400","ETag":'"'+file.sha256+'"',"X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none'; sandbox","Referrer-Policy":"no-referrer"};
 if(request.method==="HEAD")return new Response(null,{headers});
 const raw=atob(file.base64),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 return new Response(bytes,{headers});
}
