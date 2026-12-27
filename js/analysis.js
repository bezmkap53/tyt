import { supabase, SUBJECT_ORDER } from "./config.js";
import { state } from "./state.js";
import {
  $,
  escapeHtml,
  toNum,
  parseSinifSube,
  showAlert,
  hideAlert,
  getResultsTableName,
  calculateTytScore,
  customConfirm
} from "./utils.js";
import { printStudentReportCard } from "./reportCard.js";

function getSchoolFilterKey(r) {
  return `${String(r.kurum_kodu || "").trim()}__${String(r.okul_adi || r.kurum_kodu || "-").trim()}`;
}

function getRowClassParts(r) {
  return parseSinifSube(r?.sinif, r?.sube);
}

export function syncAnalysisDropdowns() {
  const yearSel = $("analysisYearFilter");
  const examSel = $("analysisExamFilter");
  if (yearSel) {
    const prevYr = yearSel.value || "all";
    yearSel.innerHTML =
      `<option value="all">Tüm Yıllar</option>` +
      state.academicYears.map((y) => `<option value="${escapeHtml(y.id)}">${escapeHtml(y.name)}${y.is_active ? " (Aktif)" : ""}</option>`).join("");
    yearSel.value = prevYr === "all" || state.academicYears.some((y) => String(y.id) === String(prevYr)) ? prevYr : "all";
  }

  const selectedYrId = yearSel?.value || "all";
  const selectedYrObj = selectedYrId !== "all" ? state.academicYears.find((y) => String(y.id) === String(selectedYrId)) : null;
  const filteredExams = selectedYrId === "all"
    ? state.exams
    : state.exams.filter((ex) => {
        const idMatch = ex.academic_year_id != null && String(ex.academic_year_id) === String(selectedYrId);
        const nameMatch = Boolean(selectedYrObj && ex.akademik_yil && String(ex.akademik_yil) === String(selectedYrObj.name));
        return idMatch || nameMatch;
      });

  if (examSel) {
    const prevEx = examSel.value || "all";
    examSel.innerHTML =
      `<option value="all">Tüm Sınavlar</option>` +
      filteredExams.map((ex) => {
        const eName = ex.sinav_adi || ex.name || "-";
        const eType = ex.tur || ex.sinav_turu || ex.exam_type || "";
        return `<option value="${escapeHtml(ex.id)}">${escapeHtml(eName)}${eType ? ` (${escapeHtml(eType)})` : ""}</option>`;
      }).join("");
    examSel.value = prevEx === "all" || filteredExams.some((ex) => String(ex.id) === String(prevEx)) ? prevEx : "all";
  }

  syncLocationFilterDropdowns();
}

