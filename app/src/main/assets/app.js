(()=>{"use strict";
const $=id=>document.getElementById(id),DB="gi-novel-local-v2",KEY="giNovelAISettings";
let db,activeId=null,runToken=0,activeAbortController=null,providerModels=[];
const defaults={provider:"openai",baseUrl:"https://api.groq.com/openai/v1",model:"openai/gpt-oss-120b",apiKey:""};
const settings=()=>{let v={...defaults,...JSON.parse(localStorage.getItem(KEY)||"{}")};if(v.apiKeyEncrypted&&window.GINative){try{v.apiKey=window.GINative.decryptSecret(v.apiKeyEncrypted)||""}catch(e){v.apiKey=""}}return v};
const saveSettings=()=>{const prior=settings(),key=$("apiKey").value.trim()||prior.apiKey;const s={provider:$("provider").value,baseUrl:$("baseUrl").value.trim(),model:$("model").value.trim(),fallbackModels:$("fallbackModels").value.trim(),apiKey:key};if(window.GINative&&s.apiKey){const encrypted=window.GINative.encryptSecret(s.apiKey);if(!encrypted||encrypted.startsWith("ENC_ERROR:")){toast("API Key encryption မအောင်မြင်ပါ");return}s.apiKeyEncrypted=encrypted;s.apiKey=""}localStorage.setItem(KEY,JSON.stringify(s));$("providerStatus").textContent=key?"KEY SAVED":"LOCAL";$("apiKey").value="";toast("AI Settings သိမ်းပြီးပါပြီ")};
const memSettings=()=>JSON.parse(localStorage.getItem("giNovelMem")||'{"memory":true,"checkpoint":true}');
const toast=s=>{$("toast").textContent=s;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2600)};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function openDB(){return new Promise((ok,no)=>{let r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore("projects",{keyPath:"id"});r.onsuccess=()=>{db=r.result;ok()};r.onerror=()=>no(r.error)})}
const all=()=>new Promise((ok,no)=>{let r=db.transaction("projects").objectStore("projects").getAll();r.onsuccess=()=>ok(r.result.sort((a,b)=>b.updatedAt-a.updatedAt));r.onerror=()=>no(r.error)});
const put=p=>new Promise((ok,no)=>{let r=db.transaction("projects","readwrite").objectStore("projects").put(p);r.onsuccess=ok;r.onerror=()=>no(r.error)});
const del=id=>new Promise(ok=>{let r=db.transaction("projects","readwrite").objectStore("projects").delete(id);r.onsuccess=ok});
function page(id){document.querySelectorAll(".screen").forEach(x=>x.classList.toggle("active",x.id===id));document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x.dataset.page===id));if(id==="home"||id==="library")render().catch(e=>toast("စာအုပ်စင် ဖွင့်မရပါ: "+(e.message||e)));if(id==="settings")loadSettings()}
function card(p){return '<button class="book" data-open="'+esc(p.id)+'"><span class="bookmark">G.I</span><span class="bookinfo"><b>'+esc(p.title)+'</b><small>'+esc(p.genre)+' · '+(p.chapters||[]).length+'/'+p.targetChapters+' အခန်း · '+esc(p.status||"Draft")+'</small></span><span>›</span></button>'}
async function render(){try{let a=await all();$("projectCount").textContent=a.length;$("chapterCount").textContent=a.reduce((n,p)=>n+(Array.isArray(p.chapters)?p.chapters.length:0),0);let q=String($("search")?.value||"").toLowerCase(),f=a.filter(p=>String(p.title||"").toLowerCase().includes(q));$("recentList").innerHTML=a.slice(0,4).map(card).join("")||'<div class="empty">Project မရှိသေးပါ။</div>';$("libraryList").innerHTML=f.map(card).join("");$("emptyLibrary").style.display=f.length?"none":"block"}catch(e){console.error("Project list error",e);toast("စာအုပ်စင်ဖွင့်မရပါ: "+(e.message||e));}}
async function create(){let title=$("title").value.trim(),idea=$("idea").value.trim();if(!title||idea.length<5)return toast("အမည်နှင့် ဇာတ်လမ်းအိုင်ဒီယာ ဖြည့်ပါ");let p={id:crypto.randomUUID(),title,idea,genre:$("genre").value,targetChapters:Math.min(100,Math.max(1,+$("chapters").value||12)),style:$("style").value,createdAt:Date.now(),updatedAt:Date.now(),outline:[],chapters:[],bible:{characters:[],places:[],facts:[]},memory:{summary:"",continuity:[],lastChapter:0,nextStep:"Outline ဖန်တီးရန်"},status:"Draft"};await put(p);activeId=p.id;page("detail");openProject(p.id)}
function updateLiveProgress(p,phase,preview){
 let done=(p.chapters||[]).length,total=p.targetChapters||1,pct=Math.min(100,Math.round(done/total*100));
 let bar=$("bookProgress"),label=$("bookProgressLabel"),phaseEl=$("livePhase"),previewEl=$("livePreview"),chapterEl=$("liveChapter");
 if(bar)bar.style.width=pct+"%";if(label)label.textContent=done+" / "+total+" chapters · "+pct+"%";
 if(phaseEl)phaseEl.textContent=phase||p.status||"Ready";
 if(chapterEl)chapterEl.textContent=p.generation?.currentChapter?"လက်ရှိ အခန်း "+p.generation.currentChapter+" / "+total:"";
 if(previewEl&&preview!==undefined)previewEl.textContent=preview.slice(-1800);
}
async function openProject(id){let p=(await all()).find(x=>String(x.id)===String(id));if(!p){toast("ဒီ Project ကို Local Storage ထဲမှာ ရှာမတွေ့ပါ။ Backup ရှိပါက Restore လုပ်ပါ။");return}activeId=p.id;page("detail");$("detailContent").innerHTML='<div class="detail-card"><small class="eyebrow">'+esc(p.genre)+'</small><h2>'+esc(p.title)+'</h2><p>'+esc(p.idea)+'</p><div class="action-grid"><button class="primary" id="outlineBtn">① Outline ဖန်တီးရန်</button><button class="primary" id="autoBtn">▶ စတင် / Checkpoint မှ ဆက်ရေးရန်</button><button class="secondary" id="bibleBtn">Story Bible</button><button class="secondary" id="editBtn">Chapter Editor</button><button class="secondary" id="readBtn">စာဖတ်မုဒ်</button><button class="secondary" id="checkBtn">Continuity စစ်ဆေးရန်</button><button class="secondary" id="criticBtn">AI စာအုပ်ဝေဖန်ချက်</button><button class="secondary" id="pauseBtn">■ Pause</button></div><div class="progress"><span id="bookProgressLabel">'+(p.chapters||[]).length+' / '+p.targetChapters+' chapters · '+Math.round((p.chapters||[]).length/p.targetChapters*100)+'%</span><div><i id="bookProgress" style="width:'+Math.round((p.chapters||[]).length/p.targetChapters*100)+'%"></i></div></div><div class="live-progress"><div class="live-head"><b>✦ LIVE WRITING</b><span id="liveChapter"></span></div><div id="livePhase" class="live-phase">Ready</div><pre id="livePreview" class="live-preview">AI ရေးသားမှုစတင်ပါက စာသားများ ဒီနေရာတွင် တိုက်ရိုက်ပေါ်လာမည်။</pre></div><div id="projectStatus" class="hint">'+esc(p.status||"Draft")+'</div><div id="outlineView"></div><div id="memoryView"></div><pre id="continuityReport" class="continuity-report" style="display:none"></pre><pre id="criticReport" class="continuity-report" style="display:none"></pre><button class="setting action" id="exportBook">စာအုပ် Export (TXT / Markdown / Print PDF)</button><button class="setting action" id="deleteProject">Project ဖျက်ရန်</button></div>';
$("outlineBtn").onclick=()=>makeOutline(p);$("autoBtn").onclick=()=>autoWrite(p);$("bibleBtn").onclick=()=>editBible(p);$("editBtn").onclick=()=>editor(p);$("readBtn").onclick=()=>openReadingMode(p);$("checkBtn").onclick=()=>consistencyCheck(p);$("criticBtn").onclick=()=>aiCritic(p);$("pauseBtn").onclick=async()=>{runToken++;if(activeAbortController)activeAbortController.abort();p.status="Paused by user";p.generation={...(p.generation||{}),phase:"Paused by user",draft:p.generation?.draft||""};p.updatedAt=Date.now();await put(p);$("projectStatus").textContent="Paused · သိမ်းပြီးပါပြီ";toast("ရေးသားမှုကို ခေတ္တရပ်ထားပါပြီ")};$("exportBook").onclick=()=>exportBook(p);$("deleteProject").onclick=async()=>{if(confirm("Project ဖျက်မလား?")){await del(id);page("library")}};renderOutline(p);renderMemory(p);updateLiveProgress(p,p.generation?.phase||p.status||"Ready",p.generation?.preview||"")}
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
   let response=await fetch(url,{method:"POST",headers,body,signal:activeAbortController?.signal});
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
 let token=++runToken,ms=memSettings(),resumeChapter=Number(p.generation?.currentChapter||0),resumeDraft=String(p.generation?.draft||"");lockCanon(p);p.status="Writing";p.generation={...(p.generation||{}),phase:"Preparing chapter",currentChapter:(p.chapters||[]).length+1,preview:p.generation?.preview||"",draft:resumeDraft};await put(p);updateLiveProgress(p,"Preparing chapter","");
 for(let n=(p.chapters||[]).length+1;n<=p.targetChapters;n++){
  if(token!==runToken)break;
  let pkg=continuityPackage(p),brief=p.outline[n-1]||{};
  let prompt="Continue the SAME existing Burmese novel. Write chapter "+n+" of "+p.targetChapters+". Do not restart, retell, contradict, rename, resurrect, or alter established characters/events. Match the existing prose voice, pacing, point of view and language.\\nLOCKED CANON (never change): "+JSON.stringify(pkg.canon)+"\\nPERSISTENT STORY SUMMARY: "+pkg.summary+"\\nALL PRIOR CHAPTER SUMMARIES: "+pkg.chapterSummaries+"\\nTIMELINE: "+JSON.stringify(pkg.timeline)+"\\nCONTINUITY FACTS / OPEN THREADS: "+JSON.stringify(pkg.continuity)+"\\nCURRENT CHAPTER OUTLINE: "+JSON.stringify(brief)+"\\nPREVIOUS CHAPTERS' LAST SCENES: "+pkg.recent+"\\nWrite a full detailed chapter that begins exactly after the last saved scene. Do not add an introduction or summary.";
  try{
   $("projectStatus").textContent="အခန်း "+n+" ရေးသားနေသည်…";
   let carry=resumeChapter===n?resumeDraft:"";p.generation={...(p.generation||{}),phase:"Streaming chapter "+n,currentChapter:n,preview:carry.slice(-1800),draft:carry};updateLiveProgress(p,"Streaming · Model is writing…",carry);
   if(carry){prompt+="\\nA PREVIOUS INTERRUPTED GENERATION EXISTS. Continue naturally from this exact partial text without repeating it:\\n"+carry.slice(-9000)};activeAbortController=new AbortController();let responseText=await callAI(prompt,(piece,full,model)=>{if(token!==runToken)return;let combined=carry+full;p.generation={phase:"Streaming · "+model,currentChapter:n,preview:combined.slice(-1800),draft:combined};updateLiveProgress(p,"Streaming · "+model,combined);if(ms.checkpoint)saveDraftCheckpoint(p,n,combined);$("projectStatus").textContent="အခန်း "+n+" · "+combined.length.toLocaleString()+" characters ရေးနေသည်…"});activeAbortController=null;if(token!==runToken){p.status="Paused by user";p.generation={...(p.generation||{}),phase:"Paused by user",draft:carry+responseText};await put(p);break}let content=carry+responseText;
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
   activeAbortController=null;if(token!==runToken){p.status="Paused by user";p.generation={...(p.generation||{}),phase:"Paused by user"};p.updatedAt=Date.now();await put(p);break}
   p.status="Paused: "+e.message;p.generation={...(p.generation||{}),phase:"Paused: "+e.message,currentChapter:n,preview:p.generation?.preview||"",draft:p.generation?.draft||""};p.updatedAt=Date.now();await put(p);updateLiveProgress(p,p.generation.phase,p.generation.preview);
   $("projectStatus").textContent="ရပ်ထားသည်: "+e.message;
   toast("ရေးသားမှု ရပ်သွားသည်။ သိမ်းပြီးသားအခန်းများ မပျောက်ပါ။");break;
  }
 }
 if(p.generation)p.generation.phase=p.status==="Completed"?"Completed":"Paused / stopped";await put(p);await render();if(token===runToken&&p.status==="Completed")toast("စာအုပ်ရေးသားပြီးပါပြီ");
}
function editor(p){$("editorContent").innerHTML='<h2>Chapter Editor</h2><p class="hint">အခန်းတစ်ခန်းကို ရွေးပြီး ပြင်ဆင်ပါ။ Auto-save နှိပ်ပါ။</p><select id="chapterSelect">'+(p.chapters||[]).map((c,i)=>'<option value="'+i+'">Chapter '+c.no+' — '+esc(c.title)+'</option>').join("")+'</select><input id="chapterTitle" placeholder="Chapter title"><textarea id="chapterText" rows="18"></textarea><div id="editorSaveState" class="hint">Auto-save enabled</div><div class="action-grid"><button class="primary" id="saveChapter">Save</button><button class="secondary" id="rewriteChapter">AI Polish</button><button class="secondary" id="dialogueChapter">Dialogue Polish</button></div>';$("editorBack").onclick=()=>page("detail");function load(){let c=p.chapters[+$("chapterSelect").value];if(c){$("chapterTitle").value=c.title;$("chapterText").value=c.content}}$("chapterSelect").onchange=load;$("chapterText").oninput=$("chapterTitle").oninput=()=>{clearTimeout(autosaveTimer);autosaveTimer=setTimeout(async()=>{let c=p.chapters[+$("chapterSelect").value];if(c){c.title=$("chapterTitle").value;c.content=$("chapterText").value;p.updatedAt=Date.now();await put(p);$("editorSaveState").textContent="✓ Auto-saved"}},900);$("editorSaveState").textContent="Saving…"};$("saveChapter").onclick=async()=>{let c=p.chapters[+$("chapterSelect").value];if(c){c.title=$("chapterTitle").value;c.content=$("chapterText").value;p.updatedAt=Date.now();await put(p);$("editorSaveState").textContent="✓ Saved";toast("Chapter သိမ်းပြီးပါပြီ")}};$("rewriteChapter").onclick=async()=>{try{$("chapterText").value=await callAI("Polish and improve this Burmese novel chapter. Preserve all plot facts. Output only revised prose: "+$("chapterText").value);$("chapterText").dispatchEvent(new Event("input"))}catch(e){toast(e.message)}};$("dialogueChapter").onclick=async()=>{try{$("chapterText").value=await callAI("Polish only dialogue and dialogue tags. Make every character voice distinct and natural. Preserve plot, action and narration. Return the full chapter only: "+$("chapterText").value);$("chapterText").dispatchEvent(new Event("input"))}catch(e){toast(e.message)}};load();page("editor")}
function editBible(p){let b=p.bible||{characters:[],places:[],facts:[]};let val=JSON.stringify(b,null,2);let x=prompt("Story Bible JSON (characters, places, facts)",val);if(x===null)return;try{p.bible=JSON.parse(x);put(p).then(()=>toast("Story Bible သိမ်းပြီးပါပြီ"))}catch(e){toast("JSON format မမှန်ပါ")}}
function exportBook(p){let f=prompt("Export format: txt, md, html, pdf, epub, docx","epub");if(f)exportFormat(p,f.toLowerCase().trim()).catch(e=>toast("Export error: "+e.message))}
function loadSettings(){let s=settings();$("provider").value=s.provider;$("baseUrl").value=s.baseUrl;$("model").value=s.model;$("fallbackModels").value=s.fallbackModels||"";$("apiKey").value=s.apiKey;let m=memSettings();$("memoryEnabled").checked=m.memory;$("checkpointEnabled").checked=m.checkpoint;if(s.apiKey){$("modelCount").textContent="သိမ်းထားသော API Key ဖြင့် Model စာရင်းကို ရယူနေသည်…";loadModels()}}
function renderModelChoices(){
 const q=String($("modelSearch").value||"").trim().toLowerCase(),freeOnly=$("freeOnly").checked;
 const rows=providerModels.filter(x=>(!freeOnly||/(^|[-/:._])(free|free-tier|trial)([-/:._]|$)|:free$/i.test(x))&&(!q||x.toLowerCase().includes(q)));
 $("modelResults").innerHTML=rows.map(x=>'<button type="button" class="model-option" data-model="'+esc(x)+'">'+esc(x)+'</button>').join("")||'<div class="model-empty">ကိုက်ညီသော Model မတွေ့ပါ။ Search/Free Filter ပြန်စစ်ပါ။</div>';
 $("modelCount").textContent=rows.length+" / "+providerModels.length+" models"+(freeOnly?" · free-tagged":"");
}
async function loadModels(){
 const saved=settings(),cfg={...saved,provider:$("provider").value,baseUrl:$("baseUrl").value.trim(),apiKey:$("apiKey").value.trim()||saved.apiKey};
 if(!cfg.apiKey)return toast("Model စာရင်းရယူရန် API Key အရင်ထည့်ပါ");
 const btn=$("loadModels");btn.disabled=true;btn.textContent="Loading…";
 try{
  let url,headers={};
  if(cfg.provider==="gemini")url="https://generativelanguage.googleapis.com/v1beta/models?key="+encodeURIComponent(cfg.apiKey);
  else{const base=(cfg.baseUrl||"").replace(/\/+$/,"");if(!base.startsWith("https://"))throw Error("Base URL သည် HTTPS ဖြစ်ရပါမည်");url=base+"/models";headers.Authorization="Bearer "+cfg.apiKey}
  const res=await fetch(url,{headers,cache:"no-store"});if(!res.ok)throw Error("Model API Error "+res.status+" · "+(await res.text()).slice(0,180));
  const data=await res.json();
  providerModels=cfg.provider==="gemini"?(data.models||[]).filter(x=>(x.supportedGenerationMethods||[]).includes("generateContent")).map(x=>String(x.name||"").replace(/^models\//,"")):(data.data||data.models||[]).map(x=>typeof x==="string"?x:x.id||x.name).filter(Boolean);
  providerModels=[...new Set(providerModels)].sort();if(!providerModels.length)throw Error("Provider က Model စာရင်း မပေးပါ");
  renderModelChoices();
  const current=$("model").value;if(!providerModels.includes(current)&&providerModels.length)$("model").value=providerModels[0];renderModelChoices()
  toast(providerModels.length+" Models ရရှိပါပြီ။ Search လုပ်ပြီး ရွေးနိုင်ပါပြီ။");
 }catch(e){$("modelCount").textContent="Model Load Error: "+e.message;toast("Model Load မအောင်မြင်ပါ: "+e.message)}
 finally{btn.disabled=false;btn.textContent="Model စာရင်း Auto Load"}
}
async function refreshNetwork(){
 const el=$("networkStatus"),home=$("networkStatusHome");if(!el)return;el.textContent="စစ်ဆေးနေသည်…";el.dataset.state="checking";if(home)home.textContent="…";
 if(!navigator.onLine){el.textContent="OFFLINE";el.dataset.state="offline";if(home)home.textContent="OFFLINE";return}
 let timer;try{const controller=new AbortController();timer=setTimeout(()=>controller.abort(),6500);await fetch("https://www.google.com/generate_204",{mode:"no-cors",cache:"no-store",signal:controller.signal});el.textContent="ONLINE";el.dataset.state="online";if(home)home.textContent="ONLINE"}
 catch(e){el.textContent="NO INTERNET";el.dataset.state="offline";if(home)home.textContent="OFFLINE"}finally{clearTimeout(timer)}
}

async function backup(){let cfg=settings();let data={app:"GI NOVEL STORY GENERATOR",version:3,createdAt:new Date().toISOString(),projects:await all(),settings:{...cfg,apiKey:"",apiKeyEncrypted:""},memorySettings:memSettings(),securityNote:"API key intentionally excluded from backup. Re-enter it after restore."};let json=JSON.stringify(data,null,2);if(window.GINative&&window.GINative.exportBackup){window.GINative.exportBackup(json);return}let a=document.createElement("a"),u=URL.createObjectURL(new Blob([json],{type:"application/json"}));a.href=u;a.download="GI-Novel-Backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)}
async function restoreData(d){if(!Array.isArray(d.projects))throw Error("Invalid backup");for(let p of d.projects)if(p.id&&p.title)await put(p);if(d.settings){d.settings.apiKey="";d.settings.apiKeyEncrypted="";localStorage.setItem(KEY,JSON.stringify(d.settings))}if(d.memorySettings)localStorage.setItem("giNovelMem",JSON.stringify(d.memorySettings));await render();toast("Backup Restore ပြီးပါပြီ · API Key ကို ပြန်ထည့်ပါ")}async function restore(file){try{await restoreData(JSON.parse(await file.text()))}catch(e){toast("Backup ဖိုင် မမှန်ကန်ပါ")}}window.restoreBackup=async json=>{try{await restoreData(JSON.parse(json))}catch(e){toast("Backup ဖိုင် မမှန်ကန်ပါ")}};

/* Complete usability layer: recovery, pause/resume, reading mode, rich exports and continuity tools. */
let autosaveTimer=0,lastDraftSave=0;
const safeName=s=>String(s||"GI-Novel").replace(/[\\/:*?"<>|]+/g,"_").slice(0,90);
async function saveDraftCheckpoint(p,n,full){
 const now=Date.now(); if(now-lastDraftSave<4500 && full.length%900>0)return;
 lastDraftSave=now;p.generation=p.generation||{};p.generation.currentChapter=n;p.generation.draft=full;p.generation.preview=full.slice(-1800);p.generation.savedAt=now;p.updatedAt=now;
 try{await put(p)}catch(e){}
}
function crc32(bytes){let c=-1;for(let i=0;i<bytes.length;i++){c^=bytes[i];for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^-1)>>>0}
function zipStore(files){
 const enc=new TextEncoder(),parts=[],central=[];let offset=0;
 const u16=n=>[n&255,(n>>>8)&255],u32=n=>[n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255];
 for(const file of files){const name=enc.encode(file.name),data=typeof file.data==="string"?enc.encode(file.data):file.data,crc=crc32(data);
  const local=new Uint8Array([...u32(0x04034b50),...u16(20),...u16(0),...u16(0),...u16(0),...u16(0),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0),...name,...data]);parts.push(local);
  const cent=new Uint8Array([...u32(0x02014b50),...u16(20),...u16(20),...u16(0),...u16(0),...u16(0),...u16(0),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(offset),...name]);central.push(cent);offset+=local.length;
 }
 const centralSize=central.reduce((n,x)=>n+x.length,0),end=new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(centralSize),...u32(offset),...u16(0)]);
 const allParts=[...parts,...central,end],size=allParts.reduce((n,x)=>n+x.length,0),out=new Uint8Array(size);let pos=0;for(const x of allParts){out.set(x,pos);pos+=x.length}return out;
}
function novelText(p){return p.title+"\n"+p.idea+"\n\n"+(p.chapters||[]).map(c=>c.title+"\n\n"+c.content).join("\n\n")}
async function triggerDownload(blob,name){if(window.GINative&&window.GINative.saveFile){const bytes=new Uint8Array(await blob.arrayBuffer());let bin="";for(let i=0;i<bytes.length;i+=0x8000)bin+=String.fromCharCode(...bytes.subarray(i,i+0x8000));window.GINative.saveFile(name,blob.type||"application/octet-stream",btoa(bin));return}const a=document.createElement("a"),u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)}
async function exportFormat(p,format){
 const name=safeName(p.title),chapters=p.chapters||[];
 if(format==="txt"||format==="md"){triggerDownload(new Blob([novelText(p)],{type:"text/plain;charset=utf-8"}),name+"."+(format==="md"?"md":"txt"));return}
 if(format==="html"||format==="pdf"){
  let font="";try{const r=await fetch("fonts/NotoSansMyanmar.ttf");if(r.ok){const b=new Uint8Array(await r.arrayBuffer());let s="";for(let i=0;i<b.length;i+=0x8000)s+=String.fromCharCode(...b.subarray(i,i+0x8000));font="data:font/ttf;base64,"+btoa(s)}}catch(e){}
  const body=chapters.map(c=>"<section><h2>"+esc(c.title)+"</h2><p>"+esc(c.content).replace(/\n/g,"<br>")+"</p></section>").join("");
  const doc='<!doctype html><html lang="my"><meta charset="utf-8"><title>'+esc(p.title)+'</title><style>@font-face{font-family:Myanmar;src:url('+font+') format("truetype")}body{font-family:Myanmar,serif;line-height:1.9;max-width:760px;margin:32px auto;padding:0 22px;color:#171717}h1,h2{text-align:center}section{page-break-before:always;white-space:normal}@media print{body{margin:0 auto}section{break-before:page}}</style><h1>'+esc(p.title)+'</h1><p>'+esc(p.idea)+'</p>'+body+'</html>';
  if(format==="html"){triggerDownload(new Blob([doc],{type:"text/html;charset=utf-8"}),name+".html")}else if(window.GINative&&window.GINative.printCurrentPage){const root=document.createElement("div");root.id="giPrintRoot";root.innerHTML=doc.slice(doc.indexOf("<style>")).replace("</html>","");const style=document.createElement("style");style.id="giPrintStyle";style.textContent="@media print{body>*:not(#giPrintRoot):not(#giPrintStyle){display:none!important}#giPrintRoot{display:block!important;position:static!important;background:#fff!important;color:#111!important}}#giPrintRoot{position:fixed;inset:0;z-index:999999;background:#fff;color:#111;overflow:auto;padding:24px}";document.head.appendChild(style);document.body.appendChild(root);window.GINative.printCurrentPage();setTimeout(()=>{root.remove();style.remove()},12000)}else{toast("PDF Print ကို Android App ထဲတွင်သာ အသုံးပြုနိုင်သည်။ HTML export ကို ရွေးပါ")}return;
 }
 if(format==="epub"){
  const fontBytes=new Uint8Array(await (await fetch("fonts/NotoSansMyanmar.ttf")).arrayBuffer());
  const escXml=s=>esc(s).replace(/&#39;/g,"&apos;");
  const files=[{name:"mimetype",data:"application/epub+zip"},{name:"META-INF/container.xml",data:'<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'},{name:"OEBPS/fonts/NotoSansMyanmar.ttf",data:fontBytes},{name:"OEBPS/style.css",data:'@font-face{font-family:Myanmar;src:url(fonts/NotoSansMyanmar.ttf)}body{font-family:Myanmar,serif;line-height:1.8}h1,h2{text-align:center}'},{name:"OEBPS/title.xhtml",data:'<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>'+escXml(p.title)+'</title><link rel="stylesheet" href="style.css"/></head><body><h1>'+escXml(p.title)+'</h1><p>'+escXml(p.idea)+'</p></body></html>'}];
  let manifest='<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/><item id="css" href="style.css" media-type="text/css"/><item id="font" href="fonts/NotoSansMyanmar.ttf" media-type="font/ttf"/>';
  let spine='<itemref idref="title"/>';
  chapters.forEach((c,i)=>{let id="ch"+(i+1),href=id+".xhtml";files.push({name:"OEBPS/"+href,data:'<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>'+escXml(c.title)+'</title><link rel="stylesheet" href="style.css"/></head><body><h2>'+escXml(c.title)+'</h2><p>'+escXml(c.content).replace(/\n/g,"<br/>")+'</p></body></html>'});manifest+='<item id="'+id+'" href="'+href+'" media-type="application/xhtml+xml"/>';spine+='<itemref idref="'+id+'"/>'});
  files.push({name:"OEBPS/content.opf",data:'<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:'+p.id+'</dc:identifier><dc:title>'+escXml(p.title)+'</dc:title><dc:language>my</dc:language></metadata><manifest>'+manifest+'</manifest><spine>'+spine+'</spine></package>'});
  triggerDownload(new Blob([zipStore(files)],{type:"application/epub+zip"}),name+".epub");return;
 }
 if(format==="docx"){
  const paras=s=>String(s||"").split(/\n/).map(line=>'<w:p><w:r><w:t xml:space="preserve">'+esc(line)+'</w:t></w:r></w:p>').join("");
  const documentXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+paras(p.title)+paras(p.idea)+chapters.map(c=>paras(c.title)+paras(c.content)).join("")+'<w:sectPr/></w:body></w:document>';
  const files=[{name:"[Content_Types].xml",data:'<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'},{name:"_rels/.rels",data:'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'},{name:"word/document.xml",data:documentXml}];
  triggerDownload(new Blob([zipStore(files)],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}),name+".docx");return;
 }
}
async function consistencyCheck(p){
 try{$("projectStatus").textContent="Continuity စစ်ဆေးနေသည်…";const pkg=continuityPackage(p),raw=await callAI("Act as a strict novel continuity editor. Compare the saved chapters against the canon, timeline and character states. Return Burmese report with sections: အမှားတွေ့ရှိချက်, မဖြေရှင်းရသေးသော Plot Threads, ဇာတ်ကောင်အခြေအနေ, ပြင်ဆင်ရန်အကြံပြုချက်. Do not invent issues.\nCANON:"+JSON.stringify(pkg.canon)+"\nMEMORY:"+JSON.stringify({summary:pkg.summary,timeline:pkg.timeline,continuity:pkg.continuity})+"\nCHAPTER SUMMARIES:"+pkg.chapterSummaries);
  $("continuityReport").textContent=raw;$("continuityReport").style.display="block";$("projectStatus").textContent="Continuity စစ်ဆေးပြီး";}catch(e){toast(e.message)}
}
async function aiCritic(p){try{$("projectStatus").textContent="AI စာအုပ်ဝေဖန်ချက် ပြုလုပ်နေသည်…";let sample=(p.chapters||[]).map(c=>"အခန်း "+c.no+" "+c.title+" "+(c.summary||String(c.content||"").slice(0,1000))).join(" ").slice(-15000);let report=await callAI("သင်သည် မြန်မာဝတ္ထုအယ်ဒီတာတစ်ဦးဖြစ်သည်။ အောက်ပါဝတ္ထုကို အားသာချက်၊ ဇာတ်ကွက်၊ ဇာတ်ကောင်ဖွံ့ဖြိုးမှု၊ စကားပြော၊ ရေးဟန်၊ အားနည်းချက်နှင့် ဦးစားပေးပြင်ဆင်ရန် အချက် ၅ ချက်ဖြင့် တိကျစွာ သုံးသပ်ပါ။ မရှိသောအချက်ကို မဖန်တီးပါနှင့်။ ဝတ္ထု: "+p.title+" ရေးဟန်: "+p.style+" ဇာတ်လမ်း: "+sample);$("criticReport").textContent=report;$("criticReport").style.display="block";$("projectStatus").textContent="AI ဝေဖန်ချက် ပြီးပါပြီ"}catch(e){toast(e.message)}}
function openReadingMode(p){
 const old=document.getElementById("giReader");if(old){old.remove();return}
 const root=document.createElement("div");root.id="giReader";
 const chapters=(p.chapters||[]).map(c=>'<article><h2>'+esc(c.title)+'</h2><p>'+esc(c.content).replace(/\n/g,"<br>")+'</p></article>').join("");
 root.innerHTML='<div class="reader-toolbar"><b>'+esc(p.title)+'</b><button id="closeReader">✕ ပိတ်ရန်</button></div><main class="reader-page"><h1>'+esc(p.title)+'</h1>'+chapters+'</main>';
 document.body.appendChild(root);$("closeReader").onclick=()=>root.remove();
}

document.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>page(b.dataset.page));document.addEventListener("click",e=>{const b=e.target.closest("[data-open]");if(b){e.preventDefault();openProject(b.dataset.open).catch(err=>toast("Project ဖွင့်မရပါ: "+err.message))}});$("newBtn").onclick=$("libraryNew").onclick=()=>page("create");$("createBtn").onclick=create;$("search").oninput=render;$("backupBtn").onclick=$("exportBtn").onclick=backup;$("importBtn").onclick=()=>{if(window.GINative&&window.GINative.importBackup){window.GINative.importBackup();return}let f=document.createElement("input");f.type="file";f.accept=".json";f.onchange=()=>f.files[0]&&restore(f.files[0]);f.click()};$("saveSettings").onclick=saveSettings;$("loadModels").onclick=loadModels;$("modelSearch").oninput=renderModelChoices;$("freeOnly").onchange=renderModelChoices;document.addEventListener("click",e=>{const b=e.target.closest("[data-model]");if(b){$("model").value=b.dataset.model;document.querySelectorAll(".model-option").forEach(x=>x.classList.toggle("selected",x===b));toast("Model ရွေးပြီးပါပြီ: "+b.dataset.model)}});$("networkRefresh").onclick=refreshNetwork;window.addEventListener("online",refreshNetwork);window.addEventListener("offline",refreshNetwork);$("testProvider").onclick=async()=>{saveSettings();try{let t=await callAI("Reply exactly OK");toast("AI Connected: "+t.slice(0,30))}catch(e){toast(e.message)}};$("memoryEnabled").onchange=$("checkpointEnabled").onchange=()=>localStorage.setItem("giNovelMem",JSON.stringify({memory:$("memoryEnabled").checked,checkpoint:$("checkpointEnabled").checked}));$("editorBack").onclick=()=>page("detail");
window.addEventListener("beforeunload",()=>{if(activeId){let t=$("chapterText");if(t){all().then(a=>{let p=a.find(x=>x.id===activeId),c=p?.chapters?.[+$("chapterSelect")?.value];if(c){c.content=t.value;c.title=$("chapterTitle")?.value||c.title;put(p)}})}}});
openDB().then(async()=>{let s=settings();$("providerStatus").textContent=s.apiKey?"KEY SAVED":"LOCAL";refreshNetwork();setInterval(refreshNetwork,25000);await render();let projects=await all();for(const p of projects){if(p.status==="Writing"||p.generation?.phase?.startsWith("Streaming")){p.status="Paused · App restarted";p.generation={...(p.generation||{}),phase:"Interrupted · Resume available"};await put(p)}}}).catch(e=>toast("Local DB error: "+e.message));
})();