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
type Plan = {
  name: string;
  data: Data;
  risk?: Data;
  actuals?: Actual[];
  limits?: Data;
};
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
    if (out)
      for (const p of plans) {
        if (
          !Array.isArray(p.actuals) ||
          p.actuals.length > 12 ||
          !p.actuals.every(
            (a) =>
              a &&
              ["touches", "held", "revenue"].every((k) => {
                const v = a[k as keyof Actual];
                return (
                  Number.isFinite(v) &&
                  v >= 0 &&
                  v <= 1e12 &&
                  (k === "revenue" || Number.isInteger(v))
                );
              }),
          )
        )
          delete p.actuals;
      }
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
  ...(out
    ? [
        "Compare",
        "Target planner",
        "Risk analysis",
        "Plan vs actuals",
        "Recovery planner",
      ]
    : []),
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
const riskFields = [
  ["emails", "Daily emails per rep", 0, 2000, 1],
  ["reply", "Positive replies (%)", 3, 100, 0.01],
  ["emailBook", "Replies booked (%)", 20, 100, 0.01],
  ["social", "Daily messages per rep", 0, 2000, 1],
  ["accept", "Positive replies (%)", 6, 100, 0.01],
  ["socialBook", "Replies booked (%)", 15, 100, 0.01],
  ["margin", "Gross margin (%)", 80, 100, 0.01],
  ["overhead", "Other costs / month ($)", 0, 1e8, 0.01],
  ["volatility", "Rate variation (±%)", 20, 50, 0.01],
] as const;
type RiskResult = {
  allocation: { daily: number[]; lift: number };
  risk: {
    p10: number;
    p50: number;
    p90: number;
    mean: number;
    hit: number;
    histogram: { low: number; high: number; count: number }[];
  };
  runs: number;
  spend: number;
  cac: number | null;
  payback: number | null;
  roi: number | null;
  breakEven: number | null;
  contribution: number;
  channels: {
    channel: string;
    touches: number;
    wins: number;
    revenue: number;
  }[];
  sensitivity: { channel: string; stage: string; lift: number }[];
};
const cacheRisk = new WeakMap<Plan, { key: string; result: RiskResult }>();
const paths = [
  "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  "M3 6h5m4 0h9M3 17h10m4 0h4M8 3v6h4V3zM13 14v6h4v-6z",
  "M3 3v17h18M7 15l4-5 4 2 6-8",
  "M4 20V9h6v11zM14 20V4h6v16z",
  "M12 3a9 9 0 1 0 .1 0M12 7a5 5 0 1 0 .1 0M12 12l9-9",
  "M2 19h20M3 16v-2m4 2V9m5 7V4m5 12V8m4 8v-3",
  "M3 4v16h18M6 13l4-4 4 3 6-7M6 17h14",
  "M3 19l7-9 4 5 7-11M14 4h7v7",
  "M3 5h7l3 3h8v12H3z",
];
function menuLink(t: string, i: number) {
  const group =
    i === 0
      ? "Planning"
      : i === 3
        ? "Analysis"
        : i === 6
          ? "Execution"
          : i === 8
            ? "Library"
            : "";
  return (
    (group ? '<span class="navLabel">' + group + "</span>" : "") +
    '<a href="#' +
    slug(t) +
    '" ' +
    (page === i ? 'aria-current="page"' : "") +
    '><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    paths[i] +
    '"/></svg>' +
    t +
    "</a>"
  );
}
function workspaceTitle() {
  return (
    '<div class="title"><h1>' +
    tabs[page] +
    '</h1><div class="actions"><small>12 months · USD</small>' +
    (page === 0
      ? btn("tab:1", "Edit inputs") + btn("tab:5", "Analyze risk", true)
      : page === 5
        ? '<a href="#assumptions">Edit phone plan</a>'
        : "") +
    "</div></div>"
  );
}
function toggleRail(open: boolean) {
  $("rail").classList[open ? "add" : "remove"]("expanded");
  $("menuToggle").setAttribute("aria-expanded", String(open));
}
if (out) {
  $("skipDesk").onclick = (e) => {
    e.preventDefault();
    toggleRail(false);
    $("space").focus();
  };
  $("menuToggle").onclick = () =>
    toggleRail($("menuToggle").getAttribute("aria-expanded") !== "true");
  $("clone").onclick = () => promptPlan("duplicate");
  $("nav").onclick = () => toggleRail(false);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") toggleRail(false);
  });
  $("space").addEventListener("input", (event) => {
    const form = (event.target as HTMLInputElement).form;
    if (form?.id === "recover") {
      executionCache.delete(plans[active]);
      $("options").textContent =
        "Limits changed. Calculate options to refresh the mix.";
      return;
    }
    if (form?.id !== "simulation") return;
    $("export").textContent = "Export CSV";
    cacheRisk.delete(plans[active]);
    const values = Object.fromEntries(new FormData(form).entries());
    if (form.querySelector("input:invalid")) {
      $("riskOutput").innerHTML =
        '<p role="alert">Check the highlighted values.</p>';
      return;
    }
    const extra = Object.fromEntries(
      Object.entries(values).map(([k, v]) => [k, Number(v)]),
    );
    plans[active].risk = extra;
    save();
    $("riskOutput").innerHTML = baselineView(plans[active].data, extra);
  });
}
function baselineView(d: Data, extra: Data = {}) {
  const months = forecast(d as Params);
  const perDay = [
    d.calls * d.connect * d.book,
    (extra.emails ?? 0) * (extra.reply ?? 3) * (extra.emailBook ?? 20),
    (extra.social ?? 0) * (extra.accept ?? 6) * (extra.socialBook ?? 15),
  ].map((v) => (v * d.show * d.qualify * d.win * d.deal) / 1e10);
  let cumulative = 0;
  const curve = [
    0,
    ...months.map((_, i) => {
      const source = months[i - d.lag];
      cumulative += (source?.productive ?? 0) * d.days * add(perDay);
      return cumulative;
    }),
  ];
  const peak = Math.max(1, cumulative, d.target) * 1.12;
  const y = (v: number) => 190 - (184 * v) / peak;
  const points = curve.map((v, i) => i * 50 + "," + y(v)).join(" ");
  const days = add(
    months.slice(0, Math.max(0, 12 - d.lag)).map((m) => m.productive * d.days),
  );
  const spend = add(months.map((m) => m.spend)) + 12 * (extra.overhead ?? 0);
  return `<section class="live"><div class="row"><h2>Revenue forecast</h2><span class="liveLabel">Live estimate</span></div>
 <div class="readout"><strong>${usd(cumulative)}</strong><small>${d.target ? pct(ratio(cumulative, d.target)) + " of " + usd(d.target) : "No target set"}</small></div>
 <div class="curve"><svg viewBox="0 0 600 200" preserveAspectRatio="none" role="img" aria-label="Cumulative revenue over 12 months compared with annual target">
 <defs><linearGradient id="tintGraph" x2="0" y2="1"><stop stop-color="var(--accent)" stop-opacity=".2"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".01"/></linearGradient></defs>
 ${[6, 52, 98, 144, 190].map((n) => '<path d="M0 ' + n + 'h600" stroke="var(--rule)"/>').join("")}
 <polygon points="0,190 ${points} 600,190" fill="url(#tintGraph)"/>
 <path d="M0 ${y(d.target)}H600" stroke="var(--ink-2)" stroke-width="1.5" stroke-dasharray="6 5"/>
 <polyline points="${points}" stroke="var(--accent)" stroke-width="3" fill="none" stroke-linejoin="round"/>
 ${curve.map((v, i) => '<circle cx="' + i * 50 + '" cy="' + y(v) + '" r="3.6" stroke="var(--accent)" fill="var(--surface)" stroke-width="2"><title>Month ' + i + " · " + usd(v) + "</title></circle>").join("")}</svg>
 <div class="row"><small>Start</small>${[3, 6, 9, 12].map((i) => "<small>M" + i + "</small>").join("")}</div></div>
 <div class="key"><span>Expected revenue</span><span>Annual target</span></div></section>
 <section><h2>Revenue by channel</h2>${perDay.map((v, i) => '<div class="channel">' + row(["Phone", "Email", "LinkedIn"][i], usd(days * v)) + track(ratio(days * v, cumulative) ?? 0) + "</div>").join("")}
 <div class="costline">${row("Annual acquisition spend", usd(spend))}</div></section>
 <p class="footnote">This estimate uses base rates. Run the simulation for probabilities and cost per win.</p>`;
}

