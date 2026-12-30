const Execution = require("../models/Execution");
const DebugSession = require("../models/DebugSession");
const { executeInDocker } = require("./isolatedExecutor");
const { sanitizeCode, sanitizeInput } = require("../utils/sanitizer");
const { generateTests } = require("./aiService");

const TOOL_DEFINITIONS = [
  {
    name: "inspect_source",
    description: "Inspect the original or current source code in a debug session.",
    arguments: { version: "original|current" },
  },
  {
    name: "inspect_logs",
    description: "Inspect execution status, stdout, stderr, exit code, and runtime.",
    arguments: { attempt: "original|current" },
  },
  {
    name: "execute_code",
    description: "Execute a code sample in the session language in isolation.",
    arguments: { code: "string", input: "string" },
  },
  {
    name: "run_tests",
    description: "Execute up to five test inputs against code in isolation.",
    arguments: { code: "string", tests: "string[]" },
  },
  {
    name: "generate_tests",
    description: "Generate tests from a diagnosis; available in the agent layer.",
    arguments: {},
  },
];

async function getSession(sessionId, userId) {
  const session = await DebugSession.findOne({
    _id: sessionId,
    userId,
  }).lean();

  if (!session) {
    const error = new Error("Debug session not found");
    error.statusCode = 404;
    throw error;
  }

  return session;
}

function executionSummary(execution) {
  if (!execution) return null;
  return {
    executionId: execution._id,
    status: execution.status,
    stdout: execution.output || "",
    stderr: execution.error || "",
    exitCode: execution.exitCode,
    runtime: execution.runtime,
    completedAt: execution.completedAt,
  };
}

async function executeCode(language, code, input) {
  const { sanitized: safeCode, warnings, unsafePatterns } = sanitizeCode(code);
  if (unsafePatterns.length) {
    const error = new Error("Code contains a blocked unsafe pattern");
    error.statusCode = 400;
    throw error;
  }
  const result = await executeInDocker(language, safeCode, sanitizeInput(input));
  return {
    status: result.timedOut
      ? "timeout"
      : result.exitCode === 0
      ? "completed"
      : "failed",
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.exitCode,
    runtime: result.executionTime,
    warnings,
  };
}

async function runTool({ sessionId, userId, name, arguments: toolArguments = {} }) {
  const session = await getSession(sessionId, userId);
  const definition = TOOL_DEFINITIONS.find((tool) => tool.name === name);

  if (!definition) {
    const error = new Error(`Unknown debug tool: ${name}`);
    error.statusCode = 400;
    throw error;
  }

  if (name === "inspect_source") {
    const version = toolArguments.version === "original" ? "original" : "current";
    return {
      language: session.language,
      version,
      code: version === "original" ? session.originalCode : session.currentCode,
      diagnosis: session.diagnosis,
      patch: session.patch,
      diff: session.diff,
    };
  }

  if (name === "inspect_logs") {
    const executionId = toolArguments.attempt === "original"
      ? session.originalExecutionId
      : session.currentExecutionId;
    const execution = executionId
      ? await Execution.findOne({ _id: executionId, userId }).lean()
      : null;
    return executionSummary(execution);
  }

  if (name === "execute_code") {
    if (!toolArguments.code || typeof toolArguments.code !== "string") {
      const error = new Error("execute_code requires a code string");
      error.statusCode = 400;
      throw error;
    }
    return executeCode(session.language, toolArguments.code, toolArguments.input);
  }

  if (name === "run_tests") {
    if (!toolArguments.code || !Array.isArray(toolArguments.tests)) {
      const error = new Error("run_tests requires code and a tests array");
      error.statusCode = 400;
      throw error;
    }
    if (toolArguments.tests.length > 5) {
      const error = new Error("run_tests accepts at most 5 tests per call");
      error.statusCode = 400;
      throw error;
    }
    const results = [];
    for (const input of toolArguments.tests) {
      results.push(await executeCode(session.language, toolArguments.code, input));
    }
    const passed = results.filter((result) => result.status === "completed").length;
    await DebugSession.findByIdAndUpdate(session._id, {
      $set: { lastTestResults: results },
      $inc: { testsPassed: passed },
    });
    return { results, passed, total: results.length };
  }

  if (name === "generate_tests") {
    const result = await generateTests({
      language: session.language,
      code: session.currentCode || session.originalCode,
      diagnosis: session.diagnosis?.diagnosis || session.diagnosis?.explanation,
    });
    if (!result.success) {
      const error = new Error(result.error || "Test generation failed");
      error.statusCode = 502;
      throw error;
    }
    await DebugSession.findByIdAndUpdate(session._id, {
      $set: { generatedTests: result.tests },
      $inc: { testsGenerated: result.tests.length },
    });
    return {
      tests: result.tests,
      model: result.model,
      tokensUsed: result.tokensUsed,
    };
  }
}

module.exports = { TOOL_DEFINITIONS, runTool };