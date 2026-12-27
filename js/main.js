import { supabase, getResultsTableName } from "./config.js";
import { state } from "./state.js";
import { $, escapeHtml, toNum, showAlert } from "./utils.js";
import { bindAuthEvents, loadSessionProfile } from "./auth.js";
import { loadAnalysisData, printStudentReportCard } from "./analysis.js";

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const label = theme === "dark" ? "Açık Tema" : "Koyu Tema";
  if ($("themeToggleAuth")) $("themeToggleAuth").textContent = label;
  if ($("themeToggleApp")) $("themeToggleApp").textContent = label;
}

function customConfirm(message) {
  return new Promise((resolve) => {
    const modal = $("confirmActionModal");
    const txt = $("confirmActionText");
    const yesBtn = $("btnConfirmActionYes");
    const noBtn = $("btnConfirmActionNo");
    if (!modal || !txt || !yesBtn || !noBtn) { resolve(false); return; }
    txt.textContent = message;
    modal.classList.remove("hidden");
    const cleanup = (val) => {
      modal.classList.add("hidden");
      yesBtn.removeEventListener("click", onYes);
      noBtn.removeEventListener("click", onNo);
      resolve(val);
    };
    const onYes = () => cleanup(true);
    const onNo = () => cleanup(false);
    yesBtn.addEventListener("click", onYes);
    noBtn.addEventListener("click", onNo);
  });
}

function openSidebar() {
  $("sidebar")?.classList.remove("-translate-x-full");
  $("sidebarOverlay")?.classList.remove("hidden");
}

function closeSidebar() {
  $("sidebar")?.classList.add("-translate-x-full");
  $("sidebarOverlay")?.classList.add("hidden");
}

async function loadAcademicYears() {
  const { data } = await supabase.from("academic_years").select("*").order("name", { ascending: false });
  state.academicYears = Array.isArray(data) ? data : [];
  const active = state.academicYears.find((y) => y.is_active);
  if ($("sidebarActiveYearBadge")) $("sidebarActiveYearBadge").textContent = active?.name || "-";
  if ($("ovActiveYear")) $("ovActiveYear").textContent = active?.name || "-";
  if ($("resActiveYear")) $("resActiveYear").textContent = active?.name || "-";
  syncDropdowns();
}

async function loadExams() {
  const { data } = await supabase.from("exams").select("*").order("id", { ascending: false });
  state.exams = Array.isArray(data) ? data : [];
  if ($("sidebarExamsCount")) $("sidebarExamsCount").textContent = String(state.exams.length);
  if ($("resExamCount")) $("resExamCount").textContent = String(state.exams.length);
  syncDropdowns();
}

async function loadProfiles() {
  let q = supabase.from("profiles").select("*").order("created_at", { ascending: false });
  if (state.currentProfile?.role === "okul") {
    q = q.eq("role", "ogrenci").eq("kurum_kodu", String(state.currentProfile.kurum_kodu || ""));
  }
  const { data } = await q;
  state.allProfiles = Array.isArray(data) ? data : [];
  if ($("profileCount")) $("profileCount").textContent = `${state.allProfiles.length} kayıt`;
  if ($("sidebarUsersCount")) $("sidebarUsersCount").textContent = String(state.allProfiles.length);
}

function syncDropdowns() {
  const activeYear = state.academicYears.find((y) => y.is_active);
  const upYear = $("resultUploadYearSelect");
  if (upYear) {
    upYear.innerHTML = `<option value="">Yıl seçin...</option>` +
      state.academicYears.map((y) => `<option value="${escapeHtml(y.id)}">${escapeHtml(y.name)}</option>`).join("");
    if (activeYear && !upYear.value) upYear.value = String(activeYear.id);
  }
  const fillExams = (el) => {
    if (!el) return;
    const prev = el.value || "all";
    el.innerHTML = `<option value="all">Tüm Sınavlar</option>` +
      state.exams.map((ex) => `<option value="${escapeHtml(ex.id)}">${escapeHtml(ex.sinav_adi || ex.name || "-")}</option>`).join("");
    el.value = prev;
  };
  const fillYears = (el) => {
    if (!el) return;
    const prev = el.value || "all";
    el.innerHTML = `<option value="all">Tüm Yıllar</option>` +
      state.academicYears.map((y) => `<option value="${escapeHtml(y.id)}">${escapeHtml(y.name)}</option>`).join("");
    el.value = prev;
  };
  fillExams($("resultFilterExamSelect"));
  fillExams($("analysisExamFilter"));
  fillYears($("analysisYearFilter"));
}

async function loadResults() {
  if (!state.currentProfile) return;
  const filterExam = $("resultFilterExamSelect")?.value;
  const selectedExam = filterExam && filterExam !== "all" ? state.exams.find((x) => String(x.id) === String(filterExam)) : null;
  const tables = selectedExam ? [getResultsTableName(selectedExam.tur || selectedExam.exam_type)] : ["tyt_results", "ayt_results"];
  const resList = await Promise.all(tables.map((t) => {
    let q = supabase.from(t).select("*");
    if (filterExam && filterExam !== "all") q = q.eq("exam_id", filterExam);
    if (state.currentProfile.role === "okul") q = q.eq("kurum_kodu", state.currentProfile.kurum_kodu || "");
    if (state.currentProfile.role === "ogrenci") {
      q = q.eq("kurum_kodu", state.currentProfile.kurum_kodu || "").eq("ogrenci_no", state.currentProfile.ogrenci_no || "");
    }
    return q;
  }));
  state.examResults = resList.flatMap((r) => r.data || []).sort((a, b) => toNum(b.puan ?? b.toplam_net) - toNum(a.puan ?? a.toplam_net));
  const n = state.examResults.length;
  if ($("statCount")) $("statCount").textContent = String(n);
  if ($("statAvgNet")) $("statAvgNet").textContent = n ? (state.examResults.reduce((a, r) => a + toNum(r.toplam_net), 0) / n).toFixed(2) : "0.00";
  if ($("statAvgPuan")) $("statAvgPuan").textContent = n ? (state.examResults.reduce((a, r) => a + toNum(r.puan ?? r.toplam_net), 0) / n).toFixed(2) : "0.00";
}

