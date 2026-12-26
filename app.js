import { demoPlan, hasPassed, nextStop, redFlag } from "./lib/core.js";
import { sample } from "./sample.js";

const $ = (s, el = document) => el.querySelector(s);
const KEY = "next-stop-v1";
let ai = false, busy = false, undo = null, last = null, failNote = "";
let state = load();

function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private window: keep going in memory */ } }

const pad = (n) => String(n).padStart(2, "0");
const today = () => { if (state?.sim) return state.sim.date; const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const now = () => { if (state?.sim) return state.sim.time; const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const weekday = (date) => new Date(date + "T12:00").toLocaleDateString("en-IN", { weekday: "long" });
const say = (t) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "am" : "pm"}`; };

function thisDay() {
  const d = today();
  state.days[d] ??= { stops: state.base.map((s) => ({ ...s, status: "planned", why: "", changed: false })), log: [] };
  return state.days[d];
}
const history = () => Object.entries(state.days).filter(([d]) => d !== today()).sort().slice(-14).map(([date, d]) => ({
  date, day: weekday(date), stops: d.stops.map((s) => `${s.title}: ${s.status === "planned" ? "no answer" : s.status}`),
  said: d.log.map((l) => l.text).filter(Boolean),
}));

// ---------- Rendering ----------
function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter((k) => k !== null && k !== undefined && k !== ""));
  return n;
}
const button = (text, className, onclick) => el("button", { type: "button", textContent: text, className, onclick, disabled: busy });

function render() {
  const started = Boolean(state?.profile);
  $("#start").hidden = started; $("#day").hidden = !started; $("#menuBtn").hidden = !started;
  const mode = $("#mode");
  mode.hidden = ai && !failNote;
  mode.textContent = failNote || "Demo mode: replies come from simple rules, not AI. Voice and photos are off.";
  for (const b of document.querySelectorAll(".mic, .photo")) b.hidden = !ai;
  for (const b of document.querySelectorAll(".composer button")) b.disabled = busy;
  if (!started) return;

  const { stops } = thisDay(), t = now(), next = nextStop(stops, t);
  $("#clock").textContent = `${weekday(today())}, ${say(t)}${state.sim ? " (sample: made-up person, clock stopped)" : ""}`;
  $("#sign").replaceChildren(...(next ? [
    el("p", { className: "when", textContent: `Next stop, ${say(next.time)}` }),
    el("h1", { textContent: next.title }),
    el("p", { textContent: next.detail }),
    next.fallback ? el("p", { className: "alt", textContent: `Can't? ${next.fallback}` }) : "",
    el("div", { className: "actions" }, button("Did it", "primary", () => mark(next.id, "done")), button("Not today", "secondary", () => mark(next.id, "dropped"))),
  ] : [
    el("h1", { textContent: "That's the line for today" }),
    el("p", { textContent: "Nothing carries over. Tomorrow starts fresh." }),
  ]));

  $("#line").replaceChildren(...stops.map((s) => {
    const passed = hasPassed(s, t);
    const off = s.status === "dropped" || passed;
    const label = s.status === "done" ? "Done" : s.status === "dropped" ? "Off the line today" : passed ? "Passed" : "";
    return el("li", { className: `stop ${s.status === "done" ? "done" : off ? "off" : s === next ? "next" : ""} ${s.changed ? "changed" : ""}` },
      el("time", { textContent: s.time }), el("span", { className: "dot", ariaHidden: "true" }),
      el("div", {}, el("h3", { textContent: s.title }),
        label ? el("p", { textContent: label }) : s === next ? "" : el("p", { textContent: s.detail }),
        s.why ? el("p", { className: "why", textContent: s.why }) : "",
        s.status !== "planned" || passed ? button(s.status === "planned" ? "I did this" : "Undo", "plain", () => mark(s.id, s.status === "planned" ? "done" : "planned")) : ""));
  }));
  renderSaid();
}

