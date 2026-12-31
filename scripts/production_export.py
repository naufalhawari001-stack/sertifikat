from pathlib import Path
from xml.sax.saxutils import escape
import re
out=Path("out")
urls=[]
for f in sorted(out.rglob("index.html")):
    path=f.parent.relative_to(out).as_posix()
    if path in ("404","_not-found") or path.startswith("_"): continue
    page=f.read_text()
    if (invalid := [x for x in ["cdn.sanity.io","solusi-sertifikat-web-preview.","BEGIN PRIVATE KEY"] if x in page]):
        raise SystemExit("Forbidden reference "+invalid[0]+" in "+str(f))
    url="https://www.solusi-sertifikat.com/"+("" if path=="." else path+"/")
    if 'rel="canonical"' not in page:
        page=page.replace("</head>",'<link rel="canonical" href="'+escape(url)+'"/></head>',1)
    f.write_text(page)
    urls.append(url)
if len(urls)<14:raise SystemExit("Missing production pages")
(out/"sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+escape(u)+'</loc></url>' for u in urls)+'</urlset>')
print("Verified public HTML and generated sitemap:",len(urls))

# Next static content hashes/build IDs change when bytes change. These URLs can
# be cached by browsers indefinitely without delaying new published content.
# Branding images are repository assets rather than CMS media; keep their
# finite browser freshness short, and preserve existing Worker routing.
headers=out/"_headers"
existing=headers.read_text()
cache_rules=[
    ("/_next/static/*","public, max-age=31536000, immutable"),
    *[(f"/{name}","public, max-age=300, must-revalidate")
      for name in ("neo.png","neo.webp","neo.jpeg","neo1.png","accord6.webp",
                   "logo-ss-long.png","logo-ss.png","logo-solusi.png",
                   "favicon.svg","favicon-16x16.png","apple-touch-icon.png",
                   "solusi.jpeg") if (out/name).is_file()]
]
# Avoid duplicate Cache-Control directives if the export is validated again.
existing_patterns=set(line.strip() for line in existing.splitlines() if line.startswith("/"))
additions="".join(f"{path}\n  Cache-Control: {value}\n" for path,value in cache_rules
                  if path not in existing_patterns)
if additions:headers.write_text(existing.rstrip()+"\n"+additions)
print("Applied bounded public asset cache directives:",len(cache_rules))
