import {originalKey,originalField} from "../builder/original-model.mjs";
import {ORIGINAL_PUBLIC_SCRIPT} from "../builder/original-runtime.mjs";
const common={"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
export async function originalPublic(request,env,url){
 const path=url.pathname;
 if(request.method!=="GET"&&request.method!=="HEAD")return new Response(null,{status:405,headers:common});
 if(path==="/_ss/original.js")return new Response(request.method==="HEAD"?null:ORIGINAL_PUBLIC_SCRIPT,{headers:{...common,"Content-Type":"application/javascript; charset=utf-8","Cache-Control":"public, max-age=300"}});
 if(path==="/_ss/original-content"){
  const route=url.searchParams.get("route");if(!originalKey(route)||route.startsWith("@"))return Response.json({patches:[]},{status:400,headers:common});
  try{const rows=await env.CMS_DB.prepare("SELECT published_json FROM cms_original_content WHERE key IN (?,'@header','@footer') AND published_json IS NOT NULL").bind(route).all();const patches=rows.results.flatMap(row=>JSON.parse(row.published_json)).filter(f=>originalField(f)&&typeof f.value==="string");return Response.json({patches},{headers:common})}catch{return Response.json({patches:[]},{headers:common})}
 }
 if(/^\/_ss\/original\/(index\.json|[a-f0-9]{20}\.(?:json|html))$/.test(path)){
  const r=await env.ASSETS.fetch(new Request(url.origin+path,{method:request.method}));
  const out=new Response(r.body,r);for(const [k,v] of Object.entries(common))out.headers.set(k,v);
  // Public copies contain public source content only. Serve preview as plain
  // text; only the authenticated editor renders it in a sandboxed frame.
  out.headers.set("Content-Type",path.endsWith(".html")?"text/plain; charset=utf-8":"application/json; charset=utf-8");
  out.headers.set("Content-Security-Policy","default-src 'none'; frame-ancestors 'none'; sandbox");
  return out;
 }
 return null;
}
