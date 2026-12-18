"use strict";

// 片段長度（秒）：從 0.1 秒一步步加長到 30 秒
const STEPS = [0.1, 0.5, 1, 2, 4, 8, 15, 30];
// 猜封面：放大倍率，從很近看一小塊，一步步拉遠到整張
const ZOOMS = [5, 3.5, 2.5, 1.8, 1.3, 1];
const S = () => (mode === "cover" ? ZOOMS : STEPS);

const $ = (id) => document.getElementById(id);
const el = {
  setup: $("setup"), game: $("game"), result: $("result"), counter: $("counter"),
  artistMenu: $("artistMenu"), side: $("side"), scrim: $("scrim"), menuBtn: $("menuBtn"),
  artistNow: $("artistNow"), changeArtist: $("changeArtist"), chips: $("countChips"), countInput: $("countInput"), poolInfo: $("poolInfo"), startBtn: $("startBtn"),
  playBtn: $("playBtn"), clipLabel: $("clipLabel"), bar: $("bar"), extendBtn: $("extendBtn"),
  form: $("guessForm"), input: $("guessInput"), suggest: $("suggest"), msg: $("msg"),
  skipBtn: $("skipBtn"), submitBtn: $("submitBtn"),
  reveal: $("reveal"), verdict: $("verdict"), revArt: $("revArt"), revTitle: $("revTitle"),
  revMeta: $("revMeta"), revGuess: $("revGuess"), fullBtn: $("fullBtn"), nextBtn: $("nextBtn"),
  scoreNum: $("scoreNum"), scoreDen: $("scoreDen"), scoreLine: $("scoreLine"),
  history: $("history"), againBtn: $("againBtn"),
  modeMenu: $("modeMenu"), artistBlock: $("artistBlock"), coverNote: $("coverNote"), coverCount: $("coverCount"),
  coverBox: $("coverBox"), coverImg: $("coverImg"), setupTitle: $("setupTitle"), setupLead: $("setupLead"),
  setupNote: $("setupNote"), nowArtistLine: $("nowArtistLine"),
  diffToggle: $("diffToggle"), choices: $("choices"),
};
let mode = "song";   // song = 聽歌猜歌名；cover = 猜封面
let COVERS = [];     // 猜封面用的影片
let focus = [50, 50];
let diff = ["easy", "super"].includes(localStorage.getItem("yorune-diff")) ? localStorage.getItem("yorune-diff") : "hard"; // super = 縮圖六選一；easy = 六選一；hard = 打字
const SUPER_ARTISTS = ["yt562"]; // 有「超簡單」的分組

let SONGS = [];      // 全部歌
let POOL = [];       // 目前選的歌手的歌（也是歌名清單）
let ARTIST_NAME = {};
let artist = "yorushika";
let round = [];      // 這一輪的歌
let idx = 0;         // 目前第幾首
let step = 0;        // 目前片段長度的索引
let results = [];    // {song, status: ok|bad|skip|error, guess, step}
let answered = false;
let audio = null;
let limit = 0;       // 這次播放要停在第幾秒
let raf = 0;
let segFills = [];

