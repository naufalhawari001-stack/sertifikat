"""Additive, idempotent schema. No production data deletion or updates."""
import json,os,urllib.request
from pathlib import Path
sql="\n".join(Path("cloudflare/cms/migrations/"+name).read_text() for name in ["0005_analytics_details.sql","0006_analytics_realtime.sql","0007_original_content.sql"])
base="https://api.cloudflare.com/client/v4/accounts/"+os.environ["CLOUDFLARE_ACCOUNT_ID"]+"/d1/database/0896659a-24cd-46ba-91b0-a4a20131aa0a/query"
req=urllib.request.Request(base,method="POST",headers={"Authorization":"Bearer "+os.environ["CLOUDFLARE_API_TOKEN"],"Content-Type":"application/json"},data=json.dumps({"sql":sql}).encode())
with urllib.request.urlopen(req,timeout=30) as r: data=json.load(r)
if not data["success"] or not all(x.get("success") for x in data["result"]):raise RuntimeError("CMS analytics migration failed")
print("Additive CMS detailed analytics schema verified")
