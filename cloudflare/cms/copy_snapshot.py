"""Public-only, private, restart-safe initial snapshot copy; no production cutover."""
import collections
import hashlib
import json
import os
import pathlib
import re
import sys
import time
import tempfile
import io
import zipfile
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent.parent/"registration"))
from provision_staging import api, verify_account, BASE

PROJECT="zf9y0slv"
DATASET="production"
VERSION="2024-01-01"
DB_ID="0896659a-24cd-46ba-91b0-a4a20131aa0a"
BUCKET="sertifikat-cms-media-private"
REG_BUCKET="sertifikat-pendaftaran-private"
MAX_BYTES=2*1024**3
MAX_FILE=100*1024**2
MAX_JSON=40*1024**2
MAX_LINES=1000
MAX_DOC=512*1024
TYPES={"post","layanan","gallery","videoDoc","promo","dokumen","contact","client","about","home","page","settings","navigation","category","author"}
ASSET_TYPES={"sanity.imageAsset","sanity.fileAsset"}
ID_RE=re.compile(r"[A-Za-z0-9_-][A-Za-z0-9_.-]{0,199}")
class Stop(Exception): pass
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        raise Stop("Unexpected redirect refused.")
OPENER=urllib.request.build_opener(NoRedirect)
def require(ok,reason):
    if not ok: raise Stop(reason)
def canonical(value):
    return json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False)
def sha(data):
    if isinstance(data,str): data=data.encode()
    return hashlib.sha256(data).hexdigest()
def now(): return str(int(time.time()*1000))
def request(url,headers=None,method="GET",body=None,limit=1_000_000,expected=None,label="remote"):
    try:
        req=urllib.request.Request(url,headers={"User-Agent":"SolusiSertifikat-Migration/1.0",**(headers or {})},method=method,data=body)
        with OPENER.open(req,timeout=90) as r:
            out=r.read(limit+1)
    except urllib.error.HTTPError as exc:
        raise Stop(f"Remote {method} request failed: HTTP {exc.code}. No data logged.") from None
    except (OSError,ValueError):
        raise Stop("Remote request failed safely.") from None
    require(len(out)<=limit,f"{label}: response exceeds limit ({len(out)} > {limit} bytes).")
    if expected is not None: require(len(out)==expected,f"{label}: length mismatch (received {len(out)}, expected {expected} bytes).")
    return out
def refs(value,depth=0):
    require(depth<=60,"Excessive document nesting.")
    if isinstance(value,dict):
        if isinstance(value.get("_ref"),str) and value["_ref"].startswith(("image-","file-")):
            yield value["_ref"]
        for child in value.values(): yield from refs(child,depth+1)
    elif isinstance(value,list):
        for child in value: yield from refs(child,depth+1)
def plan(raw):
    require(0<len(raw)<=MAX_JSON,"Invalid source export size.")
    records={}; assets={}; groups={}; referenced=set(); states=collections.Counter()
    for line in raw.splitlines():
        require(len(line)<=MAX_DOC and len(records)<MAX_LINES,"Source export exceeds per-record or count limit.")
        d=json.loads(line)
        require(isinstance(d,dict),"Invalid source record.")
        ident,typ=d.get("_id"),d.get("_type")
        require(isinstance(ident,str) and ID_RE.fullmatch(ident) and isinstance(typ,str) and len(typ)<=128 and ident not in records,"Invalid or duplicate source identifier.")
        text=canonical(d);records[ident]=(typ,text,sha(text))
        if typ in ASSET_TYPES:
            size,mime,url=d.get("size"),d.get("mimeType"),d.get("url")
            require(type(size) is int and 0<size<=MAX_FILE,"Asset size exceeds migration safety limit.")
            require(isinstance(mime,str) and re.fullmatch(r"[A-Za-z0-9.+_-]+/[A-Za-z0-9.+_-]+",mime),"Invalid asset MIME metadata.")
            require(isinstance(url,str),"Asset URL missing.")
            u=urllib.parse.urlsplit(url)
            folder="images" if typ=="sanity.imageAsset" else "files"
            prefix=f"/{folder}/{PROJECT}/{DATASET}/"
            require(u.scheme=="https" and u.netloc=="cdn.sanity.io" and u.path.startswith(prefix) and len(u.path)>len(prefix) and "/" not in u.path[len(prefix):] and not u.query and not u.fragment,"Asset source outside approved Sanity CDN.")
            require(ident.startswith("image-" if folder=="images" else "file-"),"Unexpected asset identifier.")
            assets[ident]=(size,mime,url)
        else:
            referenced.update(refs(d))
            if ident.startswith("versions."):
                states["release_versions"]+=1;continue
            draft=ident.startswith("drafts.")
            state="draft" if draft else "published"
            states[state]+=1
            if typ not in TYPES: continue
            docid=ident[7:] if draft else ident
            require(ID_RE.fullmatch(docid) and not docid.startswith(("drafts.","versions.")),"Invalid canonical ID.")
            group=groups.setdefault(docid,{"type":typ})
            require(group["type"]==typ and state not in group,"Conflicting CMS document variants.")
            group[state]=text
    require(set(referenced)<=set(assets),"Export has missing asset references.")
    size=sum(x[0] for x in assets.values())
    require(size<=MAX_BYTES,"CMS 2 GiB import allocation exceeded.")
    require(len(assets)<=500,"Initial import operation allowance exceeded.")
    digest=sha(canonical(sorted((k,v[2]) for k,v in records.items())))
    return records,assets,groups,states,digest,size
