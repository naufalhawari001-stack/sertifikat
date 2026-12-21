// Only fixed stage codes may leave this verifier. Never log assertions or identity.
const dec=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
const parse=s=>JSON.parse(new TextDecoder().decode(dec(s)));
let keyCache;
export async function loadKeys(issuer,env){
  let source="network-error";
  try{
    const r=await fetch(issuer+"/cdn-cgi/access/certs",{
      redirect:"manual",headers:{Accept:"application/json","User-Agent":"SolusiSertifikat-Access/1.0"},
      signal:AbortSignal.timeout(4000)
    });
    source="http-"+r.status;
    if(r.redirected||!r.ok)throw Error("JWKS unavailable");
    const {keys}=await r.json();
    if(!Array.isArray(keys)||!keys.length)throw Error("Invalid JWKS");
    return {source:"live",issuer,keys,until:Date.now()+300000,refresh:Date.now()+10000};
  }catch(err){
    if(source==="network-error")source=err instanceof TypeError?"fetch-type":err?.name==="TimeoutError"?"timeout":"fetch-exception";
    const backup=JSON.parse(env.ACCESS_JWKS||"null");
    const age=Date.now()-backup?.at;
    if(backup?.issuer!==issuer||!Number.isSafeInteger(backup.at)||age<0||age>=86400000||!Array.isArray(backup.keys))return null;
    return {source:"backup-"+source,issuer,keys:backup.keys,until:Math.min(backup.at+86400000,Date.now()+60000),refresh:Date.now()+10000};
  }
}
export async function verifiedIdentity(request,env,diagnostic={}) {
  try {
    diagnostic.code="A1";
    const issuer=String(env.ACCESS_ISSUER||"").trim().replace(/\/$/,"");
    const audience=String(env.ACCESS_AUD||"").trim();
    if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)||!audience||!env.ADMIN_EMAILS)return null;
    diagnostic.code="A2";
    const token=request.headers.get("Cf-Access-Jwt-Assertion")??
      request.headers.get("Cookie")?.match(/(?:^|;\s*)CF_Authorization=([^;]+)/)?.[1];
    if(!token||token.length>12000)return null;
    diagnostic.code="A3";
    const parts=token.split(".");
    if(parts.length!==3||parts.some(s=>!/^[A-Za-z0-9_-]+$/.test(s)))return null;
    const head=parse(parts[0]),claims=parse(parts[1]);
    if(head.alg!=="RS256"||typeof head.kid!=="string"||!head.kid)return null;
    diagnostic.code="A4";
    if(claims.iss!==issuer)return null;
    diagnostic.code="A5";
    if(!(Array.isArray(claims.aud)?claims.aud.includes(audience):claims.aud===audience))return null;
    diagnostic.code="A6";
    const now=Date.now()/1000;
    if(!Number.isFinite(claims.exp)||claims.exp<=now||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now)))return null;
    diagnostic.code="A7";
    if(!keyCache||keyCache.issuer!==issuer||keyCache.until<Date.now()||(!keyCache.keys.some(k=>k.kid===head.kid)&&Date.now()>keyCache.refresh)){
      keyCache=await loadKeys(issuer,env);
      if(!keyCache)return null;
    }
    diagnostic.code="A8";
    const jwk=keyCache.keys.find(k=>k.kid===head.kid&&k.kty==="RSA");if(!jwk)return null;
    const key=await crypto.subtle.importKey("jwk",{kty:"RSA",n:jwk.n,e:jwk.e},{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
    diagnostic.code="A9";
    if(!await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,dec(parts[2]),new TextEncoder().encode(parts[0]+"."+parts[1])))return null;
    diagnostic.code="A10";
    const email=typeof claims.email==="string"?claims.email.toLowerCase():"";
    if(!email||!Number.isSafeInteger(claims.iat)||claims.iat<=0||claims.iat>now+60)return null;
    diagnostic.source=keyCache.source;
    return {email,iat:claims.iat};
  }catch{return null;}
}

// Compatibility for callers that only need the original allowlist.
export async function adminIdentity(request,env,diagnostic={}){const identity=await verifiedIdentity(request,env,diagnostic);return identity&&String(env.ADMIN_EMAILS||"").split(",").map(x=>x.trim().toLowerCase()).includes(identity.email)?identity.email:null;}
