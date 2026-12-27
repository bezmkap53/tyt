import { SESSION_KEY, TYT_SCORE_CONFIG } from "./config.js";

export const $ = (id) => document.getElementById(id);

export function customConfirm(message) {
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
  const s = String(v ?? "").replace(",", ".").trim();
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

export function parseSinifSube(sinifValue, subeValue = "") {
  const rawSinif = String(sinifValue ?? "").trim();
  const rawSube = String(subeValue ?? "").trim();
  if (rawSinif && rawSube) return { sinif: rawSinif, sube: rawSube };
  const combined = rawSinif || rawSube;
  if (!combined) return { sinif: null, sube: null };

  const slashMatch = combined.match(/^(\d{1,2})\s*[\/\-_]\s*([A-Za-zÇĞİÖŞÜçğıöşü]+)$/);
  if (slashMatch) return { sinif: slashMatch[1], sube: slashMatch[2].toUpperCase() };

  const compactMatch = combined.match(/^(\d{1,2})\s*([A-Za-zÇĞİÖŞÜçğıöşü]+)$/);
  if (compactMatch) return { sinif: compactMatch[1], sube: compactMatch[2].toUpperCase() };

  return { sinif: rawSinif || null, sube: rawSube || null };
}

export function formatSinifSube(profile) {
  const parsed = parseSinifSube(profile?.sinif, profile?.sube);
  if (parsed.sinif && parsed.sube) return `${parsed.sinif}/${parsed.sube}`;
  return parsed.sinif || parsed.sube || "-";
}

export function formatDateTR(isoDate) {
  if (!isoDate) return "-";
  const parts = String(isoDate).split("-");
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : isoDate;
}

export function showAlert(el, msg, isOk = false) {
  if (!el) return;
  el.textContent = msg;
  el.classList.remove(
    "hidden",
    "border-rose-500/40", "bg-rose-500/10", "text-rose-400",
    "border-emerald-500/40", "bg-emerald-500/10", "text-emerald-400"
  );
  if (isOk) el.classList.add("border-emerald-500/40", "bg-emerald-500/10", "text-emerald-400");
  else el.classList.add("border-rose-500/40", "bg-rose-500/10", "text-rose-400");
}

export function hideAlert(el) {
  if (!el) return;
  el.classList.add("hidden");
  el.textContent = "";
}

export function saveSessionProfile(profile) {
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(profile)); } catch {}
}

export function loadSessionProfile() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch { return null; }
}

export function clearSessionProfile() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch {}
}

export function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const label = theme === "dark" ? "Açık Tema" : "Koyu Tema";
  if ($("themeToggleAuth")) $("themeToggleAuth").textContent = label;
  if ($("themeToggleApp")) $("themeToggleApp").textContent = label;
}

export function getResultsTableName(examType) {
  return String(examType || "TYT").toUpperCase() === "AYT" ? "ayt_results" : "tyt_results";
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

export function buildSubjectKeys(subject, suffixList) {
  const bases = [subject.label, subject.key, ...(subject.aliases || [])];
  const keys = [];
  bases.forEach((b) => {
    suffixList.forEach((sf) => {
      keys.push(`${b} ${sf}`, `${b}_${sf}`, `${b}-${sf}`, `${b}${sf}`, `${b}.${sf}`);
    });
  });
  return keys;
}

export function getField(row, keys) {
  const normalizedKeys = keys.map((k) => normalizeSlug(k));
  const rowEntries = Object.keys(row).map((rk) => ({
    raw: rk,
    norm: normalizeSlug(rk),
    val: row[rk]
  }));

  for (const nk of normalizedKeys) {
    const hit = rowEntries.find((e) => e.norm === nk && e.val !== "" && e.val != null);
    if (hit) return hit.val;
  }
  for (const nk of normalizedKeys) {
    if (nk.length < 3) continue;
    const hit = rowEntries.find((e) => e.norm.includes(nk) && e.val !== "" && e.val != null);
    if (hit) return hit.val;
  }
  return "";
}
