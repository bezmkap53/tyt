import { supabase, TAB_META, TYT_SUBJECTS, AYT_SUBJECTS } from "./config.js";
import { state } from "./state.js";
import {
  $,
  customConfirm,
  normalizeSlug,
  escapeHtml,
  toNum,
  formatDateTR,
  parseSinifSube,
  formatSinifSube,
  showAlert,
  hideAlert,
  getResultsTableName,
  calculateTytScore,
  buildSubjectKeys,
  getField
} from "./utils.js";
import { syncAnalysisDropdowns, loadAnalysis } from "./analysis.js";

export function getActiveAcademicYear() {
  return state.academicYears.find((y) => y.is_active) || null;
}

export function syncActiveYearUI() {
  const active = getActiveAcademicYear();
  const label = active ? active.name : "-";
  if ($("sidebarActiveYearBadge")) $("sidebarActiveYearBadge").textContent = label;
  if ($("ovActiveYear")) $("ovActiveYear").textContent = label;
  if ($("resActiveYear")) $("resActiveYear").textContent = label;
}

export function getAcademicYearNameById(id, fallbackName = null) {
  if (fallbackName) return fallbackName;
  return state.academicYears.find((y) => String(y.id) === String(id))?.name || "-";
}

function openSidebar() {
  $("sidebar")?.classList.remove("-translate-x-full");
  $("sidebarOverlay")?.classList.remove("hidden");
}

function closeSidebar() {
  $("sidebar")?.classList.add("-translate-x-full");
  $("sidebarOverlay")?.classList.add("hidden");
}

