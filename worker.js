const JSON_HEADERS={"content-type":"application/json; charset=utf-8","cache-control":"no-store"};
let statsCache=null, statsCacheAt=0;
const TYPES=["prayer","thanks","loyalty"], CATEGORIES=["grade4","grade5","grade6","teacher","admin","parent","patriot"];
const APPROVED_TEMPLATES={
 prayer:["اللهم احفظ جنود وطننا، وثبّت أقدامهم، وردّهم سالمين غانمين.","اللهم كن لهم عونًا وحافظًا، واحفظ المملكة وأهلها من كل سوء."],
 thanks:["شكرًا لجنودنا البواسل؛ بعطائكم ننعم بالأمن والأمان.","لكم منا الدعاء والتقدير، فأنتم عنوان الشجاعة والتضحية."],
 loyalty:["نعاهد وطننا أن نكون أوفياء لقيمه، وأن نحفظ جميل من يحميه.","سيبقى عطاؤكم وسام فخر في قلوبنا، ووفاؤنا لكم لا ينتهي."]
};
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{...JSON_HEADERS,...headers}});
const now=()=>new Date().toISOString();
function corsHeaders(req){const origin=req.headers.get("Origin");return {"access-control-allow-origin":origin||"*","vary":"Origin","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type,authorization"}}
export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url),path=url.pathname,method=request.method;
  if(method==="OPTIONS")return new Response(null,{headers:{...corsHeaders(request),"access-control-max-age":"86400"}});
  try{
   if(path==="/api/stats"&&method==="GET")return withCors(await stats(env),request);
   if(path==="/api/messages"&&method==="GET")return withCors(await messages(env,url),request);
   if(path==="/api/participations"&&method==="POST")return withCors(await submit(request,env),request);
   if(path.startsWith("/api/admin/")){
    if(!authorized(request,env))return withCors(json({error:"غير مصرح"} ,401),request);
    if(path==="/api/admin/pending"&&method==="GET")return withCors(await pending(env),request);
    if(path==="/api/admin/analytics"&&method==="GET")return withCors(await analytics(env),request);
    if(path==="/api/admin/review"&&method==="POST")return withCors(await review(request,env),request);
    if(path==="/api/admin/export"&&method==="GET")return withCors(await exportCsv(env),request);
   }
   if(path.startsWith("/api/"))return withCors(json({error:"المسار غير موجود"},404),request);
   return env.ASSETS.fetch(request);
  }catch(e){return withCors(json({error:"حدث خطأ داخلي. حاول لاحقًا."},500),request)}
 }
};
function withCors(response,request){const h=new Headers(response.headers);for(const [k,v] of Object.entries(corsHeaders(request)))h.set(k,v);return new Response(response.body,{status:response.status,headers:h})}
function authorized(req,env){const h=req.headers.get("authorization")||"";return !!env.ADMIN_TOKEN&&h==="Bearer "+env.ADMIN_TOKEN}
async function rateLimit(env,key){
 const t=Math.floor(Date.now()/60000);
 await env.DB.prepare("INSERT INTO rate_limits(key,window_start,hits) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN window_start=? THEN hits+1 ELSE 1 END, window_start=?").bind(key,t,t,t).run();
 const row=await env.DB.prepare("SELECT hits FROM rate_limits WHERE key=?").bind(key).first();
 return (row?.hits||0)<=8;
}
async function submit(req,env){
 const ip=req.headers.get("CF-Connecting-IP")||"unknown";
 if(!await rateLimit(env,"submit:"+ip))return json({error:"تجاوزت عدد المحاولات المسموح مؤقتًا."},429);
 let p;try{p=await req.json()}catch{return json({error:"بيانات غير صالحة"},400)}
 if(!p||typeof p.id!=="string"||p.id.length>80||!CATEGORIES.includes(p.category)||!TYPES.includes(p.kind)||typeof p.message!=="string"||!p.message.trim()||p.message.length>180)return json({error:"يرجى مراجعة بيانات المشاركة."},400);
 const isReady=p.ready===true;
 const classroom=["أ","ب","ج","د"].includes(p.classroom)?p.classroom:null;
 const status=isReady?"approved":"pending";
 const clean=p.message.trim().replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"");
 const insert=await env.DB.prepare("INSERT OR IGNORE INTO participations(id,category,classroom,kind,message,status) VALUES(?,?,?,?,?,?)").bind(p.id,p.category,classroom,p.kind,clean,status).run();
 if(!insert.meta?.changes)return json({status,duplicate:true,message:"سبق تسجيل هذه المشاركة."});
 if(isReady){
  statsCache=null;
  await env.DB.batch([
   env.DB.prepare("UPDATE counters SET total=total+1, "+p.kind+"="+p.kind+"+1 WHERE singleton=1"),
   env.DB.prepare("INSERT OR IGNORE INTO shields(shield_no,completed_at) SELECT (total/120), ? FROM counters WHERE singleton=1 AND total>0 AND total%120=0").bind(now())
  ]);
 }
 return json({status,duplicate:false},201);
}
async function stats(env){
 if(statsCache && Date.now()-statsCacheAt<30000)return json(statsCache,200,{"cache-control":"public, max-age=30"});
 const row=await env.DB.prepare("SELECT total,prayer,thanks,loyalty FROM counters WHERE singleton=1").first();
 const total=row?.total||0, completed=Math.floor(total/120), current=total%120;
 const archive=await env.DB.prepare("SELECT shield_no,completed_at FROM shields ORDER BY shield_no DESC LIMIT 20").all();
 const result={total,prayer:row?.prayer||0,thanks:row?.thanks||0,loyalty:row?.loyalty||0,completed_shields:completed,current_shield:completed+1,current_count:current,percent:Math.round(current/120*100),remaining:120-current,archive:archive.results||[],updated_at:now()};
 statsCache=result;statsCacheAt=Date.now();
 return json(result,200,{"cache-control":"public, max-age=30, stale-while-revalidate=30"});
}
async function messages(env,url){
 const limit=Math.min(30,Math.max(1,Number(url.searchParams.get("limit"))||9)),offset=Math.max(0,Number(url.searchParams.get("offset"))||0);
 const rows=await env.DB.prepare("SELECT message,kind,category,created_at FROM participations WHERE status='approved' ORDER BY created_at DESC LIMIT ? OFFSET ?").bind(limit+1,offset).all();
 const items=(rows.results||[]).slice(0,limit);
 return json({items,has_more:(rows.results||[]).length>limit});
}
async function analytics(env){
 const rows=await env.DB.prepare("SELECT category,classroom,kind,COUNT(*) AS total FROM participations WHERE status='approved' GROUP BY category,classroom,kind ORDER BY category,classroom,kind").all();
 return json({items:rows.results||[]});
}
async function pending(env){
 const rows=await env.DB.prepare("SELECT id,message,kind,category,classroom,created_at FROM participations WHERE status='pending' ORDER BY created_at ASC LIMIT 100").all();
 return json({items:rows.results||[]});
}
async function review(req,env){
 let p;try{p=await req.json()}catch{return json({error:"بيانات غير صالحة"},400)}
 if(typeof p.id!=="string"||!["approve","reject"].includes(p.action))return json({error:"طلب غير صالح"},400);
 const status=p.action==="approve"?"approved":"rejected";
 const changed=await env.DB.prepare("UPDATE participations SET status=?,reviewed_at=? WHERE id=? AND status='pending' RETURNING kind").bind(status,now(),p.id).all();
 const row=changed.results?.[0];
 if(!row)return json({error:"المشاركة غير موجودة أو تمت مراجعتها"},404);
 if(status==="approved"){
  statsCache=null;
  await env.DB.batch([
   env.DB.prepare("UPDATE counters SET total=total+1, "+row.kind+"="+row.kind+"+1 WHERE singleton=1"),
   env.DB.prepare("INSERT OR IGNORE INTO shields(shield_no,completed_at) SELECT (total/120), ? FROM counters WHERE singleton=1 AND total>0 AND total%120=0").bind(now())
  ]);
 }
 return json({ok:true,status});
}
async function exportCsv(env){
 const r=await env.DB.prepare("SELECT category,classroom,kind,status,created_at,message FROM participations ORDER BY created_at DESC LIMIT 10000").all();
 const q=v=>'"'+String(v??"").replace(/"/g,'""')+'"';
 const lines=[["الفئة","الشعبة","النوع","الحالة","التاريخ","الرسالة"].map(q).join(","),...(r.results||[]).map(x=>[x.category,x.classroom,x.kind,x.status,x.created_at,x.message].map(q).join(","))];
 return json({csv:lines.join("\r\n")});
}
