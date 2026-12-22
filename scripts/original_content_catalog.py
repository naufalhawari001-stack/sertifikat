"""Generate a safe editable-content catalogue from the exact exported layout.
No original HTML is changed. Previews contain no scripts and no form actions.
"""
from html.parser import HTMLParser
from html import escape
from pathlib import Path
from urllib.parse import urlparse, unquote
import hashlib, json, re, sys

WEB="https://www.solusi-sertifikat.com"
OUT=Path("out")
DEST=OUT/"_ss"/"original"
VOID=set("area base br col embed hr img input link meta param source track wbr".split())
SKIP=set("script style noscript svg math template input select textarea option form iframe canvas object embed".split())
IMAGE=re.compile(r"^/[a-zA-Z0-9_./%()+ -]{1,240}\.(?:jpe?g|png|webp|gif|avif|bmp|svg|ico)$",re.I)
SAFE_ROUTE=re.compile(r"^/(?:[a-z0-9][a-z0-9_-]*(?:/[a-z0-9][a-z0-9_-]*)*)?$")
class Node:
    def __init__(self,tag,attrs=()):
        self.tag=tag
        self.attrs=dict(attrs)
        self.children=[]
    def elements(self):
        return (c for c in self.children if isinstance(c,Node))
class Parser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root=Node("document")
        self.stack=[self.root]
    def handle_starttag(self,tag,attrs):
        n=Node(tag,attrs);self.stack[-1].children.append(n)
        if tag not in VOID:self.stack.append(n)
    def handle_startendtag(self,tag,attrs):
        self.handle_starttag(tag,attrs)
        if tag not in VOID:self.handle_endtag(tag)
    def handle_endtag(self,tag):
        for i in range(len(self.stack)-1,0,-1):
            if self.stack[i].tag==tag:
                del self.stack[i:];break
    def handle_data(self,data):
        c=self.stack[-1].children
        if c and isinstance(c[-1],str): c[-1]+=data
        else:c.append(data)
    def handle_comment(self,data):
        # Preserve React text node boundaries, but not comment contents.
        self.stack[-1].children.append(None)
def find(n,tag):
    if n.tag==tag:return n
    for child in n.elements():
        v=find(child,tag)
        if v:return v
    return None
def text(n):
    return " ".join(v.strip() if isinstance(v,str) else text(v) if isinstance(v,Node) else "" for v in n.children).strip()
def section_name(n,fallback):
    h=next((find(n,t) for t in ("h1","h2","h3","h4") if find(n,t)),None)
    if h and text(h):return text(h)[:85]
    return fallback
def local_image(v):
    if not v:return ""
    p=urlparse(v)
    if p.scheme or p.netloc:
        if p.scheme!="https" or p.netloc not in ("www.solusi-sertifikat.com","solusi-sertifikat.com"):return ""
        v=p.path
    if not IMAGE.fullmatch(v) or v.startswith("//") or ".." in unquote(v).split("/") or v.startswith(("/_ss/","/admin/","/api/")):return ""
    return v
def route_id(route):return hashlib.sha256(route.encode()).hexdigest()[:20]
def collect(root,scope,route):
    fields=[]
    def emit(path,tag,kind,source,group,index=0):
        if not source or len(source)>6000:return
        ident=hashlib.sha256(json.dumps([scope,path,kind,index],separators=(",",":")).encode()).hexdigest()[:24]
        fields.append({"id":ident,"scope":scope,"path":path,"tag":tag,"kind":kind,"index":index,"source":source,"group":group})
    def walk(n,path,group,first=False):
        a=n.attrs
        if n.tag=="iframe" and a.get("src","").startswith(("https://www.google.com/maps/","https://maps.google.com/","https://www.youtube.com/embed/","https://www.youtube-nocookie.com/embed/")):
            emit(path,n.tag,"embed",a["src"],group);return
        if n.tag in SKIP or (n.tag in ("header","footer") and not first) or "data-home-hero" in a or "data-ss-footer-stats" in a or a.get("id") in ("visitor-counter","ss-visitor-stats"):return
        if n.tag=="section":group=section_name(n,"Bagian "+str(len(fields)+1))
        counter=a.get("data-original-count")
        if counter and counter.isdigit():emit(path,n.tag,"counter",counter,group)
        else:
            for i,t in enumerate([c for c in n.children if isinstance(c,str)]):
                v=t.strip()
                if v and re.search(r"[\w\d]",v):emit(path,n.tag,"text",v,group,i)
        if n.tag=="img":
            src=a.get("src")
            if local_image(src):emit(path,n.tag,"image",src,group)
            if a.get("alt"):emit(path,n.tag,"alt",a["alt"],group)
        if n.tag=="a" and a.get("href") and a["href"]!="#" and not a["href"].lower().startswith(("javascript:","data:")):
            emit(path,n.tag,"link",a["href"],group)
        if a.get("data-original-video"):emit(path,n.tag,"video",a["data-original-video"],group)
        style=a.get("style") or ""
        m=re.search(r"background-image\s*:\s*url\(\s*['\"]?([^)'\"]+)['\"]?\s*\)",style,re.I)
        if not m:m=re.search(r"bg-\[url\(['\"]?([^)'\"]+)['\"]?\)\]",a.get("class") or "")
        if m and local_image(m.group(1)):emit(path,n.tag,"background",m.group(1),group)
        counts={}
        for child in n.elements():
            i=counts.get(child.tag,0);counts[child.tag]=i+1
            walk(child,path+[f"{child.tag}:{i}"],group)
    walk(root,[],{"header":"Header","footer":"Footer","main":"Konten halaman","body":"Konten halaman"}[scope],True)
    if len(fields)>1800:raise RuntimeError(f"Too many fields on {route}: {len(fields)}")
    return fields
