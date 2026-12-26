import test from "node:test";
import assert from "node:assert/strict";
import plan from "../netlify/functions/plan.mjs";
const post = (body) => plan(new Request("http://x/api/plan", { method: "POST", body }), { ip: "1.2.3.4" });

test("the Netlify wrapper reports whether the key is set", async () => {
  delete process.env.GEMINI_API_KEY;
  assert.deepEqual(await (await plan(new Request("http://x/api/plan"), {})).json(), { ai: false });
  process.env.GEMINI_API_KEY = "k";
  assert.deepEqual(await (await plan(new Request("http://x/api/plan"), {})).json(), { ai: true });
});
test("the Netlify wrapper passes messages, replies and errors through", async () => {
  const stops = [{ id: "s1", kind: "eat", title: "Dinner", time: "21:15", detail: "", fallback: "", why: "", status: "planned" }];
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"reply":"ok","stops":[{"id":"s1","status":"dropped"}]}' }] } }] }));
  const r = await post(JSON.stringify({ mode: "update", now: "20:00", stops, text: "late" }));
  assert.equal(r.status, 200);
  assert.equal((await r.json()).stops[0].status, "dropped");
  assert.equal((await post("{oops")).status, 400);
});
