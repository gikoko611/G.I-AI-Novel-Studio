(()=>{"use strict";
const $=id=>document.getElementById(id),DB="gi-novel-local-v2",KEY="giNovelAISettings";
let db,activeId=null,runToken=0;
const defaults={provider:"openai",baseUrl:"https://api.groq.com/openai/v1",model:"openai/gpt-oss-120b",apiKey:""};
const settings=()=>({...defaults,...JSON.parse(localStorage.getItem(KEY)||"{}")});
const saveSettings=()=>{const s={provider:$("provider").value,baseUrl:$("baseUrl").value.trim(),model:$("model").value.trim(),fallbackModels:$("fallbackModels").value.trim(),apiKey:$("apiKey").value.trim()};localStorage.setItem(KEY,JSON.stringify(s));$("providerStatus").textContent=s.apiKey?"READY":"LOCAL";toast("AI Settings သိမ်းပြီးပါပြီ")};
const memSettings=()=>JSON.parse(localStorage.getItem("giNovelMem")||'{"memory":true,"checkpoint":true}');
const toast=s=>{$("toast").textContent=s;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2600)};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function openDB(){return new Promise((ok,no)=>{let r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore("projects",{keyPath:"id"});r.onsuccess=()=>{db=r.result;ok()};r.onerror=()=>no(r.error)})}
const all=()=>new Promise((ok,no)=>{let r=db.transaction("projects").objectStore("projects").getAll();r.onsuccess=()=>ok(r.result.sort((a,b)=>b.updatedAt-a.updatedAt));r.onerror=()=>no(r.error)});
const put=p=>new Promise((ok,no)=>{let r=db.transaction("projects","readwrite").objectStore("projects").put(p);r.onsuccess=ok;r.onerror=()=>no(r.error)});
const del=id=>new Promise(ok=>{let r=db.transaction("projects","readwrite").objectStore("projects").delete(id);r.onsuccess=ok});
function page(id){document.querySelectorAll(".screen").forEach(x=>x.classList.toggle("active",x.id===id));document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x.dataset.page===id));if(id==="home"||id==="library")render();if(id==="settings")loadSettings()}
function card(p){return '<button class="book" data-open="'+esc(p.id)+'"><span class="bookmark">G.I</span><span class="bookinfo"><b>'+esc(p.title)+'</b><small>'+esc(p.genre)+' · '+(p.chapters||[]).length+'/'+p.targetChapters+' အခန်း · '+esc(p.status||"Draft")+'</small></span><span>›</span></button>'}
async function render(){let a=await all();$("projectCount").textContent=a.length;$("chapterCount").textContent=a.reduce((n,p)=>n+(p.chapters||[]).length,0);let q=($("search").value||"").toLowerCase(),f=a.filter(p=>p.title.toLowerCase().includes(q));$("recentList").innerHTML=a.slice(0,4).map(card).join("")||'<div class="empty">Project မရှိသေးပါ။</div>';$("libraryList").innerHTML=f.map(card).join("");$("emptyLibrary").style.display=f.length?"none":"block";document.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>openProject(b.dataset.open))}
async function create(){let title=$("title").value.trim(),idea=$("idea").value.trim();if(!title||idea.length<5)return toast("အမည်နှင့် ဇာတ်လမ်းအိုင်ဒီယာ ဖြည့်ပါ");let p={id:crypto.randomUUID(),title,idea,genre:$("genre").value,targetChapters:Math.min(100,Math.max(1,+$("chapters").value||12)),style:$("style").value,createdAt:Date.now(),updatedAt:Date.now(),outline:[],chapters:[],bible:{characters:[],places:[],facts:[]},memory:{summary:"",continuity:[],lastChapter:0,nextStep:"Outline ဖန်တီးရန်"},status:"Draft"};await put(p);activeId=p.id;page("detail");openProject(p.id)}
function updateLiveProgress(p,phase,preview){
 let done=(p.chapters||[]).length,total=p.targetChapters||1,pct=Math.min(100,Math.round(done/total*100));
 let bar=$("bookProgress"),label=$("bookProgressLabel"),phaseEl=$("livePhase"),previewEl=$("livePreview"),chapterEl=$("liveChapter");
 if(bar)bar.style.width=pct+"%";if(label)label.textContent=done+" / "+total+" chapters · "+pct+"%";
 if(phaseEl)phaseEl.textContent=phase||p.status||"Ready";
 if(chapterEl)chapterEl.textContent=p.generation?.currentChapter?"လက်ရှိ အခန်း "+p.generation.currentChapter+" / "+total:"";
 if(previewEl&&preview!==undefined)previewEl.textContent=preview.slice(-1800);
}
async function openProject(id){let p=(await all()).find(x=>x.id===id);if(!p)return;activeId=id;$("detailContent").innerHTML='<div class="detail-card"><small class="eyebrow">'+esc(p.genre)+'</small><h2>'+esc(p.title)+'</h2><p>'+esc(p.idea)+'</p><div class="action-grid"><button class="primary" id="outlineBtn">① Outline ဖန်တီးရန်</button><button class="primary" id="autoBtn">▶ စာအုပ်အဆုံးအထိ ရေးရန်</button><button class="secondary" id="bibleBtn">Story Bible</button><button class="secondary" id="editBtn">Chapter Editor</button></div><div class="progress"><span id="bookProgressLabel">'+(p.chapters||[]).length+' / '+p.targetChapters+' chapters · '+Math.round((p.chapters||[]).length/p.targetChapters*100)+'%</span><div><i id="bookProgress" style="width:'+Math.round((p.chapters||[]).length/p.targetChapters*100)+'%"></i></div></div><div class="live-progress"><div class="live-head"><b>✦ LIVE WRITING</b><span id="liveChapter"></span></div><div id="livePhase" class="live-phase">Ready</div><pre id="livePreview" class="live-preview">AI ရေးသားမှုစတင်ပါက စာသားများ ဒီနေရာတွင် တိုက်ရိုက်ပေါ်လာမည်။</pre></div><div id="projectStatus" class="hint">'+esc(p.status||"Draft")+'</div><div id="outlineView"></div><div id="memoryView"></div><button class="setting action" id="exportBook">စာအုပ် Export (TXT / Markdown / Print PDF)</button><button class="setting action" id="deleteProject">Project ဖျက်ရန်</button></div>';
$("outlineBtn").onclick=()=>makeOutline(p);$("autoBtn").onclick=()=>autoWrite(p);$("bibleBtn").onclick=()=>editBible(p);$("editBtn").onclick=()=>editor(p);$("exportBook").onclick=()=>exportBook(p);$("deleteProject").onclick=async()=>{if(confirm("Project ဖျက်မလား?")){await del(id);page("library")}};renderOutline(p);renderMemory(p);updateLiveProgress(p,p.generation?.phase||p.status||"Ready",p.generation?.preview||"")}
function renderOutline(p){$("outlineView").innerHTML=p.outline?.length?'<h3>Story Outline</h3>'+p.outline.map((x,i)=>'<div class="outline-item"><b>Chapter '+(i+1)+': '+esc(x.title||"")+'</b><p>'+esc(x.summary||x)+'</p></div>').join(""):'<p class="hint">Outline မရှိသေးပါ။</p>'}
function renderMemory(p){$("memoryView").innerHTML='<div class="memory-panel"><h3>✧ AI Memory / Resume</h3><p>'+esc(p.memory?.summary||"Memory ကို chapter ရေးပြီးနောက် အလိုအလျောက်ဖန်တီးမည်။")+'</p><p>ပြီးဆုံးသောအခန်း: '+(p.memory?.lastChapter||0)+' · နောက်တစ်ဆင့်: '+esc(p.memory?.nextStep||"")+'</p></div>'}
async function callAI(prompt,onChunk){
 let cfg=settings(),models=[cfg.model,...String(cfg.fallbackModels||"").split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean)].filter((x,i,a)=>x&&a.indexOf(x)===i);
 if(!cfg.apiKey)throw Error("Settings ထဲမှာ AI API Key ထည့်ပါ");
 let start=models.indexOf(localStorage.getItem("giNovelActiveModel"));if(start<0)start=0;let lastError;
 for(let step=0;step<models.length;step++){
  let model=models[(start+step)%models.length];
  try{
   let url,headers={"Content-Type":"application/json"},body;
   if(cfg.provider==="gemini"){url="https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":streamGenerateContent?alt=sse&key="+encodeURIComponent(cfg.apiKey);body=JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{temperature:.8}})}
   else{let base=(cfg.baseUrl||"").replace(/[/]+$/,"");if(!base.startsWith("https://"))throw Error("Base URL သည် HTTPS ဖြစ်ရပါမည်");url=base+"/chat/completions";headers.Authorization="Bearer "+cfg.apiKey;body=JSON.stringify({model,messages:[{role:"system",content:"You are a professional Burmese novelist and continuity editor. Follow the supplied locked canon, timeline, character facts and style exactly. Never retcon established events."},{role:"user",content:prompt}],temperature:.72,stream:true})}
   let response=await fetch(url,{method:"POST",headers,body});
   if(!response.ok){let e=Error((await response.text()).slice(0,600)||"AI provider error "+response.status);e.status=response.status;throw e}
   let answer="";
   if(response.body&&response.body.getReader){let reader=response.body.getReader(),decoder=new TextDecoder(),buffer="";
    while(true){let part=await reader.read();if(part.done)break;buffer+=decoder.decode(part.value,{stream:true});let lines=buffer.split(/\r?\n/);buffer=lines.pop()||"";
     for(let line of lines){line=line.trim();if(!line.startsWith("data:"))continue;let raw=line.slice(5).trim();if(!raw||raw==="[DONE]")continue;let data;try{data=JSON.parse(raw)}catch(_){continue}
      let piece=cfg.provider==="gemini"?(data.candidates?.[0]?.content?.parts?.map(x=>x.text||"").join("")||""):(data.choices?.[0]?.delta?.content||"");
      if(piece){answer+=piece;if(onChunk)onChunk(piece,answer,model)}
     }
    }
   }else{let data=await response.json();answer=cfg.provider==="gemini"?(data.candidates?.[0]?.content?.parts?.map(x=>x.text||"").join("")||""):(data.choices?.[0]?.message?.content||"");if(onChunk&&answer)onChunk(answer,answer,model)}
   if(!answer.trim())throw Error("AI response is empty");localStorage.setItem("giNovelActiveModel",model);if(model!==cfg.model)toast("Model အလိုအလျောက်ပြောင်းပြီး ဆက်ရေးနေသည်: "+model);return answer;
  }catch(e){lastError=e;let msg=String(e.message||"").toLowerCase();let exhausted=[402,403,408,409,413,429,500,502,503,504,529].includes(e.status)||/quota|rate.?limit|token limit|context length|capacity|overload|credits|billing|resource exhausted|temporarily unavailable/.test(msg);if(!exhausted||step===models.length-1)throw e;toast("Model limit ရောက်နေသည်။ နောက် Model သို့ အလိုအလျောက်ပြောင်းနေသည်: "+models[(start+step+1)%models.length])}
 }
 throw lastError||Error("Configured models များ အသုံးမပြုနိုင်ပါ");
}
function lockCanon(p){
 if(!p.memory)p.memory={};
 if(!p.memory.canonLock)p.memory.canonLock={title:p.title,idea:p.idea,genre:p.genre,style:p.style,bible:JSON.parse(JSON.stringify(p.bible||{})),lockedAt:Date.now()};
 return p.memory.canonLock;
}
function continuityPackage(p){
 let canon=lockCanon(p),m=p.memory||{},summaries=(p.chapters||[]).map(c=>"Chapter "+c.no+" — "+c.title+": "+(c.summary||"")).filter(x=>!x.endsWith(": "));
 let recent=(p.chapters||[]).slice(-2).map(c=>"Chapter "+c.no+" ending/context:\\n"+String(c.content||"").slice(-3200)).join("\\n\\n");
 return {canon,summary:m.summary||"",chapterSummaries:summaries.join("\\n").slice(-14000),timeline:m.timeline||[],continuity:m.continuity||[],recent};
}
async function refreshStoryMemory(p,chapter){
 let m=p.memory||(p.memory={}),pkg=continuityPackage(p);
 try{
  let raw=await callAI("Update the persistent Burmese novel continuity memory. Return JSON only with keys chapterSummary, summary (under 1000 Burmese words), timeline (array of concise chronological events), continuity (array of immutable facts, character states, relationships, unresolved threads and promises). Do not invent facts. Keep prior facts unless this chapter explicitly changes them.\\nLOCKED CANON: "+JSON.stringify(pkg.canon)+"\\nPREVIOUS MEMORY: "+JSON.stringify({summary:m.summary,timeline:m.timeline,continuity:m.continuity})+"\\nNEW CHAPTER: "+chapter.content.slice(0,14000));
  let clean=raw.replace(/^\s*```(?:json)?/i,"").replace(/```\s*$/,"").trim(),data=JSON.parse(clean);if(data.chapterSummary)chapter.summary=data.chapterSummary;
  if(data.summary)m.summary=data.summary;
  if(Array.isArray(data.timeline))m.timeline=data.timeline.slice(-160);
  if(Array.isArray(data.continuity))m.continuity=data.continuity.slice(-200);
 }catch(e){
  chapter.summary=chapter.summary||("အခန်း "+chapter.no+" အကျဉ်း: "+chapter.content.slice(0,500).replace(/\s+/g," ")+" … နောက်ဆုံးအခြေအနေ: "+chapter.content.slice(-500).replace(/\\s+/g," "));
  m.continuity=m.continuity||[];
  m.memoryWarning="AI memory update မအောင်မြင်သော်လည်း Chapter checkpoint ကို သိမ်းထားပြီးဖြစ်သည်။ "+e.message;
 }
 m.lastChapter=chapter.no;m.nextStep=chapter.no<p.targetChapters?"အခန်း "+(chapter.no+1)+" ဆက်ရေးရန်":"ဇာတ်လမ်းအဆုံးသတ် စစ်ဆေးရန်";
 m.updatedAt=Date.now();return m;
}
async function makeOutline(p){try{$("projectStatus").textContent="Outline ရေးနေသည်…";let raw=await callAI("Create a complete "+p.targetChapters+" chapter novel outline as valid JSON array only. Each item: title, summary, key_events, cliffhanger. Burmese language. Title: "+p.title+"\nPremise: "+p.idea+"\nGenre: "+p.genre+"\nStyle: "+p.style);let clean=raw.replace(/^```json?/i,"").replace(/```$/,"").trim();let arr=JSON.parse(clean);if(!Array.isArray(arr))throw Error("Outline JSON array မဟုတ်ပါ");p.outline=arr.slice(0,p.targetChapters);p.status="Outline Ready";p.updatedAt=Date.now();await put(p);renderOutline(p);$("projectStatus").textContent="Outline သိမ်းပြီးပါပြီ";toast("Outline ဖန်တီးပြီးပါပြီ")}catch(e){$("projectStatus").textContent=e.message;toast(e.message)}}
async function autoWrite(p){
 if(!p.outline?.length){await makeOutline(p);p=(await all()).find(x=>x.id===p.id);if(!p?.outline?.length)return}
 let token=++runToken,ms=memSettings();lockCanon(p);p.status="Writing";p.generation={phase:"Preparing chapter",currentChapter:(p.chapters||[]).length+1,preview:""};await put(p);updateLiveProgress(p,"Preparing chapter","");
 for(let n=(p.chapters||[]).length+1;n<=p.targetChapters;n++){
  if(token!==runToken)break;
  let pkg=continuityPackage(p),brief=p.outline[n-1]||{};
  let prompt="Continue the SAME existing Burmese novel. Write chapter "+n+" of "+p.targetChapters+". Do not restart, retell, contradict, rename, resurrect, or alter established characters/events. Match the existing prose voice, pacing, point of view and language.\\nLOCKED CANON (never change): "+JSON.stringify(pkg.canon)+"\\nPERSISTENT STORY SUMMARY: "+pkg.summary+"\\nALL PRIOR CHAPTER SUMMARIES: "+pkg.chapterSummaries+"\\nTIMELINE: "+JSON.stringify(pkg.timeline)+"\\nCONTINUITY FACTS / OPEN THREADS: "+JSON.stringify(pkg.continuity)+"\\nCURRENT CHAPTER OUTLINE: "+JSON.stringify(brief)+"\\nPREVIOUS CHAPTERS' LAST SCENES: "+pkg.recent+"\\nWrite a full detailed chapter that begins exactly after the last saved scene. Do not add an introduction or summary.";
  try{
   $("projectStatus").textContent="အခန်း "+n+" ရေးသားနေသည်…";
   p.generation={phase:"Streaming chapter "+n,currentChapter:n,preview:""};updateLiveProgress(p,"Streaming · Model is writing…","");
   let content=await callAI(prompt,(piece,full,model)=>{if(token!==runToken)return;p.generation={phase:"Streaming · "+model,currentChapter:n,preview:full};updateLiveProgress(p,"Streaming · "+model,full);$("projectStatus").textContent="အခန်း "+n+" · "+full.length.toLocaleString()+" characters ရေးနေသည်…"});
   let chapter={no:n,title:brief.title||"အခန်း "+n,content,createdAt:Date.now(),summary:""};
   p.chapters.push(chapter);p.generation={phase:"Chapter saved · updating memory",currentChapter:n,preview:content.slice(-1800)};updateLiveProgress(p,"Chapter saved · updating memory",content);
   p.memory=p.memory||{};p.memory.lastChapter=n;p.memory.nextStep="Memory update pending";
   p.status="Checkpoint "+n+" saved";p.updatedAt=Date.now();
   // Save the complete chapter before any optional memory request.
   await put(p);
   $("projectStatus").textContent="အခန်း "+n+" သိမ်းပြီးပြီ · Memory ကို background မှာ update လုပ်နေသည်…";
   if(ms.memory)await refreshStoryMemory(p,chapter);
   else {p.memory.lastChapter=n;p.memory.nextStep=n<p.targetChapters?"အခန်း "+(n+1)+" ဆက်ရေးရန်":"စာအုပ်ပြီးစီးမှု စစ်ဆေးရန်"}
   p.updatedAt=Date.now();p.status=n===p.targetChapters?"Completed":"Checkpoint "+n+" saved";await put(p)
   $("projectStatus").textContent="အခန်း "+n+" / "+p.targetChapters+" · Continuity memory သိမ်းပြီး";
   renderMemory(p);updateLiveProgress(p,"Chapter "+n+" saved",content);
  }catch(e){
   p.status="Paused: "+e.message;p.generation={phase:"Paused: "+e.message,currentChapter:n,preview:p.generation?.preview||""};p.updatedAt=Date.now();await put(p);updateLiveProgress(p,p.generation.phase,p.generation.preview);
   $("projectStatus").textContent="ရပ်ထားသည်: "+e.message;
   toast("ရေးသားမှု ရပ်သွားသည်။ သိမ်းပြီးသားအခန်းများ မပျောက်ပါ။");break;
  }
 }
 if(p.generation)p.generation.phase=p.status==="Completed"?"Completed":"Paused / stopped";await put(p);await render();if(token===runToken&&p.status==="Completed")toast("စာအုပ်ရေးသားပြီးပါပြီ");
}
function editor(p){$("editorContent").innerHTML='<h2>Chapter Editor</h2><p class="hint">အခန်းတစ်ခန်းကို ရွေးပြီး ပြင်ဆင်ပါ။ Auto-save နှိပ်ပါ။</p><select id="chapterSelect">'+(p.chapters||[]).map((c,i)=>'<option value="'+i+'">Chapter '+c.no+' — '+esc(c.title)+'</option>').join("")+'</select><input id="chapterTitle" placeholder="Chapter title"><textarea id="chapterText" rows="18"></textarea><div class="action-grid"><button class="primary" id="saveChapter">Save</button><button class="secondary" id="rewriteChapter">AI Polish</button></div>';$("editorBack").onclick=()=>page("detail");function load(){let c=p.chapters[+$("chapterSelect").value];if(c){$("chapterTitle").value=c.title;$("chapterText").value=c.content}}$("chapterSelect").onchange=load;$("saveChapter").onclick=async()=>{let c=p.chapters[+$("chapterSelect").value];if(c){c.title=$("chapterTitle").value;c.content=$("chapterText").value;p.updatedAt=Date.now();await put(p);toast("Chapter သိမ်းပြီးပါပြီ")}};$("rewriteChapter").onclick=async()=>{try{$("chapterText").value=await callAI("Polish and improve this Burmese novel chapter. Preserve all plot facts. Output only revised prose:\n"+$("chapterText").value)}catch(e){toast(e.message)}};load();page("editor")}
function editBible(p){let b=p.bible||{characters:[],places:[],facts:[]};let val=JSON.stringify(b,null,2);let x=prompt("Story Bible JSON (characters, places, facts)",val);if(x===null)return;try{p.bible=JSON.parse(x);put(p).then(()=>toast("Story Bible သိမ်းပြီးပါပြီ"))}catch(e){toast("JSON format မမှန်ပါ")}}
function exportBook(p){let text=p.title+"\n\n"+p.idea+"\n\n"+(p.chapters||[]).map(c=>c.title+"\n\n"+c.content).join("\n\n");let blob=new Blob([text],{type:"text/markdown;charset=utf-8"}),a=document.createElement("a"),u=URL.createObjectURL(blob);a.href=u;a.download=p.title.replace(/[^\p{L}\p{N}-]+/gu,"_")+".md";a.click();URL.revokeObjectURL(u)}
function loadSettings(){let s=settings();$("provider").value=s.provider;$("baseUrl").value=s.baseUrl;$("model").value=s.model;$("fallbackModels").value=s.fallbackModels||"";$("apiKey").value=s.apiKey;let m=memSettings();$("memoryEnabled").checked=m.memory;$("checkpointEnabled").checked=m.checkpoint}
async function backup(){let data={app:"GI NOVEL STORY GENERATOR",version:2,createdAt:new Date().toISOString(),projects:await all(),settings:settings(),memorySettings:memSettings()};let a=document.createElement("a"),u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));a.href=u;a.download="GI-Novel-Backup.json";a.click();URL.revokeObjectURL(u)}
async function restore(file){try{let d=JSON.parse(await file.text());if(!Array.isArray(d.projects))throw Error();for(let p of d.projects)if(p.id&&p.title)await put(p);if(d.settings)localStorage.setItem(KEY,JSON.stringify(d.settings));if(d.memorySettings)localStorage.setItem("giNovelMem",JSON.stringify(d.memorySettings));await render();toast("Backup Restore ပြီးပါပြီ")}catch(e){toast("Backup ဖိုင် မမှန်ကန်ပါ")}}
document.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>page(b.dataset.page));$("newBtn").onclick=$("libraryNew").onclick=()=>page("create");$("createBtn").onclick=create;$("search").oninput=render;$("backupBtn").onclick=$("exportBtn").onclick=backup;$("importBtn").onclick=()=>{let f=document.createElement("input");f.type="file";f.accept=".json";f.onchange=()=>f.files[0]&&restore(f.files[0]);f.click()};$("saveSettings").onclick=saveSettings;$("testProvider").onclick=async()=>{saveSettings();try{let t=await callAI("Reply exactly OK");toast("AI Connected: "+t.slice(0,30))}catch(e){toast(e.message)}};$("memoryEnabled").onchange=$("checkpointEnabled").onchange=()=>localStorage.setItem("giNovelMem",JSON.stringify({memory:$("memoryEnabled").checked,checkpoint:$("checkpointEnabled").checked}));$("editorBack").onclick=()=>page("detail");
openDB().then(async()=>{let s=settings();$("providerStatus").textContent=s.apiKey?"READY":"LOCAL";await render()}).catch(e=>toast("Local DB error: "+e.message));
})();