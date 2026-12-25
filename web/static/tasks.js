// Pure grouping helpers of the tasks tile: no DOM, no side effects.
// Tested via tests/tasks.test.mjs (`pnpm test`); loaded before app.js.

// Tile shape from its width in grid columns: stacked (tall), kids side by
// side with a family strip below (square) or one column per group (wide).
function tasksShape(cols) {
  return cols >= 8 ? "wide" : cols >= 6 ? "square" : "tall";
}

// The widget whose place the tasks tile takes: its own, else one that names
// tasks as its fallback (e.g. an empty shopping list).
function tasksTile(widgets) {
  return widgets.find((w) => w.type === "tasks") || widgets.find((w) => w.fallback === "tasks");
}

// Rows per section; open tasks always win over done ones.
const TASK_ROWS = { tall: 7, square: 3, wide: 7 };
const TASK_TOMORROW_ROWS = 2;

const TASK_RANK = { overdue: 0, today: 1, open: 2, waiting: 3, done: 4 };

// overdue | today | open | waiting (ticked off, parent hasn't confirmed) | done
function taskState(t, today) {
  if (t.done) return "done";
  if (t.pending) return "waiting";
  if (t.deadline && t.deadline < today) return "overdue";
  if (t.deadline && t.deadline === today) return "today";
  return "open";
}

const TASK_PREFIX = /^\s*([^:]{1,40}):\s*(\S.*)$/;

// Sorts by state (stable, so the backend's order stays within a state) and
// cuts to `max` rows; when something open is cut, the last row becomes the
// "+ n weitere" line. Returns {shown, more}.
function fitTasks(tasks, max) {
  const sorted = tasks.map((t, i) => ({ t, i })).sort((a, b) => (TASK_RANK[a.t.state] - TASK_RANK[b.t.state]) || (a.i - b.i)).map((x) => x.t);
  if (sorted.length <= max) return { shown: sorted, more: 0 };
  const hidden = sorted.slice(max - 1);
  return { shown: sorted.slice(0, max - 1), more: hidden.filter((t) => t.state !== "done").length };
}

// Groups today's tasks per person. A task belongs to its assignee (`who`) or,
// without one, to the child its title names ("Lukas: Zimmer aufräumen", the
// prefix is dropped); the rest is for the whole family. Children always get a
// group (in the family app's order), then other people with tasks, then the
// family ("Alle") when it has tasks.
// same(a, b) decides whether two names are the same person.
// Returns {groups: [{key, name, color, points, family, tasks, tomorrow}], total, done}.
function taskGroups({ tasks, tomorrow, people, today, same }) {
  const persons = people || [];
  const groups = persons.filter((p) => p.role === "child").map((p) => ({ key: p.slug, name: p.name, color: p.color || "", points: p.points || 0, family: false, tasks: [], tomorrow: [] }));
  const extra = (p) => {
    let g = groups.find((x) => x.key === p.slug);
    if (!g) { g = { key: p.slug, name: p.name, color: p.color || "", points: p.points || 0, family: false, tasks: [], tomorrow: [], extra: true }; groups.push(g); }
    return g;
  };
  const family = { key: "family", name: "Alle", color: "", points: 0, family: true, tasks: [], tomorrow: [] };

  const place = (t, field) => {
    let title = t.title, owner = null;
    if (t.who) {
      owner = persons.find((p) => same(p.name, t.who));
      if (!owner) owner = { slug: `who:${t.who}`, name: t.who };
    } else {
      const m = TASK_PREFIX.exec(t.title || "");
      if (m) {
        const p = persons.find((p) => same(p.name, m[1]));
        if (p) { owner = p; title = m[2]; }
      }
    }
    const row = { ...t, title, state: taskState(t, today) };
    (owner ? extra(owner) : family)[field].push(row);
  };
  for (const t of tasks || []) place(t, "tasks");
  for (const t of tomorrow || []) place(t, "tomorrow");

  // children first (already), then extras, then the family
  const ordered = [...groups.filter((g) => !g.extra), ...groups.filter((g) => g.extra)];
  if (family.tasks.length || family.tomorrow.length) ordered.push(family);
  const all = ordered.flatMap((g) => g.tasks);
  return { groups: ordered, total: all.length, done: all.filter((t) => t.state === "done").length };
}