/* ---------- 文字比對 ---------- */
function norm(s) {
  return s.normalize("NFKC").toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)) // カタカナ→ひらがな
    .replace(/[\s、。，,.・!！?？「」『』()（）\-‐/／~〜…'"]/g, "");
}

// 羅馬拼音比對：不分大小寫、忽略空格／符號／長音，清濁音、は/わ、を/お 視為相同
function romaKey(s) {
  return s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/wo/g, "o").replace(/w/g, "h")
    .replace(/sh/g, "s").replace(/ch/g, "t").replace(/ts/g, "t").replace(/j/g, "s").replace(/z/g, "s")
    .replace(/g/g, "k").replace(/d/g, "t").replace(/[bpfv]/g, "h")
    .replace(/ou|oo/g, "o").replace(/uu/g, "u").replace(/aa/g, "a").replace(/ii/g, "i").replace(/ee/g, "e");
}
// 假名轉羅馬拼音（讓打平假名也能找到漢字歌名，例如 はる → 晴る）
const KANA = (() => {
  const rows = "あいうえお|かきくけこ|さしすせそ|たちつてと|なにぬねの|はひふへほ|まみむめも|や ゆ よ|らりるれろ|わ   を|がぎぐげご|ざじずぜぞ|だぢづでど|ばびぶべぼ|ぱぴぷぺぽ".split("|");
  const cons = ["", "k", "s", "t", "n", "h", "m", "y", "r", "w", "g", "z", "d", "b", "p"];
  const m = { ん: "n", ゃ: "ya", ゅ: "yu", ょ: "yo", ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o", ゎ: "wa", ゔ: "vu" };
  rows.forEach((r, i) => [...r].forEach((c, j) => { if (c !== " ") m[c] = cons[i] + "aiueo"[j]; }));
  Object.assign(m, { し: "shi", ち: "chi", つ: "tsu", ふ: "fu", じ: "ji", ぢ: "ji", づ: "zu", を: "o" });
  return m;
})();
function kanaToRoma(s) {
  const h = s.normalize("NFKC").replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  let out = "", dbl = false;
  for (const c of h) {
    if (c === "っ") { dbl = true; continue; }
    let r = KANA[c];
    if (r === undefined) { out += c === "ー" ? "" : c; dbl = false; continue; }
    if ("ゃゅょぁぃぅぇぉ".includes(c) && out) out = out.replace(/i$/, "");
    if (dbl) { r = r[0] + r; dbl = false; }
    out += r;
  }
  return out;
}
function queryRoma(s) {
  const t = s.normalize("NFKC").trim();
  if (/^[ぁ-ゖァ-ヶー\s]+$/.test(t)) return romaKey(kanaToRoma(t)); // 全部是假名
  if (/^[\x20-\x7e]+$/.test(t)) return romaKey(t);                  // 全部是英數
  return "";                                                          // 有漢字就只用原文比對
}
function romaKeysOf(s) { return [romaKey(s.title), ...(s.romaji || []).map(romaKey)].filter(Boolean); }

/* ---------- 載入歌單 ---------- */
fetch("songs.json", { cache: "no-cache" })
  .then((r) => r.json())
  .then((data) => {
    data.artists.forEach((a) => (ARTIST_NAME[a.id] = a.name));
    SONGS = data.songs.map((s) => ({ ...s, key: norm(s.title), id: s.artist + ":" + norm(s.title), rk: romaKeysOf(s) }));
    buildMenu(data.artists);
    setArtist(artist);
    el.startBtn.disabled = false;
    el.startBtn.textContent = "開始";
  })
  .catch(() => {
    el.startBtn.textContent = "歌單載入失敗，請重新整理";
  });
fetch("covers.json", { cache: "no-cache" })
  .then((r) => r.json())
  .then((data) => {
    COVERS = data.covers.map((c) => ({
      title: c.title, by: c.by, key: norm(c.title), id: "yt:" + c.vid, rk: romaKeysOf(c),
      img: `https://i.ytimg.com/vi/${c.vid}/${c.hd ? "maxresdefault" : "sddefault"}.jpg`,
      art: `https://i.ytimg.com/vi/${c.vid}/mqdefault.jpg`,
      link: `https://www.youtube.com/watch?v=${c.vid}`,
    }));
    el.coverCount.textContent = COVERS.length;
  })
  .catch(() => {});

/* ---------- 玩法切換 ---------- */
const TEXT = {
  song: {
    title: "聽一小段，猜是哪首歌",
    lead: "每首歌從 <b>0.1 秒</b> 開始播放，聽不出來可以慢慢加長，最長到 30 秒。每首只能猜一次，猜錯或跳過就換下一首。",
    note: "音樂是 Apple 官方的 30 秒試聽，玩的時候需要網路，建議戴耳機。",
  },
  cover: {
    title: "看一小塊封面，猜是哪首歌",
    lead: "每張 YouTube 封面一開始放大 <b>5 倍</b>只看一小塊，看不出來可以慢慢拉遠，最後看到整張。每首只能猜一次，猜錯或跳過就換下一首。",
    note: "封面是 YouTube 歌單「啊我就不想聽中文歌咩」的影片縮圖，有些縮圖上會直接寫歌名。",
  },
};
function setMode(m) {
  mode = m;
  document.body.classList.toggle("cover-mode", m === "cover");
  el.modeMenu.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.m === m));
  el.artistBlock.hidden = m === "cover";
  el.coverNote.hidden = m !== "cover";
  el.nowArtistLine.hidden = m === "cover";
  el.coverBox.hidden = m !== "cover";
  el.setupTitle.textContent = TEXT[m].title;
  el.setupLead.innerHTML = TEXT[m].lead;
  el.setupNote.textContent = TEXT[m].note;
  el.input.placeholder = m === "cover" ? "輸入歌名搜尋（YouTube 歌單裡的歌）…" : "輸入歌名搜尋…";
  if (m === "cover") { setPool(COVERS, "部"); refreshSuper(); } else setArtist(artist);
}
el.modeMenu.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  closeMenu();
  if (b.dataset.m === mode && el.game.hidden) return;
  if (b.dataset.m === "cover" && !COVERS.length) { alert("封面清單還在載入或載入失敗，請稍後再試。"); return; }
  const inRound = !el.game.hidden && results.length < round.length;
  if (inRound && !confirm("要放棄這一輪，換成其他玩法嗎？")) return;
  stop();
  setMode(b.dataset.m);
  show("setup");
});