function riskPage(d: Data) {
  const plan = plans[active];
  const inputs = riskFields.map(
    ([key, label, initial, max, step]) =>
      `<label>${label}<input type="number" name="${key}" required min="0" max="${max}" step="${step}" value="${esc(String(plan.risk?.[key] ?? initial))}"></label>`,
  );
  const saved = cacheRisk.get(plan);
  const current = saved?.key === JSON.stringify(d) ? saved.result : null;
  return `<div class="riskPane"><section class="riskIntro">
  <div class="row"><h2>Simulation inputs</h2></div>
  <div class="phoneLine">${row("Daily calls per rep", num(d.calls))}${row("Connect rate", pct(d.connect))}${row("Deal size", usd(d.deal))}</div>
  <form id="simulation">
  ${["Email", "LinkedIn", "Economics & uncertainty"].map((name, i) => "<fieldset><legend>" + name + '</legend><div class="riskFields">' + inputs.slice(i * 3, i * 3 + 3).join("") + "</div></fieldset>").join("")}
  <details><summary>Model assumptions</summary><p>Use distinct prospects in each channel. Attendance, qualification and win rates follow your phone plan. Activity is additive. Margin and uncertainty affect the simulation report, not base revenue.</p></details>
  <div class="run"><button class="primary">Run 10,000 simulations</button><small>Only numeric inputs go to the server.</small></div>
  </form></section>
  <div id="riskOutput" aria-live="polite">${current ? riskReport(current, d) : baselineView(d, plan.risk)}</div></div>`;
}
function riskReport(r: RiskResult, d: Data) {
  const v = r.risk;
  const max = Math.max(1, ...v.histogram.map((b) => b.count));
  const top = r.sensitivity[0];
  const dollars = (n: number | null) => (n === null ? "N/A" : usd(n));
  return `<div class="cards">${card("Target reached", pct(v.hit), "Share of simulated years")}${card("Downside · P10", short(v.p10), "10th percentile")}${card("Median · P50", short(v.p50), "50th percentile")}${card("Upside · P90", short(v.p90), "90th percentile")}</div>
 <div class="split"><section><h2>Revenue distribution</h2><p>Mean ${usd(v.mean)} across ${num(r.runs)} trials. Blue bands start at or above the target. A striped band crosses it.</p>
 <div class="distribution">${v.histogram.map((b) => `<div class="bin"><small>${short(b.low)}${b.high === b.low ? "" : " – " + short(b.high)}</small><div><i class="${b.low >= d.target ? "over" : b.high > d.target ? "cross" : ""}" style="width:${(100 * b.count) / max}%"></i></div><b>${pct((100 * b.count) / r.runs)}</b></div>`).join("")}</div></section>
 <section><h2>Acquisition economics</h2>${[
   ["Annual spend", usd(r.spend)],
   ["Cost per expected win", dollars(r.cac)],
   ["Payback", r.payback === null ? "N/A" : num(r.payback) + " months"],
   ["Break-even wins", r.breakEven === null ? "N/A" : num(r.breakEven)],
   ["Contribution", usd(r.contribution)],
   ["Return on spend", pct(r.roi)],
 ]
   .map(([l, x]) => '<div class="progress">' + row(l, x) + "</div>")
   .join(
     "",
   )}<p>Uses base rates and one new customer per win. Payback assumes annual deal value earned evenly over 12 months.</p></section></div>
 ${panel(
   "Channel breakdown",
   table(
     ["Channel", "Eligible touches", "Expected wins", "Base revenue"],
     r.channels.map((x) => [
       esc(x.channel),
       num(x.touches),
       num(x.wins),
       usd(x.revenue),
     ]),
   ) +
     "<p>Eligible touches can close within 12 months after the sales cycle delay. The Overview tab remains phone-only.</p>",
 )}
 
  ${panel(
    "Test a different channel mix",
    r.allocation.lift > 0
      ? "<p>At the same daily volume, this mix adds " +
          usd(r.allocation.lift) +
          " in expected annual revenue under the base rates.</p>" +
          table(
            ["Channel", "Daily per rep", "Suggested"],
            r.channels.map((x, i) => [
              esc(x.channel),
              num(
                [
                  d.calls,
                  plans[active].risk?.emails ?? 0,
                  plans[active].risk?.social ?? 0,
                ][i],
              ),
              num(r.allocation.daily[i]),
            ]),
          ) +
          "<p>Each channel can change by up to 20%. This assumes equal effort per touch and stable conversion rates. Validate both before reallocating work.</p>"
      : "<p>No higher-yield mix within ±20% of each channel’s current volume. Set daily activity for at least two channels to compare allocations.</p>",
  )}
  ${panel(
    "What to test next",
    top
      ? `<p>Test ${esc(top.channel)} ${esc(top.stage)} first. A one percentage point increase would add ${usd(top.lift)} in expected revenue if other rates stay fixed.</p>` +
          table(
            ["Channel", "Stage", "Revenue lift per +1 pp"],
            r.sensitivity.map((x) => [
              esc(x.channel),
              esc(x.stage),
              usd(x.lift),
            ]),
          )
      : "<p>No positive one-point improvement is available. Check volume, delay and conversion assumptions.</p>",
  )}
 <details><summary>How to read the simulation</summary><p>Each trial draws a response rate independently for each channel within your relative uncertainty range, capped at 100%. A rate of 8% with ±20% uncertainty varies between 6.4% and 9.6%. Outcomes then vary through independent wins at the combined conversion rate. Deal size stays fixed. The seed is fixed for repeatability. These estimates depend on your assumptions and are not calibrated against historical sales.</p></details>`;
}
async function runRisk(form: HTMLFormElement) {
  const plan = plans[active],
    key = JSON.stringify(plan.data);
  const data = new FormData(form);
  const extra = Object.fromEntries(
    riskFields.map(([k]) => [k, Number(data.get(k))]),
  );
  const body = Object.fromEntries(fields.map(([k]) => [k, plan.data[k]]));

  const output = $("riskOutput");
  cacheRisk.delete(plan);
  $("export").textContent = "Export CSV";
  plan.risk = extra;
  save();
  output.textContent = "Running 10,000 simulations…";
  form
    .querySelectorAll("input,button")
    .forEach((el) => ((el as HTMLInputElement).disabled = true));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch("/api/outbound/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, ...extra }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(String(res.status));
    const result: RiskResult = await res.json();
    if (result.runs !== 10000 || !Number.isFinite(result.risk.hit))
      throw new Error("Invalid response");
    if (!form.isConnected) return;
    output.innerHTML = riskReport(result, plan.data);
    cacheRisk.set(plan, { key, result });
    $("export").textContent = "Export analysis CSV";
    form.querySelector("details")!.open = false;
    output.scrollIntoView({ block: "start" });
  } catch (e) {
    output.textContent =
      e instanceof Error && e.message === "422"
        ? "Check the input ranges and try again."
        : "Simulation unavailable. Check your connection and retry. Your local plan is still available.";
  } finally {
    clearTimeout(timeout);
    form
      .querySelectorAll("input,button")
      .forEach((el) => ((el as HTMLInputElement).disabled = false));
  }
}

