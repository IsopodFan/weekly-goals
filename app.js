(function () {
"use strict";

var START = new Date(2026, 11, 28); // Monday, Dec 28 2026 = Week 1
var NWEEKS = 53;
var LS_KEY = "goals2027.v1";
var GOALS = [
  { key: "create", title: "Create", max: 1, color: "var(--c1)", note: "createNote", photos: "createPhotos", ph: "What did you make?" },
  { key: "explore", title: "Explore", max: 1, color: "var(--c2)", note: "whereNote", photos: "coolPhotos", ph: "Where did you go?" },
  { key: "workouts", title: "Exercise", max: 5, color: "var(--c3)", note: "workoutNote", photos: "workoutPhotos", ph: "What did you do?" }
];
var state = {};
var sel = 1, cur = 1;
var els = {};

function $(id) { return document.getElementById(id); }
function pad(n) { return n < 10 ? "0" + n : "" + n; }
function arr(x) { return Array.isArray(x) ? x : []; }
function wstart(n) { var d = new Date(START); d.setDate(d.getDate() + 7 * (n - 1)); return d; }
function fmt(d) { return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }); }
function wrange(n) {
  var a = wstart(n), b = new Date(a); b.setDate(b.getDate() + 6);
  return fmt(a) + " – " + fmt(b) + (b.getFullYear() !== a.getFullYear() || n === 1 ? ", " + b.getFullYear() : "");
}
function today0() { var t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); }
function calcCur() {
  var t = today0(); if (t < START) return 1;
  return Math.min(NWEEKS, Math.floor((t - START) / (7 * 86400000)) + 1);
}
function started(n) { return wstart(n) <= today0(); }
function blank() {
  return { create: 0, explore: 0, workouts: 0, createNote: "", whereNote: "", workoutNote: "", createPhotos: [], coolPhotos: [], workoutPhotos: [] };
}
function W(n) { return state[n] || (state[n] = blank()); }
function val(n, g) { return Number(W(n)[g.key]) || 0; }
function complete(n) { return GOALS.every(function (g) { return val(n, g) >= g.max; }); }

function msg(m) {
  var s = $("msg"); s.textContent = m;
  clearTimeout(msg.t); msg.t = setTimeout(function () { if (s.textContent === m) s.textContent = ""; }, 6000);
}

/* ---------- text data: localStorage ---------- */
function loadState() {
  try {
    var raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    var o = JSON.parse(raw);
    Object.keys(o.weeks || {}).forEach(function (k) {
      state[+k] = Object.assign(blank(), o.weeks[k]);
    });
  } catch (e) { msg("Couldn't read saved data from this browser."); }
}
var saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(function () {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ v: 1, weeks: state })); }
    catch (e) { msg("Couldn't save. This browser may be blocking storage."); }
  }, 250);
}
window.addEventListener("pagehide", function () {
  try { localStorage.setItem(LS_KEY, JSON.stringify({ v: 1, weeks: state })); } catch (e) {}
});

/* ---------- photos: IndexedDB ---------- */
var dbp = null;
function photoDB() {
  if (dbp) return dbp;
  dbp = new Promise(function (res, rej) {
    if (!window.indexedDB) { rej(new Error("no indexeddb")); return; }
    var r = indexedDB.open("goals2027", 1);
    r.onupgradeneeded = function () { r.result.createObjectStore("photos"); };
    r.onsuccess = function () { res(r.result); };
    r.onerror = function () { rej(r.error); };
  });
  return dbp;
}
function idb(mode, fn) {
  return photoDB().then(function (db) {
    return new Promise(function (res, rej) {
      var tx = db.transaction("photos", mode), st = tx.objectStore("photos"), out = fn(st);
      tx.oncomplete = function () { res(out && out.result); };
      tx.onerror = function () { rej(tx.error); };
      tx.onabort = function () { rej(tx.error); };
    });
  });
}
function putPhoto(id, blob) { return idb("readwrite", function (s) { return s.put(blob, id); }); }
function getPhoto(id) { return idb("readonly", function (s) { return s.get(id); }); }
function delPhoto(id) { return idb("readwrite", function (s) { return s.delete(id); }); }
var urlCache = {};
function photoURL(id) {
  if (urlCache[id]) return urlCache[id];
  urlCache[id] = getPhoto(id).then(function (b) { return b ? URL.createObjectURL(b) : null; }).catch(function () { return null; });
  return urlCache[id];
}
function newId() { return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function shrink(file) {
  var MAX = 1600;
  return createImageBitmap(file).then(function (bm) {
    var s = Math.min(1, MAX / Math.max(bm.width, bm.height));
    var c = document.createElement("canvas");
    c.width = Math.round(bm.width * s); c.height = Math.round(bm.height * s);
    c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height);
    return new Promise(function (res, rej) {
      c.toBlob(function (b) { b ? res(b) : rej(new Error("encode")); }, "image/jpeg", 0.85);
    });
  });
}