/* ---------- 設定畫面 ---------- */
const DOT = { yorushika: "#8ec5e6", reona: "#e6a3b8", miku: "#7fd6c8", mimi: "#c9b6ef", chitanda: "#f0b27a", yt562: "#9fd3a0", all: "#f1dea0" };
function buildMenu(artists) {
  const items = artists.map((a) => ({ id: a.id, name: a.name, n: SONGS.filter((x) => x.artist === a.id).length }));
  items.push({ id: "all", name: "全部混合", n: SONGS.length });
  el.artistMenu.innerHTML = items.map((a) =>
    `<li><button type="button" data-a="${a.id}"><span class="dot" style="--c:${DOT[a.id] || "#cfd8e6"}"></span>${esc(a.name)}<small>${a.n}</small></button></li>`
  ).join("");
}
function setArtist(a) {
  artist = a;
  el.artistMenu.querySelectorAll("button").forEach((c) => c.classList.toggle("on", c.dataset.a === a));
  el.artistNow.textContent = a === "all" ? "全部混合" : ARTIST_NAME[a];
  setPool(a === "all" ? SONGS : SONGS.filter((s) => s.artist === a), "首");
  refreshSuper();
}
function setPool(list, unit) {
  POOL = list;
  el.countInput.max = POOL.length;
  el.poolInfo.textContent = `（共 ${POOL.length} ${unit}可選）`;
  const allChip = el.chips.querySelector('[data-n="all"]');
  if (allChip.classList.contains("on") || +el.countInput.value > POOL.length) el.countInput.value = POOL.length;
}
el.artistMenu.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || !SONGS.length) return;
  closeMenu();
  if (b.dataset.a === artist && mode === "song" && el.game.hidden) return;
  const inRound = !el.game.hidden && results.length < round.length;
  if (inRound && !confirm("要放棄這一輪，換成其他歌手嗎？")) return;
  stop();
  artist = b.dataset.a;
  setMode("song");
  show("setup");
});
function openMenu() { el.side.classList.add("open"); el.scrim.hidden = false; el.menuBtn.setAttribute("aria-expanded", "true"); }
function closeMenu() { el.side.classList.remove("open"); el.scrim.hidden = true; el.menuBtn.setAttribute("aria-expanded", "false"); }
el.menuBtn.addEventListener("click", () => (el.side.classList.contains("open") ? closeMenu() : openMenu()));
el.scrim.addEventListener("click", closeMenu);
el.changeArtist.addEventListener("click", openMenu);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });
el.chips.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  [...el.chips.children].forEach((c) => c.classList.toggle("on", c === b));
  el.countInput.value = b.dataset.n === "all" ? POOL.length || 1 : b.dataset.n;
});
el.countInput.addEventListener("input", () => {
  [...el.chips.children].forEach((c) => {
    const n = c.dataset.n === "all" ? POOL.length : +c.dataset.n;
    c.classList.toggle("on", n === +el.countInput.value);
  });
});
el.startBtn.addEventListener("click", startRound);
el.againBtn.addEventListener("click", () => show("setup"));

