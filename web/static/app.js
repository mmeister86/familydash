"use strict";

const POLL_MS = 60_000;
const SCENE_POLL_MS = 10_000;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const fmt = {
  time: new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" }),
  longDate: new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long" }),
  weekday: new Intl.DateTimeFormat("de-DE", { weekday: "long" }),
  wdShort: new Intl.DateTimeFormat("de-DE", { weekday: "short" }),
  dayMonth: new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long" }),
  dayMonthShort: new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit" }),
};

let state = { data: null, version: null, lastOk: 0, error: null };

// ------------------------------------------------------------------ helpers

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const round = (n) => Math.round(n);

// ------------------------------------------------------------------ icons

const ICONS = (() => {
  const sun = `<g class="sun" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="24" cy="24" r="8"/><path d="M24 6v4M24 38v4M6 24h4M38 24h4M11.3 11.3l2.8 2.8M33.9 33.9l2.8 2.8M11.3 36.7l2.8-2.8M33.9 14.1l2.8-2.8"/></g>`;
  const smallSun = `<g class="sun" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="18" cy="17" r="6"/><path d="M18 4v3M5 17h3M8.8 7.8l2.1 2.1M27.2 7.8l-2.1 2.1"/></g>`;
  const moon = `<path fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" d="M30 8a15 15 0 1 0 10 24A13 13 0 0 1 30 8z"/>`;
  const smallMoon = `<path fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" d="M20 6a10 10 0 1 0 8 15 9 9 0 0 1-8-15z"/>`;
  const cloud = (y = 0) => `<path transform="translate(0 ${y})" fill="var(--panel)" stroke="currentColor" stroke-width="3" stroke-linejoin="round" d="M14 36h20a8 8 0 0 0 .8-16 11 11 0 0 0-21.3 2.6A6.8 6.8 0 0 0 14 36z"/>`;
  const drops = `<g class="drop" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M17 38l-2 5M25 38l-2 5M33 38l-2 5"/></g>`;
  const drizzle = `<g class="drop" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M18 39v2M26 39v2M34 39v2"/></g>`;
  const flakes = `<g class="drop" fill="currentColor"><circle cx="16" cy="41" r="2"/><circle cx="24" cy="44" r="2"/><circle cx="32" cy="41" r="2"/></g>`;
  const bolt = `<path class="sun" fill="currentColor" d="M25 32l-5 9h5l-2 7 8-10h-5l3-6z"/>`;
  const fog = `<g stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M10 20h28M6 27h36M10 34h28"/></g>`;
  const svg = (inner) => `<svg class="icon" viewBox="0 0 48 48" aria-hidden="true">${inner}</svg>`;
  return {
    sun: svg(sun),
    moon: svg(moon),
    partly: svg(smallSun + cloud(2)),
    "partly-night": svg(smallMoon + cloud(2)),
    cloud: svg(cloud()),
    fog: svg(fog),
    drizzle: svg(cloud(-4) + drizzle),
    rain: svg(cloud(-4) + drops),
    sleet: svg(cloud(-4) + drizzle + flakes),
    snow: svg(cloud(-4) + flakes),
    thunder: svg(cloud(-6) + bolt),
  };
})();
const icon = (key) => ICONS[key] || ICONS.cloud;

// ------------------------------------------------------------------ clock

function tickClock() {
  const now = new Date();
  const t = fmt.time.format(now), d = fmt.longDate.format(now);
  $("time").textContent = t;
  $("weekday").textContent = fmt.weekday.format(now);
  $("date").textContent = fmt.dayMonth.format(now);
  $("night-time").textContent = t;
  $("night-date").textContent = d;
}

// ------------------------------------------------------------------ weather

// hints: plain-language tips for the way to school (morning only)
function renderWeather(w, hints = []) {
  const el = $("weather"), fc = $("forecast");
  fc.innerHTML = "";
  if (!w) { el.innerHTML = ""; return; }
  if (!w.current || !w.daily) { el.innerHTML = `<p class="hint">Noch keine Wetterdaten.</p>`; return; }
  const c = w.current;
  const today = ymd(new Date());
  const outlook = rainOutlook(w.today || w.hourly, new Date());
  const label = outlook ? `${c.label}, ${outlook}` : c.label;
  el.innerHTML = `
    <div class="wx-now">
      ${icon(c.icon)}
      <b class="wx-temp">${round(c.temp)}°</b>
      <span class="wx-label">${esc(label)}</span>
    </div>
    ${hints.length ? `<div class="wx-hints">${hints.map(([ic, what]) => `<span class="wx-hint"><span class="ic">${ic}</span>${esc(what)}</span>`).join("")}</div>` : ""}`;
  // five-day row sits in its own container below the waste line
  fc.innerHTML = `
    <div class="wx-days">
      ${w.daily.slice(0, 5).map((d) => `
        <div>
          <div class="d">${d.date === today ? "Heute" : fmt.wdShort.format(new Date(d.date + "T12:00"))}</div>
          ${icon(d.icon)}
          <div class="r">${round(d.max)}°<span>${round(d.min)}°</span></div>
          <div class="p">${d.precipProb >= 20 ? d.precipProb + " %" : ""}</div>
        </div>`).join("")}
    </div>`;
}

// ------------------------------------------------------------------ weather picture

// The clock card shows a photo matching the weather (WEATHER_BG_DIR, the
// server picks the file); without one, or with the clock setting photo:false,
// it is the plain sheet.

function renderWeatherBg(d, on = true) {
  const card = $("clock-card"), bg = $("wx-bg");
  const url = on && d.weatherBg ? `weather-bg/${encodeURIComponent(d.weatherBg.name)}?v=${d.weatherBg.v}` : "";
  if (bg.dataset.url === url) return;
  bg.dataset.url = url;
  if (!url) { bg.style.backgroundImage = ""; card.classList.remove("wx-photo"); return; }
  // swap only once the new picture is loaded – no blank frame on the wall
  const img = new Image();
  img.onload = () => {
    if (bg.dataset.url !== url) return;
    bg.style.backgroundImage = `url("${url}")`;
    card.classList.add("wx-photo");
  };
  img.src = url;
}

// ------------------------------------------------------------------ night scene

// Background picture (NIGHT_BG) + current weather next to the dimmed clock.
// The picture is preloaded as soon as the server reports it, so the switch
// to the night scene doesn't show a black frame first.
function renderNight(d) {
  const url = d.nightBg ? `night-bg?v=${d.nightBg.v}` : "";
  const bg = $("night-bg");
  if (bg.dataset.url !== url) {
    bg.dataset.url = url;
    bg.style.backgroundImage = url ? `url("${url}")` : "";
    if (url) new Image().src = url;
  }
  document.body.classList.toggle("night-has-bg", !!url);

  const c = d.weather?.current;
  $("night-weather").innerHTML = c ? `${icon(c.icon)}<span class="n-temp">${round(c.temp)}°</span>` : "";
}

// ------------------------------------------------------------------ date helpers

const dayDiff = (dateStr) => Math.round((new Date(dateStr + "T00:00") - startOfDay(new Date())) / 86_400_000);

function relDay(dateStr) {
  const diff = dayDiff(dateStr), d = new Date(dateStr + "T00:00");
  if (diff === 0) return "Heute";
  if (diff === 1) return "Morgen";
  if (diff > 1 && diff < 7) return fmt.weekday.format(d);
  return `${fmt.wdShort.format(d)} ${fmt.dayMonthShort.format(d)}`;
}

function shortDay(dateStr) {
  const diff = dayDiff(dateStr), d = new Date(dateStr + "T00:00");
  if (diff === 0) return "heute";
  if (diff === 1) return "morgen";
  return `${fmt.wdShort.format(d)} ${fmt.dayMonthShort.format(d)}`;
}