export async function enterApp() {
  $("authScreen")?.classList.add("hidden");
  $("appScreen")?.classList.remove("hidden");

  const isSuper = state.currentProfile?.role === "super";
  const isOkul = state.currentProfile?.role === "okul";

  if ($("sidebarUserName")) $("sidebarUserName").textContent = state.currentProfile.full_name || state.currentProfile.username;
  if ($("sidebarUserMeta")) $("sidebarUserMeta").textContent = state.currentProfile.username;
  if ($("sidebarRoleBadge")) $("sidebarRoleBadge").textContent = state.currentProfile.role;

  if ($("overviewRoleBadge")) $("overviewRoleBadge").textContent = state.currentProfile.role;
  if ($("ovUsername")) $("ovUsername").textContent = state.currentProfile.username || "-";
  if ($("ovLocation")) $("ovLocation").textContent = [state.currentProfile.il, state.currentProfile.ilce].filter(Boolean).join(" / ") || "-";
  if ($("ovKurum")) $("ovKurum").textContent = state.currentProfile.kurum_kodu || "-";
  if ($("ovOgrenciNo")) $("ovOgrenciNo").textContent = state.currentProfile.ogrenci_no || "-";
  if ($("resRoleScope")) $("resRoleScope").textContent = state.currentProfile.role || "-";

  if ($("navUsersBtn")) $("navUsersBtn").classList.toggle("hidden", !(isSuper || isOkul));
  if ($("createUserCard")) $("createUserCard").classList.toggle("hidden", !isSuper);
  if ($("roleFilter")) $("roleFilter").classList.toggle("hidden", !isSuper);
  if ($("profilesCardTitle")) $("profilesCardTitle").textContent = isOkul ? "Okul Öğrencileri" : "Kullanıcı Profilleri";
  if ($("profilesCardSubtitle")) $("profilesCardSubtitle").classList.toggle("hidden", !isOkul);

  if ($("createYearCard")) $("createYearCard").classList.toggle("hidden", !isSuper);
  if ($("yearsActionHeader")) $("yearsActionHeader").classList.toggle("hidden", !isSuper);

  if ($("createExamCard")) $("createExamCard").classList.toggle("hidden", !isSuper);
  if ($("examsActionHeader")) $("examsActionHeader").classList.toggle("hidden", !isSuper);
  if ($("btnSaveAnswerKey")) {
    $("btnSaveAnswerKey").disabled = !isSuper;
    $("btnSaveAnswerKey").classList.toggle("hidden", !isSuper);
  }
  if ($("btnGenerateBFromA")) {
    $("btnGenerateBFromA").disabled = !isSuper;
    $("btnGenerateBFromA").classList.toggle("hidden", !isSuper);
  }
  if ($("btnDeleteAnswerKey")) {
    $("btnDeleteAnswerKey").disabled = !isSuper;
    $("btnDeleteAnswerKey").classList.toggle("hidden", !isSuper);
  }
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

  if (target === "users") {
    renderProfiles();
  } else if (target === "years") {
    renderAcademicYears();
  } else if (target === "exams") {
    syncExamYearDropdowns();
    renderExams();
  } else if (target === "answer-key") {
    syncAnswerKeyExamDropdown();
    loadAnswerKeyForSelectedExam();
  } else if (target === "results") {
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

// --- EĞİTİM ÖĞRETİM YILI ---
export async function loadAcademicYears() {
  const { data, error } = await supabase
    .from("academic_years")
    .select("*")
    .order("name", { ascending: false });

  if (error) {
    showAlert($("yearFormMsg"), "Supabase okuma hatası (academic_years): " + error.message);
    state.academicYears = [];
    renderAcademicYears();
    return;
  }

  state.academicYears = Array.isArray(data) ? data : [];
  renderAcademicYears();
}

async function saveAcademicYearDirect(name, isActive) {
  const cleanName = String(name || "").trim();
  if (!cleanName) return { ok: false, message: "Dönem adı boş olamaz." };

  if (isActive) {
    const { error: clearErr } = await supabase
      .from("academic_years")
      .update({ is_active: false })
      .eq("is_active", true);
    if (clearErr) return { ok: false, message: "Supabase aktif yıl sıfırlama hatası: " + clearErr.message };
  }

  const { error } = await supabase
    .from("academic_years")
    .upsert({ name: cleanName, is_active: isActive }, { onConflict: "name" });

  if (error) return { ok: false, message: "Supabase kayıt hatası (academic_years): " + error.message };
  return { ok: true };
}

function renderAcademicYears() {
  const isSuper = state.currentProfile?.role === "super";
  if ($("createYearCard")) $("createYearCard").classList.toggle("hidden", !isSuper);
  if ($("yearsActionHeader")) $("yearsActionHeader").classList.toggle("hidden", !isSuper);
  if ($("yearsCount")) $("yearsCount").textContent = `${state.academicYears.length} kayıt`;

  syncActiveYearUI();
  syncExamYearDropdowns();

  const tbody = $("yearsBody");
  if (!tbody) return;

  if (!state.academicYears.length) {
    tbody.innerHTML = `<tr><td colspan="${isSuper ? 3 : 2}" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Kayıt bulunamadı.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.academicYears.map((y) => {
    const badge = y.is_active
      ? `<span class="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400 border border-emerald-500/30">Aktif</span>`
      : `<span class="rounded-full px-2.5 py-0.5 text-xs font-medium" style="background: var(--surface-2); color: var(--muted);">Pasif</span>`;

    const actionCell = isSuper
      ? `<td class="py-2.5 px-3.5 text-right whitespace-nowrap space-x-1.5">
          ${!y.is_active ? `<button type="button" data-yr-activate="${escapeHtml(y.id)}" class="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 transition cursor-pointer">Aktif Yap</button>` : ""}
          ${!y.is_active ? `<button type="button" data-yr-del="${escapeHtml(y.id)}" class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 transition cursor-pointer">Sil</button>` : ""}
        </td>`
      : "";

    return `
      <tr class="hover:bg-sky-500/5 transition">
        <td class="py-2.5 px-3.5 font-mono font-semibold">${escapeHtml(y.name)}</td>
        <td class="py-2.5 px-3.5">${badge}</td>
        ${actionCell}
      </tr>
    `;
  }).join("");

  if (isSuper) {
    tbody.querySelectorAll("[data-yr-activate]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.yrActivate;
        const target = state.academicYears.find((y) => y.id === id);
        hideAlert($("yearFormMsg"));

        const { error: e1 } = await supabase.from("academic_years").update({ is_active: false }).eq("is_active", true);
        if (e1) { showAlert($("yearFormMsg"), "Supabase güncelleme hatası: " + e1.message); return; }

        const { error: e2 } = await supabase.from("academic_years").update({ is_active: true }).eq("id", id);
        if (e2) { showAlert($("yearFormMsg"), "Supabase güncelleme hatası: " + e2.message); return; }

        showAlert($("yearFormMsg"), `"${target?.name || id}" aktif yapıldı.`, true);
        await loadAcademicYears();
      });
    });

    tbody.querySelectorAll("[data-yr-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const target = state.academicYears.find((y) => y.id === btn.dataset.yrDel);
        if (!target || target.is_active) {
          showAlert($("yearFormMsg"), "Aktif eğitim öğretim yılı silinemez.");
          return;
        }
        hideAlert($("yearFormMsg"));

        const { error } = await supabase.from("academic_years").delete().eq("id", target.id);
        if (error) { showAlert($("yearFormMsg"), "Supabase silme hatası: " + error.message); return; }

        showAlert($("yearFormMsg"), `"${target.name}" silindi.`, true);
        await loadAcademicYears();
        await loadExams();
      });
    });
  }
}

// --- SINAVLAR ---
function syncExamYearDropdowns() {
  const activeYear = getActiveAcademicYear();
  const createSel = $("examYearSelect");
  const filterSel = $("examYearFilter");

  if (createSel) {
    const prev = createSel.value;
    createSel.innerHTML = state.academicYears
      .map((y) => `<option value="${escapeHtml(y.id)}">${escapeHtml(y.name)}${y.is_active ? " (Aktif)" : ""}</option>`)
      .join("");
    if (prev && state.academicYears.some((y) => String(y.id) === String(prev))) createSel.value = prev;
    else if (activeYear) createSel.value = activeYear.id;
  }

  if (filterSel) {
    const prev = filterSel.value || "all";
    filterSel.innerHTML =
      `<option value="all">Tüm Yıllar</option>` +
      state.academicYears.map((y) => `<option value="${escapeHtml(y.id)}">${escapeHtml(y.name)}</option>`).join("");
    filterSel.value = prev === "all" || state.academicYears.some((y) => String(y.id) === String(prev)) ? prev : "all";
  }

  syncExamResultDropdowns();
  syncAnswerKeyExamDropdown();
}

function syncExamResultDropdowns() {
  const activeYear = getActiveAcademicYear();
  const uploadYearSel = $("resultUploadYearSelect");
  if (uploadYearSel) {
    const prevYear = uploadYearSel.value;
    uploadYearSel.innerHTML =
      `<option value="">Yıl seçin...</option>` +
      state.academicYears.map((y) => `<option value="${escapeHtml(y.id)}">${escapeHtml(y.name)}${y.is_active ? " (Aktif)" : ""}</option>`).join("");
    if (prevYear && state.academicYears.some((y) => String(y.id) === String(prevYear))) uploadYearSel.value = prevYear;
    else if (activeYear) uploadYearSel.value = activeYear.id;
  }

  const selectedYearId = uploadYearSel?.value || "";
  const selectedYearObj = selectedYearId ? state.academicYears.find((y) => String(y.id) === String(selectedYearId)) : null;

  const filteredUploadExams = selectedYearId
    ? state.exams.filter((ex) => {
        const idMatch = ex.academic_year_id != null && String(ex.academic_year_id) === String(selectedYearId);
        const nameMatch = Boolean(selectedYearObj && ex.akademik_yil && String(ex.akademik_yil) === String(selectedYearObj.name));
        return idMatch || nameMatch;
      })
    : [];

  const buildOpts = (list) => list.map((ex) => {
    const eName = ex.sinav_adi || ex.name || "-";
    const eType = ex.tur || ex.sinav_turu || ex.exam_type || "";
    const yr = getAcademicYearNameById(ex.academic_year_id, ex.akademik_yil);
    return `<option value="${escapeHtml(ex.id)}">${escapeHtml(eName)}${eType ? ` (${escapeHtml(eType)})` : ""}${yr !== "-" ? ` · ${escapeHtml(yr)}` : ""}</option>`;
  }).join("");

  const uploadSel = $("resultUploadExamSelect");
  if (uploadSel) {
    const prev = uploadSel.value;
    if (!selectedYearId) {
      uploadSel.innerHTML = `<option value="">Önce akademik yıl seçin</option>`;
      uploadSel.disabled = true;
    } else if (!filteredUploadExams.length) {
      uploadSel.innerHTML = `<option value="">Bu yılda sınav bulunamadı</option>`;
      uploadSel.disabled = true;
    } else {
      uploadSel.innerHTML = buildOpts(filteredUploadExams);
      uploadSel.disabled = false;
      if (prev && filteredUploadExams.some((ex) => String(ex.id) === String(prev))) uploadSel.value = prev;
    }
  }

  const filterSel = $("resultFilterExamSelect");
  if (filterSel) {
    const prev = filterSel.value || "all";
    filterSel.innerHTML = `<option value="all">Tüm Sınavlar</option>` + buildOpts(state.exams);
    filterSel.value = prev === "all" || state.exams.some((ex) => String(ex.id) === String(prev)) ? prev : "all";
  }

  const fileInput = $("excelFileInput");
  if (fileInput) fileInput.disabled = !uploadSel?.value || uploadSel.disabled;
}

export async function loadExams() {
  const { data, error } = await supabase.from("exams").select("*").order("id", { ascending: false });

  if (error) {
    showAlert($("examFormMsg"), "Supabase okuma hatası (exams): " + error.message);
    state.exams = [];
    if ($("sidebarExamsCount")) $("sidebarExamsCount").textContent = "0";
    if ($("resExamCount")) $("resExamCount").textContent = "0";
    syncExamResultDropdowns();
    syncAnswerKeyExamDropdown();
    renderExams();
    return;
  }

  state.exams = Array.isArray(data) ? data : [];
  if ($("sidebarExamsCount")) $("sidebarExamsCount").textContent = String(state.exams.length);
  if ($("resExamCount")) $("resExamCount").textContent = String(state.exams.length);
  syncExamResultDropdowns();
  syncAnswerKeyExamDropdown();
  renderExams();
}

function renderExams() {
  const isSuper = state.currentProfile?.role === "super";
  if ($("createExamCard")) $("createExamCard").classList.toggle("hidden", !isSuper);
  if ($("examsActionHeader")) $("examsActionHeader").classList.toggle("hidden", !isSuper);

  const filterVal = $("examYearFilter")?.value || "all";
  const selectedYrObj = filterVal !== "all" ? state.academicYears.find((y) => String(y.id) === String(filterVal)) : null;

  const rows = filterVal === "all"
    ? state.exams
    : state.exams.filter((ex) => {
        const idMatch = ex.academic_year_id != null && String(ex.academic_year_id) === String(filterVal);
        const nameMatch = Boolean(selectedYrObj && ex.akademik_yil && String(ex.akademik_yil) === String(selectedYrObj.name));
        return idMatch || nameMatch;
      });

  if ($("examsCount")) {
    $("examsCount").textContent = filterVal === "all" ? `${rows.length} kayıt` : `${rows.length} / ${state.exams.length} kayıt`;
  }

  const tbody = $("examsBody");
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="${isSuper ? 5 : 4}" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Kayıtlı sınav bulunamadı.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map((ex) => {
    const eType = ex.tur || ex.sinav_turu || ex.exam_type || "TYT";
    const badge = eType === "TYT"
      ? `<span class="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-400 border border-sky-500/30">TYT</span>`
      : `<span class="rounded-full bg-violet-500/15 px-2.5 py-0.5 text-xs font-semibold text-violet-400 border border-violet-500/30">AYT</span>`;

    const actionCell = isSuper
      ? `<td class="py-2.5 px-3.5 text-right whitespace-nowrap">
          <button type="button" data-ex-del="${escapeHtml(ex.id)}" class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 transition cursor-pointer">Sil</button>
        </td>`
      : "";

    return `
      <tr class="hover:bg-sky-500/5 transition">
        <td class="py-2.5 px-3.5 font-medium">${escapeHtml(ex.sinav_adi || ex.name || "-")}</td>
        <td class="py-2.5 px-3.5">${badge}</td>
        <td class="py-2.5 px-3.5 font-mono text-xs">${escapeHtml(getAcademicYearNameById(ex.academic_year_id, ex.akademik_yil))}</td>
        <td class="py-2.5 px-3.5 font-mono text-xs">${escapeHtml(formatDateTR(ex.tarih || ex.sinav_tarihi || ex.exam_date))}</td>
        ${actionCell}
      </tr>
    `;
  }).join("");

  if (isSuper) {
    tbody.querySelectorAll("[data-ex-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.exDel;
        const targetExam = state.exams.find((x) => String(x.id) === String(id));
        const examName = targetExam ? (targetExam.sinav_adi || targetExam.name || "Seçili sınav") : "Seçili sınav";
        if (!(await customConfirm(`"${examName}" sınavı ile bu sınava ait tüm öğrenci sonuçları ve cevap anahtarı silinecek. Emin misiniz?`))) {
          return;
        }
        hideAlert($("examFormMsg"));

        const [tytRes, aytRes, keyRes] = await Promise.all([
          supabase.from("tyt_results").delete().eq("exam_id", String(id)),
          supabase.from("ayt_results").delete().eq("exam_id", String(id)),
          supabase.from("exam_answer_keys").delete().eq("exam_id", String(id))
        ]);
        const subErrors = [];
        if (tytRes.error) subErrors.push("tyt_results: " + tytRes.error.message);
        if (aytRes.error) subErrors.push("ayt_results: " + aytRes.error.message);
        if (keyRes.error) subErrors.push("exam_answer_keys: " + keyRes.error.message);
        if (subErrors.length) {
          showAlert($("examFormMsg"), "İlişkili kayıt silme hatası: " + subErrors.join(" | "));
          return;
        }

        const { error } = await supabase.from("exams").delete().eq("id", id);
        if (error) { showAlert($("examFormMsg"), "Supabase silme hatası: " + error.message); return; }

        showAlert($("examFormMsg"), "Sınav, bu sınava ait öğrenci sonuçları ve cevap anahtarı silindi.", true);
        await loadExams();
        await loadResults();
        await loadAnalysis();
      });
    });
  }
}

// --- CEVAP ANAHTARI ---
function buildDefaultKeyRows(examType) {
  const subjects = String(examType || "TYT").toUpperCase() === "AYT" ? AYT_SUBJECTS : TYT_SUBJECTS;
  const opts = ["A", "B", "C", "D", "E"];
  const rows = [];
  let qNo = 1;
  subjects.forEach((s) => {
    for (let i = 1; i <= s.max; i++) {
      const colName = `${s.label} ${i}`;
      const ansA = opts[(qNo - 1) % 5];
      const matchA = i < s.max ? `${s.label} ${i + 1}` : `${s.label} 1`;
      rows.push({
        q_no: qNo,
        ders: s.label,
        col_name: colName,
        ans_a: ansA,
        match_a: matchA,
        ans_b: "",
        kazanim: ""
      });
      qNo++;
    }
  });
  return rows;
}

function syncAnswerKeyExamDropdown() {
  const sel = $("answerKeyExamSelect");
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML =
    `<option value="">Sınav seçin...</option>` +
    state.exams.map((ex) => {
      const eName = ex.sinav_adi || ex.name || "-";
      const eType = ex.tur || ex.sinav_turu || ex.exam_type || "TYT";
      return `<option value="${escapeHtml(ex.id)}">${escapeHtml(eName)} (${escapeHtml(eType)})</option>`;
    }).join("");
  if (prev && state.exams.some((ex) => String(ex.id) === String(prev))) sel.value = prev;
  else if (state.exams.length) sel.value = String(state.exams[0].id);
}

function renderAnswerKeyTable() {
  const tbody = $("answerKeyBody");
  if (!tbody) return;
  const isSuper = state.currentProfile?.role === "super";

  if (!state.currentAnswerKeyRows.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Bu sınav için Supabase'de kayıtlı cevap anahtarı bulunmuyor.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.currentAnswerKeyRows.map((r, idx) => `
    <tr class="hover:bg-sky-500/5 transition">
      <td class="py-1.5 px-3.5 font-mono text-xs">${r.q_no}</td>
      <td class="py-1.5 px-3.5 text-xs">${escapeHtml(r.ders)}</td>
      <td class="py-1.5 px-3.5 font-mono text-xs">${escapeHtml(r.col_name)}</td>
      <td class="py-1.5 px-3.5">
        ${isSuper
          ? `<input type="text" maxlength="1" data-ak-idx="${idx}" data-ak-field="ans_a" value="${escapeHtml(r.ans_a || "")}" class="field w-14 rounded-lg px-2 py-1 text-center font-mono uppercase text-xs" />`
          : `<span class="inline-block min-w-[2rem] text-center font-mono font-semibold text-xs">${escapeHtml(r.ans_a || "-")}</span>`}
      </td>
      <td class="py-1.5 px-3.5">
        ${isSuper
          ? `<input type="text" data-ak-idx="${idx}" data-ak-field="match_a" value="${escapeHtml(r.match_a || "")}" class="field w-44 rounded-lg px-2 py-1 font-mono text-xs" />`
          : `<span class="font-mono text-xs">${escapeHtml(r.match_a || "-")}</span>`}
      </td>
      <td class="py-1.5 px-3.5">
        ${isSuper
          ? `<input type="text" maxlength="1" data-ak-idx="${idx}" data-ak-field="ans_b" value="${escapeHtml(r.ans_b || "")}" class="field w-14 rounded-lg px-2 py-1 text-center font-mono uppercase text-xs" />`
          : `<span class="inline-block min-w-[2rem] text-center font-mono font-semibold text-xs">${escapeHtml(r.ans_b || "-")}</span>`}
      </td>
      <td class="py-1.5 px-3.5">
        ${isSuper
          ? `<input type="text" data-ak-idx="${idx}" data-ak-field="kazanim" value="${escapeHtml(r.kazanim || "")}" placeholder="Kazanım girin..." class="field w-64 rounded-lg px-2 py-1 text-xs" />`
          : `<span class="text-xs">${escapeHtml(r.kazanim || "-")}</span>`}
      </td>
    </tr>
  `).join("");

  if (isSuper) {
    tbody.querySelectorAll("[data-ak-idx]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const i = Number(inp.dataset.akIdx);
        const f = inp.dataset.akField;
        if (!state.currentAnswerKeyRows[i]) return;
        state.currentAnswerKeyRows[i][f] = (f === "match_a" || f === "kazanim") ? inp.value : inp.value.toUpperCase();
      });
    });
  }
}

async function loadAnswerKeyForExamId(examId) {
  if (!examId) {
    state.currentAnswerKeyRows = [];
    renderAnswerKeyTable();
    return null;
  }

  const { data, error } = await supabase
    .from("exam_answer_keys")
    .select("rows_json")
    .eq("exam_id", String(examId))
    .maybeSingle();

  if (error) {
    showAlert($("answerKeyMsg"), "Supabase cevap anahtarı okuma hatası: " + error.message);
    state.currentAnswerKeyRows = [];
    renderAnswerKeyTable();
    return null;
  }

  if (Array.isArray(data?.rows_json) && data.rows_json.length) {
    state.currentAnswerKeyRows = data.rows_json;
    renderAnswerKeyTable();
    return state.currentAnswerKeyRows;
  }

  state.currentAnswerKeyRows = [];
  renderAnswerKeyTable();
  return null;
}

async function loadAnswerKeyForSelectedExam() {
  hideAlert($("answerKeyMsg"));
  const examId = $("answerKeyExamSelect")?.value || "";
  await loadAnswerKeyForExamId(examId);
}

// --- SONUÇLAR ---
async function ensureStudentProfilesExist(records) {
  if (!Array.isArray(records) || !records.length) return { created: 0, error: null };

  const candidateMap = new Map();
  records.forEach((rec) => {
    const k = normalizeSlug(rec.kurum_kodu);
    const o = normalizeSlug(rec.ogrenci_no);
    if (!k || !o) return;
    const username = `${k}_${o}`;
    const parsedClass = parseSinifSube(rec.sinif, rec.sube);
    if (!candidateMap.has(username)) {
      candidateMap.set(username, {
        role: "ogrenci",
        username,
        full_name: rec.ad_soyad || rec.ogrenci_no,
        password: "123456",
        il: rec.il || "Rize",
        ilce: rec.ilce || null,
        kurum_kodu: String(rec.kurum_kodu).trim(),
        ogrenci_no: String(rec.ogrenci_no).trim(),
        sinif: parsedClass.sinif,
        sube: parsedClass.sube,
        is_active: true
      });
    }
  });

  const usernames = [...candidateMap.keys()];
  if (!usernames.length) return { created: 0, error: null };

  const { data: existingRows, error: checkErr } = await supabase.from("profiles").select("username").in("username", usernames);
  if (checkErr) return { created: 0, error: checkErr.message };

  const existingSet = new Set((existingRows || []).map((r) => String(r.username)));
  const missingUsernames = usernames.filter((u) => !existingSet.has(u));
  if (!missingUsernames.length) return { created: 0, error: null };

  let createdCount = 0;
  const rpcFailures = [];
  for (const u of missingUsernames) {
    const rec = candidateMap.get(u);
    let { error: rpcErr } = await supabase.rpc("create_student_profile", {
      p_username: rec.username,
      p_full_name: rec.full_name,
      p_password: rec.password,
      p_il: rec.il,
      p_ilce: rec.ilce,
      p_kurum_kodu: rec.kurum_kodu,
      p_ogrenci_no: rec.ogrenci_no,
      p_sinif: rec.sinif,
      p_sube: rec.sube
    });
    if (rpcErr && /function .*create_student_profile/i.test(rpcErr.message || "")) {
      const fallbackRpc = await supabase.rpc("create_student_profile", {
        p_username: rec.username,
        p_full_name: rec.full_name,
        p_password: rec.password,
        p_il: rec.il,
        p_ilce: rec.ilce,
        p_kurum_kodu: rec.kurum_kodu,
        p_ogrenci_no: rec.ogrenci_no
      });
      rpcErr = fallbackRpc.error;
    }
    if (!rpcErr) createdCount++;
    else rpcFailures.push({ u, rec, rpcErr });
  }

  if (!rpcFailures.length) return { created: createdCount, error: null };

  const toInsert = rpcFailures.map(({ rec }) => ({
    id: (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function")
      ? crypto.randomUUID()
      : `stu_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
    ...rec
  }));

  const { error: insErr } = await supabase.from("profiles").insert(toInsert);
  if (insErr) {
    if (String(insErr.message || "").includes("profiles_id_fkey")) {
      return { created: createdCount, error: "profiles_id_fkey kısıtı nedeniyle tarayıcıdan doğrudan öğrenci profili eklenemedi." };
    }
    return { created: createdCount, error: insErr.message };
  }

  return { created: createdCount + toInsert.length, error: null };
}

