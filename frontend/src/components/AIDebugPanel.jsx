import { useState } from "react";
import {
  Sparkles,
  Loader2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Lightbulb,
  Bug,
  Bot,
  Check,
} from "lucide-react";

export default function AIDebugPanel({
  aiDebug,
  executionId,
  verification,
  isAnalyzing,
  onAnalyze,
  onApplyFix,
  onRetryVerification,
  agentRun,
  isAgentRunning,
  onRunAgent,
}) {
  const [showSuggestion,  setShowSuggestion]  = useState(true);
  const [showExplanation, setShowExplanation] = useState(true);

  // ── Loading ───────────────────────────────────────────────
  if (isAnalyzing) {
    return (
      <div className="p-4">
        <div className="flex items-center gap-2 text-teal-700">
          <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
          <span className="text-sm font-medium">AI is analyzing your error…</span>
        </div>
        <p className="mt-1 text-xs text-teal-700/70 pl-6">
          This usually takes 3–8 seconds
        </p>
      </div>
    );
  }

  // ── Not yet triggered ─────────────────────────────────────
  if (!aiDebug || !aiDebug.triggered) {
    return (
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-teal-700 flex-shrink-0" />
              AI Debugging Available
            </p>
            <p className="mt-0.5 text-xs text-slate-500 pl-5">
              Let AI explain the error and suggest a fix
            </p>
          </div>
          <button
            onClick={onAnalyze}
            disabled={!executionId}
            className="
              flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5
              bg-teal-700 hover:bg-teal-800
              disabled:opacity-40 disabled:cursor-not-allowed
              text-white text-xs font-semibold rounded-md
              transition-colors duration-150
            "
          >
            <Sparkles className="w-3.5 h-3.5" />
            Analyze
          </button>
        </div>
      </div>
    );
  }

  // ── AI call failed ────────────────────────────────────────
  if (aiDebug.triggered && aiDebug.aiError && !aiDebug.explanation) {
    return (
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-amber-300">
                AI Analysis Unavailable
              </p>
              <p className="mt-0.5 text-xs text-amber-400/70">
                {aiDebug.aiError.includes("timeout")
                  ? "AI service timed out. Please try again."
                  : "AI service encountered an error. Please retry."}
              </p>
            </div>
          </div>
          <button
            onClick={onAnalyze}
            className="
              flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5
              bg-slate-700 hover:bg-slate-600
              text-slate-300 text-xs font-medium rounded-md
              transition-colors duration-150
            "
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  // ── Successful analysis ───────────────────────────────────
  return (
    <div className="flex flex-col">

      {/* Panel header */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-teal-50 border-b border-teal-200 flex-shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-teal-700 flex-shrink-0" />
          <span className="text-sm font-semibold text-teal-800">
            AI Debug Analysis
          </span>
          {aiDebug.model && (
            <span className="text-[10px] text-teal-700 bg-teal-100 px-1.5 py-0.5 rounded-full truncate max-w-[100px]">
              {aiDebug.model.split("/").pop()}
            </span>
          )}
        </div>
        <button
          onClick={onAnalyze}
          title="Re-analyze with AI"
          className="flex items-center gap-1 text-[11px] text-teal-700 hover:text-teal-800 transition-colors flex-shrink-0"
        >
          <RefreshCw className="w-3 h-3" />
          Re-analyze
        </button>
        <button
          onClick={onRunAgent}
          disabled={isAgentRunning}
          title="Run the bounded debug agent"
          className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 disabled:opacity-50 transition-colors flex-shrink-0"
        >
          <Bot className="w-3 h-3" />
          {isAgentRunning ? "Running…" : "Run agent"}
        </button>
      </div>

      {/* Scrollable content */}
      <div className="p-4 space-y-3 overflow-auto">

        {agentRun && (
          <div className="border border-cyan-500/20 bg-cyan-950/10 rounded-md p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-cyan-300 uppercase tracking-wide flex items-center gap-1.5">
                <Bot className="w-3.5 h-3.5" /> AI debugger
              </span>
              <span className="text-[10px] uppercase text-cyan-400">{agentRun.status}</span>
            </div>
            {agentRun.trace?.length > 0 && (
              <div className="space-y-1.5">
                {agentRun.trace.map((step) => (
                  <div key={`${step.step}-${step.tool || step.action}`} className="flex items-center gap-2 text-xs text-slate-300">
                    {step.error ? <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> : <Check className="w-3.5 h-3.5 text-green-400" />}
                    <span>Step {step.step}: {step.tool || step.action}</span>
                  </div>
                ))}
              </div>
            )}
            {agentRun.message && <p className="mt-2 text-xs text-slate-400">{agentRun.message}</p>}
            {agentRun.status === "max_steps" && (
              <p className="mt-2 text-xs text-amber-300">Agent stopped safely at the five-step limit.</p>
            )}
          </div>
        )}

        {/* Diagnosis */}
        {aiDebug.diagnosis && (
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <Bug className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wide">
                Diagnosis
              </span>
              {aiDebug.severity && (
                <span className="ml-auto text-[10px] uppercase text-amber-300">
                  {aiDebug.severity}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-300 leading-relaxed pl-5">
              {aiDebug.diagnosis}
            </p>
            {aiDebug.rootCause && (
              <p className="text-xs text-slate-400 leading-relaxed pl-5 mt-2">
                Root cause: {aiDebug.rootCause}
              </p>
            )}
          </div>
        )}

        {/* What went wrong */}
        {aiDebug.explanation && (
          <div>
            <button
              onClick={() => setShowExplanation((v) => !v)}
              className="flex items-center gap-1.5 w-full text-left mb-2"
            >
              <Bug className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wide">
                What went wrong
              </span>
              {showExplanation
                ? <ChevronUp   className="w-3.5 h-3.5 text-slate-500 ml-auto" />
                : <ChevronDown className="w-3.5 h-3.5 text-slate-500 ml-auto" />
              }
            </button>
            {showExplanation && (
              <p className="text-sm text-slate-300 leading-relaxed pl-5">
                {aiDebug.explanation}
              </p>
            )}
          </div>
        )}

        {/* Divider */}
        {aiDebug.explanation && aiDebug.suggestion && (
          <div className="border-t border-teal-200" />
        )}

        {/* Suggested fix */}
        {aiDebug.suggestion && (
          <div>
            <button
              onClick={() => setShowSuggestion((v) => !v)}
              className="flex items-center gap-1.5 w-full text-left mb-2"
            >
              <Lightbulb className="w-3.5 h-3.5 text-yellow-400 flex-shrink-0" />
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wide">
                Suggested fix
              </span>
              {showSuggestion
                ? <ChevronUp   className="w-3.5 h-3.5 text-slate-500 ml-auto" />
                : <ChevronDown className="w-3.5 h-3.5 text-slate-500 ml-auto" />
              }
            </button>
            {showSuggestion && (
              <SuggestionContent text={aiDebug.suggestion} />
            )}
          </div>
        )}

        {aiDebug.patchedCode && (
          <div className="border-t border-teal-200 pt-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wide">
                Proposed patch
              </span>
              <button
                onClick={() => onApplyFix?.(aiDebug.patchedCode)}
                className="px-2.5 py-1 bg-green-600 hover:bg-green-500 text-white text-xs font-semibold rounded-md transition-colors"
              >
                Apply fix
              </button>
            </div>
            {aiDebug.diff && (
              <pre className="bg-slate-950 border border-slate-700/50 rounded-md p-3 text-xs font-mono text-slate-300 overflow-x-auto whitespace-pre-wrap">
                {aiDebug.diff}
              </pre>
            )}
          </div>
        )}

        {verification && (
          <div className="border-t border-teal-200 pt-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wide">
                Fix verification
              </span>
              <span className={`text-xs font-semibold uppercase ${
                verification.status === "verified"
                  ? "text-green-400"
                  : verification.status === "failed"
                  ? "text-red-400"
                  : "text-slate-400"
              }`}>
                {verification.status === "verified" ? "✓ Verified" : verification.status === "failed" ? "✗ Failed" : "Not verified"}
              </span>
            </div>
            {verification.runtime !== undefined && (
              <p className="text-xs text-slate-400 mb-2">Runtime: {verification.runtime} ms</p>
            )}
            {verification.status === "verified" ? (
              <p className="text-sm text-green-300">The patched code executed successfully.</p>
            ) : verification.status === "failed" ? (
              <>
                <p className="text-sm text-red-300">The patched code still produces:</p>
                <pre className="mt-2 bg-slate-950 border border-red-500/20 rounded-md p-3 text-xs font-mono text-red-300 overflow-x-auto whitespace-pre-wrap">
                  {verification.error || `Process exited with code ${verification.exitCode ?? "unknown"}.`}
                </pre>
                <button
                  onClick={onRetryVerification}
                  className="mt-2 flex items-center gap-1.5 px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs font-medium rounded-md transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Re-run fix
                </button>
              </>
            ) : (
              <p className="text-sm text-slate-400">The patched code has not completed verification yet.</p>
            )}
          </div>
        )}

        {/* Footer */}
        {aiDebug.analyzedAt && (
          <div className="pt-1 flex items-center justify-between text-[10px] text-teal-700/60">
            <span>
              Analyzed {new Date(aiDebug.analyzedAt).toLocaleTimeString()}
            </span>
            {aiDebug.tokensUsed > 0 && (
              <span>{aiDebug.tokensUsed} tokens</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Suggestion renderer — handles code blocks ──────────────
function SuggestionContent({ text }) {
  const parts = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="pl-5 space-y-2">
      {parts.map((part, i) => {
        if (part.startsWith("```") && part.endsWith("```")) {
          const inner = part
            .replace(/^```[^\n]*\n?/, "")
            .replace(/```$/, "")
            .trim();

          return (
            <pre
              key={i}
              className="
                bg-slate-950 border border-slate-700/50
                rounded-md p-3 text-xs font-mono
                text-green-300 overflow-x-auto whitespace-pre-wrap
                break-words
              "
            >
              {inner}
            </pre>
          );
        }

        return part.trim() ? (
          <p key={i} className="text-sm text-slate-300 leading-relaxed">
            {part.trim()}
          </p>
        ) : null;
      })}
    </div>
  );
}