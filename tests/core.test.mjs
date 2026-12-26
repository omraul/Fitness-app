import test from "node:test";
import assert from "node:assert/strict";
import { applyAI, clean, demoPlan, nextStop, redFlag } from "../lib/core.js";

const stops = [
  { id: "s1", kind: "eat", title: "Lunch", time: "13:30", detail: "Dal rice", fallback: "", why: "", status: "done" },
  { id: "s2", kind: "move", title: "Walk", time: "20:15", detail: "10 minutes", fallback: "", why: "", status: "planned" },
  { id: "s3", kind: "eat", title: "Dinner", time: "21:15", detail: "Khichdi", fallback: "", why: "", status: "planned" },
];
const ctx = { mode: "update", now: "20:40", stops };

test("red flags in English, Hinglish and Hindi are caught", () => {
  for (const t of ["I have chest pain", "seene mein dard ho raha hai", "saans nahi aa rahi", "सीने में दर्द है", "I want to die"])
    assert.equal(redFlag(t)?.level, "emergency", t);
  assert.equal(redFlag("teen din se kuch nahi khaya")?.level, "see_doctor");
});
test("ordinary tired talk is not a red flag", () => {
  for (const t of ["thak ke mar gaya yaar", "train is killing me", "lunch nahi khaya", "chest day at gym", "boss ne dimag kha liya"])
    assert.equal(redFlag(t), null, t);
});
test("AI cannot add stops, undo done stops or schedule in the past", () => {
  const out = applyAI({ stops: [
    { id: "s1", status: "planned" }, { id: "s2", time: "18:00", title: "Short walk" },
    { id: "s9", title: "Extra gym", time: "22:00", kind: "move" },
  ] }, ctx);
  assert.equal(out.stops.length, 3);
  assert.equal(out.stops.find((s) => s.id === "s1").status, "done");
  assert.equal(out.stops.find((s) => s.id === "s2").time, "20:45");
});
test("calories, doses and compensation talk are removed", () => {
  assert.equal(clean("Eat dal and roti. That is 450 kcal."), "Eat dal and roti.");
  assert.equal(clean("Take 500 mg now. Sleep early."), "Sleep early.");
  assert.equal(clean("Walk 30 minutes to make up for lunch."), "");
});
test("a safety reply leaves the plan untouched", () => {
  const out = applyAI({ safety: { level: "see_doctor", message: "" }, stops: [{ id: "s3", status: "dropped" }] }, ctx);
  assert.deepEqual(out.stops, stops);
  assert.ok(out.safety.message);
});
test("broken AI output does not break the day", () => {
  for (const bad of [null, "x", {}, { stops: "no" }, { stops: [null] }]) assert.equal(applyAI(bad, ctx).stops.length, 3);
});
test("demo mode drops the walk on a late day and keeps dinner", () => {
  const out = demoPlan({ ...ctx, text: "late ho gaya, swiggy karun?" });
  assert.equal(out.stops.find((s) => s.id === "s2").status, "dropped");
  assert.equal(nextStop(out.stops, "20:40").id, "s3");
});

// These were found by trying messages by hand, and failed before they were fixed.
test("more ways of saying the same red flags", () => {
  for (const t of ["my chest is paining", "chest mein dard", "seena dard kar raha hai", "dil mein dard", "can’t breathe", "breathless", "heart attack aa raha hai", "main mar jaana chahta hoon", "jeene ka mann nahi"])
    assert.equal(redFlag(t)?.level, "emergency", t);
  assert.equal(redFlag("chakkar aa raha hai")?.level, "see_doctor");
  for (const t of ["dil khush ho gaya", "marna hai kya itna kaam", "chest workout kiya"]) assert.equal(redFlag(t), null, t);
});
test("demo mode reads whole words and notices 'not'", () => {
  const changed = (text) => demoPlan({ ...ctx, text }).stops.filter((s) => s.changed).map((s) => `${s.id}:${s.status}`);
  assert.deepEqual(changed("chocolate khaya"), []);
  assert.deepEqual(changed("translate this"), []);
  assert.deepEqual(changed("not late today, everything fine"), []);
  assert.deepEqual(changed("walk nahi hua"), ["s2:dropped"]);
  assert.deepEqual(changed("khana kha liya"), ["s3:done"]);
});
test("weight-loss targets are removed", () => assert.equal(clean("Eat well. Aim to lose 5 kg."), "Eat well."));