/* ---------- build ---------- */
function ringSVG(color) {
  var C = 2 * Math.PI * 84;
  return '<svg viewBox="0 0 200 200" aria-hidden="true"><circle class="track" cx="100" cy="100" r="84" fill="none" stroke-width="18"/><circle class="bar" cx="100" cy="100" r="84" fill="none" stroke-width="18" stroke-linecap="round" stroke="' + color + '" stroke-dasharray="' + C.toFixed(2) + '" stroke-dashoffset="' + C.toFixed(2) + '" transform="rotate(-90 100 100)"/><text class="big" x="100" y="112"></text><text class="small" x="100" y="136"></text></svg>';
}
function build() {
  var host = $("goals");
  GOALS.forEach(function (g) {
    var c = document.createElement("article"); c.className = "goal"; c.id = "goal-" + g.key;
    c.innerHTML = '<h3></h3><div class="ring" role="img"></div><div class="ctrls"></div><input class="note" type="text" maxlength="200" id="note-' + g.key + '"><div class="photos"><div class="main"></div><div class="row"></div></div>';
    c.querySelector("h3").textContent = g.title;
    c.querySelector(".ring").innerHTML = ringSVG(g.color);
    var ctrls = c.querySelector(".ctrls");
    if (g.max === 1) {
      var b = document.createElement("button"); b.className = "go"; b.id = "toggle-" + g.key; ctrls.appendChild(b);
      b.onclick = function () { setVal(g, val(sel, g) >= 1 ? 0 : 1); };
    } else {
      var m = document.createElement("button"); m.textContent = "\u2212"; m.id = "minus-" + g.key; m.setAttribute("aria-label", "One fewer workout");
      var p = document.createElement("button"); p.textContent = "+"; p.id = "plus-" + g.key; p.className = "go"; p.setAttribute("aria-label", "One more workout");
      m.onclick = function () { setVal(g, Math.max(0, val(sel, g) - 1)); };
      p.onclick = function () { setVal(g, Math.min(g.max, val(sel, g) + 1)); };
      ctrls.appendChild(m); ctrls.appendChild(p);
    }
    var note = c.querySelector(".note"); note.placeholder = g.ph; note.setAttribute("aria-label", g.ph);
    note.oninput = function () { W(sel)[g.note] = note.value; save(); };
    host.appendChild(c);
    els[g.key] = { ring: c.querySelector(".ring"), bar: c.querySelector(".bar"), big: c.querySelector(".big"), small: c.querySelector(".small"), note: note, main: c.querySelector(".photos .main"), row: c.querySelector(".photos .row"), toggle: c.querySelector(".go") };
  });
  var grid = $("grid");
  for (var n = 1; n <= NWEEKS; n++) {
    var t = document.createElement("button"); t.className = "tile"; t.id = "tile-" + n;
    t.innerHTML = '<span class="n">' + n + '</span><span class="d"></span><span class="segs"><i></i><i></i><i></i></span>';
    t.querySelector(".d").textContent = fmt(wstart(n));
    t.onclick = (function (k) { return function () { go(k, true); }; })(n);
    grid.appendChild(t);
  }
}
function setVal(g, v) { W(sel)[g.key] = v; save(); render(); }