function renderSaid() {
  const box = $("#said");
  box.hidden = !busy && !last;
  box.className = "said" + (last?.safety?.level && last.safety.level !== "none" && !busy ? " alert" : "");
  // An emergency message goes above the plan, not below it.
  if (box.classList.contains("alert")) $("#sign").before(box); else $("#sign").after(box);
  if (busy) return box.replaceChildren(el("p", { className: "busy", textContent: "Working out what this changes…" }));
  if (!last) return;
  const flagged = last.safety?.level && last.safety.level !== "none";
  box.replaceChildren(
    last.you ? el("p", { className: "you", textContent: `You: ${last.you}` }) : "",
    flagged ? el("p", { textContent: last.safety.message }) : el("p", { textContent: last.reply }),
    flagged && last.safety.level === "emergency" ? el("p", {}, el("a", { href: "tel:112", textContent: "Call 112" })) : "",
    last.question && !flagged ? el("p", { className: "q", textContent: last.question }) : "",
    undo && !flagged ? button("Undo this change", "plain", () => { thisDay().stops = undo; undo = null; last = null; save(); render(); }) : "",
    last.noticed && !flagged ? el("div", { className: "notice" }, el("p", { textContent: `I noticed: ${last.noticed}` }),
      el("div", { className: "actions" },
        button("Yes, plan for it", "secondary", () => { state.learned.push(last.noticed); last.noticed = ""; save(); render(); }),
        button("No, that's wrong", "plain", () => { last.noticed = ""; render(); }))) : "");
}

function mark(id, status) {
  const day = thisDay();
  day.stops = day.stops.map((s) => (s.id === id ? { ...s, status, changed: false } : s));
  undo = null; save(); render();
}

// ---------- Talking to the AI ----------
async function ask(mode, { text = "", media = null } = {}) {
  const day = mode === "start" ? null : thisDay();
  const body = { mode, text, media, now: now(), day: weekday(today()), stops: day?.stops || [], log: (day?.log || []).slice(-6),
    profile: state?.profile, learned: state?.learned, history: day ? history() : [] };
  const flag = redFlag(text);
  if (flag) return { reply: "", safety: flag, stops: body.stops };
  if (ai) {
    try {
      const r = await fetch("api/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
      if (r.ok) { failNote = ""; return await r.json(); }
      failNote = r.status === 429 ? "The AI is busy, so that reply came from simple rules. Try again in a few minutes." : "The AI didn't answer, so that reply came from simple rules.";
    } catch { failNote = "Couldn't reach the AI, so that reply came from simple rules."; }
    if (mode === "open") { failNote = ""; return null; }
    if (media && !text) { failNote = ""; throw new Error("The AI couldn't open that just now. Try again, or type it instead."); }
  }
  return demoPlan(body);
}

async function send(input) {
  if (busy) return;
  busy = true; undo = null; render();
  try {
    if (!state?.profile) {
      const out = await ask("start", input);
      if (out.safety?.level && out.safety.level !== "none") throw new Error(out.safety.message);
      if (!out.stops?.length) throw new Error("I couldn't make a line from that. Tell me when you leave, when you get back and what you eat.");
      const base = out.stops.map(({ changed, ...s }) => s);
      state = { profile: out.profile, base, learned: [], days: {}, lastOpen: Date.now() };
      last = { reply: out.reply, question: out.question };
    } else {
      const day = thisDay(), before = day.stops;
      const out = await ask("update", input);
      const you = input.text || out.heard || "(photo)";
      day.stops = out.stops;
      undo = out.stops.some((s) => s.changed) ? before.map((s) => ({ ...s, changed: false })) : null;
      last = { ...out, you };
      if (!out.safety || out.safety.level === "none") day.log.push({ time: now(), text: you.slice(0, 200), reply: out.reply });
    }
    save();
    return true;
  } finally {
    busy = false; render(); window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

// On opening, the AI looks at the day and may change it, or decide to say nothing.
async function opened() {
  if (!ai || !state?.profile || busy) return;
  if (!state.sim && Date.now() - (state.lastOpen || 0) < 3 * 3600e3) return;
  if (state.sim && state.lastOpen) return;
  state.lastOpen = Date.now();
  busy = true; render();
  const day = thisDay(), before = day.stops;
  const out = await ask("open");
  if (out?.speak && state?.profile) {
    day.stops = out.stops; last = out;
    undo = out.stops.some((s) => s.changed) ? before.map((s) => ({ ...s, changed: false })) : null;
  } else if (out?.noticed) last = { reply: "Your line looks fine for today.", noticed: out.noticed };
  busy = false; save(); render();
}

// ---------- Composer: text, voice, photo ----------
function composer(host, placeholder, id) {
  host.append($("#dockTpl").content.cloneNode(true));
  const form = $("form", host), area = $("textarea", host), file = $("input[type=file]", host), mic = $(".mic", host), box = $(".attached", host), err = $(".err", host);
  area.id = id; if (id === "msgDay") area.rows = 1; $("label", host).htmlFor = id; area.placeholder = placeholder;
  let photo = null, rec = null;
  const fail = (m) => { err.textContent = m; err.hidden = !m; };
  const clearPhoto = () => { photo = null; box.hidden = true; file.value = ""; };
  const submit = async (input) => {
    fail("");
    try { if (await send(input)) { area.value = ""; clearPhoto(); } } catch (e) { fail(e.message); }
  };
  form.onsubmit = (e) => { e.preventDefault(); const text = area.value.trim(); if (text || photo) submit({ text, media: photo }); else fail("Say or type how the day is going."); };
  area.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
  $(".photo", host).onclick = () => file.click();
  $(".remove", host).onclick = clearPhoto;
  file.onchange = async () => {
    if (!file.files[0]) return;
    try { photo = await shrink(file.files[0]); $("img", box).src = `data:image/jpeg;base64,${photo.data}`; box.hidden = false; fail(""); }
    catch { fail("That photo couldn't be opened. Try a JPG or PNG."); }
  };
  mic.onclick = async () => {
    if (rec) return rec.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => chunks.push(e.data);
      const timer = setTimeout(() => rec?.stop(), 30000);
      rec.onstop = async () => {
        clearTimeout(timer); stream.getTracks().forEach((t) => t.stop()); rec = null;
        mic.textContent = "Speak"; mic.classList.remove("on");
        try { await submit({ text: area.value.trim(), media: await toWav(new Blob(chunks)) }); } catch { fail("That recording couldn't be read. Please type it instead."); }
      };
      rec.start(); mic.textContent = "Stop and send"; mic.classList.add("on"); fail("");
    } catch { rec = null; fail("The microphone is blocked. Allow it in your browser, or type instead."); }
  };
}
const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.onerror = no; r.readAsDataURL(blob); });