type Actual = { touches: number; held: number; revenue: number };
type Capacity = {
  eligibleMonths: number;
  productiveDays: number;
  futureRevenue: number;
  maximumLift: number;
  channels: { channel: string; base: number; limit: number; lift: number }[];
};
const executionCache = new WeakMap<Plan, { key: string; result: Capacity }>();
function execution(p: Plan) {
  const d = p.data,
    a = p.actuals ?? [],
    elapsed = a.length;
  const risk = Object.fromEntries(
    riskFields.map(([k, , initial]) => [k, p.risk?.[k] ?? initial]),
  );
  const base = [d.calls, risk.emails, risk.social];
  const schedule = forecast(d as Params);
  const booked =
    (d.calls * d.connect * d.book +
      risk.emails * risk.reply * risk.emailBook +
      risk.social * risk.accept * risk.socialBook) /
    10000;
  const value = (d.qualify * d.win * d.deal) / 10000;
  const held = schedule.map(
    (m) => (m.productive * d.days * booked * d.show) / 100,
  );
  const rows = schedule.map((m, i) => {
    const source = i - d.lag;
    const projected = (a[source]?.held ?? held[source] ?? 0) * value;
    return {
      touches: m.productive * d.days * add(base),
      held: held[i],
      revenue: (held[source] ?? 0) * value,
      expected: a[i]?.revenue ?? projected,
    };
  });
  const closed = add(a.map((x) => x.revenue)),
    expected = add(rows.map((x) => x.expected));
  const planned = add(rows.slice(0, elapsed).map((x) => x.revenue));
  const pending = add(
    rows.slice(elapsed, elapsed + d.lag).map((x) => x.expected),
  );
  const gap = Math.max(0, d.target - expected);
  const body = {
    ...Object.fromEntries(fields.map(([k]) => [k, d[k]])),
    ...risk,
    mode: "recovery",
    elapsed,
  };
  return {
    a,
    elapsed,
    base,
    rows,
    closed,
    planned,
    expected,
    gap,
    pending,
    body,
  };
}
function summaryCards(p: Plan) {
  const x = execution(p);
  return (
    '<div class="cards">' +
    card(
      "Closed revenue",
      short(x.closed),
      x.elapsed + " of 12 months logged",
    ) +
    card(
      "Vs plan to date",
      x.elapsed ? usd(x.closed - x.planned) : "—",
      "Planned " + usd(x.planned),
    ) +
    card(
      "Year-end outlook",
      short(x.expected),
      pct(ratio(x.expected, p.data.target)) + " of target",
    ) +
    card("Remaining gap", short(x.gap), "Target " + short(p.data.target)) +
    "</div>"
  );
}
const metrics = ["touches", "held", "revenue"] as const;
function tracker(p: Plan) {
  const x = execution(p),
    n = x.elapsed;
  const next = Math.min(11, n);
  const options = x.rows
    .slice(0, n + 1)
    .map(
      (_, i) =>
        '<option value="' +
        i +
        '" ' +
        (i === next ? "selected" : "") +
        ">M" +
        (i + 1) +
        (i < n ? " · Edit" : " · New") +
        "</option>",
    )
    .join("");
  return (
    summaryCards(p) +
    `<section class="logbook"><div class="row"><h2>Monthly check-in</h2>${btn("tab:7", "Plan recovery")}</div>
 <p>Enter completed months in order. Include all three channels. These results stay in this browser.</p>
 <form id="logMonth"><label>Month<select id="period" name="period">${options}</select></label>
 ${metrics.map((k, i) => "<label>" + ["Total touches", "Meetings held", "Won revenue ($)"][i] + '<input type="number" required min="0" max="1000000000000" step="' + (i === 2 ? "0.01" : "1") + '" name="' + k + '" value="' + esc(String(x.a[next]?.[k] ?? "")) + '"></label>').join("")}
 <button class="primary">Save month</button></form>
 ${n ? btn("undoMonth", "Remove M" + n) : ""}</section>
 <section><div class="row"><h2>Plan vs actuals by month</h2><a href="#risk-analysis">Channel inputs</a></div>
 ${table(
   ["Month", "Touches", "Held", "Plan", "Actual", "Variance", "Outlook"],
   x.rows.map((r, i) => {
     const a = x.a[i];
     return [
       "M" + (i + 1),
       a ? num(a.touches) : "—",
       a ? num(a.held) : "—",
       usd(r.revenue),
       a ? usd(a.revenue) : "—",
       a ? usd(a.revenue - r.revenue) : "—",
       usd(r.expected),
     ];
   }),
 )}
 <p>Plan uses current assumptions. Outlook combines closed revenue, reported meetings still inside the sales cycle and planned future activity. No opening pipeline.</p></section>`
  );
}
function recoveryView(p: Plan) {
  const x = execution(p),
    d = p.data,
    limits = ["callLimit", "emailLimit", "socialLimit"];
  const cached = executionCache.get(p);
  return (
    summaryCards(p) +
    `<div class="riskPane"><section class="riskIntro"><h2>Daily limits per rep</h2>
 <p>Set the maximum volume your team can sustain. Current volumes are the minimum.</p>
 <form id="recover"><div class="riskFields">${limits.map((k, i) => "<label>" + ["Calls", "Emails", "LinkedIn messages"][i] + '<input type="number" name="' + k + '" required min="' + x.base[i] + '" max="2000" step="1" value="' + esc(String(Math.max(x.base[i], p.limits?.[k] ?? Math.min(2000, x.base[i] + [20, 30, 10][i])))) + '"></label>').join("")}</div>
 <div class="run"><button class="primary">Calculate options</button><small>Only plan inputs, limits and month count go to the server.</small></div></form>
 <div class="costline">${row("Completed months", num(x.elapsed))}${row("Sales cycle", num(d.lag) + " mo")}${row("From past meetings", usd(x.pending))}</div><br>${btn("tab:6", "Update actuals")}</section>
 <div id="options" aria-live="polite">${cached?.key === JSON.stringify(x.body) && cached ? recommend(p, cached.result) : panel("What can still close?", '<div class="big">' + Math.max(0, 12 - x.elapsed - d.lag) + " months</div>" + track((100 * Math.max(0, 12 - x.elapsed - d.lag)) / 12) + "<p>New activity needs " + d.lag + " months to close. Calculate the extra daily volume needed to cover " + usd(x.gap) + ' before year end.</p><a href="#risk-analysis">Review channel rates</a>')}</div></div>`
  );
}
function recommend(p: Plan, r: Capacity) {
  const x = execution(p);
  const gap = Math.max(
    0,
    p.data.target - x.closed - x.pending - r.futureRevenue,
  );
  let left = gap;
  const mix = r.channels.map((c) => c.base);
  const ordered = r.channels
    .map((_, i) => i)
    .sort((a, b) => r.channels[b].lift - r.channels[a].lift);
  for (const i of ordered) {
    const c = r.channels[i];
    if (c.lift <= 0 || left < 0.005) continue;
    const delta = Math.min(c.limit - c.base, Math.ceil((left - 1e-8) / c.lift));
    mix[i] += delta;
    left -= delta * c.lift;
  }
  const lift = add(
    mix.map((n, i) => (n - r.channels[i].base) * r.channels[i].lift),
  );
  const title =
    gap < 0.005
      ? "On track at current volume"
      : left > 0.005
        ? "Capacity falls short by " + usd(left)
        : "Daily mix to reach target";
  return (
    panel(
      title,
      '<div class="big">' +
        usd(x.expected + lift) +
        "</div>" +
        track(ratio(x.expected + lift, p.data.target) ?? 0) +
        row("Expected uplift", usd(lift)) +
        table(
          ["Per rep", "Now", "Proposed", "Limit"],
          r.channels.map((c, i) => [
            esc(c.channel),
            num(c.base),
            num(mix[i]),
            num(c.limit),
          ]),
        ) +
        "<p>Highest expected revenue per touch first. Assumes distinct prospects, constant conversion rates and equal effort per touch. " +
        num(r.eligibleMonths) +
        " months of new activity can close this year.</p>",
    ) +
    panel(
      "One channel at a time",
      table(
        ["Channel", "Extra / day needed", "Max uplift"],
        r.channels.map((c) => [
          esc(c.channel),
          gap < 0.005
            ? "0"
            : c.lift > 0 && gap <= (c.limit - c.base) * c.lift + 0.00001
              ? num(Math.ceil((gap - 1e-8) / c.lift))
              : "Over limit",
          usd(c.lift * (c.limit - c.base)),
        ]),
      ) +
        "<p>At all three limits, the maximum modeled uplift is " +
        usd(r.maximumLift) +
        ".</p>",
    )
  );
}
async function calculateOptions(form: HTMLFormElement) {
  const p = plans[active],
    x = execution(p),
    output = $("options");
  const limits = Object.fromEntries(
    Array.from(new FormData(form), ([k, v]) => [k, Number(v)]),
  );
  p.limits = limits;
  save();
  executionCache.delete(p);
  output.textContent = "Checking capacity…";
  const controls = form.querySelectorAll("input,button");
  controls.forEach((c) => ((c as HTMLInputElement).disabled = true));
  try {
    const res = await fetch("/api/outbound/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...x.body, ...limits }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw Error();
    const result: Capacity = await res.json();
    if (!form.isConnected) return;
    output.innerHTML = recommend(p, result);
    executionCache.set(p, { key: JSON.stringify(x.body), result });
    output.scrollIntoView({ block: "nearest" });
  } catch {
    output.textContent =
      "Could not calculate options. Check your limits and retry.";
  } finally {
    controls.forEach((c) => ((c as HTMLInputElement).disabled = false));
  }
}

function outbound(d: Data) {
  if (page === 6) return tracker(plans[active]);
  if (page === 7) return recoveryView(plans[active]);
  if (page === 5) return riskPage(d);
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
 ${chart(seriesA, seriesB, names, metric === "meetings" ? num : short)}</section>${panel("Target attainment", target + "<br>" + btn("tab:4", "Plan from target") + " " + btn("tab:5", "Run simulation", true) + " " + btn("tab:6", "Log results"))}</div>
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
  if (out) $("active").innerHTML = opts(active);
  $("nav").innerHTML = out
    ? tabs.map(menuLink).join("")
    : tabs
        .map(
          (t, i) =>
            `<a href="#${slug(t)}" class="${i === page ? "active" : ""}" ${i === page ? 'aria-current="page"' : ""}>${t}</a>`,
        )
        .join("");
  const last = page === tabs.length - 1;
  $("export").textContent =
    out && page === 5 && cacheRisk.get(p)?.key === JSON.stringify(d)
      ? "Export analysis CSV"
      : "Export CSV";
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
    (out
      ? workspaceTitle()
      : `<div class="title"><div><h2>${last ? "My plans" : page === 0 ? esc(p.name) : tabs[page]}</h2><p>${last ? "Create and revisit scenarios." : out ? "12-month forecast · USD · No opening pipeline" : cap ? "12-month workforce model · USD" : "Cohort comparison · Stage-by-stage conversion"}</p></div>
 ${last ? "" : '<div class="actions"><select id="active" aria-label="Current plan">' + opts(active) + "</select>" + btn("duplicate", "Duplicate") + (page === 0 ? btn("tab:1", "Edit inputs", true) : "") + "</div>"}</div>`) +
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
    plans.push({ name: value, data, risk: fresh ? undefined : plans[i].risk });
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
  if (out && action === "undoMonth") {
    const a = plans[active].actuals;
    if (
      a?.length &&
      confirm("Remove the most recent monthly results from this plan?")
    ) {
      a.pop();
      save();
      render();
    }
    return;
  }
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
  if (out && el.id === "period") {
    const a = plans[active].actuals?.[Number(el.value)];
    for (const k of metrics)
      (el.form!.elements.namedItem(k) as HTMLInputElement).value = String(
        a?.[k] ?? "",
      );
    return;
  }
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
  if (out && form.id === "recover") {
    void calculateOptions(form);
    return;
  }
  if (out && form.id === "logMonth") {
    const data = new FormData(form),
      p = plans[active],
      a = (p.actuals ??= []),
      i = Number(data.get("period"));
    if (i < 0 || i > a.length || i >= 12 || !Number.isInteger(i)) return;
    a[i] = {
      touches: Number(data.get("touches")),
      held: Number(data.get("held")),
      revenue: Number(data.get("revenue")),
    };
    save();
    render();
    return;
  }
  if (out && form.id === "simulation") {
    void runRisk(form);
    return;
  }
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
  if (out && (page === 6 || page === 7)) {
    const p = plans[active],
      x = execution(p);
    lines.splice(
      0,
      lines.indexOf(""),
      "Month,Touches,Held,Planned revenue,Actual revenue,Outlook",
      ...x.rows.map((r, i) =>
        [
          i + 1,
          x.a[i]?.touches,
          x.a[i]?.held,
          r.revenue,
          x.a[i]?.revenue,
          r.expected,
        ].join(","),
      ),
    );
    lines.push(
      ...riskFields.map(([k, , initial]) => k + "," + (p.risk?.[k] ?? initial)),
    );
    const cached = executionCache.get(p);
    if (page === 7 && cached?.key === JSON.stringify(x.body) && cached)
      lines.push(
        "",
        "Channel,Current,Limit,Revenue per extra daily touch",
        ...cached.result.channels.map((c) =>
          [c.channel, c.base, c.limit, c.lift].join(","),
        ),
      );
  }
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
  if (out && page === 5) {
    lines.push(
      "",
      "Simulation inputs,Value",
      ...riskFields.map(
        ([k, , initial]) => k + "," + (plans[active].risk?.[k] ?? initial),
      ),
    );
    const cached = cacheRisk.get(plans[active]);
    if (cached && cached.key === JSON.stringify(d)) {
      const r = cached.result;
      lines.push(
        "",
        "Risk analysis,Value",

        ...Object.entries({ ...r, ...r.risk })
          .filter(([, v]) => typeof v === "number" || v === null)
          .map(([k, v]) => k + "," + (v ?? "N/A")),
        "",
        "Channel,Touches,Wins,Revenue",
        ...r.channels.map((x) =>
          [x.channel, x.touches, x.wins, x.revenue].join(","),
        ),
        "",
        "Low,High,Count",
        ...r.risk.histogram.map((x) => [x.low, x.high, x.count].join(",")),
        "",
        "Channel,Stage,Lift",
        ...r.sensitivity.map((x) => [x.channel, x.stage, x.lift].join(",")),
      );
    }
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
