"""Dedicated, idempotent closed staging provisioning. The token never appears in logs."""
import json
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request

ACCOUNT = "f7d4e47cc81ad1a21981b162efa54ded"
DB = "sertifikat-pendaftaran"
BUCKET = "sertifikat-pendaftaran-private"
WORKER = "solusi-sertifikat-registration"
ROOT = pathlib.Path(__file__).resolve().parent
BASE = "https://api.cloudflare.com/client/v4/accounts/" + ACCOUNT

def fail(message):
    raise SystemExit(message)

def api(path, method="GET", data=None):
    token = os.environ.get("CLOUDFLARE_API_TOKEN", "")
    if not token:
        fail("Missing CLOUDFLARE_API_TOKEN repository secret")
    if os.environ.get("CLOUDFLARE_ACCOUNT_ID") != ACCOUNT:
        fail("Unexpected Cloudflare account: stopping")
    headers = {"Authorization": "Bearer " + token, "Content-Type": "application/json"}
    req = urllib.request.Request(BASE+path, headers=headers, method=method,
        data=json.dumps(data).encode() if data is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            out = json.load(r)
    except urllib.error.HTTPError as exc:
        try:
            codes = [e.get("code") for e in json.loads(exc.read()).get("errors", [])]
        except Exception:
            codes = []
        fail(f"Cloudflare {method} {path}: HTTP {exc.code}, error codes {codes}; no paid service enabled")
    if out.get("success") is not True:
        fail(f"Cloudflare {method} {path}: unsuccessful")
    return out

def verify_account():
    account = api("")["result"]
    if account.get("id") != ACCOUNT:
        fail("Account identity does not match dedicated Solusi Sertifikat account")
    print("Verified dedicated account", flush=True)

def provision_d1():
    verify_account()
    dbs = api("/d1/database?name=" + DB)["result"]
    if not isinstance(dbs, list):
        fail("Unexpected D1 listing")
    matches = [d for d in dbs if d.get("name") == DB]
    if len(matches) > 1:
        fail("Duplicate database names; stop for inspection")
    if not matches:
        database = api("/d1/database", "POST", {"name": DB, "primary_location_hint": "apac"})["result"]
        print("Created dedicated D1 database", flush=True)
    else:
        database = matches[0]
        print("Dedicated D1 database already exists", flush=True)
    uuid = database.get("uuid", "")
    if not re.fullmatch(r"[0-9a-fA-F-]{36}", uuid):
        fail("Invalid database identifier")
    print("D1 database ID: " + uuid, flush=True)
    (ROOT / ".staging-db-id").write_text(uuid)
    config = f'''name = "solusi-sertifikat-registration"
main = "worker.mjs"
compatibility_date = "2026-01-01"
[[d1_databases]]
binding = "DB"
database_name = "{DB}"
database_id = "{uuid}"
migrations_dir = "migrations"
'''
    (ROOT / ".wrangler.d1.toml").write_text(config)

def provision_storage():
    verify_account()
    uuid = (ROOT / ".staging-db-id").read_text().strip()
    if not re.fullmatch(r"[0-9a-fA-F-]{36}", uuid):
        fail("Invalid staged D1 ID")
    # Stop instead of touching other buckets or risking shared storage consumption.
    buckets = api("/r2/buckets")["result"]
    if not isinstance(buckets, dict) or not isinstance(buckets.get("buckets"), list):
        fail("Unexpected bucket listing schema; cannot verify dedicated storage")
    if buckets.get("cursor") or any(b.get("name") != BUCKET for b in buckets["buckets"]):
        fail("Other buckets or more pages detected; verify total R2 quota first")
    if not any(b.get("name") == BUCKET for b in buckets["buckets"]):
        api("/r2/buckets", "POST", {"name": BUCKET})  # Standard default, no upgrade
        print("Created dedicated R2 bucket", flush=True)
    else:
        print("Dedicated R2 bucket already exists", flush=True)
    managed = api("/r2/buckets/" + BUCKET + "/domains/managed")["result"]
    customs = api("/r2/buckets/" + BUCKET + "/domains/custom")["result"]
    if managed.get("enabled") is not False or customs.get("domains") != []:
        fail("R2 public access cannot be proven disabled. Stopping.")
    print("Verified no R2 public development domain and no custom domain", flush=True)
    details = api("/r2/buckets/" + BUCKET)["result"]
    storage = details.get("storage_class") or details.get("storageClass")
    if isinstance(storage, str) and storage.lower() != "standard":
        fail("R2 storage class must remain Standard")

    subdomain = api("/workers/subdomain")["result"].get("subdomain", "")
    if not re.fullmatch(r"[a-z0-9-]+", subdomain):
        fail("Workers subdomain not configured")
    hostname = WORKER + "." + subdomain + ".workers.dev"
    config = (ROOT / "wrangler.toml").read_text()
    if 'REGISTRATION_ENABLED = "false"' not in config or "REPLACE_WITH_D1_DATABASE_ID" not in config:
        fail("Expected explicitly closed initial configuration")
    config = config.replace("REPLACE_WITH_D1_DATABASE_ID", uuid)
    config = config.replace('PUBLIC_HOST = "pendaftaran.solusi-sertifikat.com"', 'PUBLIC_HOST = "'+hostname+'"')
    # Do not preserve/activate production settings; branch is closed staging only.
    (ROOT / ".wrangler.staging.toml").write_text(config)
    (ROOT / ".staging-host").write_text(hostname)
    print("Prepared staging Worker: https://" + hostname, flush=True)

def smoke():
    hostname = (ROOT / ".staging-host").read_text().strip()
    if not re.fullmatch(r"[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev", hostname):
        fail("Invalid staging hostname")
    base = "https://" + hostname
    # Allow DNS propagation, logging safe diagnostics only.
    for attempt in range(12):
        try:
            req = urllib.request.Request(base+"/health", headers={"User-Agent":"SolusiSertifikat-Staging-Smoke/1.0","Accept":"application/json"})
            with urllib.request.urlopen(req, timeout=10) as r:
                info = json.load(r)
            if info != {"ok": True, "registrationOpen": False}:
                fail("Unexpected health response; registration must remain closed")
            break
        except urllib.error.HTTPError as exc:
            print(f"Health attempt {attempt+1}: HTTP {exc.code}", flush=True)
        except (urllib.error.URLError, TimeoutError) as exc:
            reason = getattr(exc, "reason", exc)
            print(f"Health attempt {attempt+1}: {type(reason).__name__}", flush=True)
        except (ValueError, UnicodeError):
            print(f"Health attempt {attempt+1}: non-JSON response", flush=True)
        if attempt == 11:
            fail("Worker health could not be verified")
        time.sleep(10)
    def assert_status(path, expected, expected_error, method="GET", headers=None, data=None):
        request_headers={"User-Agent":"SolusiSertifikat-Staging-Smoke/1.0","Accept":"application/json",**(headers or {})}
        req=urllib.request.Request(base+path,method=method,headers=request_headers,data=data)
        try:
            with urllib.request.urlopen(req,timeout=15) as r:
                status=r.status
                body=r.read(4096)
        except urllib.error.HTTPError as exc:
            status=exc.code
            body=exc.read(4096)
        try:
            message=json.loads(body).get("error")
        except (ValueError, AttributeError):
            message=body.decode("utf-8",errors="replace") if body == "Akses admin ditolak. Masuk melalui Cloudflare Access.".encode() else None
        if status!=expected or message!=expected_error:
            label = "origin rejected" if message=="Permintaan tidak diizinkan." else "host rejected" if message=="Alamat tidak diizinkan." else "other or edge response"
            fail(f"Unexpected {path} response: HTTP {status}, {label}; expected {expected}")
    assert_status("/admin",403,"Akses admin ditolak. Masuk melalui Cloudflare Access.")
    assert_status("/admin/registrations/00000000-0000-4000-8000-000000000000/file/ekTP",403,"Akses admin ditolak. Masuk melalui Cloudflare Access.")
    assert_status("/api/registrations",403,"Permintaan tidak diizinkan.","POST",{"Origin":"https://invalid.example","Content-Type":"application/x-www-form-urlencoded"},b"")
    assert_status("/api/registrations",503,"Pendaftaran belum dibuka.","POST",{"Origin":base,"Content-Type":"application/x-www-form-urlencoded"},b"")
    print("Staging health passed; public registration closed; anonymous admin/file access denied.",flush=True)
    print("Staging URL: "+base,flush=True)

if __name__=="__main__":
    if len(sys.argv)!=2 or sys.argv[1] not in ("d1","storage","smoke"):
        fail("Use d1, storage or smoke")
    {"d1":provision_d1,"storage":provision_storage,"smoke":smoke}[sys.argv[1]]()