async function refreshAnalysis() {
  const examFilter = $("analysisExamFilter")?.value || "all";
  const yearFilter = $("analysisYearFilter")?.value || "all";
  const { rawRows, rows } = await loadAnalysisData({
    currentProfile: state.currentProfile,
    exams: state.exams,
    examFilter,
    yearFilter
  });
  state.analysisRawRows = rawRows;
  state.analysisRows = rows;
  if ($("anStatCount")) $("anStatCount").textContent = String(rows.length);
  if ($("anStatNet")) $("anStatNet").textContent = rows.length ? (rows.reduce((a, r) => a + toNum(r.toplam_net), 0) / rows.length).toFixed(2) : "0.00";
  if ($("anStatPuan")) $("anStatPuan").textContent = rows.length ? (rows.reduce((a, r) => a + toNum(r.puan ?? r.toplam_net), 0) / rows.length).toFixed(2) : "0.00";
}

function switchTab(name) {
  const tabs = ["overview", "users", "years", "exams", "answer-key", "results", "analysis"];
  const canAccessUsers = state.currentProfile?.role === "super" || state.currentProfile?.role === "okul";
  const target = name === "users" && !canAccessUsers ? "overview" : name;
  document.querySelectorAll("nav button[data-tab]").forEach((btn) => btn.classList.toggle("active", btn.dataset.tab === target));
  tabs.forEach((t) => $(`tab-${t}`)?.classList.toggle("hidden", t !== target));
  if ($("pageTitle")) $("pageTitle").textContent = target;
  if (target === "results") { syncDropdowns(); loadResults(); }
  if (target === "analysis") { syncDropdowns(); refreshAnalysis(); }
  closeSidebar();
}

async function enterApp() {
  const p = state.currentProfile;
  if (!p) return;
  $("authScreen")?.classList.add("hidden");
  $("appScreen")?.classList.remove("hidden");
  const isSuper = p.role === "super";
  const isOkul = p.role === "okul";
  if ($("sidebarUserName")) $("sidebarUserName").textContent = p.full_name || p.username;
  if ($("sidebarUserMeta")) $("sidebarUserMeta").textContent = p.username;
  if ($("sidebarRoleBadge")) $("sidebarRoleBadge").textContent = p.role;
  if ($("overviewRoleBadge")) $("overviewRoleBadge").textContent = p.role;
  if ($("ovUsername")) $("ovUsername").textContent = p.username || "-";
  if ($("ovLocation")) $("ovLocation").textContent = [p.il, p.ilce].filter(Boolean).join(" / ") || "-";
  if ($("ovKurum")) $("ovKurum").textContent = p.kurum_kodu || "-";
  if ($("ovOgrenciNo")) $("ovOgrenciNo").textContent = p.ogrenci_no || "-";
  if ($("resRoleScope")) $("resRoleScope").textContent = p.role || "-";
  if ($("navUsersBtn")) $("navUsersBtn").classList.toggle("hidden", !(isSuper || isOkul));
  if ($("uploadResultsCard")) $("uploadResultsCard").classList.toggle("hidden", !isSuper);
  if ($("btnDeleteExamResults")) $("btnDeleteExamResults").classList.toggle("hidden", !isSuper);

  const tasks = [loadAcademicYears(), loadExams()];
  if (isSuper || isOkul) tasks.push(loadProfiles());
  await Promise.allSettled(tasks);
  switchTab("overview");
}

applyTheme("dark");
["themeToggleAuth", "themeToggleApp"].forEach((id) =>
  $(id)?.addEventListener("click", () => applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark"))
);
$("btnOpenSidebar")?.addEventListener("click", openSidebar);
$("btnCloseSidebar")?.addEventListener("click", closeSidebar);
$("sidebarOverlay")?.addEventListener("click", closeSidebar);
document.querySelectorAll("nav button[data-tab]").forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));

$("analysisYearFilter")?.addEventListener("change", refreshAnalysis);
$("analysisExamFilter")?.addEventListener("change", refreshAnalysis);
$("btnRefreshAnalysis")?.addEventListener("click", refreshAnalysis);
$("btnPrintAnalysisStudentReportCard")?.addEventListener("click", async () => {
  if (!state.analysisRows.length) {
    showAlert($("analysisMsg"), "Yazdırılacak öğrenci karnesi bulunamadı.");
    return;
  }
  const opts = { exams: state.exams, analysisRawRows: state.analysisRawRows };
  if (state.currentProfile?.role === "ogrenci" || state.analysisRows.length === 1) {
    printStudentReportCard(state.analysisRows, opts);
    return;
  }
  if (await customConfirm(`${state.analysisRows.length} öğrenci için karne ayrı sayfalarda yazdırılsın mı?`)) {
    printStudentReportCard(state.analysisRows, opts);
  }
});

bindAuthEvents(enterApp);

const saved = loadSessionProfile();
if (saved?.is_active) {
  state.currentProfile = saved;
  await enterApp();
}
