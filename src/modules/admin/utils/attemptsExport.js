// ============================================================
// Attempts Export Utility (ExcelJS)
// Generates styled Candidate Results spreadsheet matching
// the standard Candidate-Results-Template.xlsx layout.
// ============================================================

/**
 * Evaluates the status of an attempt row (reusable pure function).
 * Matches the logic in AttemptsPage.
 */
export function getEvaluatedStatus(r) {
  if (!r) return "FAIL";
  if (r.adminDecision === "REJECTED") return "FAIL";
  const res = (r.result || "").toUpperCase();
  if (res === "FAIL" || res === "FAILED") return "FAIL";
  if (res === "PASS" || res === "PASSED") return "PASS";

  const autoRes = (r.autoResult || "").toUpperCase();
  if (autoRes === "PASS" || autoRes === "PASSED") return "PASS";
  if (autoRes === "FAIL" || autoRes === "FAILED") return "FAIL";

  const scoreVal = typeof r.score === "number" ? r.score : (parseInt(r.score, 10) || 0);
  const passMark = r.passMark || 70;
  return scoreVal >= passMark ? "PASS" : "FAIL";
}

/**
 * Sanitizes a string part for use in a file name:
 * - Replaces spaces with "-"
 * - Removes anything except letters, digits, "-", "_", and "."
 */
export function sanitizeFileNamePart(str) {
  if (!str) return "";
  return String(str)
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9_\-.]/g, "");
}

/**
 * Formats a Date object into local date string DD-MM-YYYY (no time).
 */
export function formatLocalTimestamp(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date || Date.now());
  const pad = (n) => String(n).padStart(2, "0");
  const yyyy = d.getFullYear();
  const MM = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  return `${dd}-${MM}-${yyyy}`;
}

/**
 * Builds the export file name based on active filters and current time.
 * Pattern: Candidate-Results_<parts>_<YYYYMMDD-HHmm>.xlsx
 * Cap at 120 characters while preserving timestamp and .xlsx extension.
 */
export function buildExportFileName(filters = {}, now = new Date()) {
  const parts = [];

  // 0. Exam
  if (filters.exam && String(filters.exam).trim()) {
    parts.push(sanitizeFileNamePart(filters.exam.trim()));
  }

  // 1. Stack
  if (filters.stack && String(filters.stack).trim()) {
    parts.push(sanitizeFileNamePart(filters.stack.trim()));
  }

  // 2. Level
  if (filters.level && String(filters.level).trim()) {
    parts.push(sanitizeFileNamePart(filters.level.trim()));
  }

  // 3. Status (Pass or Fail)
  if (filters.result && String(filters.result).trim()) {
    const rawRes = String(filters.result).trim().toUpperCase();
    const formattedStatus = rawRes === "PASS" ? "Pass" : (rawRes === "FAIL" ? "Fail" : (rawRes.charAt(0) + rawRes.slice(1).toLowerCase()));
    parts.push(sanitizeFileNamePart(formattedStatus));
  }

  // 4. Date range
  const hasFrom = Boolean(filters.from && String(filters.from).trim());
  const hasTo = Boolean(filters.to && String(filters.to).trim());
  if (hasFrom && hasTo) {
    parts.push(sanitizeFileNamePart(`${filters.from.trim()}_to_${filters.to.trim()}`));
  } else if (hasFrom) {
    parts.push(sanitizeFileNamePart(`from-${filters.from.trim()}`));
  } else if (hasTo) {
    parts.push(sanitizeFileNamePart(`to-${filters.to.trim()}`));
  }

  const prefix = "Candidate-Results_";
  const timestamp = formatLocalTimestamp(now);
  const suffix = `_${timestamp}.xlsx`;

  let joinedParts = parts.length > 0 ? parts.join("_") : "All-Attempts";

  // Total max length = 120 chars. Keep prefix, timestamp and extension.
  const maxPartsLength = 120 - prefix.length - suffix.length; // 120 - 18 - 19 = 83
  if (joinedParts.length > maxPartsLength) {
    joinedParts = joinedParts.slice(0, maxPartsLength);
  }

  return `${prefix}${joinedParts}${suffix}`;
}

