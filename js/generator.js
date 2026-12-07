"use strict";
/* =====================================================================
   Ghép đề TSA ngẫu nhiên theo cấu trúc Cẩm nang ĐGTD – ĐHBK Hà Nội
   ---------------------------------------------------------------------
   BLUEPRINT lấy từ Cẩm nang:
   - Toán 40 câu / 60′: độ khó theo đề minh họa (M1 4 · M2 21 · M3 15);
     chuyên đề & dạng câu = trung bình 3 đề Toán trong sách
     (đề minh họa + Đề số 1 + Đề số 2, mục 1.2 và 1.4).
   - Đọc hiểu 20 câu / 30′: 2 bài đọc × 10 câu, 1 văn bản văn học +
     1 văn bản thông tin / khoa học (như đề minh họa HUST 2025 mã 01, 02).
     Phần này KHÔNG chia độ khó.
   - Khoa học 40 câu / 60′: 8 bài × 5 câu (mỗi bài một đoạn dẫn, như các
     bài Minh họa mục 3.2); Lý / Hóa / Sinh chia 3 / 3 / 2 (môn được 2 bài
     xoay vòng ngẫu nhiên); độ khó theo nhãn M1/M2/M3 của Cẩm nang
     (16 · 15 · 9); dạng câu theo tỉ lệ các bài Minh họa.
   Độ khó trong ngân hàng: 1 Dễ ≈ M1, 2 Trung bình ≈ M2, 3 Khó ≈ M3.

   Ngẫu nhiên có hạt giống: cùng một MÃ ĐỀ luôn cho ra cùng một đề.
   ===================================================================== */

const BLUEPRINT = {
  toan: {
    name: "Tư duy Toán học", short: "Toán học", count: 40, duration: 3600,
    levels: { 1: 4, 2: 21, 3: 15 },
    types: { single: 13, fill: 10, truefalse: 9, draganddrop: 5, multiple: 3 },
    topics: {
      "Tổ hợp – Xác suất – Thống kê": 9,
      "Hình học không gian": 7,
      "Hình học tọa độ (Oxy, Oxyz) – Vectơ": 5,
      "Mũ – Logarit": 4,
      "Nguyên hàm – Tích phân": 4,
      "Hàm số – Đạo hàm – Ứng dụng": 3,
      "Dãy số – Cấp số – Giới hạn": 3,
      "Lượng giác": 2,
      "Đại số – Phương trình – Bất đẳng thức": 2,
      "Số học – Logic – Bài toán thực tế": 1,
    },
  },
  doc_hieu: {
    name: "Tư duy Đọc hiểu", short: "Đọc hiểu", count: 20, duration: 1800,
    perPassage: 10,
    slots: [
      ["Văn bản văn học"],
      ["Văn bản khoa học – công nghệ", "Văn bản thông tin – xã hội", "Văn bản nghị luận"],
    ],
  },
  khoa_hoc: {
    name: "Tư duy Khoa học / Giải quyết vấn đề", short: "Khoa học", count: 40, duration: 3600,
    groups: 8, perGroup: 5,
    subjects: ["Vật lý", "Hóa học", "Sinh học"], quota: [3, 3, 2],
    levels: { 1: 16, 2: 15, 3: 9 },
    types: { single: 17, truefalse: 10, fill: 7, draganddrop: 4, multiple: 2 },
  },
};
const LEVEL_NAME = { 1: "Dễ", 2: "Trung bình", 3: "Khó" };

