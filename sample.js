// Entirely made up. No real person's data.
const S = (id, kind, title, time, detail, fallback) => ({ id, kind, title, time, detail, fallback, why: "", status: "planned" });
const base = [
  S("s1", "eat", "Tiffin or poha at the station", "07:50", "Eat before the train fills up.", "Tea and a banana."),
  S("s2", "eat", "Proper lunch", "13:30", "Dal, sabzi, roti from the office canteen.", "Curd rice or a paneer roll."),
  S("s3", "move", "Walk home from the station", "20:15", "15 minutes, skip the auto.", "Get down one lane early."),
  S("s4", "eat", "Cook a simple dinner", "21:00", "Khichdi with whatever sabzi is there.", "Bread and two eggs."),
];
const day = (date, statuses, ...said) => [date, {
  stops: base.map((s, i) => ({ ...s, status: statuses[i] })), log: said.map((text) => ({ text })),
}];
const d = "done", x = "dropped";
export const sample = () => ({
  sim: { date: "2026-10-22", time: "20:40" },
  profile: { summary: "Neha, 25, five months into an analyst job. 1 hour 40 minutes each way by local train and auto.", leaves: "07:45", back: "20:30", food: "vegetarian, eats eggs" },
  base, learned: [], lastOpen: "",
  days: Object.fromEntries([
    day("2026-10-01", [d, d, x, x], "review call lamba chala, 9:15 ho gaye. biryani order kar li"),
    day("2026-10-05", [d, d, d, d]),
    day("2026-10-06", [d, d, x, d], "auto le liya, baarish thi"),
    day("2026-10-08", [d, d, x, x], "thursday review again, ghar 9:30. swiggy"),
    day("2026-10-12", [d, d, d, d]),
    day("2026-10-15", [d, d, x, x], "review late, bahut thak gayi, order kiya"),
    day("2026-10-19", [d, d, d, d], "walk ho gaya, khichdi banayi"),
    day("2026-10-20", [d, d, d, x], "dinner at friend's place"),
    ["2026-10-22", { stops: base.map((s, i) => ({ ...s, status: i < 2 ? d : "planned" })), log: [] }],
  ]),
});
