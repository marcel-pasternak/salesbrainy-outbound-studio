import { forecast, solve } from "./engine.js";
export const baseline = {
  reps: 5,
  calls: 50,
  days: 20,
  connect: 8,
  book: 15,
  show: 80,
  qualify: 50,
  win: 25,
  deal: 10000,
};
export const money = (n: number) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

const app: string = "outbound";
const out = app === "outbound",
  cap = app === "capacity";
const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const num = (x: number) =>
  x.toLocaleString("en-US", { maximumFractionDigits: 2 });
const usd = (x: number) => money(x);
const short = (x: number) =>
  "$" +
  x.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 });
const pct = (x: number | null) => (x === null ? "N/A" : num(x) + "%");
const ratio = (x: number, y: number) => (y ? (x / y) * 100 : null);
const add = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const series = Array.from({ length: 12 }, (_, i) => i);
const start = {
  ...baseline,
  hires: 1,
  ramp: 3,
  lag: 2,
  cost: 6200,
  target: 1400000,
};
type Params = typeof start;
type Field = [string, string, number, number?];
type Data = Record<string, number>;
type Plan = { name: string; data: Data };
const funnel = [
  "Calls",
  "Connections",
  "Bookings",
  "Held meetings",
  "Opportunities",
  "Wins",
];
const groups: [string, Field[]][] = [
  [
    "Team & activity",
    [
      ["reps", "Starting reps", 10000],
      ["hires", "Hires per month", 1000],
      ["ramp", "Months to ramp", 24],
      ["cost", "Monthly cost per rep ($)", 1000000, 0.01],
      ["calls", "Daily calls per rep", 2000],
      ["days", "Calling days per month", 31],
    ],
  ],
  [
    "Conversions",
    [
      ["connect", "Calls connected (%)", 100, 0.01],
      ["book", "Connections booked (%)", 100, 0.01],
      ["show", "Bookings held (%)", 100, 0.01],
      ["qualify", "Held meetings qualified (%)", 100, 0.01],
      ["win", "Opportunities won (%)", 100, 0.01],
    ],
  ],
  [
    "Deal economics",
    [
      ["deal", "Average deal ($)", 100000000, 0.01],
      ["lag", "Months to close", 36],
      ["target", "12-month revenue goal ($)", 1e12, 0.01],
    ],
  ],
];
const fields = groups.flatMap((g) => g[1]);
const examples: Plan[] = [
  { name: "Growth plan", data: { ...start } },
  { name: "Flat headcount", data: { ...start, hires: 0 } },
  {
    name: "Conversion focus",
    data: { ...start, hires: 0, connect: 11, book: 19, cost: 6800 },
  },
];
const valid = (d: Data) =>
  fields.every(
    ([k, , max, step]) =>
      Number.isFinite(d[k]) &&
      d[k] >= 0 &&
      d[k] <= max &&
      (step || Number.isInteger(d[k])),
  ) &&
  (out ||
    cap ||
    [0, 1].every((i) =>
      funnel.every((_, j) => !j || d[i + "s" + j] <= d[i + "s" + (j - 1)]),
    ));
const key = "salesbrainy.v2." + app;
let plans = structuredClone(examples),
  active = 0,
  compare = 1,
  metric = "revenue",
  month = 11;
let available = true;
try {
  const saved = JSON.parse(localStorage.getItem(key) || "null");
  if (
    Array.isArray(saved?.plans) &&
    saved.plans.length &&
    saved.plans.every((p: Plan) => typeof p.name === "string" && valid(p.data))
  ) {
    plans = saved.plans;
    if (Number.isInteger(saved.active) && plans[saved.active])
      active = saved.active;
  }
} catch {
  available = false;
}
const save = () => {
  try {
    localStorage.setItem(key, JSON.stringify({ plans, active }));
    available = true;
  } catch {
    available = false;
  }
  $("storage").textContent = available
    ? "Saved on this browser"
    : "Session only · storage unavailable";
};
$("storage").textContent = available
  ? "Local workspace"
  : "Session only · storage unavailable";
