/* Android handoff for the installed EL SIN NOMBRE WebAPK.
 * A normal HTTPS link opened inside an app-owned browser can stay in that browser.
 * This explicit user gesture asks Android to resolve the same HTTPS URL to an
 * installed in-scope app; the browser fallback stays on the Inspector page.
 */
(() => {
  "use strict";
  const link = document.getElementById("inspectorOpenApp");
  if (!link) return;

  const isAndroid = /Android/i.test(navigator.userAgent || "");
  const isInstalledWindow =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    navigator.standalone === true;

  // The handoff control is only useful when the Inspector is still in a browser tab.
  if (!isAndroid || isInstalledWindow) {
    link.hidden = true;
    return;
  }

  const target = new URL("./", window.location.href);
  const fallback = encodeURIComponent(target.href);
  const intentUrl =
    "intent://" + target.host + target.pathname + target.search +
    "#Intent;scheme=https;action=android.intent.action.VIEW;" +
    "category=android.intent.category.BROWSABLE;" +
    "S.browser_fallback_url=" + fallback + ";end";

  link.href = intentUrl;
  link.hidden = false;
})();
