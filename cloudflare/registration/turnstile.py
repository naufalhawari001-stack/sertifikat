"""Create or reuse one hostname-restricted managed widget without logging its credentials."""
import json, os, pathlib, re, urllib.request, urllib.error, urllib.parse

ACCOUNT="f7d4e47cc81ad1a21981b162efa54ded"
HOST="solusi-sertifikat-registration.naufalhawari001.workers.dev"
NAME="Solusi Sertifikat - Pendaftaran"
BASE=f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/challenges/widgets"
class Direct(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args):return None
opener=urllib.request.build_opener(Direct())
def require(ok,msg):
    if not ok:raise SystemExit(msg)
def call(path="",body=None):
    req=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body else None,
        headers={"Authorization":"Bearer "+os.environ["CLOUDFLARE_API_TOKEN"],"Content-Type":"application/json"})
    try:
        with opener.open(req,timeout=20) as r:data=json.load(r)
    except urllib.error.HTTPError as err:
        raise SystemExit(f"Widget {req.get_method()} failed: HTTP {err.code}") from None
    require(data.get("success"),"Turnstile error")
    return data["result"]

def prepare():
    require(os.getenv("CLOUDFLARE_ACCOUNT_ID")==ACCOUNT,"Unexpected account")
    inventory=call()
    matches=[w for w in inventory if w.get("name")==NAME or HOST in w.get("domains",[])]
    require(len(matches)<2 and len(inventory)<20,"Ambiguous widget or quota reached")
    if matches:
        require(matches[0]["name"]==NAME,"Existing hostname is owned by a different widget")
        widget=call("/"+urllib.parse.quote(matches[0]["sitekey"],safe=""))
    else:
        widget=call(body={"name":NAME,"domains":[HOST],"mode":"managed"})
    require(widget["domains"]==[HOST] and widget["mode"]=="managed" and not widget.get("offlabel"),"Unexpected scope")
    site,secret=widget.get("sitekey"),widget.get("secret")
    require(all(re.fullmatch("[a-zA-Z0-9_-]{15,150}",v or "") for v in (site,secret)),"Missing widget credentials")
    print("::add-mask::"+secret,flush=True)
    path=pathlib.Path(os.environ["RUNNER_TEMP"])/"solusi-admin-access.json"
    settings=json.loads(path.read_text())
    settings.update(TURNSTILE_SITE_KEY=site,TURNSTILE_SECRET_KEY=secret)
    path.write_text(json.dumps(settings))
    print("Managed Turnstile configured for registration hostname only.")
if __name__=="__main__":prepare()
