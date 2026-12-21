"""Sync only the existing dedicated CMS OTP policy from the D1 active-user allowlist.
Requires existing configured Actions credentials; no runtime API token exposed.
"""
import os, json, urllib.request, re
account=os.environ["CLOUDFLARE_ACCOUNT_ID"]
primary=os.environ["SOLUSI_ADMIN_EMAIL"].strip().lower()
app_id="9fddb1a1-a499-45e4-9748-1b68e82c906f"
policy_id="b529f632-f430-4d5d-9781-4e0871b621e8"
database="0896659a-24cd-46ba-91b0-a4a20131aa0a"
def call(path,token,method="GET",body=None):
    req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+path,
        method=method,data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"})
    with urllib.request.urlopen(req,timeout=30) as res:
        data=json.load(res)
    if not data.get("success"): raise RuntimeError("Cloudflare request failed")
    return data["result"]
def sync():
    dbtoken=os.environ["CLOUDFLARE_API_TOKEN"]
    token=os.environ["CLOUDFLARE_ACCESS_TOKEN"]
    if not re.fullmatch(r"[^\s,@]+@[^\s,@]+\.[^\s,@]+",primary):raise RuntimeError("Invalid owner")
    app=call("/access/apps/"+app_id,token)
    if app.get("name")!="Solusi Sertifikat Admin CMS" or app.get("domain")!="solusi-sertifikat-registration.naufalhawari001.workers.dev/admin":raise RuntimeError("Unexpected Access app")
    providers=call("/access/identity_providers",token)
    if set(app.get("allowed_idps",[]))!={p["id"] for p in providers if p.get("type")=="onetimepin"}:raise RuntimeError("Unexpected OTP provider")
    path="/access/apps/"+app_id+"/policies"
    policies=call(path,token)
    if len(policies)!=1 or policies[0]["id"]!=policy_id:raise RuntimeError("Unexpected policy")
    p=policies[0]
    if p.get("decision")!="allow" or p.get("exclude") or p.get("require") or any(set(i)!={"email"} for i in p["include"]):raise RuntimeError("Unexpected policy rules")
    result=call("/d1/database/"+database+"/query",dbtoken,"POST",{"sql":"SELECT email FROM cms_users WHERE status='active' ORDER BY email"})
    emails=sorted({primary,*[r["email"] for r in result[0]["results"]]})
    if len(emails)>45 or any(not re.fullmatch(r"[^\s,@]+@[^\s,@]+\.[^\s,@]+",e) for e in emails):raise RuntimeError("Invalid active-user list or free-plan safety cap")
    include=[{"email":{"email":e}} for e in emails]
    if sorted(i["email"]["email"] for i in p["include"])!=emails:
        call(path+"/"+policy_id,token,"PUT",{"name":p["name"],"decision":"allow","include":include,"exclude":[],"require":[],"precedence":p.get("precedence",1)})
    print("OTP allowlist synchronized; active user count:",len(emails))
if __name__=="__main__":sync()
