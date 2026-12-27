import {
  DEFAULT_SUPABASE_URL,
  DEFAULT_SUPABASE_ANON_KEY,
  SESSION_STORAGE_KEY
} from "./config.js";
import { escapeHtml, renderReportCard } from "./reportCard.js";

const state = {
  sb: null,
  session: null,
  rows: [],
  selectedIndex: -1
};

const els = {
  loginView: document.getElementById("loginView"),
  appView: document.getElementById("appView"),
  mainNav: document.getElementById("mainNav"),
  sessionInfo: document.getElementById("sessionInfo"),
  sbUrl: document.getElementById("sbUrl"),
  sbKey: document.getElementById("sbKey"),
  loginUser: document.getElementById("loginUser"),
  loginPass: document.getElementById("loginPass"),
  loginMsg: document.getElementById("loginMsg"),
  btnLogin: document.getElementById("btnLogin"),
  btnLogout: document.getElementById("btnLogout"),
  btnTemplate: document.getElementById("btnTemplate"),
  btnImport: document.getElementById("btnImport"),
  btnPrintAll: document.getElementById("btnPrintAll"),
  searchStudent: document.getElementById("searchStudent"),
  uploadStatus: document.getElementById("uploadStatus"),
  resultsBody: document.querySelector("#resultsTable tbody"),
  reportCardArea: document.getElementById("reportCardArea")
};

function prefillSupabaseInputs() {
  let savedUrl = "";
  let savedKey = "";

  const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      savedUrl = parsed?.url || "";
      savedKey = parsed?.key || "";
    } catch (_) {}
  }

  if (els.sbUrl && !els.sbUrl.value.trim()) {
    els.sbUrl.value = savedUrl || DEFAULT_SUPABASE_URL;
  }
  if (els.sbKey && !els.sbKey.value.trim()) {
    els.sbKey.value = savedKey || DEFAULT_SUPABASE_ANON_KEY;
  }
}

function setActiveTab(tab) {
  document.querySelectorAll("nav button[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
  ["upload", "analysis", "keys"].forEach((name) => {
    document.getElementById(`tab-${name}`)?.classList.toggle("hidden", name !== tab);
  });
}

function renderResultsTable() {
  const query = (els.searchStudent?.value || "").trim().toLocaleLowerCase("tr-TR");
  const filtered = state.rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => !query || JSON.stringify(row).toLocaleLowerCase("tr-TR").includes(query));

  els.resultsBody.innerHTML = filtered.map(({ row, index }) => `
    <tr>
      <td>${escapeHtml(row.student_name || row.ad_soyad || "-")}</td>
      <td>${escapeHtml(row.institution_code || row.kurum_kodu || "-")}</td>
      <td>${escapeHtml(row.score ?? row.puan ?? "-")}</td>
      <td>${escapeHtml(row.total_net ?? row.net ?? "-")}</td>
      <td><button type="button" class="btn" data-report-index="${index}">Karne</button></td>
    </tr>
  `).join("");
}

async function loadResults() {
  if (!state.sb) return;
  const { data, error } = await state.sb.from("tyt_results").select("*").limit(500);
  if (error) {
    els.uploadStatus.textContent = `Veri okunamadı: ${error.message}`;
    return;
  }
  state.rows = data || [];
  renderResultsTable();
}

function enterApp() {
  els.loginView.classList.add("hidden");
  els.appView.classList.remove("hidden");
  els.mainNav.classList.remove("hidden");

  const profile = state.session || {};
  els.sessionInfo.textContent = `${profile.username || "Kullanıcı"} (${profile.role || "viewer"})`;

  const canUpload = profile.role === "super" || profile.role === "admin";
  if (els.btnImport) els.btnImport.disabled = !canUpload;

  setActiveTab("analysis");
  loadResults();
}

async function handleLogin() {
  const url = (els.sbUrl.value || "").trim() || DEFAULT_SUPABASE_URL;
  const key = (els.sbKey.value || "").trim() || DEFAULT_SUPABASE_ANON_KEY;
  const username = els.loginUser.value.trim();
  const password = els.loginPass.value;

  els.loginMsg.textContent = "";
  if (!url || !key || !username) {
    els.loginMsg.textContent = "Supabase bilgileri ve kullanıcı kodu zorunludur.";
    return;
  }

  state.sb = window.supabase.createClient(url, key);
  const { data, error } = await state.sb.rpc("login_with_profile", {
    p_username: username,
    p_password: password
  });

  if (error || !data || data.is_active === false) {
    els.loginMsg.textContent = error?.message || "Giriş başarısız.";
    return;
  }

  state.session = data;
  sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ url, key, profile: data }));
  enterApp();
}

function downloadTemplate() {
  if (!window.XLSX) return;
  const wb = window.XLSX.utils.book_new();
  const ws = window.XLSX.utils.json_to_sheet([
    { Ogrenci_No: "1001", Ad_Soyad: "Örnek Öğrenci", Kurum_Kodu: "123456", Puan: 340.5, Net: 62.5 }
  ]);
  window.XLSX.utils.book_append_sheet(wb, ws, "Ogrenci_Sonuclari");
  window.XLSX.writeFile(wb, "deneme_sablon.xlsx");
}

function openReportByIndex(index) {
  const row = state.rows[index];
  if (!row) return;
  state.selectedIndex = index;
  renderReportCard(els.reportCardArea, row);
}

function bindEvents() {
  els.btnLogin?.addEventListener("click", handleLogin);
  els.btnLogout?.addEventListener("click", () => {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    location.reload();
  });

  document.querySelectorAll("nav button[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
  });

  els.btnTemplate?.addEventListener("click", downloadTemplate);
  els.searchStudent?.addEventListener("input", renderResultsTable);

  els.resultsBody?.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-report-index]");
    if (!btn) return;
    openReportByIndex(Number(btn.dataset.reportIndex));
  });

  els.reportCardArea?.addEventListener("click", (event) => {
    if (event.target.closest('[data-action="print-report"]')) {
      window.print();
    }
  });

  els.btnPrintAll?.addEventListener("click", () => {
    if (state.selectedIndex < 0 && state.rows.length > 0) {
      openReportByIndex(0);
    }
    window.print();
  });
}

function restoreSession() {
  const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    const url = parsed?.url || DEFAULT_SUPABASE_URL;
    const key = parsed?.key || DEFAULT_SUPABASE_ANON_KEY;
    if (!url || !key || !parsed?.profile) return;
    state.sb = window.supabase.createClient(url, key);
    state.session = parsed.profile;
    enterApp();
  } catch (_) {}
}

prefillSupabaseInputs();
bindEvents();
restoreSession();