function show(name) {
  for (const s of ["setup", "game", "result"]) el[s].hidden = s !== name;
  el.counter.hidden = name !== "game";
  window.scrollTo(0, 0);
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startRound() {
  let n = Math.round(+el.countInput.value) || 10;
  n = Math.max(1, Math.min(POOL.length, n));
  round = shuffle([...POOL]).slice(0, n);
  results = [];
  idx = 0;
  show("game");
  loadSong();
}

/* ---------- 片段長度進度條 ---------- */
function buildBar() {
  el.bar.innerHTML = "";
  segFills = S().map((s) => {
    const seg = document.createElement("div");
    seg.className = "seg";
    seg.innerHTML = `<div class="seg-track"><div class="seg-fill"></div></div><span class="seg-lab">${mode === "cover" ? (s === 1 ? "全圖" : s + "×") : s + "s"}</span>`;
    el.bar.appendChild(seg);
    return seg;
  });
}
function paintBar(t = -1) {
  segFills.forEach((seg, i) => {
    seg.classList.toggle("open", i <= step);
    seg.classList.toggle("cur", i === step);
    const start = i === 0 ? 0 : STEPS[i - 1];
    const end = STEPS[i];
    let f = 0;
    if (mode === "cover") f = i <= step ? 1 : 0;
    else if (t >= 0) f = Math.max(0, Math.min(1, (t - start) / (end - start)));
    seg.firstChild.firstChild.style.width = f * 100 + "%";
  });
}
function fmt(s) { return s < 1 ? s.toFixed(1) : String(s); }
function zoomText(z) { return z === 1 ? "整張" : `放大 ${z} 倍`; }
function stepText(i) { return mode === "cover" ? zoomText(ZOOMS[i]) : `${fmt(STEPS[i])} 秒`; }
function updateClipUI() {
  const last = step >= S().length - 1;
  el.extendBtn.disabled = last || answered;
  if (mode === "cover") {
    el.clipLabel.innerHTML = ZOOMS[step] === 1 ? "看到<b>整張</b>封面" : `放大 <b>${ZOOMS[step]}</b> 倍`;
    el.extendBtn.textContent = last ? "已經是整張" : ZOOMS[step + 1] === 1 ? "－ 看整張" : `－ 拉遠一點（${ZOOMS[step + 1]} 倍）`;
    applyZoom(ZOOMS[step]);
  } else {
    el.clipLabel.innerHTML = `片段 <b>${fmt(STEPS[step])}</b> 秒`;
    el.extendBtn.textContent = last ? "已是最長 30 秒" : `＋ 加長到 ${fmt(STEPS[step + 1])} 秒`;
  }
  paintBar();
}
function applyZoom(z) {
  el.coverImg.style.transformOrigin = `${focus[0]}% ${focus[1]}%`;
  el.coverImg.style.transform = `scale(${z})`;
}

/* ---------- 簡單（六選一）／困難（打字） ---------- */
const superOK = () => mode === "song" && SUPER_ARTISTS.includes(artist);
const picks = () => diff === "easy" || diff === "super"; // 選擇題
function setDiff(d, save = true) {
  diff = d;
  if (save) localStorage.setItem("yorune-diff", d);
  document.body.classList.toggle("easy", picks());
  el.diffToggle.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.d === d));
  el.choices.hidden = !picks();
  el.choices.classList.toggle("thumbs", d === "super");
  if (picks() && !el.game.hidden && !answered && round[idx]) buildChoices();
}
// 「超簡單」只在指定分組出現；換到別組時暫時當「簡單」
function refreshSuper() {
  const ok = superOK();
  el.diffToggle.querySelector('[data-d="super"]').hidden = !ok;
  const want = localStorage.getItem("yorune-diff") || diff;
  if (!ok && diff === "super") setDiff("easy", false);
  else if (ok && want === "super" && diff !== "super") setDiff("super", false);
}
function buildChoices() {
  const song = round[idx];
  const seen = new Set([song.key]);
  const wrong = [];
  for (const s of shuffle([...POOL])) {
    if (wrong.length >= 5) break;
    if (!seen.has(s.key)) { seen.add(s.key); wrong.push(s); }
  }
  const opts = shuffle([song, ...wrong]);
  el.choices.innerHTML = opts.map((s, i) =>
    `<button type="button" data-i="${i}">${diff === "super" ? `<img src="${esc(s.art)}" alt="" loading="lazy">` : ""}${esc(s.title)}${tagOf(s) ? `<small>${esc(tagOf(s))}</small>` : ""}</button>`).join("");
  el.choices.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b || answered) return;
    const s = opts[+b.dataset.i];
    finish(s.key === song.key ? "ok" : "bad", s.title + (tagOf(s) ? `（${tagOf(s)}）` : ""));
  };
}
el.diffToggle.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b) setDiff(b.dataset.d);
});

