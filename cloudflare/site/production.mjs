import {shouldCount} from "../builder/model.mjs";
import {trainingSchemes} from "../../lib/training-registration.ts";
import site from "../builder/public.mjs";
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
  return result;
}};