const tabs = [
  "Overview",
  out ? "Assumptions" : cap ? "Hiring plan" : "Cohort inputs",
  out ? "Monthly forecast" : cap ? "Monthly capacity" : "Stage analysis",
  ...(out ? ["Compare", "Target planner"] : []),
  "My plans",
];
const slug = (s: string) => s.toLowerCase().replaceAll(" ", "-");
let page = 0;
function go(i: number) {
  location.hash = slug(tabs[i]);
}
const btn = (action: string, text: string, primary = false) =>
  `<button type="button" data-do="${action}" class="${primary ? "primary" : ""}">${text}</button>`;
const card = (label: string, value: string, note: string) =>
  `<div class="card"><small>${label}</small><strong>${value}</strong><small>${note}</small></div>`;
const track = (v: number) =>
  `<div class="track"><i style="width:${Math.min(100, Math.max(0, v))}%"></i></div>`;
const row = (a: string, b: string) =>
  `<div class="row"><span>${a}</span><b>${b}</b></div>`;
const table = (heads: string[], rows: string[][]) =>
  `<div class="scroll"><table><thead><tr>${heads.map((x) => "<th>" + x + "</th>").join("")}</tr></thead><tbody>${rows.map((r) => "<tr>" + r.map((x) => "<td>" + x + "</td>").join("") + "</tr>").join("")}</tbody></table></div>`;
const opts = (selected: number, skip = -1) =>
  plans
    .map((p, i) =>
      i === skip
        ? ""
        : `<option value="${i}" ${i === selected ? "selected" : ""}>${esc(p.name)}</option>`,
    )
    .join("");
const panel = (title: string, body: string) =>
  `<section><h2>${title}</h2>${body}</section>`;
