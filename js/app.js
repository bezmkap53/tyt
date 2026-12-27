import { supabase, TYT_SUBJECTS, AYT_SUBJECTS } from "./config.js";
import { state } from "./state.js";
import { $, customConfirm, normalizeSlug, escapeHtml, toNum, parseSinifSube, formatSinifSube, formatDateTR, showAlert, hideAlert, getResultsTableName, calculateTytScore, buildSubjectKeys, getField } from "./utils.js";
import { loadAnalysis } from "./analysis.js";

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

export async function loadAcademicYears() {
  const { data, error } = await supabase.from("academic_years").select("*").order("name", { ascending: false });
  if (error) { showAlert($("yearFormMsg"), "Supabase okuma hatası (academic_years): " + error.message); state.academicYears = []; renderAcademicYears(); return; }
  state.academicYears = Array.isArray(data) ? data : [];
  renderAcademicYears();
}

export function renderAcademicYears() {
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
        </td>` : "";
    return `<tr class="hover:bg-sky-500/5 transition"><td class="py-2.5 px-3.5 font-mono font-semibold">${escapeHtml(y.name)}</td><td class="py-2.5 px-3.5">${badge}</td>${actionCell}</tr>`;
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
        if (!target || target.is_active) { showAlert($("yearFormMsg"), "Aktif eğitim öğretim yılı silinemez."); return; }
        hideAlert($("yearFormMsg"));
        const { error } = await supabase.from("academic_years").delete().eq("id", target.id);
        if (error) { showAlert($("yearFormMsg"), "Supabase silme hatası: " + error.message); return; }
        showAlert($("yearFormMsg"), `"${target.name}" silindi.`, true);
        await loadAcademicYears(); await loadExams();
      });
    });
  }
}

function getAcademicYearNameById(id, fallbackName = null) {
  if (fallbackName) return fallbackName;
  return state.academicYears.find((y) => String(y.id) === String(id))?.name || "-";
}

export function syncExamYearDropdowns() {
  const activeYear = getActiveAcademicYear();
  const createSel = $("examYearSelect");
  const filterSel = $("examYearFilter");
  if (createSel) {
    const prev = createSel.value;
    createSel.innerHTML = state.academicYears.map((y) => `<option value="${escapeHtml(y.id)}">${escapeHtml(y.name)}${y.is_active ? " (Aktif)" : ""}</option>`).join("");
    if (prev && state.academicYears.some((y) => String(y.id) === String(prev))) createSel.value = prev;
    else if (activeYear) createSel.value = activeYear.id;
  }
  if (filterSel) {
    const prev = filterSel.value || "all";
    filterSel.innerHTML = `<option value="all">Tüm Yıllar</option>` + state.academicYears.map((y) => `<option value="${escapeHtml(y.id)}">${escapeHtml(y.name)}</option>`).join("");
    filterSel.value = prev === "all" || state.academicYears.some((y) => String(y.id) === String(prev)) ? prev : "all";
  }
  syncExamResultDropdowns();
  syncAnswerKeyExamDropdown();
}

export function syncExamResultDropdowns() {
  const activeYear = getActiveAcademicYear();
  const uploadYearSel = $("resultUploadYearSelect");
  if (uploadYearSel) {
    const prevYear = uploadYearSel.value;
    uploadYearSel.innerHTML = `<option value="">Yıl seçin...</option>` + state.academicYears.map((y) => `<option value="${escapeHtml(y.id)}">${escapeHtml(y.name)}${y.is_active ? " (Aktif)" : ""}</option>`).join("");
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
    if (!selectedYearId) { uploadSel.innerHTML = `<option value="">Önce akademik yıl seçin</option>`; uploadSel.disabled = true; }
    else if (!filteredUploadExams.length) { uploadSel.innerHTML = `<option value="">Bu yılda sınav bulunamadı</option>`; uploadSel.disabled = true; }
    else { uploadSel.innerHTML = buildOpts(filteredUploadExams); uploadSel.disabled = false; if (prev && filteredUploadExams.some((ex) => String(ex.id) === String(prev))) uploadSel.value = prev; }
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
  if (error) { showAlert($("examFormMsg"), "Supabase okuma hatası (exams): " + error.message); state.exams = []; renderExams(); return; }
  state.exams = Array.isArray(data) ? data : [];
  if ($("sidebarExamsCount")) $("sidebarExamsCount").textContent = String(state.exams.length);
  if ($("resExamCount")) $("resExamCount").textContent = String(state.exams.length);
  syncExamResultDropdowns();
  syncAnswerKeyExamDropdown();
  renderExams();
}

export function renderExams() {
  const isSuper = state.currentProfile?.role === "super";
  const filterVal = $("examYearFilter")?.value || "all";
  const selectedYrObj = filterVal !== "all" ? state.academicYears.find((y) => String(y.id) === String(filterVal)) : null;
  const rows = filterVal === "all" ? state.exams : state.exams.filter((ex) => {
    const idMatch = ex.academic_year_id != null && String(ex.academic_year_id) === String(filterVal);
    const nameMatch = Boolean(selectedYrObj && ex.akademik_yil && String(ex.akademik_yil) === String(selectedYrObj.name));
    return idMatch || nameMatch;
  });
  if ($("examsCount")) $("examsCount").textContent = filterVal === "all" ? `${rows.length} kayıt` : `${rows.length} / ${state.exams.length} kayıt`;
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
    const actionCell = isSuper ? `<td class="py-2.5 px-3.5 text-right whitespace-nowrap"><button type="button" data-ex-del="${escapeHtml(ex.id)}" class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 transition cursor-pointer">Sil</button></td>` : "";
    return `<tr class="hover:bg-sky-500/5 transition"><td class="py-2.5 px-3.5 font-medium">${escapeHtml(ex.sinav_adi || ex.name || "-")}</td><td class="py-2.5 px-3.5">${badge}</td><td class="py-2.5 px-3.5 font-mono text-xs">${escapeHtml(getAcademicYearNameById(ex.academic_year_id, ex.akademik_yil))}</td><td class="py-2.5 px-3.5 font-mono text-xs">${escapeHtml(formatDateTR(ex.tarih || ex.sinav_tarihi || ex.exam_date))}</td>${actionCell}</tr>`;
  }).join("");
  if (isSuper) {
    tbody.querySelectorAll("[data-ex-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.exDel;
        const targetExam = state.exams.find((x) => String(x.id) === String(id));
        const examName = targetExam ? (targetExam.sinav_adi || targetExam.name || "Seçili sınav") : "Seçili sınav";
        if (!(await customConfirm(`"${examName}" sınavı ve tüm ilişkili verileri silinecek. Emin misiniz?`))) return;
        await Promise.all([
          supabase.from("tyt_results").delete().eq("exam_id", String(id)),
          supabase.from("ayt_results").delete().eq("exam_id", String(id)),
          supabase.from("exam_answer_keys").delete().eq("exam_id", String(id))
        ]);
        const { error } = await supabase.from("exams").delete().eq("id", id);
        if (error) { showAlert($("examFormMsg"), "Supabase silme hatası: " + error.message); return; }
        showAlert($("examFormMsg"), "Sınav silindi.", true);
        await loadExams(); await loadResults(); await loadAnalysis();
      });
    });
  }
}

