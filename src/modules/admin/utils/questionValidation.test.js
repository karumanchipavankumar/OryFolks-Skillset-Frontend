import test from "node:test";
import assert from "node:assert/strict";
import { validateDraftQuestion, validateDraftQuestionsBatch } from "./questionValidation.js";

const VALID_MCQ = {
    questionText: "What is the time complexity of HashMap lookup?",
    type: "MCQ",
    optionA: "O(1) average case",
    optionB: "O(log n)",
    optionC: "O(n)",
    optionD: "O(n log n)",
    correctOption: "A",
};

test("validateDraftQuestion accepts a valid MCQ draft", () => {
    const res = validateDraftQuestion(VALID_MCQ);
    assert.equal(res.valid, true);
    assert.deepEqual(res.errors, {});
    assert.deepEqual(res.missingLabels, []);
});

test("validateDraftQuestion rejects empty or whitespace questionText and empty options", () => {
    const res = validateDraftQuestion({
        ...VALID_MCQ,
        questionText: "   ",
        optionA: "",
        optionB: "  ",
        optionC: "",
        optionD: null,
    });
    assert.equal(res.valid, false);
    assert.equal(res.errors.questionText, "Question text is required.");
    assert.equal(res.errors.optionA, "Option A is required.");
    assert.equal(res.errors.optionB, "Option B is required.");
    assert.equal(res.errors.optionC, "Option C is required.");
    assert.equal(res.errors.optionD, "Option D is required.");
    assert.deepEqual(res.missingLabels, [
        "Question text",
        "Option A",
        "Option B",
        "Option C",
        "Option D",
    ]);
});

test("validateDraftQuestion rejects single cleared option even when questionText is present", () => {
    const res = validateDraftQuestion({
        ...VALID_MCQ,
        optionC: "",
    });
    assert.equal(res.valid, false);
    assert.deepEqual(res.errors, { optionC: "Option C is required." });
    assert.deepEqual(res.missingLabels, ["Option C"]);
});

test("validateDraftQuestion checks questionText only for non-MCQ questions", () => {
    const validCoding = validateDraftQuestion({
        questionText: "Write a function to reverse a string.",
        type: "CODING",
        optionA: "",
    });
    assert.equal(validCoding.valid, true);

    const invalidCoding = validateDraftQuestion({
        questionText: "   ",
        type: "CODING",
    });
    assert.equal(invalidCoding.valid, false);
    assert.equal(invalidCoding.errors.questionText, "Question text is required.");
});

test("validateDraftQuestionsBatch identifies the first invalid draft in a batch", () => {
    const res = validateDraftQuestionsBatch([
        VALID_MCQ,
        { ...VALID_MCQ, questionText: "", optionB: "" },
    ]);
    assert.equal(res.valid, false);
    assert.equal(res.firstInvalidIdx, 1);
    assert.equal(res.message, "Question 2: Question text, Option B required.");
    assert.ok(res.errorsByIdx[1].questionText);
    assert.ok(res.errorsByIdx[1].optionB);
});
