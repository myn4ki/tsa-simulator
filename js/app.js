"use strict";

/* ===================== State ===================== */
let EXAM = null;
let PARTS = [];
let rt = {};          // runtime per part id: {answers, flagged:Set, timeLeft, submitted, score}
let partIndex = 0;    // index of part currently in the exam screen
let cur = 0;          // current question index within part
let perqElapsed = 0;
let totalTimer = null, perqTimer = null;
let picked = null;    // picked drag token value

/* ===================== Helpers ===================== */
const $ = s => document.querySelector(s);
const el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };
const fmt = s => `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;
const norm = s => (s||"").toString().trim().toLowerCase().replace(/\s+/g,"").replace(/,/g,".");
const part = () => PARTS[partIndex];
const QS = () => part().questions;
const R = () => rt[part().id];

function showScreen(id){
  document.querySelectorAll(".screen").forEach(s=>s.classList.remove("active"));
  $(id).classList.add("active");
}
function figHTML(f){
  if(!f) return "";
  if(f.html) return f.html;
  if(f.img){ const w = f.w ? `style="max-width:${f.w}px"` : ""; return `<img src="${f.img}" ${w} alt="hình minh họa">`; }
  return "";
}

/* ===================== Load ===================== */
let DEMO = null;      // đề minh họa Cẩm nang (cố định)
let MODE = "demo";    // "demo" | "random"
async function load(){
  const m = location.hash.match(/de=([A-Z0-9]{4,12})/i);
  await useRandom(m ? m[1].toUpperCase() : newExamCode());
}

/* Ghép đề ngẫu nhiên theo mã đề rồi nạp vào giao diện */
async function useRandom(code){
  const btn = $("#btn-gen");
  const status = $("#gen-status");
  btn.disabled = true; btn.textContent = "Đang ghép…";
  $("#btn-begin").disabled = true;
  status.textContent = BANK ? "Đang ghép đề…" : "Đang tải ngân hàng đề (lần đầu hơi lâu)…";
  try{
    const exam = await generateExam(code);
    history.replaceState(null, "", "#de=" + code);
    setExam(exam, "random");
    status.textContent = "Đã ghép đề mã " + code + ". Cùng mã đề sẽ luôn ra cùng một đề.";
  }catch(e){
    console.error(e);
    status.textContent = "Không ghép được đề: " + e.message;
  }finally{
    btn.disabled = false; btn.textContent = "Ghép đề";
    $("#btn-begin").disabled = !EXAM;
  }
}

function setExam(exam, mode){
  EXAM = exam; PARTS = EXAM.parts; MODE = mode;
  rt = {}; partIndex = 0; cur = 0; picked = null;
  if(mode==="random") $("#exam-code").value = exam.code;
  $("#start-kip").textContent = exam.kip || "Đề thi minh họa TSA";
  document.title = mode==="random" ? "Mô phỏng phần mềm thi TSA — Mã đề " + exam.code : "Mô phỏng phần mềm thi TSA — Đề minh họa";
  // runtime
  PARTS.forEach(p=>{
    rt[p.id] = { answers:{}, flagged:new Set(), timeLeft:p.durationSeconds, submitted:false, score:null };
    p.questions.forEach(q=>{
      if(q.type==="single") rt[p.id].answers[q.id]=null;
      else if(q.type==="multiple") rt[p.id].answers[q.id]=[];
      else if(q.type==="truefalse") rt[p.id].answers[q.id]=q.statements.map(()=>null);
      else if(q.type==="fill") rt[p.id].answers[q.id]=q.parts.filter(x=>"blank" in x).map(()=>"");
      else if(q.type==="draganddrop") rt[p.id].answers[q.id]=q.slots.map(()=>null);
    });
  });
  scoreSent = false; $("#save-status").hidden = true;
  // start screen
  $("#side-name").textContent = STUDENT || "—";
  const total = PARTS.reduce((s,p)=> s + (p.locked?0:p.durationSeconds), 0);
  $("#start-total").textContent = Math.round(total/60) + " phút";
  const ov = $("#start-parts"); if(!ov) return; ov.innerHTML="";
  PARTS.forEach((p,i)=>{
    const d = el("div","po-item"+(p.locked?" locked":""));
    const n = p.questions.length;
    let sub = "";
    if(mode==="random"){
      const lv = {}; p.questions.forEach(q=>{ if(q.lvName) lv[q.lvName]=(lv[q.lvName]||0)+1; });
      sub = Object.keys(lv).length
        ? ["Dễ","Trung bình","Khó"].map(k=>`${k} ${lv[k]||0}`).join(" · ")
        : (p.passages||[]).length + " bài đọc × " + Math.round(n/((p.passages||[]).length||1)) + " câu";
    }
    d.innerHTML = `<span class="po-idx">${i+1}</span>
      <span class="po-name">${p.name}${sub?`<span class="po-sub">${sub}</span>`:""}</span>
      <span class="po-meta">${p.locked||!n ? "Sắp cập nhật" : n+" câu · "+Math.round(p.durationSeconds/60)+" phút"}</span>`;
    ov.appendChild(d);
  });
}

/* ===================== Navigator & progress ===================== */
function isAnswered(q){
  const a = R().answers[q.id];
  if(q.type==="single") return a!==null;
  if(q.type==="multiple") return a.length>0;
  if(q.type==="truefalse") return a.every(v=>v!==null);
  if(q.type==="fill") return a.every(v=>v.trim()!=="");
  if(q.type==="draganddrop") return a.every(v=>v!==null);
  return false;
}
function buildNav(popIdx){
  const g = $("#nav-grid"); g.innerHTML="";
  QS().forEach((q,i)=>{
    const c = el("button","nav-cell");
    c.textContent = i+1;
    if(i===cur) c.classList.add("current");
    else if(isAnswered(q)) c.classList.add("answered");
    if(R().flagged.has(q.id)) c.classList.add("flagged");
    if(i===popIdx) c.classList.add("pop");
    c.onclick = ()=>{ goto(i); closeSheet(); };
    g.appendChild(c);
  });
  $("#m-count").textContent = `${cur+1}/${QS().length}`;
  const done = QS().filter(isAnswered).length, tot = QS().length;
  $("#done-count").textContent = `${done}/${tot}`;
  const pct = Math.round(done/tot*100);
  $("#done-pct").textContent = pct + "%";
  $("#progbar-fill").style.width = pct + "%";
}

/* ===================== Render question ===================== */
let lastPsg = null;
let psgCollapsed = false;   // màn hình hẹp: thu gọn bài đọc
/* Màn hình hẹp: danh sách câu + thời gian + nộp bài nằm trong ngăn kéo từ dưới lên */
function openSheet(){ document.body.classList.add("sheet-open"); }
function closeSheet(){ document.body.classList.remove("sheet-open"); }
function getPassage(q){
  if(!q || !q.passageId) return null;
  return (part().passages || []).find(p=>p.id===q.passageId) || null;
}
function render(){
  const q = QS()[cur];
  // reading-comprehension passage
  const psg = getPassage(q);
  const pnode = $("#q-passage"), scw = $("#question-scroll");
  if(psg){
    pnode.innerHTML = `<div class="psg-title"><span>${psg.title || "Đọc đoạn trích sau và trả lời câu hỏi"}</span>`
      + `<button class="psg-toggle" type="button"></button></div><div class="psg-body">${psg.html}</div>`;
    pnode.classList.toggle("collapsed", psgCollapsed);
    pnode.querySelector(".psg-toggle").onclick = ()=>{ psgCollapsed = !psgCollapsed; pnode.classList.toggle("collapsed", psgCollapsed); };
    scw.classList.add("has-passage");
    if((psg.id||null)!==lastPsg) pnode.scrollTop = 0;
    lastPsg = psg.id || null;
  } else { pnode.innerHTML=""; scw.classList.remove("has-passage"); lastPsg=null; }
  $("#q-number").textContent = cur+1;
  $("#q-level").textContent = q.level || "";
  $("#q-level").style.display = q.level ? "" : "none";
  $("#q-stem").innerHTML = q.stem;
  $("#q-figure").innerHTML = figHTML(q.figure);
  renderAnswer(q);
  // flag
  $("#flag-btn").classList.toggle("on", R().flagged.has(q.id));
  // nav buttons
  $("#btn-prev").disabled = cur===0;
  $("#btn-next").textContent = cur===QS().length-1 ? "Câu cuối" : "Câu tiếp ›";
  $("#btn-next").disabled = cur===QS().length-1;
  buildNav();
  // per-question timer reset + entry animation
  perqElapsed = 0; $("#perq-timer").textContent = fmt(0);
  const sc = $("#question-scroll"); sc.classList.remove("q-anim"); void sc.offsetWidth; sc.classList.add("q-anim");
  $("#question-pane").scrollTop = 0;
}
function renderAnswer(q){
  const box = $("#q-answer"); box.innerHTML="";
  if(q.type==="single" || q.type==="multiple") renderChoice(q,box);
  else if(q.type==="truefalse") renderTF(q,box);
  else if(q.type==="fill") renderFill(q,box);
  else if(q.type==="draganddrop") renderDD(q,box);
}
function update(q){ renderAnswer(q); buildNav(cur); }

function renderChoice(q,box){
  const multi = q.type==="multiple";
  q.options.forEach(o=>{
    const d = el("div","opt "+q.type+(o.img?" opt-img":""));
    const inner = o.img ? `<span class="otext"><img src="${o.img}" alt="phương án ${o.id}"></span>`
                        : `<span class="otext">${o.html}</span>`;
    d.innerHTML = `<span class="mark"></span>${inner}`;
    const a = R().answers[q.id];
    const sel = multi ? a.includes(o.id) : a===o.id;
    if(sel) d.classList.add("sel");
    d.onclick = ()=>{
      if(multi){ const i=a.indexOf(o.id); if(i>=0)a.splice(i,1); else a.push(o.id); }
      else R().answers[q.id]=o.id;
      update(q);
    };
    box.appendChild(d);
  });
}
function renderTF(q,box){
  const t = el("table","tf-table");
  t.innerHTML = `<thead><tr><th>Phát biểu</th><th class="tf-col">Đúng</th><th class="tf-col">Sai</th></tr></thead>`;
  const tb = el("tbody");
  q.statements.forEach((s,i)=>{
    const tr = el("tr");
    tr.innerHTML = `<td>${s.html}</td>`;
    [true,false].forEach(val=>{
      const td = el("td","tf-col");
      const dot = el("span","tf-dot");
      if(R().answers[q.id][i]===val) dot.classList.add("sel");
      dot.onclick=()=>{ R().answers[q.id][i]=val; update(q); };
      td.appendChild(dot); tr.appendChild(td);
    });
    tb.appendChild(tr);
  });
  t.appendChild(tb); box.appendChild(t);
}
function renderFill(q,box){
  const wrap = el("div","fill-stem");
  q.parts.forEach(p=>{
    if("blank" in p){
      const inp = el("input","fill-box");
      inp.type="text"; inp.value=R().answers[q.id][p.blank]||"";
      inp.oninput=e=>{ R().answers[q.id][p.blank]=e.target.value; buildNav(); };
      wrap.appendChild(inp);
      if(p.suffix){ const s=el("span"); s.innerHTML=p.suffix; wrap.appendChild(s); }
    } else { const s=el("span"); s.innerHTML=p.text; wrap.appendChild(s); }
  });
  box.appendChild(wrap);
}
/* Kéo thả bằng Pointer Events (chuột + cảm ứng). Không kéo (chỉ bấm) thì vẫn dùng
   cách cũ: bấm ô -> bấm chỗ trống. Kéo từ chỗ trống đã điền sang chỗ khác để đổi,
   kéo ra ngoài để bỏ. */
function ddDrag(node, q, value, fromSlot){
  node.addEventListener("pointerdown", e=>{
    if(e.button!==0) return;
    const a = R().answers[q.id];
    const sx=e.clientX, sy=e.clientY;
    let ghost=null, over=null, lastY=sy, raf=0;
    const pane = $("#question-pane");
    // kéo sát mép trên/dưới vùng câu hỏi -> tự cuộn (màn hình nhỏ)
    const autoScroll = ()=>{
      const r = pane.getBoundingClientRect(), edge = 70;
      let v = 0;
      if(lastY > r.bottom-edge) v = Math.min(18, (lastY-(r.bottom-edge))/3);
      else if(lastY < r.top+edge) v = -Math.min(18, ((r.top+edge)-lastY)/3);
      if(v) pane.scrollBy({ top: v, behavior: "instant" });
      raf = requestAnimationFrame(autoScroll);
    };
    const box = node.closest("#q-answer") || document;
    const move = ev=>{
      if(!ghost){
        if(Math.hypot(ev.clientX-sx, ev.clientY-sy) < 6) return;
        const r = node.getBoundingClientRect();
        ghost = node.cloneNode(true);
        ghost.className = "dd-token dd-ghost";
        ghost.style.width = r.width+"px";
        ghost.dataset.dx = sx-r.left; ghost.dataset.dy = sy-r.top;
        document.body.appendChild(ghost);
        node.classList.add("dragging");
        document.body.classList.add("dd-dragging");
        raf = requestAnimationFrame(autoScroll);
        picked = null;
        box.querySelectorAll(".dd-token.picked").forEach(t=>t.classList.remove("picked"));
      }
      ev.preventDefault();
      lastY = ev.clientY;
      ghost.style.left = (ev.clientX-ghost.dataset.dx)+"px";
      ghost.style.top  = (ev.clientY-ghost.dataset.dy)+"px";
      const hit = document.elementFromPoint(ev.clientX, ev.clientY);
      const slot = hit && hit.closest(".dd-slot");
      const target = slot && box.contains(slot) ? slot : null;
      if(target!==over){ over && over.classList.remove("drop-hover"); over=target; over && over.classList.add("drop-hover"); }
    };
    const up = ()=>{
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if(!ghost) return;                       // chỉ là một cú bấm
      cancelAnimationFrame(raf);
      ghost.remove(); node.classList.remove("dragging");
      document.body.classList.remove("dd-dragging");
      // chặn click phát sinh ngay sau khi thả
      const stop = ev=>{ ev.stopPropagation(); ev.preventDefault(); };
      window.addEventListener("click", stop, true);
      setTimeout(()=>window.removeEventListener("click", stop, true), 0);
      const to = over ? +over.dataset.slot : null;
      if(fromSlot==null){
        if(to!=null) a[to] = value;
      } else if(to==null){
        a[fromSlot] = null;                    // kéo ra ngoài -> bỏ
      } else if(to!==fromSlot){
        const prev = a[to]; a[to] = value; a[fromSlot] = prev;   // đổi chỗ
      }
      update(q);
    };
    window.addEventListener("pointermove", move, {passive:false});
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  });
}
function renderDD(q,box){
  const a = R().answers[q.id];
  const pool = el("div","dd-pool");
  q.tokens.forEach(tok=>{
    const used = !q.reuse && a.includes(tok);
    const t = el("div","dd-token"+(used?" used":"")+(picked===tok?" picked":""));
    t.innerHTML = tok;
    t.onclick=()=>{ picked = picked===tok ? null : tok; update(q); };
    if(!used) ddDrag(t, q, tok, null);
    pool.appendChild(t);
  });
  box.appendChild(pool);
  const makeSlot = i=>{
    const slot = el("span","dd-slot"+(a[i]?" filled":""));
    slot.dataset.slot = i;
    slot.innerHTML = a[i] || "____";
    slot.onclick=()=>{
      if(a[i]){ a[i]=null; }
      else if(picked){ a[i]=picked; picked=null; }
      update(q);
    };
    if(a[i]) ddDrag(slot, q, a[i], i);
    return slot;
  };
  const hintText = "Kéo một ô ở trên thả vào chỗ trống (hoặc bấm ô rồi bấm chỗ trống). Kéo ô đã điền sang chỗ khác để đổi, kéo ra ngoài hoặc bấm vào để bỏ.";
  if(q.parts){   // câu từ ngân hàng: ô trống nằm ngay trong câu
    const wrap = el("div","fill-stem dd-inline");
    q.parts.forEach(p=>{
      if("slot" in p) wrap.appendChild(makeSlot(p.slot));
      else { const s=el("span"); s.innerHTML=p.text; wrap.appendChild(s); }
    });
    box.appendChild(wrap);
  } else {
    q.slots.forEach((sl,i)=>{
      const row = el("div","dd-slot-row");
      const label = el("span"); label.innerHTML = sl.label + "&nbsp;";
      row.appendChild(label); row.appendChild(makeSlot(i));
      if(sl.suffix){ const s=el("span"); s.innerHTML="&nbsp;"+sl.suffix; row.appendChild(s); }
      box.appendChild(row);
    });
  }
  const hint = el("p","dd-hint");
  hint.textContent = hintText;
  box.appendChild(hint);
}

/* ===================== Navigation ===================== */
function goto(i){ if(i<0||i>=QS().length) return; cur=i; picked=null; render(); }

/* ===================== Timers ===================== */
function startTimers(){
  updateTimerUI();
  totalTimer = setInterval(()=>{
    R().timeLeft--;
    updateTimerUI();
    if(R().timeLeft<=0){ clearInterval(totalTimer); doSubmit(true); }
  },1000);
  perqTimer = setInterval(()=>{ perqElapsed++; $("#perq-timer").textContent = fmt(perqElapsed); },1000);
}
function updateTimerUI(){
  const t = Math.max(R().timeLeft,0);
  $("#total-timer").textContent = fmt(t);
  $("#total-timer").classList.toggle("warn", t<=300);
  $("#m-timer").textContent = fmt(t);
  $("#m-timer").classList.toggle("warn", t<=300);
}
function stopTimers(){ clearInterval(totalTimer); clearInterval(perqTimer); closeSheet(); }

/* ===================== Start a part ===================== */
function startPart(i){
  partIndex = i; cur = 0; picked = null;
  const p = part();
  $("#header-section").innerHTML = `<span class="hs-long">TSA - Phần thi ${p.name}</span><span class="hs-short">${p.short || p.name}</span>`;
  $("#header-code").textContent = p.code || "";
  $("#side-part").textContent = p.short || p.name;
  const playable = PARTS.map((x,idx)=>({x,idx})).filter(o=>!o.x.locked && o.x.questions.length);
  const pos = playable.findIndex(o=>o.idx===i)+1;
  $("#part-pill").textContent = `Phần ${pos}/${playable.length}`;
  showScreen("#screen-exam");
  render();
  startTimers();
}

/* ===================== Submit a part ===================== */
function scoreOne(q){
  const a = R().answers[q.id];
  if(q.type==="single") return a===q.answer;
  if(q.type==="multiple"){ return [...q.answer].sort().join(",")===[...a].sort().join(",") && a.length>0; }
  if(q.type==="truefalse") return q.statements.every((s,i)=>a[i]===s.answer);
  if(q.type==="fill") return q.parts.filter(p=>"blank" in p).every(p=>[].concat(p.answer).some(x=>norm(a[p.blank])===norm(x)));
  if(q.type==="draganddrop") return q.slots.every((s,i)=>norm(a[i])===norm(s.answer));
  return false;
}
function touched(q){
  const a = R().answers[q.id];
  if(q.type==="single") return a!==null;
  if(q.type==="multiple") return a.length>0;
  if(q.type==="truefalse") return a.some(v=>v!==null);
  if(q.type==="fill") return a.some(v=>v.trim()!=="");
  if(q.type==="draganddrop") return a.some(v=>v!==null);
  return false;
}
function askSubmit(){
  const un = QS().filter(q=>!isAnswered(q)).length;
  $("#confirm-text").innerHTML = un>0
    ? `Bạn còn <b>${un}</b> câu chưa trả lời trong phần này. Sau khi nộp sẽ không thể thay đổi đáp án.`
    : `Bạn đã trả lời tất cả các câu. Sau khi nộp sẽ không thể thay đổi đáp án.`;
  $("#confirm-modal").classList.add("show");
}
function doSubmit(auto){
  $("#confirm-modal").classList.remove("show");
  stopTimers();
  const p = part();
  let correct = 0;
  const detail = QS().map((q,i)=>{
    const ok = scoreOne(q); if(ok) correct++;
    return { q, idx:i, ok, touched:touched(q), yours:R().answers[q.id] };
  });
  rt[p.id].submitted = true;
  rt[p.id].score = { correct, total:QS().length, detail, auto };
  showPartsHub();
}

/* ===================== Parts hub ===================== */
function nextPlayable(){
  return PARTS.findIndex(p=>!p.locked && p.questions.length && !rt[p.id].submitted);
}
function showPartsHub(){
  const list = $("#parts-list"); list.innerHTML="";
  PARTS.forEach((p,i)=>{
    const r = rt[p.id];
    let cls="part-row", icon="", mt="", chip="";
    const playable = !p.locked && p.questions.length;
    if(!playable){ cls+=" locked"; icon="🔒"; mt="Sắp cập nhật"; }
    else if(r.submitted){ cls+=" done"; icon="✓"; mt=`${r.score.total} câu · ${Math.round(p.durationSeconds/60)} phút`;
      chip=`<span class="score-chip">${r.score.correct}/${r.score.total}</span>`; }
    else { cls+=" current"; icon=(i+1); mt=`${p.questions.length} câu · ${Math.round(p.durationSeconds/60)} phút`; }
    const row = el("div",cls);
    row.innerHTML = `<span class="st">${icon}</span>
      <span class="info"><span class="nm">${p.name}</span><span class="mt">${mt}</span></span>${chip}`;
    list.appendChild(row);
  });
  const nxt = nextPlayable();
  const btn = $("#btn-parts-action");
  if(nxt>=0){
    $("#parts-sub").textContent = "Thí sinh ấn \"Vào thi\" để tiếp tục phần thi tiếp theo.";
    btn.textContent = rt[PARTS[nxt].id].timeLeft < PARTS[nxt].durationSeconds ? "Tiếp tục" : "Vào thi phần tiếp theo";
    btn.onclick = ()=>startPart(nxt);
  } else {
    $("#parts-sub").textContent = "Bạn đã hoàn thành các phần thi khả dụng.";
    btn.textContent = "Xem kết quả";
    btn.onclick = showResults;
  }
  showScreen("#screen-parts");
}

/* ===================== Results ===================== */
function fmtAns(q,a){
  if(q.type==="single"){ const o=q.options.find(o=>o.id===a); return a? (o&&o.img?`phương án ${a}`:(o?o.html:a)) : ""; }
  if(q.type==="multiple") return a.length? a.map(id=>{const o=q.options.find(o=>o.id===id);return o&&o.img?id:(o?o.html:id);}).join(", ") : "";
  if(q.type==="truefalse") return a.map((v,i)=>`(${i+1}) ${v===null?"—":(v?"Đúng":"Sai")}`).join("; ");
  if(q.type==="fill") return a.filter(x=>x.trim()!=="").join("  |  ");
  if(q.type==="draganddrop") return a.map((v,i)=>`${stripTag(q.slots[i].label)}: ${v||"—"}`).join("; ");
  return "";
}
function fmtKey(q){
  if(q.type==="single"){ const o=q.options.find(o=>o.id===q.answer); return o&&o.img?`phương án ${q.answer}`:(o?o.html:q.answer); }
  if(q.type==="multiple") return q.answer.map(id=>{const o=q.options.find(o=>o.id===id);return o&&o.img?id:(o?o.html:id);}).join(", ");
  if(q.type==="truefalse") return q.statements.map((s,i)=>`(${i+1}) ${s.answer?"Đúng":"Sai"}`).join("; ");
  if(q.type==="fill") return q.parts.filter(p=>"blank" in p).map(p=>[].concat(p.answer)[0]).join("  |  ");
  if(q.type==="draganddrop") return q.slots.map(s=>`${stripTag(s.label)}: ${s.answer}`).join("; ");
  return "";
}
function stripTag(h){ const d=el("div"); d.innerHTML=h; return d.textContent; }

function showResults(){
  const done = PARTS.filter(p=>rt[p.id].submitted);
  let totC=0, totN=0;
  done.forEach(p=>{ totC+=rt[p.id].score.correct; totN+=rt[p.id].score.total; });
  const pct = totN? Math.round(totC/totN*100):0;
  $("#result-sub").textContent = done.map(p=>p.short+": "+rt[p.id].score.correct+"/"+rt[p.id].score.total).join("  ·  ");
  $("#score-hero").innerHTML =
    `<div class="score-card"><div class="big" id="sc-correct">0</div><div class="lbl">Số câu đúng</div></div>
     <div class="score-card"><div class="big" id="sc-pct">0%</div><div class="lbl">Tỉ lệ chính xác</div></div>
     <div class="score-card"><div class="big">${totN}</div><div class="lbl">Tổng số câu</div></div>`;
  countUp($("#sc-correct"), totC, ""); countUp($("#sc-pct"), pct, "%");
  const parts = {};
  done.forEach(p=>{ parts[p.id] = { correct:rt[p.id].score.correct, total:rt[p.id].score.total }; });
  sendScore(totC, totN, parts);

  const rev = $("#review-list"); rev.innerHTML="";
  let order=0;
  done.forEach(p=>{
    rt[p.id].score.detail.forEach(d=>{
      const q=d.q; const state=d.ok?"correct":(d.touched?"wrong":"blank");
      const badge=d.ok?`<span class="rev-badge correct">ĐÚNG</span>`
        :(d.touched?`<span class="rev-badge wrong">SAI</span>`:`<span class="rev-badge blank">BỎ TRỐNG</span>`);
      const item=el("div","review-item "+state);
      item.style.animationDelay=(Math.min(order,20)*0.03)+"s"; order++;
      const meta = [q.lvName ? "Độ khó (ước lượng): "+q.lvName : "", q.cd || "", q.src ? "Nguồn: "+q.src : ""].filter(Boolean).join(" · ");
      item.innerHTML = `<div class="rev-head">${badge}<span class="rev-q">${p.short} · Câu ${d.idx+1}</span>${meta?`<span class="rev-meta">${meta}</span>`:""}</div>
        <div class="rev-stem">${q.stem}</div>
        ${q.figure?`<div class="q-figure">${figHTML(q.figure)}</div>`:""}
        <div class="rev-line"><span class="k">Đáp án của bạn:</span> ${fmtAns(q,d.yours)||"<i>(bỏ trống)</i>"}</div>
        <div class="rev-line"><span class="k">Đáp án đúng:</span> <b>${fmtKey(q)}</b></div>
        ${q.explanation?`<div class="rev-exp"><b>Hướng dẫn giải.</b> ${q.explanation}</div>`:""}`;
      rev.appendChild(item);
    });
  });
  showScreen("#screen-result");
  window.scrollTo(0,0);
}
function countUp(node,to,suffix){
  const dur=800, t0=performance.now();
  function step(t){ const k=Math.min((t-t0)/dur,1); node.textContent=Math.round(to*(1-Math.pow(1-k,3)))+suffix; if(k<1)requestAnimationFrame(step); }
  requestAnimationFrame(step);
}

/* Về màn hình bắt đầu với một đề ngẫu nhiên mới (mã đề cũ vẫn nhập lại được). */
async function goHome(){
  stopTimers();
  $("#confirm-modal").classList.remove("show");
  await useRandom(newExamCode());
  showScreen("#screen-start");
  $("#screen-start").scrollTop = 0;
}

/* ===================== Họ tên & lưu điểm lên Google Sheet ===================== */
const NAME_KEY = "tsa.studentName", QUEUE_KEY = "tsa.pendingScores";
let STUDENT = "";
let scoreSent = false;   // mỗi lượt thi chỉ gửi một lần
const sheetUrl = () => (window.TSA_CONFIG && window.TSA_CONFIG.sheetUrl || "").trim();

function confirmName(){
  const inp = $("#student-name"), note = $("#name-note");
  const n = inp.value.replace(/\s+/g," ").trim();
  if(n.length < 2){
    inp.classList.add("invalid"); note.classList.add("err");
    note.textContent = "Vui lòng nhập họ tên trước khi bắt đầu thi.";
    inp.focus(); return false;
  }
  STUDENT = n; inp.value = n;
  try{ localStorage.setItem(NAME_KEY, n); }catch(e){}
  $("#side-name").textContent = n;
  return true;
}

function loadQueue(){ try{ return JSON.parse(localStorage.getItem(QUEUE_KEY)) || []; }catch(e){ return []; } }
function saveQueue(q){
  try{ q.length ? localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-50))) : localStorage.removeItem(QUEUE_KEY); }catch(e){}
}
async function postScore(rec){
  const res = await fetch(sheetUrl(), {
    method:"POST", headers:{"Content-Type":"text/plain;charset=utf-8"}, body:JSON.stringify(rec),
  });
  const txt = await res.text();
  if(!res.ok || !txt.startsWith("ok")) throw new Error(txt.slice(0,120) || "HTTP " + res.status);
}
/* Gửi lại các kết quả lần trước chưa lưu được (mất mạng…) */
async function flushQueue(){
  if(!sheetUrl()) return;
  const left = [];
  for(const rec of loadQueue()){ try{ await postScore(rec); }catch(e){ left.push(rec); } }
  saveQueue(left);
}
async function sendScore(correct, total, parts){
  if(scoreSent || !sheetUrl() || !STUDENT || !total) return;
  scoreSent = true;
  const st = $("#save-status");
  const rec = {
    id: (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2)),
    at: new Date().toISOString(), name: STUDENT, correct, total, parts,
  };
  st.hidden = false; st.className = "save-status"; st.textContent = "Đang lưu kết quả…";
  try{
    await postScore(rec);
    st.className = "save-status ok"; st.textContent = "✓ Đã lưu kết quả của " + STUDENT + ".";
  }catch(e){
    console.warn("Không lưu được kết quả:", e);
    saveQueue(loadQueue().concat(rec));
    st.className = "save-status err";
    st.textContent = "Chưa lưu được kết quả (có thể do mất mạng). Trang sẽ tự gửi lại lần sau bạn mở.";
  }
}

/* ===================== Wire up ===================== */
function init(){
  try{ $("#student-name").value = localStorage.getItem(NAME_KEY) || ""; }catch(e){}
  if(!sheetUrl()) $("#name-note").textContent = "Họ tên sẽ hiển thị trên bài thi.";
  $("#student-name").addEventListener("input", ()=>{
    $("#student-name").classList.remove("invalid"); $("#name-note").classList.remove("err");
  });
  $("#student-name").addEventListener("keydown", e=>{ if(e.key==="Enter") $("#btn-begin").click(); });
  $("#btn-begin").onclick = ()=>{ if(!confirmName()) return; const n=nextPlayable(); startPart(n>=0?n:0); };
  flushQueue();
  $("#btn-prev").onclick = ()=>goto(cur-1);
  $("#btn-next").onclick = ()=>goto(cur+1);
  $("#flag-btn").onclick = ()=>{ const id=QS()[cur].id; const f=R().flagged; f.has(id)?f.delete(id):f.add(id); render(); };
  $("#btn-submit").onclick = ()=>{ closeSheet(); askSubmit(); };
  $("#btn-sheet").onclick = openSheet;
  $("#sheet-close").onclick = closeSheet;
  $("#sheet-backdrop").onclick = closeSheet;
  document.addEventListener("keydown", e=>{ if(e.key==="Escape") closeSheet(); });
  $("#confirm-cancel").onclick = ()=>$("#confirm-modal").classList.remove("show");
  $("#confirm-ok").onclick = ()=>doSubmit(false);
  $("#btn-restart").onclick = ()=>location.reload();   // giữ nguyên mã đề (#de=...)
  $("#btn-home").onclick = $("#btn-home-top").onclick = goHome;
  $("#btn-newexam").onclick = ()=>{ location.hash = "de=" + newExamCode(); location.reload(); };
  $("#btn-gen").onclick = ()=>{
    const c = $("#exam-code").value.trim().toUpperCase().replace(/[^A-Z0-9]/g,"");
    useRandom(c.length>=4 ? c : newExamCode());
  };
  $("#btn-dice").onclick = ()=>useRandom(newExamCode());
}

load().then(init);
