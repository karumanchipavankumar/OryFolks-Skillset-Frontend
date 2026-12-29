// A2 · Task 2 — Attempts & Review Queue
// Attempts: Full audit/history page (PASS, FAIL, etc.)
// Review & Flags: Dedicated review queue (NEEDS_REVIEW & IN_PROGRESS attempts only)

import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { FileSpreadsheet } from "lucide-react";
import { fetchAttempts, fetchReviewAttempts, fetchExams, META } from "../services/api";
import { getEvaluatedStatus, isTerminatedAttempt, isFailedAttempt } from "../utils/attemptStatus";
import "../components/a2.css";

export { getEvaluatedStatus };

// Parse backend LocalDateTime strings as UTC (append Z if missing)
function parseUTCDate(dateStr) {
  if (!dateStr) return null;
  const str = String(dateStr);
  if (/[Z+\-]\d*$/.test(str.trim()) || str.endsWith('Z')) return new Date(str);
  return new Date(str + 'Z');
}

export function checkIsReviewed(r) {
  if (!r) return false;
  if (r.adminDecision && r.adminDecision !== "NONE" && r.adminDecision !== "PENDING") return true;
  if (r.resultPublishStatus === "PUBLISHED") return true;
  const res = (r.result || "").toUpperCase();
  return ["CONFIRMED", "ACCEPTED", "REJECTED", "PUBLISHED"].includes(res);
}