/* ---------- 每一首 ---------- */
function loadSong() {
  stop();
  if (audio) { audio.removeAttribute("src"); audio.load(); }
  const song = round[idx];
  step = 0;
  answered = false;
  el.counter.textContent = `第 ${idx + 1} / ${round.length} 首`;
  el.reveal.hidden = true;
  el.form.hidden = false;
  el.input.value = "";
  picked = null;
  el.msg.textContent = "";
  el.extendBtn.hidden = false;
  closeSuggest();
  if (picks()) buildChoices();
  if (mode === "cover") {
    focus = [15 + Math.random() * 70, 15 + Math.random() * 70];
    el.coverImg.style.transition = "none";
    el.coverImg.src = song.img;
    buildBar();
    updateClipUI();
    void el.coverImg.offsetWidth;
    el.coverImg.style.transition = "";
    if (round[idx + 1]) new Image().src = round[idx + 1].img; // 先載下一張
    el.counter.textContent = `第 ${idx + 1} / ${round.length} 部`;
    return;
  }
  buildBar();
  updateClipUI();

  audio = new Audio();
  audio.preload = "auto";
  audio.src = song.preview;
  audio.addEventListener("error", onAudioError);
  audio.load();
}

function onAudioError() {
  if (answered || !audio || !audio.getAttribute("src")) return;
  setLoading(false);
  el.msg.textContent = "這首的試聽載入失敗（網路問題或連結失效），這首不計分，可以按「跳過」。";
  results[idx] = { song: round[idx], status: "error", guess: "", step };
}

function setLoading(on) { el.playBtn.classList.toggle("loading", on); }
function setPlaying(on) {
  el.playBtn.classList.toggle("playing", on);
  el.playBtn.setAttribute("aria-label", on ? "停止" : "播放片段");
}