function chart(
  a: number[],
  b: number[],
  names: string[],
  format: (x: number) => string,
) {
  const max = Math.max(...a, ...b, 1);
  return `<div class="legend">${names.map((n, i) => '<span><i style="background:' + (i ? "var(--secondary)" : "var(--accent)") + '"></i>' + n + "</span>").join("")}</div>
 <div class="plot"><div class="axis">${[1, 0.75, 0.5, 0.25, 0].map((f) => "<span>" + format(f * max) + "</span>").join("")}</div><div class="bars">${series.map((i) => `<button class="bar ${i === month ? "current" : ""}" data-do="month:${i}" aria-label="Month ${i + 1}, ${format(a[i])}, ${format(b[i])}"><i style="background:var(--accent);height:${(a[i] / max) * 100}%"></i><i style="background:var(--secondary);height:${(b[i] / max) * 100}%"></i><span>${i + 1}</span></button>`).join("")}</div></div>
 <div class="callout">Month ${month + 1} · ${names[0]} <b>${format(a[month])}</b> · ${names[1]} <b>${format(b[month])}</b></div>`;
}
const totals = (p: Data) => {
  const m = forecast(p as Params);
  const sum = (k: keyof (typeof m)[number]) => add(m.map((x) => x[k]));
  return {
    m,
    sum,
    revenue: sum("revenue"),
    pipeline: sum("pipeline"),
    cost: sum("spend"),
    meetings: sum("held"),
  };
};
function outbound(d: Data) {
  const { m, sum, revenue, pipeline, cost, meetings } = totals(d);
  const { gap, attainment, requiredReps } = solve(d as Params);
  const target = `<div class="big">${pct(attainment)}</div>${track(attainment ?? 0)}${row("Annual target", usd(d.target))}
 <div class="callout">${d.target === 0 ? "Set a positive revenue target to calculate staffing requirements." : (Math.abs(gap) < 0.005 ? "On target." : usd(Math.abs(gap)) + (gap > 0 ? " below target." : " above target.")) + (requiredReps === null ? " The current assumptions cannot produce a feasible staffing plan." : " Start with <b>" + num(requiredReps) + " fully ramped " + (requiredReps === 1 ? "rep" : "reps") + "</b> and add " + d.hires + " " + (d.hires === 1 ? "hire" : "hires") + " each month to reach the goal.")}</div>`;
  if (page === 2)
    return panel(
      "12-month forecast",
      table(
        [
          "Month",
          "Reps",
          "Productive FTE",
          "Calls",
          "Connected",
          "Booked",
          "Held",
          "Opps",
          "Pipeline",
          "Revenue",
          "Spend",
        ],
        m.map((x) => [
          "M" + x.month,
          ...[
            x.headcount,
            x.productive,
            x.dials,
            x.connections,
            x.booked,
            x.held,
            x.opportunities,
          ].map(num),
          usd(x.pipeline),
          usd(x.revenue),
          usd(x.spend),
        ]),
      ),
    );
  if (page === 3) {
    if (plans.length < 2)
      return panel(
        "Compare two plans",
        "<p>Duplicate this plan and edit one assumption to see its impact.</p>" +
          btn("duplicate", "Duplicate plan"),
      );
    const other = totals(plans[compare].data);
    const items: [string, number, number, (x: number) => string][] = [
      ["Revenue", revenue, other.revenue, usd],
      ["Pipeline", pipeline, other.pipeline, usd],
      ["Held meetings", meetings, other.meetings, num],
      ["Team cost", cost, other.cost, usd],
      ["Ending reps", m[11].headcount, other.m[11].headcount, num],
    ];
    return (
      panel(
        "Plan comparison",
        `<label class="fields">Compare against<select id="compare">${opts(compare, active)}</select></label>` +
          chart(
            m.map((x) => x.revenue),
            other.m.map((x) => x.revenue),
            ["Selected plan", "Comparison"],
            short,
          ) +
          table(
            [
              "Annual metric",
              esc(plans[active].name),
              esc(plans[compare].name),
              "Selected minus comparison",
            ],
            items.map(([l, a, b, f]) => [l, f(a), f(b), f(a - b)]),
          ),
      ) +
      panel(
        "Different assumptions",
        table(
          ["Input", "Selected", "Comparison"],
          fields
            .filter(([k]) => d[k] !== plans[compare].data[k])
            .map(([k, l]) => [l, num(d[k]), num(plans[compare].data[k])]),
        ),
      )
    );
  }
  if (page === 4)
    return (
      '<div class="grid">' +
      panel("Revenue target", target) +
      panel(
        "Test a different goal",
        `<form id="goal"><label class="fields">Annual revenue ($)<input name="goal" type="number" required min="0" max="1000000000000" step=".01" value="${d.target}"/></label><button class="primary">Update target</button></form><p>Hiring schedule and conversion rates stay fixed. New hires ramp linearly. Revenue from existing pipeline is excluded.</p>${requiredReps !== null && requiredReps <= 10000 ? btn("solve", "Create a plan with " + requiredReps + " starting reps") : ""}`,
      ) +
      "</div>"
    );
  const seriesA =
    metric === "revenue"
      ? m.map((x) => x.revenue)
      : metric === "pipeline"
        ? m.map((x) => x.pipeline)
        : m.map((x) => x.booked);
  const seriesB =
    metric === "revenue"
      ? m.map((x) => x.spend)
      : metric === "pipeline"
        ? m.map((x) => x.revenue)
        : m.map((x) => x.held);
  const names =
    metric === "revenue"
      ? ["Revenue", "Team cost"]
      : metric === "pipeline"
        ? ["Pipeline", "Revenue"]
        : ["Booked", "Held"];
  const funnelNums = [
    sum("dials"),
    sum("connections"),
    sum("booked"),
    meetings,
    sum("opportunities"),
  ];
  return `<div class="cards">${card("Expected revenue", short(revenue), "Closed within 12 months")}${card("Pipeline created", short(pipeline), num(sum("opportunities")) + " opportunities")}${card("Meetings held", num(meetings), num(sum("booked")) + " booked")}${card("Team cost", short(cost), m[11].headcount + " reps by month 12")}</div>
 <div class="split"><section><div class="row"><h2>Monthly outlook</h2><select id="metric" aria-label="Chart metric">${["revenue", "pipeline", "meetings"].map((k) => '<option value="' + k + '" ' + (metric === k ? "selected" : "") + ">" + k[0].toUpperCase() + k.slice(1) + "</option>").join("")}</select></div>
 ${chart(seriesA, seriesB, names, metric === "meetings" ? num : short)}</section>${panel("Target attainment", target + "<br>" + btn("tab:4", "Plan from target"))}</div>
 <div class="grid">${panel("Annual funnel", funnelNums.map((v, i) => '<div class="progress">' + row(funnel[i], num(v)) + track(i ? (ratio(v, funnelNums[i - 1]) ?? 0) : 100) + "<small>" + (i ? pct(ratio(v, funnelNums[i - 1])) + " of " + funnel[i - 1].toLowerCase() : "Total activity") + "</small></div>").join(""))}
 ${panel(
   "Operating assumptions",
   fields
     .filter(([k]) =>
       ["reps", "hires", "ramp", "lag", "deal", "win"].includes(k),
     )
     .map(([k, l]) => '<div class="progress">' + row(l, num(d[k])) + "</div>")
     .join("") +
     btn("tab:1", "Edit assumptions") +
     "<p>Each monthly cohort ramps linearly. Revenue follows pipeline by the closing delay. Capacity Planner uses expected monthly revenue per fully ramped rep as quota, before closing delays.</p>",
 )}</div>`;
}
function editor(d: Data) {
  return (
    '<form id="edit"><div class="grid">' +
    groups
      .map(([name, items]) =>
        panel(
          name,
          '<div class="fields">' +
            items
              .map(
                ([k, label, max, step]) =>
                  `<label>${label}<input type="number" required name="${k}" min="0" max="${max}" step="${step || 1}" value="${d[k]}"/></label>`,
              )
              .join("") +
            "</div>",
        ),
      )
      .join("") +
    '</div><section class="row"><p id="error" role="alert">' +
    (out
      ? "New hires start each month. Only closed revenue within 12 months counts."
      : cap
        ? "Starting reps are fully ramped. Enter new hires for each month."
        : "Use counts for two cohorts at the same age. Each stage must be at most the preceding count.") +
    '</p><button class="primary">Save and view overview</button></section></form>'
  );
}
function render() {
  $("space").classList.remove("enter");
  const p = plans[active],
    d = p.data;
  if (compare === active || !plans[compare]) compare = active === 0 ? 1 : 0;
  $("nav").innerHTML = tabs
    .map(
      (t, i) =>
        `<a href="#${slug(t)}" class="${i === page ? "active" : ""}" ${i === page ? 'aria-current="page"' : ""}>${t}</a>`,
    )
    .join("");
  const last = page === tabs.length - 1;
  const library = () =>
    panel(
      "Saved on this browser",
      table(
        ["Plan", out ? "Revenue" : cap ? "Ending reps" : "Wins", "Actions"],
        plans.map((v, i) => [
          esc(v.name),
          usd(totals(v.data).revenue),
          btn("open:" + i, i === active ? "Open current" : "Open") +
            " " +
            btn("rename:" + i, "Rename") +
            (plans.length > 1 ? " " + btn("remove:" + i, "Delete") : ""),
        ]),
      ) +
        "<p>Plans are stored on this device only. Clearing site data removes them. Export results before leaving a shared device.</p>",
    );
  $("space").innerHTML =
    `<div class="title"><div><h2>${last ? "My plans" : page === 0 ? esc(p.name) : tabs[page]}</h2><p>${last ? "Create and revisit scenarios." : out ? "12-month forecast · USD · No opening pipeline" : cap ? "12-month workforce model · USD" : "Cohort comparison · Stage-by-stage conversion"}</p></div>
 ${last ? "" : '<div class="actions"><select id="active" aria-label="Current plan">' + opts(active) + "</select>" + btn("duplicate", "Duplicate") + (page === 0 ? btn("tab:1", "Edit inputs", true) : "") + "</div>"}</div>` +
    (last ? library() : page === 1 ? editor(d) : outbound(d));
}
function route() {
  page = Math.max(
    0,
    tabs.findIndex((t) => slug(t) === location.hash.slice(1)),
  );
  render();
  $("space").classList.add("enter");
  window.scrollTo(0, 0);
}
function openPlan(i: number) {
  active = i;
  save();
  go(0);
  page = 0;
  render();
}
const modal = $("modal") as HTMLDialogElement;
function promptPlan(action: string, i = active) {
  const remove = action === "remove",
    rename = action === "rename",
    fresh = action === "new";
  const name = plans[i].name;
  const title = remove
    ? "Delete plan"
    : rename
      ? "Rename plan"
      : fresh
        ? "New plan"
        : action === "solve"
          ? "Target plan"
          : "Duplicate plan";
  $("fields").innerHTML =
    "<h2>" +
    title +
    "</h2>" +
    (remove
      ? "<p>Delete " + esc(name) + " from this browser?</p>"
      : "<p>" +
        (fresh
          ? "Start from editable example inputs."
          : "Your saved inputs will be preserved.") +
        '</p><br><label>Plan name<input required maxlength="52" name="title" value="' +
        esc(
          fresh
            ? ""
            : rename
              ? name
              : name.slice(0, 39) +
                (action === "solve" ? " · Target" : " · Copy"),
        ) +
        '"></label>');
  $("submit").textContent = remove ? "Delete" : "Save";
  ($("form") as HTMLFormElement).onsubmit = (e) => {
    e.preventDefault();
    if (remove) {
      plans.splice(i, 1);
      if (active >= i) active = Math.max(0, active - 1);
      modal.close();
      save();
      render();
      return;
    }
    const input = $("fields").querySelector("input")!;
    const value = input.value.trim();
    if (
      !value ||
      plans.some(
        (p, j) =>
          (!rename || i !== j) && p.name.toLowerCase() === value.toLowerCase(),
      )
    ) {
      input.setCustomValidity("Enter a unique plan name.");
      input.reportValidity();
      input.oninput = () => input.setCustomValidity("");
      return;
    }
    modal.close();
    if (rename) {
      plans[i].name = value;
      save();
      render();
      return;
    }
    const data = { ...(fresh ? examples[0] : plans[i]).data };
    if (action === "solve") data.reps = solve(data as Params).requiredReps!;
    plans.push({ name: value, data });
    openPlan(plans.length - 1);
    if (fresh) go(1);
  };
  modal.showModal();
}
$("new").onclick = () => promptPlan("new");
$("cancel").onclick = () => modal.close();
$("space").onclick = (e) => {
  const b = (e.target as Element).closest<HTMLElement>("[data-do]");
  if (!b) return;
  const [action, n] = b.dataset.do!.split(":");
  if (action === "tab") go(+n);
  else if (action === "month") {
    month = +n;
    render();
    document
      .querySelector<HTMLElement>(".bar.current")
      ?.focus({ preventScroll: true });
  } else if (action === "open") openPlan(+n);
  else promptPlan(action, n === undefined ? active : +n);
};
document.addEventListener("change", (e) => {
  const el = e.target as HTMLSelectElement;
  if (el.id === "active") {
    active = +el.value;
    save();
    render();
  }
  if (el.id === "metric") {
    metric = el.value;
    render();
  }
  if (el.id === "compare") {
    compare = +el.value;
    render();
  }
});
$("space").addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target as HTMLFormElement;
  const values = new FormData(form);
  if (form.id === "goal") {
    plans[active].data.target = Number(values.get("goal"));
    save();
    render();
    return;
  }
  const d = Object.fromEntries(fields.map(([k]) => [k, Number(values.get(k))]));
  if (!valid(d)) {
    $("error").textContent =
      "Each stage must be no larger than the previous stage. Check both cohorts.";
    return;
  }
  plans[active].data = d;
  save();
  go(0);
});
$("export").onclick = () => {
  const d = plans[active].data;
  const data = forecast(d as Params);
  const lines = [
    Object.keys(data[0]).join(","),
    ...data.map((r) => Object.values(r).join(",")),
    "",
    "Input,Value",
    ...fields.map(([k, label]) => label + "," + d[k]),
  ];
  if (out && page === 3 && plans[compare]) {
    const second = forecast(plans[compare].data as Params);
    lines.push(
      "",
      "Comparison plan",
      Object.keys(second[0]).join(","),
      ...second.map((r) => Object.values(r).join(",")),
      "",
      "Input,Comparison value",
      ...fields.map(([k, label]) => label + "," + plans[compare].data[k]),
    );
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" }),
  );
  a.download =
    app + "-" + plans[active].name.replace(/[^a-z0-9]+/gi, "-") + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
window.addEventListener("hashchange", route);
route();
