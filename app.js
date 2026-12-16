const API="/api";
const $=id=>document.getElementById(id);
const templates={
 prayer:["اللهم احفظ جنود وطننا، وثبّت أقدامهم، وردّهم سالمين غانمين.","اللهم كن لهم عونًا وحافظًا، واحفظ المملكة وأهلها من كل سوء."],
 thanks:["شكرًا لجنودنا البواسل؛ بعطائكم ننعم بالأمن والأمان.","لكم منا الدعاء والتقدير، فأنتم عنوان الشجاعة والتضحية."],
 loyalty:["نعاهد وطننا أن نكون أوفياء لقيمه، وأن نحفظ جميل من يحميه.","سيبقى عطاؤكم وسام فخر في قلوبنا، ووفاؤنا لكم لا ينتهي."]
};
let cursor=null, previousCursor=null, lastStats=null, refreshing=false;
function createGems(){
 const g=$("gems"), points=[];
 // 120 gem positions in 8 rows x 15, following the shield body.
 for(let r=0;r<8;r++) for(let c=0;c<15;c++){
  const x=103+c*11, y=174+r*17;
  points.push([x,y]);
 }
 const ns="http://www.w3.org/2000/svg";
 points.slice(0,120).forEach(([x,y],i)=>{const el=document.createElementNS(ns,"circle");el.setAttribute("cx",x);el.setAttribute("cy",y);el.setAttribute("r","3.4");el.setAttribute("class","gem");el.dataset.index=i;g.appendChild(el)});
}
function paintGems(n){document.querySelectorAll(".gem").forEach((e,i)=>e.classList.toggle("lit",i<n))}
function setStats(s){
 lastStats=s;
 $("total").textContent=Number(s.total).toLocaleString("ar-SA");
 $("completed").textContent=Number(s.completed_shields).toLocaleString("ar-SA");
 $("prayerTotal").textContent=Number(s.prayer).toLocaleString("ar-SA");
 $("thanksTotal").textContent=Number(s.thanks).toLocaleString("ar-SA");
 $("loyaltyTotal").textContent=Number(s.loyalty).toLocaleString("ar-SA");
 $("shieldNo").textContent=Number(s.current_shield).toLocaleString("ar-SA");
 $("percent").textContent=`${s.current_count}/120 (${s.percent}٪)`;
 $("currentCount").textContent=Number(s.current_count).toLocaleString("ar-SA");
 paintGems(Number(s.current_count));
 $("updated").textContent="آخر تحديث: "+new Date(s.updated_at).toLocaleString("ar-SA");
 renderArchive(s.archive||[]);
}
function renderArchive(items){
 const box=$("archiveList");
 if(!items.length){box.innerHTML='<p class="muted">لم يكتمل أي درع بعد؛ كن أول من يضيء بصماته.</p>';return}
 box.innerHTML=items.map(x=>`<div class="archive-item"><strong>درع الوفاء #${x.shield_no}</strong><span>اكتمل في ${new Date(x.completed_at).toLocaleDateString("ar-SA")}</span></div>`).join("");
}
async function loadStats(){
 if(document.hidden)return;
 try{const r=await fetch(`${API}/stats`,{cache:"no-store"});if(!r.ok)throw Error("stats");const s=await r.json();setStats(s)}
 catch(e){$("updated").textContent=lastStats?"تعذر التحديث؛ نعرض آخر إحصائية صحيحة.":"تعذر الاتصال بالخادم؛ لم يتم تحميل الإحصائيات."}
}
function setSuggestions(){
 const kind=$("kind").value, wrap=$("suggestions"), list=$("suggestionList");
 list.innerHTML="";
 if(!templates[kind]){wrap.hidden=true;return}
 wrap.hidden=false;
 templates[kind].forEach(t=>{const b=document.createElement("button");b.type="button";b.className="suggestion";b.textContent=t;b.onclick=()=>{$("message").value=t;countChars()};list.appendChild(b)});
}
function countChars(){$("charCount").textContent=`${$("message").value.length} / 180`}
$("kind").addEventListener("change",setSuggestions);
$("message").addEventListener("input",countChars);
$("category").addEventListener("change",()=>{$("classWrap").hidden=!["grade4","grade5","grade6"].includes($("category").value)});
$("participationForm").addEventListener("submit",async e=>{
 e.preventDefault();const btn=$("sendBtn"), status=$("formStatus"),kind=$("kind").value,message=$("message").value.trim();
 if(!message||message.length>180)return;
 const ready=templates[kind].includes(message);
 const payload={id:crypto.randomUUID(),category:$("category").value,classroom:$("classroom").value||null,kind,message,ready};
 btn.disabled=true;btn.textContent="جارٍ الإرسال…";status.textContent="";
 try{
  const res=await fetch(`${API}/participations`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
  const data=await res.json();if(!res.ok)throw Error(data.error||"تعذر تسجيل المشاركة");
  status.textContent=data.status==="pending"?"وصلت مشاركتك، وهي بانتظار المراجعة.":"تم اعتماد بصمتك وإضافتها إلى الدرع. شكرًا لك!";
  $("thanksText").textContent=data.status==="pending"?"وصلت رسالتك إلى فريق المبادرة للمراجعة.":"أصبحت بصمتك جزءًا من درع الوفاء.";
  $("thanksModal").hidden=false;$("participationForm").reset();$("classWrap").hidden=true;$("suggestions").hidden=true;countChars();await loadStats();await loadMessages(null);
 }catch(err){
  // Queue unsent participation locally, preserving the same id for safe retry.
  try{const q=JSON.parse(localStorage.getItem("alwafa_queue")||"[]");if(!q.some(x=>x.id===payload.id)){q.push(payload);localStorage.setItem("alwafa_queue",JSON.stringify(q))}status.textContent="تعذر الاتصال. حُفظت مشاركتك مؤقتًا على هذا الجهاز وستُعاد المحاولة عند عودة الاتصال."}
  catch(_){status.textContent="تعذر الإرسال والحفظ المؤقت. يرجى المحاولة مجددًا."}
 }finally{btn.disabled=false;btn.textContent="اعتماد المشاركة"}
});
$("again").onclick=()=>{$("thanksModal").hidden=true;$("participate").scrollIntoView({behavior:"smooth"})};
async function retryQueue(){
 if(!navigator.onLine)return;let q=[];try{q=JSON.parse(localStorage.getItem("alwafa_queue")||"[]")}catch(_){}
 const remaining=[];
 for(const p of q){try{const r=await fetch(`${API}/participations`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(p)});if(!r.ok)remaining.push(p)}catch(_){remaining.push(p)}}
 localStorage.setItem("alwafa_queue",JSON.stringify(remaining));if(q.length!==remaining.length){loadStats();loadMessages(null)}
}
let page=0;
async function loadMessages(next){
 if(next==="older")page++;else if(next==="newer")page=Math.max(0,page-1);else page=0;
 try{const r=await fetch(`${API}/messages?limit=9&offset=${page*9}`);if(!r.ok)throw Error();const d=await r.json();
 $("messageList").innerHTML=d.items.length?d.items.map(m=>`<article class="message-card"><p>${escapeHTML(m.message)}</p><small>${kindName(m.kind)} · ${categoryName(m.category)}</small></article>`).join(""):'<p class="muted">لا توجد رسائل منشورة حتى الآن.</p>';
 $("older").disabled=!d.has_more;$("newer").disabled=page===0;
 }catch(_){$("messageList").innerHTML='<p class="muted">تعذر تحميل الرسائل حاليًا.</p>'}
}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function kindName(k){return ({prayer:"دعاء",thanks:"شكر",loyalty:"وفاء"})[k]||"مشاركة"}
function categoryName(k){return ({grade4:"الصف الرابع",grade5:"الصف الخامس",grade6:"الصف السادس",teacher:"الهيئة التعليمية",admin:"الهيئة الإدارية",parent:"ولي أمر",patriot:"محب للوطن"})[k]||"مشارك"}
$("older").onclick=()=>loadMessages("older");$("newer").onclick=()=>loadMessages("newer");
document.addEventListener("visibilitychange",()=>{if(!document.hidden)loadStats()});
window.addEventListener("online",retryQueue);
createGems();loadStats();loadMessages(null);retryQueue();
setInterval(()=>{if(!document.hidden&&!refreshing)loadStats()},60000);
