import { supabase } from "./config.js";
import { state } from "./state.js";
import { $, normalizeSlug, showAlert, hideAlert, saveSessionProfile, clearSessionProfile } from "./utils.js";

export function syncLoginRoleUI() {
  const role = $("loginRole")?.value;
  if (role === "ogrenci") {
    $("singleUserWrap")?.classList.add("hidden");
    $("studentUserWrap")?.classList.remove("hidden");
    syncStudentPreview();
  } else {
    $("singleUserWrap")?.classList.remove("hidden");
    $("studentUserWrap")?.classList.add("hidden");
    const labels = {
      super: ["Kullanıcı Adı", "superadmin"],
      il: ["İl Adı", "örn: rize"],
      ilce: ["İlçe Adı", "örn: merkez"],
      okul: ["Kurum Kodu", "örn: 123456"]
    };
    const [lbl, ph] = labels[role] || ["Kullanıcı Adı", ""];
    if ($("loginUserLabel")) $("loginUserLabel").textContent = lbl;
    if ($("loginUsername")) $("loginUsername").placeholder = ph;
  }
}

export function syncStudentPreview() {
  const k = normalizeSlug($("loginKurumKodu")?.value);
  const o = normalizeSlug($("loginOgrenciNo")?.value);
  if ($("studentPreview")) {
    $("studentPreview").textContent =
      k && o ? `Giriş yapılacak kullanıcı: ${k}_${o}` : "Giriş yapılacak kullanıcı: kurumkodu_ogrencino";
  }
}

export function bindAuthEvents(onLoginSuccess) {
  $("loginRole")?.addEventListener("change", syncLoginRoleUI);
  $("loginKurumKodu")?.addEventListener("input", syncStudentPreview);
  $("loginOgrenciNo")?.addEventListener("input", syncStudentPreview);
  syncLoginRoleUI();

  const loginForm = $("loginForm");
  if (!loginForm) {
    console.warn("loginForm bulunamadı.");
    return;
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    hideAlert($("loginMsg"));

    const role = $("loginRole")?.value || "super";
    const password = $("loginPassword")?.value || "";
    const username = role === "ogrenci"
      ? `${normalizeSlug($("loginKurumKodu")?.value)}_${normalizeSlug($("loginOgrenciNo")?.value)}`
      : normalizeSlug($("loginUsername")?.value);

    if (!username || username === "_") {
      showAlert($("loginMsg"), "Lütfen giriş bilgilerini eksiksiz girin.");
      return;
    }

    const btnLogin = $("btnLogin");
    if (btnLogin) btnLogin.disabled = true;

    try {
      const { data: rows, error } = await supabase.rpc("login_with_profile", {
        p_role: role,
        p_username: username,
        p_password: password
      });

      if (error) {
        showAlert($("loginMsg"), "Supabase giriş hatası: " + error.message);
        return;
      }

      const profile = Array.isArray(rows) ? rows[0] : rows;
      if (!profile) {
        showAlert($("loginMsg"), "Rol, kullanıcı adı veya şifre hatalı.");
        return;
      }

      state.currentProfile = profile;
      saveSessionProfile(state.currentProfile);
      if (typeof onLoginSuccess === "function") {
        await onLoginSuccess();
      }
    } catch (err) {
      console.error("Giriş işlemi hatası:", err);
      showAlert($("loginMsg"), "Beklenmeyen bir hata oluştu: " + (err?.message || err));
    } finally {
      if (btnLogin) btnLogin.disabled = false;
    }
  });

  $("btnLogout")?.addEventListener("click", () => {
    clearSessionProfile();
    state.currentProfile = null;
    $("appScreen")?.classList.add("hidden");
    $("authScreen")?.classList.remove("hidden");
    hideAlert($("loginMsg"));
  });
}
