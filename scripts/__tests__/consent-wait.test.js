const test = require("node:test");
const assert = require("node:assert/strict");
const { settleConsent } = require("../consent-wait.mjs");

const fakePage = ({ pending = false, button = false, showButtonAt = null, clearPendingAt = null, clearsOnClick = true } = {}) => {
  const state = { pending, button, clicks: 0, waits: 0, tick: 0 };
  const view = {
    documentElement: {
      hasAttribute: () => state.pending,
      removeAttribute: () => { state.pending = false; },
    },
    querySelectorAll: () => (state.button ? [{ textContent: "Accept All" }] : []),
  };
  const advance = () => {
    state.tick += 1;
    if (showButtonAt !== null && state.tick === showButtonAt) state.button = true;
    if (clearPendingAt !== null && state.tick === clearPendingAt) state.pending = false;
  };
  const run = (fn, arg) => {
    const previous = globalThis.document;
    globalThis.document = view;
    try {
      return fn(view, arg);
    } finally {
      globalThis.document = previous;
    }
  };
  return {
    state,
    async evaluate(fn, arg) {
      const result = run(fn, arg);
      return typeof result === "function" ? run(result) : result;
    },
    async waitForFunction(fn, _options, arg) {
      state.waits += 1;
      for (let attempts = 0; attempts < 20; attempts += 1) {
        if (run(fn, arg)) return { dispose: () => {} };
        advance();
      }
      const error = new Error("Waiting failed: timeout");
      error.name = "TimeoutError";
      throw error;
    },
    clickHook() {
      state.button = clearsOnClick ? false : true;
      if (clearsOnClick) state.pending = false;
      state.clicks += 1;
    },
  };
};

const withClick = (page) => {
  const evaluate = page.evaluate.bind(page);
  page.evaluate = async (fn, ...args) => {
    if (typeof fn === "function" && /button\.click\(\)/.test(fn.toString())) {
      page.clickHook();
      return undefined;
    }
    return evaluate(fn, ...args);
  };
  return page;
};

test("valid saved consent and no-banner policies skip the wait", async () => {
  const saved = withClick(fakePage({ pending: false, button: false }));
  assert.equal((await settleConsent(saved)).action, "skip");
  assert.equal(saved.state.waits, 0);
  assert.equal(saved.state.clicks, 0);

  const noBanner = withClick(fakePage({ pending: true, button: false, clearPendingAt: 1 }));
  assert.equal((await settleConsent(noBanner)).action, "skip");
  assert.equal(noBanner.state.clicks, 0);
  assert.equal(noBanner.state.pending, false);
});

test("a delayed prompt still appears and is accepted with one real click", async () => {
  const page = withClick(fakePage({ pending: true, button: false, showButtonAt: 4 }));
  const outcome = await settleConsent(page);
  assert.equal(outcome.action, "click");
  assert.equal(outcome.ready, "resolved");
  assert.equal(outcome.gone, "resolved");
  assert.equal(page.state.clicks, 1);
  assert.equal(page.state.pending, false);
});

test("an uncleared prompt fails after accept", async () => {
  const page = withClick(fakePage({ pending: true, button: true, clearsOnClick: false }));
  await assert.rejects(settleConsent(page), /consent banner remained after accept/);
  assert.equal(page.state.clicks, 1);
});

test("a pending prompt that never resolves fails instead of passing silently", async () => {
  const page = withClick(fakePage({ pending: true, button: false }));
  await assert.rejects(settleConsent(page), /consent prompt did not settle/);
  assert.equal(page.state.clicks, 0);
});