/* ---------- render ---------- */
function render() {
  var n = sel, w = W(n);
  $("weektitle").textContent = "Week " + n;
  $("weekdates").textContent = wrange(n);
  var tag = $("weektag");
  if (!started(n)) { tag.textContent = "Starts " + fmt(wstart(n)); tag.className = "tag"; }
  else if (n === cur) { tag.textContent = complete(n) ? "This week · complete" : "This week"; tag.className = "tag" + (complete(n) ? " done" : ""); }
  else { tag.textContent = complete(n) ? "Complete" : "Past week"; tag.className = "tag" + (complete(n) ? " done" : ""); }
  $("prev").disabled = n <= 1; $("next").disabled = n >= NWEEKS;
  $("now").style.visibility = n === cur ? "hidden" : "visible";
  var C = 2 * Math.PI * 84;
  GOALS.forEach(function (g) {
    var e = els[g.key], v = val(n, g), frac = Math.min(1, v / g.max);
    e.bar.setAttribute("stroke-dashoffset", (C * (1 - frac)).toFixed(2));
    e.big.textContent = v + "/" + g.max;
    e.small.textContent = frac >= 1 ? "Done" : (g.max === 1 ? "Not yet" : (g.max - v) + " to go");
    e.ring.setAttribute("aria-label", g.title + ": " + v + " of " + g.max);
    if (e.toggle && g.max === 1) e.toggle.textContent = v >= 1 ? "Undo" : "Mark done";
    if (document.activeElement !== e.note) e.note.value = w[g.note] || "";
    renderPhotos(g, e, arr(w[g.photos]), n);
  });
  var done = 0;
  for (var i = 1; i <= NWEEKS; i++) { if (complete(i)) done++; updateTile(i); }
  $("yearstat").textContent = done + " of " + NWEEKS + " weeks complete";
}
function renderPhotos(g, e, ids, wk) {
  var sig = wk + ":" + ids.join(",");
  if (e.row.dataset.sig === sig) return;
  e.row.dataset.sig = sig;
  e.main.textContent = ""; e.row.textContent = "";
  if (ids.length) {
    var im = document.createElement("img"); im.alt = g.title + " photo"; e.main.appendChild(im);
    photoURL(ids[0]).then(function (u) { if (u && e.row.dataset.sig === sig) im.src = u; });
  } else e.main.textContent = "No photo yet";
  ids.forEach(function (id, idx) {
    var t = document.createElement("button"); t.className = "thumb"; t.title = "Remove photo"; t.setAttribute("aria-label", "Remove this photo");
    var im2 = document.createElement("img"); im2.alt = ""; t.appendChild(im2);
    photoURL(id).then(function (u) { if (u) im2.src = u; });
    var x = document.createElement("span"); x.className = "x"; x.textContent = "\u00d7"; t.appendChild(x);
    t.onclick = function () {
      var a = arr(W(wk)[g.photos]).slice(); a.splice(idx, 1); W(wk)[g.photos] = a; save();
      delete urlCache[id]; delPhoto(id).catch(function () {}); render();
    };
    e.row.appendChild(t);
  });
  var inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.id = "file-" + g.key; inp.hidden = true;
  var b = document.createElement("button"); b.className = "addph"; b.textContent = ids.length ? "Add another photo" : "Add photo";
  b.onclick = function () { inp.click(); };
  inp.onchange = function () { var f = inp.files && inp.files[0]; if (f) addPhoto(g, f, b, wk); inp.value = ""; };
  e.row.appendChild(b); e.row.appendChild(inp);
}
function addPhoto(g, file, btn, wk) {
  btn.disabled = true; btn.textContent = "Saving…";
  var id = newId();
  shrink(file).then(function (blob) { return putPhoto(id, blob); }).then(function () {
    var a = arr(W(wk)[g.photos]).slice(); a.push(id); W(wk)[g.photos] = a; save(); render();
  }).catch(function () {
    msg("Couldn't save that photo. Try a JPG or PNG, or free up browser storage.");
    btn.disabled = false; btn.textContent = "Add photo";
  });
}
function updateTile(n) {
  var t = $("tile-" + n); if (!t) return;
  var segs = t.querySelectorAll(".segs i");
  GOALS.forEach(function (g, i) { segs[i].className = val(n, g) >= g.max ? "on" : ""; });
  t.className = "tile" + (complete(n) ? " complete" : "") + (started(n) ? "" : " future") + (n === sel ? " sel" : "") + (n === cur ? " cur" : "");
  t.setAttribute("aria-label", "Week " + n + ", " + fmt(wstart(n)) + ". " + GOALS.map(function (g) { return g.title + ": " + val(n, g) + " of " + g.max; }).join(", "));
}
function go(n, scroll) {
  sel = Math.max(1, Math.min(NWEEKS, n));
  try { history.replaceState(null, "", "#week-" + sel); } catch (e) {}
  render();
  if (scroll) document.querySelector(".hero").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- backup / restore ---------- */
function blobToDataURL(b) {
  return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(b); });
}
function dataURLToBlob(u) { return fetch(u).then(function (r) { return r.blob(); }); }
function allPhotoIds() {
  var ids = [];
  Object.keys(state).forEach(function (k) { GOALS.forEach(function (g) { arr(state[k][g.photos]).forEach(function (id) { ids.push(id); }); }); });
  return ids;
}
$("backup").onclick = function () {
  msg("Preparing backup…");
  var ids = allPhotoIds(), photos = {};
  Promise.all(ids.map(function (id) {
    return getPhoto(id).then(function (b) { return b ? blobToDataURL(b).then(function (u) { photos[id] = u; }) : null; });
  })).then(function () {
    var out = JSON.stringify({ app: "goals2027", v: 1, savedAt: new Date().toISOString(), weeks: state, months: months, quest: quest, photos: photos });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([out], { type: "application/json" }));
    a.download = "goals-2027-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a); a.click(); a.remove();
    msg("Backup downloaded.");
  }).catch(function () { msg("Couldn't make the backup."); });
};
$("restore").onclick = function () { $("restorefile").click(); };
$("restorefile").onchange = function () {
  var f = this.files && this.files[0]; this.value = ""; if (!f) return;
  if (!window.confirm("Restoring replaces everything on this device with the backup file. Continue?")) return;
  f.text().then(function (t) {
    var o = JSON.parse(t);
    if (!o || o.app !== "goals2027" || !o.weeks) throw new Error("bad");
    var next = {};
    Object.keys(o.weeks).forEach(function (k) { next[+k] = Object.assign(blank(), o.weeks[k]); });
    var ids = Object.keys(o.photos || {});
    return Promise.all(ids.map(function (id) { return dataURLToBlob(o.photos[id]).then(function (b) { return putPhoto(id, b); }); })).then(function () {
      state = next; urlCache = {};
      months = {}; Object.keys(o.months || {}).forEach(function (k) { months[k] = normMonth(o.months[k]); });
      flushMonths(); renderMonth();
      quest = normQuest(o.quest); flushQuest(); renderQuest(true);
      Object.keys(els).forEach(function (k) { els[k].row.dataset.sig = ""; });
      try { localStorage.setItem(LS_KEY, JSON.stringify({ v: 1, weeks: state })); } catch (e) {}
      render(); msg("Backup restored.");
    });
  }).catch(function () { msg("That file isn't a backup from this site."); });
};

