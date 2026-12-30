import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Bug,
  CheckCircle2,
  Code2,
  FlaskConical,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import toast from "react-hot-toast";
import api from "../services/api";
import StatsCard from "../components/StatsCard";
import { DEMO_EXAMPLES } from "../data/demoExamples";

const langColors = {
  python: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  java: "bg-orange-500/20 text-orange-400 border-orange-500/30",
  cpp: "bg-teal-50 text-teal-700 border-teal-200",
  javascript: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
};

export default function Dashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [snippets, setSnippets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [statsResponse, executionsResponse, sessionsResponse, snippetsResponse] = await Promise.all([
        api.get("/executions/stats"),
        api.get("/executions/history?page=1&limit=6"),
        api.get("/debug-sessions?limit=6"),
        api.get("/code/snippets"),
      ]);
      setDashboard({
        stats: statsResponse.data.data,
        executions: executionsResponse.data.data,
        sessions: sessionsResponse.data.data,
      });
      setSnippets(snippetsResponse.data.data);
    } catch (loadError) {
      setError(loadError.response?.data?.message || "Unable to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const deleteSnippet = async (id) => {
    if (!confirm("Delete this snippet?")) return;
    try {
      await api.delete(`/code/snippets/${id}`);
      setSnippets((previous) => previous.filter((snippet) => snippet._id !== id));
      toast.success("Snippet deleted");
    } catch {
      toast.error("Failed to delete snippet");
    }
  };

  if (loading) return <LoadingDashboard />;

  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <AlertState message={error} onRetry={loadDashboard} />
      </div>
    );
  }

  const stats = dashboard.stats;
  const hasData = stats.total > 0 || stats.debugSessions > 0 || stats.testsGenerated > 0;
  const unresolvedSessions = dashboard.sessions.filter((session) => session.status !== "verified");
  const recentActivity = buildRecentActivity(dashboard.executions, dashboard.sessions);

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-teal-700 mb-2">Run On control center</p>
          <h1 className="text-2xl font-bold text-white">Code execution, debugging, verification.</h1>
          <p className="text-slate-400 text-sm mt-1">See what needs attention and get back into the editor quickly.</p>
        </div>
        <button onClick={() => navigate("/editor")} className="flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white px-4 py-2.5 rounded-lg text-sm font-medium transition">
          <Plus className="w-4 h-4" /> New code
        </button>
      </header>

      {hasData ? (
        <>
          <MetricGroup title="Execution health">
            <StatsCard icon={Activity} label="Total Executions" value={stats.total} color="teal" />
            <StatsCard icon={CheckCircle2} label="Successful" value={stats.completed} color="green" />
            <StatsCard icon={XCircle} label="Failed" value={stats.failed + stats.timeout} color="red" />
            <StatsCard icon={ShieldCheck} label="Success Rate" value={`${stats.successRate || 0}%`} color="blue" />
          </MetricGroup>

          <MetricGroup title="Debugging health">
            <StatsCard icon={Bug} label="Debug Sessions" value={stats.debugSessions} color="teal" />
            <StatsCard icon={CheckCircle2} label="Verified Fixes" value={stats.verifiedFixes} color="green" />
            <StatsCard icon={ShieldCheck} label="AI Fix Success Rate" value={`${stats.aiFixSuccessRate || 0}%`} color="blue" />
            <StatsCard icon={FlaskConical} label="Tests Passed" value={`${stats.testsPassed}/${stats.testsGenerated}`} color="yellow" />
          </MetricGroup>
        </>
      ) : (
        <section className="bg-white border border-teal-200 rounded-xl p-5 mb-5">
          <p className="text-sm font-medium text-white">No executions yet.</p>
          <p className="text-xs text-slate-500 mt-1">Run your first program or try a guided demo to start your debugging workspace.</p>
          <Link to="/editor?demo=python-name-error" className="inline-flex items-center gap-1 mt-3 text-xs text-teal-700 hover:text-teal-800">Try Python demo <ArrowRight className="w-3 h-3" /></Link>
        </section>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-6 mb-10">
        <section className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <SectionTitle title="Continue debugging" icon={Bug} />
          {unresolvedSessions.length === 0 ? (
            <EmptyState title="No unresolved sessions" description="A session appears here when a fix still needs attention." />
          ) : (
            <div className="space-y-2">
              {unresolvedSessions.slice(0, 3).map((session) => (
                <Link key={session._id} to={`/debug-sessions/${session._id}`} className="flex items-center gap-3 border border-slate-800 rounded-lg px-3 py-3 hover:border-teal-500/50 transition">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-slate-200 truncate">{session.language} - Session #{session._id.slice(-6).toUpperCase()}</p>
                    <p className="text-xs text-slate-500">Status: {session.status} · Attempt {session.attempts?.length || 0}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-500" />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <SectionTitle title="Recent activity" icon={Activity} />
          {recentActivity.length === 0 ? (
            <EmptyState title="No executions yet" description="Run your first program or try a guided demo." action={<DemoLink />} />
          ) : (
            <div className="divide-y divide-slate-800">
              {recentActivity.map((item) => <ActivityRow key={item.key} item={item} onOpen={() => navigate(item.href)} />)}
            </div>
          )}
        </section>
      </div>

      <section className="mb-10">
        <SectionTitle title="Try Run On" icon={Code2} subtitle="Explore the intelligent debugging workflow with a ready-to-run failure." />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {Object.entries(DEMO_EXAMPLES).map(([key, demo]) => (
            <button key={key} onClick={() => navigate(`/editor?demo=${key}`)} className="text-left bg-white border border-slate-800 hover:border-teal-500/50 rounded-xl p-4 transition">
              <span className={`inline-block px-2 py-0.5 rounded text-[11px] border ${langColors[demo.language]}`}>{demo.language}</span>
              <p className="text-sm font-medium text-white mt-3">{demo.title}</p>
              <p className="text-xs text-slate-500 mt-1">Open editor <ArrowRight className="inline w-3 h-3 ml-1" /></p>
            </button>
          ))}
        </div>
      </section>

      <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 mb-10">
        <SectionTitle title="How Run On works" icon={Activity} />
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          {["Write code", "Run securely", "AI diagnoses", "Apply fix", "Verify"].map((step, index) => (
            <div key={step} className="flex items-center gap-2 text-sm text-slate-300">
              <span className="w-7 h-7 rounded-full bg-teal-50 text-teal-700 flex items-center justify-center text-xs font-semibold">{index + 1}</span>
              {step}
              {index < 4 && <ArrowRight className="hidden sm:block w-3.5 h-3.5 text-slate-600 ml-auto" />}
            </div>
          ))}
        </div>
      </section>

      {stats.languageBreakdown && Object.keys(stats.languageBreakdown).length > 0 && (
        <section className="mb-10">
          <SectionTitle title="Language usage" icon={Code2} />
          <div className="flex flex-wrap gap-2">
            {Object.entries(stats.languageBreakdown).map(([language, count]) => <span key={language} className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${langColors[language] || "bg-slate-700 text-slate-300"}`}>{language.toUpperCase()} - {count} runs</span>)}
          </div>
        </section>
      )}

      <section>
        <SectionTitle title="Saved snippets" icon={Code2} />
        {snippets.length === 0 ? <EmptyState title="No saved snippets yet" description="Save code from the editor to keep it close at hand." /> : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {snippets.map((snippet) => (
              <div key={snippet._id} className="bg-slate-900 border border-slate-800 rounded-xl p-5 group">
                <div className="flex items-start justify-between mb-3"><div><h4 className="font-medium text-white truncate max-w-[200px]">{snippet.title}</h4><span className={`inline-block mt-1 px-2 py-0.5 rounded text-xs border ${langColors[snippet.language]}`}>{snippet.language}</span></div><button onClick={() => deleteSnippet(snippet._id)} className="text-slate-600 hover:text-red-400 text-xs">Delete</button></div>
                <pre className="text-xs text-slate-400 bg-slate-800/50 rounded-lg p-3 max-h-24 overflow-hidden font-mono mb-3">{snippet.code.slice(0, 200)}</pre>
                <div className="flex items-center justify-between"><span className="text-xs text-slate-500">{formatDistanceToNow(new Date(snippet.updatedAt), { addSuffix: true })}</span><Link to={`/editor/${snippet._id}`} className="text-xs text-teal-700 hover:text-teal-800 font-medium">Open <ArrowRight className="inline w-3 h-3" /></Link></div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function MetricGroup({ title, children }) {
  return <section className="mb-5"><h2 className="text-xs uppercase tracking-widest text-slate-500 mb-2">{title}</h2><div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">{children}</div></section>;
}

function SectionTitle({ title, subtitle, icon: Icon }) {
  return <div className="flex items-center gap-2 mb-4"><Icon className="w-4 h-4 text-teal-700" /><div><h2 className="text-base font-semibold text-white">{title}</h2>{subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}</div></div>;
}

function EmptyState({ title, description, action }) {
  return <div className="py-6"><p className="text-sm text-slate-300">{title}</p><p className="text-xs text-slate-500 mt-1">{description}</p>{action}</div>;
}

function DemoLink() {
  return <Link to="/editor?demo=python-name-error" className="inline-flex items-center gap-1 mt-3 text-xs text-teal-700 hover:text-teal-800">Try Python demo <ArrowRight className="w-3 h-3" /></Link>;
}

function LoadingDashboard() {
  return <div className="min-h-[calc(100vh-64px)] flex items-center justify-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading dashboard…</div>;
}

function AlertState({ message, onRetry }) {
  return <div className="bg-slate-900 border border-red-500/20 rounded-xl p-8"><p className="text-red-300 text-sm">Unable to load dashboard data.</p><p className="text-slate-500 text-xs mt-2">{message}</p><button onClick={onRetry} className="inline-flex items-center gap-2 mt-4 px-3 py-2 rounded-md bg-slate-800 text-slate-300 text-xs hover:bg-slate-700"><RefreshCw className="w-3.5 h-3.5" /> Retry</button></div>;
}

function ActivityRow({ item, onOpen }) {
  const Icon = item.success ? CheckCircle2 : XCircle;
  return <button onClick={onOpen} className="w-full flex items-center gap-3 py-3 text-left hover:bg-slate-800/40 transition"><Icon className={`w-4 h-4 shrink-0 ${item.success ? "text-green-400" : "text-red-400"}`} /><div className="min-w-0 flex-1"><p className="text-sm text-slate-300 truncate">{item.title}</p><p className="text-xs text-slate-500">{item.detail}</p></div><span className="text-xs text-slate-500 shrink-0">{formatDistanceToNow(new Date(item.date), { addSuffix: true })}</span><ArrowRight className="w-3.5 h-3.5 text-slate-600" /></button>;
}

function buildRecentActivity(executions, sessions) {
  const executionItems = executions.map((execution) => ({
    key: `execution-${execution._id}`,
    date: execution.createdAt,
    success: execution.status === "completed",
    title: `${execution.language} execution`,
    detail: execution.status === "failed" ? execution.error?.split("\n")[0] || "Execution failed" : execution.status === "timeout" ? "Timed out" : "Completed successfully",
    href: "/history",
  }));
  const sessionItems = sessions.map((session) => ({
    key: `session-${session._id}`,
    date: session.updatedAt,
    success: session.status === "verified",
    title: `${session.language} debug session`,
    detail: session.status === "verified" ? `${session.testsPassed || 0}/${session.testsGenerated || 0} tests passed` : "Fix needs attention",
    href: `/debug-sessions/${session._id}`,
  }));
  return [...executionItems, ...sessionItems].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 6);
}
