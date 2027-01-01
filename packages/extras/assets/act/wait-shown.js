function pageWaitShown(selector, timeoutMs) {
  const page = globalThis, deadline = Date.now() + timeoutMs, { promise, resolve } = Promise.withResolvers(), check = () => {
    if (page.document.querySelector(selector)?.checkVisibility?.({ visibilityProperty: !0, checkVisibilityCSS: !0 }) ?? !1)
      resolve(!0);
    else if (Date.now() >= deadline)
      resolve(!1);
    else
      page.setTimeout(check, 50);
  };
  check();
  return promise;
}
