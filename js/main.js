import { state } from "./state.js";
import { $, applyTheme } from "./utils.js";
import { loadSessionProfile, bindAuthEvents } from "./auth.js";
import { enterApp, bindAppEvents } from "./app.js";
import { bindAnalysisEvents } from "./analysis.js";

applyTheme("dark");

["themeToggleAuth", "themeToggleApp"].forEach((id) => {
  $(id)?.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
  });
});

bindAuthEvents(enterApp);
bindAppEvents();
bindAnalysisEvents();

const saved = loadSessionProfile();
if (saved?.is_active) {
  state.currentProfile = saved;
  await enterApp();
}
