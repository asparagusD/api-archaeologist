// Applies a stored light or dark theme before first paint (ADR-0026, ADR-0027). Loaded
// synchronously in <head> as an external file, so the CSP needs no inline script. "System" sets
// nothing: CSS light-dark() follows the OS. Key and values must match src/ui/theme.ts.
(function () {
  var pref;
  try {
    pref = window.localStorage.getItem("stratum.theme");
  } catch {
    pref = null;
  }
  if (pref === "light" || pref === "dark") {
    document.documentElement.setAttribute("data-theme", pref);
  }
})();