/* ---------------- RNG có hạt giống ---------------- */
function hashSeed(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}
function makeRng(seed) {
  let a = hashSeed(String(seed))();
  const rnd = () => {               // mulberry32
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rnd.int = n => Math.floor(rnd() * n);
  rnd.pick = arr => arr[rnd.int(arr.length)];
  rnd.shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return rnd;
}
function newExamCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = ""; for (let i = 0; i < 6; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
}

/* ---------------- Tải ngân hàng (một lần) ---------------- */
let BANK = null;
async function loadBank() {
  if (BANK) return BANK;
  const get = async f => (await fetch("data/bank/" + f)).json();
  const [toan, khoa_hoc, doc_hieu] = await Promise.all([get("toan.json"), get("khoa_hoc.json"), get("doc_hieu.json")]);
  BANK = { toan, khoa_hoc, doc_hieu };
  // Nhóm bài Khoa học theo đoạn dẫn
  const groups = {};
  khoa_hoc.questions.forEach(q => { if (q.stim) (groups[q.stim] = groups[q.stim] || []).push(q); });
  BANK.khGroups = { "Vật lý": [], "Hóa học": [], "Sinh học": [] };
  Object.entries(groups).forEach(([ref, qs]) => {
    if (qs.length < BLUEPRINT.khoa_hoc.perGroup) return;
    qs.sort((a, b) => num(a.id) - num(b.id));
    const cnt = {}; qs.forEach(q => cnt[q.cd] = (cnt[q.cd] || 0) + 1);
    let subj = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0];
    if (subj === "Khoa học Trái Đất – Thiên văn") subj = "Vật lý";
    if (BANK.khGroups[subj]) BANK.khGroups[subj].push({ ref, subj, qs });
  });
  // Toán: chỉ số theo chuyên đề
  BANK.toanByTopic = {};
  toan.questions.forEach(q => { if (!q.stim) (BANK.toanByTopic[q.cd] = BANK.toanByTopic[q.cd] || []).push(q); });
  return BANK;
}
const num = id => parseInt((id.match(/(\d+)$/) || [0, 0])[1], 10);

/* ---------------- Toán ---------------- */
function pickToan(rnd) {
  const bp = BLUEPRINT.toan;
  let best = null, bestDev = Infinity;
  for (let attempt = 0; attempt < 60 && bestDev > 0; attempt++) {
    const needL = { ...bp.levels }, needY = { ...bp.types }, used = new Set(), chosen = [];
    const slots = rnd.shuffle(Object.entries(bp.topics).flatMap(([t, n]) => Array(n).fill(t)));
    let ok = true;
    for (const topic of slots) {
      const pool = (BANK.toanByTopic[topic] || []).filter(q => !used.has(q.id) && needL[q.lv] > 0);
      if (!pool.length) { ok = false; break; }
      // chọn mức độ theo tỉ lệ còn thiếu để không cạn mức nào
      const lvTotal = Object.values(needL).reduce((s, v) => s + v, 0);
      let r = rnd() * lvTotal, lv = 1;
      for (const [k, v] of Object.entries(needL)) { if ((r -= v) < 0) { lv = +k; break; } }
      let cand = pool.filter(q => q.lv === lv);
      if (!cand.length) cand = pool;
      const typed = cand.filter(q => needY[q.type] > 0);
      const q = rnd.pick(typed.length ? typed : cand);
      used.add(q.id); chosen.push(q);
      needL[q.lv]--; needY[q.type]--;
    }
    if (!ok) continue;
    const dev = Object.values(needL).reduce((s, v) => s + Math.abs(v), 0) * 3
              + Object.values(needY).reduce((s, v) => s + Math.abs(v), 0);
    if (dev < bestDev) { bestDev = dev; best = chosen; }
  }
  // Dễ → khó; cùng mức thì xáo trộn
  const order = rnd.shuffle(best);
  return order.sort((a, b) => a.lv - b.lv);
}

