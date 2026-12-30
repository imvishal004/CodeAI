export type VerificationStatus = "verified" | "failed" | "not_verified";

export interface Diagnosis {
  diagnosis: string;
  rootCause: string;
  affectedLine: number | null;
  severity: "low" | "medium" | "high" | "critical" | "";
  explanation: string;
}

export interface Patch {
  suggestion: string;
  patchedCode: string;
  diff: string;
}

export interface TestCase {
  input: string;
  description: string;
}

export interface ToolCall {
  tool: string;
  arguments: Record<string, unknown>;
}

export interface AgentStep {
  step: number;
  action: "tool" | "invalid";
  tool?: string;
  arguments?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: string;
  durationMs?: number;
}

export interface ExecutionResult {
  _id: string;
  status: "queued" | "running" | "completed" | "failed" | "timeout";
  output: string;
  error: string;
  exitCode: number | null;
  runtime: number;
  completedAt?: string | null;
  debugSessionId?: string | null;
  aiDebug?: Diagnosis & Patch & { triggered: boolean; aiError?: string };
}

export interface VerificationResult extends Omit<ExecutionResult, "status"> {
  status: VerificationStatus;
}

export interface DebugAttempt {
  executionId: string;
  code: string;
  status: VerificationStatus;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  runtime: number;
}

export interface DebugSession {
  _id: string;
  language: "python" | "java" | "cpp" | "javascript";
  originalExecutionId: string;
  currentExecutionId: string | null;
  originalCode: string;
  currentCode: string;
  diagnosis: Record<string, unknown> | null;
  patch: string;
  diff: string;
  verification: Omit<VerificationResult, "_id">;
  attempts: DebugAttempt[];
  status: "active" | "verified" | "failed";
  createdAt: string;
  updatedAt: string;
  generatedTests?: TestCase[];
  lastTestResults?: Array<Record<string, unknown>>;
  agentRuns?: Array<{
    status: "completed" | "failed" | "max_steps";
    message?: string;
    trace: AgentStep[];
  }>;
}