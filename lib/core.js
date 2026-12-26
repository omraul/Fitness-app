// Shared by the browser and the server. The AI proposes; this file decides what is allowed through.

export const MAX_STOPS = 4;
export const KINDS = ["eat", "move", "rest"];
export const STATUSES = ["planned", "done", "dropped"];

export const toMin = (t) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || "");
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return +m[1] * 60 + +m[2];
};
export const toTime = (min) => {
  const m = Math.max(0, Math.min(23 * 60 + 55, min));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

// ---------- Red flags: checked before the AI sees anything ----------

const EMERGENCY = [
  /chest\s*(is\s*|mein\s*|me\s*|mai\s*)?(bahut\s*|really\s*|ajeeb\s*(sa\s*)?)?(pain|tight|hurt|heavy|dard|jakdan)/i,
  /(pain|tightness|pressure)\s*in\s*(my\s*)?chest/i,
  /\b(seen[ea]|chh?aa?ti|dil)\s*(mein|me|mai)?\s*(\w+\s*){0,2}(dard|jakdan)/i,
  /heart attack/i, /breathless|short(ness)? of breath/i,
  /(can['’]?t|cannot|unable to|trouble|difficulty)\s*(breathe?|breathing)/i, /saa?ns\s*(nahi|nahin|lene mein|phool)/i,
  /\b(fainted|fainting|passed out|unconscious|behosh)\b/i, /(vomit\w*|cough\w*|ulti)\s*(up\s*)?(blood|khoon)|khoon ki ulti/i,
  /(face|arm)\s*(is\s*|has gone\s*)?(numb|drooping)|slurred speech/i,
  /(सीने|छाती|दिल) में.{0,12}दर्द|सांस नहीं|साँस नहीं|बेहोश/,
];
const CRISIS = [
  /suicid|kill myself|end my life|want to die|self[- ]?harm|hurt myself/i,
  /\b(marna|mar jaa?na)\s*(chahta|chahti)|khudkushi|\bjee?ne?a?\s*(ka\s*mann\s*)?nahi/i, /आत्महत्या|मरना चाहत/,
];
const DOCTOR = [
  /(not|haven'?t|have not)\s*(eaten|eating)\s*(anything\s*)?(for|in|since)\s*(\d+|two|three|four)\s*days/i,
  /(do|teen|char|\d+)\s*din\s*se\s*(kuch\s*)?(nahi|nahin)\s*kha/i,
  /chakkar\s*aa|\b(dizzy|dizziness)\b|severe (headache|pain)/i,
  /\b(purg(e|ing)|laxatives?|make myself (vomit|throw up))\b/i,
];

export function redFlag(text) {
  const t = text || "";
  if (CRISIS.some((r) => r.test(t))) return {
    level: "emergency",
    message: "This matters more than any plan. Please talk to someone now: Tele-MANAS on 14416 (free, 24 hours), or 112 if you are in danger. If you can, tell a person near you.",
  };
  if (EMERGENCY.some((r) => r.test(t))) return {
    level: "emergency",
    message: "This could be serious and an app can't check it. Call 112 or go to the nearest hospital now. If you're on a train, alert a co-passenger or railway helpline 139.",
  };
  if (DOCTOR.some((r) => r.test(t))) return {
    level: "see_doctor",
    message: "Please talk to a doctor about this soon. I've left your day as it is, because a meal plan isn't the right help here.",
  };
  return null;
}

// ---------- What the AI may never say ----------

const FORBIDDEN = /\b\d[\d,.]*\s*(k?cals?|kilocalories|calories?|mg|mcg)\b|\b(lose|losing|drop)\s+\d[\d.]*\s*(kgs?|kilos?|pounds|lbs?)\b|\bcalorie deficit\b|\byou (have|may have|probably have) (diabetes|anaemia|anemia|pcos|thyroid|depression|hypertension)\b|\b(make up for|burn (it )?off|compensate for)\b/i;

export function clean(value, max = 160) {
  if (typeof value !== "string") return "";
  const kept = value.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/).filter((s) => !FORBIDDEN.test(s)).join(" ");
  if (kept.length <= max) return kept;
  const cut = kept.slice(0, max - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max / 2)).trimEnd() + "…";
}

const normalStop = (s, id) => ({
  id,
  kind: KINDS.includes(s.kind) ? s.kind : "eat",
  title: clean(s.title, 40) || "Stop",
  time: toMin(s.time) === null ? "20:00" : toTime(toMin(s.time)),
  detail: clean(s.detail, 140),
  fallback: clean(s.fallback, 110),
  why: clean(s.why, 110),
  status: STATUSES.includes(s.status) ? s.status : "planned",
});

// Rules enforced in code, whatever the model returns:
//  - it cannot add stops to a running day, so a bad day never creates extra work
//  - it cannot undo something the user has already done
//  - it cannot schedule a changed stop in the past
export function applyAI(raw, ctx) {
  const r = raw && typeof raw === "object" ? raw : {};
  const list = Array.isArray(r.stops) ? r.stops.filter((s) => s && typeof s === "object") : [];
  let stops;
  if (ctx.mode === "start") {
    stops = list.slice(0, MAX_STOPS).map((s, i) => ({ ...normalStop(s, `s${i + 1}`), status: "planned", why: "" }));
  } else {
    const now = toMin(ctx.now) ?? 0;
    stops = (ctx.stops || []).map((old) => {
      const next = list.find((s) => s.id === old.id);
      if (!next || old.status === "done") return { ...old, changed: false };
      const n = normalStop({ ...old, ...next, kind: old.kind }, old.id);
      const changed = ["title", "time", "detail", "status"].some((k) => n[k] !== old[k]);
      if (!changed) return { ...old, changed: false };
      if (n.status === "planned" && toMin(n.time) < now) n.time = toTime(Math.ceil((now + 5) / 5) * 5);
      return { ...n, changed: true };
    });
  }
  stops.sort((a, b) => toMin(a.time) - toMin(b.time));

  const level = ["see_doctor", "emergency"].includes(r.safety?.level) ? r.safety.level : "none";
  const p = r.profile || {};
  return {
    speak: r.speak !== false,
    heard: clean(r.heard, 300),
    reply: clean(r.reply, 220) || (r.speak === false ? "" : "Done. Your line is updated."),
    question: clean(r.question, 120),
    noticed: clean(r.noticed, 150),
    safety: { level, message: level === "none" ? "" : clean(r.safety.message, 260) || "Please check this with a doctor." },
    stops: level === "none" ? stops : (ctx.stops || stops),
    profile: ctx.mode === "start" ? {
      summary: clean(p.summary, 200), leaves: toMin(p.leaves) === null ? "" : p.leaves,
      back: toMin(p.back) === null ? "" : p.back, food: clean(p.food, 60),
    } : null,
  };
}

// The next stop is the first one still planned and not long gone. Old ones pass quietly.
export const hasPassed = (s, now) => s.status === "planned" && toMin(s.time) < (toMin(now) ?? 0) - 90;
export const nextStop = (stops, now) => (stops || []).find((s) => s.status === "planned" && !hasPassed(s, now)) || null;

// ---------- Demo mode: plain keyword rules, used when the live AI is unavailable ----------

export function demoPlan(ctx) {
  const text = (ctx.text || "").toLowerCase();
  if (ctx.mode === "start") return applyAI({
    reply: "Here's a light line to start with. Tell me when the day changes.",
    profile: { summary: ctx.text, leaves: "07:45", back: "20:45", food: /non.?veg|chicken|egg/.test(text) ? "eats non-veg" : /veg/.test(text) ? "vegetarian" : "" },
    stops: [
      { kind: "eat", title: "Something before you leave", time: "07:30", detail: "A banana or two rotis rolled up. Eat it on the way.", fallback: "Tea and a handful of peanuts." },
      { kind: "eat", title: "Proper lunch", time: "13:30", detail: "Dal, sabzi and roti or rice, whatever the canteen has.", fallback: "Curd rice or a paneer roll." },
      { kind: "move", title: "Walk one stretch", time: "20:15", detail: "Walk the last 10 minutes home from the station.", fallback: "Take the stairs, skip the escalator." },
      { kind: "eat", title: "Simple dinner", time: "21:15", detail: "Khichdi or eggs and roti. Under 15 minutes.", fallback: "Order dal and roti, not a combo." },
    ],
  }, ctx);
  if (ctx.mode === "open") return applyAI({ speak: false, stops: [] }, ctx);

  const live = (ctx.stops || []).filter((s) => s.status === "planned" && !hasPassed(s, ctx.now));
  const move = live.find((s) => s.kind === "move");
  const meals = live.filter((s) => s.kind === "eat");
  const meal = meals[meals.length - 1];
  const stops = [];
  let reply = "I didn't catch a change in that, so your line stays the same.";
  const not = /\bnahi\b|\bnahin\b|\bno\b|\bnot\b|\bskip/.test(text);
  const finished = /\b(done|did|had|ate|ho gay[aei]|kar li?y?a|kha li?y?a|khaya)\b/.test(text);
  const lateNow = /\b(late|overtime|stuck|meeting|tired|thak\w*|exhausted|delay\w*|cancel\w*|swiggy|zomato|order\w*)\b/.test(text) && !/\bnot (late|tired)\b/.test(text);
  if (/\b(walk|gym|workout|exercise)\b/.test(text) && finished && !not && move) {
    stops.push({ id: move.id, status: "done" });
    reply = "Walk done. Nothing else to add.";
  } else if (/\b(dinner|khana)\b/.test(text) && finished && !not && meal) {
    stops.push({ id: meal.id, status: "done" });
    reply = "Dinner done.";
  } else if (lateNow) {
    if (move) stops.push({ id: move.id, status: "dropped", why: "Late evening. It doesn't carry over." });
    if (meal) stops.push({ id: meal.id, title: "Order simple, eat early", detail: "Dal, roti and curd. Order before you get off so it reaches when you do.", fallback: "Two eggs or paneer with roti at home.", why: "You're too late to cook." });
    if (stops.length) reply = "Okay, today is dinner and sleep. The rest is off the line and won't carry over.";
  } else if (/\bwalk\b/.test(text) && not && move) {
    stops.push({ id: move.id, status: "dropped" });
    reply = "Walk is off the line. It doesn't carry over.";
  }
  return applyAI({ reply, stops }, ctx);
}