/**
 * Maps a single attempt record to the row values expected by the Excel template.
 */
export function mapAttemptToRow(r) {
  if (!r) return {};

  const candidateName = String(r.candidate || r.candidateName || "").trim();
  const exam = String(r.exam || r.examTitle || "").trim();
  const stack = String(r.stack || "General").trim();

  let score = 0;
  if (typeof r.score === "number" && !isNaN(r.score)) {
    score = r.score;
  } else if (r.score != null && r.score !== "" && r.score !== "—" && !isNaN(Number(r.score))) {
    score = Number(r.score);
  }

  const totalScore = Number(r.totalMarks || r.totalScore || 100);

  const evalStatus = getEvaluatedStatus(r);
  const resultStatus = (evalStatus === "PASS" || evalStatus === "PASSED") ? "PASSED" : "FAILED";

  const rawLevel = r.level != null ? String(r.level).trim() : "";
  const assignedLevel = (!rawLevel || rawLevel === "—" || rawLevel === "NA" || rawLevel === "-") ? "NA" : rawLevel;

  const rawDate = r.submittedAt || r.createdAt;
  let dateObj = null;
  if (rawDate instanceof Date) {
    dateObj = rawDate;
  } else if (rawDate) {
    const s = String(rawDate);
    const withZ = (/[Z+\-]\d*$/.test(s.trim()) || s.endsWith("Z")) ? s : s + "Z";
    const parsed = new Date(withZ);
    dateObj = isNaN(parsed.getTime()) ? new Date(rawDate) : parsed;
  }
  if (!dateObj || isNaN(dateObj.getTime())) {
    dateObj = new Date();
  }

  const rawDecision = String(r.adminDecision || "").toUpperCase().trim();
  let adminDecision = "Pending";
  if (["CONFIRMED", "ACCEPTED", "PUBLISHED"].includes(rawDecision)) {
    adminDecision = "Approved";
  } else if (rawDecision === "REJECTED") {
    adminDecision = "Rejected";
  } else {
    adminDecision = "Pending";
  }

  return {
    candidateName,
    exam,
    stack,
    score,
    totalScore,
    resultStatus,
    assignedLevel,
    submissionDate: dateObj,
    adminDecision,
  };
}

/**
 * Builds the complete ExcelJS workbook with the exact styling,
 * formulas, side tables, and page setup as the template.
 *
 * @param {Array} rows - array of mapped attempt row objects
 * @param {Object} [injectedExcelJS] - optional ExcelJS module (for testing or caller injection)
 */
