import test from "node:test";
import assert from "node:assert/strict";
import { buildExportFileName, mapAttemptToRow, buildWorkbook } from "./attemptsExport.js";
import ExcelJS from "exceljs";

test("buildExportFileName: standard example 1 - no filters", () => {
  const fixedDate = new Date(2026, 9, 22, 15, 35); // Oct 22, 2026
  const result = buildExportFileName({}, fixedDate);
  assert.equal(result, "Candidate-Results_All-Attempts_22-10-2026.xlsx");
});

test("buildExportFileName: standard example 2 - Java, L2, Pass", () => {
  const fixedDate = new Date(2026, 9, 22, 15, 35);
  const result = buildExportFileName({ stack: "Java", level: "L2", result: "PASS" }, fixedDate);
  assert.equal(result, "Candidate-Results_Java_L2_Pass_22-10-2026.xlsx");
});

test("buildExportFileName: standard example 3 - Java, 1 Oct to 22 Oct", () => {
  const fixedDate = new Date(2026, 9, 22, 15, 35);
  const result = buildExportFileName(
    { stack: "Java", from: "2026-10-01", to: "2026-10-22" },
    fixedDate
  );
  assert.equal(result, "Candidate-Results_Java_2026-10-01_to_2026-10-22_22-10-2026.xlsx");
});

test("buildExportFileName: standard example 4 - Fail, from 1 Oct", () => {
  const fixedDate = new Date(2026, 9, 22, 15, 35);
  const result = buildExportFileName(
    { result: "FAIL", from: "2026-10-01" },
    fixedDate
  );
  assert.equal(result, "Candidate-Results_Fail_from-2026-10-01_22-10-2026.xlsx");
});

test("buildExportFileName: only-To date", () => {
  const fixedDate = new Date(2026, 9, 22, 15, 35);
  const result = buildExportFileName({ to: "2026-10-22" }, fixedDate);
  assert.equal(result, "Candidate-Results_to-2026-10-22_22-10-2026.xlsx");
});

test("buildExportFileName: with exam filter", () => {
  const fixedDate = new Date(2026, 9, 22, 15, 35);
  const result = buildExportFileName({ exam: "Java Full Stack Certification", stack: "Java", result: "PASS" }, fixedDate);
  assert.equal(result, "Candidate-Results_Java-Full-Stack-Certification_Java_Pass_22-10-2026.xlsx");
});

test("buildExportFileName: unsafe characters sanitization", () => {
  const fixedDate = new Date(2026, 9, 22, 15, 35);
  const result = buildExportFileName(
    { stack: "C++ / C# & Special@Exam!", level: "L2*Tier", result: "PASS" },
    fixedDate
  );
  assert.equal(result, "Candidate-Results_C--C--SpecialExam_L2Tier_Pass_22-10-2026.xlsx");
});

test("buildExportFileName: very long stack name and 120-character cap", () => {
  const fixedDate = new Date(2026, 9, 22, 15, 35);
  const longStack = "VeryLongTechnologyStackNameThatExceedsTheNormalLimitAndContainsLotsOfCharacters1234567890ExtraLongString";
  const result = buildExportFileName({ stack: longStack, level: "L1", result: "PASS" }, fixedDate);

  // Must not exceed 120 characters
  assert.ok(result.length <= 120, `Expected length <= 120, got ${result.length}`);
  // Must end with exact date and extension
  assert.ok(result.endsWith("_22-10-2026.xlsx"));
  // Must start with Candidate-Results_
  assert.ok(result.startsWith("Candidate-Results_"));
});

test("mapAttemptToRow: PASS/FAIL mapping and score handling", () => {
  const passAttempt = {
    candidate: "Alice Green",
    examTitle: "Fullstack Java",
    stack: "Java",
    score: 85,
    totalMarks: 100,
    result: "PASS",
    level: "L2",
    submittedAt: "2026-10-20T10:30:00Z",
    adminDecision: "CONFIRMED",
  };
  const row1 = mapAttemptToRow(passAttempt);
  assert.equal(row1.candidateName, "Alice Green");
  assert.equal(row1.exam, "Fullstack Java");
  assert.equal(row1.score, 85);
  assert.equal(row1.totalScore, 100);
  assert.equal(row1.resultStatus, "PASSED");
  assert.equal(row1.assignedLevel, "L2");
  assert.equal(row1.adminDecision, "Approved");

  const failAttempt = {
    candidateName: "Bob Red",
    exam: "Core Java",
    stack: "Java",
    score: 30,
    totalScore: 100,
    result: "FAIL",
    level: "L4",
    submittedAt: "2026-10-18T12:00:00Z",
    adminDecision: "REJECTED",
  };
  const row2 = mapAttemptToRow(failAttempt);
  assert.equal(row2.resultStatus, "FAILED");
  assert.equal(row2.adminDecision, "Rejected");
});

test("mapAttemptToRow: missing level -> 'NA'", () => {
  const row1 = mapAttemptToRow({ level: null });
  assert.equal(row1.assignedLevel, "NA");

  const row2 = mapAttemptToRow({ level: "—" });
  assert.equal(row2.assignedLevel, "NA");

  const row3 = mapAttemptToRow({ level: "" });
  assert.equal(row3.assignedLevel, "NA");
});

