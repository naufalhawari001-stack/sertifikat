export const ROLES={super_admin:"Super Admin",administrator:"Administrator",editor:"Editor",author:"Author"};
export const FEATURES={dashboard:"Dashboard",articles:"Artikel & berita",pages:"Halaman & Site Builder",site:"Desain, menu, footer, komponen & token",media:"Pustaka media",analytics:"Statistik",registration:"Pendaftaran",archive:"Arsip migrasi",audit:"Riwayat aktivitas"};
export const PERMISSIONS=Object.entries(FEATURES).flatMap(([key])=>[key+".read",...(["articles","pages","site","media","registration","archive"].includes(key)?[key+".write"]:[]),...(["articles","pages","site","media"].includes(key)?[key+".publish"]:[])]);
const defaults={
 administrator:PERMISSIONS.filter(p=>p!=="audit.read"&&p!=="archive.write"),
 editor:["dashboard.read","articles.read","articles.write","articles.publish","pages.read","pages.write","pages.publish","media.read","media.write","media.publish"],
 author:["dashboard.read","articles.read","articles.write","media.read"]
};
export const normalizeEmail=v=>typeof v==="string"?v.trim().toLowerCase():"";
export const validEmail=email=>email.length<=254&&/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(email);
export function rolePermissions(role,overrides=[]){
 if(role==="super_admin")return new Set(PERMISSIONS);
 const set=new Set(defaults[role]||[]);
 for(const row of overrides)if(PERMISSIONS.includes(row.permission)){if(row.enabled===1)set.add(row.permission);else set.delete(row.permission)}
 // Authors can never publish, access other users' content, or manage operational data.
 if(role==="author")for(const p of set)if(!["dashboard.read","articles.read","articles.write","media.read"].includes(p))set.delete(p);
 for(const p of [...set])if(!p.endsWith(".read")&&!set.has(p.split(".")[0]+".read"))set.delete(p);
 return set;
}
export const has=(user,permission)=>user?.role==="super_admin"||!!user?.permissions?.has(permission);
export async function resolveUser(env,identity){
 if(!identity||!env.CMS_DB)return null;
 const db=env.CMS_DB,email=normalizeEmail(identity.email);
 if(!validEmail(email))return null;
 const primary=String(env.ADMIN_EMAILS||"").split(",").map(normalizeEmail).filter(validEmail);
 if(primary.includes(email)){
  const now=Date.now();
  await db.prepare("INSERT OR IGNORE INTO cms_users(email,name,role,status,protected,created_at,updated_at) VALUES(?,?,'super_admin','active',1,?,?)").bind(email,email,now,now).run();
 }
 const row=await db.prepare("SELECT * FROM cms_users WHERE email=?").bind(email).first();
 if(!row||row.status!=="active"||!Object.hasOwn(ROLES,row.role))return null;
 const login=Number(identity.iat)*1000;
 if(!Number.isSafeInteger(login)||login<=0||login<row.session_after)return null;
 const overrides=row.role==="super_admin"?[]:(await db.prepare("SELECT permission,enabled FROM cms_role_permissions WHERE role=?").bind(row.role).all()).results;
 if(!row.last_login||row.last_login<login){
  await db.batch([db.prepare("UPDATE cms_users SET last_login=? WHERE email=? AND status='active' AND session_after<=? AND (last_login IS NULL OR last_login<?)").bind(login,email,login,login),db.prepare("INSERT INTO cms_audit(actor,action,created_at) SELECT ?,'login',? WHERE changes()=1").bind(email,Date.now())]);
 }
 return {...row,permissions:rolePermissions(row.role,overrides)};
}
export function featureFor(url){
 const p=url.pathname,b="/admin/cms/builder",a="/admin/cms/articles";
 if(p==="/admin/cms")return "dashboard";
 if(p.startsWith("/admin/cms/users"))return "users";
 if(p.startsWith("/admin/cms/roles"))return "roles";
 if(p.startsWith("/admin/cms/activity"))return "audit";
 if(p===a||p.startsWith(a+"/"))return "articles";
 if(p===b+"/original"||p.startsWith(b+"/original/"))return "site";
 if(p===b+"/analytics")return "analytics";
 if(p===b+"/media"||p.startsWith(b+"/media/"))return "media";
 if(p===b||p.startsWith(b+"/"))return url.searchParams.get("key")==="site"?"site":"pages";
 if(p.startsWith("/admin/cms/"))return "archive";
 if(p==="/admin"||p.startsWith("/admin/"))return "registration";
 return null;
}
export async function ownerOf(db,key,email){
 return !!await db.prepare("SELECT 1 AS ok FROM cms_content_owners WHERE item_key=? AND owner_email=?").bind(key,email).first();
}
const deny=()=>new Response("Anda tidak memiliki izin untuk melakukan tindakan ini.",{status:403,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
export async function authorize(request,env,user,url){
 const path=url.pathname,method=request.method,b="/admin/cms/builder",a="/admin/cms/articles";
 if(!["GET","POST"].includes(method))return deny();
 if(method==="POST"&&request.headers.get("Origin")!==url.origin)return deny();
 let feature=featureFor(url);
 if(!feature)return deny();
 if(["users","roles"].includes(feature))return user.role==="super_admin"?null:deny();
 if(user.role==="super_admin")return null;
 let form=null,key=url.searchParams.get("key");
 // Inspect the actual key and action, not the sidebar/query string, to prevent route aliases.
 if(method==="POST"&&((path.startsWith(b+"/")&&!path.startsWith(b+"/media/")&&path!==b+"/analytics")||[a+"/save",a+"/preview"].includes(path))){
  const size=Number(request.headers.get("Content-Length"));
  if(!Number.isSafeInteger(size)||size<1||size>600000)return new Response("Ukuran permintaan tidak valid.",{status:413});
  try{form=await request.clone().formData();key=String(form.get("key")||"")}catch{return deny()}
 }
 const db=env.CMS_DB;
 if(path.startsWith(b+"/")&&!path.startsWith(b+"/media/")&&!path.startsWith(b+"/original")&&path!==b+"/analytics"){
  feature=key==="site"?"site":"pages";
  if(key&&key!=="site"){
   const item=await db.prepare("SELECT draft_json,published_json FROM cms_builder_items WHERE key=?").bind(key).first();
   if(item){try{if(JSON.parse(item.draft_json||item.published_json).article)feature="articles"}catch{return deny()}}
  }
  // All site sections share a single atomic settings document.
 }
 if(!has(user,feature+".read"))return deny();
 if(user.role==="author"){
  if(feature==="articles"){
   if(path.startsWith(b+"/"))return deny();
   if(path===a+"/edit"||path===a+"/save"||path===a+"/preview"){
    if(url.searchParams.has("id")||form?.get("sourceId"))return deny();
    if(key&&!await ownerOf(db,key,user.email))return deny();
   }
  }else if(feature==="media"&&method==="GET"){
   // Media preview only; author cannot open draft image gallery of other users.
   if(path===b+"/media/preview"){const id=url.searchParams.get("id");if(!await db.prepare("SELECT 1 AS ok FROM cms_builder_media WHERE id=? AND state='published'").bind(id).first())return deny();}
   else if(path!==b+"/media/migrated-preview")return deny();
  }
 }
 if(method==="GET"){
  if(path===a+"/new"&&!has(user,"articles.write"))return deny();
  return null;
 }
 let perm=feature+".write";
 if(path===a+"/upload")return has(user,"articles.write")&&has(user,"media.write")?null:deny();
 if(form?.get("intent")==="publish"||/\/(publish|unpublish|privatize)$/.test(path))perm=feature+".publish";
 return has(user,perm)?null:deny();
}
// UI is convenience only; authorize() independently enforces each request.
export function restrictUI(response,user,url){
 if(user.role==="super_admin"||typeof HTMLRewriter==="undefined")return response;
 const menuFeature={original:"site",navigation:"site",settings:"site",hero:"site",footer:"site",symbols:"site",tokens:"site"};
 const canRead=feature=>feature!=="users"&&feature!=="roles"&&has(user,feature+".read");
 const feature=featureFor(url);
 const current=feature==="pages"&&url.searchParams.get("key")==="site"?"site":feature;
 const articlePage=feature==="articles";
 const canWrite=has(user,current+".write"),canPublish=has(user,current+".publish");
 return new HTMLRewriter()
 .on("[data-permission-menu]",{element(e){const m=e.getAttribute("data-permission-menu");if(!canRead(menuFeature[m]||(m?.startsWith("registration-")?"registration":m))||(user.role==="author"&&m==="media"))e.remove()}})
 .on("a[href]",{element(e){
  const href=e.getAttribute("href");let target;try{target=new URL(href,url)}catch{return}
  if(target.origin!==url.origin||!target.pathname.startsWith("/admin"))return;
  const f=featureFor(target);
  if(!canRead(f)||(user.role==="author"&&f==="media")||target.pathname.endsWith("/new")&&!has(user,f+".write"))e.remove();
 }})
 .on("form[method=post]",{element(e){
  let target;try{target=new URL(e.getAttribute("action")||url.href,url)}catch{return}
  const path=target.pathname;
  let f=featureFor(target);
  if(f==="pages"&&(articlePage||current==="site"))f=current;
  if(!has(user,f+(/\/(publish|unpublish|privatize)$/.test(path)?".publish":".write")))e.remove();
 }})
 .on("button[name=intent]",{element(e){if(e.getAttribute("value")==="publish"&&!canPublish||!canWrite)e.remove()}})
 .on("[data-image-upload]",{element(e){if(!has(user,"media.write"))e.setAttribute("disabled","disabled")}})
 .on(".ss-identity",{element(e){e.setInnerContent(ROLES[user.role])}})
 .transform(response);
}