export async function loadResults() {
  if (!state.currentProfile) return;

  const filterExam = $("resultFilterExamSelect")?.value;
  const selectedExam = filterExam && filterExam !== "all" ? state.exams.find((x) => String(x.id) === String(filterExam)) : null;

  const tablesToQuery = selectedExam
    ? [getResultsTableName(selectedExam.tur || selectedExam.sinav_turu || selectedExam.exam_type)]
    : ["tyt_results", "ayt_results"];

  const applyFilters = (tableName) => {
    let q = supabase.from(tableName).select("*");
    if (filterExam && filterExam !== "all") q = q.eq("exam_id", filterExam);
    if (state.currentProfile.role === "il" && state.currentProfile.il) q = q.eq("il", state.currentProfile.il);
    if (state.currentProfile.role === "ilce" && state.currentProfile.ilce) q = q.eq("ilce", state.currentProfile.ilce);
    if (state.currentProfile.role === "okul" && state.currentProfile.kurum_kodu) q = q.eq("kurum_kodu", state.currentProfile.kurum_kodu);
    if (state.currentProfile.role === "ogrenci") {
      q = q.eq("kurum_kodu", state.currentProfile.kurum_kodu || "").eq("ogrenci_no", state.currentProfile.ogrenci_no || "");
    }
    return q;
  };

  const responses = await Promise.all(tablesToQuery.map((t) => applyFilters(t)));
  const combined = [];
  const errors = [];
  responses.forEach((res) => {
    if (res.error) errors.push(res.error.message);
    else if (Array.isArray(res.data)) combined.push(...res.data);
  });
  if (errors.length) showAlert($("resultMsg"), "Supabase okuma hatası: " + errors.join(" | "));
  state.examResults = combined.sort((a, b) => toNum(b.puan ?? b.toplam_net) - toNum(a.puan ?? a.toplam_net));
  renderResults();
}

