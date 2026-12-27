import { REPORT_SUBJECT_SEQUENCE, REPORT_SUBJECT_ALIASES } from "./config.js";

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

export function normalizeSubject(name) {
  const raw = String(name || "").trim();
  if (!raw) return "";
  const key = raw.toLocaleLowerCase("tr-TR").replace(/\s+/g, " ");
  if (REPORT_SUBJECT_ALIASES[key]) return REPORT_SUBJECT_ALIASES[key];
  const prefix = key.split(/[\s\-–:]/)[0];
  return REPORT_SUBJECT_ALIASES[prefix] || raw;
}

export function sortSubjects(subjects) {
  return [...subjects].sort((a, b) => {
    const idxA = REPORT_SUBJECT_SEQUENCE.indexOf(normalizeSubject(a));
    const idxB = REPORT_SUBJECT_SEQUENCE.indexOf(normalizeSubject(b));
    const rankA = idxA === -1 ? REPORT_SUBJECT_SEQUENCE.length : idxA;
    const rankB = idxB === -1 ? REPORT_SUBJECT_SEQUENCE.length : idxB;
    if (rankA !== rankB) return rankA - rankB;
    return String(a).localeCompare(String(b), "tr-TR");
  });
}

export function renderReportCard(container, row) {
  if (!container || !row) return;

  const detail = row.ders_detay && typeof row.ders_detay === "object" ? row.ders_detay : {};
  const orderedSubjects = sortSubjects(Object.keys(detail));

  const summaryRowsHtml = orderedSubjects.map((subj) => {
    const st = detail[subj] || { d: 0, y: 0, b: 0, net: 0 };
    return `
      <tr>
        <td>${escapeHtml(normalizeSubject(subj))}</td>
        <td class="badge-d">${st.d ?? 0}</td>
        <td class="badge-y">${st.y ?? 0}</td>
        <td class="badge-b">${st.b ?? 0}</td>
        <td>${Number(st.net ?? 0).toFixed(2)}</td>
      </tr>
    `;
  }).join("");

  const studentName = escapeHtml(row.student_name || row.ad_soyad || "Öğrenci");
  const instCode = escapeHtml(row.institution_code || row.kurum_kodu || "-");
  const score = escapeHtml(row.score ?? row.puan ?? "-");
  const totalNet = escapeHtml(row.total_net ?? row.net ?? "-");

  container.classList.remove("hidden");
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
      <div>
        <h3 style="margin:0;">Öğrenci Karne Özeti — ${studentName}</h3>
        <div style="font-size:13px;color:var(--muted);margin-top:4px;">
          Kurum Kodu: ${instCode} · Puan: ${score} · Toplam Net: ${totalNet}
        </div>
      </div>
      <button type="button" class="btn no-print" data-action="print-report">Yazdır</button>
    </div>
    <table>
      <thead>
        <tr>
          <th>Ders</th>
          <th>D</th>
          <th>Y</th>
          <th>B</th>
          <th>Net</th>
        </tr>
      </thead>
      <tbody>
        ${summaryRowsHtml || '<tr><td colspan="5">Ders detayı bulunamadı.</td></tr>'}
      </tbody>
    </table>
  `;
}