export function buildDefaultKeyRows(examType) {
  const subjects = String(examType || "TYT").toUpperCase() === "AYT" ? AYT_SUBJECTS : TYT_SUBJECTS;
  const opts = ["A", "B", "C", "D", "E"];
  const rows = [];
  let qNo = 1;
  subjects.forEach((s) => {
    for (let i = 1; i <= s.max; i++) {
      rows.push({ q_no: qNo, ders: s.label, col_name: `${s.label} ${i}`, ans_a: opts[(qNo - 1) % 5], match_a: i < s.max ? `${s.label} ${i + 1}` : `${s.label} 1`, ans_b: "", kazanim: "" });
      qNo++;
    }
  });
  return rows;
}

export function syncAnswerKeyExamDropdown() {
  const sel = $("answerKeyExamSelect");
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = `<option value="">Sınav seçin...</option>` + state.exams.map((ex) => `<option value="${escapeHtml(ex.id)}">${escapeHtml(ex.sinav_adi || ex.name || "-")} (${escapeHtml(ex.tur || ex.sinav_turu || ex.exam_type || "TYT")})</option>`).join("");
  if (prev && state.exams.some((ex) => String(ex.id) === String(prev))) sel.value = prev;
  else if (state.exams.length) sel.value = String(state.exams[0].id);
}

