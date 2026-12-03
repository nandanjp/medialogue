// Runs before first paint, so a reload never flashes the wrong theme. Keys match
// web/src/lib/theme.tsx and web/src/lib/accent.ts.
try {
  var stored = localStorage.getItem("medialogue-theme");
  var dark =
    stored === "dark" ||
    ((stored === null || stored === "system") && window.matchMedia("(prefers-color-scheme: dark)").matches);
  if (dark) document.documentElement.classList.add("dark");
  var accent = localStorage.getItem("accent");
  if (accent && accent !== "paper") document.documentElement.dataset.accent = accent;
} catch (e) {}
