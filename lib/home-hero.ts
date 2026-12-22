// Public homepage banner uses the same sanitized settings in Studio and the site.
export const ORIGINAL_HOME_BANNER="/neo.png";
const record=(value:unknown):Record<string,unknown>=>value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
const string=(value:unknown,max:number)=>typeof value==="string"?value.trim().slice(0,max):"";
export function homeHeroImage(value:unknown){
 if(typeof value!=="string")return "";
 return value===ORIGINAL_HOME_BANNER||value==="/solusi.jpeg"||value==="/logo-ss-long.png"||/^\/cms-media\/[0-9a-f-]{36}\.(jpg|png|webp|gif)$/.test(value)||/^\/migrated-media\/[a-zA-Z0-9_.-]{1,220}\.(jpg|jpeg|png|webp|gif|avif|bmp)$/i.test(value)?value:"";
}
export function homeHeroLink(value:unknown){
 const s=string(value,500);if(!s)return "";
 if(/^\/(?!\/)[a-zA-Z0-9/_?&=.%#-]*$/.test(s)&&!s.includes("\\"))return s;
 try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password?u.href:""}catch{return ""}
}
export function homeHeroConfig(input:unknown){
 const v=record(input),button=record(v.button),mobile=record(v.mobile),design=record(v.design);
 const label=string(button.label,80),href=homeHeroLink(button.href);
 return {
  image:homeHeroImage(v.image)||ORIGINAL_HOME_BANNER,
  mobileImage:homeHeroImage(mobile.image),
  alt:string(v.alt,180)||"Banner Promo",
  bannerLink:homeHeroLink(v.bannerLink),
  mode:v.mode==="overlay"?"overlay":"banner",
  title:string(v.title,160),text:string(v.text,1200),
  button:label&&href?{label,href}:null,
  position:design.position==="right"?"right":"left",
  align:design.align==="center"?"center":design.align==="right"?"right":"left"
 };
}
export const HOME_HERO_CSS=`
.ss-home-hero{width:100%;background:#fff}
.ss-home-hero-body{width:100%;position:relative;isolation:isolate}
.ss-home-hero-picture,.ss-home-hero-link{display:block;width:100%}
.ss-home-hero-image{display:block;width:100%;height:auto;object-fit:contain}
.ss-home-hero-copy{position:absolute;z-index:1;top:50%;transform:translateY(-50%);left:clamp(18px,5vw,96px);width:min(46%,540px);padding:clamp(16px,2.8vw,32px);border-radius:12px;background:rgba(24,38,60,.94);color:#fff;overflow-wrap:anywhere;text-align:left;box-shadow:0 10px 28px #10203b25;max-height:calc(100% - 22px);overflow:auto;box-sizing:border-box}
.ss-home-hero-copy[data-position=right]{left:auto;right:clamp(18px,5vw,96px)}
.ss-home-hero-copy[data-align=center]{text-align:center}.ss-home-hero-copy[data-align=right]{text-align:right}
.ss-home-hero-copy h1{font:700 clamp(20px,2.7vw,42px)/1.22 system-ui,sans-serif;letter-spacing:-.02em;margin:0 0 10px;color:inherit}
.ss-home-hero-copy p{font:400 clamp(13px,1.3vw,18px)/1.5 system-ui,sans-serif;margin:0 0 14px;color:inherit;white-space:pre-line}
.ss-home-hero-cta{display:inline-block;background:#fff;color:#1e2338;font:700 14px/1.4 system-ui,sans-serif;padding:10px 18px;border-radius:7px;text-decoration:none!important}
.ss-home-hero-copy>*:last-child{margin-bottom:0}
.ss-home-hero-cta:focus-visible,.ss-home-hero-link:focus-visible{outline:3px solid #24a9ed;outline-offset:-3px}
@media(max-width:760px){.ss-home-hero-copy,.ss-home-hero-copy[data-position=right]{position:relative;top:auto;left:auto;right:auto;transform:none;width:auto;max-height:none;margin:0;border-radius:0;padding:20px clamp(16px,5vw,35px);box-shadow:none}.ss-home-hero-copy h1{font-size:clamp(22px,5vw,32px)}}
`;
