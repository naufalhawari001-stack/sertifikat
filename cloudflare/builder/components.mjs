import {esc,defaultPage,BLOCK_TYPES} from "./model.mjs";
export const COMPONENTS={
 text:["Teks & judul","Paragraf dan tombol opsional"],
 image:["Gambar","Foto besar dan keterangan"],
 split:["Teks + gambar","Dua kolom, posisi fleksibel"],
 cta:["Call to action","Tombol konversi"],
 cards:["Kartu layanan","Grid 1–3 kartu"],
 faq:["FAQ","Daftar pertanyaan"],
 gallery:["Galeri","Grid hingga 3 foto"],
 stats:["Statistik","Angka dan metrik"],
 quote:["Kutipan","Testimoni atau kutipan"],
 divider:["Pemisah","Garis antar bagian"],
 canvas:["Kanvas bebas","Layer bersarang, posisi bebas, keyframe animasi"]
};
export const TEMPLATES=[["blank","Halaman kosong"],["landing","Landing page"],["service","Halaman layanan"],["about","Profil perusahaan"]];
export function templatePage(title,kind){
 const p={...defaultPage(),title};
 if(kind==="landing")return {...p,hero:{...p.hero,title,text:"",design:{padding:96,position:"right"}},blocks:[{type:"cards",title:"Keunggulan",items:[],design:{padding:64,columns:"3"}},{type:"split",title:"Tentang layanan",design:{padding:64}},{type:"cta",title:"Hubungi kami",design:{align:"center"}}]};
 if(kind==="service")return {...p,hero:{...p.hero,title},blocks:[{type:"text",title:"Tentang layanan"},{type:"cards",title:"Tahapan layanan",items:[]},{type:"faq",title:"Pertanyaan umum",items:[]},{type:"cta",title:"Konsultasi"}]};
 if(kind==="about")return {...p,hero:{...p.hero,title},blocks:[{type:"split",title:"Profil perusahaan"},{type:"stats",title:"Pencapaian",items:[]},{type:"text",title:"Visi dan misi"},{type:"gallery",title:"Galeri",items:[]}]};
 return p;
}
export function libraryOptions(){return BLOCK_TYPES.map(t=>'<option value="'+t+'">'+esc(COMPONENTS[t][0])+'</option>').join("")}
