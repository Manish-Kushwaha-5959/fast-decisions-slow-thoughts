/**
 * Architecture Page — Fast Decisions, Slow Thoughts FYP
 *
 * Static architecture documentation page explaining:
 * 1. Research Agent Architecture (the three execution modes)
 * 2. Dashboard Application Architecture (React + FastAPI)
 *
 * Research integrity enforced:
 * - Diagram reflects actual implementation, no invented components
 * - Clearly distinguishes research agent architecture from dashboard architecture
 * - Does not imply dashboard executes agents
 * - Mode descriptions match actual mode definitions
 */

import { Card, CardHeader, CardContent, CardTitle } from "../components/ui/Card";
import {
  Cpu,
  Zap,
  Brain,
  ArrowRight,
  GitBranch,
  Server,
  Database,
  Monitor,
  Layers,
  Shield,
  Search,
  FileText,
  ChevronRight,
  HelpCircle,
  AlertTriangle,
  DollarSign,
} from "lucide-react";

// ── Architecture Section Components ──

function SectionHeader({ title, description, icon }: { title: string; description: string; icon: React.ReactNode }) {
  return (
    <div className="mb-8">
      <div className="flex items-center gap-3 mb-2">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-500/10 text-violet-400">
          {icon}
        </div>
        <h2 className="text-xl font-semibold text-text-primary">{title}</h2>
      </div>
      <p className="ml-13 text-sm text-text-secondary">{description}</p>
    </div>
  );
}

function FlowStep({
  index,
  title,
  description,
  icon,
  color,
  isLast = false,
}: {
  index: number;
  title: string;
  description: string;
  icon: React.ReactNode;
  color: string;
  isLast?: boolean;
}) {
  return (
    <div className="relative flex gap-6">
      <div className="relative flex flex-col items-center shrink-0">
        <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${color}`}>
          <span className="text-xl font-bold text-text-primary">{index}</span>
        </div>
        {!isLast && (
          <div className="absolute top-12 bottom-0 left-5 w-px border-l border-dashed border-border-primary/50" />
        )}
      </div>
      <div className="flex-1 pt-1">
        <div className="flex items-center gap-3 mb-1">
          <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${color} text-white`}>
            {icon}
          </div>
          <h3 className="text-base font-semibold text-text-primary">{title}</h3>
        </div>
        <p className="ml-11 text-sm text-text-secondary">{description}</p>
      </div>
    </div>
  );
}