// events of one calendar on one local day, split into all-day and timed
function eventsOn(events, day) {
  const dayStart = day, dayEnd = addDays(day, 1), key = ymd(day);
  const allDay = [], timed = [];
  for (const e of events) {
    if (e.allDay) {
      if (e.startDate <= key && key < e.endDate) allDay.push(e);
      continue;
    }
    const s = new Date(e.start), en = new Date(e.end);
    if (s < dayEnd && (en > dayStart || (+s === +en && s >= dayStart))) timed.push({ ...e, s, en });
  }
  return { allDay, timed };
}

// ------------------------------------------------------------------ waste collection

// A sentence below the weather line: "Gelbe Tonne heute Abend rausstellen"
// (collected tomorrow) or "... wird heute abgeholt" (collected today, until
// WASTE_TODAY_UNTIL).
const WASTE_TODAY_UNTIL = 12; // hour; afterwards today's bins are gone

function renderWaste(list) {
  const now = new Date();
  const today = ymd(now), tomorrow = ymd(addDays(now, 1));
  const bins = [];
  for (const b of list || []) {
    const dates = b.dates || [];
    if (dates.includes(today) && now.getHours() < WASTE_TODAY_UNTIL) bins.push({ b, day: today, state: "today" });
    else if (dates.includes(tomorrow)) bins.push({ b, day: tomorrow, state: "tomorrow" });
  }
  const html = bins.map(({ b, day, state }) => {
    const name = esc(b.name);
    const rest = esc(wasteSentence(b.name, state, (b.shifted || []).includes(day))).slice(name.length);
    return `<span class="bin bin--${state}" style="--c:${esc(safeColor(b.color))}"><i></i><span><b>${name}</b>${rest}</span></span>`;
  }).join("");
  // render() runs every minute – only touch the DOM on change
  const el = $("waste");
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}

// ------------------------------------------------------------------ shopping (Bring!)

const MAX_SHOPPING = 40;

function renderShopping(list) {
  const el = $("shopping");
  if (!list) {
    el.innerHTML = `<h2>Einkauf</h2><p class="hint">Setze <code>BRING_EMAIL</code> und <code>BRING_PASSWORD</code>.</p>`;
    return;
  }
  const items = list.items || [];
  const shown = items.slice(0, MAX_SHOPPING);
  el.className = "panel shopping fade";
  el.innerHTML = `
    <h2>${esc(list.name || "Einkauf")}${items.length ? `<span>${items.length}</span>` : ""}</h2>
    ${list.error && !items.length ? `<p class="hint">${esc(list.error)}</p>` : shown.length
      ? `<ul class="shop-items">${shown.map((it) => `<li>${esc(it.name)}${it.spec ? `<span>${esc(it.spec)}</span>` : ""}</li>`).join("")}</ul>`
      : `<div class="empty">Nichts zu kaufen ✓</div>`}
    ${items.length > shown.length ? `<div class="more">+ ${items.length - shown.length} weitere</div>` : ""}`;
}

// ------------------------------------------------------------------ school row

const MAX_HOMEWORK = 3;
const MAX_EXAMS = 3;
const MAX_SCHOOL_EVENTS = 8;
const MAX_CARD_EVENTS = 4; // school calendar entries under a fixed timetable

function lessonPast(l, isToday) {
  if (!isToday || !l.end) return false;
  const [h, m] = l.end.split(":").map(Number);
  const end = new Date(); end.setHours(h, m, 0, 0);
  return end <= new Date();
}

function lessonRow(l, isToday, isNext) {
  const now = new Date();
  const at = (hm) => { const [h, m] = hm.split(":").map(Number); const d = new Date(); d.setHours(h, m, 0, 0); return d; };
  const past = lessonPast(l, isToday);
  const running = isToday && l.start && l.end && at(l.start) <= now && now < at(l.end);
  const cls = ["lesson", l.status || "", past ? "past" : "", running ? "now" : "", isNext ? "next" : ""].join(" ");
  // status words instead of badges
  const status = (l.status === "cancelled" ? `<em class="st off">${past ? "entfiel" : "entfällt"}</em>` : l.status === "substitution" ? `<em class="st sub">Vertretung</em>` : "")
    + (l.tag ? `<em class="st">${esc(l.tag)}</em>` : "");
  return `<div class="${cls}">
    <span class="t">${esc(l.start || "")}</span>
    <span class="subj"><span class="s">${esc(l.subject)}</span>${status}${l.info ? `<span class="info">${esc(l.info)}</span>` : ""}</span>
    <span class="room">${esc(l.room || "")}</span>
  </div>`;
}

// name plate + meta line at the top of a card; the plate fill is the child's colour
function kidHead(name, color, meta) {
  const c = safeColor(color);
  // inkOn cannot parse a CSS variable: the fallback plate takes the panel colour as text
  const on = c.startsWith("var(") ? "var(--panel)" : inkOn(c);
  return `<div class="kid-head"><span class="nameplate" style="--c:${esc(c)};--on:${esc(on)}">${esc(name)}</span>${meta ? `<span class="meta">${esc(meta)}</span>` : ""}</div>`;
}

// During holidays the cards read "Du hast Ferien" instead of the timetable
// from after the break (or "Keine Schule"). NoSchool alone already means a
// break of 8+/31+ days without lessons – the wall only lands there in holidays.
function onHoliday(day) {
  return day.noSchool || (day.notices || []).some((n) => /ferien|schulfrei/i.test(n));
}

function schoolBody(day, isToday) {
  return onHoliday(day)
    ? `<div class="empty">Du hast Ferien 🥳🥳🥳</div>`
    : (() => {
        const lessons = day.lessons || [];
        // the first lesson of today that is neither over nor cancelled
        const next = isToday ? lessons.findIndex((l) => l.status !== "cancelled" && !lessonPast(l, true)) : -1;
        return lessons.map((l, i) => lessonRow(l, isToday, i === next)).join("");
      })();
}

// beste.schule or fixed timetable: one card per child, top to bottom
// school (lessons, exams, homework) → Termine → Essen.
// opts.color fills the name plate, opts.cal/opts.events add the child's school calendar,
// opts.meal the child's lunch (VielfaltMenü). The school part absorbs any
// overflow so Termine and Essen always stay visible at the bottom.
function studentCard(st, opts = {}, mealDay) {
  const day = st.day || {};
  const isToday = day.date === ymd(new Date());
  const exams = (st.exams || []).slice(0, MAX_EXAMS);
  const hw = (st.homework || []).slice(0, MAX_HOMEWORK);
  return `<div class="panel kid">
    ${kidHead(st.name || "Schule", opts.color, day.noSchool ? "" : relDay(day.date))}
    <div class="kid-body"><div class="kid-main">
    ${(day.notices || []).map((n) => `<div class="notice">${esc(n)}</div>`).join("")}
    ${schoolBody(day, isToday)}
    ${exams.length ? `<div class="sub-h">Arbeiten</div>${exams.map((e) => `
      <div class="entry exam"><span class="when">${esc(shortDay(e.date))}</span>
        <span class="what"><b>${esc(e.subject || e.kind || "Arbeit")}</b> ${esc(e.kind && e.subject ? e.kind : "")}${e.text ? ` <span class="x">${esc(e.text)}</span>` : ""}</span></div>`).join("")}` : ""}
    ${hw.length ? `<div class="sub-h">Hausaufgaben</div>${hw.map((e) => `
      <div class="entry"><span class="when">${esc(shortDay(e.date))}</span>
        <span class="what"><b>${esc(e.subject || "")}</b>${e.text ? ` <span class="x">${esc(e.text)}</span>` : ""}</span></div>`).join("")}` : ""}
    </div>
    ${opts.todos?.length ? `<div class="kid-sec"><div class="sub-h">Aufgaben</div>${kidTodoRows(opts.todos)}</div>` : ""}
    ${opts.cal ? `<div class="kid-sec"><div class="sub-h">Termine</div>${calendarRows(opts.events || [], MAX_CARD_EVENTS) || `<div class="empty">Nichts eingetragen</div>`}</div>` : ""}
    ${showMeal(day, opts.meal, MEAL_DAYS, mealDay) ? `<div class="kid-sec"><div class="sub-h">Essen</div>${mealRows(opts.meal, MEAL_DAYS, mealDay)}</div>` : ""}
    </div>
  </div>`;
}