function play(seconds) {
  if (!audio) return;
  stop();
  limit = seconds;
  audio.currentTime = 0;
  setLoading(audio.readyState < 3);
  const p = audio.play();
  if (p && p.catch) p.catch(() => { setLoading(false); setPlaying(false); });
  setPlaying(true);
  const tick = () => {
    if (!audio || audio.paused && audio.readyState >= 3) { stop(); return; }
    if (audio.currentTime > 0) setLoading(false);
    if (audio.currentTime >= limit) { stop(); return; }
    if (!answered) paintBar(audio.currentTime);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}

function stop() {
  cancelAnimationFrame(raf);
  if (audio && !audio.paused) audio.pause();
  setPlaying(false);
  setLoading(false);
  if (!answered && segFills.length) paintBar();
}

el.playBtn.addEventListener("click", () => {
  if (el.playBtn.classList.contains("playing")) { stop(); return; }
  play(answered ? 30 : STEPS[step]);
});

el.extendBtn.addEventListener("click", () => {
  if (step < S().length - 1) {
    step++;
    updateClipUI();
    if (mode === "song") play(STEPS[step]);
  }
});

/* ---------- 歌名建議清單 ---------- */
let sugItems = [];
let picked = null;   // 從清單點選的歌（同名歌手不同時用來區分）
let sugAct = -1;
function openSuggest() {
  const q = norm(el.input.value);
  if (!q) { closeSuggest(); return; }
  const qr = queryRoma(el.input.value);
  const starts = [], has = [];
  for (const s of POOL) {
    if (s.key.startsWith(q) || (qr.length >= 2 && s.rk.some((k) => k.startsWith(qr)))) starts.push(s);
    else if (s.key.includes(q) || (qr.length >= 3 && s.rk.some((k) => k.includes(qr)))) has.push(s);
  }
  sugItems = starts.concat(has).slice(0, 12);
  sugAct = sugItems.length ? 0 : -1;
  el.suggest.innerHTML = sugItems.length
    ? sugItems.map((s, i) => `<li role="option" data-i="${i}"${i === sugAct ? ' class="act"' : ""}>${esc(s.title)}${tagOf(s) ? `<small>${esc(tagOf(s))}</small>` : ""}</li>`).join("")
    : `<li class="none" aria-disabled="true">找不到符合的歌名</li>`;
  el.suggest.hidden = false;
}
function tagOf(s) { return mode === "cover" ? s.by : artist === "all" ? ARTIST_NAME[s.artist] : ""; }
function closeSuggest() { el.suggest.hidden = true; sugItems = []; sugAct = -1; }
function esc(s) { return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function pick(i) {
  if (!sugItems[i]) return;
  el.input.value = sugItems[i].title;
  picked = sugItems[i];
  closeSuggest();
  el.msg.textContent = "";
}

el.input.addEventListener("input", () => { el.msg.textContent = ""; picked = null; openSuggest(); });
el.input.addEventListener("focus", openSuggest);
el.input.addEventListener("blur", () => setTimeout(closeSuggest, 150));
el.input.addEventListener("keydown", (e) => {
  if (el.suggest.hidden || !sugItems.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    sugAct = (sugAct + (e.key === "ArrowDown" ? 1 : -1) + sugItems.length) % sugItems.length;
    [...el.suggest.children].forEach((li, i) => li.classList.toggle("act", i === sugAct));
    el.suggest.children[sugAct].scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter" && sugAct >= 0 && norm(el.input.value) !== sugItems[sugAct].key) {
    e.preventDefault();
    pick(sugAct);
  } else if (e.key === "Escape") {
    closeSuggest();
  }
});
el.suggest.addEventListener("mousedown", (e) => {
  const li = e.target.closest("li[data-i]");
  if (li) { e.preventDefault(); pick(+li.dataset.i); }
});

/* ---------- 送出 / 跳過 ---------- */
el.form.addEventListener("submit", (e) => {
  e.preventDefault();
  if (answered) return;
  const q = norm(el.input.value);
  if (!q) { el.msg.textContent = "請先輸入歌名，或按「跳過」。"; return; }
  const qr = queryRoma(el.input.value);
  const byRoma = qr ? POOL.filter((s) => s.rk.includes(qr)) : [];
  const match = picked && picked.key === q ? picked
    : POOL.find((s) => s.id === round[idx].id && s.key === q) || POOL.find((s) => s.key === q)
    || byRoma.find((s) => s.key === round[idx].key) || byRoma[0];
  if (!match) { el.msg.textContent = "清單裡沒有這首，請從建議清單選一首。"; openSuggest(); return; }
  const correct = match.key === round[idx].key; // 同名歌（不同歌手的同一首）都算對
  finish(correct ? "ok" : "bad", match.title + (tagOf(match) ? `（${tagOf(match)}）` : ""));
});
el.skipBtn.addEventListener("click", () => {
  if (answered) return;
  const failed = results[idx] && results[idx].status === "error";
  finish(failed ? "error" : "skip", "");
});

function finish(status, guess) {
  answered = true;
  stop();
  const song = round[idx];
  results[idx] = { song, status, guess, step };
  closeSuggest();
  el.input.blur();
  el.form.hidden = true;
  el.extendBtn.hidden = true;
  paintBar();

  const v = {
    ok: ["答對了！", "ok"],
    bad: ["猜錯了", "bad"],
    skip: ["跳過", "skip"],
    error: ["試聽載入失敗，這首不計分", "skip"],
  }[status];
  el.verdict.textContent = v[0];
  el.verdict.className = "verdict " + v[1];
  el.revArt.src = song.art;
  if (mode === "cover") {
    applyZoom(1);
    el.revTitle.innerHTML = `${esc(song.title)}<span class="tag">${esc(song.by)}</span>`;
    el.revMeta.innerHTML = `<a href="${esc(song.link)}" target="_blank" rel="noopener">在 YouTube 看這部影片</a>`;
    el.revGuess.textContent = status === "bad" ? `你猜：${guess}` : status === "ok" ? `${zoomText(ZOOMS[step])}就猜到` : "";
    el.fullBtn.hidden = true;
  } else {
    el.revTitle.innerHTML = `${esc(song.title)}<span class="tag">${esc(ARTIST_NAME[song.artist] || "")}</span>`;
    el.revMeta.innerHTML = `${esc(song.album)}${song.year ? "・" + song.year : ""}${song.link ? `・<a href="${esc(song.link)}" target="_blank" rel="noopener">Apple Music</a>` : ""}`;
    el.revGuess.textContent = status === "bad" ? `你猜：${guess}` : status === "ok" ? `聽了 ${fmt(STEPS[step])} 秒就猜到` : "";
    el.fullBtn.hidden = status === "error";
    if (status !== "error") play(30); // 送出（或跳過）後直接從頭播完整 30 秒
  }
  const unit = mode === "cover" ? "部" : "首";
  el.nextBtn.textContent = idx === round.length - 1 ? "看結果" : `下一${unit}`;
  el.reveal.hidden = false;
  el.nextBtn.focus();
}

el.fullBtn.addEventListener("click", () => {
  if (el.playBtn.classList.contains("playing")) stop(); else play(30);
});
// 播放中時，按鈕顯示「停止」
new MutationObserver(() => {
  el.fullBtn.textContent = el.playBtn.classList.contains("playing") ? "■ 停止播放" : "▶ 再播一次完整試聽";
}).observe(el.playBtn, { attributes: true, attributeFilter: ["class"] });
el.nextBtn.addEventListener("click", () => {
  if (!answered) return;
  idx++;
  if (idx < round.length) loadSong(); else showResult();
});

/* ---------- 結果 ---------- */
function showResult() {
  stop();
  if (audio) { audio.removeAttribute("src"); audio.load(); audio = null; }
  const counted = results.filter((r) => r.status !== "error");
  const ok = counted.filter((r) => r.status === "ok").length;
  el.scoreNum.textContent = ok;
  el.scoreDen.textContent = counted.length;
  const failed = results.length - counted.length;
  el.scoreLine.textContent = failed ? `（另有 ${failed} 首試聽載入失敗，不算在內）` : "";
  el.history.innerHTML = results.map((r) => {
    const mark = r.status === "ok" ? '<span class="mark ok">○</span>'
      : r.status === "bad" ? '<span class="mark bad">×</span>'
      : '<span class="mark">－</span>';
    const sub = r.status === "bad" ? `猜：${esc(r.guess)}` : r.status === "skip" ? "跳過" : r.status === "error" ? "載入失敗" : esc(r.song.by || r.song.album);
    const len = r.status === "ok" ? (mode === "cover" ? (ZOOMS[r.step] === 1 ? "整張" : ZOOMS[r.step] + "×") : `${fmt(STEPS[r.step])}s`) : "";
    return `<li>${mark}<img src="${esc(r.song.art)}" alt="" loading="lazy"><span class="t">${esc(r.song.title)}<small>${sub}</small></span><span class="len">${len}</span></li>`;
  }).join("");
  show("result");
}

setDiff(diff);

// 猜下一句歌詞的入口：只有這個瀏覽器讀過歌詞檔才顯示（把歌詞檔拖到頁面上也能讀）
const LYR_KEY = "yorune-lyrics-pack";
const updLyricsEntry = () => ($("lyricsEntry").hidden = !localStorage.getItem(LYR_KEY));
updLyricsEntry();
window.addEventListener("storage", updLyricsEntry);
const hasFile = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
document.addEventListener("dragover", (e) => { if (hasFile(e)) e.preventDefault(); });
document.addEventListener("drop", (e) => {
  if (!hasFile(e)) return;
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  if (!f || f.size > 20e6) return;
  f.text().then((t) => {
    try {
      const p = JSON.parse(t);
      if (p && p.format === "yorune-lyrics" && Array.isArray(p.items) && p.items.length) {
        localStorage.setItem(LYR_KEY, t); updLyricsEntry();
      }
    } catch { /* 不是歌詞檔就忽略 */ }
  });
});
