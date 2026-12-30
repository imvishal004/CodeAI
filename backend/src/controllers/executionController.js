const Execution = require("../models/Execution");
const DebugSession = require("../models/DebugSession");
const { addExecutionJob } = require("../services/queueService");
const { sanitizeCode, sanitizeInput } = require("../utils/sanitizer");
const { analyzeError } = require("../services/aiService"); // ← NEW

// ── Existing controllers (unchanged) ─────────────────────────

exports.execute = async (req, res, next) => {
  try {
    const {
      language,
      code,
      input,
      codeSnippetId,
      originalExecutionId,
      debugSessionId,
    } = req.body;

    if (!language || !code) {
      return res
        .status(400)
        .json({ success: false, message: "Language and code are required" });
    }

    const allowed = ["python", "java", "cpp", "javascript"];
    if (!allowed.includes(language)) {
      return res.status(400).json({
        success: false,
        message: `Supported languages: ${allowed.join(", ")}`,
      });
    }

    const { sanitized: safeCode, warnings, unsafePatterns } = sanitizeCode(code);
    if (unsafePatterns.length) {
      return res.status(400).json({
        success: false,
        message: "Code contains a blocked unsafe pattern",
        warnings,
      });
    }
    const safeInput = sanitizeInput(input);

    let debugSession = null;
    let originalExecution = null;
    if (originalExecutionId) {
      originalExecution = await Execution.findOne({
        _id: originalExecutionId,
        userId: req.user._id,
      });
      if (!originalExecution) {
        return res.status(404).json({
          success: false,
          message: "Original debugging execution not found",
        });
      }

      debugSession = debugSessionId
        ? await DebugSession.findOne({
          _id: debugSessionId,
          userId: req.user._id,
        })
        : await DebugSession.findOne({
          originalExecutionId: originalExecution._id,
          userId: req.user._id,
        });

      if (!debugSession) {
        debugSession = await DebugSession.create({
          userId: req.user._id,
          originalExecutionId: originalExecution._id,
          originalCode: originalExecution.code,
          language: originalExecution.language,
          currentCode: safeCode,
          diagnosis: originalExecution.aiDebug,
          patch: safeCode,
          diff: originalExecution.aiDebug?.diff || "",
          attempts: [],
        });
      }
    }

    const execution = await Execution.create({
      userId:        req.user._id,
      codeSnippetId: codeSnippetId || null,
      language,
      code:          safeCode,
      input:         safeInput,
      status:        "queued",
      debugSessionId: debugSession?._id || null,
      originalExecutionId: originalExecution?._id || null,
      isVerification: Boolean(originalExecution),
    });

    if (debugSession) {
      debugSession.currentExecutionId = execution._id;
      debugSession.currentCode = safeCode;
      debugSession.patch = safeCode;
      debugSession.status = "active";
      debugSession.attempts.push({
        executionId: execution._id,
        code: safeCode,
      });
      await debugSession.save();
    }

    await addExecutionJob({
      executionId: execution._id.toString(),
      language,
      code:        safeCode,
      input:       safeInput,
    });

    res.status(202).json({
      success: true,
      data: { executionId: execution._id, status: "queued", warnings },
    });
  } catch (err) {
    next(err);
  }
};

exports.getExecution = async (req, res, next) => {
  try {
    const execution = await Execution.findOne({
      _id:    req.params.id,
      userId: req.user._id,
    }).lean();

    if (!execution) {
      return res
        .status(404)
        .json({ success: false, message: "Execution not found" });
    }
    res.json({ success: true, data: execution });
  } catch (err) {
    next(err);
  }
};