/* ---------------- Khoa học ---------------- */
function khDeviation(sel) {
  const bp = BLUEPRINT.khoa_hoc, L = {}, Y = {};
  sel.forEach(g => g.pick.forEach(q => { L[q.lv] = (L[q.lv] || 0) + 1; Y[q.type] = (Y[q.type] || 0) + 1; }));
  let d = 0;
  for (const k in bp.levels) d += Math.abs((L[k] || 0) - bp.levels[k]) * 3;
  for (const k in bp.types) d += Math.abs((Y[k] || 0) - bp.types[k]);
  return d;
}
function randomSubset(rnd, qs, k) {
  if (qs.length <= k) return qs.slice();
  const idx = rnd.shuffle(qs.map((_, i) => i)).slice(0, k).sort((a, b) => a - b);
  return idx.map(i => qs[i]);
}
function pickKhoaHoc(rnd) {
  const bp = BLUEPRINT.khoa_hoc;
  const quota = rnd.shuffle(bp.quota);                       // môn nào được 2 bài: ngẫu nhiên
  const plan = bp.subjects.map((s, i) => ({ subj: s, n: quota[i] }));
  let sel = [];
  plan.forEach(({ subj, n }) => {
    rnd.shuffle(BANK.khGroups[subj]).slice(0, n).forEach(g => sel.push({ ...g, pick: randomSubset(rnd, g.qs, bp.perGroup) }));
  });
  // Leo đồi: đổi bài cùng môn hoặc đổi 5 câu được chọn trong bài để khớp độ khó & dạng câu
  let dev = khDeviation(sel);
  for (let it = 0; it < 1500 && dev > 0; it++) {
    const i = rnd.int(sel.length), g = sel[i];
    let cand;
    if (rnd() < 0.5 && g.qs.length > bp.perGroup) cand = { ...g, pick: randomSubset(rnd, g.qs, bp.perGroup) };
    else {
      const alt = rnd.pick(BANK.khGroups[g.subj]);
      if (sel.some(s => s.ref === alt.ref)) continue;
      cand = { ...alt, pick: randomSubset(rnd, alt.qs, bp.perGroup) };
    }
    const next = sel.slice(); next[i] = cand;
    const d = khDeviation(next);
    if (d <= dev) { sel = next; dev = d; }
  }
  // Thứ tự như Cẩm nang: Lý → Hóa → Sinh
  sel.sort((a, b) => bp.subjects.indexOf(a.subj) - bp.subjects.indexOf(b.subj));
  return sel;
}

/* ---------------- Đọc hiểu ---------------- */
function pickDocHieu(rnd) {
  const bp = BLUEPRINT.doc_hieu;
  const pool = BANK.doc_hieu.passages.filter(p => p.questions.length >= bp.perPassage);
  const chosen = [];
  bp.slots.forEach(genres => {
    const cand = pool.filter(p => genres.includes(p.genre) && !chosen.includes(p));
    if (cand.length) chosen.push(rnd.pick(cand));
  });
  return rnd.shuffle(chosen).map(p => ({ ...p, questions: p.questions.slice(0, bp.perPassage) }));
}

/* ---------------- Chuyển sang định dạng của trình mô phỏng ---------------- */
function imgsHTML(list) {
  return (list || []).map(src => `<img src="${src}" alt="hình minh họa" loading="lazy">`).join("");
}
function toSim(b, idx, passageId) {
  const q = {
    id: idx + 1, bankId: b.id, type: b.type, level: "",
    lvName: b.lv ? LEVEL_NAME[b.lv] : "", cd: b.cd, src: b.src,
    stem: md(b.stem),
    figure: b.imgs && b.imgs.length ? { html: imgsHTML(b.imgs) } : null,
    explanation: b.exp ? md(b.exp) : "",
  };
  if (passageId) q.passageId = passageId;
  if (b.type === "single" || b.type === "multiple") {
    q.options = b.options.map(o => ({ id: o.id, html: mdInline(o.md) }));
    q.answer = b.answer;
  } else if (b.type === "truefalse") {
    q.statements = b.statements.map(s => ({ html: mdInline(s.md), answer: s.answer }));
  } else if (b.type === "fill") {
    q.parts = b.parts.map(p => ("blank" in p) ? { blank: p.blank, answer: p.answer } : { text: mdInline(p.text) });
  } else if (b.type === "draganddrop") {
    q.tokens = b.tokens.map(mdInline);
    q.slots = b.slots.map(s => ({ label: mdInline(s.label), answer: mdInline(s.answer) }));
    q.parts = b.parts.map(p => ("slot" in p) ? { slot: p.slot } : { text: mdInline(p.text) });
    q.reuse = !!b.reuse;
  }
  return q;
}
/* Tiêu đề lấy từ đề gốc thường kèm số câu của đề đó ("trả lời các câu hỏi từ 18 đến 22")
   hoặc số thứ tự văn bản ("Văn bản 3:") -> bỏ đi, rồi ghi lại số câu đúng của đề đã ghép. */