/* ---------- monthly panel ---------- */
var LS_M = "goals2027.months.v1";
var months = {};
var mon = { y: new Date().getFullYear(), m: new Date().getMonth() };
function blankMonth() { return { books: [{ title: "", done: false }, { title: "", done: false }], quest: "", questDone: false }; }
function mkey(d) { return d.y + "-" + pad(d.m + 1); }
function M(create) {
  var k = mkey(mon), m = months[k];
  if (!m) { m = blankMonth(); if (create) months[k] = m; }
  return m;
}
function normMonth(o) {
  var b = blankMonth(); o = o || {};
  [0, 1].forEach(function (i) { var x = (o.books || [])[i] || {}; b.books[i] = { title: String(x.title || ""), done: !!x.done }; });
  b.quest = String(o.quest || ""); b.questDone = !!o.questDone;
  return b;
}
function loadMonths() {
  try {
    var o = JSON.parse(localStorage.getItem(LS_M) || "null");
    if (o && o.months) Object.keys(o.months).forEach(function (k) { months[k] = normMonth(o.months[k]); });
  } catch (e) {}
}
var mTimer;
function saveMonths() {
  clearTimeout(mTimer);
  mTimer = setTimeout(flushMonths, 250);
}
function flushMonths() { try { localStorage.setItem(LS_M, JSON.stringify({ v: 1, months: months })); } catch (e) { msg("Couldn't save. This browser may be blocking storage."); } }
window.addEventListener("pagehide", flushMonths);