async function shrink(fileObj) {
  const img = await createImageBitmap(fileObj), k = Math.min(1, 1024 / Math.max(img.width, img.height));
  const c = el("canvas", { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); // Redrawing also drops location data.
  return { mimeType: "image/jpeg", data: c.toDataURL("image/jpeg", 0.8).split(",")[1] };
}
async function toWav(blob) { // Browsers record in different formats, so send plain 16 kHz WAV.
  const ctx = new AudioContext(), buf = await ctx.decodeAudioData(await blob.arrayBuffer()); ctx.close();
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * 16000), 16000), src = off.createBufferSource();
  src.buffer = buf; src.connect(off.destination); src.start();
  const pcm = (await off.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const word = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  word(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); word(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, "data"); v.setUint32(40, pcm.length * 2, true);
  pcm.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return { mimeType: "audio/wav", data: await base64(new Blob([v])) };
}

// ---------- Start ----------
composer($("#startDock"), "8 baje nikalta hoon, train mein 1.5 ghanta, wapas 9 baje. Lunch canteen, dinner mostly Swiggy…", "msgStart");
composer($("#dayDock"), "Late ho gaya, abhi train mein hoon…", "msgDay");
$("#sampleBtn").onclick = () => { state = sample(); last = null; undo = null; save(); render(); window.scrollTo(0, 0); opened(); };
$("#menuBtn").onclick = () => {
  const p = state.profile;
  $("#profileText").textContent = [p.summary, p.food].filter(Boolean).join(" · ");
  const list = () => $("#learned").replaceChildren(...(state.learned.length ? state.learned.map((t, i) => el("li", {}, el("span", { textContent: t }),
    button("Forget", "plain", () => { state.learned.splice(i, 1); save(); list(); }))) : [el("li", { textContent: "Nothing yet. I ask before I remember a pattern." })]));
  list(); $("#data").showModal();
};
$("#closeData").onclick = () => $("#data").close();
$("#wipe").onclick = () => { if (!confirm("Delete your line and everything I've learned?")) return; localStorage.removeItem(KEY); state = null; last = null; undo = null; $("#data").close(); render(); };
document.addEventListener("visibilitychange", () => { if (!document.hidden && state?.profile) { render(); opened(); } });
setInterval(() => { if (!busy && state?.profile && !state.sim) render(); }, 60000);

render();
try { ai = (await (await fetch("api/plan")).json()).ai === true; } catch { ai = false; }
render();
opened();
