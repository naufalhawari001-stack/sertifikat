// Dedicated non-public cron Worker. It accepts no external requests and never logs PII or API credentials.
const ACCOUNT="f7d4e47cc81ad1a21981b162efa54ded";
const APP="9fddb1a1-a499-45e4-9748-1b68e82c906f";
const POLICY="b529f632-f430-4d5d-9781-4e0871b621e8";
const DOMAIN="solusi-sertifikat-registration.naufalhawari001.workers.dev/admin";
const PATH="/access/apps/"+APP;
const emailValid=e=>typeof e==="string"&&e.length<=254&&/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(e)&&e===e.toLowerCase();
const assert=(condition,message)=>{if(!condition)throw new Error(message)};
export async function synchronize(env,fetcher=fetch,now=Date.now()){
 const primary=String(env.PRIMARY_EMAIL||"").trim().toLowerCase();
 assert(emailValid(primary)&&env.ACCESS_TOKEN&&env.CMS_DB,"Missing restricted synchronization configuration");
 const api=async(path,method="GET",body)=>{
  let r;
  try{r=await fetcher("https://api.cloudflare.com/client/v4/accounts/"+ACCOUNT+path,{
    method,headers:{"Authorization":"Bearer "+env.ACCESS_TOKEN,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,
    // Compatibility date 2026-01-01 does not support redirect:"error".
    // Manual redirects prevent the restricted bearer token from being sent
    // to an unverified destination; reject redirects before reading a body.
    redirect:"manual",signal:AbortSignal.timeout(15000)})}catch(error){
     const kind=error?.name==="TimeoutError"||error?.name==="AbortError"?"timeout":error?.name==="TypeError"?"transport":"unknown";
     throw Error("Access API unavailable ("+kind+")");
  }
  assert(!r.redirected&&!(r.status>=300&&r.status<400),"Access API redirect rejected");
  assert(r.ok,"Access API rejected request ("+r.status+")");
  let data;try{data=await r.json()}catch{throw Error("Access API invalid response")}
  assert(data?.success===true,"Access API returned failure");return data.result;
 };
 const app=await api(PATH);
 assert(app.name==="Solusi Sertifikat Admin CMS"&&app.domain===DOMAIN,"Unexpected Access application");
 const providers=await api("/access/identity_providers");
 const otpIds=providers.filter(p=>p.type==="onetimepin").map(p=>p.id).sort();
 assert(otpIds.length===1&&JSON.stringify([...app.allowed_idps].sort())===JSON.stringify(otpIds),"Unexpected OTP provider");
 const policies=await api(PATH+"/policies");
 assert(policies.length===1&&policies[0].id===POLICY,"Unexpected Access policy");
 const p=policies[0];
 assert(p.decision==="allow"&&Array.isArray(p.include)&&p.include.length>0&&p.include.every(i=>Object.keys(i).length===1&&emailValid(i.email?.email))&&!p.exclude?.length&&!p.require?.length&&p.include.some(i=>i.email.email===primary),"Unexpected non-email Access policy");
 // A missing protected owner or wrong database must never produce an empty allowlist.
 const rows=(await env.CMS_DB.prepare("SELECT email,role,protected FROM cms_users WHERE status='active' ORDER BY email").all()).results;
 assert(rows.some(r=>r.email===primary&&r.role==="super_admin"&&r.protected===1),"Protected owner missing");
 const emails=Array.from(new Set(rows.map(r=>r.email))).sort();
 assert(emails.length>0&&emails.length<=44&&emails.every(emailValid),"Invalid active user list");
 const existing=p.include.map(i=>i.email.email).sort();
 const updated=JSON.stringify(existing)!==JSON.stringify(emails);
 if(updated){
  await api(PATH+"/policies/"+POLICY,"PUT",{name:p.name,decision:"allow",include:emails.map(email=>({email:{email}})),exclude:[],require:[],precedence:p.precedence??1});
 }
 await env.CMS_DB.prepare("INSERT INTO cms_access_sync_state(singleton,last_success,active_users) VALUES(1,?,?) ON CONFLICT(singleton) DO UPDATE SET last_success=excluded.last_success,active_users=excluded.active_users").bind(now,emails.length).run();
 return {updated,activeUsers:emails.length};
}
export default {
 // No users, tokens or instructions are accepted through an HTTP entrypoint.
 fetch(){return new Response("Not found",{status:404})},
 async scheduled(_event,env){
  const result=await synchronize(env);
  console.log("Content Studio OTP sync succeeded",result.activeUsers);
 }
};
