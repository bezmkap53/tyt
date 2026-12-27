import { TAB_META } from "./config.js";
import { state } from "./state.js";
import { $, applyTheme, loadSessionProfile, showAlert, customConfirm } from "./utils.js";
import { bindAuthEvents } from "./auth.js";
import { loadAcademicYears, loadExams, loadProfiles, loadAnswerKeyForSelectedExam, loadResults, syncActiveYearUI, syncExamYearDropdowns, syncExamResultDropdowns, syncAnswerKeyExamDropdown, renderProfiles, renderAcademicYears, renderExams, bindAppEvents } from "./app.js";
import { syncAnalysisDropdowns, syncLocationFilterDropdowns, applyAnalysisFilters, loadAnalysis } from "./analysis.js";
import { printStudentReportCard } from "./reportCard.js";

function openSidebar() {
  $("sidebar")?.classList.remove("-translate-x-full");
  $("sidebarOverlay")?.classList.remove("hidden");
}
function closeSidebar() {
  $("sidebar")?.classList.add("-translate-x-full");
  $("sidebarOverlay")?.classList.add("hidden");
}

export function switchTab(name) {
  const tabs = ["overview", "users", "years", "exams", "answer-key", "results", "analysis"];
  const canAccessUsers = state.currentProfile?.role === "super" || state.currentProfile?.role === "okul";
  const target = name === "users" && !canAccessUsers ? "overview" : name;

  document.querySelectorAll("nav button[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === target);
  });
  tabs.forEach((t) => {
    const el = $(`tab-${t}`);
    if (el) el.classList.toggle("hidden", t !== target);
  });

  const meta = TAB_META[target] || TAB_META.overview;
  if ($("pageTitle")) $("pageTitle").textContent = meta.title;
  if ($("pageSubtitle")) $("pageSubtitle").textContent = meta.subtitle;

  if (target === "users") renderProfiles();
  else if (target === "years") renderAcademicYears();
  else if (target === "exams") { syncExamYearDropdowns(); renderExams(); }
  else if (target === "answer-key") { syncAnswerKeyExamDropdown(); loadAnswerKeyForSelectedExam(); }
  else if (target === "results") {
    syncActiveYearUI();
    syncExamResultDropdowns();
    if ($("resExamCount")) $("resExamCount").textContent = String(state.exams.length);
    loadResults();
  } else if (target === "analysis") {
    syncAnalysisDropdowns();
    loadAnalysis();
  }
  closeSidebar();
}

export async function enterApp() {
  $("authScreen")?.classList.add("hidden");
  $("appScreen")?.classList.remove("hidden");

  const p = state.currentProfile;
  const isSuper = p?.role === "super";
  const isOkul = p?.role === "okul";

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
  if ($("createUserCard")) $("createUserCard").classList.toggle("hidden", !isSuper);
  if ($("roleFilter")) $("roleFilter").classList.toggle("hidden", !isSuper);
  if ($("profilesCardTitle")) $("profilesCardTitle").textContent = isOkul ? "Okul Öğrencileri" : "Kullanıcı Profilleri";
  if ($("profilesCardSubtitle")) $("profilesCardSubtitle").classList.toggle("hidden", !isOkul);

  if ($("createYearCard")) $("createYearCard").classList.toggle("hidden", !isSuper);
  if ($("yearsActionHeader")) $("yearsActionHeader").classList.toggle("hidden", !isSuper);
  if ($("createExamCard")) $("createExamCard").classList.toggle("hidden", !isSuper);
  if ($("examsActionHeader")) $("examsActionHeader").classList.toggle("hidden", !isSuper);

  ["btnSaveAnswerKey", "btnGenerateBFromA", "btnDeleteAnswerKey"].forEach((id) => {
    const el = $(id);
    if (el) { el.disabled = !isSuper; el.classList.toggle("hidden", !isSuper); }
  });
  if ($("answerKeySubtitle")) {
    $("answerKeySubtitle").textContent = isSuper
      ? "Seçilen sınav için A ve B kitapçığı cevaplarını düzenleyin · public.exam_answer_keys (Supabase)"
      : "Cevap anahtarı salt okunurdur. Sadece görüntüleyebilir ve yazdırabilirsiniz.";
  }
  if ($("uploadResultsCard")) $("uploadResultsCard").classList.toggle("hidden", !isSuper);
  if ($("btnDeleteExamResults")) $("btnDeleteExamResults").classList.toggle("hidden", !isSuper);

  const tasks = [loadAcademicYears(), loadExams()];
  if (isSuper || isOkul) tasks.push(loadProfiles());
  await Promise.allSettled(tasks);

  switchTab("overview");
}

applyTheme("dark");
["themeToggleAuth", "themeToggleApp"].forEach((id) => {
  $(id)?.addEventListener("click", () => {
    applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
  });
});

$("btnOpenSidebar")?.addEventListener("click", openSidebar);
$("btnCloseSidebar")?.addEventListener("click", closeSidebar);
$("sidebarOverlay")?.addEventListener("click", closeSidebar);
document.querySelectorAll("nav button[data-tab]").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

$("analysisYearFilter")?.addEventListener("change", () => { syncAnalysisDropdowns(); loadAnalysis(); });
$("analysisExamFilter")?.addEventListener("change", loadAnalysis);
$("analysisCityFilter")?.addEventListener("change", () => {
  if ($("analysisDistrictFilter")) $("analysisDistrictFilter").value = "all";
  if ($("analysisSchoolFilter")) $("analysisSchoolFilter").value = "all";
  syncLocationFilterDropdowns(); applyAnalysisFilters();
});
$("analysisDistrictFilter")?.addEventListener("change", () => {
  if ($("analysisSchoolFilter")) $("analysisSchoolFilter").value = "all";
  syncLocationFilterDropdowns(); applyAnalysisFilters();
});
$("analysisSchoolFilter")?.addEventListener("change", () => {
  if ($("analysisClassFilter")) $("analysisClassFilter").value = "all";
  if ($("analysisSectionFilter")) $("analysisSectionFilter").value = "all";
  syncLocationFilterDropdowns(); applyAnalysisFilters();
});
$("analysisClassFilter")?.addEventListener("change", () => {
  if ($("analysisSectionFilter")) $("analysisSectionFilter").value = "all";
  syncLocationFilterDropdowns(); applyAnalysisFilters();
});
$("analysisSectionFilter")?.addEventListener("change", applyAnalysisFilters);
$("btnRefreshAnalysis")?.addEventListener("click", loadAnalysis);

$("btnPrintAnalysisStudentReportCard")?.addEventListener("click", async () => {
  if (!state.analysisRows.length) { showAlert($("analysisMsg"), "Yazdırılacak öğrenci karnesi bulunamadı."); return; }
  if (state.currentProfile?.role === "ogrenci" || state.analysisRows.length === 1) {
    printStudentReportCard(state.analysisRows); return;
  }
  if (!(await customConfirm(`${state.analysisRows.length} öğrenci için karne ayrı sayfalarda yazdırılsın mı?`))) return;
  printStudentReportCard(state.analysisRows);
});

bindAuthEvents(enterApp);
bindAppEvents();

const saved = loadSessionProfile();
if (saved?.is_active) {
  state.currentProfile = saved;
  await enterApp();
}
