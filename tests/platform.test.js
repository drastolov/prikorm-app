import test from "node:test";
import assert from "node:assert/strict";
import { connectPlatform } from "../js/platform.js";
function fixture(telegram = true) {
  const styles = new Map(), events = {}, windowEvents = {}, documentEvents = {}, visualEvents = {};
  const dialog = { open: false, close() { this.open = false; } };
  const root = { dataset: {}, style: { setProperty: (k, v) => styles.set(k, v) } };
  const buttons = { visible: false, show() { this.visible = true; }, hide() { this.visible = false; }, onClick(fn) { this.click = fn; } };
  const tg = { platform: "ios", initData: "", viewportStableHeight: 700,
    safeAreaInset: { top: 44, bottom: 34 }, contentSafeAreaInset: { top: 56 },
    onEvent(name, fn) { events[name] = fn; }, BackButton: buttons,
  };
  const doc = { documentElement: root, activeElement: { matches: () => false },
    querySelector: (q) => q === "#modal" ? dialog : null,
    addEventListener(name, fn) { documentEvents[name] = fn; },
    dispatchEvent(event) { documentEvents[event.type]?.(event); },
  };
  dialog.addEventListener = (name, fn) => { documentEvents[`dialog-${name}`] = fn; };
  const win = { innerHeight: 800, location: { hash: "#catalog" },
    visualViewport: { height: 800, offsetTop: 0, scale: 1, addEventListener(name, fn) { visualEvents[name] = fn; } },
    addEventListener(name, fn) { windowEvents[name] = fn; }, requestAnimationFrame: fn => fn(),
    Telegram: telegram ? { WebApp: tg } : undefined,
  };
  const platform = connectPlatform(win, doc);
  return { styles, events, windowEvents, documentEvents, visualEvents, dialog, root, buttons, tg, doc, win, platform };
}
test("Telegram layout waits for a stable viewport and updates rotated safe areas", () => {
  const f = fixture();
  assert.equal(f.styles.get("--app-stable-height"), "700px");
  f.tg.viewportStableHeight = 600;
  f.events.viewportChanged({ isStateStable: false });
  assert.equal(f.styles.get("--app-stable-height"), "700px");
  f.tg.safeAreaInset = { left: 44, right: 44, bottom: 21 };
  f.tg.contentSafeAreaInset = { top: 0 };
  f.events.viewportChanged({ isStateStable: true });
  assert.equal(f.styles.get("--app-stable-height"), "600px");
  assert.equal(f.styles.get("--host-safe-top"), "0px");
  assert.equal(f.styles.get("--host-safe-left"), "44px");
  assert.equal(f.styles.get("--host-content-top"), "0px");
});
test("keyboard keeps dialogs inside visible space without confusing pinch zoom", () => {
  const f = fixture();
  f.doc.activeElement.matches = () => true;
  f.win.visualViewport.height = 360;
  f.visualEvents.resize();
  assert.equal(f.root.dataset.keyboard, "open");
  assert.equal(f.styles.get("--app-visible-height"), "360px");
  f.win.visualViewport.scale = 2;
  f.visualEvents.resize();
  assert.equal(f.styles.get("--app-visible-height"), "700px");
  assert.equal(f.root.dataset.keyboard, "closed");
});
test("Telegram back requests guarded close before leaving the current section", () => {
  const f = fixture();
  assert.equal(f.buttons.visible, true);
  f.dialog.open = true;
  let requested = false;
  f.doc.addEventListener("prikorm-close-request",()=>{requested=true;});
  f.buttons.click();
  assert.equal(requested,true);
  assert.equal(f.dialog.open,true); // The form guard, not the host, decides whether to close.
  f.dialog.close();
  assert.equal(f.win.location.hash, "#catalog");
  f.buttons.click();
  assert.equal(f.win.location.hash, "home");
  f.win.location.hash = "#home";
  f.windowEvents.hashchange();
  assert.equal(f.buttons.visible, false);
});
test("plain browser remains independent of Telegram", () => {
  const f = fixture(false);
  assert.equal(f.root.dataset.host, "browser");
  assert.equal(f.styles.get("--app-stable-height"), "800px");
  assert.equal(f.styles.get("--host-safe-bottom"), "0px");
});
