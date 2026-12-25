// Pure grouping helpers of the tasks tile. Run: node tests/tasks.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const src = readFileSync(new URL("../web/static/tasks.js", import.meta.url), "utf8");
const { tasksShape, taskState, fitTasks, taskGroups, tasksTile } = new Function(`${src}; return { tasksShape, taskState, fitTasks, taskGroups, tasksTile };`)();
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
const today = "2026-11-29";

// shape follows the tile width
assert.equal(tasksShape(4), "tall");
assert.equal(tasksShape(5), "tall");
assert.equal(tasksShape(6), "square");
assert.equal(tasksShape(7), "square");
assert.equal(tasksShape(8), "wide");
assert.equal(tasksShape(12), "wide");

// the tile that can show tasks: its own widget, else one that falls back to them
assert.equal(tasksTile([{ type: "shopping", w: 6, fallback: "tasks" }, { type: "tasks", w: 12 }]).w, 12);
assert.equal(tasksTile([{ type: "clock", w: 12 }, { type: "shopping", w: 6, fallback: "tasks" }]).w, 6);
assert.equal(tasksTile([{ type: "shopping", w: 6 }]), undefined);

// states
assert.equal(taskState({ done: true, pending: true }, today), "done");
assert.equal(taskState({ pending: true, deadline: "2026-11-01" }, today), "waiting");
assert.equal(taskState({ deadline: "2026-11-28" }, today), "overdue");
assert.equal(taskState({ deadline: today }, today), "today");
assert.equal(taskState({ deadline: "2026-12-01" }, today), "open");
assert.equal(taskState({}, today), "open");

const people = [
  { slug: "l", name: "Lukas", role: "child", color: "#7FB7E6", points: 12 },
  { slug: "h", name: "Hannah", role: "child", color: "#F2A7B8", points: 9 },
  { slug: "m", name: "Mama", role: "parent", points: 0 },
];

// grouping: assignee, title prefix, family; children always present
{
  const got = taskGroups({
    people, today, same,
    tasks: [
      { id: "1", title: "Geige üben", who: "Lukas", done: true, points: 3 },
      { id: "2", title: "Müll rausbringen", who: "Lukas", deadline: "2026-11-28" },
      { id: "3", title: "Hannah: Tisch decken" },
      { id: "4", title: "Auto saugen", points: 5 },
      { id: "5", title: "Steuer", who: "Mama" },
      { id: "6", title: "Hamster füttern", who: "Hannah", pending: true },
    ],
    tomorrow: [{ id: "7", title: "Wäsche falten" }],
  });
  assert.deepEqual(got.groups.map((g) => g.name), ["Lukas", "Hannah", "Mama", "Alle"]);
  assert.deepEqual(got.groups[0].tasks.map((t) => [t.id, t.state]), [["1", "done"], ["2", "overdue"]]);
  assert.equal(got.groups[1].tasks[0].title, "Tisch decken"); // prefix dropped
  assert.deepEqual(got.groups[1].tasks.map((t) => t.state), ["open", "waiting"]);
  assert.equal(got.groups[0].color, "#7FB7E6");
  assert.equal(got.groups[0].points, 12);
  assert.equal(got.groups[3].family, true);
  assert.deepEqual(got.groups[3].tomorrow.map((t) => t.title), ["Wäsche falten"]);
  assert.equal(got.total, 6);
  assert.equal(got.done, 1); // waiting is not done
}
// a child without tasks keeps a group; family group only with tasks; unknown assignee is its own group
{
  const got = taskGroups({ people, today, same, tasks: [{ id: "1", title: "x", who: "Opa" }] });
  assert.deepEqual(got.groups.map((g) => g.name), ["Lukas", "Hannah", "Opa"]);
  assert.equal(got.groups[0].tasks.length, 0);
}
// nothing at all
assert.equal(taskGroups({ people, today, same, tasks: [] }).total, 0);
assert.equal(taskGroups({ people: [], today, same }).groups.length, 0);

// fitting: open before done, stable inside a state, "+ n weitere" takes the last row
{
  const t = (id, state) => ({ id, state });
  const tasks = [t("d1", "done"), t("o1", "open"), t("v1", "overdue"), t("w1", "waiting"), t("o2", "open")];
  assert.deepEqual(fitTasks(tasks, 5).shown.map((x) => x.id), ["v1", "o1", "o2", "w1", "d1"]);
  const cut = fitTasks(tasks, 3);
  assert.deepEqual(cut.shown.map((x) => x.id), ["v1", "o1"]);
  assert.equal(cut.more, 2); // o2, w1 hidden, d1 silently
  const onlyDoneCut = fitTasks([t("o", "open"), t("d1", "done"), t("d2", "done")], 2);
  assert.deepEqual(onlyDoneCut.shown.map((x) => x.id), ["o"]);
  assert.equal(onlyDoneCut.more, 0);
}
console.log("tasks ok");