def sql(statement,params=()):
    out=api(f"/d1/database/{DB_ID}/query","POST",{"sql":statement,"params":[str(p) for p in params]})["result"]
    require(isinstance(out,list) and len(out)==1 and out[0].get("success") is True,"D1 query not verified.")
    return out[0].get("results") or []
def r2_objects(bucket):
    out=api(f"/r2/buckets/{bucket}/objects?per_page=1000")
    info=out.get("result_info") or {}
    require(not info.get("is_truncated") and not info.get("cursor"),"R2 listing truncated; review quota.")
    result=out.get("result")
    require(isinstance(result,list),"Unexpected R2 object list.")
    require(all(isinstance(x.get("key"),str) and type(x.get("size")) is int and x["size"]>=0 for x in result),"Invalid R2 object size metadata.")
    return {x["key"]:x["size"] for x in result}
def provision_bucket():
    listed=api("/r2/buckets")["result"]
    require(isinstance(listed,dict) and isinstance(listed.get("buckets"),list) and not listed.get("cursor"),"Unexpected R2 bucket list.")
    names={b.get("name") for b in listed["buckets"]}
    require(REG_BUCKET in names and names<={REG_BUCKET,BUCKET},"Unexpected buckets in dedicated account; review quota.")
    if BUCKET not in names: api("/r2/buckets","POST",{"name":BUCKET})
    for bucket in [REG_BUCKET,BUCKET]:
        managed=api(f"/r2/buckets/{bucket}/domains/managed")["result"]
        custom=api(f"/r2/buckets/{bucket}/domains/custom")["result"]
        require(managed.get("enabled") is False and custom.get("domains")==[],"R2 must remain private.")
        details=api(f"/r2/buckets/{bucket}")["result"]
        storage=details.get("storage_class") or details.get("storageClass")
        require(isinstance(storage,str) and storage.lower()=="standard","Standard storage must be verified.")
    print("Both R2 buckets are private, Standard, and dedicated.",flush=True)
def object_url(key):
    return BASE+"/r2/buckets/"+BUCKET+"/objects/"+urllib.parse.quote(key,safe="")
def valid_media(data,mime):
    m=mime.lower()
    if m in ("image/jpeg","image/jpg"): return data.startswith(b"\xff\xd8\xff")
    if m=="image/png": return data.startswith(b"\x89PNG\r\n\x1a\n")
    if m=="image/webp": return data[:4]==b"RIFF" and data[8:12]==b"WEBP"
    if m=="image/gif": return data[:6] in (b"GIF87a",b"GIF89a")
    if m=="image/avif": return data[4:8]==b"ftyp" and data[8:12] in (b"avif",b"avis",b"mif1")
    if m=="image/bmp": return data.startswith(b"BM")
    if m=="application/pdf": return b"%PDF-" in data[:1024]
    if m in ("application/msword","application/vnd.ms-excel","application/vnd.ms-powerpoint"):
        return data.startswith(bytes.fromhex("d0cf11e0a1b11ae1"))
    if m.startswith("application/vnd.openxmlformats-officedocument."):
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                names=z.namelist()
                return "[Content_Types].xml" in names and any(x.startswith(("word/","xl/","ppt/")) for x in names)
        except (ValueError,zipfile.BadZipFile): return False
    return False

