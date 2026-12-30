const mongoose = require("mongoose");

const verificationSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ["verified", "failed", "not_verified"],
      default: "not_verified",
    },
    stdout: { type: String, default: "" },
    stderr: { type: String, default: "" },
    exitCode: { type: Number, default: null },
    runtime: { type: Number, default: 0 },
    completedAt: { type: Date, default: null },
  },
  { _id: false }
);

const attemptSchema = new mongoose.Schema(
  {
    executionId: { type: mongoose.Schema.Types.ObjectId, ref: "Execution" },
    code: { type: String, default: "", maxlength: 50000 },
    status: {
      type: String,
      enum: ["verified", "failed", "not_verified"],
      default: "not_verified",
    },
    stdout: { type: String, default: "" },
    stderr: { type: String, default: "" },
    exitCode: { type: Number, default: null },
    runtime: { type: Number, default: 0 },
  },
  { timestamps: true, _id: false }
);

const debugSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    originalExecutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Execution",
      required: true,
    },
    currentExecutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Execution",
      default: null,
    },
    originalCode: { type: String, required: true, maxlength: 50000 },
    language: {
      type: String,
      enum: ["python", "java", "cpp", "javascript"],
      required: true,
    },
    currentCode: { type: String, default: "", maxlength: 50000 },
    diagnosis: { type: mongoose.Schema.Types.Mixed, default: null },
    patch: { type: String, default: "", maxlength: 50000 },
    diff: { type: String, default: "", maxlength: 20000 },
    generatedTests: { type: [mongoose.Schema.Types.Mixed], default: [] },
    lastTestResults: { type: [mongoose.Schema.Types.Mixed], default: [] },
    agentRuns: { type: [mongoose.Schema.Types.Mixed], default: [] },
    testsGenerated: { type: Number, default: 0 },
    testsPassed: { type: Number, default: 0 },
    verification: { type: verificationSchema, default: () => ({}) },
    attempts: { type: [attemptSchema], default: [] },
    status: {
      type: String,
      enum: ["active", "verified", "failed"],
      default: "active",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("DebugSession", debugSessionSchema);