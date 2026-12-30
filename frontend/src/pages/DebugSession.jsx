import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  FileDiff,
  FlaskConical,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { format } from "date-fns";
import api from "../services/api";

const statusStyles = {
  active: { label: "Active", text: "text-yellow-300", icon: Loader2 },
  verified: { label: "Verified", text: "text-green-400", icon: CheckCircle2 },
  failed: { label: "Failed", text: "text-red-400", icon: XCircle },
  max_steps: { label: "Max Steps", text: "text-amber-300", icon: AlertTriangle },
  error: { label: "Error", text: "text-red-400", icon: AlertTriangle },
};

export default function DebugSession() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [expandedAttempts, setExpandedAttempts] = useState({ 0: true });
  const [codeView, setCodeView] = useState("current");
  const [showDiff, setShowDiff] = useState(false);
  const [isReanalyzing, setIsReanalyzing] = useState(false);

  const fetchSession = async () => {
    try {
      const response = await api.get(`/debug-sessions/${id}`);
      setSession(response.data.data);
      setPageError("");
    } catch (error) {
      setPageError(error.response?.data?.message || "Unable to load debug session");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSession();
  }, [id]);

  const agentRun = session?.agentRuns?.[session.agentRuns.length - 1];
  const derivedStatus = agentRun?.status === "max_steps"
    ? "max_steps"
    : session?.status || "error";
  const status = statusStyles[derivedStatus] || statusStyles.error;
  const StatusIcon = status.icon;
  const tests = session?.generatedTests || [];
  const testResults = session?.lastTestResults || [];
  const testsPassed = session?.testsPassed || testResults.filter((test) => test.status === "completed").length;
  const agentSteps = agentRun?.trace?.length || 0;
  const attempts = session?.attempts || [];

  const sessionNumber = useMemo(
    () => session?._id?.slice(-6).toUpperCase() || "------",
    [session?._id]
  );

  const toggleAttempt = (index) => {
    setExpandedAttempts((previous) => ({
      ...previous,
      [index]: !previous[index],
    }));
  };

  const reanalyze = async () => {
    if (!session?.originalExecutionId) return;
    setIsReanalyzing(true);
    try {
      await api.post(`/executions/${session.originalExecutionId}/debug`);
      await fetchSession();
    } catch (error) {
      setPageError(error.response?.data?.message || "Re-analysis failed");
    } finally {
      setIsReanalyzing(false);
    }
  };

  if (loading) {
    return <div className="min-h-[calc(100vh-64px)] flex items-center justify-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading session…</div>;
  }

  if (!session) {
    return <div className="max-w-4xl mx-auto px-4 py-12 text-center text-red-300">{pageError || "Debug session not found"}</div>;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-7">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-7">
        <div>
          <Link to="/history" className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300 mb-4">
            <ArrowLeft className="w-3.5 h-3.5" /> History
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-white">Debug Session #{sessionNumber}</h1>
            <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${status.text}`}>
              <StatusIcon className={`w-4 h-4 ${derivedStatus === "active" ? "animate-spin" : ""}`} />
              {status.label}
            </span>
          </div>
          <div className="flex items-center gap-3 mt-2 text-sm text-slate-400">
            <span className="uppercase text-teal-700 font-medium">{session.language}</span>
            <span>Created {format(new Date(session.createdAt), "MMM d, yyyy, HH:mm")}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => navigate(`/editor?session=${session._id}`)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-slate-800 border border-slate-700 text-slate-300 text-xs hover:border-slate-500">
            <RefreshCw className="w-3.5 h-3.5" /> Re-run
          </button>
          <button onClick={reanalyze} disabled={isReanalyzing} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-teal-700 text-white text-xs hover:bg-teal-800 disabled:opacity-50">
            {isReanalyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
            Re-analyze
          </button>
          <button onClick={() => navigate(`/editor?session=${session._id}`)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-slate-800 border border-slate-700 text-slate-300 text-xs hover:border-slate-500">
            <Code2 className="w-3.5 h-3.5" /> View code
          </button>
          <button onClick={() => setShowDiff((value) => !value)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-slate-800 border border-slate-700 text-slate-300 text-xs hover:border-slate-500">
            <FileDiff className="w-3.5 h-3.5" /> {showDiff ? "Hide diff" : "View diff"}
          </button>
        </div>
      </div>

      {pageError && <div className="mb-5 rounded-md border border-red-500/30 bg-red-950/20 px-4 py-3 text-sm text-red-300">{pageError}</div>}

      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-px bg-slate-800 border border-slate-800 rounded-lg overflow-hidden mb-7">
        <SummaryItem label="Original execution" value="Failed" />
        <SummaryItem label="Fix attempts" value={attempts.length} />
        <SummaryItem label="Agent steps" value={agentSteps} />
        <SummaryItem label="Tests generated" value={tests.length} />
        <SummaryItem label="Tests passed" value={tests.length ? `${testsPassed}/${tests.length}` : `${testsPassed} passed`} />
        <SummaryItem label="Final status" value={status.label} valueClass={status.text} />
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6">
        <main>
          <SectionHeading icon={Bot} title="Attempt timeline" />
          <div className="space-y-3">
            {attempts.length === 0 && <EmptyState text="No fix attempts recorded yet." />}
            {attempts.map((attempt, index) => {
              const open = expandedAttempts[index];
              const attemptPassed = attempt.status === "verified";
              return (
                <article key={attempt.executionId || index} className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
                  <button onClick={() => toggleAttempt(index)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-800/60">
                    <span className="text-xs font-semibold tracking-widest text-slate-500">ATTEMPT {index + 1}</span>
                    <span className={`ml-auto text-xs font-semibold uppercase ${attemptPassed ? "text-green-400" : "text-red-400"}`}>{attempt.status}</span>
                    {open ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
                  </button>
                  {open && (
                    <div className="border-t border-slate-800 p-4 space-y-4">
                      <TimelineBlock title="Execution">
                        <div className="flex flex-wrap gap-4 text-xs text-slate-400">
                          <span>Status: <strong className={attemptPassed ? "text-green-400" : "text-red-400"}>{attempt.status}</strong></span>
                          <span>Runtime: {attempt.runtime || 0} ms</span>
                          <span>Exit code: {attempt.exitCode ?? "pending"}</span>
                        </div>
                        {attempt.stderr && <pre className="mt-2 bg-slate-950 rounded-md p-3 text-xs text-red-300 whitespace-pre-wrap overflow-auto">{attempt.stderr}</pre>}
                        {attempt.stdout && <pre className="mt-2 bg-slate-950 rounded-md p-3 text-xs text-green-300 whitespace-pre-wrap overflow-auto">{attempt.stdout}</pre>}
                      </TimelineBlock>
                      <TimelineBlock title="AI diagnosis">
                        <p className="text-sm text-slate-300">{session.diagnosis?.diagnosis || "Diagnosis is not available for this attempt."}</p>
                        {session.diagnosis?.rootCause && <p className="mt-2 text-xs text-slate-400">Root cause: {session.diagnosis.rootCause}</p>}
                        <div className="flex gap-4 mt-2 text-xs text-slate-400">
                          <span>Severity: <strong className="text-amber-300 uppercase">{session.diagnosis?.severity || "unknown"}</strong></span>
                          <span>Affected line: <strong className="text-slate-200">{session.diagnosis?.affectedLine || "unknown"}</strong></span>
                        </div>
                      </TimelineBlock>
                      <TimelineBlock title="Generated fix">
                        <pre className="bg-slate-950 rounded-md p-3 text-xs text-green-300 whitespace-pre-wrap overflow-auto max-h-56">{attempt.code || session.currentCode}</pre>
                        {session.diff && <pre className="mt-2 bg-slate-950 rounded-md p-3 text-xs text-slate-300 whitespace-pre-wrap overflow-auto max-h-48">{session.diff}</pre>}
                      </TimelineBlock>
                      <TimelineBlock title="Agent activity">
                        <AgentTrace trace={agentRun?.trace} />
                      </TimelineBlock>
                      <TimelineBlock title="Verification">
                        <div className={`flex items-center gap-2 text-sm font-semibold ${attemptPassed ? "text-green-400" : "text-red-400"}`}>
                          {attemptPassed ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                          {attemptPassed ? "Fix verified" : "Verification failed"}
                        </div>
                        {attemptPassed && <p className="mt-1 text-xs text-slate-400">{tests.length ? `${testsPassed}/${tests.length} tests passed` : `${testsPassed} tests passed`}</p>}
                      </TimelineBlock>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </main>

        <aside className="space-y-5">
          <section className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <SectionHeading icon={Bot} title="Agent activity" />
            {agentRun?.trace?.length ? (
              <div className="space-y-3">
                {agentRun.trace.map((step) => (
                  <div key={`${step.step}-${step.tool || step.action}`} className="border-l-2 border-cyan-500/40 pl-3">
                    <div className="flex items-center gap-2 text-sm text-slate-200"><Check className="w-3.5 h-3.5 text-green-400" />{step.tool || step.action}</div>
                    <p className="text-[11px] text-slate-500 mt-1">Input: {formatToolInput(step.arguments)}</p>
                    <p className={`text-[11px] mt-1 ${step.error ? "text-red-300" : "text-slate-400"}`}>Result: {step.error || formatToolResult(step.result)} · {step.durationMs || 0} ms</p>
                  </div>
                ))}
              </div>
            ) : <EmptyState text="No agent activity recorded." />}
          </section>

          <section className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <SectionHeading icon={Code2} title="Source" />
            <div className="flex gap-1 mb-3">
              <ViewButton active={codeView === "original"} onClick={() => setCodeView("original")}>Original</ViewButton>
              <ViewButton active={codeView === "current"} onClick={() => setCodeView("current")}>Current</ViewButton>
              <ViewButton active={showDiff} onClick={() => setShowDiff((value) => !value)}>Diff</ViewButton>
            </div>
            <pre className="bg-slate-950 rounded-md p-3 text-[11px] leading-relaxed text-slate-300 whitespace-pre-wrap overflow-auto max-h-80">{showDiff ? session.diff || "No diff recorded." : codeView === "original" ? session.originalCode : session.currentCode}</pre>
          </section>

          <section className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <SectionHeading icon={CheckCircle2} title="Fix verification" />
            <div className={`flex items-center gap-2 text-lg font-semibold ${session.verification?.status === "verified" ? "text-green-400" : session.verification?.status === "failed" ? "text-red-400" : "text-slate-400"}`}>
              {session.verification?.status === "verified" ? <CheckCircle2 className="w-5 h-5" /> : session.verification?.status === "failed" ? <XCircle className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
              {session.verification?.status === "verified" ? "VERIFIED" : session.verification?.status === "failed" ? "VERIFICATION FAILED" : "NOT VERIFIED"}
            </div>
            <div className="grid grid-cols-2 gap-3 mt-4 text-xs">
              <Metric label="Execution" value={session.verification?.status === "verified" ? "Passed" : "Failed"} />
              <Metric label="Tests" value={tests.length ? `${testsPassed}/${tests.length} passed` : `${testsPassed} passed`} />
              <Metric label="Exit code" value={session.verification?.exitCode ?? "pending"} />
              <Metric label="Runtime" value={`${session.verification?.runtime || 0} ms`} />
            </div>
            {session.verification?.stderr && <pre className="mt-4 bg-red-950/20 border border-red-500/20 rounded-md p-3 text-xs text-red-300 whitespace-pre-wrap">{session.verification.stderr}</pre>}
          </section>

          <section className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <SectionHeading icon={FlaskConical} title="Generated tests" />
            {tests.length ? (
              <div className="space-y-2">
                {tests.map((test, index) => {
                  const passed = testResults[index]?.status === "completed";
                  return <div key={`${test.input}-${index}`} className="flex items-start gap-2 text-xs"><span className={passed ? "text-green-400" : "text-red-400"}>{passed ? "✓" : "✗"}</span><div><p className="text-slate-300">Test {index + 1} - {test.description}</p><pre className="mt-1 text-slate-500 whitespace-pre-wrap">Input: {test.input || "(empty)"}{testResults[index]?.stdout ? `\nOutput: ${testResults[index].stdout}` : ""}{testResults[index]?.stderr ? `\nError: ${testResults[index].stderr}` : ""}</pre></div></div>;
                })}
                <p className="pt-2 border-t border-slate-800 text-xs text-slate-400">Passed: {testsPassed}/{tests.length}</p>
              </div>
            ) : <EmptyState text="No generated tests recorded." />}
          </section>
        </aside>
      </div>
    </div>
  );
}

function SummaryItem({ label, value, valueClass = "text-slate-200" }) {
  return <div className="bg-slate-900 px-3 py-3"><p className="text-[10px] uppercase tracking-wide text-slate-500">{label}</p><p className={`mt-1 text-sm font-semibold ${valueClass}`}>{value}</p></div>;
}

function SectionHeading({ icon: Icon, title }) {
  return <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-slate-400 mb-3"><Icon className="w-3.5 h-3.5 text-teal-700" />{title}</h2>;
}

function TimelineBlock({ title, children }) {
  return <section><h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">{title}</h3>{children}</section>;
}

function Metric({ label, value }) {
  return <div><p className="text-slate-500">{label}</p><p className="mt-1 text-slate-200 font-medium">{value}</p></div>;
}

function ViewButton({ active, onClick, children }) {
  return <button onClick={onClick} className={`px-2 py-1 rounded text-[11px] ${active ? "bg-teal-700 text-white" : "bg-slate-800 text-slate-400 hover:text-slate-200"}`}>{children}</button>;
}

function EmptyState({ text }) {
  return <p className="text-xs text-slate-500">{text}</p>;
}

function formatToolInput(input) {
  if (!input || Object.keys(input).length === 0) return "None";
  return Object.entries(input).map(([key, value]) => `${key}: ${String(value)}`).join(", ");
}

function formatToolResult(result) {
  if (!result) return "Completed";
  if (result.status) return `${result.status}${result.runtime !== undefined ? ` in ${result.runtime} ms` : ""}`;
  if (result.tests) return `${result.tests.length} tests generated`;
  return "Completed";
}

function AgentTrace({ trace = [] }) {
  if (!trace.length) return <EmptyState text="No agent activity recorded." />;
  return <div className="space-y-2">{trace.map((step) => <div key={`${step.step}-${step.tool || step.action}`} className="text-xs"><div className="flex items-center gap-2 text-slate-300"><Check className="w-3.5 h-3.5 text-green-400" />{step.tool || step.action}<span className="text-slate-500">{step.durationMs || 0} ms</span></div><p className="ml-5 mt-1 text-slate-500">Input: {formatToolInput(step.arguments)} · Result: {step.error || formatToolResult(step.result)}</p></div>)}</div>;
}
