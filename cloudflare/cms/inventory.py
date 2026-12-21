"""Read-only Sanity inventory. Never emits document content, identifiers, or credentials."""
import collections
import json
import os
import re
import urllib.request
import urllib.error

MAX_EXPORT = 40 * 1024 * 1024
MAX_DOCUMENT = 2 * 1024 * 1024
CMS_TYPES = {"post","layanan","gallery","videoDoc","promo","dokumen","contact","client","about","home","page","settings","navigation","category","author"}
ASSET_TYPES = {"sanity.imageAsset","sanity.fileAsset"}

def inventory():
    project, dataset, token = (os.environ.get(k,"") for k in ("SANITY_PROJECT_ID","SANITY_DATASET","SANITY_READ_TOKEN"))
    token=token.strip()
    if token and (not token.isascii() or any(c.isspace() for c in token) or token.startswith(("SANITY_API_TOKEN=","SANITY_READ_TOKEN=","Bearer ")) or token[0] in ('"',"'")):
        raise SystemExit("Sanity secret has invalid format: save only the token value, without variable name, quotes or whitespace.")
    if not all((project,dataset)):
        raise SystemExit("Sanity project or dataset is missing.")
    version=os.environ.get("SANITY_API_VERSION","2024-01-01")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}",version):
        raise SystemExit("Invalid Sanity API version.")
    if not token:
        print("Public-only inventory: drafts and private records cannot be verified. Full migration requires SANITY_READ_TOKEN.")
    if not re.fullmatch(r"[a-z0-9]{4,32}",project) or not re.fullmatch(r"[a-z0-9_-]{1,64}",dataset):
        raise SystemExit("Invalid Sanity project or dataset identifier.")
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            raise urllib.error.HTTPError(req.full_url,code,"Redirect refused",headers,fp)
    url=f"https://{project}.api.sanity.io/v{version}/data/export/{dataset}"
    headers={"User-Agent":"SolusiSertifikat-Migration/1.0"}
    if token: headers["Authorization"]="Bearer "+token
    request=urllib.request.Request(url,headers=headers)
    stats=collections.Counter(); known=collections.Counter(); refs=set(); assets={}; total=0; ids=set(); unknown=0
    def traverse(x,depth=0):
        if depth>60: raise ValueError("Nesting limit")
        if isinstance(x,dict):
            ref=x.get("_ref")
            if isinstance(ref,str) and ref.startswith(("image-","file-")): refs.add(ref)
            for v in x.values(): traverse(v,depth+1)
        elif isinstance(x,list):
            for v in x: traverse(v,depth+1)
    try:
        with urllib.request.build_opener(NoRedirect).open(request,timeout=60) as response:
            while True:
                line=response.readline(MAX_DOCUMENT+1)
                if not line: break
                total+=len(line)
                if len(line)>MAX_DOCUMENT or total>MAX_EXPORT: raise ValueError("Export exceeds inventory safety limit; use offline export.")
                d=json.loads(line)
                if not isinstance(d,dict): raise ValueError("Unexpected export record")
                ident,typ=d.get("_id"),d.get("_type")
                if not isinstance(ident,str) or not isinstance(typ,str) or ident in ids: raise ValueError("Invalid or duplicate document")
                ids.add(ident)
                if typ in ASSET_TYPES:
                    size=d.get("size")
                    if not isinstance(size,int) or size<=0: raise ValueError("Asset size metadata missing")
                    assets[ident]=size
                    stats["asset_records"]+=1
                else:
                    state="drafts" if ident.startswith("drafts.") else "release_versions" if ident.startswith("versions.") else "published_or_system"
                    stats[state]+=1
                    if typ in CMS_TYPES: known[typ]+=1
                    else: unknown+=1
                    traverse(d)
    except urllib.error.HTTPError as err:
        raise SystemExit(f"Sanity export failed: HTTP {err.code}. Check read-only token.") from None
    except (ValueError,OSError,TypeError) as err:
        safe_reasons=["Nesting limit","Export exceeds inventory safety limit; use offline export.","Unexpected export record","Invalid or duplicate document","Asset size metadata missing"]
        reason=str(err) if str(err) in safe_reasons else ("Invalid HTTP authorization header" if "header value" in str(err).lower() else type(err).__name__)
        raise SystemExit(f"Sanity inventory stopped: {reason}. No content migrated.") from None
    missing=len(refs-assets.keys()); size=sum(assets.values())
    print("Inventory only; no data copied or deleted.")
    print("Scope: authenticated" if token else "Scope: public-only; not a complete export")
    print(json.dumps({"counts":dict(stats),"known_types":dict(known),"other_records":unknown,"json_bytes":total,"asset_bytes":size,"missing_asset_metadata":missing},sort_keys=True))
    if missing: raise SystemExit("Asset references missing from export; migration must not proceed.")
    if size>2*1024**3: raise SystemExit("Asset estimate exceeds initial 2 GiB CMS allocation; review quota before import.")
if __name__=="__main__": inventory()