exports.getHistory = async (req, res, next) => {
  try {
    const page  = parseInt(req.query.page,  10) || 1;
    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 50);
    const skip  = (page - 1) * limit;

    const [executions, total] = await Promise.all([
      Execution.find({ userId: req.user._id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Execution.countDocuments({ userId: req.user._id }),
    ]);

    res.json({
      success: true,
      data: executions,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
};

exports.getStats = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const [total, completed, failed, timeout, langAgg, avgRuntime, sessionAgg] =
      await Promise.all([
        Execution.countDocuments({ userId }),
        Execution.countDocuments({ userId, status: "completed" }),
        Execution.countDocuments({ userId, status: "failed" }),
        Execution.countDocuments({ userId, status: "timeout" }),
        Execution.aggregate([
          { $match: { userId } },
          { $group: { _id: "$language", count: { $sum: 1 } } },
        ]),
        Execution.aggregate([
          { $match: { userId, status: "completed" } },
          { $group: { _id: null, avg: { $avg: "$runtime" } } },
        ]),
        DebugSession.aggregate([
          { $match: { userId } },
          { $group: {
            _id: null,
            sessions: { $sum: 1 },
            fixAttempts: { $sum: { $size: { $ifNull: ["$attempts", []] } } },
            verifiedFixes: { $sum: { $size: {
              $filter: {
                input: { $ifNull: ["$attempts", []] },
                as: "attempt",
                cond: { $eq: ["$$attempt.status", "verified"] },
              },
            } } },
            generated: { $sum: "$testsGenerated" },
            passed: { $sum: "$testsPassed" },
          } },
        ]),
      ]);

    const languageBreakdown = {};
    langAgg.forEach((l) => (languageBreakdown[l._id] = l.count));

    res.json({
      success: true,
      data: {
        total,
        completed,
        failed,
        timeout,
        averageRuntime: Math.round(avgRuntime[0]?.avg || 0),
        successRate: total ? Math.round((completed / total) * 100) : 0,
        debugSessions: sessionAgg[0]?.sessions || 0,
        fixAttempts: sessionAgg[0]?.fixAttempts || 0,
        verifiedFixes: sessionAgg[0]?.verifiedFixes || 0,
        aiFixSuccessRate: sessionAgg[0]?.fixAttempts
          ? Math.round((sessionAgg[0].verifiedFixes / sessionAgg[0].fixAttempts) * 100)
          : 0,
        testsGenerated: sessionAgg[0]?.generated || 0,
        testsPassed: sessionAgg[0]?.passed || 0,
        languageBreakdown,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ── NEW: Manual AI re-analysis controller ─────────────────────
//
// Route:  POST /api/executions/:id/debug
// Auth:   required (via router.use(auth))
// Rate:   aiDebugLimiter (5 per 15 min per user)
//
// Purpose:
//   Allows the user to manually trigger (or re-trigger) AI
//   analysis on a completed failed execution.
//
//   Use cases:
//     1. Automatic analysis failed (AI was down / key missing)
//     2. User wants a fresh analysis after reading the first one
//     3. Execution was failed before AI feature was deployed
//
// Guards:
//   • Execution must belong to the requesting user
//   • Execution must have status "failed"
//     (timeout = self-explanatory, completed = no error to analyze)
//   • Code + error must be present

exports.analyzeWithAI = async (req, res, next) => {
  try {
    const execution = await Execution.findOne({
      _id:    req.params.id,
      userId: req.user._id,
    });

    // ── Guard: execution must exist and belong to user ────────
    if (!execution) {
      return res
        .status(404)
        .json({ success: false, message: "Execution not found" });
    }

    // ── Guard: only analyze failed executions ─────────────────
    if (execution.status !== "failed") {
      return res.status(400).json({
        success: false,
        message:
          execution.status === "completed"
            ? "Execution completed successfully — no errors to analyze"
            : execution.status === "timeout"
            ? "Execution timed out — try optimizing your algorithm"
            : `Cannot analyze execution with status: ${execution.status}`,
      });
    }

    // ── Guard: must have something to analyze ─────────────────
    if (!execution.code) {
      return res
        .status(400)
        .json({ success: false, message: "No code found in this execution" });
    }

    // ── Call AI service ───────────────────────────────────────
    console.log(
      `🤖  Manual AI analysis requested for execution ${execution._id} ` +
      `by user ${req.user._id}`
    );

    const aiResult = await analyzeError({
      language: execution.language,
      code:     execution.code,
      error:    execution.error,
      exitCode: execution.exitCode,
    });

    // ── Persist AI result ─────────────────────────────────────
    // Use findByIdAndUpdate + { new: true } to return updated doc
    const aiDebugPayload = {
      triggered:   true,
      diagnosis:   aiResult.diagnosis,
      rootCause:   aiResult.rootCause,
      affectedLine: aiResult.affectedLine,
      severity:    aiResult.severity,
      explanation: aiResult.explanation,
      suggestion:  aiResult.suggestion,
      patchedCode: aiResult.patchedCode,
      diff:        aiResult.diff,
      model:       aiResult.model,
      tokensUsed:  aiResult.tokensUsed,
      analyzedAt:  new Date(),
      aiError:     aiResult.error,
    };

    const updated = await Execution.findByIdAndUpdate(
      execution._id,
      { aiDebug: aiDebugPayload },
      { new: true }
    ).lean();

    // ── Respond ───────────────────────────────────────────────
    if (aiResult.success) {
      return res.json({
        success: true,
        message: "AI analysis complete",
        data: {
          aiDebug:     updated.aiDebug,
          executionId: execution._id,
        },
      });
    } else {
      // AI call failed but we still return 200 — we persisted the
      // error reason so the frontend can show a graceful message.
      // Using 200 (not 500) because OUR server worked fine;
      // the upstream AI provider had the issue.
      return res.status(200).json({
        success: false,
        message: `AI analysis failed: ${aiResult.error}`,
        data: {
          aiDebug:     updated.aiDebug,
          executionId: execution._id,
        },
      });
    }
  } catch (err) {
    next(err);
  }
};