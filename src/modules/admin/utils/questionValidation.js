/**
 * Validates a single AI-generated draft question before inline save or batch persistence.
 * Returns { valid, errors, missingLabels } where `errors` maps field names to messages.
 */
export function validateDraftQuestion(question) {
    const errors = {};
    const missingLabels = [];

    if (!question || typeof question !== "object") {
        return {
            valid: false,
            errors: { questionText: "Question text is required." },
            missingLabels: ["Question text"],
        };
    }

    const qText = typeof question.questionText === "string" ? question.questionText.trim() : "";
    if (!qText) {
        errors.questionText = "Question text is required.";
        missingLabels.push("Question text");
    }

    const type =
        typeof question.type === "string" && question.type.trim()
            ? question.type.trim().toUpperCase()
            : "MCQ";

    if (type === "MCQ") {
        for (const opt of ["A", "B", "C", "D"]) {
            const field = `option${opt}`;
            const val = typeof question[field] === "string" ? question[field].trim() : "";
            if (!val) {
                errors[field] = `Option ${opt} is required.`;
                missingLabels.push(`Option ${opt}`);
            }
        }

        const correct =
            typeof question.correctOption === "string"
                ? question.correctOption.trim().toUpperCase()
                : "";
        if (!["A", "B", "C", "D"].includes(correct)) {
            errors.correctOption = "Correct option must be A, B, C, or D.";
            missingLabels.push("Correct option");
        }
    }

    return {
        valid: Object.keys(errors).length === 0,
        errors,
        missingLabels,
    };
}

/**
 * Validates a batch of draft questions.
 * Returns { valid, firstInvalidIdx, errorsByIdx, message }.
 */
export function validateDraftQuestionsBatch(questions) {
    if (!Array.isArray(questions) || questions.length === 0) {
        return {
            valid: false,
            firstInvalidIdx: -1,
            errorsByIdx: {},
            message: "At least one question is required.",
        };
    }

    const errorsByIdx = {};
    let firstInvalidIdx = -1;
    let firstMessage = null;

    questions.forEach((q, idx) => {
        const result = validateDraftQuestion(q);
        if (!result.valid) {
            errorsByIdx[idx] = result.errors;
            if (firstInvalidIdx === -1) {
                firstInvalidIdx = idx;
                firstMessage = `Question ${idx + 1}: ${result.missingLabels.join(", ")} required.`;
            }
        }
    });

    return {
        valid: firstInvalidIdx === -1,
        firstInvalidIdx,
        errorsByIdx,
        message: firstMessage,
    };
}
