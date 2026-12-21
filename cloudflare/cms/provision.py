"""Provision only the separate CMS D1 database. Never enable paid products."""
import pathlib, re, sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent.parent/"registration"))
from provision_staging import api, verify_account, fail
verify_account()
name="sertifikat-cms"
rows=api("/d1/database?name="+name)["result"]
if not isinstance(rows,list): fail("Unexpected D1 response")
matches=[x for x in rows if x.get("name")==name]
if len(matches)>1: fail("Duplicate CMS database. Stop.")
db=matches[0] if matches else api("/d1/database","POST",{"name":name,"primary_location_hint":"apac"})["result"]
uid=db.get("uuid","")
if not re.fullmatch(r"[a-fA-F0-9-]{36}",uid): fail("Invalid CMS database ID")
root=pathlib.Path(__file__).resolve().parent
(root/".wrangler.cms.toml").write_text(f'''name = "solusi-sertifikat-cms-migration"
compatibility_date = "2026-01-01"
[[d1_databases]]
binding = "CMS_DB"
database_name = "{name}"
database_id = "{uid}"
migrations_dir = "migrations"
''')
print("CMS D1 database ready: "+uid)
