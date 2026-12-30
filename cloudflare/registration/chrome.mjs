import {defaultSite,safeLink,safeColor,safeImage,esc} from "../builder/model.mjs";
import {legacyMenu,legacyFooter,siteOverrides} from "../builder/site-settings.mjs";
import {publicStats,FOOTER_CSS} from "../site/footer-stats.mjs";

// The secure origin uses the same published global settings as the main site's
// Header/Footer. No marketing JS, tracking, iframe, or cross-origin form traffic.
export const marketingOrigin="https://www.solusi-sertifikat.com";
const href=value=>{const link=safeLink(value);return link?new URL(link,marketingOrigin).href:""};
const link=item=>'<a href="'+esc(href(item.href))+'">'+esc(item.label)+'</a>';
const phone="+62 895-2786-2303",email="ss.sulteng@gmail.com";
const date=()=>new Intl.DateTimeFormat("id-ID",{weekday:"long",day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date());
const facebook="https://www.facebook.com/profile.php?id=61584794602126";
const social=(target,name,symbol)=>'<a href="'+esc(target)+'" aria-label="'+esc(name)+'" target="_blank" rel="noopener noreferrer">'+symbol+'</a>';
function validLinks(items,children=true){
 return (Array.isArray(items)?items:[]).filter(i=>i&&typeof i.label==="string"&&i.label.trim()).map(i=>({label:i.label,href:href(i.href),children:children?validLinks(i.children,false):[]})).filter(i=>i.href||i.children.length);
}
function menu(items,custom){
 return items.map(item=>item.children.length?'<details class="site-menu-group"><summary>'+esc(item.label)+' <span aria-hidden="true">⌄</span></summary><div class="site-submenu">'+(item.href?link(item):"")+item.children.map(link).join("")+'</div></details>':link(item)).join(custom?"":'<span class="site-menu-sep" aria-hidden="true">|</span>');
}
const contact=(icon,body)=>'<span><i aria-hidden="true">'+icon+'</i>'+body+'</span>';
const phoneLink='<a href="tel:+6289527862303">'+phone+'</a>',emailLink='<a href="mailto:'+email+'">'+email+'</a>';
const list=items=>'<ul>'+items.map(i=>'<li>'+link(i)+'</li>').join("")+'</ul>';
function statsMarkup(stats){
 const fmt=new Intl.NumberFormat("id-ID"),value=key=>Number.isSafeInteger(stats?.[key])&&stats[key]>=0?fmt.format(stats[key]):"—";
 return '<section class="ss-footer-stats"><h4>Statistik Pengunjung</h4><dl>'+[["today","Tayangan hari ini"],["month","Tayangan bulan ini"],["total","Total tayangan"],["uniqueToday","Unik hari ini"]].map(([key,label])=>'<div><dt>'+label+'</dt><dd>'+value(key)+'</dd></div>').join("")+'</dl><p>'+(stats?'UTC · Unik: estimasi browser dengan ID anonim.'+(stats.recording?"":" Pencatatan sedang dijeda."):'Statistik belum tersedia.')+'</p></section>';
}
export async function loadRegistrationChrome(env){
 let site=defaultSite(),stats=null;
 if(env.CMS_DB){
  try{const row=await env.CMS_DB.prepare("SELECT published_json FROM cms_builder_items WHERE key='site' AND published_json IS NOT NULL").first();if(row?.published_json)site=JSON.parse(row.published_json)||site}catch{}
  try{const response=await publicStats(new Request(marketingOrigin+"/_ss/footer-stats"),env);if(response.ok)stats=await response.json()}catch{}
 }
 return registrationChrome(site,stats);
}
export function registrationChrome(site=defaultSite(),stats=null){
 const flag=siteOverrides(site),defaults=defaultSite();
 const menuItems=validLinks(flag.menu?site.menu:legacyMenu()),footerItems=validLinks(flag.footer?site.footerLinks:legacyFooter(),false);
 const brand=flag.identity&&site.brand?site.brand:"Solusi Sertifikasi Sulteng",logo=flag.identity?safeImage(site.logo)||"/logo-ss-long.png":"/logo-ss-long.png",primary=flag.identity?safeColor(site.primary,"#222244"):"#222244";
 const header='<div class="site-topbar" style="background:'+primary+'"><div class="site-topbar-inner">'+contact("◷",esc(date()))+'<div class="site-contact">'+contact("☎",phoneLink)+contact("✉",emailLink)+'</div></div></div>'+
 (flag.identity&&site.headerNote?'<div class="site-header-note" style="color:'+primary+'">'+esc(site.headerNote)+'</div>':"")+
 '<header class="site-header"><div class="site-nav-row"><a class="site-logo" href="'+marketingOrigin+'/" aria-label="'+esc(brand)+' — Beranda"><img src="'+marketingOrigin+esc(logo)+'" alt="'+esc(brand)+'" width="1137" height="279"></a>'+
 '<nav class="site-desktop-nav" aria-label="Navigasi utama">'+menu(menuItems,flag.menu)+'</nav><div class="site-desktop-social">'+social(facebook,"Facebook","f")+'</div>'+
 '<div class="site-mobile-controls"><a class="site-phone" href="tel:+6289527862303" aria-label="Telepon">☎</a><details class="site-mobile-menu"><summary aria-label="Buka menu navigasi">☰</summary><nav aria-label="Navigasi seluler">'+menu(menuItems,true)+'</nav></details></div></div></header>';
 const footer='<footer class="site-footer"><div class="site-footer-grid"><section><a href="'+marketingOrigin+'/"><img class="site-footer-logo" src="'+marketingOrigin+'/logo-solusi.png" alt="Solusi Sertifikat" width="240" height="80"></a><p>'+esc(flag.footer?site.footerText||"":defaults.footerText)+'</p><div class="site-social">'+social(facebook,"Facebook","f")+social("https://instagram.com","Instagram","◎")+social("https://linkedin.com","LinkedIn","in")+social("https://youtube.com","YouTube","▶")+'</div></section><section><h4>Layanan</h4>'+list(footerItems.slice(0,4))+'</section><section><h4>Tautan</h4>'+list(footerItems.slice(4))+'</section><section><h4>Hubungi</h4><div class="site-footer-contact">'+contact("☎",phoneLink)+contact("✉",emailLink)+contact("◷","08.00 - 17.00 WIB")+'</div></section>'+statsMarkup(stats)+'</div><div class="site-copyright">© '+new Date().getFullYear()+' www.solusi-sertifikat.com. All Rights Reserved.</div></footer>';
 return {header,footer};
}
export const chromeCSS=FOOTER_CSS+`
.site-topbar{color:white;font-size:12px;font-weight:600;padding:9px 0}.site-topbar-inner{padding:0 32px;display:flex;justify-content:space-between;align-items:center;gap:12px}.site-topbar-inner span,.site-footer-contact span{display:flex;align-items:baseline;gap:8px;min-width:0}.site-topbar i,.site-footer-contact i{color:#4ade80;font-size:15px;font-style:normal;flex:none}.site-topbar-inner>span i{color:#fca311}.site-contact{display:flex;gap:22px;flex-wrap:wrap}.site-topbar a,.site-header a,.site-footer a{color:inherit;text-decoration:none}.site-header-note{text-align:center;background:white;padding:8px 16px;font-size:14px}.site-header{background:rgba(255,255,255,.96);color:#222244;padding:0;position:sticky;top:0;z-index:20;box-shadow:0 1px 4px #1e293b15;backdrop-filter:blur(12px)}.site-nav-row{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:16px 32px;position:relative}.site-logo{flex:none;display:flex;align-items:center;max-width:40%}.site-logo img{width:220px;height:auto;max-width:100%;display:block}.site-desktop-nav{display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:6px;font-size:12px;font-weight:750;text-transform:uppercase;letter-spacing:.02em}.site-desktop-nav>a,.site-menu-group>summary{padding:6px 5px;display:block;cursor:pointer}.site-header a:hover,.site-menu-group>summary:hover{color:#16874c}.site-menu-sep{color:#a0a8b4}.site-menu-group{position:relative}.site-menu-group summary,.site-mobile-menu summary{list-style:none;cursor:pointer}.site-menu-group summary::-webkit-details-marker,.site-mobile-menu summary::-webkit-details-marker{display:none}.site-menu-group summary span{font-size:11px;margin-left:3px}.site-submenu{position:absolute;top:100%;left:0;background:#222244;color:white;min-width:210px;max-width:290px;width:max-content;border-top:4px solid #4ade80;border-radius:0 0 6px 6px;padding:8px;box-shadow:0 8px 18px #17243b35;z-index:25;text-transform:none;letter-spacing:normal}.site-submenu a{display:block;padding:7px 10px;font-size:13px}.site-submenu a:hover{color:#4ade80}.site-desktop-social{display:none}.site-desktop-social a,.site-social a{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:#f1f4f6;font-weight:800}.site-mobile-controls{display:none}.site-footer{background:#1e2338;color:#9ca3af;padding:64px 24px;font-family:system-ui,sans-serif}.site-footer-grid{max-width:1232px;margin:auto;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:32px;font-size:14px}.site-footer-grid>section{min-width:0}.site-footer-logo{width:auto;height:56px;max-width:100%;object-fit:contain;filter:brightness(0) invert(1);opacity:.9;margin-bottom:24px}.site-footer h4{color:white;font-size:18px;font-weight:700;margin:0 0 24px;line-height:1.35}.site-footer p{margin:0 0 24px}.site-footer ul{margin:0;padding:0;list-style:none;display:grid;gap:12px}.site-footer ul a{display:block;padding:3px 0}.site-footer a:hover{color:white}.site-footer-contact{display:grid;gap:16px;overflow-wrap:anywhere}.site-social{display:flex;gap:8px;flex-wrap:wrap}.site-social a{width:36px;height:36px;color:#9ca3af;background:#2d334c;border-radius:4px}.site-copyright{max-width:1232px;margin:64px auto 0;border-top:1px solid #2d334c;padding-top:32px;text-align:center;font-size:12px;color:#6b7280}.site-footer .ss-footer-stats dl{display:block;gap:0}.site-footer .ss-footer-stats dt{font-weight:400}.site-footer .ss-footer-stats dd{margin:0}.site-footer .ss-footer-stats p{margin:8px 0 0}.registration-hero{padding:24px max(16px,5%);color:white}.registration-hero>div{max-width:1000px;margin:auto}.registration-hero p{margin:7px 0 0}.registration-hero .reg-brand{font-size:13px;font-weight:650;margin:0 0 4px;color:#e0e7f0}
@media(min-width:1536px){.site-logo img{width:280px}.site-desktop-nav{font-size:13px;gap:8px}.site-desktop-social{display:flex;flex:none}}
@media(max-width:1199px){.site-desktop-nav,.site-desktop-social{display:none}.site-mobile-controls{display:flex;align-items:center;gap:12px}.site-nav-row{padding:10px 16px}.site-mobile-controls .site-phone,.site-mobile-menu>summary{background:#222244;color:white;font-size:18px;line-height:1;padding:11px;border-radius:5px}.site-mobile-menu nav{position:absolute;top:100%;left:0;right:0;display:grid;gap:4px;max-height:70vh;overflow-y:auto;background:white;box-shadow:0 8px 18px #1e293b22;padding:14px 24px;color:#222244;font-weight:700;text-transform:uppercase}.site-mobile-menu nav>a,.site-mobile-menu nav>.site-menu-group{border-bottom:1px solid #e6eaf0;padding:9px 0}.site-mobile-menu .site-submenu{position:static;width:auto;max-width:none;background:white;color:#222244;box-shadow:none;border-top:0;border-left:2px solid #4ade80;margin:4px 0}.site-footer-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:639px){.site-topbar-inner{padding:0 16px;flex-wrap:wrap;gap:4px}.site-contact{gap:10px;font-size:11px}.site-logo img{width:180px}.site-logo{max-width:67%}.site-footer{padding:40px 20px}.site-footer-grid{grid-template-columns:1fr;gap:24px}.site-footer h4{margin-bottom:16px}.site-copyright{margin-top:32px}.registration-hero{padding:20px 16px}}
/* Public form only. Keep credentials, uploads, and Turnstile logic unchanged. */
@media(max-width:767px){
  #registration .card,#registration .grid>*,#registration .upload-field{min-width:0;overflow-wrap:anywhere}
  #registration input:not([type=checkbox]),#registration select,#registration textarea{font-size:16px;max-width:100%}
  #registration #submit{width:100%;min-height:48px}
  #registration .upload-example summary{min-height:44px}
  #registration .upload-example summary>span{min-width:0;overflow-wrap:anywhere}
  #registration .sample-expanded{min-width:0;max-width:100%;grid-template-columns:minmax(0,1fr)}
  #registration label:has(input[type=checkbox]){display:flex;align-items:flex-start;gap:8px}
  #registration input[type=checkbox]{width:20px;height:20px;flex:0 0 20px;margin:2px 0 0}
  #registration #program-turnstile{display:flex;justify-content:center;margin-top:12px}
  #registration #program-turnstile .cf-turnstile{flex:0 0 auto}
  .site-mobile-menu:not([open])>nav{display:none}
  .site-mobile-menu[open]>nav{width:100%;max-width:100%;left:0;right:0}
  .site-mobile-controls .site-phone,.site-mobile-menu>summary{display:grid;place-items:center;min-width:44px;min-height:44px}
  .site-mobile-menu nav>a,.site-mobile-menu .site-menu-group>summary{min-height:44px;display:flex;align-items:center}
  .site-mobile-menu .site-submenu a{min-height:44px;display:flex;align-items:center;overflow-wrap:anywhere}
}
@media(max-width:360px){
  main:has(#registration){padding-inline:8px}
  #registration .card{padding-inline:10px}
  #registration #program-turnstile{margin-inline:-10px}
  .site-mobile-controls{gap:8px}
  .site-logo{min-width:0;flex:1 1 auto}
}
`;
