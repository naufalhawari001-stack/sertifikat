// Prepare the existing pages for a static export based only on the verified snapshot.
import fs from "node:fs";
const edit=(p,fn)=>{const old=fs.readFileSync(p,"utf8");const next=fn(old);if(next===old)throw Error("No change: "+p);fs.writeFileSync(p,next)};
edit("next.config.mjs",s=>s.replace("reactStrictMode: true,","reactStrictMode: true,\n  output: 'export',\n  trailingSlash: true,").replace("images: {","images: {\n    unoptimized: true,"));
edit("lib/sanity.client.ts",s=>{
  const start=s.indexOf("export const sanityClient"),end=s.indexOf("// --- FUNGSI BAWAAN",start);
  if(start<0||end<0)throw Error("Client anchor not found");
  return s.slice(0,start)+"const records = JSON.parse(readFileSync(join(process.cwd(),\".cloudflare-build\",\"snapshot.json\"),\"utf8\"));\nexport const getPublishedPageSlugs = (): string[] => records.filter((d:any)=>d._type===\"page\" && typeof d.slug?.current===\"string\" && d.slug.current).map((d:any)=>d.slug.current);\nexport const sanityClient = (_token?: string) => ({\n  async fetch(query: string, params: Record<string,unknown> = {}) {\n    const tree = parse(query);\n    const value = await evaluate(tree,{dataset:records,params});\n    return value.get();\n  },\n});\n"+s.slice(end);
});
edit("lib/sanity.client.ts",s=>s.replace('import { createClient } from "next-sanity"',"import { readFileSync } from \"node:fs\";\nimport { join } from \"node:path\";\nimport { parse, evaluate } from \"groq-js\";"));
const dynamicPages = [["app/berita/[slug]/page.tsx","getPosts","(await getPosts() || []).filter(x=>x.slug).map(x=>({slug:x.slug}))"],["app/layanan/[slug]/page.tsx","getLayanan","(await getLayanan() || []).filter(x=>x.slug).map(x=>({slug:x.slug}))"],["app/promo/[slug]/page.tsx","getPromo","(await getPromo() || []).filter((x:any)=>x.slug).map((x:any)=>({slug:x.slug}))"],["app/dokumen/[slug]/page.tsx","getDokumen","Array.from(new Set((await getDokumen() || []).map(x=>x.category).filter(Boolean))).map(x=>({slug:String(x).toLowerCase().replace(/ /g,'-')}))"]];
for(const [path,name,expr] of dynamicPages){
  edit(path,s=> (new RegExp("import[^\\n]*\\b"+name+"\\b").test(s)?"":`import { ${name} } from "~/lib/sanity.client";\n`)+s+`\nexport async function generateStaticParams(){return ${expr};}\n`);
}
edit("app/(marketing)/[...slug]/page.tsx",s=>"import { getMainPagesSlugs, getSecondaryPagesSlugs, getPublishedPageSlugs } from \"~/lib/sanity.client\";\n"+s+"\nexport async function generateStaticParams(){const a=await getMainPagesSlugs()||[];const b=await getSecondaryPagesSlugs()||[];const paths=[...a.map(x=>[x.main_page.slug]),...b.flatMap(x=>[[x.main_page.slug],...x.secondary_pages.map(y=>[x.main_page.slug,y.slug])]),...getPublishedPageSlugs().map(x=>[x])];return Array.from(new Map(paths.map(x=>[x.join(\"/\"),{slug:x}])).values());}\n");
edit("app/pendaftaran/page.tsx",s=>s.replace('export const dynamic = "force-dynamic";','export const dynamic = "force-static";').replaceAll("searchParams?.program","undefined"));
edit("app/layout.tsx",s=>s.replace(/^import \{ GoogleAnalytics \}.*\n/m,"").replace(/<GoogleAnalytics gaId="[^"]+" \/>/,""));
fs.rmSync("app/studio",{recursive:true,force:true});
fs.rmSync("app/api",{recursive:true,force:true});
fs.writeFileSync("components/VisitorCounter.tsx","export default function VisitorCounter(){return null;}\n");
fs.writeFileSync("public/_headers","/*\n  X-Robots-Tag: noindex, nofollow\n  X-Content-Type-Options: nosniff\n/migrated-media/*\n  Cache-Control: public, max-age=86400\n");
