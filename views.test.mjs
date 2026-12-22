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
        addEventListener() {},
      }),
    addEventListener() {},
  };
  globalThis.window = {
    addEventListener: (k, fn) => (events[k] = fn),
    scrollTo() {},
  };
  globalThis.location = { hash: "" };
  globalThis.localStorage = { getItem: () => null };
  await import("./app.js");
  const pages = [...nodes.nav.innerHTML.matchAll(/href="#([^"]+)"/g)].map(
    (x) => x[1],
  );
  assert.equal(pages.length, 7);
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
    assert.ok(nodes.space.innerHTML.length > 240);
  }
});