// "Lukas" matches "Lukas", "lukas" and "Meister Lukas"; two multi-word names must be equal
function sameKid(a, b) {
  const wa = String(a || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const wb = String(b || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!wa.length || !wb.length) return false;
  if (wa.join(" ") === wb.join(" ")) return true;
  const [short, long] = wa.length <= wb.length ? [wa, wb] : [wb, wa];
  return short.length === 1 && long.includes(short[0]);
}

// upcoming entries of a school calendar as rows
function calendarRows(events, max) {
  const now = new Date(), today = startOfDay(now);
  const upcoming = events
    .filter((e) => (e.allDay ? e.endDate > ymd(today) : new Date(e.end) > now))
    .slice(0, max);
  return upcoming.map((e) => {
    const date = e.allDay ? (e.startDate < ymd(today) ? ymd(today) : e.startDate) : ymd(new Date(e.start));
    const diff = dayDiff(date);
    const when = shortDay(date) + (e.allDay ? "" : " " + fmt.time.format(new Date(e.start)));
    const cls = diff === 0 ? "today" : diff === 1 ? "soon" : "";
    return `<div class="entry wide ${cls}"><span class="when">${esc(when)}</span>
      <span class="what">${esc(e.title)}${e.location ? ` <span class="x">${esc(e.location)}</span>` : ""}</span></div>`;
  }).join("");
}

// a calendar with CALENDAR_n_PANEL=school: upcoming entries as a list
function schoolCalendarCard(cal, events) {
  const rows = calendarRows(events, MAX_SCHOOL_EVENTS);
  return `<div class="panel kid fade">
    ${kidHead(cal.name, cal.color, "nächste 3 Wochen")}
    <div class="kid-body">${rows || `<div class="empty">Nichts eingetragen</div>`}</div>
  </div>`;
}

// Morning/evening: all children in ONE card, stacked – timetable plus the
// next lunch (morning: today's, so you know whether to pack more breakfast;
// evening: tomorrow's). The server already switches each
// timetable to the next school day once today's lessons are over.
function kidPlan(st, opts, withMeal, mealDay) {
  const day = st.day || {};
  const isToday = day.date === ymd(new Date());
  return `<div class="kid-plan">
    ${kidHead(st.name || "Schule", opts.color, day.noSchool ? "" : relDay(day.date))}
    <div class="kid-body">
      <div class="kid-main">
        ${(day.notices || []).map((n) => `<div class="notice">${esc(n)}</div>`).join("")}
        ${schoolBody(day, isToday)}
      </div>
      ${withMeal && showMeal(day, opts.meal, 1, mealDay) ? `<div class="kid-sec"><div class="sub-h">Essen</div>${mealRows(opts.meal, 1, mealDay)}</div>` : ""}
    </div>
  </div>`;
}

// stable identity of a calendar or an event: the central id when present,
// otherwise the numeric layout index (local mode, layout only)
const calIdOf = (c) => (c && c.calendarId !== undefined && c.calendarId !== "" ? c.calendarId : c?.id);
const evCalIdOf = (e) => (e && e.calendarId !== undefined && e.calendarId !== "" ? e.calendarId : e?.cal);

// School-calendar selection for one card. Central snapshots resolve only
// through explicit stable bindings: a rename or reorder cannot move entries
// between card and standalone list. When the mapping helper failed to load,
// the child stays unmapped — central mode never falls back to name matching.
// Local mode keeps the legacy name match.
function schoolCalsFor(d, name, calName, personId, sourceKind, sourceId, usedCals) {
  const cals = d.calendar?.calendars || [];
  const FM = globalThis.FamilyCalendarMapping;
  if (d.calendar?.central) {
    if (!FM) return [];
    // explicit bindings only: events from every school calendar assigned
    // to the person merge into their card by stable id
    const pid = personId || (sourceId ? FM.personForSource(d.calendar.bindings, sourceKind, sourceId) : null);
    if (!pid) return [];
    const want = new Set(FM.calendarIdsForPerson(d.calendar.calendars, pid));
    return cals
      .filter((c) => c.panel === "school" && !usedCals.has(calIdOf(c)) && want.has(calIdOf(c)))
      .sort((a, b) => (String(calIdOf(a)) < String(calIdOf(b)) ? -1 : 1));
  }
  const cal = cals.find((c) => c.panel === "school" && !usedCals.has(calIdOf(c)) &&
    (calName ? c.name.toLowerCase() === calName.toLowerCase() : sameKid(c.name, name)));
  return cal ? [cal] : [];
}

// One card per child. A school calendar (CALENDAR_n_PANEL=school) and a lunch
// account (VIELFALT_n_*) with the child's name move into that child's card;
// a timetable's "calendar" field picks the calendar explicitly.
// In central mode the person's school calendars resolve through explicit
// stable bindings (calendar-mapping.js) instead: renames and reorders keep
// every mapping, and children without a binding get no guessed calendar.
// mode: "full" (afternoon: everything, one card per child side by side),
// "plan" (timetables stacked in one card), "plan-meal" (the same + the next lunch).
// Resolves every child's colour, school calendar, meal and to-dos.
// Returns the [student-or-timetable, opts] pairs plus the calendars and
// meals they claimed, so the caller can place the leftovers itself.
function resolveSchoolKids(d) {
  const events = d.calendar?.events || [];
  const meals = d.meals?.children || [];
  const todos = d.todos?.tasks || [];
  const usedCals = new Set(), usedMeals = new Set(), usedTodos = new Set();

  const extras = (name, calName, personId, sourceKind, sourceId) => {
    const opts = {};
    const mine = schoolCalsFor(d, name, calName, personId, sourceKind, sourceId, usedCals);
    if (mine.length) {
      const ids = new Set(mine.map(calIdOf));
      for (const m of mine) usedCals.add(calIdOf(m));
      Object.assign(opts, { cal: mine[0], events: events.filter((e) => ids.has(evCalIdOf(e))) });
    }
    const mi = meals.findIndex((m, i) => !usedMeals.has(i) && sameKid(m.name, name));
    if (mi >= 0) {
      usedMeals.add(mi);
      opts.meal = meals[mi];
    }
    // same person id as schoolCalsFor: given, else via the binding
    const FM = globalThis.FamilyCalendarMapping;
    const pid = d.calendar?.central ? personId || (FM && sourceId ? FM.personForSource(d.calendar.bindings, sourceKind, sourceId) : null) : null;
    opts.color = kidColor({ central: d.calendar?.central, people: d.calendar?.people, personId: pid, calColor: opts.cal?.color, mealColor: opts.meal?.color });
    const ownTodos = [];
    for (const t of todos) {
      if (usedTodos.has(t.id)) continue;
      const own = todoFor(t, name);
      if (own) { usedTodos.add(t.id); ownTodos.push(own); }
    }
    if (ownTodos.length) opts.todos = ownTodos;
    return opts;
  };

  const kids = [...(d.school?.students || []).map((st) => [st, extras(st.name, undefined, st.personId, "besteschule", st.id)]),
                ...(d.timetables || []).map((t) => [t, extras(t.name, t.calendar, t.personId, "timetable", t.id)])];
  return { kids, usedCals, usedMeals };
}

function renderSchoolRow(d, mode, mealDay) {
  const cals = d.calendar?.calendars || [];
  const events = d.calendar?.events || [];
  const meals = d.meals?.children || [];
  const { kids, usedCals, usedMeals } = resolveSchoolKids(d);
  const lonelyMeals = () => meals.filter((_, i) => !usedMeals.has(i));

  let html = "";
  if (mode === "full") {
    html = kids.map(([st, opts]) => studentCard(st, opts, mealDay)).join("");
    if (d.school && !d.school.students?.length) {
      html = `<div class="panel"><h2>Schule</h2><p class="hint">${esc(d.school.error || "Noch keine Daten von beste.schule.")}</p></div>` + html;
    }
    for (const cal of cals.filter((c) => c.panel === "school" && !usedCals.has(calIdOf(c)))) {
      html += schoolCalendarCard(cal, events.filter((e) => evCalIdOf(e) === calIdOf(cal)));
    }
    html += lonelyMeals().map((ch) => mealCard(ch, mealDay)).join("");
  } else if (kids.length) {
    const withMeal = mode === "plan-meal";
    html = `<div class="panel kid-stack">${kids.map(([st, opts]) => kidPlan(st, opts, withMeal, mealDay)).join("")}</div>`;
  }
  $("school").innerHTML = html;
  return !!html;
}

// ------------------------------------------------------------------ day band

const DAYBAND_AXIS = [6, 8, 10, 12, 14, 16, 18, 20, 22];

// One time axis for the weather and every child's and calendar's day.
// Returns whether there is anything to show.
function renderDayband(d) {
  const now = new Date();
  const kids = resolveSchoolKids(d).kids.map(([st, opts]) => ({ name: st.name || "Schule", color: opts.color, day: st.day || {}, events: opts.events || [] }));
  const lanes = daybandLanes({ kids, calendars: d.calendar?.calendars || [], events: d.calendar?.events || [], now });
  const hours = d.weather?.today || [];
  const slots = daybandWeather(hours, now);
  if (!lanes.length && !slots.length) { $("dayband").innerHTML = ""; return false; }
  const nowPos = daybandNow(now);
  const lane = (l) => {
    const c = safeColor(l.color);
    // inkOn cannot parse a CSS variable: the fallback fill takes the panel colour as text
    const on = c.startsWith("var(") ? "var(--panel)" : inkOn(c);
    const bars = l.segments.map((s) => {
      const room = daybandRoom(l.segments, s);
      // room as a share of the bar's own width (the span's containing block)
      const rw = room === null ? "" : `;--rw:${(room / (s.end - s.start) * 100).toFixed(1)}%`;
      return `<div class="bar ${s.kind} ${s.side === "in" ? "" : `out ${s.side}`}" style="--s:${s.start};--e:${s.end};--r:${s.row}${rw}"><span>${esc(s.label)}</span></div>`;
    }).join("");
    return `<div class="who rows-${l.rows}">${esc(l.name)}</div><div class="track rows-${l.rows}" style="--c:${esc(c)};--on:${esc(on)}">${bars}</div>`;
  };
  const weather = slots.length
    ? `<div class="who wx">Wetter</div><div class="track">${slots.map((s) => `<div class="wxslot${s.past ? " gone" : ""}" style="--h:${s.hour}">${icon(s.icon)}${round(s.temp)}°</div>`).join("")}${daybandRain(hours, now).map((r) => `<div class="rainbar" style="--s:${r.start};--e:${r.end}"></div>`).join("")}</div>`
    : "";
  $("dayband").innerHTML = `<div class="band" style="--rows:${(slots.length ? 1 : 0) + lanes.reduce((n, l) => n + l.rows, 0)}">
    <div></div><div class="track axis">${DAYBAND_AXIS.map((h) => `<span style="--h:${h}">${h}${h === DAYBAND_TO ? " Uhr" : ""}</span>`).join("")}</div>
    <div class="grid-lines"></div>
    ${weather}${lanes.map(lane).join("")}
    ${nowPos === null ? "" : `<div class="nowline" style="--now:${nowPos}"></div>`}
  </div>`;
  return true;
}

// ------------------------------------------------------------------ week matrix

// Days as rows, calendar columns as columns. Returns whether there is a column.
function renderWeek(d) {
  const { columns, rows } = weekRows({ calendars: d.calendar?.calendars || [], events: d.calendar?.events || [], days: d.days || 7, now: new Date() });
  if (!columns.length) { $("week").innerHTML = ""; return false; }
  const head = `<div class="col"></div>${columns.map((c) => `<div class="col" style="--c:${esc(safeColor(c.color))}"><i></i>${esc(c.name)}</div>`).join("")}`;
  const body = rows.map((r) => {
    const t = r.isToday ? " is-today" : "";
    const cells = r.cells.map((cell) => {
      const empty = !cell.allDay.length && !cell.timed.length;
      const lines = cell.allDay.map((a) => `<div class="allday${r.free ? " free" : ""}">${esc(a.title)}</div>`).join("")
        + cell.timed.map((e) => `<div class="ev${e.past ? " done" : ""}"><span class="t">${esc(e.time)}</span><span>${esc(e.title)}${e.location ? `<small>${esc(e.location)}</small>` : ""}</span></div>`).join("");
      return `<div${t ? ' class="is-today"' : ""}>${empty && r.isToday ? `<div class="none">frei</div>` : lines}</div>`;
    }).join("");
    return `<div class="day${t}${r.free ? " free" : ""}"><b>${esc(r.label)}</b>${esc(r.sub)}</div>${cells}`;
  }).join("");
  $("week").innerHTML = `<div class="wgrid" style="grid-template-columns:10.2rem repeat(${columns.length}, minmax(0, 1fr))">${head}${body}</div>`;
  return true;
}

// ------------------------------------------------------------------ tasks tile

// Tasks per person in a tile of its own (works without school, e.g. on
// weekends). Status is colour plus mark: overdue red with "(!)", due today
// bold, waiting for a parent muted with a half-filled box, done struck through.
const TASK_SVG = (half) => `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="1.4" y="1.4" width="17.2" height="17.2" rx="3.6"/>${half ? `<path class="half" d="M10 1.4H5a3.6 3.6 0 0 0-3.6 3.6v10a3.6 3.6 0 0 0 3.6 3.6h5z"/>` : ""}<path class="tick" d="M6.2 10.4l2.5 2.5 5.1-5.6"/></svg>`;

function taskRow(t) {
  return `<div class="todo ${t.state}">
    <span class="box">${TASK_SVG(t.state === "waiting")}</span>
    <span class="what"><span class="t">${esc(t.title)}</span>${t.state === "overdue" ? `<span class="bang"> (!)</span>` : ""}</span>
    <span class="pts">${t.points ? `${esc(t.points)} ★` : ""}</span>
  </div>`;
}

// Returns whether the tile has anything to show (otherwise it hands over to its fallback).
function renderTasks(d, widgets) {
  const el = $("tasks");
  const tile = widgets.find((w) => w.type === "tasks");
  const list = d.todos;
  if (!tile || !list) { el.innerHTML = ""; return false; }
  const now = new Date();
  const { groups, total, done } = taskGroups({
    tasks: list.tasks, tomorrow: list.tomorrow, people: list.people, today: ymd(now), same: sameKid,
  });
  if (!total) { el.innerHTML = ""; return false; }
  const shape = tasksShape(tile.w);
  const kids = groups.filter((g) => !g.family).length;
  const plate = (g) => {
    const c = safeColor(g.color, "var(--text)");
    const on = c.startsWith("var(") ? "var(--panel)" : inkOn(c);
    return `<span class="tk-plate" style="--c:${esc(c)};--on:${esc(on)}">${esc(g.name)}${g.points ? `<i>${esc(g.points)} ★</i>` : ""}</span>`;
  };
  const col = (g) => {
    const { shown, more } = fitTasks(g.tasks, TASK_ROWS[shape]);
    const tm = g.tomorrow.slice(0, TASK_TOMORROW_ROWS);
    return `<div class="tk-col${g.family ? " fam" : ""}">${plate(g)}
      ${shown.map(taskRow).join("")}
      ${more ? `<div class="more">+ ${more} weitere</div>` : ""}
      ${!g.tasks.length ? `<div class="empty">Keine Aufgaben</div>` : !g.tasks.some((t) => t.state !== "done") ? `<div class="empty">Alles erledigt 🎉</div>` : ""}
      ${tm.length ? `<div class="tk-tm"><div class="sub-h">Morgen</div>${tm.map(taskRow).join("")}</div>` : ""}
    </div>`;
  };
  const cols = shape === "wide" ? groups.length : Math.max(1, shape === "square" ? kids : 1);
  el.dataset.shape = shape;
  el.innerHTML = `<div class="tk-head"><b>Aufgaben</b><span><span class="tk-date">${esc(fmt.longDate.format(now))} · </span>${done} von ${total} erledigt</span></div>
    <div class="tk-grid" style="--n:${cols}">${groups.map(col).join("")}</div>`;
  return true;
}

// ------------------------------------------------------------------ school lunch (VielfaltMenü)

const MEAL_DAYS = 2;     // delivery days shown per child
const LUNCH_OVER = 14;   // from this hour on, today's lunch is done → start with the next day

function mealRow(day) {
  const isToday = day.date === ymd(new Date());
  const ordered = day.ordered || [];
  let what;
  if (ordered.length) {
    what = ordered.map((m) => `<span class="dish">${esc(m.name)}</span>${m.side ? `<span class="side">${esc(m.side)}</span>` : ""}`).join("");
  } else if (isToday) {
    what = `<span class="dish none">nichts bestellt · mehr Frühstück einpacken 🥪</span>`;
  } else {
    what = `<span class="dish">Noch nichts bestellt!</span>`;
  }
  const cls = ["meal", isToday ? "today" : "", !ordered.length && !isToday ? "missing" : ""].join(" ");
  return `<div class="${cls}"><span class="when">${esc(relDay(day.date))}</span><span class="what">${what}</span></div>`;
}

function visibleMealDays(ch, max = MEAL_DAYS, mealDay) {
  const now = new Date(), today = ymd(now);
  let days = ch.days || [];
  if (mealDay === "tomorrow") {
    const tomorrow = ymd(addDays(now, 1));
    days = days.filter((d) => d.date >= tomorrow);
  } else {
    days = days.filter((d) => d.date > today || (d.date === today && now.getHours() < LUNCH_OVER));
  }
  return days.slice(0, max);
}

function mealRows(ch, max = MEAL_DAYS, mealDay) {
  const days = visibleMealDays(ch, max, mealDay);
  return days.length
    ? days.map(mealRow).join("")
    : ch.error ? `<p class="hint">${esc(ch.error)}</p>` : `<div class="empty">Kein Essen in Sicht</div>`;
}

// During holidays the Essen section is hidden – nothing is usually ordered.
// An actual order during the holidays is still shown.
function showMeal(day, meal, max, mealDay) {
  if (!meal) return false;
  return !onHoliday(day) || visibleMealDays(meal, max, mealDay).some((d) => (d.ordered || []).length);
}

// lunch of a child without a school card: a card of its own
function mealCard(ch, mealDay) {
  return `<div class="panel kid">
    ${kidHead(ch.name, ch.color, "Mittagessen")}
    <div class="kid-body">${mealRows(ch, MEAL_DAYS, mealDay)}</div>
  </div>`;
}


// ------------------------------------------------------------------ calendar columns

// a column shows one calendar plus any calendars merged into it via
// CALENDAR_n_COLUMN; entries of merged calendars keep their own color
function calendarColumn(cal, events, days, merged = []) {
  const tint = (e) => (e.cal === cal.id ? "" : ` style="--c:${esc(safeColor(e.color))}"`);
  const now = new Date(), today = startOfDay(now);
  let html = "";
  for (let i = 0; i < days; i++) {
    const day = addDays(today, i);
    const { allDay, timed } = eventsOn(events, day);
    if (i > 0 && !allDay.length && !timed.length) continue;
    const label = i === 0 ? "Heute" : i === 1 ? "Morgen" : fmt.weekday.format(day);
    html += `<div class="cday${i === 0 ? " today" : ""}">
      <div class="cday-h">${label}<span>${fmt.dayMonthShort.format(day)}</span></div>`;
    if (allDay.length) html += `<div class="allday">${allDay.map((e) => `<span class="chip"${tint(e)}>${esc(e.title)}</span>`).join("")}</div>`;
    for (const e of timed) {
      const past = +e.s === +e.en ? e.s < now : e.en <= now;
      const running = e.s <= now && now < e.en;
      const when = e.s >= day ? fmt.time.format(e.s) : "…";
      html += `<div class="ev${past ? " past" : ""}${running ? " now" : ""}${e.cal === cal.id ? "" : " other"}"${tint(e)}>
        <span class="when">${when}</span>
        <span><div class="what">${esc(e.title)}</div>${e.location ? `<div class="where">${esc(e.location)}</div>` : ""}</span>
      </div>`;
    }
    if (i === 0 && !allDay.length && !timed.length) html += `<div class="empty">Nichts geplant</div>`;
    html += `</div>`;
  }
  return `<div class="calcol" style="--c:${esc(safeColor(cal.color))}">
    <div class="head"><span class="dot"></span><span class="name">${esc(cal.name)}</span>${merged.map((m) =>
      `<span class="also" style="--c:${esc(safeColor(m.color))}"><span class="dot"></span>${esc(m.name)}</span>`).join("")}</div>
    ${html}
  </div>`;
}

function renderCalendars(d) {
  const all = d.calendar?.calendars || [];
  const cols = all.filter((c) => c.panel !== "school" && !(c.into >= 0));
  const events = d.calendar?.events || [];
  $("calendars").innerHTML = cols.length
    ? cols.map((c) => {
        const merged = all.filter((m) => m.into === c.id);
        const ids = new Set([c.id, ...merged.map((m) => m.id)]);
        return calendarColumn(c, events.filter((e) => ids.has(e.cal)), d.days || 7, merged);
      }).join("")
    : d.calendar?.central
      ? `<div class="calcol"><h2>Kalender</h2><p class="hint">Im zentralen Convex-Kalender ist noch keine Quelle aktiv. Lege sie mit <code>calendarSources.save</code> an (<code>urlEnvKey</code> z. B. <code>CALENDAR_1_URL</code>, Adresse als Convex-Umgebungsvariable) und schalte sie mit <code>calendarSources.activate</code> auf <code>convex</code>.</p></div>`
      : `<div class="calcol"><h2>Kalender</h2><p class="hint">Setze <code>CALENDAR_1_URL</code> auf die „Privatadresse im iCal-Format“ aus Google Kalender.</p></div>`;
}

// ------------------------------------------------------------------ scenes (time of day)

// The server resolves the scene (feed schedule, preview, or ?scene=
// override) and sends it with the tile layout on every poll. Widget
// placement is pure (see layout.js); this file only applies it to the DOM.

const urlScene = new URLSearchParams(location.search).get("scene");

function currentScene(d) {
  return { id: "day", kind: "layout", ...(d?.scene || {}) };
}

function sceneWidgets(d) {
  return d?.layout?.widgets || [];
}

function widgetProp(widgets, type, key) {
  const w = (widgets || []).find((w) => w.type === type);
  return w?.props?.[key];
}

// Applies the layout: night mode, clock width, tile positions, fallback
// swaps for empty widgets. has: {type: bool} content flags. Returns the
// visible widget types (for the slideshow).
function applyScene(sc, widgets, has) {
  const night = sc.kind === "night";
  document.documentElement.dataset.palette = sc.palette === "board" ? "board" : "paper";
  document.body.classList.toggle("scene-night", night);
  $("board").classList.toggle("wide-top", widgetProp(widgets, "clock", "wide") === true && !night);
  const { placements, hidden, unknown } = resolveLayout(widgets, has);
  for (const p of placements) {
    const el = $(EL[p.type]);
    el.hidden = false;
    el.style.gridColumn = `${p.x + 1} / span ${p.w}`;
    el.style.gridRow = `${p.y + 1} / span ${p.h}`;
    el.toggleAttribute("data-narrow", p.narrow);
    el.toggleAttribute("data-flat", p.flat);
  }
  for (const type of hidden) $(EL[type]).hidden = true;
  warnUnknownTypes(unknown);
  return new Set(placements.map((p) => p.type));
}

let warnedTypes = "";
function warnUnknownTypes(unknown) {
  const key = [...unknown].sort().join(",");
  if (!key) {
    warnedTypes = "";
  } else if (key !== warnedTypes) {
    warnedTypes = key;
    console.warn("unknown widget types:", key);
  }
}

// ------------------------------------------------------------------ AI card (briefing / outlook)

// The server writes it with Gemini from facts it worked out itself (see
// internal/briefing): morning = today, evening = tomorrow. Items in the
// evening come in two groups: what to get ready tonight, what's up tomorrow.
const BRIEF_ICONS = {
  schule: "🎒", frei: "🎉", ausfall: "⏰", test: "📝", hausaufgabe: "📚", termin: "📅", fahrt: "🚗",
  essen: "🍽️", brotbox: "🥪", muell: "🗑️", regen: "☔", kalt: "🧣", warm: "☀️", schnee: "⛄",
  sport: "👟", todo: "✅", geburtstag: "🎂", hinweis: "💡",
};

// the briefing that belongs to this layout, or null: the briefing widget's
// kind ("today"/"tomorrow") selects the server card ("morning"/"evening")
function sceneBriefing(d, widgets) {
  const kind = widgetProp(widgets, "briefing", "kind");
  if (!kind) return null;
  const b = d?.briefing;
  if (!b) return null;
  const wantKind = kind === "tomorrow" ? "evening" : "morning";
  if (b.kind !== wantKind) return null;
  const want = wantKind === "evening" ? ymd(addDays(new Date(), 1)) : ymd(new Date());
  return b.date === want ? b : null;
}

function briefRow(it) {
  const who = it.who && it.who.toLowerCase() !== "familie"
    ? `<span class="who" style="--c:${esc(safeColor(it.color, "var(--muted)"))}">${esc(it.who)}</span>` : "";
  return `<div class="bi"><span class="bi-ic">${BRIEF_ICONS[it.icon] || "💡"}</span><span class="bi-t">${who}${esc(it.text)}</span></div>`;
}

function renderBriefing(b) {
  const el = $("briefing");
  if (!b) { el.innerHTML = ""; return; }
  const items = b.items || [];
  const evening = b.kind === "evening";
  const tonight = items.filter((it) => it.section === "tonight");
  const day = items.filter((it) => it.section !== "tonight");
  const meta = b.ai ? `KI · ${fmt.time.format(new Date(b.createdAt))}` : "automatisch";
  let body;
  if (!items.length) body = `<div class="empty">Nichts Besonderes – ein entspannter Tag ✨</div>`;
  else if (evening && tonight.length) {
    body = `<div class="sub-h">Heute Abend noch</div>${tonight.map(briefRow).join("")}`
      + (day.length ? `<div class="sub-h">Morgen</div>${day.map(briefRow).join("")}` : "");
  } else body = day.map(briefRow).join("");
  el.className = "panel briefing fade" + (b.ai ? " ai" : "");
  el.innerHTML = `
    <div class="head"><span class="spark">✦</span><span class="name">${evening ? "Morgen im Blick" : "Heute im Blick"}</span><span class="meta">${esc(meta)}</span></div>
    ${b.headline ? `<div class="brief-headline">${esc(b.headline)}</div>` : ""}
    <div class="brief-items">${body}</div>`;
}

// ------------------------------------------------------------------ news (Google News & co.)

// Headlines without links (no touch): region first, then Germany. Groups
// share the card; one that doesn't fit fades out at its bottom edge.
function newsAge(iso, now = new Date()) {
  if (!iso || iso.startsWith("0001")) return "";
  const t = new Date(iso), min = Math.round((now - t) / 60_000);
  if (min < 1) return "gerade eben";
  if (min < 60) return `vor ${min} min`;
  if (min < 6 * 60) return `vor ${Math.round(min / 60)} Std`;
  if (startOfDay(t).getTime() === startOfDay(now).getTime()) return fmt.time.format(t);
  if (startOfDay(t).getTime() === addDays(startOfDay(now), -1).getTime()) return "gestern";
  return fmt.wdShort.format(t);
}

function renderNews(n) {
  const el = $("news");
  if (!n) {
    el.innerHTML = `<div class="head"><span class="dot" style="--c:var(--danger)"></span><span class="name">News</span></div><p class="hint">Setze <code>NEWS_LOCAL</code>, z. B. <code>Crimmitschau,Landkreis Zwickau</code>.</p>`;
    return false;
  }
  const groups = (n.groups || []).filter((g) => g.items?.length);
  el.innerHTML = groups.length
    ? groups.map((g, i) => `<div class="news-group">
        <div class="head"><span class="dot" style="--c:${i ? "var(--muted)" : "var(--danger)"}"></span><span class="name">${esc(g.name)}</span></div>
        ${g.items.map((it) => `<div class="headline"><div class="t">${esc(it.title)}</div>
          <div class="src">${[esc(it.source), newsAge(it.published)].filter(Boolean).join(" · ")}</div></div>`).join("")}
      </div>`).join("")
    : `<div class="head"><span class="dot" style="--c:var(--danger)"></span><span class="name">News</span></div><p class="hint">${esc(n.error || "Noch keine Schlagzeilen.")}</p>`;
  if (!el.hidden) for (const g of el.querySelectorAll(".news-group")) g.classList.toggle("cut", g.scrollHeight > g.clientHeight + 2);
  return true;
}

// ------------------------------------------------------------------ weather hints

// plain-language hints for the time kids are out (hourly forecast when it
// covers the window, otherwise the daily forecast)
function weatherHints(w, dateStr, fromH, toH) {
  if (!w?.daily) return [];
  const hours = (w.hourly || []).filter((h) => {
    const t = new Date(h.time);
    return ymd(t) === dateStr && t.getHours() >= fromH && t.getHours() < toH;
  });
  const day = w.daily.find((x) => x.date === dateStr);
  if (!hours.length && !day) return [];
  const rain = hours.length ? Math.max(...hours.map((h) => h.precipProb)) : day.precipProb;
  const tmin = hours.length ? Math.min(...hours.map((h) => h.temp)) : day.min;
  const tmax = hours.length ? Math.max(...hours.map((h) => h.temp)) : day.max;
  const icons = hours.length ? hours.map((h) => h.icon) : [day.icon];

  const out = [];
  if (icons.some((i) => i === "snow" || i === "sleet")) out.push(["⛄", "Winterstiefel an", "Schnee möglich"]);
  if (rain >= 50) out.push(["☔", "Regenjacke mitnehmen", `bis ${rain} % Regen`]);
  else if (rain >= 30) out.push(["🌂", "Schirm einpacken", `${rain} % Regen`]);
  if (tmin <= 2) out.push(["🧤", "Mütze & Handschuhe", `nur ${round(tmin)}°`]);
  else if (tmin <= 10) out.push(["🧥", "Warme Jacke", `${round(tmin)}°`]);
  if (tmax >= 26) out.push(["🧴", "Sonnencreme & Trinkflasche", `bis ${round(tmax)}°`]);
  if (!out.length) out.push(["👍", "Wetter passt", `${round(tmin)}–${round(tmax)}°`]);
  return out;
}

// ------------------------------------------------------------------ to-dos (family app)

// Today's to-dos that belong to a child, shown in that child's card
// (afternoon): open (overdue first), then ticked off but not yet confirmed
// by a parent (⏳), then done – with the task's points.

const CHECK_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="1.4" y="1.4" width="17.2" height="17.2" rx="3.6"/><path class="tick" d="M6.2 10.4l2.5 2.5 5.1-5.6"/></svg>`;

function todoRow(t) {
  const diff = t.deadline ? dayDiff(t.deadline) : null;
  const due = diff === null ? "" : diff < 0 ? ` <em class="st off">überfällig</em>`
    : diff === 0 ? ` <em class="st off">heute fällig</em>`
    : diff === 1 ? ` <em class="st sub">morgen fällig</em>` : "";
  const waiting = t.pending && !t.done ? `<span class="soft">, wartet auf Bestätigung</span>` : "";
  return `<div class="todo${t.done ? " done" : ""}${t.pending ? " pending" : ""}">
    <span class="box">${CHECK_SVG}</span>
    <span class="what"><span class="t">${esc(t.title)}</span>${waiting}${t.done || t.pending ? "" : due}</span>
    <span class="pts">${t.points ? `${esc(t.points)} ★` : ""}</span>
  </div>`;
}

// A to-do belongs to a child when the family app assigns it to them or its
// title starts with the child's name ("Lukas: Zimmer aufräumen" – the prefix
// is dropped in the child's card). Returns the task as shown there, or null.
const TODO_PREFIX = /^\s*([^:]{1,40}):\s*(\S.*)$/;

function todoFor(t, kid) {
  if (t.who) return sameKid(t.who, kid) ? t : null;
  const m = TODO_PREFIX.exec(t.title || "");
  if (m && sameKid(m[1], kid)) return { ...t, title: m[2] };
  return null;
}

const MAX_KID_TODOS = 4;
const KID_DONE_SHOWN = 2;

function kidTodoRows(tasks) {
  const open = tasks.filter((t) => !t.done && !t.pending), done = tasks.filter((t) => t.done || t.pending);
  const shownOpen = open.slice(0, MAX_KID_TODOS);
  const shownDone = done.slice(0, Math.max(0, Math.min(KID_DONE_SHOWN, MAX_KID_TODOS + 1 - shownOpen.length)));
  return shownOpen.map(todoRow).join("")
    + (open.length > shownOpen.length ? `<div class="more">+ ${open.length - shownOpen.length} weitere</div>` : "")
    + (!open.length ? `<div class="empty">Alles erledigt 🎉</div>` : "")
    + shownDone.map(todoRow).join("");
}

// ------------------------------------------------------------------ photo slideshow

// Two stacked <img>s: the next photo loads into the hidden one and fades in
// once it's decoded, so there's never a half-loaded frame on the wall.
const slideshow = {
  list: [], order: [], pos: 0, key: "", interval: 45, shuffle: true, timer: null, front: 0,

  set(snap) {
    const items = snap?.items || [];
    const key = items.map((i) => i.path + "@" + i.v).join("|");
    const interval = Math.max(5, snap?.interval || 45);
    if (key === this.key && interval === this.interval) return;
    const restart = this.timer && (interval !== this.interval || !items.length);
    Object.assign(this, { list: items, key, interval, shuffle: snap?.shuffle !== false, order: [], pos: 0 });
    if (restart) { this.stop(); if (items.length) this.start(); }
  },
  has() { return this.list.length > 0; },

  start() {
    if (this.timer || !this.list.length) return;
    this.next();
    this.timer = setInterval(() => this.next(), this.interval * 1000);
  },
  stop() {
    clearInterval(this.timer);
    this.timer = null;
  },

  pick() {
    if (this.pos >= this.order.length) {
      const last = this.order[this.order.length - 1];
      this.order = this.list.map((_, i) => i);
      if (this.shuffle) {
        for (let i = this.order.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
        }
        if (this.order.length > 1 && this.order[0] === last) this.order.push(this.order.shift()); // no repeat across rounds
      }
      this.pos = 0;
    }
    return this.list[this.order[this.pos++]];
  },

  next() {
    const p = this.pick();
    if (!p) return;
    const imgs = $("photo-frame").querySelectorAll("img");
    const back = imgs[1 - this.front];
    const url = "photos/" + p.path.split("/").map(encodeURIComponent).join("/") + "?v=" + p.v;
    back.onload = () => {
      back.classList.add("show");
      imgs[this.front].classList.remove("show");
      this.front = 1 - this.front;
    };
    back.onerror = () => console.warn("photo failed", p.path);
    back.src = url;
  },
};

// ------------------------------------------------------------------ status

// Uptime Kuma (UPTIME_URL): calm while everything runs, loud when not.
// Returns { html, alert } – alert makes the whole footer red and bigger.
function uptimeFooter(u, now = new Date()) {
  if (!u) return { html: "", alert: false };
  const mons = u.monitors || [];
  if (!mons.length) return { html: u.error ? `<span class="err">● Uptime Kuma: ${esc(u.error)}</span>` : "", alert: false };

  const since = (iso) => {
    if (!iso) return "";
    const t = new Date(iso);
    const min = Math.max(1, Math.round((now - t) / 60_000));
    if (min < 60) return ` seit ${min} min`;
    if (startOfDay(t).getTime() === startOfDay(now).getTime()) return ` seit ${fmt.time.format(t)} Uhr`;
    return ` seit ${fmt.wdShort.format(t)} ${fmt.time.format(t)}`;
  };
  // every monitor of the status page on its own, in the page's order – a
  // new monitor added to the Kuma status page shows up here by itself
  const svc = mons.map((m) => {
    const name = esc(m.name);
    switch (m.state) {
      case "up":          return `<span class="k-ok">🟢 ${name}</span>`;
      case "down":        return `<span class="k-down">🔴 ${name} ausgefallen${since(m.since)}</span>`;
      case "pending":     return `<span class="k-pending">🟡 ${name} hakt${since(m.since)}</span>`;
      case "maintenance": return `<span class="k-maint">🔧 ${name} Wartung</span>`;
      default:            return `<span class="k-unknown">⚪ ${name}</span>`;
    }
  });
  const parts = [`<span class="svc">${svc.join(`<span class="sep">/</span>`)}</span>`];
  const alert = mons.some((m) => m.state === "down");
  for (const m of mons) {
    if (m.certDays == null || m.certDays > (u.certWarn ?? 14)) continue;
    const txt = m.certDays < 0 ? "abgelaufen" : m.certDays === 0 ? "läuft heute ab" : m.certDays === 1 ? "noch 1 Tag" : `noch ${m.certDays} Tage`;
    parts.push(`<span class="k-pending">🔒 Zertifikat ${esc(m.name)}: ${txt}</span>`);
  }
  if (u.incident) parts.push(`<span class="k-pending">📢 ${esc(u.incident)}</span>`);
  if (u.error) parts.push(`<span class="err">Uptime Kuma: Stand ${fmt.time.format(new Date(u.updatedAt))}</span>`);
  return { html: `<span class="kuma">${parts.join("")}</span>`, alert };
}

function renderStatus() {
  const d = state.data;
  const parts = [];
  const kuma = uptimeFooter(d?.uptime);
  if (kuma.html) parts.push(kuma.html);
  document.body.classList.toggle("status-alert", kuma.alert);
  if (state.error) parts.push(`<span class="off">● Server nicht erreichbar</span>`);
  if (d) {
    for (const [name, err] of Object.entries(d.calendar?.errors || {})) parts.push(`<span class="err">${esc(name)}: ${esc(err)}</span>`);
    // central mode: concise German status per unavailable/stale source;
    // numeric indexes stay layout references only and are never shown
    if (d.calendar?.central) {
      for (const c of d.calendar.calendars || []) {
        const st = c.status || {};
        const detail = st.error ? ` – ${esc(String(st.error).slice(0, 60))}` : "";
        if (st.freshness === "neverLoaded") parts.push(`<span class="err">Kalender ${esc(c.name)}: noch nicht geladen${detail}</span>`);
        else if (st.freshness === "stale") parts.push(`<span class="err">Kalender ${esc(c.name)}: veraltet${detail}</span>`);
      }
    }
    if (d.weather?.error) parts.push(`<span class="err">Wetter: ${esc(d.weather.error)}</span>`);
    if (d.school?.error && d.school.students?.length) parts.push(`<span class="err">Schule: ${esc(d.school.error)}</span>`);
    if (d.shopping?.error && d.shopping.items?.length) parts.push(`<span class="err">Bring!: ${esc(d.shopping.error)}</span>`);
    for (const c of d.meals?.children || []) if (c.error && c.days?.length) parts.push(`<span class="err">Essen ${esc(c.name)}: ${esc(c.error)}</span>`);
    if (d.todos?.error && d.todos.tasks?.length) parts.push(`<span class="err">Familienapp: ${esc(d.todos.error)}</span>`);
    if (d.news?.error && d.news.groups?.some((g) => g.items?.length)) parts.push(`<span class="err">News: ${esc(d.news.error)}</span>`);
    for (const w of d.warnings || []) parts.push(`<span class="err">⚙️ ${esc(w)}</span>`);
    if (d.briefing?.error) parts.push(`<span class="err">KI: ${esc(d.briefing.error.slice(0, 80))}</span>`);
  }
  if (d) {
    const sc = currentScene(d);
    if (sc.forced) parts.push(`<span class="err">Szene fest: ${esc(sc.name || sc.id)}</span>`);
    else if (sc.preview) parts.push(`<span class="err">Vorschau: ${esc(sc.name || sc.id)}</span>`);
  }
  if (state.lastOk) parts.push(`<span>aktualisiert ${fmt.time.format(new Date(state.lastOk))}</span>`);
  $("status").innerHTML = parts.join("");
}

// ------------------------------------------------------------------ loop

async function refresh() {
  try {
    // ?scene=… also asks the server for that scene's AI card (made on request)
    const res = await fetch("api/dashboard" + (urlScene ? "?scene=" + encodeURIComponent(urlScene) : ""), { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    if (state.version && data.version !== state.version) {
      location.reload(); // new container version → load new frontend
      return;
    }
    state = { data, version: data.version, lastOk: Date.now(), error: null };
  } catch (e) {
    state.error = e;
  }
  render();
}

// Light scene poll: layout changes apply without waiting for the dashboard.
async function refreshScene() {
  try {
    const res = await fetch("api/scene" + (urlScene ? "?scene=" + encodeURIComponent(urlScene) : ""), { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const payload = await res.json();
    const cur = state.data;
    if (!cur || !payload?.scene) return;
    if (scenePayloadChanged(cur, payload)) {
      const briefingChanged = briefingKind(cur.layout?.widgets) !== briefingKind(payload.layout?.widgets);
      cur.scene = payload.scene;
      cur.layout = payload.layout;
      render();
      // The light response carries no card: fetch the full dashboard when
      // the layout needs a different briefing, or the tile stays hidden.
      if (briefingChanged) refresh();
    }
  } catch (e) { /* keep last state; the dashboard poll retries */ }
}

// Runs one tile renderer; a throw is logged and the tile counts as empty
// (fallback), so a single broken tile cannot blank the wall.
function safely(name, fn, fallback) {
  try { return fn(); } catch (e) { console.error(`render ${name}:`, e); return fallback; }
}

function render() {
  const d = state.data;
  if (d) {
    const sc = safely("scene", () => currentScene(d), { id: "day", kind: "layout" });
    const widgets = safely("widgets", () => sceneWidgets(d), []);
    const school = widgets.find((w) => w.type === "school");
    const brief = safely("briefing", () => { const b = sceneBriefing(d, widgets); renderBriefing(b); return b; }, null);
    safely("photos", () => slideshow.set(d.photos));
    const hasDayband = safely("dayband", () => renderDayband(d), false);
    const hasWeek = safely("week", () => renderWeek(d), false);
    const hasTasks = safely("tasks", () => renderTasks(d, widgets), false);
    const hasSchool = safely("school", () => renderSchoolRow(d, school?.props?.mode || "full", school?.props?.mealDay), false);
    const hasNews = safely("news", () => renderNews(d.news), false);
    const hasPhotos = safely("photos", () => slideshow.has(), false);
    // An empty list only counts as empty when the tile has a fallback to hand
    // its place to; without one it keeps showing "Nichts zu kaufen".
    const shoppingFallback = widgets.some((w) => w.type === "shopping" && w.fallback);
    const list = d.shopping;
    const hasShopping = !shoppingFallback || !list || (list.items || []).length > 0 || !!list.error;
    const visible = safely("scene", () => applyScene(sc, widgets, {
      briefing: !!brief, school: hasSchool, dayband: hasDayband, week: hasWeek, tasks: hasTasks, news: hasNews, photos: hasPhotos,
      clock: true, shopping: hasShopping, calendars: true,
    }), new Set());
    safely("photos", () => (visible.has("photos") && hasPhotos ? slideshow.start() : slideshow.stop()));
    safely("weather", () => {
      const hints = widgetProp(widgets, "clock", "hints") === true && sc.schoolDay !== false
        ? weatherHints(d.weather, ymd(new Date()), 7, 16).filter(([ic]) => ic !== "👍") : [];
      renderWeather(d.weather, hints);
    });
    safely("weather background", () => renderWeatherBg(d, widgetProp(widgets, "clock", "photo") !== false));
    safely("night", () => renderNight(d));
    safely("waste", () => renderWaste(d.waste));
    safely("shopping", () => renderShopping(d.shopping));
    safely("calendars", () => renderCalendars(d));
  }
  renderStatus();
}

tickClock();
setInterval(tickClock, 1000);
refresh();
setInterval(refresh, POLL_MS);
setInterval(refreshScene, SCENE_POLL_MS);
// Re-render every minute on the minute so "jetzt"/past markers stay correct.
setTimeout(() => { render(); setInterval(render, 60_000); }, (60 - new Date().getSeconds()) * 1000);