function syncLocationFilterDropdowns() {
  const citySel = $("analysisCityFilter");
  const distSel = $("analysisDistrictFilter");
  const schoolSel = $("analysisSchoolFilter");
  const classSel = $("analysisClassFilter");
  const sectionSel = $("analysisSectionFilter");
  if (!citySel || !distSel || !schoolSel) return;

  const cities = [...new Set(state.analysisRawRows.map((r) => String(r.il || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr"));
  const prevCity = citySel.value || "all";
  citySel.innerHTML = `<option value="all">Tüm İller</option>` + cities.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  if (state.currentProfile?.role === "il" && state.currentProfile.il && cities.includes(state.currentProfile.il)) {
    citySel.value = state.currentProfile.il;
    citySel.disabled = true;
  } else {
    citySel.disabled = false;
    citySel.value = prevCity === "all" || cities.includes(prevCity) ? prevCity : "all";
  }

  const activeCity = citySel.value;
  const distRows = activeCity === "all"
    ? state.analysisRawRows
    : state.analysisRawRows.filter((r) => String(r.il || "").trim() === activeCity);
  const districts = [...new Set(distRows.map((r) => String(r.ilce || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr"));
  const prevDist = distSel.value || "all";
  distSel.innerHTML = `<option value="all">Tüm İlçeler</option>` + districts.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join("");
  if (state.currentProfile?.role === "ilce" && state.currentProfile.ilce && districts.includes(state.currentProfile.ilce)) {
    distSel.value = state.currentProfile.ilce;
    distSel.disabled = true;
  } else {
    distSel.disabled = false;
    distSel.value = prevDist === "all" || districts.includes(prevDist) ? prevDist : "all";
  }

  const activeDist = distSel.value;
  const schoolRows = distRows.filter((r) => activeDist === "all" || String(r.ilce || "").trim() === activeDist);
  const schoolMap = new Map();
  schoolRows.forEach((r) => {
    const key = getSchoolFilterKey(r);
    const label = String(r.okul_adi || r.kurum_kodu || "-").trim();
    if (!schoolMap.has(key)) schoolMap.set(key, label);
  });
  const schools = [...schoolMap.entries()].sort((a, b) => a[1].localeCompare(b[1], "tr"));
  const prevSchool = schoolSel.value || "all";
  schoolSel.innerHTML = `<option value="all">Tüm Okullar</option>` + schools.map(([k, lbl]) => `<option value="${escapeHtml(k)}">${escapeHtml(lbl)}</option>`).join("");
  if (state.currentProfile?.role === "okul" && state.currentProfile.kurum_kodu) {
    const matched = schools.find(([k]) => k.startsWith(`${String(state.currentProfile.kurum_kodu).trim()}__`));
    if (matched) {
      schoolSel.value = matched[0];
      schoolSel.disabled = true;
    } else {
      schoolSel.disabled = false;
      schoolSel.value = prevSchool === "all" || schoolMap.has(prevSchool) ? prevSchool : "all";
    }
  } else {
    schoolSel.disabled = false;
    schoolSel.value = prevSchool === "all" || schoolMap.has(prevSchool) ? prevSchool : "all";
  }

  const activeSchool = schoolSel.value;
  const classRows = schoolRows.filter((r) => activeSchool === "all" || getSchoolFilterKey(r) === activeSchool);
  if (classSel) {
    const classes = [...new Set(
      classRows.map((r) => String(getRowClassParts(r).sinif || "").trim()).filter(Boolean)
    )].sort((a, b) => (Number(a) || 999) - (Number(b) || 999) || a.localeCompare(b, "tr"));
    const prevClass = classSel.value || "all";
    classSel.innerHTML = `<option value="all">Tüm Sınıflar</option>` + classes.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}. Sınıf</option>`).join("");
    classSel.value = prevClass === "all" || classes.includes(prevClass) ? prevClass : "all";
  }

  const activeClass = classSel?.value || "all";
  if (sectionSel) {
    const sectionRows = classRows.filter((r) => activeClass === "all" || String(getRowClassParts(r).sinif || "").trim() === activeClass);
    const sections = [...new Set(
      sectionRows.map((r) => String(getRowClassParts(r).sube || "").trim().toUpperCase()).filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, "tr"));
    const prevSection = sectionSel.value || "all";
    sectionSel.innerHTML = `<option value="all">Tüm Şubeler</option>` + sections.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)} Şubesi</option>`).join("");
    sectionSel.value = prevSection === "all" || sections.includes(prevSection) ? prevSection : "all";
  }
}

export function applyAnalysisFilters() {
  const cityVal = $("analysisCityFilter")?.value || "all";
  const distVal = $("analysisDistrictFilter")?.value || "all";
  const schoolVal = $("analysisSchoolFilter")?.value || "all";
  const classVal = $("analysisClassFilter")?.value || "all";
  const sectionVal = $("analysisSectionFilter")?.value || "all";

  state.analysisRows = state.analysisRawRows.filter((r) => {
    if (cityVal !== "all" && String(r.il || "").trim() !== cityVal) return false;
    if (distVal !== "all" && String(r.ilce || "").trim() !== distVal) return false;
    if (schoolVal !== "all" && getSchoolFilterKey(r) !== schoolVal) return false;
    const parts = getRowClassParts(r);
    if (classVal !== "all" && String(parts.sinif || "").trim() !== classVal) return false;
    if (sectionVal !== "all" && String(parts.sube || "").trim().toUpperCase() !== sectionVal) return false;
    return true;
  });
  renderAnalysis();
}

export async function loadAnalysis() {
  if (!state.currentProfile) return;
  hideAlert($("analysisMsg"));

  const examFilter = $("analysisExamFilter")?.value || "all";
  const selectedExam = examFilter !== "all" ? state.exams.find((x) => String(x.id) === String(examFilter)) : null;
  const tablesToQuery = selectedExam
    ? [getResultsTableName(selectedExam.tur || selectedExam.sinav_turu || selectedExam.exam_type)]
    : ["tyt_results", "ayt_results"];

  const applyScope = (tableName) => {
    let q = supabase.from(tableName).select("*");
    if (examFilter !== "all") q = q.eq("exam_id", examFilter);
    if (state.currentProfile.role === "il" && state.currentProfile.il) q = q.eq("il", state.currentProfile.il);
    if (state.currentProfile.role === "ilce" && state.currentProfile.ilce) q = q.eq("ilce", state.currentProfile.ilce);
    if (state.currentProfile.role === "okul" && state.currentProfile.kurum_kodu) q = q.eq("kurum_kodu", state.currentProfile.kurum_kodu);
    if (state.currentProfile.role === "ogrenci") {
      q = q.eq("kurum_kodu", state.currentProfile.kurum_kodu || "").eq("ogrenci_no", state.currentProfile.ogrenci_no || "");
    }
    return q;
  };

  const responses = await Promise.all(tablesToQuery.map((t) => applyScope(t)));
  const combined = [];
  const errors = [];
  responses.forEach((res) => {
    if (res.error) errors.push(res.error.message);
    else if (Array.isArray(res.data)) combined.push(...res.data);
  });
  if (errors.length) {
    showAlert($("analysisMsg"), "Supabase okuma hatası: " + errors.join(" | "));
  }

  const yearFilter = $("analysisYearFilter")?.value || "all";
  const examYearMap = new Map(state.exams.map((ex) => [String(ex.id), String(ex.academic_year_id || "")]));
  state.analysisRawRows = yearFilter === "all"
    ? combined
    : combined.filter((r) => {
        const direct = String(r.academic_year_id || "");
        if (direct) return direct === String(yearFilter);
        return examYearMap.get(String(r.exam_id)) === String(yearFilter);
      });

  syncLocationFilterDropdowns();
  applyAnalysisFilters();
}

export function renderAnalysis() {
  const n = state.analysisRows.length;
  const sumD = state.analysisRows.reduce((acc, r) => acc + toNum(r.toplam_dogru), 0);
  const sumNet = state.analysisRows.reduce((acc, r) => acc + toNum(r.toplam_net), 0);
  const sumPuan = state.analysisRows.reduce((acc, r) => {
    const isTyt = String(r.sinav_turu || "").toUpperCase() === "TYT" || (!r.sinav_turu && r.ders_detay && typeof r.ders_detay === "object" && "Türkçe" in r.ders_detay);
    return acc + toNum(isTyt ? calculateTytScore(r.ders_detay, r.toplam_net) : (r.puan ?? r.toplam_net));
  }, 0);

  if ($("anStatCount")) $("anStatCount").textContent = String(n);
  if ($("anStatDogru")) $("anStatDogru").textContent = n ? (sumD / n).toFixed(2) : "0.00";
  if ($("anStatNet")) $("anStatNet").textContent = n ? (sumNet / n).toFixed(2) : "0.00";
  if ($("anStatPuan")) $("anStatPuan").textContent = n ? (sumPuan / n).toFixed(2) : "0.00";

  const subjectStats = new Map();
  state.analysisRows.forEach((r) => {
    const det = r.ders_detay;
    if (!det || typeof det !== "object") return;
    Object.entries(det).forEach(([ders, v]) => {
      if (!v || typeof v !== "object") return;
      if (!subjectStats.has(ders)) subjectStats.set(ders, { count: 0, d: 0, y: 0, b: 0, net: 0 });
      const st = subjectStats.get(ders);
      st.count += 1;
      st.d += toNum(v.d);
      st.y += toNum(v.y);
      st.b += toNum(v.b);
      st.net += v.net !== undefined && v.net !== null && v.net !== "" ? toNum(v.net) : (toNum(v.d) - toNum(v.y) / 4);
    });
  });

  const getSubjectOrder = (name) => {
    const idx = SUBJECT_ORDER.indexOf(name);
    return idx === -1 ? 999 : idx;
  };
  const subList = [...subjectStats.entries()].sort((a, b) => getSubjectOrder(a[0]) - getSubjectOrder(b[0]));
  if ($("anSubjectCount")) $("anSubjectCount").textContent = `${subList.length} ders`;
  const subBody = $("anSubjectsBody");
  if (subBody) {
    if (!subList.length) {
      subBody.innerHTML = `<tr><td colspan="5" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Ders detayı bulunamadı.</td></tr>`;
    } else {
      subBody.innerHTML = subList.map(([ders, st]) => `
        <tr class="hover:bg-sky-500/5 transition">
          <td class="py-2 px-3.5 font-medium">${escapeHtml(ders)}</td>
          <td class="py-2 px-3.5 font-mono text-xs text-emerald-400">${(st.d / st.count).toFixed(2)}</td>
          <td class="py-2 px-3.5 font-mono text-xs text-rose-400">${(st.y / st.count).toFixed(2)}</td>
          <td class="py-2 px-3.5 font-mono text-xs">${(st.b / st.count).toFixed(2)}</td>
          <td class="py-2 px-3.5 font-mono font-semibold text-sky-400">${(st.net / st.count).toFixed(2)}</td>
        </tr>
      `).join("");
    }
  }

  const subjectNames = subList.map(([ders]) => ders);
  const shortSubjectHeader = (name) => {
    if (name === "Din Kültürü ve Ahlak Bilgisi") return "DKAB Net";
    if (name === "Temel Matematik") return "Temel Mat Net";
    return `${name} Net`;
  };

  const districtMap = new Map();
  const schoolMap = new Map();
  state.analysisRows.forEach((r) => {
    const isTyt = String(r.sinav_turu || "").toUpperCase() === "TYT" || (!r.sinav_turu && r.ders_detay && typeof r.ders_detay === "object" && "Türkçe" in r.ders_detay);
    const pVal = toNum(isTyt ? calculateTytScore(r.ders_detay, r.toplam_net) : (r.puan ?? r.toplam_net));
    const netVal = toNum(r.toplam_net);
    const ilceKey = String(r.ilce || "Belirtilmemiş").trim();
    if (!districtMap.has(ilceKey)) districtMap.set(ilceKey, { name: ilceKey, count: 0, net: 0, puan: 0, subs: {} });
    const dSt = districtMap.get(ilceKey);
    dSt.count += 1; dSt.net += netVal; dSt.puan += pVal;

    const schoolKey = `${r.kurum_kodu || ""}__${r.okul_adi || "-"}`;
    if (!schoolMap.has(schoolKey)) {
      schoolMap.set(schoolKey, { name: r.okul_adi || r.kurum_kodu || "-", ilce: ilceKey, count: 0, net: 0, puan: 0, subs: {} });
    }
    const sSt = schoolMap.get(schoolKey);
    sSt.count += 1; sSt.net += netVal; sSt.puan += pVal;

    const det = r.ders_detay;
    if (det && typeof det === "object") {
      Object.entries(det).forEach(([ders, v]) => {
        if (!v || typeof v !== "object") return;
        const sNet = v.net !== undefined && v.net !== null && v.net !== "" ? toNum(v.net) : (toNum(v.d) - toNum(v.y) / 4);
        if (!dSt.subs[ders]) dSt.subs[ders] = { sum: 0, count: 0 };
        dSt.subs[ders].sum += sNet;
        dSt.subs[ders].count += 1;
        if (!sSt.subs[ders]) sSt.subs[ders] = { sum: 0, count: 0 };
        sSt.subs[ders].sum += sNet;
        sSt.subs[ders].count += 1;
      });
    }
  });

  const subHeaderCells = subjectNames
    .map((ders) => `<th class="py-2.5 px-2.5 whitespace-nowrap text-xs">${escapeHtml(shortSubjectHeader(ders))}</th>`)
    .join("");

  const dHead = $("anDistrictHead");
  if (dHead) {
    dHead.innerHTML = `
      <tr>
        <th class="py-2.5 px-3.5">Sıra</th>
        <th class="py-2.5 px-3.5">İlçe</th>
        <th class="py-2.5 px-3.5">Katılımcı</th>
        ${subHeaderCells}
        <th class="py-2.5 px-3.5 whitespace-nowrap">Top. Net Ort.</th>
        <th class="py-2.5 px-3.5 whitespace-nowrap">Puan Ort.</th>
      </tr>`;
  }

  const dList = [...districtMap.values()].sort((a, b) => (b.puan / b.count) - (a.puan / a.count));
  if ($("anDistrictCount")) $("anDistrictCount").textContent = `${dList.length} ilçe`;
  const dBody = $("anDistrictBody");
  const dColspan = 5 + subjectNames.length;
  if (dBody) {
    dBody.innerHTML = dList.length
      ? dList.map((d, i) => `
          <tr class="hover:bg-sky-500/5 transition">
            <td class="py-2 px-3.5 font-mono font-bold">${i + 1}</td>
            <td class="py-2 px-3.5 font-medium whitespace-nowrap">${escapeHtml(d.name)}</td>
            <td class="py-2 px-3.5 font-mono text-xs">${d.count}</td>
            ${subjectNames.map((ders) => {
              const st = d.subs[ders];
              const val = st && st.count ? (st.sum / st.count).toFixed(2) : "-";
              return `<td class="py-2 px-3 font-mono text-xs">${val}</td>`;
            }).join("")}
            <td class="py-2 px-3.5 font-mono text-xs font-semibold text-sky-400">${(d.net / d.count).toFixed(2)}</td>
            <td class="py-2 px-3.5 font-mono font-semibold">${(d.puan / d.count).toFixed(2)}</td>
          </tr>`).join("")
      : `<tr><td colspan="${dColspan}" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Kayıt bulunamadı.</td></tr>`;
  }

  const scHead = $("anSchoolHead");
  if (scHead) {
    scHead.innerHTML = `
      <tr>
        <th class="py-2.5 px-3">Sıra</th>
        <th class="py-2.5 px-3">Okul</th>
        <th class="py-2.5 px-3">İlçe</th>
        <th class="py-2.5 px-3">Katılımcı</th>
        ${subHeaderCells}
        <th class="py-2.5 px-3 whitespace-nowrap">Top. Net Ort.</th>
        <th class="py-2.5 px-3 whitespace-nowrap">Puan Ort.</th>
      </tr>`;
  }

  const scList = [...schoolMap.values()].sort((a, b) => (b.puan / b.count) - (a.puan / a.count));
  if ($("anSchoolCount")) $("anSchoolCount").textContent = `${scList.length} okul`;
  const scBody = $("anSchoolBody");
  const scColspan = 6 + subjectNames.length;
  if (scBody) {
    scBody.innerHTML = scList.length
      ? scList.map((s, i) => `
          <tr class="hover:bg-sky-500/5 transition">
            <td class="py-2 px-3 font-mono font-bold">${i + 1}</td>
            <td class="py-2 px-3 font-medium max-w-[260px] truncate" title="${escapeHtml(s.name)}">${escapeHtml(s.name)}</td>
            <td class="py-2 px-3 text-xs whitespace-nowrap">${escapeHtml(s.ilce)}</td>
            <td class="py-2 px-3 font-mono text-xs">${s.count}</td>
            ${subjectNames.map((ders) => {
              const st = s.subs[ders];
              const val = st && st.count ? (st.sum / st.count).toFixed(2) : "-";
              return `<td class="py-2 px-2.5 font-mono text-xs">${val}</td>`;
            }).join("")}
            <td class="py-2 px-3 font-mono text-xs font-semibold text-sky-400">${(s.net / s.count).toFixed(2)}</td>
            <td class="py-2 px-3 font-mono font-semibold">${(s.puan / s.count).toFixed(2)}</td>
          </tr>`).join("")
      : `<tr><td colspan="${scColspan}" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Kayıt bulunamadı.</td></tr>`;
  }

  const stHead = $("anStudentHead");
  if (stHead) {
    stHead.innerHTML = `
      <tr>
        <th class="py-2.5 px-3.5">Sıra</th>
        <th class="py-2.5 px-3.5">Öğrenci</th>
        <th class="py-2.5 px-3.5">Okul</th>
        <th class="py-2.5 px-3.5">İlçe</th>
        <th class="py-2.5 px-3.5">Sınıf</th>
        ${subHeaderCells}
        <th class="py-2.5 px-3.5 whitespace-nowrap">Top. Net</th>
        <th class="py-2.5 px-3.5 whitespace-nowrap">Puan</th>
        <th class="py-2.5 px-3.5 text-right whitespace-nowrap">Karne</th>
      </tr>`;
  }

  const stList = [...state.analysisRows].map((r) => {
    const isTyt = String(r.sinav_turu || "").toUpperCase() === "TYT" || (!r.sinav_turu && r.ders_detay && typeof r.ders_detay === "object" && "Türkçe" in r.ders_detay);
    const pVal = toNum(isTyt ? calculateTytScore(r.ders_detay, r.toplam_net) : (r.puan ?? r.toplam_net));
    return { ...r, _pVal: pVal };
  }).sort((a, b) => b._pVal - a._pVal);

  if ($("anStudentCount")) $("anStudentCount").textContent = `${stList.length} öğrenci`;
  const stBody = $("anStudentBody");
  const stColspan = 8 + subjectNames.length;
  if (stBody) {
    if (stList.length) {
      stBody.innerHTML = stList.map((st, i) => `
          <tr class="hover:bg-sky-500/5 transition">
            <td class="py-2 px-3.5 font-mono font-bold">${i + 1}</td>
            <td class="py-2 px-3.5 whitespace-nowrap">
              <div class="font-medium">${escapeHtml(st.ad_soyad || "-")}</div>
              <div class="text-[11px] font-mono" style="color: var(--muted);">No: ${escapeHtml(st.ogrenci_no || "-")}</div>
            </td>
            <td class="py-2 px-3.5 text-xs whitespace-nowrap">${escapeHtml(st.okul_adi || st.kurum_kodu || "-")}</td>
            <td class="py-2 px-3.5 text-xs whitespace-nowrap">${escapeHtml(st.ilce || "-")}</td>
            <td class="py-2 px-3.5 font-mono text-xs whitespace-nowrap">${escapeHtml(st.sinif || "-")}</td>
            ${subjectNames.map((ders) => {
              const v = st.ders_detay && typeof st.ders_detay === "object" ? st.ders_detay[ders] : null;
              const val = v && typeof v === "object"
                ? (v.net !== undefined && v.net !== null && v.net !== "" ? toNum(v.net) : (toNum(v.d) - toNum(v.y) / 4)).toFixed(2)
                : "-";
              return `<td class="py-2 px-3 font-mono text-xs">${val}</td>`;
            }).join("")}
            <td class="py-2 px-3.5 font-mono text-xs font-semibold text-sky-400">${toNum(st.toplam_net).toFixed(2)}</td>
            <td class="py-2 px-3.5 font-mono font-semibold">${st._pVal.toFixed(2)}</td>
            <td class="py-2 px-3.5 text-right whitespace-nowrap">
              <button type="button" data-analysis-karne-idx="${i}" class="rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-400 hover:bg-sky-500/20 transition cursor-pointer">
                Karne
              </button>
            </td>
          </tr>`).join("");

      stBody.querySelectorAll("[data-analysis-karne-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.analysisKarneIdx);
          const row = stList[idx];
          if (row) printStudentReportCard([row]);
        });
      });
    } else {
      stBody.innerHTML = `<tr><td colspan="${stColspan}" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Kayıt bulunamadı.</td></tr>`;
    }
  }
}

export function bindAnalysisEvents() {
  $("analysisYearFilter")?.addEventListener("change", () => {
    syncAnalysisDropdowns();
    loadAnalysis();
  });
  $("analysisExamFilter")?.addEventListener("change", loadAnalysis);
  $("analysisCityFilter")?.addEventListener("change", () => {
    if ($("analysisDistrictFilter")) $("analysisDistrictFilter").value = "all";
    if ($("analysisSchoolFilter")) $("analysisSchoolFilter").value = "all";
    syncLocationFilterDropdowns();
    applyAnalysisFilters();
  });
  $("analysisDistrictFilter")?.addEventListener("change", () => {
    if ($("analysisSchoolFilter")) $("analysisSchoolFilter").value = "all";
    syncLocationFilterDropdowns();
    applyAnalysisFilters();
  });
  $("analysisSchoolFilter")?.addEventListener("change", () => {
    if ($("analysisClassFilter")) $("analysisClassFilter").value = "all";
    if ($("analysisSectionFilter")) $("analysisSectionFilter").value = "all";
    syncLocationFilterDropdowns();
    applyAnalysisFilters();
  });
  $("analysisClassFilter")?.addEventListener("change", () => {
    if ($("analysisSectionFilter")) $("analysisSectionFilter").value = "all";
    syncLocationFilterDropdowns();
    applyAnalysisFilters();
  });
  $("analysisSectionFilter")?.addEventListener("change", applyAnalysisFilters);
  $("btnRefreshAnalysis")?.addEventListener("click", loadAnalysis);

  $("btnPrintAnalysisStudentReportCard")?.addEventListener("click", async () => {
    if (!state.analysisRows.length) {
      showAlert($("analysisMsg"), "Yazdırılacak öğrenci karnesi bulunamadı.");
      return;
    }
    if (state.currentProfile?.role === "ogrenci" || state.analysisRows.length === 1) {
      printStudentReportCard(state.analysisRows);
      return;
    }
    if (!(await customConfirm(`${state.analysisRows.length} öğrenci için karne ayrı sayfalarda yazdırılsın mı?`))) {
      return;
    }
    printStudentReportCard(state.analysisRows);
  });

  $("btnPrintAnalysis")?.addEventListener("click", () => {
    const yearText = $("analysisYearFilter")?.selectedOptions?.[0]?.textContent || "Tüm Yıllar";
    const examText = $("analysisExamFilter")?.selectedOptions?.[0]?.textContent || "Tüm Sınavlar";
    const cityText = $("analysisCityFilter")?.selectedOptions?.[0]?.textContent || "Tüm İller";
    const distText = $("analysisDistrictFilter")?.selectedOptions?.[0]?.textContent || "Tüm İlçeler";
    const schoolText = $("analysisSchoolFilter")?.selectedOptions?.[0]?.textContent || "Tüm Okullar";
    const classText = $("analysisClassFilter")?.selectedOptions?.[0]?.textContent || "Tüm Sınıflar";
    const sectionText = $("analysisSectionFilter")?.selectedOptions?.[0]?.textContent || "Tüm Şubeler";

    const filterSummary = [yearText, examText, cityText, distText, schoolText, classText, sectionText].join(" · ");
    const countText = $("anStatCount")?.textContent || "0";
    const dogruText = $("anStatDogru")?.textContent || "0.00";
    const netText = $("anStatNet")?.textContent || "0.00";
    const puanText = $("anStatPuan")?.textContent || "0.00";

    const subjectsHtml = $("anSubjectsBody")?.innerHTML || "";
    const districtHeadHtml = $("anDistrictHead")?.innerHTML || "";
    const districtBodyHtml = $("anDistrictBody")?.innerHTML || "";
    const schoolHeadHtml = $("anSchoolHead")?.innerHTML || "";
    const schoolBodyHtml = $("anSchoolBody")?.innerHTML || "";
    const studentHeadHtml = $("anStudentHead")?.innerHTML || "";
    const studentBodyHtml = $("anStudentBody")?.innerHTML || "";

    const win = window.open("", "_blank");
    if (!win) {
      showAlert($("analysisMsg"), "Yazdırma penceresi açılamadı. Tarayıcı pop-up engelleyicisini kontrol edin.");
      return;
    }

    win.document.write(`<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>Sınav Analizi Raporu</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 14px; font-size: 11px; }
    h1 { font-size: 16px; margin: 0 0 4px 0; }
    h2 { font-size: 13px; margin: 14px 0 6px 0; }
    .meta { font-size: 10.5px; color: #475569; margin-bottom: 10px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; background: #f8fafc; }
    .kpi-lbl { font-size: 10px; color: #475569; }
    .kpi-val { font-size: 14px; font-weight: 700; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 10px; margin-bottom: 10px; }
    th, td { border: 1px solid #cbd5e1; padding: 4px 5px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    .page-break { page-break-before: always; break-before: page; }
    @media print { @page { size: A4 landscape; margin: 8mm; } body { margin: 0; } }
  </style>
</head>
<body>
  <h1>Sınav Analizi Raporu</h1>
  <div class="meta">Filtreler: ${escapeHtml(filterSummary)} · Tarih: ${escapeHtml(new Date().toLocaleDateString("tr-TR"))}</div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-lbl">Katılımcı Sayısı</div><div class="kpi-val">${escapeHtml(countText)}</div></div>
    <div class="kpi"><div class="kpi-lbl">Ortalama Doğru</div><div class="kpi-val">${escapeHtml(dogruText)}</div></div>
    <div class="kpi"><div class="kpi-lbl">Ortalama Net</div><div class="kpi-val">${escapeHtml(netText)}</div></div>
    <div class="kpi"><div class="kpi-lbl">Ortalama Puan</div><div class="kpi-val">${escapeHtml(puanText)}</div></div>
  </div>
  <h2>Ders Bazlı Ortalama (Doğru / Yanlış / Boş / Net)</h2>
  <table>
    <thead>
      <tr><th>Ders</th><th>Doğru Ort.</th><th>Yanlış Ort.</th><th>Boş Ort.</th><th>Net Ort.</th></tr>
    </thead>
    <tbody>${subjectsHtml}</tbody>
  </table>
  <h2>İlçe Sıralaması</h2>
  <table>
    <thead>${districtHeadHtml}</thead>
    <tbody>${districtBodyHtml}</tbody>
  </table>
  <h2>Okul Sıralaması</h2>
  <table>
    <thead>${schoolHeadHtml}</thead>
    <tbody>${schoolBodyHtml}</tbody>
  </table>
  <h2 class="page-break">Öğrenci Sıralaması</h2>
  <table>
    <thead>${studentHeadHtml}</thead>
    <tbody>${studentBodyHtml}</tbody>
  </table>
</body>
</html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  });
}