function renderResults() {
  const n = state.examResults.length;
  const sumD = state.examResults.reduce((acc, r) => acc + toNum(r.toplam_dogru), 0);
  const sumY = state.examResults.reduce((acc, r) => acc + toNum(r.toplam_yanlis), 0);
  const sumNet = state.examResults.reduce((acc, r) => acc + toNum(r.toplam_net), 0);
  const sumP = state.examResults.reduce((acc, r) => acc + toNum(r.puan ?? r.toplam_net), 0);

  if ($("statCount")) $("statCount").textContent = String(n);
  if ($("statAvgDogru")) $("statAvgDogru").textContent = n ? (sumD / n).toFixed(2) : "0.00";
  if ($("statAvgYanlis")) $("statAvgYanlis").textContent = n ? (sumY / n).toFixed(2) : "0.00";
  if ($("statAvgNet")) $("statAvgNet").textContent = n ? (sumNet / n).toFixed(2) : "0.00";
  if ($("statAvgPuan")) $("statAvgPuan").textContent = n ? (sumP / n).toFixed(2) : "0.00";

  const tbody = $("resultsBody");
  if (!tbody) return;

  if (!n) {
    tbody.innerHTML = `<tr><td colspan="9" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Sonuç kaydı bulunamadı.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.examResults.map((r, i) => {
    const isTyt = String(r.sinav_turu || "").toUpperCase() === "TYT" || (!r.sinav_turu && r.ders_detay && typeof r.ders_detay === "object" && "Türkçe" in r.ders_detay);
    const puanVal = isTyt ? calculateTytScore(r.ders_detay, r.toplam_net) : (r.puan ?? r.toplam_net);
    return `
      <tr class="hover:bg-sky-500/5 transition">
        <td class="py-2 px-3.5 font-mono font-bold">${i + 1}</td>
        <td class="py-2 px-3.5">
          <div class="font-medium">${escapeHtml(r.ad_soyad || "-")}</div>
          <div class="text-[11px] font-mono" style="color: var(--muted);">No: ${escapeHtml(r.ogrenci_no || "-")}</div>
        </td>
        <td class="py-2 px-3.5">
          <div>${escapeHtml(r.okul_adi || "-")}</div>
          <div class="text-[11px] font-mono" style="color: var(--muted);">Kod: ${escapeHtml(r.kurum_kodu || "-")}</div>
        </td>
        <td class="py-2 px-3.5 text-xs">${escapeHtml([r.il, r.ilce].filter(Boolean).join(" / ") || "-")}</td>
        <td class="py-2 px-3.5 font-mono text-xs">${escapeHtml(r.sinif || "-")}</td>
        <td class="py-2 px-3.5 font-mono text-xs">${toNum(r.toplam_dogru)}</td>
        <td class="py-2 px-3.5 font-mono text-xs">${toNum(r.toplam_yanlis)}</td>
        <td class="py-2 px-3.5 font-mono font-semibold text-sky-400">${toNum(r.toplam_net).toFixed(2)}</td>
        <td class="py-2 px-3.5 font-mono font-semibold">${toNum(puanVal).toFixed(2)}</td>
      </tr>
    `;
  }).join("");
}

// --- KULLANICILAR ---
function syncNewUserForm() {
  const role = $("newRole")?.value;
  const il = normalizeSlug($("newIl")?.value);
  const ilce = normalizeSlug($("newIlce")?.value);
  const kurum = normalizeSlug($("newKurum")?.value);
  const ogrenci = normalizeSlug($("newOgrenciNo")?.value);

  if ($("newIlce")) $("newIlce").disabled = role === "il" || role === "super";
  if ($("newKurum")) $("newKurum").disabled = role === "il" || role === "ilce" || role === "super";
  if ($("newOgrenciNo")) $("newOgrenciNo").disabled = role !== "ogrenci";
  if ($("studentClassFields")) $("studentClassFields").classList.toggle("hidden", role !== "ogrenci");
  if ($("newSinif")) $("newSinif").disabled = role !== "ogrenci";
  if ($("newSube")) $("newSube").disabled = role !== "ogrenci";

  let u = "";
  if (role === "super") u = "superadmin";
  else if (role === "il") u = il;
  else if (role === "ilce") u = ilce;
  else if (role === "okul") u = kurum;
  else if (role === "ogrenci") u = kurum && ogrenci ? `${kurum}_${ogrenci}` : "";

  if ($("newUsername")) $("newUsername").value = u;
}

export async function loadProfiles() {
  if (!state.currentProfile) return;
  const isSuper = state.currentProfile.role === "super";
  const isOkul = state.currentProfile.role === "okul";
  if (!isSuper && !isOkul) return;

  let q = supabase.from("profiles").select("*").order("created_at", { ascending: false });
  if (isOkul) q = q.eq("role", "ogrenci").eq("kurum_kodu", String(state.currentProfile.kurum_kodu || ""));

  const { data, error } = await q;
  if (error) {
    const msgBox = isSuper ? $("userFormMsg") : $("schoolActionMsg");
    showAlert(msgBox, "Supabase okuma hatası (profiles): " + error.message);
    state.allProfiles = [];
    renderProfiles();
    return;
  }

  state.allProfiles = Array.isArray(data) ? data : [];
  renderProfiles();
}

function renderProfiles() {
  const tbody = $("profilesBody");
  if (!tbody || !state.currentProfile) return;

  const isOkul = state.currentProfile.role === "okul";
  const baseRows = isOkul
    ? state.allProfiles.filter((p) => p.role === "ogrenci" && p.kurum_kodu === state.currentProfile.kurum_kodu)
    : state.allProfiles;

  const filter = !isOkul && $("roleFilter") ? $("roleFilter").value : "all";
  const rows = filter === "all" ? baseRows : baseRows.filter((p) => p.role === filter);

  if ($("profileCount")) $("profileCount").textContent = `${rows.length} kayıt`;
  if ($("sidebarUsersCount")) $("sidebarUsersCount").textContent = String(baseRows.length);

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Kayıt bulunamadı.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map((p) => {
    const loc = [p.il, p.ilce].filter(Boolean).join(" / ") || "-";
    const cls = p.role === "ogrenci" ? formatSinifSube(p) : "-";
    const deleteBtnHtml = isOkul
      ? ""
      : `<button type="button" data-del="${escapeHtml(p.id)}" class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 transition cursor-pointer">Sil</button>`;
    return `
      <tr class="hover:bg-sky-500/5 transition">
        <td class="py-2 px-3.5 font-medium">${escapeHtml(p.full_name || "-")}</td>
        <td class="py-2 px-3.5 font-mono text-xs">${escapeHtml(p.username || "-")}</td>
        <td class="py-2 px-3.5"><span class="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-400 uppercase">${escapeHtml(p.role)}</span></td>
        <td class="py-2 px-3.5">${escapeHtml(loc)}</td>
        <td class="py-2 px-3.5 font-mono text-xs">${escapeHtml(p.kurum_kodu || "-")}</td>
        <td class="py-2 px-3.5 font-mono text-xs">${escapeHtml(p.ogrenci_no || "-")}</td>
        <td class="py-2 px-3.5 font-mono text-xs">${escapeHtml(cls)}</td>
        <td class="py-2 px-3.5"><span class="rounded-full px-2 py-0.5 text-xs ${p.is_active ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"}">${p.is_active ? "Aktif" : "Pasif"}</span></td>
        <td class="py-2 px-3.5 text-right whitespace-nowrap space-x-1.5">
          <button type="button" data-edit="${escapeHtml(p.id)}" class="rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-400 hover:bg-sky-500/20 transition cursor-pointer">Düzenle</button>
          ${deleteBtnHtml}
        </td>
      </tr>
    `;
  }).join("");

  tbody.querySelectorAll("[data-edit]").forEach((btn) => btn.addEventListener("click", () => openEditModal(btn.dataset.edit)));
  if (!isOkul) {
    tbody.querySelectorAll("[data-del]").forEach((btn) => btn.addEventListener("click", () => openDeleteModal(btn.dataset.del)));
  }
}

function openEditModal(id) {
  const p = state.allProfiles.find((x) => x.id === id);
  if (!p) return;
  const isOkul = state.currentProfile?.role === "okul";
  const parsedClass = parseSinifSube(p.sinif, p.sube);
  state.editingId = id;
  hideAlert($("editMsg"));
  $("editMeta").textContent = `kullanıcı: ${p.username} · id: ${p.id}`;
  $("editFullName").value = p.full_name || "";
  $("editRole").value = p.role;
  $("editIl").value = p.il || "";
  $("editIlce").value = p.ilce || "";
  $("editKurum").value = p.kurum_kodu || "";
  $("editOgrenciNo").value = p.ogrenci_no || "";
  if ($("editSinif")) $("editSinif").value = parsedClass.sinif || "";
  if ($("editSube")) $("editSube").value = parsedClass.sube || "";
  $("editIsActive").value = p.is_active ? "true" : "false";
  $("editNewPass").value = "";

  ["editRole", "editIl", "editIlce", "editKurum", "editOgrenciNo", "editIsActive"].forEach((fieldId) => {
    const el = $(fieldId);
    if (el) el.disabled = isOkul;
  });
  const isStudent = p.role === "ogrenci";
  if ($("editSinif")) $("editSinif").disabled = !isStudent;
  if ($("editSube")) $("editSube").disabled = !isStudent;

  $("editModal")?.classList.remove("hidden");
}

function closeEditModal() {
  state.editingId = null;
  $("editModal")?.classList.add("hidden");
}

function openDeleteModal(id) {
  if (state.currentProfile?.role !== "super") return;
  const p = state.allProfiles.find((x) => x.id === id);
  if (!p) return;
  state.deletingId = id;
  if ($("deleteMeta")) $("deleteMeta").textContent = `${p.username} (${p.role})`;
  $("deleteModal")?.classList.remove("hidden");
}

function closeDeleteModal() {
  state.deletingId = null;
  $("deleteModal")?.classList.add("hidden");
}