def render(n):
    if n is None:return "<!-- -->"
    if isinstance(n,str):return escape(n,quote=False)
    if n.tag=="document":return "".join(render(c) for c in n.children)
    if n.tag in ("script","noscript","base","object","embed") or n.tag=="meta" and "http-equiv" in n.attrs:return ""
    attrs=[]
    for k,v in n.attrs.items():
        if k.startswith("on") or k in ("action","formaction","srcdoc","nonce"):continue
        if n.tag=="link" and k=="href" and n.attrs.get("rel")!="stylesheet":continue
        # All original animation wrappers are visible in non-scripted preview.
        if k=="class" and v and "opacity-0 translate-y-10" in v:v=v.replace("opacity-0 translate-y-10","")
        attrs.append(" "+k+('="'+escape(v,quote=True)+'"' if v is not None else ""))
    if n.tag=="link" and n.attrs.get("rel")!="stylesheet":return ""
    body="".join((c if n.tag=="style" and isinstance(c,str) else render(c)) for c in n.children)
    return "<"+n.tag+"".join(attrs)+">"+("" if n.tag in VOID else body+"</"+n.tag+">")
def write_json(file,obj):
    file.write_text(json.dumps(obj,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
def build():
    DEST.mkdir(parents=True,exist_ok=True)
    index=[];images=set()
    for file in sorted(OUT.rglob("index.html")):
        rel=file.parent.relative_to(OUT).as_posix()
        route="/" if rel=="." else "/"+rel
        if not SAFE_ROUTE.fullmatch(route) or any(x.startswith("_") for x in rel.split("/")) or route in ("/404","/pendaftaran"):continue
        p=Parser();p.feed(file.read_text(encoding="utf-8"))
        base="<base href=\""+WEB+route+("" if route=="/" else "/")+"\"><meta name=\"robots\" content=\"noindex,nofollow\">"
        preview="<!doctype html>"+render(p.root)
        preview=preview.replace("<head>","<head>"+base,1)
        body=find(p.root,"body")
        if not body:continue
        root=find(p.root,"main")
        scopes=[(route,"main" if root else "body",root or body)]
        if route=="/":
            for scope in ("header","footer"):
                n=find(body,scope)
                if n:scopes.append(("@"+scope,scope,n))
        h=find(p.root,"title");title=text(h) if h else route
        for key,scope,n in scopes:
            fields=collect(n,scope,key)
            if not fields:continue
            ident=route_id(key)
            entry={"key":key,"id":ident,"title":("Header website" if key=="@header" else "Footer website" if key=="@footer" else title[:170]),"route":route,"count":len(fields)}
            index.append(entry)
            write_json(DEST/(ident+".json"),{"entry":entry,"fields":fields})
            (DEST/(ident+".html")).write_text(preview,encoding="utf-8")
            for f in fields:
                if f["kind"] in ("image","background") and local_image(f["source"]):images.add(local_image(f["source"]))
    if len(index)<12 or not any(x["key"]=="/" for x in index):raise RuntimeError("Missing original pages")
    write_json(DEST/"index.json",{"entries":index,"images":sorted(images)})
    print("Original visual CMS:",len(index),"editors,",sum(x["count"] for x in index),"fields,",len(images),"images")
if __name__=="__main__":build()
