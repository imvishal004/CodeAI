const DebugSession = require("../models/DebugSession");
const { TOOL_DEFINITIONS, runTool } = require("../services/debugToolService");
const { runDebugAgent } = require("../services/debugAgentService");

exports.getHistory = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 50);
    const skip = (page - 1) * limit;

    const [sessions, total] = await Promise.all([
      DebugSession.find({ userId: req.user._id })
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      DebugSession.countDocuments({ userId: req.user._id }),
    ]);

    res.json({
      success: true,
      data: sessions,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const session = await DebugSession.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Debug session not found",
      });
    }

    res.json({ success: true, data: session });
  } catch (err) {
    next(err);
  }
};

exports.getTools = (_req, res) => {
  res.json({ success: true, data: TOOL_DEFINITIONS });
};

exports.runTool = async (req, res, next) => {
  try {
    const { tool, arguments: toolArguments } = req.body;
    const data = await runTool({
      sessionId: req.params.id,
      userId: req.user._id,
      name: tool,
      arguments: toolArguments,
    });
    res.json({ success: true, data: { tool, result: data } });
  } catch (err) {
    next(err);
  }
};

exports.runAgent = async (req, res, next) => {
  try {
    const data = await runDebugAgent({
      sessionId: req.params.id,
      userId: req.user._id,
      maxSteps: req.body?.maxSteps,
    });
    await DebugSession.findByIdAndUpdate(req.params.id, {
      $push: { agentRuns: data },
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};