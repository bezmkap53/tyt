import { supabase, REPORT_SUBJECT_ORDER, TYT_SCORE_CONFIG } from "./config.js";

export const $ = (id) => document.getElementById(id);

export function sortSubjectEntries(entries) {
  return [...entries].sort((a, b) => {
    const ia = REPORT_SUBJECT_ORDER.indexOf(a[0]);
    const ib = REPORT_SUBJECT_ORDER.indexOf(b[0]);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });
}

export function chunkArray(arr, size = 150) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export async function fetchInChunks(table, column, values, selectClause = "*", extraFilter = null) {
  if (!values.length) return [];
  const chunks = chunkArray(values, 150);
  const results = await Promise.all(
    chunks.map((chunk) => {
      let q = supabase.from(table).select(selectClause).in(column, chunk);
      if (extraFilter) q = extraFilter(q);
      return q;
    })
  );
  const merged = [];
  for (const res of results) {
    if (res.error) throw new Error(res.error.message);
    if (Array.isArray(res.data)) merged.push(...res.data);
  }
  return merged;
}

export function normalizeSlug(str) {
  const map = { ç: "c", Ç: "c", ğ: "g", Ğ: "g", ı: "i", İ: "i", ö: "o", Ö: "o", ş: "s", Ş: "s", ü: "u", Ü: "u" };
  return String(str || "")
    .trim()
    .replace(/[çÇğĞıİöÖşŞüÜ]/g, (ch) => map[ch] || ch)
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");
}

export function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function toNum(v) {
  const n = parseFloat(String(v ?? "").replace(",", ".").trim());
  return Number.isFinite(n) ? n : 0;
}

export function formatDateTR(isoDate) {
  if (!isoDate) return "-";
  const parts = String(isoDate).split("-");
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : isoDate;
}

export function calculateTytScore(detail, fallbackTotalNet = 0) {
  let weightedSum = 0;
  let hasSubjectNet = false;
  if (detail && typeof detail === "object") {
    Object.entries(TYT_SCORE_CONFIG.weights).forEach(([label, coeff]) => {
      const entry = detail[label];
      if (entry && typeof entry === "object") {
        const net = entry.net !== undefined && entry.net !== null && entry.net !== ""
          ? toNum(entry.net)
          : toNum(entry.d) - toNum(entry.y) / 4;
        weightedSum += net * coeff;
        hasSubjectNet = true;
      }
    });
  }
  if (!hasSubjectNet) weightedSum = toNum(fallbackTotalNet) * 3.0;
  return Number((TYT_SCORE_CONFIG.baseScore + weightedSum).toFixed(2));
}

export function filterRowsByYear(rows, yearFilter, exams = []) {
  if (!yearFilter || yearFilter === "all") return rows;
  const examYearMap = new Map(exams.map((ex) => [String(ex.id), ex.academic_year_id]));
  return rows.filter(
    (r) => String(r.academic_year_id ?? examYearMap.get(String(r.exam_id)) ?? "") === String(yearFilter)
  );
}

export function showAlert(el, msg, isOk = false) {
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden", "border-rose-500/40", "bg-rose-500/10", "text-rose-400", "border-emerald-500/40", "bg-emerald-500/10", "text-emerald-400");
  el.classList.add(
    ...(isOk
      ? ["border-emerald-500/40", "bg-emerald-500/10", "text-emerald-400"]
      : ["border-rose-500/40", "bg-rose-500/10", "text-rose-400"])
  );
}

export function hideAlert(el) {
  if (!el) return;
  el.classList.add("hidden");
  el.textContent = "";
}