export default function AttemptsPage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const isReviewPage = location.pathname.includes("/admin/review");

  const filters = {
    exam: params.get("exam") || "",
    stack: params.get("stack") || "",
    level: params.get("level") || "",
    result: params.get("result") || "",
    from: params.get("from") || "",
    to: params.get("to") || "",
  };

  const [data, setData] = useState({ rows: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);
  const [availableStacks, setAvailableStacks] = useState(META.STACKS);
  const [examsList, setExamsList] = useState([]);
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState(null);

  const handleExport = async () => {
    if (isExporting || displayRows.length === 0) return;
    setIsExporting(true);
    setExportMessage(null);
    try {
      const ExcelJS = (await import("exceljs")).default || (await import("exceljs"));
      const { buildExportFileName, mapAttemptToRow, buildWorkbook, downloadWorkbook } = await import("../utils/attemptsExport");

      const mappedRows = displayRows.map(mapAttemptToRow);
      const workbook = await buildWorkbook(mappedRows, ExcelJS);
      const fileName = buildExportFileName(filters, new Date());
      await downloadWorkbook(workbook, fileName);

      setExportMessage({
        type: "success",
        text: `Downloaded ${displayRows.length} attempt${displayRows.length === 1 ? "" : "s"}`,
      });
      setTimeout(() => setExportMessage(null), 5000);
    } catch (err) {
      console.error("Export error:", err);
      setExportMessage({
        type: "error",
        text: "Could not create the Excel file. Please try again.",
      });
      setTimeout(() => setExportMessage(null), 5000);
    } finally {
      setIsExporting(false);
    }
  };

  useEffect(() => {
    fetchExams().then((res) => {
      const list = res?.rows || (Array.isArray(res) ? res : []);
      setExamsList(list);
      const customStacks = list.map(e => e.stack).filter(Boolean);
      setAvailableStacks(Array.from(new Set([...META.STACKS, ...customStacks])));
    }).catch(() => {});
  }, []);

  const examOptions = useMemo(() => {
    const fromList = examsList
      .filter((e) => !filters.stack || e.stack === filters.stack)
      .map((e) => e.title || e.name)
      .filter(Boolean);
    const fromRows = (data.rows || [])
      .filter((r) => !filters.stack || r.stack === filters.stack)
      .map((r) => r.exam || r.examTitle)
      .filter(Boolean);
    return Array.from(new Set([...fromList, ...fromRows])).sort();
  }, [examsList, data.rows, filters.stack]);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    const fetchFn = isReviewPage ? fetchReviewAttempts : fetchAttempts;
    fetchFn(filters)
      .then((d) => {
        if (isMounted) {
          const rowsList = d?.rows || (Array.isArray(d) ? d : []);
          setData({ rows: rowsList, total: rowsList.length });
        }
      })
      .catch((err) => {
        console.error("Error fetching attempts:", err);
        if (isMounted) {
          setData({ rows: [], total: 0 });
        }
      })
      .finally(() => {
        if (isMounted) {
          setLoading(false);
        }
      });
    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, isReviewPage]);

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    setParams(next, { replace: true });
  };

  const clearAll = () => {
    setParams({}, { replace: true });
  };

  const hasFilters = Object.values(filters).some(Boolean);

  const resultOptions = ["PASS", "FAIL", "TERMINATED"];

  const resultLabels = {
    PASS: "Pass",
    FAIL: "Failed",
    TERMINATED: "Terminated",
  };

  const displayRows = useMemo(() => {
    let rows = data.rows || [];

    if (!isReviewPage) {
      // Non-review page: Include all completed/submitted/terminated attempts
      rows = rows.filter((r) => {
        const res = (r.result || "").toUpperCase();
        const rawRes = (r.rawResultStatus || "").toUpperCase();
        return (
          res === "PASS" ||
          res === "FAIL" ||
          res === "PASSED" ||
          res === "FAILED" ||
          res === "TERMINATED" ||
          res === "CONFIRMED" ||
          res === "REJECTED" ||
          res === "NEEDS_REVIEW" ||
          rawRes === "SUBMITTED" ||
          rawRes === "TERMINATED" ||
          rawRes === "FAILED" ||
          r.isReviewed
        );
      });

      if (filters.result === "PASS") {
        rows = rows.filter((r) => getEvaluatedStatus(r) === "PASS");
      } else if (filters.result === "FAIL") {
        rows = rows.filter((r) => getEvaluatedStatus(r) === "FAIL");
      } else if (filters.result === "TERMINATED") {
        rows = rows.filter((r) => getEvaluatedStatus(r) === "TERMINATED");
      }

      if (filters.exam) {
        rows = rows.filter((r) => (r.exam || r.examTitle) === filters.exam);
      }
      if (filters.stack) {
        rows = rows.filter((r) => r.stack === filters.stack);
      }
      if (filters.level) {
        rows = rows.filter((r) => r.level === filters.level);
      }
      if (filters.from) {
        rows = rows.filter((r) => {
          const dt = r.submittedAt || r.createdAt;
          return dt && parseUTCDate(dt) >= new Date(filters.from);
        });
      }
      if (filters.to) {
        rows = rows.filter((r) => {
          const dt = r.submittedAt || r.createdAt;
          return dt && parseUTCDate(dt) <= new Date(`${filters.to}T23:59:59Z`);
        });
      }

      return [...rows].sort((a, b) => {
        const dateA = (parseUTCDate(a.submittedAt || a.createdAt) || new Date(0)).getTime();
        const dateB = (parseUTCDate(b.submittedAt || b.createdAt) || new Date(0)).getTime();
        return dateB - dateA;
      });
    }

    if (filters.exam) {
      rows = rows.filter((r) => (r.exam || r.examTitle) === filters.exam);
    }
    const reviewStatus = filters.result ? filters.result.toUpperCase() : "";
    if (reviewStatus === "NEEDS_REVIEW") {
      rows = rows.filter((r) => !checkIsReviewed(r));
    } else if (reviewStatus === "REVIEWED") {
      rows = rows.filter((r) => checkIsReviewed(r));
    } else if (reviewStatus) {
      rows = rows.filter((r) => (r.result || "").toUpperCase() === reviewStatus);
    }

    return [...rows].sort((a, b) => {
      const isReviewedA = checkIsReviewed(a);
      const isReviewedB = checkIsReviewed(b);

      if (!isReviewedA && isReviewedB) return -1;
      if (isReviewedA && !isReviewedB) return 1;

      const dateA = (parseUTCDate(a.submittedAt || a.createdAt) || new Date(0)).getTime();
      const dateB = (parseUTCDate(b.submittedAt || b.createdAt) || new Date(0)).getTime();
      return dateB - dateA;
    });
  }, [data.rows, filters, isReviewPage]);

  return (
    <div className="a2-page">
      <header
        className="a2-page-head"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h1 style={{ margin: 0 }}>{isReviewPage ? "Reviews & Flags" : "Attempts"}</h1>
          <p className="a2-sub" style={{ margin: "4px 0 0" }}>
            {isReviewPage
              ? `${displayRows.length} attempt${displayRows.length === 1 ? "" : "s"} ${filters.result === "REVIEWED" ? "reviewed" : (filters.result === "NEEDS_REVIEW" ? "requiring review" : "total")}`
              : `${displayRows.length} attempt${displayRows.length === 1 ? "" : "s"} matching current filters`}
          </p>
        </div>
        {!isReviewPage && (
          <button
            type="button"
            className="a2-btn a2-btn-excel"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              whiteSpace: "nowrap",
            }}
            disabled={loading || isExporting || displayRows.length === 0}
            title={displayRows.length === 0 ? "No attempts to export" : (isExporting ? "Preparing…" : "Download Excel")}
            onClick={handleExport}
          >
            <FileSpreadsheet size={15} />
            <span>{isExporting ? "Preparing…" : "Download Excel"}</span>
          </button>
        )}
      </header>

      {/* Filter bar */}
      <div
        className="a2-filterbar"
        style={{
          display: "flex",
          gap: 10,
          alignItems: "flex-end",
          flexWrap: "nowrap",
          overflowX: "auto",
        }}
      >
        <Select label="Exam" value={filters.exam} options={examOptions} onChange={(v) => setFilter("exam", v)} style={{ flex: 1.4, minWidth: 120 }} />
        <Select label="Stack" value={filters.stack} options={availableStacks} onChange={(v) => setFilter("stack", v)} style={{ flex: 1, minWidth: 85 }} />
        {!isReviewPage && (
          <Select label="Level" value={filters.level} options={META.LEVELS} onChange={(v) => setFilter("level", v)} style={{ flex: 0.8, minWidth: 70 }} />
        )}
        {!isReviewPage ? (
          <Select
            label="Status"
            value={filters.result}
            options={resultOptions}
            labels={resultLabels}
            onChange={(v) => setFilter("result", v)}
            style={{ flex: 0.9, minWidth: 85 }}
          />
        ) : (
          <Select
            label="Status"
            value={filters.result}
            options={["NEEDS_REVIEW", "REVIEWED"]}
            labels={{
              NEEDS_REVIEW: "Needs review",
              REVIEWED: "Reviewed",
            }}
            onChange={(v) => setFilter("result", v)}
            style={{ flex: 1, minWidth: 100 }}
          />
        )}
        <label className="a2-field" style={{ flex: 1.1, minWidth: 110 }}>
          <span>From</span>
          <input style={{ minWidth: 0 }} type="date" value={filters.from} onChange={(e) => setFilter("from", e.target.value)} />
        </label>
        <label className="a2-field" style={{ flex: 1.1, minWidth: 110 }}>
          <span>To</span>
          <input style={{ minWidth: 0 }} type="date" value={filters.to} onChange={(e) => setFilter("to", e.target.value)} />
        </label>
        {hasFilters && (
          <button
            type="button"
            className="a2-btn a2-btn-ghost"
            style={{ whiteSpace: "nowrap", flexShrink: 0, height: 35, padding: "0 12px" }}
            onClick={clearAll}
          >
            Clear filters
          </button>
        )}
      </div>

      {exportMessage && (
        <div
          className={`a2-banner ${exportMessage.type === "success" ? "a2-banner-green" : "a2-banner-amber"} a2-banner-slim`}
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}
        >
          <span>{exportMessage.text}</span>
          <button
            type="button"
            onClick={() => setExportMessage(null)}
            style={{ background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "inherit", padding: "0 4px" }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Table section */}
      <section className="a2-card" style={{ padding: 0, overflow: "hidden" }}>
        {loading ? (
          <div className="a2-loading">Loading attempts…</div>
        ) : displayRows.length === 0 ? (
          <div className="a2-empty">
            {isReviewPage
              ? (filters.result === "REVIEWED" ? "No reviewed attempts found." : "No attempts currently require review.")
              : "No attempts match these filters. Adjust or clear the filters to see results."}
          </div>
        ) : (
          <div className="a2-table-container">
            <table className="a2-table a2-table-hover">
              <thead>
                {isReviewPage ? (
                  <tr>
                    <th>Exam</th><th>Candidate</th><th>Stack</th>
                    <th style={{ textAlign: "center" }}>Level</th>
                    <th style={{ textAlign: "center" }}>Status</th>
                    <th>Submitted</th>
                    <th>Reviewed Date</th>
                  </tr>
                ) : (
                  <tr>
                    <th>Exam</th><th>Candidate</th><th>Stack</th><th style={{ textAlign: "center" }}>Level</th>
                    <th style={{ textAlign: "center" }}>Status</th><th style={{ textAlign: "center" }}>Score</th><th style={{ textAlign: "center" }}>Flags</th><th>Submitted</th>
                  </tr>
                )}
              </thead>
              <tbody>
                {displayRows.map((r) => (
                  <React.Fragment key={r.id}>
                    <tr
                      className="a2-clickable"
                      onClick={() =>
                        isReviewPage
                          ? setExpanded(expanded === r.id ? null : r.id)
                          : navigate(`/admin/attempts/${r.id}/review`)
                      }
                    >
                      <td style={{ fontWeight: 600 }}>{r.exam || r.examTitle || "—"}</td>
                      <td>{r.candidate || r.candidateName || "—"}</td>
                      <td>{r.stack || "—"}</td>
                      <td style={{ textAlign: "center" }}>
                        {["L1", "L2", "L3", "L4", "L5"].includes(r.level) ? (
                          <span className={`a2-pill a2-lvl-${r.level}`}>{r.level}</span>
                        ) : (
                          <span style={{ color: "var(--a2-sub-color)" }}>NA</span>
                        )}
                      </td>
                      <td style={{ textAlign: "center" }}>
                        {isReviewPage ? (
                          isTerminatedAttempt(r) ? (
                            <span className="a2-pill a2-pill-red">Terminated</span>
                          ) : r.adminDecision === "REJECTED" ? (
                            <span className="a2-pill a2-pill-red">Rejected</span>
                          ) : isFailedAttempt(r) ? (
                            <span className="a2-pill a2-pill-red">Failed</span>
                          ) : checkIsReviewed(r) ? (
                            (r.adminDecision === "CONFIRMED" || r.adminDecision === "ACCEPTED") ? (
                              <span className="a2-pill a2-pill-green">Accepted</span>
                            ) : (
                              <span className="a2-pill a2-pill-green">Reviewed</span>
                            )
                          ) : (
                            <span className="a2-pill a2-pill-amber">Needs review</span>
                          )
                        ) : (
                          <ResultPill result={getEvaluatedStatus(r)} />
                        )}
                      </td>
                      {!isReviewPage && <td style={{ textAlign: "center" }}>{r.score}</td>}
                      {!isReviewPage && (
                        <td style={{ textAlign: "center" }}>
                          {(r.flagCount || r.flagsCount || r.flags || 0) > 0 ? (
                            <span className="a2-pill a2-pill-amber">{r.flagCount || r.flagsCount || r.flags}</span>
                          ) : (
                            <span style={{ color: "var(--a2-sub-color)", fontSize: "13px" }}>0</span>
                          )}
                        </td>
                      )}
                      <td>{r.submittedAt ? parseUTCDate(r.submittedAt).toLocaleString("en-US", { month: "numeric", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true }) : (r.createdAt ? parseUTCDate(r.createdAt).toLocaleString("en-US", { month: "numeric", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true }) : "—")}</td>
                      {isReviewPage && (
                        <td>
                          {r.reviewedDate || r.publishedAt ? parseUTCDate(r.reviewedDate || r.publishedAt).toLocaleString() : "—"}
                        </td>
                      )}
                    </tr>

                    {/* Row drill-down - Only available on Review & Flags page */}
                    {isReviewPage && expanded === r.id && (
                      <tr className="a2-drill">
                        <td colSpan={7}>
                          <div className="a2-drill-body">
                            <div className="a2-drill-facts">
                              <Fact label="Level" value={["L1", "L2", "L3", "L4", "L5"].includes(r.level) ? r.level : "NA"} />
                              <Fact label="Duration" value={`${r.durationMin || 60} min`} />
                              <Fact label="Integrity flags" value={r.flagCount} />
                              <Fact label="Status" value={
                                isTerminatedAttempt(r) ? "Terminated" :
                                r.adminDecision === "REJECTED" ? "Rejected" :
                                isFailedAttempt(r) ? "Failed" :
                                (r.adminDecision === "CONFIRMED" || r.adminDecision === "ACCEPTED") ? "Accepted" :
                                checkIsReviewed(r) ? "Reviewed" : "Needs review"
                              } />
                              <Fact label="Submitted date" value={r.submittedAt ? parseUTCDate(r.submittedAt).toLocaleString() : "—"} />
                              <Fact label="Reviewed date" value={r.reviewedDate || r.publishedAt ? parseUTCDate(r.reviewedDate || r.publishedAt).toLocaleString() : "—"} />
                            </div>
                            <div className="a2-drill-actions">
                              <button
                                className="a2-btn a2-btn-primary"
                                onClick={(e) => { e.stopPropagation(); navigate(`/admin/attempts/${r.id}/review`); }}
                              >
                                Open full review
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Select({ label, value, options, labels = {}, onChange, style = {} }) {
  return (
    <label className="a2-field" style={{ minWidth: 0, ...style }}>
      <span>{label}</span>
      <select style={{ minWidth: 0 }} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All</option>
        {options.map((o) => (
          <option key={o} value={o}>{labels[o] || o}</option>
        ))}
      </select>
    </label>
  );
}

function Fact({ label, value }) {
  return (
    <div className="a2-fact">
      <span className="a2-fact-label">{label}</span>
      <span className="a2-fact-value">{value}</span>
    </div>
  );
}

export function ResultPill({ result }) {
  const upper = (result || "").toUpperCase();
  if (upper === "TERMINATED") {
    return <span className="a2-pill a2-pill-red">Terminated</span>;
  }
  const isPass = upper === "PASS" || upper === "PASSED";
  const cls = isPass ? "a2-pill-green" : "a2-pill-red";
  const text = isPass ? "Pass" : "Failed";
  return <span className={`a2-pill ${cls}`}>{text}</span>;
}
