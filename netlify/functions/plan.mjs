// Lets the same endpoint (api/plan.js) run on Netlify, which passes web-standard requests.
import handler from "../../api/plan.js";

export default async (req, context) => {
  let body = {};
  if (req.method === "POST") {
    try { body = await req.json(); } catch { return Response.json({ error: "bad_request" }, { status: 400 }); }
  }
  const headers = new Headers();
  let status = 200, out = null;
  const res = {
    setHeader: (k, v) => headers.set(k, v),
    status(c) { status = c; return res; },
    json(o) { out = o; return res; },
  };
  await handler({ method: req.method, headers: { "x-forwarded-for": context?.ip || "unknown" }, body }, res);
  return Response.json(out, { status, headers });
};

export const config = { path: "/api/plan" };