export async function buildWorkbook(rows = [], injectedExcelJS = null) {
  const ExcelJS = injectedExcelJS || (await import("exceljs")).default || (await import("exceljs"));
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SkillCert Admin";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet("Candidate Results", {
    views: [{ state: "frozen", ySplit: 1, showGridLines: true, activeCell: "A2" }],
    pageSetup: {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  // Setup sensible column widths
  worksheet.columns = [
    { key: "candidateName", width: 22 },  // A
    { key: "exam", width: 24 },           // B
    { key: "stack", width: 14 },          // C
    { key: "score", width: 12 },          // D
    { key: "totalScore", width: 14 },     // E
    { key: "resultStatus", width: 16 },   // F
    { key: "assignedLevel", width: 18 },  // G
    { key: "submissionDate", width: 22 }, // H
    { key: "adminDecision", width: 16 },  // I
    { key: "emptyJ", width: 4 },          // J
    { key: "emptyK", width: 4 },          // K
    { key: "emptyL", width: 4 },          // L
    { key: "emptyM", width: 4 },          // M
    { key: "refColN", width: 22 },        // N
    { key: "refColO", width: 22 },        // O
  ];

  // Header row (Row 1)
  const headers = [
    "Candidate Name",
    "Exam",
    "Stack",
    "Score",
    "Total Score",
    "Result Status",
    "Assigned Level",
    "Exam Submission Date",
    "Admin Decision",
  ];

  const headerRow = worksheet.getRow(1);
  headerRow.height = 30;
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E79" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = {
      top: { style: "thin", color: { argb: "FF0E2841" } },
      left: { style: "thin", color: { argb: "FF0E2841" } },
      bottom: { style: "thin", color: { argb: "FF0E2841" } },
      right: { style: "thin", color: { argb: "FF0E2841" } },
    };
  });

  const thinGreyBorder = {
    top: { style: "thin", color: { argb: "FFD9D9D9" } },
    left: { style: "thin", color: { argb: "FFD9D9D9" } },
    bottom: { style: "thin", color: { argb: "FFD9D9D9" } },
    right: { style: "thin", color: { argb: "FFD9D9D9" } },
  };

  // Populate data rows (Rows 2..lastRow)
  rows.forEach((r, idx) => {
    const rowNum = idx + 2;
    const row = worksheet.getRow(rowNum);
    row.height = 20;

    // Col A: Candidate Name
    const cellA = row.getCell(1);
    cellA.value = r.candidateName;
    cellA.alignment = { vertical: "middle", horizontal: "left" };

    // Col B: Exam
    const cellB = row.getCell(2);
    cellB.value = r.exam;
    cellB.alignment = { vertical: "middle", horizontal: "left" };

    // Col C: Stack
    const cellC = row.getCell(3);
    cellC.value = r.stack;
    cellC.alignment = { vertical: "middle", horizontal: "center" };

    // Col D: Score
    const cellD = row.getCell(4);
    cellD.value = typeof r.score === "number" ? r.score : (Number(r.score) || 0);
    cellD.numFmt = "0";
    cellD.alignment = { vertical: "middle", horizontal: "center" };

    // Col E: Total Score
    const cellE = row.getCell(5);
    cellE.value = typeof r.totalScore === "number" ? r.totalScore : (Number(r.totalScore) || 100);
    cellE.numFmt = "0";
    cellE.alignment = { vertical: "middle", horizontal: "center" };

    // Col F: Result Status
    const cellF = row.getCell(6);
    cellF.value = r.resultStatus;
    cellF.alignment = { vertical: "middle", horizontal: "center" };

    // Col G: Assigned Level
    const cellG = row.getCell(7);
    cellG.value = r.assignedLevel;
    cellG.alignment = { vertical: "middle", horizontal: "center" };

    // Col H: Exam Submission Date
    const cellH = row.getCell(8);
    cellH.value = r.submissionDate instanceof Date ? r.submissionDate : new Date(r.submissionDate);
    cellH.numFmt = "m/d/yyyy";
    cellH.alignment = { vertical: "middle", horizontal: "center" };

    // Col I: Admin Decision
    const cellI = row.getCell(9);
    cellI.value = r.adminDecision;
    cellI.alignment = { vertical: "middle", horizontal: "center" };

    // Shared styling for columns A-I
    for (let c = 1; c <= 9; c++) {
      const cell = row.getCell(c);
      cell.font = { name: "Arial", size: 10, italic: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2CC" } };
      cell.border = thinGreyBorder;
    }
  });

  const lastDataRow = Math.max(2, rows.length + 1);

  // Auto-filter on header row
  worksheet.autoFilter = {
    from: "A1",
    to: `I${lastDataRow}`,
  };

  // Border style for side tables
  const thinBlackBorder = {
    top: { style: "thin", color: { argb: "FF000000" } },
    left: { style: "thin", color: { argb: "FF000000" } },
    bottom: { style: "thin", color: { argb: "FF000000" } },
    right: { style: "thin", color: { argb: "FF000000" } },
  };

  // Table 1: N4:O9 Assigned Level Types
  const levelHeaderRow = worksheet.getRow(4);
  levelHeaderRow.height = 22;
  levelHeaderRow.getCell(14).value = "Assigned Level Types";
  levelHeaderRow.getCell(15).value = "Description";
  [14, 15].forEach((col) => {
    const c = levelHeaderRow.getCell(col);
    c.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E79" } };
    c.alignment = { vertical: "middle", horizontal: "center" };
    c.border = thinBlackBorder;
  });

  const levelTypes = [
    ["L1", "Expert"],
    ["L2", "Advanced"],
    ["L3", "Intermediate"],
    ["L4", "Beginner"],
    ["L5", "Needs Improvement"],
  ];

  levelTypes.forEach(([lvl, desc], idx) => {
    const r = worksheet.getRow(5 + idx);
    r.height = 19;
    const cLvl = r.getCell(14);
    cLvl.value = lvl;
    cLvl.font = { name: "Arial", size: 10 };
    cLvl.alignment = { vertical: "middle", horizontal: "center" };
    cLvl.border = thinBlackBorder;

    const cDesc = r.getCell(15);
    cDesc.value = desc;
    cDesc.font = { name: "Arial", size: 10 };
    cDesc.alignment = { vertical: "middle", horizontal: "left" };
    cDesc.border = thinBlackBorder;
  });

  // Table 2: N12:O17 Summary table
  worksheet.mergeCells("N12:O12");
  const summaryHeaderRow = worksheet.getRow(12);
  summaryHeaderRow.height = 22;
  const sumHeadCell = summaryHeaderRow.getCell(14);
  sumHeadCell.value = "Summary table";
  sumHeadCell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
  sumHeadCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E79" } };
  sumHeadCell.alignment = { vertical: "middle", horizontal: "center" };
  sumHeadCell.border = thinBlackBorder;
  summaryHeaderRow.getCell(15).border = thinBlackBorder;

  // Cached values to accompany live formulas
  const totalCount = rows.length;
  const passCount = rows.filter((r) => r.resultStatus === "PASSED").length;
  const failCount = rows.filter((r) => r.resultStatus === "FAILED").length;
  const inProgCount = rows.filter((r) => r.resultStatus === "IN PROGRESS").length;
  const passRate = (passCount + failCount) > 0 ? (passCount / (passCount + failCount)) : 0;

  const summaryItems = [
    { row: 13, label: "Total Candidates", formula: `COUNTA(A2:A${lastDataRow})`, result: totalCount, fmt: "0" },
    { row: 14, label: "Passed", formula: `COUNTIF(F2:F${lastDataRow},"PASSED")`, result: passCount, fmt: "0" },
    { row: 15, label: "Failed", formula: `COUNTIF(F2:F${lastDataRow},"FAILED")`, result: failCount, fmt: "0" },
    { row: 16, label: "In Progress", formula: `COUNTIF(F2:F${lastDataRow},"IN PROGRESS")`, result: inProgCount, fmt: "0" },
    { row: 17, label: "Pass Rate", formula: `IF(O14+O15=0,0,O14/(O14+O15))`, result: passRate, fmt: "0.0%" },
  ];

  summaryItems.forEach((item) => {
    const r = worksheet.getRow(item.row);
    r.height = 19;

    const labelCell = r.getCell(14);
    labelCell.value = item.label;
    labelCell.font = { name: "Arial", size: 10, bold: true };
    labelCell.alignment = { vertical: "middle", horizontal: "left" };
    labelCell.border = thinBlackBorder;

    const valCell = r.getCell(15);
    valCell.value = { formula: item.formula, result: item.result };
    valCell.font = { name: "Arial", size: 10 };
    valCell.alignment = { vertical: "middle", horizontal: "center" };
    valCell.border = thinBlackBorder;
    if (item.fmt) {
      valCell.numFmt = item.fmt;
    }
  });

  return workbook;
}

/**
 * Downloads the workbook as an .xlsx file using a Blob and temporary <a> download link.
 */
export async function downloadWorkbook(workbook, fileName) {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
