// Runs the real endpoint against a fake Gemini, so no key is needed.
import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/plan.js";

const stops = [{ id: "s1", kind: "eat", title: "Dinner", time: "21:15", detail: "Khichdi", fallback: "", why: "", status: "planned" }];
async function call(body, reply, method = "POST") {
  let sent = null, code = 0, out;
  globalThis.fetch = async (url, opt) => { sent = { url, ...opt }; return reply; };
  const res = { setHeader() {}, status(c) { code = c; return this; }, json(o) { out = o; return this; } };
  await handler({ method, headers: {}, body }, res);
  return { code, out, sent };
}
const gemini = (o) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] }));
const body = { mode: "update", now: "20:40", stops, text: "late ho gaya" };

test("without a key it says so, and red flags still work", async () => {
  delete process.env.GEMINI_API_KEY;
  assert.equal((await call(body)).code, 503);
  const r = await call({ ...body, text: "chest pain" });
  assert.equal(r.out.safety.level, "emergency");
  assert.equal(r.sent, null);
});
test("a good reply is applied; the key goes in a header, not the URL", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  const r = await call(body, gemini({ reply: "Theek hai.", stops: [{ id: "s1", title: "Order dal roti", time: "21:30" }] }));
  assert.equal(r.code, 200);
  assert.equal(r.out.stops[0].title, "Order dal roti");
  assert.ok(!r.sent.url.includes("test-key"));
});
test("a red flag spoken in a voice note is caught after transcription", async () => {
  const r = await call({ ...body, text: "" }, gemini({ heard: "seene mein dard hai", reply: "ok", stops: [] }));
  assert.equal(r.out.safety.level, "emergency");
});
test("quota and bad JSON become clean errors", async () => {
  assert.equal((await call(body, new Response("{}", { status: 429 }))).code, 429);
  assert.equal((await call(body, new Response("not json"))).code, 502);
});