def fetch_media(assets,records,directory):
    actual={}; total=0; size_mismatches=0; original_hash_mismatches=0; mime_mismatches=0
    for index,(ident,(declared,mime,url)) in enumerate(assets.items(),1):
        data=request(url,{"Accept-Encoding":"identity"},limit=MAX_FILE,label=f"Sanity asset {index}")
        require(len(data)>0,f"Sanity asset {index}: empty source file.")
        actual_mime=mime
        if not valid_media(data,mime):
            # CDN may serve a different raster encoding. Confirm the actual image signature.
            candidates=["image/jpeg","image/png","image/webp","image/gif","image/avif","image/bmp"] if mime.lower().startswith("image/") else []
            actual_mime=next((x for x in candidates if valid_media(data,x)),None)
            require(actual_mime is not None,f"Sanity asset {index}: source file signature cannot be verified ({mime}).")
            mime_mismatches+=1
        h=sha(data); actual_size=len(data)
        meta=json.loads(records[ident][1])
        source_hash=meta.get("sha1hash")
        hash_diff=isinstance(source_hash,str) and re.fullmatch(r"[a-f0-9]{40}",source_hash) and hashlib.sha1(data).hexdigest()!=source_hash
        if actual_size!=declared or hash_diff or actual_mime!=mime:
            repeated=request(url,{"Accept-Encoding":"identity"},limit=MAX_FILE,label=f"Sanity asset {index} second read")
            require(sha(repeated)==h,"Source media is unstable; stop before copying.")
        if actual_size!=declared: size_mismatches+=1
        if hash_diff: original_hash_mismatches+=1
        total+=actual_size
        require(total<=MAX_BYTES,"Actual media exceeds 2 GiB import budget.")
        path=pathlib.Path(directory)/ident
        path.write_bytes(data)
        actual[ident]=(actual_size,actual_mime,h,path)
        if index%20==0: print(f"Preflight verified {index}/{len(assets)} source media.",flush=True)
    print(f"Source media preflight: {total} actual bytes; {size_mismatches} size metadata differences; {original_hash_mismatches} SHA-1 metadata differences; {mime_mismatches} raster encoding differences. Source metadata preserved.",flush=True)
    return actual,total

