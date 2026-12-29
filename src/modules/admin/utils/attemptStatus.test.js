import test from "node:test";
import assert from "node:assert/strict";
import {
  getEvaluatedStatus,
  getDecisionViewState,
  isTerminatedAttempt,
  isFailedAttempt,
} from "./attemptStatus.js";

test("terminated attempt resolves as TERMINATED even if legacy result says FAIL", () => {
  const attempt = {
    rawResultStatus: "TERMINATED",
    result: "FAIL",
    autoResult: "FAIL",
    adminDecision: "NONE",
    resultPublishStatus: "PENDING",
  };
  assert.equal(isTerminatedAttempt(attempt), true);
  assert.equal(isFailedAttempt(attempt), false);
  assert.equal(getEvaluatedStatus(attempt), "TERMINATED");

  const view = getDecisionViewState(attempt, { autoResult: "TERMINATED" });
  assert.equal(view.statusLabel, "Terminated");
  assert.equal(view.pillClass, "a2-pill-red");
  assert.equal(view.decisionMode, "TERMINATED");
  assert.equal(view.autoResultCode, "TERMINATED");
});

test("failed attempt suppresses Accept/Reject decision actions and displays Failed", () => {
  const failedByScore = {
    rawResultStatus: "SUBMITTED",
    result: "NEEDS_REVIEW",
    autoResult: "FAIL",
    adminDecision: "NONE",
    resultPublishStatus: "PENDING",
  };
  assert.equal(isTerminatedAttempt(failedByScore), false);
  assert.equal(isFailedAttempt(failedByScore, { autoResult: "FAIL" }), true);
  assert.equal(getEvaluatedStatus(failedByScore), "FAIL");

  const view = getDecisionViewState(failedByScore, { autoResult: "FAIL" });
  assert.equal(view.statusLabel, "Failed");
  assert.equal(view.pillClass, "a2-pill-red");
  assert.equal(view.decisionMode, "FAILED");
  assert.equal(view.autoResultCode, "FAIL");
});

test("explicitly failed resultStatus stays Failed without Accept/Reject actions", () => {
  const failedAttempt = {
    rawResultStatus: "FAILED",
    result: "FAIL",
    autoResult: "FAIL",
    adminDecision: "CONFIRMED",
    resultPublishStatus: "PUBLISHED",
  };
  const view = getDecisionViewState(failedAttempt, { autoResult: "FAIL" });
  assert.equal(view.statusLabel, "Failed");
  assert.equal(view.decisionMode, "FAILED");
});

test("passing attempt pending review shows Needs review and allows Accept/Reject", () => {
  const passingPending = {
    rawResultStatus: "SUBMITTED",
    result: "NEEDS_REVIEW",
    autoResult: "PASS",
    adminDecision: "NONE",
    resultPublishStatus: "PENDING",
  };
  assert.equal(getEvaluatedStatus(passingPending), "PASS");
  const view = getDecisionViewState(passingPending, { autoResult: "PASS" });
  assert.equal(view.statusLabel, "Needs review");
  assert.equal(view.pillClass, "a2-pill-amber");
  assert.equal(view.decisionMode, "PENDING_DECISION");
});

test("passing attempt accepted shows Accepted", () => {
  const passingAccepted = {
    rawResultStatus: "PASSED",
    result: "PASS",
    autoResult: "PASS",
    adminDecision: "CONFIRMED",
    resultPublishStatus: "PUBLISHED",
  };
  const view = getDecisionViewState(passingAccepted, { autoResult: "PASS" });
  assert.equal(view.statusLabel, "Accepted");
  assert.equal(view.pillClass, "a2-pill-green");
  assert.equal(view.decisionMode, "ACCEPTED");
});
