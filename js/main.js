import { bindAuthEvents } from "./auth.js";
import { bindUserEvents, loadProfiles } from "./app.js";
import { $ } from "./utils.js";

function showBootError(msg) {
  const el = $("loginMsg");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
}

async function onLoginSuccess() {
  $("authScreen")?.classList.add("hidden");
  $("appScreen")?.classList.remove("hidden");
  try {
    await loadProfiles();
  } catch (err) {
    console.error("İlk veri yükleme hatası:", err);
  }
}

function initApp() {
  try {
    bindAuthEvents(onLoginSuccess);
  } catch (err) {
    console.error("Auth başlatma hatası:", err);
    showBootError("Giriş modülü başlatılamadı: " + (err?.message || err));
  }

  try {
    bindUserEvents();
  } catch (err) {
    console.error("Kullanıcı modülü başlatma hatası:", err);
  }

  // Son güvenlik ağı: bindAuthEvents bir nedenle bağlanamazsa ? düşmesini engelle
  const form = $("loginForm");
  if (form && !form.dataset.fallbackBound) {
    form.dataset.fallbackBound = "1";
    form.addEventListener("submit", (e) => {
      if (!form.dataset.authBound) {
        e.preventDefault();
        showBootError("Giriş scripti yüklenemedi. Konsolu (F12) kontrol edin.");
      }
    });
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initApp, { once: true });
} else {
  initApp();
}