function ModeCard({ mode, title, description, icon, color, bgClass, details }: {
  mode: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  color: string;
  bgClass: string;
  details: string[];
}) {
  return (
    <Card padding="lg" className={bgClass}>
      <CardHeader>
        <CardTitle className="flex items-center gap-3">
          <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${color} text-white`}>
            {icon}
          </div>
          <div>
            <div className="text-base font-semibold text-text-primary">Mode {mode}</div>
            <div className="text-xs text-text-muted">{title}</div>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-text-secondary">{description}</p>
        <div className="border-t border-border-primary/50" />
        <ul className="space-y-1 text-xs text-text-secondary">
          {details.map((d, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="mt-1 h-1.5 w-1.5 rounded-full bg-text-muted/50" />
              <span>{d}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function ArchitectureDiagram() {
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[800px]">
        {/* Research Agent Architecture Flow */}
        <SectionHeader
          title="Research Agent Architecture"
          description="The three execution modes for the hybrid LLM + System One (Jev) agent, showing the decision flow and escalation logic."
          icon={<Brain className="h-5 w-5" />}
        />

        {/* Mode A Flow */}
        <div className="mb-12">
          <h3 className="mb-4 text-sm font-semibold text-violet-400">Mode A: LLM-Only (Baseline)</h3>
          <div className="space-y-3">
            <FlowStep
              index={1}
              title="User Request"
              description="User submits a task/question to the agent system."
              icon={<Search className="h-4 w-4" />}
              color="bg-blue-500/20 text-blue-400"
            />
            <FlowStep
              index={2}
              title="Task Specification"
              description="Groq (LLM) plans the approach, selects tools, provides arguments, and determines completion."
              icon={<Brain className="h-4 w-4" />}
              color="bg-blue-500/20 text-blue-400"
            />
            <FlowStep
              index={3}
              title="Tool Execution"
              description="Selected tools are executed with provided arguments. Results returned to LLM."
              icon={<Zap className="h-4 w-4" />}
              color="bg-blue-500/20 text-blue-400"
            />
            <FlowStep
              index={4}
              title="Iteration & Completion"
              description="LLM evaluates results, decides next action or completion. Loop continues until LLM decides complete."
              icon={<ArrowRight className="h-4 w-4" />}
              color="bg-blue-500/20 text-blue-400"
            />
            <FlowStep
              index={5}
              title="Final Response"
              description="LLM generates final response based on execution trace."
              icon={<FileText className="h-4 w-4" />}
              color="bg-blue-500/20 text-blue-400"
              isLast
            />
          </div>
        </div>

        {/* Mode B Flow */}
        <div className="mb-12">
          <h3 className="mb-4 text-sm font-semibold text-amber-400">Mode B: LLM + Jev Hybrid</h3>
          <div className="space-y-3">
            <FlowStep
              index={1}
              title="User Request"
              description="User submits a task/question to the agent system."
              icon={<Search className="h-4 w-4" />}
              color="bg-orange-500/20 text-orange-400"
            />
            <FlowStep
              index={2}
              title="Planning (Groq)"
              description="Groq LLM plans the overall approach and generates tool arguments."
              icon={<Brain className="h-4 w-4" />}
              color="bg-orange-500/20 text-orange-400"
            />
            <FlowStep
              index={3}
              title="Tool Selection (Jev)"
              description="Jev (System One) selects which tool to call based on context and task state."
              icon={<GitBranch className="h-4 w-4" />}
              color="bg-orange-500/20 text-orange-400"
            />
            <FlowStep
              index={4}
              title="Tool Execution"
              description="Selected tool is executed. Jev handles completion detection and loop logic."
              icon={<Zap className="h-4 w-4" />}
              color="bg-orange-500/20 text-orange-400"
            />
            <FlowStep
              index={5}
              title="Progress & Iteration (Jev)"
              description="Jev monitors progress, detects loops, and decides whether to continue or complete."
              icon={<ArrowRight className="h-4 w-4" />}
              color="bg-orange-500/20 text-orange-400"
            />
            <FlowStep
              index={6}
              title="Final Response (Groq)"
              description="Groq generates final response incorporating execution results."
              icon={<FileText className="h-4 w-4" />}
              color="bg-orange-500/20 text-orange-400"
              isLast
            />
          </div>
        </div>

        {/* Mode C Flow */}
        <div className="mb-12">
          <h3 className="mb-4 text-sm font-semibold text-cyan-400">Mode C: Hybrid with Escalation</h3>
          <div className="space-y-3">
            <FlowStep
              index={1}
              title="User Request"
              description="User submits a task/question to the agent system."
              icon={<Search className="h-4 w-4" />}
              color="bg-cyan-500/20 text-cyan-400"
            />
            <FlowStep
              index={2}
              title="Hybrid Execution (Mode B)"
              description="Same as Mode B: Groq plans/args, Jev selects tools, manages loop."
              icon={<Layers className="h-4 w-4" />}
              color="bg-cyan-500/20 text-cyan-400"
            />
            <FlowStep
              index={3}
              title="Uncertainty Detection"
              description="Jev monitors for uncertainty signals (low confidence, repeated failures, ambiguous state)."
              icon={<Shield className="h-4 w-4" />}
              color="bg-cyan-500/20 text-cyan-400"
            />
            <FlowStep
              index={4}
              title="Escalation Trigger"
              description="When uncertainty threshold exceeded, Jev escalates to Groq for advisory review."
              icon={<AlertTriangle className="h-4 w-4" />}
              color="bg-cyan-500/20 text-cyan-400"
            />
            <FlowStep
              index={5}
              title="Groq Advisory Review"
              description="Groq reviews execution state, provides guidance or corrective action. Jev retains final authority."
              icon={<Brain className="h-4 w-4" />}
              color="bg-cyan-500/20 text-cyan-400"
            />
            <FlowStep
              index={6}
              title="Resolution & Completion"
              description="Escalation resolved; execution continues. Final response generated by Groq."
              icon={<FileText className="h-4 w-4" />}
              color="bg-cyan-500/20 text-cyan-400"
              isLast
            />
          </div>
        </div>

        {/* Mode Summary Cards */}
        <SectionHeader
          title="Mode Comparison Summary"
          description="Quick reference for the three execution modes and their key characteristics."
          icon={<GitBranch className="h-5 w-5" />}
        />

        <div className="grid gap-6 md:grid-cols-3">
          <ModeCard
            mode="A"
            title="LLM-Only"
            description="Groq controls all decisions: planning, tool selection, arguments, completion, final response."
            icon={<Brain className="h-4 w-4" />}
            color="bg-blue-500"
            bgClass="bg-blue-500/10 text-blue-400 border-blue-500/30"
            details={[
              "No Jev involvement",
              "Jev tokens: N/A (not zero)",
              "Escalations: 0 (not supported)",
              "Lowest latency",
              "Lowest token usage",
            ]}
          />
          <ModeCard
            mode="B"
            title="LLM + Jev Hybrid"
            description="Groq plans and provides arguments; Jev selects tools, manages loop, detects completion."
            icon={<Layers className="h-4 w-4" />}
            color="bg-orange-500"
            bgClass="bg-orange-500/10 text-orange-400 border-orange-500/30"
            details={[
              "Groq: planning, args, final response",
              "Jev: tool selection, completion, loop detection",
              "Escalations: 0 (not supported)",
              "Moderate latency",
              "Jev tokens recorded",
            ]}
          />
          <ModeCard
            mode="C"
            title="Hybrid + Escalation"
            description="Mode B + uncertainty-triggered escalation to Groq for advisory review. Jev retains final authority."
            icon={<Shield className="h-4 w-4" />}
            color="bg-cyan-500"
            bgClass="bg-cyan-500/10 text-cyan-400 border-cyan-500/30"
            details={[
              "All Mode B capabilities",
              "Escalation: tool-selection & completion",
              "Groq: advisory only (no override)",
              "Jev: final authority",
              "Highest latency & tokens",
            ]}
          />
        </div>
      </div>
    </div>
  );
}

function ApplicationArchitecture() {
  return (
    <div className="space-y-8">
      <SectionHeader
        title="Dashboard Application Architecture"
        description="The read-only React + FastAPI visualization platform. Does NOT execute agents — only displays historical experimental data."
        icon={<Monitor className="h-5 w-5" />}
      />

      {/* Frontend */}
      <div className="rounded-card border border-border-primary bg-surface-light p-6">
        <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-violet-400">
          <Monitor className="h-4 w-4" />
          Frontend (React + Vite + TypeScript)
        </h3>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 text-sm">
          <div className="rounded-lg border border-border-primary bg-navy-900/50 p-4">
            <div className="mb-2 flex items-center gap-2 text-text-primary">
              <Layers className="h-4 w-4" />
              <span>Pages (8 routes)</span>
            </div>
            <ul className="space-y-1 text-xs text-text-muted pl-6">
              <li>Overview — KPI dashboard</li>
              <li>Benchmark Analytics — record listing</li>
              <li>Mode Comparison — A/B/C metrics</li>
              <li>Execution Explorer — detail panel</li>
              <li>Escalation Analysis — escalation breakdown</li>
              <li>Cost Analysis — cost visualization</li>
              <li>Experiment History — dataset inventory</li>
              <li>Architecture — this page</li>
            </ul>
          </div>
          <div className="rounded-lg border border-border-primary bg-navy-900/50 p-4">
            <div className="mb-2 flex items-center gap-2 text-text-primary">
              <Cpu className="h-4 w-4" />
              <span>Tech Stack</span>
            </div>
            <ul className="space-y-1 text-xs text-text-muted pl-6">
              <li>React 18.3 + TypeScript 5.6</li>
              <li>Vite 5.4 (dev server + build)</li>
              <li>Tailwind CSS 3.4 (dark theme)</li>
              <li>Recharts 2.13 (visualizations)</li>
              <li>TanStack Query 5.59 (data fetching)</li>
              <li>React Router 6.26 (routing)</li>
              <li>Framer Motion 11.11 (animations)</li>
              <li>Lucide React 0.453 (icons)</li>
            </ul>
          </div>
          <div className="rounded-lg border border-border-primary bg-navy-900/50 p-4">
            <div className="mb-2 flex items-center gap-2 text-text-primary">
              <Shield className="h-4 w-4" />
              <span>Research Integrity Features</span>
            </div>
            <ul className="space-y-1 text-xs text-text-muted pl-6">
              <li>N/A for missing values (never 0)</li>
              <li>Verified/failed/unverifiable separate</li>
              <li>Mode A Jev = N/A, not zero</li>
              <li>Groq/Jev tokens always separate</li>
              <li>Mocked/live filter separation</li>
              <li>Estimated vs actual cost distinction</li>
              <li>No fabricated data or events</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Backend */}
      <div className="rounded-card border border-border-primary bg-surface-light p-6">
        <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-amber-400">
          <Server className="h-4 w-4" />
          Backend (FastAPI — Read-Only)
        </h3>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 text-sm">
          <div className="rounded-lg border border-border-primary bg-navy-900/50 p-4">
            <div className="mb-2 flex items-center gap-2 text-text-primary">
              <FileText className="h-4 w-4" />
              <span>API Endpoints (9)</span>
            </div>
            <ul className="space-y-1 text-xs text-text-muted pl-6 font-mono">
              <li>GET /api/v1/health</li>
              <li>GET /api/v1/overview</li>
              <li>GET /api/v1/benchmarks</li>
              <li>GET /api/v1/benchmarks/summary</li>
              <li>GET /api/v1/comparisons/modes</li>
              <li>GET /api/v1/executions</li>
              <li>GET /api/v1/executions/:run_id</li>
              <li>GET /api/v1/escalations/summary</li>
              <li>GET /api/v1/experiments</li>
            </ul>
          </div>
          <div className="rounded-lg border border-border-primary bg-navy-900/50 p-4">
            <div className="mb-2 flex items-center gap-2 text-text-primary">
              <Database className="h-4 w-4" />
              <span>Data Sources</span>
            </div>
            <ul className="space-y-1 text-xs text-text-muted pl-6">
              <li>experiments/benchmark_results.csv (90 rows)</li>
              <li>experiments/benchmark_results.jsonl (90 records)</li>
              <li>experiments/post_phase11_mocked/ (30 rows, cost)</li>
              <li>experiments/demo_mocked/ (30 rows)</li>
              <li>data/tasks.json (10 task definitions)</li>
              <li>config/pricing.py (reference pricing)</li>
            </ul>
          </div>
          <div className="rounded-lg border border-border-primary bg-navy-900/50 p-4">
            <div className="mb-2 flex items-center gap-2 text-text-primary">
              <Cpu className="h-4 w-4" />
              <span>Processing Pipeline</span>
            </div>
            <ul className="space-y-1 text-xs text-text-muted pl-6">
              <li>CSV/JSONL loading (Pandas)</li>
              <li>Schema normalization (safe coercion)</li>
              <li>Filtering (mode, type, task, outcome)</li>
              <li>Metric aggregation (success rates, latency, tokens, cost)</li>
              <li>Pydantic validation → JSON response</li>
              <li>CORS enabled for localhost:5173</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Data Flow */}
      <div className="rounded-card border border-border-primary bg-surface-light p-6">
        <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-emerald-400">
          <GitBranch className="h-4 w-4" />
          Data Flow
        </h3>
        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-3 p-3 rounded-lg border border-border-primary bg-navy-900/50">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-400 font-mono text-sm">1</span>
            <span className="text-text-primary">React frontend loads → TanStack Query fetches from FastAPI</span>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-lg border border-border-primary bg-navy-900/50">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-400 font-mono text-sm">2</span>
            <span className="text-text-primary">FastAPI validates query params → loads CSV/JSONL artifacts</span>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-lg border border-border-primary bg-navy-900/50">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-400 font-mono text-sm">3</span>
            <span className="text-text-primary">Data service normalizes records → applies filters</span>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-lg border border-border-primary bg-navy-900/50">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-400 font-mono text-sm">4</span>
            <span className="text-text-primary">Metrics computed (success rates, latency, tokens, escalations, cost)</span>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-lg border border-border-primary bg-navy-900/50">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-400 font-mono text-sm">5</span>
            <span className="text-text-primary">Pydantic schemas validate response → JSON serialized</span>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-lg border border-border-primary bg-navy-900/50">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-400 font-mono text-sm">6</span>
            <span className="text-text-primary">TanStack Query caches → React components render KPIs, tables, charts</span>
          </div>
        </div>
      </div>

      {/* Important Distinctions */}
      <div className="rounded-card border border-amber-500/20 bg-amber-500/5 p-6">
        <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-amber-400">
          <AlertTriangle className="h-4 w-4" />
          Important Distinctions
        </h3>
        <ul className="space-y-2 text-sm text-text-secondary">
          <li className="flex items-start gap-2">
            <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              <strong>Dashboard ≠ Agent Execution:</strong> This application is a read-only visualization platform.
              It does NOT run agents, execute tools, or communicate with LLM/Jev APIs.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              <strong>Historical Data Only:</strong> All data shown comes from frozen CSV/JSONL experimental artifacts
              in the <code className="font-mono bg-surface-700 px-1 rounded">experiments/</code> directory.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              <strong>No Live Experiment Execution:</strong> The "Run Experiment" playground from the original Streamlit
              dashboard is intentionally NOT ported. This prevents accidental live API calls and cost.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              <strong>Cost Figures Are Estimates:</strong> Displayed costs are reference pricing × recorded tokens
              (economic estimates), NOT actual provider invoices. See Cost Analysis page for methodology.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              <strong>Verification Is Independent:</strong> The <code className="font-mono bg-surface-700 px-1 rounded">outcome</code>
              field reflects independent verification (verified/failed/unverifiable), NOT the agent's self-reported success.
            </span>
          </li>
        </ul>
      </div>
    </div>
  );
}

export function ArchitecturePage() {
  return (
    <div className="p-8 md:p-12">
      <div className="mx-auto w-full max-w-7xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-text-primary">System Architecture</h1>
          <p className="mt-4 text-text-secondary">
            Architecture overview for the Fast Decisions, Slow Thoughts research system.
            Covers both the hybrid agent execution modes and the dashboard application architecture.
          </p>
        </div>

        <ArchitectureDiagram />

        <hr className="my-12 border-border-primary/50" />

        <ApplicationArchitecture />

        <hr className="my-12 border-border-primary/50" />

        {/* Research Methodology Summary */}
        <SectionHeader
          title="Research Methodology Summary"
          description="Key methodological principles enforced throughout the dashboard."
          icon={<HelpCircle className="h-5 w-5" />}
        />

        <div className="grid gap-6 md:grid-cols-2">
          <Card padding="lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-emerald-400" />
                Verification Framework
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-xs text-emerald-400">Verified</span>
                <span className="text-text-secondary">Independent verification passed all deterministic checks</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-xs text-red-400">Failed</span>
                <span className="text-text-secondary">Independent verification found evidence of failure</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-slate-500/20 px-2 py-0.5 text-xs text-slate-400">Unverifiable</span>
                <span className="text-text-secondary">Insufficient evidence to judge — NEITHER success nor failure</span>
              </div>
              <p className="pt-2 text-xs text-text-muted">
                Primary metric: Verified Success Rate = Verified / Total Executions (including unverifiable)
              </p>
            </CardContent>
          </Card>

          <Card padding="lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-blue-400" />
                Mode Definitions
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-blue-500/20 px-2 py-0.5 text-xs text-blue-400">Mode A</span>
                  <span className="text-text-secondary">LLM-only (Groq controls all decisions)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-orange-500/20 px-2 py-0.5 text-xs text-orange-400">Mode B</span>
                  <span className="text-text-secondary">LLM + Jev hybrid (Groq plans/args, Jev selects tools)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-xs text-cyan-400">Mode C</span>
                  <span className="text-text-secondary">Hybrid + escalation (Jev final authority, Groq advisory)</span>
                </div>
              </div>
              <p className="pt-2 text-xs text-text-muted">
                Jev = System One (fast, pattern-based); Groq = System Two (slow, deliberative)
              </p>
            </CardContent>
          </Card>

          <Card padding="lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-4 w-4 text-amber-400" />
                Dataset Handling
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <ul className="space-y-1 text-text-secondary">
                <li>Historical Mocked (90 rows) — 60 mocked + 30 live, 28 fields, no cost</li>
                <li>Post-Phase 11 Mocked (30 rows) — 10 tasks × 3 modes, 41 fields, WITH cost</li>
                <li>Demo Mocked (30 rows) — Clean 10 tasks × 3 modes, 28 fields, no cost</li>
                <li>Live rows tagged under Historical Mocked with execution_type=live</li>
              </ul>
              <p className="pt-2 text-xs text-text-muted">
                Never mix datasets with different cost availability. Missing costs = N/A, not $0.
              </p>
            </CardContent>
          </Card>

          <Card padding="lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-violet-400" />
                Cost Accounting
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <ul className="space-y-1 text-text-secondary">
                <li>Estimated = Reference pricing × recorded tokens (economic estimate)</li>
                <li>Actual = Measured expenditure (Groq free-tier = $0; Jev not established)</li>
                <li>Groq: $0.15/M input, $0.60/M output (GPT-OSS 120B)</li>
                <li>Jev: $0.042/M input, $0.00/M output (Jev 1.14.0)</li>
                <li>Pricing version: 2026-11-16-v1</li>
              </ul>
              <p className="pt-2 text-xs text-text-muted">
                Cost per task only computed when cost data exists AND verified successes &gt; 0.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Footer */}
        <div className="mt-12 rounded-card border border-border-primary bg-surface-light p-6 text-center">
          <p className="text-sm text-text-secondary">
            This architecture page reflects the actual implementation as of Session 07.
            No components or data flows are invented — all are verifiable in the codebase.
          </p>
          <p className="mt-2 text-xs text-text-muted">
            Research integrity is the highest priority. If anything here appears inconsistent with
            the actual code or data, the code and data are the source of truth.
          </p>
        </div>
      </div>
    </div>
  );
}