const DebugSession = require("../models/DebugSession");
const { TOOL_DEFINITIONS, runTool } = require("./debugToolService");
const { requestAgentDecision } = require("./aiService");

const MAX_AGENT_STEPS = 5;

async function runDebugAgent({
  sessionId,
  userId,
  maxSteps = MAX_AGENT_STEPS,
  requestDecision = requestAgentDecision,
  toolRunner = runTool,
}) {
  const session = await DebugSession.findOne({
    _id: sessionId,
    userId,
  }).lean();

  if (!session) {
    const error = new Error("Debug session not found");
    error.statusCode = 404;
    throw error;
  }

  const stepLimit = Math.min(Math.max(Number(maxSteps) || MAX_AGENT_STEPS, 1), MAX_AGENT_STEPS);
  const trace = [];
  const systemPrompt = [
    "You are a debugging agent. Choose exactly one next action as raw JSON.",
    'Tool action: {"action":"tool","tool":"name","arguments":{}}',
    'Final action: {"action":"final","message":"concise conclusion"}',
    "Use only the available tools. Do not invent results or claim a fix is verified.",
    `Available tools: ${JSON.stringify(TOOL_DEFINITIONS)}`,
  ].join("\n");

  let context = {
    language: session.language,
    source: session.currentCode || session.originalCode,
    diagnosis: session.diagnosis,
    verification: session.verification,
  };

  for (let step = 1; step <= stepLimit; step += 1) {
    const response = await requestDecision({
      systemPrompt,
      userPrompt: JSON.stringify({ step, context, trace }),
    });

    if (!response.success) {
      return { status: "failed", message: response.error, trace };
    }

    const decision = response.decision || {};
    if (decision.action === "final") {
      return {
        status: "completed",
        message: String(decision.message || "Agent finished without a conclusion"),
        trace,
      };
    }

    if (decision.action !== "tool" || typeof decision.tool !== "string") {
      trace.push({ step, action: "invalid", decision });
      return { status: "failed", message: "Agent returned an invalid action", trace };
    }

    try {
      const toolStartedAt = Date.now();
      const result = await toolRunner({
        sessionId,
        userId,
        name: decision.tool,
        arguments: decision.arguments || {},
      });
      trace.push({ step, action: "tool", tool: decision.tool, arguments: decision.arguments || {}, result, durationMs: Date.now() - toolStartedAt });
      context = { ...context, lastToolResult: result };
    } catch (err) {
      trace.push({ step, action: "tool", tool: decision.tool, error: err.message, durationMs: 0 });
      context = { ...context, lastToolError: err.message };
    }
  }

  return {
    status: "max_steps",
    message: `Agent stopped after ${stepLimit} tool steps`,
    trace,
  };
}

module.exports = { runDebugAgent };