def copy():
    cloud_token=os.environ.get("CLOUDFLARE_API_TOKEN","")
    require(bool(cloud_token),"Cloudflare token missing.")
    # User explicitly selected published/public content only. Never use Sanity credentials.
    raw=request(f"https://{PROJECT}.api.sanity.io/v{VERSION}/data/export/{DATASET}",limit=MAX_JSON)
    records,assets,groups,states,digest,size=plan(raw)
    require(states.get("draft",0)==0 and states.get("release_versions",0)==0 and all(not k.startswith(("drafts.","versions.")) for k in records),"Public snapshot unexpectedly contains nonpublic variants. Stop.")
    print(f"Public-only snapshot: {len(records)} source records, {len(groups)} CMS documents, {len(assets)} assets, {size} bytes. Drafts excluded.",flush=True)
    verify_account()
    matches=api("/d1/database?name=sertifikat-cms")["result"]
    require(len(matches)==1 and matches[0].get("uuid")==DB_ID,"Unexpected CMS D1 target.")
    guard=sql("SELECT writes_paused,migration_verified FROM cms_settings WHERE singleton=1")
    require(len(guard)==1 and guard[0]["writes_paused"]==1 and guard[0]["migration_verified"]==0,"CMS must be closed to writes and publication.")
    saved=sql("SELECT digest,state FROM cms_source_snapshot WHERE singleton=1")
    if saved:
        require(saved[0]["digest"]==digest,"Source changed since the initial snapshot. Reconciliation required; no overwrite.")
    else:
        for table in ["cms_documents","cms_assets","cms_source_records","cms_public_assets"]:
            require(sql("SELECT COUNT(*) AS n FROM "+table)[0]["n"]==0,"CMS destination not empty; stop before overwriting.")
    provision_bucket()
    reg=r2_objects(REG_BUCKET)
    prior=r2_objects(BUCKET)
    temp=tempfile.TemporaryDirectory(prefix="sertifikat-media-")
    actual_assets,size=fetch_media(assets,records,temp.name)
    expected={"source-"+ident:asset[0] for ident,asset in actual_assets.items()}
    require(set(prior)<=set(expected) and all(expected[k]==v for k,v in prior.items()),"Unexpected existing CMS media; stop.")
    require(sum(reg.values())<=1024**3 and size+sum(reg.values())<=3*1024**3,"Combined storage budget exceeded.")
    if not saved:
        require(not prior,"Nonempty media bucket without matching snapshot; stop.")
        sql("INSERT INTO cms_source_snapshot(singleton,digest,document_count,asset_count,asset_bytes,state,updated_at) VALUES(1,?,?,?,?,'copying',?)",(digest,len(records),len(assets),size,now()))
    sql("UPDATE cms_source_snapshot SET asset_bytes=?,updated_at=? WHERE singleton=1 AND digest=? AND state='copying'",(size,now(),digest))
    auth={"Authorization":"Bearer "+cloud_token}
    uploaded=0
    for ident,(n,mime,h,path) in actual_assets.items():
        key="source-"+ident
        data=path.read_bytes()
        require(sha(data)==h,"Local staged media changed.")
        o=object_url(key)
        if key not in prior:
            response=request(o,{**auth,"Content-Type":mime},"PUT",data,limit=1_000_000)
            require(json.loads(response).get("success") is True,"R2 upload could not be confirmed.")
        actual=request(o,{**auth,"Accept-Encoding":"identity"},limit=n,expected=n,label=f"R2 readback {uploaded+1}")
        require(sha(actual)==h,"R2 checksum verification failed.")
        sql("INSERT OR IGNORE INTO cms_assets(id,object_key,mime,bytes,sha256,state,created_at) VALUES(?,?,?,?,?,'ready',?)",(ident,key,mime,n,h,now()))
        stored=sql("SELECT object_key,mime,bytes,sha256,state FROM cms_assets WHERE id=?",(ident,))
        require(stored==[{"object_key":key,"mime":mime,"bytes":n,"sha256":h,"state":"ready"}],"CMS asset record mismatch.")
        uploaded+=1
        if uploaded%20==0: print(f"Verified {uploaded}/{len(assets)} media objects.",flush=True)
    for ident,(typ,text,h) in records.items():
        sql("INSERT OR IGNORE INTO cms_source_records(source_id,source_type,raw_json,sha256) VALUES(?,?,?,?)",(ident,typ,text,h))
        stored=sql("SELECT source_type,raw_json,sha256 FROM cms_source_records WHERE source_id=?",(ident,))
        require(stored==[{"source_type":typ,"raw_json":text,"sha256":h}],"Archived source record mismatch.")
    for ident,group in groups.items():
        pub=group.get("published","");draft=group.get("draft","")
        sql("INSERT OR IGNORE INTO cms_documents(id,type,published_json,draft_json,updated_at) VALUES(?,?,NULLIF(?,''),NULLIF(?,''),?)",(ident,group["type"],pub,draft,now()))
        stored=sql("SELECT type,published_json,draft_json FROM cms_documents WHERE id=?",(ident,))
        require(stored==[{"type":group["type"],"published_json":pub or None,"draft_json":draft or None}],"CMS document copy mismatch.")
    require(r2_objects(BUCKET)==expected,"Final R2 media inventory mismatch.")
    for table,n in [("cms_source_records",len(records)),("cms_documents",len(groups)),("cms_assets",len(assets)),("cms_public_assets",0)]:
        require(sql("SELECT COUNT(*) AS n FROM "+table)[0]["n"]==n,"Final database count mismatch.")
    sql("UPDATE cms_source_snapshot SET state='verified',updated_at=? WHERE singleton=1 AND digest=?",(now(),digest))
    require(sql("SELECT state FROM cms_source_snapshot WHERE singleton=1")==[{"state":"verified"}],"Snapshot verification marker missing.")
    temp.cleanup()
    print(f"Verified private copy: {len(groups)} CMS documents; {len(records)} raw records; {len(assets)} verified media files; {size} bytes. Publication remains locked.",flush=True)
if __name__=="__main__":
    try: copy()
    except Stop as exc: raise SystemExit(str(exc)) from None
    except (ValueError,KeyError,TypeError,IndexError): raise SystemExit("Unexpected source or destination response; stopped without exposing content.") from None
