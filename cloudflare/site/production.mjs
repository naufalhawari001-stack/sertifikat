import {originalPublic} from "./original-public.mjs";
import {shouldCount} from "../builder/model.mjs";
import {trainingSchemes} from "../../lib/training-registration.ts";
import {publicStats,FOOTER_JS,FOOTER_CSS} from "./footer-stats.mjs";
import site from "../builder/public.mjs";
import {MOBILE_CSS} from "./mobile-css.mjs";
const www="www.solusi-sertifikat.com";
const stage="solusi-sertifikat-site.naufalhawari001.workers.dev";
export default {async fetch(request,env){
  const u=new URL(request.url);
  if(![www,"solusi-sertifikat.com",stage].includes(u.hostname))return new Response(null,{status:404});
  const staging=u.hostname===stage;
  if(u.protocol!=="https:"||u.hostname==="solusi-sertifikat.com"){
    if(!["GET","HEAD"].includes(request.method))return new Response(null,{status:405});
    return Response.redirect("https://"+(staging?stage:www)+u.pathname+u.search,308);
  }
  if(/^\/(admin|api|studio)(\/|$)/i.test(u.pathname))return new Response(null,{status:404});
  if(u.pathname.startsWith("/_ss/original")){const original=await originalPublic(request,env,u);if(original)return original;return new Response(null,{status:404});}
  if(["/_ss/footer-stats","/_ss/footer-stats.js","/_ss/footer-stats.css"].includes(u.pathname)){
    if(staging)return new Response(null,{status:404});
    if(request.method!=="GET")return new Response(null,{status:405});
    if(u.pathname==="/_ss/footer-stats")return publicStats(request,env);
    const script=u.pathname.endsWith(".js");
    return new Response(script?FOOTER_JS:FOOTER_CSS,{headers:{"Content-Type":script?"application/javascript; charset=utf-8":"text/css; charset=utf-8","Cache-Control":"public, max-age=3600","X-Robots-Tag":"noindex","X-Content-Type-Options":"nosniff"}});
  }
  if(u.pathname==="/_ss/registration-content"){
    const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex"};
    if(request.method!=="GET")return new Response(null,{status:405,headers});
    try{
      const r=await env.REGISTRATION.fetch("https://solusi-sertifikat-registration.naufalhawari001.workers.dev/registration-content",{redirect:"manual"});
      if(r.ok){const content=await r.json();if(content.page&&Array.isArray(content.programs))return Response.json({page:Object.fromEntries(["brand","title","intro","button","headerColor","accentColor","background"].map(k=>[k,content.page[k]])),programs:content.programs.map(p=>({id:p.id,name:p.name,scheme:p.scheme,code:p.code,alternative:p.alternative,requiresCompanyChoice:p.requiresCompanyChoice,requiresSubordinates:p.requiresSubordinates,eligibility:p.eligibility,warning:p.warning,documents:p.documents?.map(d=>({label:d.label,required:d.required,companyOnly:d.companyOnly})),open:!staging&&p.open===true}))},{headers});}
    }catch{}
    return new Response(null,{status:503,headers});
  }
  if(u.pathname==="/_ss/registration-status"){
    const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex"};
    if(request.method!=="GET")return new Response(null,{status:405,headers});
    try{
      const health=await env.REGISTRATION.fetch("https://solusi-sertifikat-registration.naufalhawari001.workers.dev/health",{redirect:"manual"});
      if(health.ok){
        const state=await health.json();
        if(state.ok===true&&typeof state.registrationOpen==="boolean"){
          const programs=Object.fromEntries(trainingSchemes.flatMap(s=>s.courses).map(name=>[name,state.registrationOpen&&state.programs?.[name]===true]));
          return Response.json({open:Object.values(programs).some(Boolean),programs},{headers});
        }
      }
    }catch{}
    return new Response(null,{status:503,headers});
  }
  if(staging&&["/_ss/visit","/_ss/live"].includes(u.pathname))return new Response(null,{status:request.method!=="POST"?405:shouldCount(request)?204:403,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
  let r;
  if(u.pathname==="/robots.txt"){
    r=new Response(staging?"User-agent: *\nDisallow: /\n":"User-agent: *\nAllow: /\nDisallow: /_ss/\nSitemap: https://"+www+"/sitemap.xml\n",{headers:{"Content-Type":"text/plain; charset=utf-8"}});
  }else r=await site.fetch(request,env);
  const result=new Response(r.body,r);
  result.headers.set("X-Solusi-Site","cloudflare");
  if(staging||!r.ok||u.pathname.startsWith("/_ss/"))result.headers.set("X-Robots-Tag","noindex, nofollow");
  else result.headers.delete("X-Robots-Tag");
  if(r.headers.get("Content-Type")?.includes("text/html"))result.headers.set("Cache-Control","public, max-age=0, must-revalidate");
  // Only attach a client-side aggregate widget to successful canonical HTML.
  // Do not rewrite React-managed footer HTML before hydration.
  if(!staging&&request.method==="GET"&&r.ok&&r.headers.get("Content-Type")?.includes("text/html")&&typeof HTMLRewriter!=="undefined"){
    result.headers.delete("Content-Length");result.headers.delete("ETag");result.headers.delete("Last-Modified");
    // CMS-rendered pages allow inline styles, not external stylesheets. Keep their CSP intact.
    const style=result.headers.has("Content-Security-Policy")?'<style>'+FOOTER_CSS+'</style>':'<link rel="stylesheet" href="/_ss/footer-stats.css?v=2">';
    return new HTMLRewriter().on("head",{element(e){e.append(style+'<style data-ss-responsive>'+MOBILE_CSS+'</style><script defer src="/_ss/footer-stats.js?v=2"></script>'+(!result.headers.has('Content-Security-Policy')&&u.pathname.replace(/\/$/,'')!=='/pendaftaran'?'<script defer src="/_ss/original.js?v=1"></script>':''),{html:true})}}).transform(result);
  }
  if(staging&&request.method==="GET"&&r.ok&&r.headers.get("Content-Type")?.includes("text/html")&&typeof HTMLRewriter!=="undefined"){
    result.headers.delete("Content-Length");result.headers.delete("ETag");result.headers.delete("Last-Modified");
    return new HTMLRewriter().on("head",{element(e){e.append('<style data-ss-responsive>'+MOBILE_CSS+'</style>'+(!result.headers.has("Content-Security-Policy")&&u.pathname.replace(/\/$/,"")!=="/pendaftaran"?'<script defer src="/_ss/original.js?v=1"></script>':""),{html:true})}}).transform(result);
  }
  return result;
}};
