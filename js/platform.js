// Telegram's visible viewport and chrome are not the same as the browser viewport.
export function connectPlatform(win = window, doc = document) {
  const tg = win.Telegram?.WebApp;
  const embedded = !!tg && (!!tg.initData || (!!tg.platform && tg.platform !== "unknown"));
  const root = doc.documentElement;
  root.dataset.host = embedded ? "telegram" : "browser";
  let stableHeight = win.innerHeight;
  let unobscuredHeight = stableHeight;
  const px = (value) => `${Math.max(0, Number(value) || 0)}px`;
  function viewport(event) {
    if (embedded && event?.isStateStable === false) return;
    stableHeight = (embedded && tg.viewportStableHeight > 0) ? tg.viewportStableHeight : win.innerHeight;
    root.style.setProperty("--app-stable-height", px(stableHeight));
    for (const edge of ["top", "right", "bottom", "left"]) {
      root.style.setProperty(`--host-safe-${edge}`, px(embedded && tg.safeAreaInset?.[edge]));
      root.style.setProperty(`--host-content-${edge}`, px(embedded && tg.contentSafeAreaInset?.[edge]));
    }
    visibleViewport();
  }
  function visibleViewport() {
    const visual = win.visualViewport;
    const editable = doc.activeElement?.matches("input:not([type=checkbox]):not([type=radio]), textarea, select");
    // Keep pinch zoom available; do not resize the layout to a zoomed viewport.
    const unzoomed = !visual || Math.abs(visual.scale - 1) < 0.05;
    const height = unzoomed && visual ? Math.min(visual.height, stableHeight) : stableHeight;
    if (!editable && unzoomed) unobscuredHeight = stableHeight;
    root.style.setProperty("--app-visible-height", px(height));
    root.style.setProperty("--app-visible-top", px(unzoomed ? visual?.offsetTop : 0));
    root.dataset.keyboard = editable && height < unobscuredHeight - 100 ? "open" : "closed";
  }
  function back() {
    const dialog = doc.querySelector("#modal");
    if (dialog?.open) doc.dispatchEvent(new Event('prikorm-close-request'));
    else if (win.location.hash !== "#home") win.location.hash = "home";
  }
  function syncBackButton() {
    if (!embedded || !tg.BackButton) return;
    try {
      const open = doc.querySelector("#modal")?.open || !["", "#home"].includes(win.location.hash);
      open ? tg.BackButton.show() : tg.BackButton.hide();
    } catch {}
  }
  if (embedded) {
    try { tg.ready(); tg.expand(); } catch {}
    for (const event of ["viewportChanged", "safeAreaChanged", "contentSafeAreaChanged"]) tg.onEvent?.(event, viewport);
    try {
      tg.setHeaderColor?.("#fcf9f7");
      tg.setBackgroundColor?.("#fcf9f7");
      if (tg.isVersionAtLeast?.("7.10")) tg.setBottomBarColor?.("#fcf9f7");
      tg.BackButton?.onClick(back);
    } catch {}
  }
  win.addEventListener("resize", () => viewport());
  win.visualViewport?.addEventListener("resize", visibleViewport);
  win.visualViewport?.addEventListener("scroll", visibleViewport);
  doc.addEventListener("focusin", visibleViewport);
  doc.addEventListener("focusout", () => win.requestAnimationFrame(visibleViewport));
  win.addEventListener("hashchange", syncBackButton);
  doc.querySelector("#modal")?.addEventListener("close", syncBackButton);
  const navigation = doc.querySelector("#mobile-nav");
  if (navigation && win.ResizeObserver) {
    new win.ResizeObserver(() => {
      const height = navigation.getBoundingClientRect().height;
      if (height) root.style.setProperty("--bottom-nav-height", px(height));
    }).observe(navigation);
  }
  viewport();
  syncBackButton();
  return { telegram: tg, syncBackButton };
}