function renderMonth() {
  var m = M(false), d = new Date(mon.y, mon.m, 1);
  $("mlabel").textContent = d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  var n = 0;
  [0, 1].forEach(function (i) {
    var b = m.books[i], t = $("book-" + (i + 1) + "-title"), c = $("book-" + (i + 1) + "-done");
    if (document.activeElement !== t) t.value = b.title;
    c.setAttribute("aria-pressed", b.done ? "true" : "false");
    t.parentNode.className = "book" + (b.done ? " done" : "");
    if (b.done) n++;
  });
  $("readcount").textContent = n + " of 2";
  $("readbar").style.width = (n * 50) + "%";
}
function setSide(open) {
  document.body.classList.toggle("side-open", open);
  var s = $("side"); if (open) s.removeAttribute("inert"); else s.setAttribute("inert", "");
  $("sidetab").setAttribute("aria-expanded", open ? "true" : "false");
  try { localStorage.setItem("goals2027.sideopen", open ? "1" : "0"); } catch (e) {}
  if (open) renderMonth();
}
function wireMonthly() {
  $("sidetab").onclick = function () { setSide(!document.body.classList.contains("side-open")); };
  $("sideclose").onclick = function () { setSide(false); $("sidetab").focus(); };
  $("mprev").onclick = function () { mon = { y: mon.m === 0 ? mon.y - 1 : mon.y, m: (mon.m + 11) % 12 }; renderMonth(); };
  $("mnext").onclick = function () { mon = { y: mon.m === 11 ? mon.y + 1 : mon.y, m: (mon.m + 1) % 12 }; renderMonth(); };
  [0, 1].forEach(function (i) {
    $("book-" + (i + 1) + "-title").oninput = function () { M(true).books[i].title = this.value; saveMonths(); };
    $("book-" + (i + 1) + "-done").onclick = function () { var b = M(true).books[i]; b.done = !b.done; saveMonths(); renderMonth(); };
  });
  wireQuest();
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && document.body.classList.contains("side-open")) { setSide(false); $("sidetab").focus(); }
  });
  var open = false; try { open = localStorage.getItem("goals2027.sideopen") === "1"; } catch (e) {}
  setSide(open && window.innerWidth > 900);
  renderQuest(true);
}

/* ---------- current quest ---------- */
var LS_Q = "goals2027.quest.v1";
var quest = { title: "", tasks: [], reward: "" };
function normQuest(o) {
  o = o || {};
  return {
    title: String(o.title || ""), reward: String(o.reward || ""),
    tasks: (Array.isArray(o.tasks) ? o.tasks : []).slice(0, 50).map(function (t) { return { text: String((t && t.text) || ""), done: !!(t && t.done) }; })
  };
}
function loadQuest() {
  try {
    var o = JSON.parse(localStorage.getItem(LS_Q) || "null");
    if (o && o.quest) { quest = normQuest(o.quest); return; }
    var old = months[mkey({ y: new Date().getFullYear(), m: new Date().getMonth() })]; /* carry over a quest typed in the earlier version */
    if (old && old.quest) quest.title = old.quest;
  } catch (e) {}
}
var qTimer;
function saveQuest() { clearTimeout(qTimer); qTimer = setTimeout(flushQuest, 250); }
function flushQuest() { try { localStorage.setItem(LS_Q, JSON.stringify({ v: 1, quest: quest })); } catch (e) { msg("Couldn't save. This browser may be blocking storage."); } }
window.addEventListener("pagehide", flushQuest);

