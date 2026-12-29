const upper = (val) => String(val || "").trim().toUpperCase();

/**
 * Returns true if the attempt ended in TERMINATED state.
 */
export function isTerminatedAttempt(attempt, score = null) {
  if (!attempt && !score) return false;
  return (
    upper(attempt?.rawResultStatus) === "TERMINATED" ||
    upper(attempt?.resultStatus) === "TERMINATED" ||
    upper(attempt?.result) === "TERMINATED" ||
    upper(attempt?.autoResult) === "TERMINATED" ||
    upper(score?.resultStatus) === "TERMINATED" ||
    upper(score?.autoResult) === "TERMINATED"
  );
}

/**
 * Returns true if the attempt outcome is FAIL/FAILED (and not TERMINATED).
 */
export function isFailedAttempt(attempt, score = null) {
  if (isTerminatedAttempt(attempt, score)) return false;
  const values = [
    attempt?.rawResultStatus,
    attempt?.resultStatus,
    attempt?.result,
    attempt?.autoResult,
    score?.resultStatus,
    score?.autoResult,
  ].map(upper);

  if (values.some((v) => v === "FAIL" || v === "FAILED")) {
    return true;
  }
  return upper(attempt?.adminDecision) === "REJECTED";
}

/**
 * Evaluates a canonical status code ("TERMINATED", "PASS", or "FAIL") for Attempts table & filters.
 */
export function getEvaluatedStatus(r) {
  if (!r) return "FAIL";
  if (isTerminatedAttempt(r)) return "TERMINATED";
  if (upper(r.adminDecision) === "REJECTED") return "FAIL";

  const res = upper(r.result);
  const rawRes = upper(r.rawResultStatus);
  if (res === "FAIL" || res === "FAILED" || rawRes === "FAILED") return "FAIL";
  if (res === "PASS" || res === "PASSED") return "PASS";

  const autoRes = upper(r.autoResult);
  if (autoRes === "PASS" || autoRes === "PASSED") return "PASS";
  if (autoRes === "FAIL" || autoRes === "FAILED") return "FAIL";

  const scoreVal = typeof r.score === "number" ? r.score : (parseInt(r.score, 10) || 0);
  const passMark = r.passMark || 70;
  return scoreVal >= passMark ? "PASS" : "FAIL";
}

/**
 * Computes the header status pill and Decision card state for AttemptReviewPage.
 */
export function getDecisionViewState(attempt, score = null, decisionDone = null) {
  if (isTerminatedAttempt(attempt, score)) {
    return {
      statusLabel: "Terminated",
      pillClass: "a2-pill-red",
      decisionMode: "TERMINATED",
      autoResultCode: "TERMINATED",
    };
  }

  const isRejected =
    upper(attempt?.adminDecision) === "REJECTED" ||
    upper(attempt?.result) === "REJECTED";
  if (isRejected) {
    return {
      statusLabel: "Rejected",
      pillClass: "a2-pill-red",
      decisionMode: "REJECTED",
      autoResultCode: "FAIL",
    };
  }

  if (isFailedAttempt(attempt, score)) {
    return {
      statusLabel: "Failed",
      pillClass: "a2-pill-red",
      decisionMode: "FAILED",
      autoResultCode: "FAIL",
    };
  }

  const isAlreadyReviewed = Boolean(
    attempt &&
      (attempt.resultPublishStatus === "PUBLISHED" ||
        (attempt.adminDecision &&
          attempt.adminDecision !== "NONE" &&
          attempt.adminDecision !== "PENDING") ||
        ["CONFIRMED", "ACCEPTED", "REJECTED", "PUBLISHED"].includes(upper(attempt.result)) ||
        decisionDone)
  );

  if (isAlreadyReviewed) {
    return {
      statusLabel: "Accepted",
      pillClass: "a2-pill-green",
      decisionMode: "ACCEPTED",
      autoResultCode: score?.autoResult || attempt?.autoResult || "PASS",
    };
  }

  return {
    statusLabel: "Needs review",
    pillClass: "a2-pill-amber",
    decisionMode: "PENDING_DECISION",
    autoResultCode: score?.autoResult || attempt?.autoResult || "PASS",
  };
}
