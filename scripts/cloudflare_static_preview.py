"""Fetch only published D1 content and verified public media into an isolated build."""
import hashlib,json,os,pathlib,re,sys,time
ROOT=pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/"cloudflare"/"cms"))
from copy_snapshot import DB_ID,BUCKET,sql,request,object_url,require,Stop,valid_media
from provision_staging import verify_account,api

MIME_EXT={"image/jpeg":"jpg","image/jpg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif","image/bmp":"bmp","application/pdf":"pdf","application/msword":"doc","application/vnd.ms-excel":"xls","application/vnd.ms-powerpoint":"ppt","application/vnd.openxmlformats-officedocument.wordprocessingml.document":"docx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"xlsx","application/vnd.openxmlformats-officedocument.presentationml.presentation":"pptx"}
def prepare():
    verify_account()
    for attempt in range(40):
        state=sql("SELECT state,document_count,asset_count,asset_bytes FROM cms_source_snapshot WHERE singleton=1")
        if len(state)==1 and state[0]["state"]=="verified": break
        if attempt==39: raise Stop("Verified snapshot required before site preview.")
        time.sleep(10)
    snapshot=state[0]
    require(snapshot["asset_bytes"]<=2*1024**3,"Media budget exceeded.")
    for table,name in [("cms_source_records","document_count"),("cms_assets","asset_count")]:
        require(sql("SELECT COUNT(*) AS n FROM "+table)[0]["n"]==snapshot[name],"Snapshot count mismatch.")
    assets=sql("SELECT id,object_key,mime,bytes,sha256 FROM cms_assets WHERE state='ready' ORDER BY id")
    require(len(assets)==snapshot["asset_count"],"Unverified media present.")
    docs=sql("SELECT published_json FROM cms_documents WHERE published_json IS NOT NULL ORDER BY id")
    records=[json.loads(row["published_json"]) for row in docs]
    require(all(not d.get("_id","").startswith(("drafts.","versions.")) for d in records),"Nonpublic records rejected.")
    source_assets=sql("SELECT source_id,raw_json FROM cms_source_records WHERE source_type IN ('sanity.imageAsset','sanity.fileAsset')")
    asset_docs={r["source_id"]:json.loads(r["raw_json"]) for r in source_assets}
    target=ROOT/"public"/"migrated-media"
    require(not target.exists(),"Build media directory already exists.")
    target.mkdir(parents=True)
    host="https://solusi-sertifikat-web-preview.naufalhawari001.workers.dev"
    for a in assets:
        ident=a["id"];mime=a["mime"];n=a["bytes"]
        require(re.fullmatch(r"[A-Za-z0-9_.-]{1,200}",ident) and a["object_key"]=="source-"+ident,"Invalid media identifier.")
        require(mime in MIME_EXT and 0<n<=25*1024**2,"Static asset limit or unsupported type. Stop.")
        data=request(object_url(a["object_key"]),{"Authorization":"Bearer "+os.environ["CLOUDFLARE_API_TOKEN"],"Accept-Encoding":"identity"},limit=n,expected=n,label="R2 preview media")
        require(hashlib.sha256(data).hexdigest()==a["sha256"] and valid_media(data,mime),"Media verification failed during build.")
        filename=ident+"."+MIME_EXT[mime]
        (target/filename).write_bytes(data)
        d=asset_docs[ident]
        d["url"]=host+"/migrated-media/"+filename
        d["mimeType"]=mime;d["size"]=n
        records.append(d)
    build=ROOT/".cloudflare-build"
    build.mkdir(exist_ok=True)
    (build/"snapshot.json").write_text(json.dumps(records,ensure_ascii=False))
    print(f"Prepared {len(docs)} published documents and {len(assets)} verified media for private build inputs.")
if __name__=="__main__":
    try: prepare()
    except Stop as e: raise SystemExit(str(e)) from None