function cleanTitle(t) {
  t = (t || "").trim();
  if (/^(đọc|dựa vào|cho|sử dụng).*(trả lời|câu)/i.test(t) || /^bài\s*\d+\.?$/i.test(t)) return "";
  t = t.replace(/^(mục\s*)?[\d.]+\s*[.:–-]?\s*/i, "")
       .replace(/^(ôn luyện|văn bản|ngữ liệu|đoạn văn|bài đọc|chủ đề|bài)\s*\d+\s*[.:–-]\s*/i, "")
       .replace(/\s*\((đề\s*)?đợt\s*\d+\)\s*$/i, "")
       .replace(/[:：]\s*$/, "").trim();
  return t;
}
function rangeTitle(label, from, to, raw) {
  const c = cleanTitle(raw);
  return `${label} · Câu ${from}–${to}` + (c ? ` · ${c}` : "");
}
function passageObj(id, title, mdText, imgs) {
  return { id, title, html: md(mdText) + imgsHTML(imgs) };
}

/* ---------------- Ghép đề ---------------- */
async function generateExam(code) {
  await loadBank();
  const rnd = makeRng("TSA-" + code);
  const parts = [];

  // Toán
  const tq = pickToan(rnd);
  parts.push({
    id: "toan", name: BLUEPRINT.toan.name, short: BLUEPRINT.toan.short,
    code: "TSA-" + code + "-T", durationSeconds: BLUEPRINT.toan.duration,
    questions: tq.map((b, i) => toSim(b, i)),
  });

  // Đọc hiểu
  const dh = pickDocHieu(rnd);
  const dhQs = [], dhPsg = [];
  dh.forEach(p => {
    const a = dhQs.length + 1;
    dhPsg.push(passageObj(p.id, rangeTitle("Bài đọc " + (dhPsg.length + 1), a, a + p.questions.length - 1, p.title), p.md, p.imgs));
    p.questions.forEach(b => dhQs.push(toSim(b, dhQs.length, p.id)));
  });
  parts.push({
    id: "dochieu", name: BLUEPRINT.doc_hieu.name, short: BLUEPRINT.doc_hieu.short,
    code: "TSA-" + code + "-D", durationSeconds: BLUEPRINT.doc_hieu.duration,
    passages: dhPsg, questions: dhQs,
  });

  // Khoa học
  const kh = pickKhoaHoc(rnd);
  const khQs = [], khPsg = [];
  kh.forEach(g => {
    const s = BANK.khoa_hoc.stimuli[g.ref] || { title: "", md: "", imgs: [] };
    const a = khQs.length + 1;
    khPsg.push(passageObj(g.ref, rangeTitle(g.subj, a, a + g.pick.length - 1, s.title), s.md, s.imgs));
    g.pick.forEach(b => khQs.push(toSim(b, khQs.length, g.ref)));
  });
  parts.push({
    id: "khoahoc", name: BLUEPRINT.khoa_hoc.name, short: BLUEPRINT.khoa_hoc.short,
    code: "TSA-" + code + "-K", durationSeconds: BLUEPRINT.khoa_hoc.duration,
    passages: khPsg, questions: khQs,
  });

  return {
    title: "Đề ngẫu nhiên theo cấu trúc Cẩm nang – Mã đề " + code,
    kip: "Đề ngẫu nhiên · Mã đề " + code,
    student: "THÍ SINH DEMO", code, generated: true, parts,
  };
}

/* Thống kê nhanh một đề đã ghép (để hiển thị & kiểm tra) */
function examStats(exam) {
  return exam.parts.map(p => {
    const lv = {}, ty = {}, cd = {};
    p.questions.forEach(q => {
      if (q.lvName) lv[q.lvName] = (lv[q.lvName] || 0) + 1;
      ty[q.type] = (ty[q.type] || 0) + 1;
      cd[q.cd] = (cd[q.cd] || 0) + 1;
    });
    return { id: p.id, n: p.questions.length, levels: lv, types: ty, topics: cd, passages: (p.passages || []).length };
  });
}