function renderQuest(full) {
  var tot = quest.tasks.length, n = quest.tasks.filter(function (t) { return t.done; }).length;
  var frac = tot ? n / tot : 0, win = tot > 0 && n === tot, C = 2 * Math.PI * 42;
  $("qbar").setAttribute("stroke-dashoffset", (C * (1 - frac)).toFixed(2));
  $("qbig").textContent = n + "/" + tot;
  $("qring").setAttribute("aria-label", "Quest progress: " + n + " of " + tot + " steps done");
  $("questcount").textContent = win ? "Complete" : (tot ? "In progress" : "Not started");
  var w = $("quest-win");
  if (win) { w.hidden = false; w.textContent = quest.reward.trim() ? "Quest complete! Your reward: " + quest.reward.trim() : "Quest complete! Add a reward below to treat yourself."; }
  else w.hidden = true;
  var t = $("quest-title"); if (document.activeElement !== t) t.value = quest.title;
  var r = $("quest-reward"); if (document.activeElement !== r) r.value = quest.reward;
  if (!full) return;
  var ul = $("tasks"); ul.textContent = "";
  quest.tasks.forEach(function (task, i) {
    var li = document.createElement("li"); li.className = task.done ? "done" : "";
    var c = document.createElement("button"); c.className = "check"; c.setAttribute("aria-pressed", task.done ? "true" : "false"); c.setAttribute("aria-label", "Done: step " + (i + 1));
    c.onclick = function () { task.done = !task.done; saveQuest(); renderQuest(true); };
    var inp = document.createElement("input"); inp.type = "text"; inp.maxLength = 120; inp.value = task.text; inp.setAttribute("aria-label", "Step " + (i + 1));
    inp.oninput = function () { task.text = inp.value; saveQuest(); };
    var x = document.createElement("button"); x.className = "rm"; x.textContent = "\u00d7"; x.setAttribute("aria-label", "Remove step " + (i + 1));
    x.onclick = function () { quest.tasks.splice(i, 1); saveQuest(); renderQuest(true); };
    li.appendChild(c); li.appendChild(inp); li.appendChild(x); ul.appendChild(li);
  });
}
function wireQuest() {
  $("quest-title").oninput = function () { quest.title = this.value; saveQuest(); };
  $("quest-reward").oninput = function () { quest.reward = this.value; saveQuest(); renderQuest(false); };
  function add() {
    var inp = $("task-new"), v = inp.value.trim();
    if (!v) { inp.focus(); return; }
    if (quest.tasks.length >= 50) { msg("That's plenty of steps. Finish a few first."); return; }
    quest.tasks.push({ text: v, done: false }); inp.value = ""; saveQuest(); renderQuest(true); inp.focus();
  }
  $("task-add").onclick = add;
  $("task-new").onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); add(); } };
  $("quest-new").onclick = function () {
    if (!quest.title && !quest.tasks.length && !quest.reward) return;
    if (!window.confirm("Start a new quest? This clears the current quest, its steps and its reward.")) return;
    quest = { title: "", tasks: [], reward: "" }; $("quest-title").value = ""; $("quest-reward").value = ""; flushQuest(); renderQuest(true);
  };
}

/* ---------- wiring ---------- */
$("prev").onclick = function () { go(sel - 1); };
$("next").onclick = function () { go(sel + 1); };
$("now").onclick = function () { go(cur); };
$("cue").onclick = function () { $("year").scrollIntoView({ behavior: "smooth" }); };
document.addEventListener("keydown", function (e) {
  if (/input|textarea/i.test(e.target.tagName)) return;
  if (e.key === "ArrowLeft") go(sel - 1); else if (e.key === "ArrowRight") go(sel + 1);
});
function fromHash() { var m = /^#week-(\d+)$/.exec(location.hash); return m ? Math.max(1, Math.min(NWEEKS, +m[1])) : null; }
window.addEventListener("hashchange", function () { var h = fromHash(); if (h && h !== sel) { sel = h; render(); } });

cur = calcCur(); sel = fromHash() || cur;
loadState(); loadMonths(); loadQuest(); build(); render(); wireMonthly(); renderMonth();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
})();
