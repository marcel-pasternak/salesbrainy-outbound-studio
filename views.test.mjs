import "./build.mjs";
import test from "node:test";
import assert from "node:assert/strict";

test("Sample plan and all workspace views render", async () => {
  const nodes = {},
    events = {};
  globalThis.document = {
    getElementById: (k) =>
      (nodes[k] ??= {
        classList: { add() {}, remove() {} },
        addEventListener(k, fn) {
          events[k] = fn;
        },
        scrollIntoView() {},
      }),
    addEventListener() {},
  };
  globalThis.window = {
    addEventListener: (k, fn) => (events[k] = fn),
    scrollTo() {},
  };
  globalThis.location = { hash: "" };
  let saved;
  globalThis.localStorage = {
    getItem: () => null,
    setItem: (_, s) => (saved = JSON.parse(s)),
  };
  await import("./app.js");
  const pages = [...nodes.nav.innerHTML.matchAll(/href="#([^"]+)"/g)].map(
    (x) => x[1],
  );
  assert.equal(pages.length, 9);
  assert.match(nodes.space.innerHTML, /81.71%/);
  for (const page of pages) {
    location.hash = "#" + page;
    events.hashchange();
    assert.doesNotMatch(nodes.space.innerHTML, /NaN|undefined|Infinity/);
    assert.match(nodes.space.innerHTML, /<h1>/);
    assert.ok(nodes.active.innerHTML.includes("option"));
    if (page === "risk-analysis") {
      assert.match(nodes.space.innerHTML, /\$1,144,000/);
      assert.match(nodes.space.innerHTML, /Live estimate/);
    }
    if (page === "plan-vs-actuals")
      assert.match(nodes.space.innerHTML, /Monthly check-in/);
    if (page === "recovery-planner")
      assert.match(nodes.space.innerHTML, /10 months/);
    assert.ok(nodes.space.innerHTML.length > 240);
  }

  const OriginalForm = globalThis.FormData,
    originalFetch = globalThis.fetch;
  try {
    globalThis.FormData = class extends Map {
      constructor(form) {
        super(Object.entries(form.values));
      }
    };
    const submit = (id, values) =>
      events.submit({
        preventDefault() {},
        target: { id, values, isConnected: true, querySelectorAll: () => [] },
      });
    location.hash = "#plan-vs-actuals";
    events.hashchange();
    submit("logMonth", {
      period: "0",
      touches: "555",
      held: "20",
      revenue: "12345",
    });
    assert.equal(saved.plans[0].actuals[0].held, 20);
    assert.match(nodes.space.innerHTML, /\$12,345/);
    location.hash = "#recovery-planner";
    events.hashchange();
    assert.match(nodes.space.innerHTML, /9 months/);
    assert.match(nodes.space.innerHTML, /\$25,000/);
    let request;
    globalThis.fetch = async (_, options) => {
      request = JSON.parse(options.body);
      return {
        ok: true,
        json: async () => ({
          eligibleMonths: 9,
          futureRevenue: 1080000,
          maximumLift: 432000,
          channels: [{ channel: "Phone", base: 50, limit: 70, lift: 21600 }],
        }),
      };
    };
    submit("recover", { callLimit: 70, emailLimit: 0, socialLimit: 0 });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(request.elapsed, 1);
    assert.ok(
      !("name" in request || "actuals" in request || "revenue" in request),
    );
    assert.match(nodes.options.innerHTML, /Daily mix to reach target/);
    assert.match(nodes.options.innerHTML, /<td>64<\/td>/);
  } finally {
    globalThis.FormData = OriginalForm;
    globalThis.fetch = originalFetch;
  }
});
