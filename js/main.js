import { bindAuthEvents } from "./auth.js";
import { bindUserEvents, loadProfiles } from "./app.js";
import { $ } from "./utils.js";

async function onLoginSuccess() {
  $("authScreen")?.classList.add("hidden");
  $("appScreen")?.classList.remove("hidden");
  try {
    await loadProfiles();
  } catch (err) {
    console.error("İlk veri yükleme hatası:", err);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  bindAuthEvents(onLoginSuccess);
  bindUserEvents();
});