export function renderAnswerKeyTable() {
  const tbody = $("answerKeyBody");
  if (!tbody) return;
  const isSuper = state.currentProfile?.role === "super";
  if (!state.currentAnswerKeyRows.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Kayıtlı cevap anahtarı bulunmuyor.</td></tr>`;
    return;
  }
  tbody.innerHTML = state.currentAnswerKeyRows.map((r, idx) => `
    <tr class="hover:bg-sky-500/5 transition">
      <td class="py-1.5 px-3.5 font-mono text-xs">${r.q_no}</td>
      <td class="py-1.5 px-3.5 text-xs">${escapeHtml(r.ders)}</td>
      <td class="py-1.5 px-3.5 font-mono text-xs">${escapeHtml(r.col_name)}</td>
      <td class="py-1.5 px-3.5">${isSuper ? `<input type="text" maxlength="1" data-ak-idx="${idx}" data-ak-field="ans_a" value="${escapeHtml(r.ans_a || "")}" class="field w-14 rounded-lg px-2 py-1 text-center font-mono uppercase text-xs" />` : `<span class="font-mono font-semibold text-xs">${escapeHtml(r.ans_a || "-")}</span>`}</td>
      <td class="py-1.5 px-3.5">${isSuper ? `<input type="text" data-ak-idx="${idx}" data-ak-field="match_a" value="${escapeHtml(r.match_a || "")}" class="field w-44 rounded-lg px-2 py-1 font-mono text-xs" />` : `<span class="font-mono text-xs">${escapeHtml(r.match_a || "-")}</span>`}</td>
      <td class="py-1.5 px-3.5">${isSuper ? `<input type="text" maxlength="1" data-ak-idx="${idx}" data-ak-field="ans_b" value="${escapeHtml(r.ans_b || "")}" class="field w-14 rounded-lg px-2 py-1 text-center font-mono uppercase text-xs" />` : `<span class="font-mono font-semibold text-xs">${escapeHtml(r.ans_b || "-")}</span>`}</td>
      <td class="py-1.5 px-3.5">${isSuper ? `<input type="text" data-ak-idx="${idx}" data-ak-field="kazanim" value="${escapeHtml(r.kazanim || "")}" class="field w-64 rounded-lg px-2 py-1 text-xs" />` : `<span class="text-xs">${escapeHtml(r.kazanim || "-")}</span>`}</td>
    </tr>`).join("");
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

export async function loadAnswerKeyForSelectedExam() {
  hideAlert($("answerKeyMsg"));
  const examId = $("answerKeyExamSelect")?.value || "";
  if (!examId) { state.currentAnswerKeyRows = []; renderAnswerKeyTable(); return; }
  const { data, error } = await supabase.from("exam_answer_keys").select("rows_json").eq("exam_id", String(examId)).maybeSingle();
  if (error) { showAlert($("answerKeyMsg"), "Okuma hatası: " + error.message); state.currentAnswerKeyRows = []; renderAnswerKeyTable(); return; }
  state.currentAnswerKeyRows = Array.isArray(data?.rows_json) ? data.rows_json : [];
  renderAnswerKeyTable();
}

export async function loadProfiles() {
  if (!state.currentProfile) return;
  const isSuper = state.currentProfile.role === "super";
  const isOkul = state.currentProfile.role === "okul";
  if (!isSuper && !isOkul) return;
  let q = supabase.from("profiles").select("*").order("created_at", { ascending: false });
  if (isOkul) q = q.eq("role", "ogrenci").eq("kurum_kodu", String(state.currentProfile.kurum_kodu || ""));
  const { data, error } = await q;
  if (error) { showAlert(isSuper ? $("userFormMsg") : $("schoolActionMsg"), "Okuma hatası: " + error.message); state.allProfiles = []; renderProfiles(); return; }
  state.allProfiles = Array.isArray(data) ? data : [];
  renderProfiles();
}

export function renderProfiles() {
  const tbody = $("profilesBody");
  if (!tbody || !state.currentProfile) return;
  const isOkul = state.currentProfile.role === "okul";
  const baseRows = isOkul ? state.allProfiles.filter((p) => p.role === "ogrenci" && p.kurum_kodu === state.currentProfile.kurum_kodu) : state.allProfiles;
  const filter = !isOkul && $("roleFilter") ? $("roleFilter").value : "all";
  const rows = filter === "all" ? baseRows : baseRows.filter((p) => p.role === filter);
  if ($("profileCount")) $("profileCount").textContent = `${rows.length} kayıt`;
  if ($("sidebarUsersCount")) $("sidebarUsersCount").textContent = String(baseRows.length);
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Kayıt bulunamadı.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map((p) => `
    <tr class="hover:bg-sky-500/5 transition">
      <td class="py-2 px-3.5 font-medium">${escapeHtml(p.full_name || "-")}</td>
      <td class="py-2 px-3.5 font-mono text-xs">${escapeHtml(p.username || "-")}</td>
      <td class="py-2 px-3.5"><span class="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-400 uppercase">${escapeHtml(p.role)}</span></td>
      <td class="py-2 px-3.5">${escapeHtml([p.il, p.ilce].filter(Boolean).join(" / ") || "-")}</td>
      <td class="py-2 px-3.5 font-mono text-xs">${escapeHtml(p.kurum_kodu || "-")}</td>
      <td class="py-2 px-3.5 font-mono text-xs">${escapeHtml(p.ogrenci_no || "-")}</td>
      <td class="py-2 px-3.5 font-mono text-xs">${escapeHtml(p.role === "ogrenci" ? formatSinifSube(p) : "-")}</td>
      <td class="py-2 px-3.5"><span class="rounded-full px-2 py-0.5 text-xs ${p.is_active ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"}">${p.is_active ? "Aktif" : "Pasif"}</span></td>
      <td class="py-2 px-3.5 text-right whitespace-nowrap space-x-1.5">
        <button type="button" data-edit="${escapeHtml(p.id)}" class="rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-400 cursor-pointer">Düzenle</button>
        ${isOkul ? "" : `<button type="button" data-del="${escapeHtml(p.id)}" class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-400 cursor-pointer">Sil</button>`}
      </td>
    </tr>`).join("");
}

export async function loadResults() {
  if (!state.currentProfile) return;
  const filterExam = $("resultFilterExamSelect")?.value;
  const selectedExam = filterExam && filterExam !== "all" ? state.exams.find((x) => String(x.id) === String(filterExam)) : null;
  const tablesToQuery = selectedExam ? [getResultsTableName(selectedExam.tur || selectedExam.sinav_turu || selectedExam.exam_type)] : ["tyt_results", "ayt_results"];
  const responses = await Promise.all(tablesToQuery.map((t) => {
    let q = supabase.from(t).select("*");
    if (filterExam && filterExam !== "all") q = q.eq("exam_id", filterExam);
    if (state.currentProfile.role === "il" && state.currentProfile.il) q = q.eq("il", state.currentProfile.il);
    if (state.currentProfile.role === "ilce" && state.currentProfile.ilce) q = q.eq("ilce", state.currentProfile.ilce);
    if (state.currentProfile.role === "okul" && state.currentProfile.kurum_kodu) q = q.eq("kurum_kodu", state.currentProfile.kurum_kodu);
    if (state.currentProfile.role === "ogrenci") q = q.eq("kurum_kodu", state.currentProfile.kurum_kodu || "").eq("ogrenci_no", state.currentProfile.ogrenci_no || "");
    return q;
  }));
  const combined = [];
  responses.forEach((res) => { if (Array.isArray(res.data)) combined.push(...res.data); });
  state.examResults = combined.sort((a, b) => toNum(b.puan ?? b.toplam_net) - toNum(a.puan ?? a.toplam_net));
  renderResults();
}

export function renderResults() {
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
  if (!n) { tbody.innerHTML = `<tr><td colspan="9" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Sonuç kaydı bulunamadı.</td></tr>`; return; }
  tbody.innerHTML = state.examResults.map((r, i) => `
    <tr class="hover:bg-sky-500/5 transition">
      <td class="py-2 px-3.5 font-mono font-bold">${i + 1}</td>
      <td class="py-2 px-3.5"><div class="font-medium">${escapeHtml(r.ad_soyad || "-")}</div><div class="text-[11px] font-mono" style="color: var(--muted);">No: ${escapeHtml(r.ogrenci_no || "-")}</div></td>
      <td class="py-2 px-3.5"><div>${escapeHtml(r.okul_adi || "-")}</div><div class="text-[11px] font-mono" style="color: var(--muted);">Kod: ${escapeHtml(r.kurum_kodu || "-")}</div></td>
      <td class="py-2 px-3.5 text-xs">${escapeHtml([r.il, r.ilce].filter(Boolean).join(" / ") || "-")}</td>
      <td class="py-2 px-3.5 font-mono text-xs">${escapeHtml(r.sinif || "-")}</td>
      <td class="py-2 px-3.5 font-mono text-xs">${toNum(r.toplam_dogru)}</td>
      <td class="py-2 px-3.5 font-mono text-xs">${toNum(r.toplam_yanlis)}</td>
      <td class="py-2 px-3.5 font-mono font-semibold text-sky-400">${toNum(r.toplam_net).toFixed(2)}</td>
      <td class="py-2 px-3.5 font-mono font-semibold">${toNum(r.puan ?? r.toplam_net).toFixed(2)}</td>
    </tr>`).join("");
}

export function bindAppEvents() {
  $("btnRefreshYears")?.addEventListener("click", loadAcademicYears);
  $("btnRefreshExams")?.addEventListener("click", loadExams);
  $("examYearFilter")?.addEventListener("change", renderExams);
  $("btnRefreshProfiles")?.addEventListener("click", loadProfiles);
  $("roleFilter")?.addEventListener("change", renderProfiles);
  $("answerKeyExamSelect")?.addEventListener("change", loadAnswerKeyForSelectedExam);
  $("resultUploadYearSelect")?.addEventListener("change", syncExamResultDropdowns);
  $("resultFilterExamSelect")?.addEventListener("change", loadResults);
  $("btnRefreshResults")?.addEventListener("click", loadResults);
}
