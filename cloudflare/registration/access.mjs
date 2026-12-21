// Cloudflare Access application JWT: signature, issuer, audience, time, email allowlist.
const dec=(s)=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
let keyCache;
export async function adminIdentity(request,env) {
  try {
    const issuer=String(env.ACCESS_ISSUER||"").replace(/\/$/,"");
    if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)||!env.ACCESS_AUD||!env.ADMIN_EMAILS)return null;
    const token=request.headers.get("Cf-Access-Jwt-Assertion")||"";
    if(token.length>12000)return null;
    const parts=token.split(".");if(parts.length!==3)return null;
    const head=JSON.parse(new TextDecoder().decode(dec(parts[0]))),claims=JSON.parse(new TextDecoder().decode(dec(parts[1])));
    if(head.alg!=="RS256"||typeof head.kid!=="string"||claims.iss!==issuer||!Array.isArray(claims.aud)||!claims.aud.includes(env.ACCESS_AUD)||!Number.isFinite(claims.exp)||claims.exp<=Date.now()/1000||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>Date.now()/1000)))return null;
    const email=String(claims.email||"").toLowerCase();
    if(!email||!env.ADMIN_EMAILS.split(",").map(x=>x.trim().toLowerCase()).includes(email))return null;
    if(!keyCache||keyCache.issuer!==issuer||keyCache.until<Date.now()||!keyCache.keys.some(k=>k.kid===head.kid)){
      const r=await fetch(issuer+"/cdn-cgi/access/certs",{redirect:"error"});if(!r.ok)return null;
      const json=await r.json();if(!Array.isArray(json.keys))return null;
      keyCache={issuer,keys:json.keys,until:Date.now()+300000};
    }
    const jwk=keyCache.keys.find(k=>k.kid===head.kid&&k.kty==="RSA");if(!jwk)return null;
    const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
    return await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,dec(parts[2]),new TextEncoder().encode(parts[0]+"."+parts[1]))?email:null;
  }catch{return null;}
}