export function bindAppEvents() {
  $("btnOpenSidebar")?.addEventListener("click", openSidebar);
  $("btnCloseSidebar")?.addEventListener("click", closeSidebar);
  $("sidebarOverlay")?.addEventListener("click", closeSidebar);

  document.querySelectorAll("nav button[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // Eğitim öğretim yılı
  $("createYearForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert($("yearFormMsg"));
    if (state.currentProfile?.role !== "super") return;

    const name = $("newYearName").value.trim();
    const isActive = $("newYearActive").checked;
    $("btnCreateYear").disabled = true;
    try {
      const res = await saveAcademicYearDirect(name, isActive);
      if (!res.ok) { showAlert($("yearFormMsg"), res.message); return; }
      $("newYearName").value = "";
      $("newYearActive").checked = false;
      showAlert($("yearFormMsg"), `"${name}" eğitim öğretim yılı Supabase'e kaydedildi.`, true);
      await loadAcademicYears();
    } finally {
      $("btnCreateYear").disabled = false;
    }
  });
  $("btnRefreshYears")?.addEventListener("click", loadAcademicYears);

  // Sınavlar
  $("resultUploadYearSelect")?.addEventListener("change", syncExamResultDropdowns);
  $("resultUploadExamSelect")?.addEventListener("change", () => {
    const fileInput = $("excelFileInput");
    if (fileInput) fileInput.disabled = !$("resultUploadExamSelect")?.value;
  });
  $("examYearFilter")?.addEventListener("change", renderExams);
  $("btnRefreshExams")?.addEventListener("click", loadExams);

  $("createExamForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert($("examFormMsg"));
    if (state.currentProfile?.role !== "super") return;

    const yearId = $("examYearSelect").value || null;
    const selectedYear = yearId ? state.academicYears.find((y) => String(y.id) === String(yearId)) : null;
    const yearName =
      selectedYear?.name ||
      $("examYearSelect").selectedOptions?.[0]?.textContent?.replace(/\s*\(.*?\)\s*$/, "").trim() ||
      getActiveAcademicYear()?.name ||
      null;

    const payload = {
      academic_year_id: yearId,
      akademik_yil: yearName,
      exam_type: $("examTypeSelect").value,
      tur: $("examTypeSelect").value,
      exam_date: $("examDateInput").value,
      name: $("examNameInput").value.trim(),
      sinav_adi: $("examNameInput").value.trim()
    };

    if (!payload.exam_date || !payload.name) {
      showAlert($("examFormMsg"), "Lütfen sınav tarihi ve adını doldurun.");
      return;
    }

    $("btnCreateExam").disabled = true;
    try {
      const { data: insertedExam, error } = await supabase
        .from("exams")
        .insert(payload)
        .select("id, tur, exam_type")
        .single();
      if (error) { showAlert($("examFormMsg"), "Supabase kayıt hatası: " + error.message); return; }

      let keyWarning = "";
      if (insertedExam?.id != null) {
        const examType = String(insertedExam.tur || insertedExam.sinav_turu || insertedExam.exam_type || payload.tur || "TYT").toUpperCase();
        const defaultKeyRows = buildDefaultKeyRows(examType);
        const { error: keyErr } = await supabase
          .from("exam_answer_keys")
          .upsert(
            { exam_id: String(insertedExam.id), rows_json: defaultKeyRows, updated_at: new Date().toISOString() },
            { onConflict: "exam_id" }
          );
        if (keyErr) keyWarning = ` (Ancak cevap anahtarı yüklenemedi: ${keyErr.message})`;
      }

      $("examNameInput").value = "";
      showAlert(
        $("examFormMsg"),
        keyWarning ? `Sınav kaydedildi${keyWarning}.` : "Sınav ve varsayılan cevap anahtarı Supabase'e kaydedildi.",
        !keyWarning
      );
      await loadExams();
      if (insertedExam?.id != null && $("answerKeyExamSelect")) {
        $("answerKeyExamSelect").value = String(insertedExam.id);
        await loadAnswerKeyForExamId(String(insertedExam.id));
      }
    } finally {
      $("btnCreateExam").disabled = false;
    }
  });

  // Cevap Anahtarı
  $("answerKeyExamSelect")?.addEventListener("change", loadAnswerKeyForSelectedExam);

  $("btnPrintAnswerKey")?.addEventListener("click", () => {
    if (!state.currentAnswerKeyRows.length) {
      showAlert($("answerKeyMsg"), "Yazdırılacak cevap anahtarı bulunamadı.");
      return;
    }
    const examId = $("answerKeyExamSelect")?.value;
    const exam = state.exams.find((x) => String(x.id) === String(examId));
    const examTitle = exam ? `${exam.sinav_adi || exam.name || "Sınav"} (${exam.tur || exam.sinav_turu || exam.exam_type || "TYT"})` : "Cevap Anahtarı";
    const rowsHtml = state.currentAnswerKeyRows.map((r) => `
      <tr>
        <td style="text-align:center;font-family:monospace;">${escapeHtml(r.q_no)}</td>
        <td>${escapeHtml(r.ders || "-")}</td>
        <td style="font-family:monospace;">${escapeHtml(r.col_name || "-")}</td>
        <td style="text-align:center;font-family:monospace;font-weight:700;">${escapeHtml(r.ans_a || "-")}</td>
        <td style="font-family:monospace;">${escapeHtml(r.match_a || "-")}</td>
        <td style="text-align:center;font-family:monospace;font-weight:700;">${escapeHtml(r.ans_b || "-")}</td>
        <td>${escapeHtml(r.kazanim || "-")}</td>
      </tr>
    `).join("");

    const win = window.open("", "_blank");
    if (!win) {
      showAlert($("answerKeyMsg"), "Yazdırma penceresi açılamadı. Tarayıcı pop-up engelleyicisini kontrol edin.");
      return;
    }
    win.document.write(`<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(examTitle)} - Cevap Anahtarı</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 16px; }
    h1 { font-size: 16px; margin: 0 0 4px 0; }
    p { font-size: 11px; color: #475569; margin: 0 0 12px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    @media print { @page { size: A4 portrait; margin: 10mm; } body { margin: 0; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(examTitle)} — Cevap Anahtarı</h1>
  <p>Oluşturulma: ${escapeHtml(new Date().toLocaleDateString("tr-TR"))} · Toplam Soru: ${state.currentAnswerKeyRows.length}</p>
  <table>
    <thead>
      <tr>
        <th style="text-align:center;width:60px;">Soru No</th>
        <th>Ders</th>
        <th>Sütun Adı</th>
        <th style="text-align:center;width:90px;">Doğru (A)</th>
        <th>A Grubu Karşılığı</th>
        <th style="text-align:center;width:90px;">Doğru (B)</th>
        <th>Kazanım</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  });

  $("btnGenerateBFromA")?.addEventListener("click", () => {
    if (!state.currentAnswerKeyRows.length) return;
    const mapA = new Map();
    state.currentAnswerKeyRows.forEach((r) => {
      mapA.set(String(r.col_name || "").trim(), String(r.ans_a || "").trim().toUpperCase());
      mapA.set(String(r.q_no || "").trim(), String(r.ans_a || "").trim().toUpperCase());
    });
    state.currentAnswerKeyRows = state.currentAnswerKeyRows.map((r) => {
      const ref = String(r.match_a || "").trim();
      const ansB = (ref && mapA.get(ref)) || String(r.ans_a || "").trim().toUpperCase();
      return { ...r, ans_b: ansB };
    });
    renderAnswerKeyTable();
    showAlert($("answerKeyMsg"), "B kitapçığı cevapları A grubu karşılıklarına göre üretildi.", true);
  });

  $("btnSaveAnswerKey")?.addEventListener("click", async () => {
    hideAlert($("answerKeyMsg"));
    if (state.currentProfile?.role !== "super") return;
    const examId = $("answerKeyExamSelect")?.value;
    if (!examId) { showAlert($("answerKeyMsg"), "Lütfen önce bir sınav seçin."); return; }

    $("btnSaveAnswerKey").disabled = true;
    try {
      const { error } = await supabase
        .from("exam_answer_keys")
        .upsert(
          { exam_id: String(examId), rows_json: state.currentAnswerKeyRows, updated_at: new Date().toISOString() },
          { onConflict: "exam_id" }
        );
      if (error) { showAlert($("answerKeyMsg"), `Supabase kayıt hatası (exam_answer_keys): ${error.message}`); return; }
      showAlert($("answerKeyMsg"), "Cevap anahtarı Supabase'e kaydedildi.", true);
    } finally {
      $("btnSaveAnswerKey").disabled = false;
    }
  });

  $("btnDeleteAnswerKey")?.addEventListener("click", async () => {
    hideAlert($("answerKeyMsg"));
    if (state.currentProfile?.role !== "super") return;
    const examId = $("answerKeyExamSelect")?.value;
    if (!examId) { showAlert($("answerKeyMsg"), "Lütfen önce bir sınav seçin."); return; }
    const exam = state.exams.find((x) => String(x.id) === String(examId));
    const examName = exam ? (exam.sinav_adi || exam.name || "Seçili sınav") : "Seçili sınav";
    if (!(await customConfirm(`"${examName}" sınavına ait cevap anahtarı Supabase'den silinecek. Emin misiniz?`))) return;

    $("btnDeleteAnswerKey").disabled = true;
    try {
      const { error } = await supabase.from("exam_answer_keys").delete().eq("exam_id", String(examId));
      if (error) { showAlert($("answerKeyMsg"), `Supabase silme hatası (exam_answer_keys): ${error.message}`); return; }
      state.currentAnswerKeyRows = [];
      renderAnswerKeyTable();
      showAlert($("answerKeyMsg"), "Cevap anahtarı Supabase'den silindi.", true);
    } finally {
      $("btnDeleteAnswerKey").disabled = false;
    }
  });

  // Excel Şablon & Yükleme
  $("btnDownloadTemplate")?.addEventListener("click", () => {
    if (typeof XLSX === "undefined") { showAlert($("resultMsg"), "Excel kütüphanesi yüklenemedi."); return; }
    const examId = $("resultUploadExamSelect")?.value;
    const exam = state.exams.find((x) => String(x.id) === String(examId));
    const type = String(exam?.tur || exam?.sinav_turu || exam?.exam_type || "TYT").toUpperCase();
    const subjects = type === "AYT" ? AYT_SUBJECTS : TYT_SUBJECTS;

    const studentRow1 = { "Kurum Kodu": "123456", "Öğrenci No": "101", "Ad Soyad": "Ali Yılmaz", "Sınıf": "12A", "Kitapçık": "A" };
    const studentRow2 = { "Kurum Kodu": "654321", "Öğrenci No": "205", "Ad Soyad": "Ayşe Demir", "Sınıf": "12B", "Kitapçık": "A" };

    const opts = ["A", "B", "C", "D", "E"];
    const keyListRows = [];
    let qGlobalNo = 1;

    subjects.forEach((s) => {
      for (let i = 1; i <= s.max; i++) {
        const colName = `${s.label} ${i}`;
        const correctA = opts[(qGlobalNo - 1) % 5];
        const bMatchCol = i < s.max ? `${s.label} ${i + 1}` : `${s.label} 1`;
        studentRow1[colName] = correctA;
        studentRow2[colName] = i % 4 === 0 ? "" : (i % 3 === 0 ? opts[qGlobalNo % 5] : correctA);
        keyListRows.push({
          "Soru No": qGlobalNo,
          "Sütun Adı": colName,
          "Ders": s.label,
          "Doğru Cevap (A)": correctA,
          "A Grubu Karşılığı": bMatchCol,
          "Doğru Cevap (B)": "",
          "Kazanım": ""
        });
        qGlobalNo++;
      }
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([studentRow1, studentRow2]), "Ogrenci_Cevaplari");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(keyListRows), "Cevap_Anahtari");
    XLSX.writeFile(wb, `${type}_ornek_sablon_cevap_anahtarli.xlsx`);
  });

  $("btnUploadResults")?.addEventListener("click", async () => {
    hideAlert($("resultMsg"));
    if (state.currentProfile?.role !== "super") return;
    if (typeof XLSX === "undefined") { showAlert($("resultMsg"), "Excel kütüphanesi yüklenemedi."); return; }
    const examId = $("resultUploadExamSelect")?.value;
    const file = $("excelFileInput")?.files?.[0];
    if (!examId) { showAlert($("resultMsg"), "Lütfen önce bir sınav seçin."); return; }
    if (!file) { showAlert($("resultMsg"), "Lütfen Excel dosyasını seçin."); return; }
    const exam = state.exams.find((x) => String(x.id) === String(examId));
    const type = String(exam?.tur || exam?.sinav_turu || exam?.exam_type || "TYT").toUpperCase();
    const targetTable = getResultsTableName(type);
    const subjects = type === "AYT" ? AYT_SUBJECTS : TYT_SUBJECTS;

    $("btnUploadResults").disabled = true;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheetNames = wb.SheetNames || [];
      if (!sheetNames.length) { showAlert($("resultMsg"), "Excel dosyasında sayfa bulunamadı."); return; }

      const isAnswerKeySheetName = (name) => {
        const n = normalizeSlug(name);
        if (n.includes("ogrenci") || n.includes("student")) return false;
        return n.includes("anahtar") || n.includes("answerkey") || n === "key" || n.includes("cevap_anahtari");
      };

      const keySheetName = sheetNames.find((n) => isAnswerKeySheetName(n));
      const studentSheetName =
        sheetNames.find((n) => normalizeSlug(n).includes("ogrenci") || normalizeSlug(n).includes("student")) ||
        sheetNames.find((n) => n !== keySheetName) ||
        sheetNames[0];
      const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[studentSheetName], { defval: "" });
      if (!rawRows.length) { showAlert($("resultMsg"), `Öğrenci cevapları sayfası boş ("${studentSheetName}").`); return; }

      let answerKeyMap = { A: null, B: null };
      let answerKeySource = "";
      let parsedAnswerKeyRows = [];
      let answerKeySaveNote = "";
      if (keySheetName) {
        const keyRows = XLSX.utils.sheet_to_json(wb.Sheets[keySheetName], { defval: "" });
        if (keyRows.length) {
          const firstKeyRow = keyRows[0];
          const firstKeys = Object.keys(firstKeyRow);
          const hasHorizontalOpts = firstKeys.filter((k) => /^[A-E]$/i.test(String(firstKeyRow[k] ?? "").trim())).length >= 5;
          if (hasHorizontalOpts) {
            answerKeyMap.A = firstKeyRow;
            answerKeySource = `"${keySheetName}" sayfası (yatay)`;
          } else {
            const mapA = {};
            const mapB = {};
            const matchRefs = {};
            keyRows.forEach((kr, idx) => {
              const colName = String(getField(kr, ["Sütun Adı", "Sutun Adi", "Soru Adı", "Soru"]) || "").trim();
              const qNumRaw = String(getField(kr, ["Soru No", "Soru Numarası", "No"]) || idx + 1).trim();
              const qNum = parseInt(qNumRaw, 10) || (idx + 1);
              const dersVal = String(getField(kr, ["Ders", "Ders Adı", "Branş", "Brans"]) || "").trim();
              const ansA = String(getField(kr, ["Doğru Cevap (A)", "Dogru Cevap (A)", "Cevap A", "A", "Doğru Cevap", "Cevap"]) || "").trim().toUpperCase();
              const ansB = String(getField(kr, ["Doğru Cevap (B)", "Dogru Cevap (B)", "Cevap B", "B"]) || "").trim().toUpperCase();
              const matchA = String(getField(kr, ["A Grubu Karşılığı", "A Grubu Karsiligi", "A Karsiligi", "Karşılık"]) || "").trim();
              const kazanimVal = String(getField(kr, ["Kazanım", "Kazanim", "Konu / Kazanım", "Konu", "Öğrenme Çıktısı", "Ogrenme Ciktisi"]) || "").trim();
              const keyLabel = colName || `Soru ${qNum}`;
              if (/^[A-E]$/.test(ansA)) mapA[keyLabel] = ansA;
              if (/^[A-E]$/.test(ansB)) mapB[keyLabel] = ansB;
              if (matchA) matchRefs[keyLabel] = matchA;
              parsedAnswerKeyRows.push({
                q_no: qNum,
                ders: dersVal,
                col_name: keyLabel,
                ans_a: /^[A-E]$/.test(ansA) ? ansA : "",
                match_a: matchA,
                ans_b: /^[A-E]$/.test(ansB) ? ansB : "",
                kazanim: kazanimVal
              });
            });
            if (Object.keys(mapA).length) {
              answerKeyMap.A = mapA;
              answerKeyMap.B = Object.keys(mapB).length ? mapB : Object.fromEntries(
                Object.keys(mapA).map((k) => {
                  const ref = matchRefs[k];
                  return [k, (ref && mapA[ref]) || mapA[k]];
                })
              );
              parsedAnswerKeyRows = parsedAnswerKeyRows.map((row) => ({
                ...row,
                ans_b: row.ans_b || (row.match_a && mapA[row.match_a]) || row.ans_a || ""
              }));
              answerKeySource = `"${keySheetName}" sayfası (A+B kitapçığı)`;

              const { error: keySaveErr } = await supabase
                .from("exam_answer_keys")
                .upsert(
                  { exam_id: String(examId), rows_json: parsedAnswerKeyRows, updated_at: new Date().toISOString() },
                  { onConflict: "exam_id" }
                );
              if (keySaveErr) {
                answerKeySaveNote = ` · Cevap anahtarı kayıt hatası: ${keySaveErr.message}`;
              } else {
                const kazanimCount = parsedAnswerKeyRows.filter((x) => x.kazanim).length;
                answerKeySaveNote = ` · Cevap anahtarı (${parsedAnswerKeyRows.length} soru, ${kazanimCount} kazanım) Supabase'e işlendi`;
                if (String($("answerKeyExamSelect")?.value || "") === String(examId)) {
                  state.currentAnswerKeyRows = parsedAnswerKeyRows;
                  renderAnswerKeyTable();
                }
              }
            }
          }
        }
      }

      const isAnswerKeyRow = (r) => {
        const joined = Object.values(r).slice(0, 6).map((v) => normalizeSlug(v)).join(" ");
        return joined.includes("cevapanahtari") || joined.includes("anahtar") || joined.includes("answerkey");
      };

      const studentRows = [];
      rawRows.forEach((r) => {
        if (isAnswerKeyRow(r)) {
          const bk = String(getField(r, ["Kitapçık", "Kitapcik", "Grup"]) || "A").trim().toUpperCase();
          if (bk.startsWith("B") && !answerKeyMap.B) answerKeyMap.B = r;
          else if (!answerKeyMap.A) answerKeyMap.A = r;
          if (!answerKeySource) answerKeySource = "Aynı sayfadaki Cevap Anahtarı satırı";
        } else {
          studentRows.push(r);
        }
      });

      if (!answerKeyMap.A && !answerKeyMap.B) {
        const savedRows = await loadAnswerKeyForExamId(examId);
        if (Array.isArray(savedRows) && savedRows.length) {
          const mapA = {};
          const mapB = {};
          savedRows.forEach((sr) => {
            const col = String(sr.col_name || "").trim();
            if (!col) return;
            if (/^[A-E]$/.test(String(sr.ans_a || "").toUpperCase())) mapA[col] = String(sr.ans_a).toUpperCase();
            const ref = String(sr.match_a || "").trim();
            const ansB = /^[A-E]$/.test(String(sr.ans_b || "").toUpperCase())
              ? String(sr.ans_b).toUpperCase()
              : (ref && mapA[ref]) || mapA[col];
            if (ansB) mapB[col] = ansB;
          });
          if (Object.keys(mapA).length) {
            answerKeyMap.A = mapA;
            answerKeyMap.B = mapB;
            answerKeySource = "Kayıtlı Cevap Anahtarı sekmesi";
          }
        }
      }

      const answerKeyRow = answerKeyMap.A || answerKeyMap.B;
      const cleanAns = (v) => String(v ?? "").trim().toUpperCase();
      const isValidOpt = (ch) => /^[A-E]$/.test(ch);
      const sampleHeaders = Object.keys(rawRows[0] || {});

      const findSubjectForHeader = (h) => {
        const hn = normalizeSlug(h);
        for (const s of subjects) {
          const bases = [s.label, s.key, ...(s.aliases || [])].map((b) => normalizeSlug(b));
          if (bases.some((b) => b && hn.includes(b))) return s;
        }
        return null;
      };

      const qCols = sampleHeaders.filter((h) => {
        const hn = normalizeSlug(h);
        const hasNum = /\d+/.test(hn);
        const isMeta = ["kurum", "okul", "ogrenci", "no", "numara", "sinif", "sube", "il", "ilce", "puan", "net", "dogru", "yanlis", "bos", "ad", "soyad", "kitapcik"].some((m) => hn === m);
        if (isMeta || !hasNum) return false;
        const kVal = answerKeyRow ? cleanAns(answerKeyRow[h]) : "";
        if (answerKeyRow && isValidOpt(kVal)) return true;
        const firstStuVal = studentRows[0] ? cleanAns(studentRows[0][h]) : "";
        return isValidOpt(firstStuVal) || firstStuVal === "";
      });

      const useQuestionGrading = Boolean(answerKeyRow && qCols.length >= 10);

      const skippedRows = [];
      const duplicateRows = [];
      const seenKeys = new Map();
      const dedupedPayload = [];

      const uniqueKurumCodes = [...new Set(
        studentRows
          .map((r) => String(getField(r, ["Kurum Kodu", "kurum_kodu", "kurum", "okul_kodu", "kodu"]) || "").trim())
          .filter(Boolean)
      )];

      const schoolMap = new Map();
      if (uniqueKurumCodes.length) {
        const [profRes, instRes] = await Promise.all([
          supabase.from("profiles").select("kurum_kodu, il, ilce, full_name").eq("role", "okul").in("kurum_kodu", uniqueKurumCodes),
          supabase.from("institutions").select("kurum_kodu, il, ilce, okul_adi").in("kurum_kodu", uniqueKurumCodes)
        ]);
        if (Array.isArray(instRes.data)) {
          instRes.data.forEach((inst) => {
            schoolMap.set(String(inst.kurum_kodu), { il: inst.il || "", ilce: inst.ilce || "", okul_adi: inst.okul_adi || "" });
          });
        }
        if (Array.isArray(profRes.data)) {
          profRes.data.forEach((p) => {
            const prev = schoolMap.get(String(p.kurum_kodu)) || {};
            schoolMap.set(String(p.kurum_kodu), {
              il: p.il || prev.il || "",
              ilce: p.ilce || prev.ilce || "",
              okul_adi: p.full_name || prev.okul_adi || ""
            });
          });
        }
      }

      const studentUsernames = [...new Set(
        studentRows
          .map((r) => {
            const k = normalizeSlug(getField(r, ["Kurum Kodu", "kurum_kodu", "kurum", "okul_kodu", "kodu"]));
            const o = normalizeSlug(getField(r, ["Öğrenci No", "ogrenci_no", "okul_no", "ogr_no", "no", "numara"]));
            return k && o ? `${k}_${o}` : "";
          })
          .filter(Boolean)
      )];

      const studentProfileMap = new Map();
      if (studentUsernames.length) {
        let { data: stuRows, error: stuErr } = await supabase
          .from("profiles")
          .select("username, kurum_kodu, ogrenci_no, full_name, il, ilce, sinif, sube")
          .eq("role", "ogrenci")
          .in("username", studentUsernames);

        if (stuErr && /column "(sinif|sube)"|Could not find the '(sinif|sube)' column/i.test(stuErr.message || "")) {
          const fallbackStu = await supabase
            .from("profiles")
            .select("username, kurum_kodu, ogrenci_no, full_name, il, ilce")
            .eq("role", "ogrenci")
            .in("username", studentUsernames);
          stuRows = fallbackStu.data;
        }

        if (Array.isArray(stuRows)) {
          stuRows.forEach((sp) => {
            const key = `${normalizeSlug(sp.kurum_kodu)}__${normalizeSlug(sp.ogrenci_no)}`;
            studentProfileMap.set(key, sp);
            if (sp.username) studentProfileMap.set(String(sp.username).toLowerCase(), sp);
          });
        }
      }

      let matchedProfileCount = 0;

      studentRows.forEach((r, idx) => {
        const excelRowNo = idx + 2;
        const kurumKodu = String(getField(r, ["Kurum Kodu", "kurum_kodu", "kurum", "okul_kodu", "kodu"]) || "").trim();
        const ogrenciNo = String(getField(r, ["Öğrenci No", "ogrenci_no", "okul_no", "ogr_no", "no", "numara"]) || "").trim();
        if (!kurumKodu || !ogrenciNo) {
          skippedRows.push(excelRowNo);
          return;
        }

        const uniqueKey = `${kurumKodu}__${ogrenciNo}`;
        if (seenKeys.has(uniqueKey)) duplicateRows.push(excelRowNo);

        const profileKey = `${normalizeSlug(kurumKodu)}__${normalizeSlug(ogrenciNo)}`;
        const matchedProfile =
          studentProfileMap.get(profileKey) ||
          studentProfileMap.get(`${normalizeSlug(kurumKodu)}_${normalizeSlug(ogrenciNo)}`) ||
          null;
        if (matchedProfile) matchedProfileCount++;

        const bookKey = String(getField(r, ["Kitapçık", "Kitapcik", "Grup"]) || "A").trim().toUpperCase();
        const activeKey = bookKey.startsWith("B") ? (answerKeyMap.B || answerKeyMap.A) : (answerKeyMap.A || answerKeyMap.B);

        const detail = {};
        let totD = 0, totY = 0, totBos = 0;

        if (useQuestionGrading && activeKey) {
          const groupCounts = {};
          subjects.forEach((s) => {
            detail[s.label] = { d: 0, y: 0, b: 0, net: 0, max: s.max, group: s.group, sorular: [] };
            groupCounts[s.label] = 0;
          });

          qCols.forEach((colName) => {
            const stuAns = cleanAns(r[colName]);
            const keyAns = cleanAns(activeKey[colName]);
            const sub = findSubjectForHeader(colName) || subjects[0];
            const entry = detail[sub.label];
            const qIndex = ++groupCounts[sub.label];
            entry.max = Math.max(entry.max, qIndex);

            const blank = !isValidOpt(stuAns);
            const correct = !blank && isValidOpt(keyAns) && stuAns === keyAns;

            if (blank) { entry.b += 1; totBos += 1; }
            else if (correct) { entry.d += 1; totD += 1; }
            else { entry.y += 1; totY += 1; }

            entry.sorular.push({ no: qIndex, answer: blank ? "" : stuAns, key: keyAns, correct, blank, cancelled: false });
          });

          Object.keys(detail).forEach((label) => {
            const e = detail[label];
            e.net = Number((e.d - e.y / 4).toFixed(2));
          });
        } else {
          subjects.forEach((s) => {
            const d = toNum(getField(r, buildSubjectKeys(s, ["D", "Dogru", "Doğru", "DOĞRU", "DOGRU"])));
            const y = toNum(getField(r, buildSubjectKeys(s, ["Y", "Yanlis", "Yanlış", "YANLIŞ", "YANLIS"])));
            const bRaw = getField(r, buildSubjectKeys(s, ["B", "Bos", "Boş", "BOŞ", "BOS"]));
            const b = bRaw !== "" ? toNum(bRaw) : Math.max(0, s.max - d - y);
            const nRaw = getField(r, buildSubjectKeys(s, ["N", "Net", "NET"]));
            const n = nRaw !== "" ? toNum(nRaw) : Number((d - y / 4).toFixed(2));
            detail[s.label] = { d, y, b, net: n, max: s.max, group: s.group };
            totD += d; totY += y; totBos += b;
          });
        }

        const totalNetRaw = useQuestionGrading ? "" : getField(r, ["Toplam Net", "toplam_net", "Net", "net", "Genel Net", "TYT Net", "AYT Net"]);
        const totalNet = totalNetRaw !== "" ? toNum(totalNetRaw) : Number((totD - totY / 4).toFixed(2));
        const rawPuan = toNum(getField(r, ["Puan", "puan", "TYT Puan", "TYT Puanı", "AYT Puan", "AYT Puanı", "Skor", "Toplam Puan", "Genel Puan"]));
        const puan = type === "TYT" ? calculateTytScore(detail, totalNet) : rawPuan;

        const schoolInfo = schoolMap.get(String(kurumKodu)) || {};
        const ilVal = matchedProfile?.il || schoolInfo.il || String(getField(r, ["İl", "il", "İl Adı", "il_adi", "Sehir", "Şehir", "İli"]) || "Rize").trim();
        const ilceVal = matchedProfile?.ilce || schoolInfo.ilce || String(getField(r, ["İlçe", "ilce", "İlçe Adı", "ilce_adi", "Ilce Adi", "İlçesi", "ilcesi", "İLÇE"]) || "").trim() || null;
        const okulAdiVal = schoolInfo.okul_adi || String(getField(r, ["Okul Adı", "okul_adi", "Kurum Adı", "kurum_adi", "Okul", "Kurum"]) || "").trim() || null;

        const excelSinifPart = String(getField(r, ["Sınıf", "sinif", "Sınıfı", "sinifi", "Sınıf/Şube", "Sinif/Sube"]) || "").trim();
        const excelSubePart = String(getField(r, ["Şube", "sube", "Şubesi", "subesi"]) || "").trim();
        const parsedProfileClass = matchedProfile ? parseSinifSube(matchedProfile.sinif, matchedProfile.sube) : { sinif: null, sube: null };
        const parsedExcelClass = parseSinifSube(excelSinifPart, excelSubePart);

        const sinifPart = parsedProfileClass.sinif || parsedExcelClass.sinif || "";
        const subePart = parsedProfileClass.sube || parsedExcelClass.sube || "";
        let sinifCombined = sinifPart;
        if (sinifPart && subePart && !sinifPart.toUpperCase().includes(subePart.toUpperCase())) {
          sinifCombined = `${sinifPart}/${subePart}`;
        } else if (!sinifPart && subePart) {
          sinifCombined = subePart;
        }

        const excelAdSoyad = String(getField(r, ["Ad Soyad", "ad_soyad", "Öğrenci Adı", "Öğrenci", "Adi Soyadi", "Adı Soyadı", "Ad"]) || "").trim();
        const adSoyadVal = (matchedProfile?.full_name || "").trim() || excelAdSoyad || ogrenciNo;

        const record = {
          exam_id: String(examId),
          academic_year_id: exam?.academic_year_id ? String(exam.academic_year_id) : null,
          sinav_turu: type,
          il: ilVal,
          ilce: ilceVal,
          kurum_kodu: kurumKodu,
          okul_adi: okulAdiVal,
          ogrenci_no: ogrenciNo,
          ad_soyad: adSoyadVal,
          sinif: sinifCombined || null,
          kitapcik: bookKey || "A",
          ders_detay: detail,
          toplam_dogru: totD,
          toplam_yanlis: totY,
          toplam_bos: totBos,
          toplam_net: totalNet,
          puan
        };

        if (seenKeys.has(uniqueKey)) dedupedPayload[seenKeys.get(uniqueKey)] = record;
        else { seenKeys.set(uniqueKey, dedupedPayload.length); dedupedPayload.push(record); }
      });

      const payload = dedupedPayload;
      if (!payload.length) {
        const detectedCols = Object.keys(rawRows[0] || {}).slice(0, 8).join(", ");
        showAlert($("resultMsg"), `Geçerli öğrenci satırı bulunamadı. Okunan sayfa: "${studentSheetName}", ilk sütunlar: [${detectedCols}]`);
        return;
      }

      const modeInfo = useQuestionGrading
        ? `Soru soru değerlendirildi (${qCols.length} soru · ${answerKeySource || "Cevap Anahtarı"})`
        : "Özet D/Y sütunlarından okundu";
      const warnNotes = [modeInfo];
      if (matchedProfileCount > 0) warnNotes.push(`${matchedProfileCount} öğrenci bilgisi profillerden çekildi`);
      if (skippedRows.length) warnNotes.push(`Atlanan satır: ${skippedRows.join(", ")}`);
      if (duplicateRows.length) warnNotes.push(`Mükerrer satır: ${duplicateRows.join(", ")}`);
      const warnSuffix = ` · ${warnNotes.join(" · ")}`;

      const { error } = await supabase.from(targetTable).upsert(payload, { onConflict: "exam_id,kurum_kodu,ogrenci_no" });
      if (error) {
        let currentPayload = payload;
        let lastError = error;
        for (let attempt = 0; attempt < 10; attempt++) {
          const match = String(lastError?.message || "").match(new RegExp(`Could not find the '([^']+)' column of '${targetTable}'`, "i"));
          if (!match) break;
          const missingCol = match[1];
          currentPayload = currentPayload.map((item) => { const copy = { ...item }; delete copy[missingCol]; return copy; });
          const retry = await supabase.from(targetTable).upsert(currentPayload, { onConflict: "exam_id,kurum_kodu,ogrenci_no" });
          lastError = retry.error;
          if (!lastError) break;
        }
        if (lastError) {
          showAlert($("resultMsg"), `Supabase kayıt hatası (${targetTable}): ` + lastError.message);
          return;
        }
      }

      $("excelFileInput").value = "";
      const autoRes = await ensureStudentProfilesExist(dedupedPayload);
      const autoUserNote = autoRes.created > 0
        ? ` · ${autoRes.created} yeni öğrenci hesabı oluşturuldu (şifre: 123456)`
        : (autoRes.error ? ` · Öğrenci hesabı oluşturma hatası: ${autoRes.error}` : "");
      showAlert($("resultMsg"), `${payload.length} öğrenci sonucu ${targetTable} tablosuna yüklendi${warnSuffix}${answerKeySaveNote}${autoUserNote}.`, !autoRes.error);
      if (autoRes.created > 0) await loadProfiles();
      if ($("resultFilterExamSelect")) $("resultFilterExamSelect").value = String(examId);
      await loadResults();
    } catch (err) {
      showAlert($("resultMsg"), "Excel okuma hatası: " + (err?.message || err));
    } finally {
      $("btnUploadResults").disabled = false;
    }
  });

  $("resultFilterExamSelect")?.addEventListener("change", loadResults);
  $("btnRefreshResults")?.addEventListener("click", loadResults);

  $("btnDeleteExamResults")?.addEventListener("click", async () => {
    if (state.currentProfile?.role !== "super") return;
    hideAlert($("resultMsg"));
    const examId = $("resultFilterExamSelect")?.value;
    if (!examId || examId === "all") { showAlert($("resultMsg"), "Silmek için önce belirli bir sınav seçin."); return; }
    const exam = state.exams.find((x) => String(x.id) === String(examId));
    const targetTable = getResultsTableName(exam?.tur || exam?.sinav_turu || exam?.exam_type);
    const { error } = await supabase.from(targetTable).delete().eq("exam_id", examId);
    if (error) { showAlert($("resultMsg"), `Supabase silme hatası (${targetTable}): ` + error.message); return; }
    showAlert($("resultMsg"), `Seçili sınavın sonuçları ${targetTable} tablosundan silindi.`, true);
    await loadResults();
  });

  // Kullanıcılar
  ["newRole", "newIl", "newIlce", "newKurum", "newOgrenciNo"].forEach((id) => {
    $(id)?.addEventListener("input", syncNewUserForm);
    $(id)?.addEventListener("change", syncNewUserForm);
  });
  syncNewUserForm();

  $("createUserForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert($("userFormMsg"));
    if (state.currentProfile?.role !== "super") return;

    const role = $("newRole").value;
    const username = $("newUsername").value.trim();
    const fullName = $("newFullName").value.trim() || username;
    const password = $("newPass").value.trim() || "123456";
    const il = $("newIl").value.trim() || "Rize";
    const ilce = $("newIlce").disabled ? null : ($("newIlce").value.trim() || null);
    const kurumKodu = $("newKurum").disabled ? null : ($("newKurum").value.trim() || null);
    const ogrenciNo = $("newOgrenciNo").disabled ? null : ($("newOgrenciNo").value.trim() || null);
    const parsedClass = role === "ogrenci" ? parseSinifSube($("newSinif")?.value, $("newSube")?.value) : { sinif: null, sube: null };

    if (!username) { showAlert($("userFormMsg"), "Kullanıcı adı üretilemedi."); return; }
    if (password.length < 6) { showAlert($("userFormMsg"), "Şifre en az 6 karakter olmalıdır."); return; }

    $("btnCreateUser").disabled = true;
    try {
      if (kurumKodu) {
        const { error: instErr } = await supabase.from("institutions").upsert(
          { kurum_kodu: kurumKodu, il, ilce: ilce || "Merkez", okul_adi: fullName },
          { onConflict: "kurum_kodu", ignoreDuplicates: true }
        );
        if (instErr) { showAlert($("userFormMsg"), "Kurum kaydı hatası: " + instErr.message); return; }
      }

      const insertPayload = {
        id: (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function")
          ? crypto.randomUUID()
          : `usr_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
        role, username, full_name: fullName, password, il, ilce,
        kurum_kodu: kurumKodu, ogrenci_no: ogrenciNo,
        sinif: parsedClass.sinif, sube: parsedClass.sube, is_active: true
      };

      let { error } = await supabase.from("profiles").insert(insertPayload);
      if (error && /column "(sinif|sube)"|Could not find the '(sinif|sube)' column/i.test(error.message || "")) {
        const fallbackPayload = { ...insertPayload };
        delete fallbackPayload.sinif;
        delete fallbackPayload.sube;
        const retry = await supabase.from("profiles").insert(fallbackPayload);
        error = retry.error;
      }
      if (error) { showAlert($("userFormMsg"), "Supabase kayıt hatası: " + error.message); return; }

      $("newFullName").value = "";
      $("newOgrenciNo").value = "";
      if ($("newSinif")) $("newSinif").value = "";
      if ($("newSube")) $("newSube").value = "";
      $("newPass").value = "123456";
      syncNewUserForm();
      showAlert($("userFormMsg"), `Kullanıcı kaydedildi: ${username}`, true);
      await loadProfiles();
    } finally {
      $("btnCreateUser").disabled = false;
    }
  });

  $("roleFilter")?.addEventListener("change", renderProfiles);
  $("btnRefreshProfiles")?.addEventListener("click", loadProfiles);

  $("btnCloseEdit")?.addEventListener("click", closeEditModal);
  $("btnCancelEdit")?.addEventListener("click", closeEditModal);
  $("btnSaveEdit")?.addEventListener("click", async () => {
    if (!state.editingId) return;
    hideAlert($("editMsg"));

    const isOkul = state.currentProfile?.role === "okul";
    const pass = $("editNewPass").value.trim();
    if (pass.length > 0 && pass.length < 6) {
      showAlert($("editMsg"), "Şifre en az 6 karakter olmalıdır.");
      return;
    }

    const targetRole = isOkul ? "ogrenci" : $("editRole").value;
    const parsedClass = targetRole === "ogrenci" ? parseSinifSube($("editSinif")?.value, $("editSube")?.value) : { sinif: null, sube: null };

    const patch = isOkul
      ? { full_name: $("editFullName").value.trim() || null, sinif: parsedClass.sinif, sube: parsedClass.sube }
      : {
          full_name: $("editFullName").value.trim() || null,
          role: targetRole,
          il: $("editIl").value.trim() || null,
          ilce: $("editIlce").value.trim() || null,
          kurum_kodu: $("editKurum").value.trim() || null,
          ogrenci_no: $("editOgrenciNo").value.trim() || null,
          sinif: parsedClass.sinif,
          sube: parsedClass.sube,
          is_active: $("editIsActive").value === "true"
        };
    if (pass.length >= 6) patch.password = pass;

    $("btnSaveEdit").disabled = true;
    try {
      let q = supabase.from("profiles").update(patch).eq("id", state.editingId);
      if (isOkul) q = q.eq("role", "ogrenci").eq("kurum_kodu", state.currentProfile.kurum_kodu || "");
      const { error } = await q;
      if (error) { showAlert($("editMsg"), "Supabase güncelleme hatası: " + error.message); return; }
      closeEditModal();
      showAlert(isOkul ? $("schoolActionMsg") : $("userFormMsg"), "Profil güncellendi.", true);
      await loadProfiles();
    } finally {
      $("btnSaveEdit").disabled = false;
    }
  });

  $("btnCancelDelete")?.addEventListener("click", closeDeleteModal);
  $("btnConfirmDelete")?.addEventListener("click", async () => {
    if (!state.deletingId || state.currentProfile?.role !== "super") return;
    const id = state.deletingId;
    $("btnConfirmDelete").disabled = true;
    try {
      const { error } = await supabase.from("profiles").delete().eq("id", id);
      if (error) { closeDeleteModal(); showAlert($("userFormMsg"), "Supabase silme hatası: " + error.message); return; }
      closeDeleteModal();
      showAlert($("userFormMsg"), "Kullanıcı silindi.", true);
      await loadProfiles();
    } finally {
      $("btnConfirmDelete").disabled = false;
    }
  });
}
