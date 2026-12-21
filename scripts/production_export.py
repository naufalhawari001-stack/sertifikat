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