test("mapAttemptToRow: admin decision mapping (Approved, Rejected, Pending)", () => {
  assert.equal(mapAttemptToRow({ adminDecision: "CONFIRMED" }).adminDecision, "Approved");
  assert.equal(mapAttemptToRow({ adminDecision: "ACCEPTED" }).adminDecision, "Approved");
  assert.equal(mapAttemptToRow({ adminDecision: "PUBLISHED" }).adminDecision, "Approved");
  assert.equal(mapAttemptToRow({ adminDecision: "REJECTED" }).adminDecision, "Rejected");
  assert.equal(mapAttemptToRow({ adminDecision: "PENDING" }).adminDecision, "Pending");
  assert.equal(mapAttemptToRow({ adminDecision: null }).adminDecision, "Pending");
  assert.equal(mapAttemptToRow({ adminDecision: "" }).adminDecision, "Pending");
});

test("mapAttemptToRow: missing score handling", () => {
  const row1 = mapAttemptToRow({ score: null });
  assert.equal(row1.score, 0);

  const row2 = mapAttemptToRow({ score: "—" });
  assert.equal(row2.score, 0);

  const row3 = mapAttemptToRow({ score: undefined });
  assert.equal(row3.score, 0);

  const row4 = mapAttemptToRow({ score: "92" });
  assert.equal(row4.score, 92);
});

test("mapAttemptToRow: date from createdAt when submittedAt is missing", () => {
  const createdDate = "2026-09-15T08:00:00Z";
  const row = mapAttemptToRow({ submittedAt: null, createdAt: createdDate });
  assert.ok(row.submissionDate instanceof Date);
  assert.equal(row.submissionDate.getUTCFullYear(), 2026);
  assert.equal(row.submissionDate.getUTCMonth(), 8); // 8 is September (0-indexed)
  assert.equal(row.submissionDate.getUTCDate(), 15);
});

test("buildWorkbook: creates worksheet with correct styling and formula references", async () => {
  const mockRow = mapAttemptToRow({
    candidate: "Lokesh madiri",
    examTitle: "JDBC",
    stack: "Java",
    score: 82,
    totalMarks: 100,
    result: "PASS",
    level: "L2",
    submittedAt: "2026-09-21T10:00:00Z",
    adminDecision: "CONFIRMED",
  });

  const workbook = await buildWorkbook([mockRow], ExcelJS);
  const worksheet = workbook.getWorksheet("Candidate Results");
  assert.ok(worksheet, "Worksheet 'Candidate Results' must exist");

  // Header checks
  const headerCell = worksheet.getCell("A1");
  assert.equal(headerCell.value, "Candidate Name");
  assert.equal(headerCell.fill.fgColor.argb, "FF1F4E79");
  assert.equal(headerCell.font.name, "Arial");

  // Row 2 data checks
  assert.equal(worksheet.getCell("A2").value, "Lokesh madiri");
  assert.equal(worksheet.getCell("B2").value, "JDBC");
  assert.equal(worksheet.getCell("C2").value, "Java");
  assert.equal(worksheet.getCell("D2").value, 82);
  assert.equal(worksheet.getCell("E2").value, 100);
  assert.equal(worksheet.getCell("F2").value, "PASSED");
  assert.equal(worksheet.getCell("G2").value, "L2");
  assert.equal(worksheet.getCell("I2").value, "Approved");

  // Styling on data cell
  assert.equal(worksheet.getCell("A2").fill.fgColor.argb, "FFFFF2CC");
  assert.equal(worksheet.getCell("A2").font.italic, true);

  // Side table 1: Assigned Level Types (N4:O9)
  assert.equal(worksheet.getCell("N4").value, "Assigned Level Types");
  assert.equal(worksheet.getCell("O4").value, "Description");
  assert.equal(worksheet.getCell("N5").value, "L1");
  assert.equal(worksheet.getCell("O5").value, "Expert");

  // Side table 2: Summary table (N12:O17)
  assert.equal(worksheet.getCell("N13").value, "Total Candidates");
  assert.equal(worksheet.getCell("O13").value.formula, "COUNTA(A2:A2)");
  assert.equal(worksheet.getCell("N14").value, "Passed");
  assert.equal(worksheet.getCell("O14").value.formula, 'COUNTIF(F2:F2,"PASSED")');
  assert.equal(worksheet.getCell("N15").value, "Failed");
  assert.equal(worksheet.getCell("O15").value.formula, 'COUNTIF(F2:F2,"FAILED")');
  assert.equal(worksheet.getCell("N16").value, "In Progress");
  assert.equal(worksheet.getCell("O16").value.formula, 'COUNTIF(F2:F2,"IN PROGRESS")');
  assert.equal(worksheet.getCell("N17").value, "Pass Rate");
  assert.equal(worksheet.getCell("O17").value.formula, "IF(O14+O15=0,0,O14/(O14+O15))");
  assert.equal(worksheet.getCell("O17").numFmt, "0.0%");
});
