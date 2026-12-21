"""Verify the immutable migration inputs before enabling editorial controls."""
import io, os, json, sys, zipfile
from pathlib import Path
from cloudflare_static_preview import prepare, ROOT
from copy_snapshot import sql, sha, canonical, require, request, object_url, BUCKET, r2_objects, Stop

def verify():
    if "--activate" not in sys.argv: prepare()  # verifies account, D1 snapshot and each R2 checksum and file signature
    snap, = sql("SELECT * FROM cms_source_snapshot WHERE singleton=1 AND state='verified'")
    docs = sql("SELECT id,published_json FROM cms_documents ORDER BY id")
    rows = sql("SELECT source_id,raw_json,sha256 FROM cms_source_records ORDER BY source_id")
    require(len(docs)==63 and snap['asset_count']==81 and len(rows)==snap['document_count'], "Unexpected inventory")
    require(all(sha(r['raw_json'])==r['sha256'] for r in rows), "Archive hash mismatch")
    require(sha(canonical(sorted((r['source_id'],r['sha256']) for r in rows)))==snap['digest'], "Source digest mismatch")
    by_id={r['source_id']:r['raw_json'] for r in rows}
    require(all(d['published_json']==by_id.get(d['id']) for d in docs), "Published records diverged")
    require(snap['asset_bytes']<200*1024**2,"Manual review needed for large backup")
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w',compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr('source.ndjson','\n'.join(by_id.values())+'\n')
        z.writestr('snapshot.json',canonical(snap))
        z.writestr('assets.json',canonical(sql('SELECT * FROM cms_assets ORDER BY id')))
        for f in sorted((ROOT/'public/migrated-media').iterdir()):
            z.write(f,'media/'+f.name)
    data=buf.getvalue()
    key='backup-'+snap['digest']+'.zip'
    objects=r2_objects(BUCKET)
    auth={'Authorization':'Bearer '+os.environ['CLOUDFLARE_API_TOKEN']}
    if key not in objects:
        require(sum(objects.values())+len(data)<2*1024**3,'R2 budget exceeded')
        request(object_url(key),{**auth,'Content-Type':'application/zip','If-None-Match':'*'},'PUT',data)
    saved=request(object_url(key),{**auth,'Accept-Encoding':'identity'},limit=250*1024**2)
    with zipfile.ZipFile(io.BytesIO(saved)) as archive, zipfile.ZipFile(buf) as expected:
        require(archive.namelist()==expected.namelist() and all(archive.read(n)==expected.read(n) for n in expected.namelist()),'Backup verification failed')
    print('Verified 63 CMS documents, 81 media, source digest and private backup readback. ZIP SHA256:',sha(saved),flush=True)
    if '--activate' in sys.argv:
        for table,fields in [('cms_settings','migration_verified=1,writes_paused=0'),('cms_builder_settings','paused=0')]:
            out=sql(f"UPDATE {table} SET {fields} WHERE singleton=1 AND EXISTS(SELECT 1 FROM cms_source_snapshot WHERE singleton=1 AND state='verified' AND digest=?) RETURNING singleton",(snap['digest'],))
            require(len(out)==1,'Editor activation failed')
        print('Editorial controls enabled. Registration remains closed.')

if __name__=='__main__':
    try: verify()
    except Stop as exc: raise SystemExit(str(exc)) from None
