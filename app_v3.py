"""
Streamlit research dashboard for "Fast Decisions, Slow Thoughts".

A hybrid LLM + System One (Jev) architecture for cost-efficient AI agents.

Design principles
-----------------
- Presentation layer only: every metric is computed by the project's
  evaluation modules (``evaluation/metrics.py``,
  ``evaluation/economic_metrics.py``) or read from recorded experiment
  data. Nothing is reimplemented or hardcoded here.
- Mocked and live execution are kept strictly separate; the dashboard
  never merges them in one comparison.
- Missing values render as "N/A" and are excluded from charts; nothing
  is fabricated as zero.
- No execution happens on page load; live API calls are opt-in per click.

Visual identity
---------------
Colour carries meaning. Mode A (LLM-only) is blue, Mode B (LLM + Jev) is
orange, Mode C (hybrid + escalation) is green, and the same hues are used
for the providers behind them (Groq = blue, Jev = orange). Chrome stays
neutral so the data is the only thing with colour.

Sections
--------
Overview, Experiment Comparison, Cost Analysis, Performance Analysis,
Run Experiment, Experiment History, Architecture
"""

from __future__ import annotations

import csv
import json
import sys
from html import escape
from pathlib import Path
from typing import Any, Optional

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st
import streamlit.components.v1 as components

# Add project root to path (app.py is at the project root)
PROJECT_ROOT = Path(__file__).resolve().parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

# Import project modules
from agents.baseline_agent import BaselineAgent  # noqa: E402
from agents.hybrid_agent import HybridAgent  # noqa: E402
from config.pricing import get_pricing_config  # noqa: E402
from tools.registry import build_default_registry  # noqa: E402
from models.llm_client import GroqLLMClient  # noqa: E402
from models.jev_client import JevClient  # noqa: E402

# Verification outcome constants
VERIFIED = "verified"
FAILED = "failed"
UNVERIFIABLE = "unverifiable"

MODES = ["A", "B", "C"]
MODE_NAMES = {
    "A": "LLM-only",
    "B": "LLM + Jev",
    "C": "Hybrid + escalation",
}
MODE_BLURBS = {
    "A": "Groq makes every decision: planning, tool choice, completion and loop checks.",
    "B": "Jev picks tools, detects completion and loops. Groq plans and writes arguments.",
    "C": "Like B, plus Groq reviews the decisions Jev is unsure about (advisory only).",
}

# ── Design tokens ────────────────────────────────────────────
INK = "#17212b"
MUTED = "#5d6a78"
PAPER = "#f4f6f9"
LINE = "#e1e6ed"
NAVY = "#1d2b53"

C_COLORS = {
    "A": "#2a78d6",   # blue
    "B": "#eb6834",   # orange
    "C": "#1baf7a",   # green
}
PROVIDER_COLORS = {
    "Groq": "#2a78d6",
    "Jev": "#eb6834",
}
STATUS_COLORS = {
    "verified": "#1baf7a",
    "failed": "#e34948",
    "unverifiable": "#8a8a8a",
}

FONT_HEAD = "Bricolage Grotesque, Manrope, Segoe UI, sans-serif"
FONT_BODY = "Manrope, Segoe UI, system-ui, sans-serif"

PLOT_HEIGHT = 340
PLOT_TEMPLATE = "plotly_white"

TASK_OPTIONS = [
    "Check the current VPN service status.",
    "Is the internet service working right now?",
    "Why did my payment portal transaction fail?",
    "How do I reset my account password?",
    "My Wi-Fi keeps dropping. What troubleshooting steps should I try first?",
    "Check whether the payment portal is available.",
    "Please create a support ticket for this issue: I cannot log in to my account even though my password is correct. Priority medium.",
    "The VPN is down and I have an urgent deadline. Please create a high priority support ticket for the VPN outage.",
    "Check whether the VPN is working, and if it is degraded or down, find the troubleshooting article for VPN access problems.",
    "Find the troubleshooting steps for slow system performance, then create a low priority support ticket about the slow performance issue.",
]


# ═══════════════════════════════════════════════════════════════
# Styling
# ═══════════════════════════════════════════════════════════════

CSS = """
@import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=Manrope:wght@400;500;600;700&display=swap');

:root {
  --ink: #17212b; --muted: #5d6a78; --paper: #f4f6f9; --line: #e1e6ed;
  --navy: #1d2b53; --a: #2a78d6; --b: #eb6834; --c: #1baf7a;
}

.stApp { background: var(--paper); }
.stApp, .stApp p, .stApp li, .stApp label, .stApp input,
.stApp textarea, .stApp button { font-family: 'Manrope', 'Segoe UI', system-ui, sans-serif; }
.stApp h1, .stApp h2, .stApp h3, .stApp h4 {
  font-family: 'Bricolage Grotesque', 'Manrope', sans-serif;
  color: var(--ink); letter-spacing: -0.01em;
}

#MainMenu, footer { visibility: hidden; }
header[data-testid="stHeader"] { background: transparent; }
.block-container { max-width: 1240px; padding-top: 2.2rem; padding-bottom: 4rem; }

/* Sidebar */
section[data-testid="stSidebar"] { background: #111b3a; border-right: 0; }
section[data-testid="stSidebar"] hr { border-color: rgba(255,255,255,0.12); }
section[data-testid="stSidebar"] div[role="radiogroup"] { gap: 3px; }
section[data-testid="stSidebar"] div[role="radiogroup"] label {
  width: 100%; padding: 10px 12px; border-radius: 10px; cursor: pointer; transition: background 0.15s;
}
section[data-testid="stSidebar"] div[role="radiogroup"] label > div:first-child { display: none; }
section[data-testid="stSidebar"] div[role="radiogroup"] label p { color: #c4d0ee; font-weight: 500; font-size: 0.93rem; }
section[data-testid="stSidebar"] div[role="radiogroup"] label:hover { background: rgba(255,255,255,0.07); }
section[data-testid="stSidebar"] div[role="radiogroup"] label:has(input:checked) {
  background: rgba(255,255,255,0.12); box-shadow: inset 3px 0 0 #6ea8fe;
}
section[data-testid="stSidebar"] div[role="radiogroup"] label:has(input:checked) p { color: #ffffff; font-weight: 700; }
section[data-testid="stSidebar"] [data-testid="stCaptionContainer"] { color: #8fa1ca; }
section[data-testid="stSidebar"] .stButton > button {
  background: rgba(255,255,255,0.08); color: #e6ecfb; border: 1px solid rgba(255,255,255,0.18);
  border-radius: 10px; width: 100%;
}
section[data-testid="stSidebar"] .stButton > button:hover {
  background: rgba(255,255,255,0.16); border-color: rgba(255,255,255,0.3); color: #ffffff;
}
[data-testid="stSidebarCollapseButton"] button { color: #8fa1ca; }

.mark { display: flex; gap: 4px; margin-bottom: 12px; }
.mark span { height: 6px; border-radius: 3px; }
.mark .m1 { width: 22px; background: var(--b); }
.mark .m2 { width: 14px; background: var(--c); }
.mark .m3 { width: 30px; background: var(--a); }
.brand { padding: 14px 6px 8px 6px; }
.brand h2 { color: #ffffff; font-size: 1.3rem; line-height: 1.15; margin: 0 0 6px 0; }
.brand p { font-size: 0.82rem; color: #9fb0d6; margin: 0; line-height: 1.45; }
.sb-label { color: #8fa1ca; font-size: 0.78rem; font-weight: 700; margin: 16px 4px 8px 4px; }
.sb-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.sb-stat { background: rgba(255,255,255,0.07); border-radius: 10px; padding: 9px 10px; }
.sb-stat b { display: block; color: #ffffff; font-family: 'Bricolage Grotesque', 'Manrope', sans-serif;
  font-size: 1.25rem; line-height: 1.1; font-variant-numeric: tabular-nums; }
.sb-stat span { color: #9fb0d6; font-size: 0.72rem; }
.sb-legend { display: flex; flex-direction: column; gap: 7px; margin: 2px 4px 14px 4px; }
.sb-legend div { display: flex; align-items: center; gap: 9px; color: #c4d0ee; font-size: 0.84rem; }
.sb-legend i { width: 11px; height: 11px; border-radius: 3px; display: inline-block; }

/* Page header */
.ph { margin-bottom: 1.4rem; }
.ph h2 { font-size: 2rem; line-height: 1.1; margin: 0 0 0.45rem 0; }
.ph p { color: var(--muted); max-width: 72ch; margin: 0; font-size: 1rem; line-height: 1.55; }

/* Section header */
.sh { margin: 1.8rem 0 0.7rem 0; }
.sh h3 { font-size: 1.2rem; margin: 0; }
.sh p { color: var(--muted); font-size: 0.88rem; margin: 0.2rem 0 0 0; max-width: 80ch; line-height: 1.5; }

/* Hero */
.hero-title h1 { font-size: 3rem; line-height: 1.02; margin: 0 0 0.7rem 0; }
.hero-title p { color: var(--muted); font-size: 1.08rem; line-height: 1.6; max-width: 68ch; margin: 0 0 1.5rem 0; }
.hero { display: grid; grid-template-columns: 1fr 1fr; background: #fff;
  border: 1px solid var(--line); border-radius: 18px; overflow: hidden; }
.hero-side { padding: 26px 30px; }
.hero-side h3 { font-size: 1.35rem; margin: 10px 0 6px 0; }
.hero-side p { color: var(--muted); margin: 0; line-height: 1.55; font-size: 0.95rem; }
.hero-side.fast { background: #fff5ef; border-right: 1px solid var(--line); }
.hero-side.slow { background: #eff5fd; }
.hero-side .meta { margin-top: 14px; font-size: 0.82rem; color: var(--ink); font-weight: 600; }
@media (max-width: 760px) { .hero { grid-template-columns: 1fr; } .hero-title h1 { font-size: 2.2rem; } }

/* Chips */
.chip { display: inline-block; padding: 3px 11px; border-radius: 999px; font-size: 0.78rem;
  font-weight: 700; background: #e8edf4; color: var(--ink); }
.chip.fast { background: #fde3d6; color: #a3410f; }
.chip.slow { background: #d9e8fa; color: #1b4f93; }
.chip.live { background: #fde3d6; color: #a3410f; }
.chip.mocked { background: #dcf3ea; color: #0f6b4a; }

/* KPI and mode cards */
.kpi { background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; height: 100%; }
.kpi .k-label { color: var(--muted); font-size: 0.82rem; font-weight: 600; }
.kpi .k-value { font-family: 'Bricolage Grotesque', 'Manrope', sans-serif; font-size: 2.1rem;
  font-weight: 700; line-height: 1.15; margin-top: 4px; font-variant-numeric: tabular-nums; }
.kpi .k-sub { color: var(--muted); font-size: 0.78rem; margin-top: 2px; }

.mode { background: #fff; border: 1px solid var(--line); border-top: 4px solid var(--mc);
  border-radius: 6px 6px 14px 14px; padding: 18px 20px; height: 100%; }
.mode .m-head { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
.mode .badge { width: 28px; height: 28px; border-radius: 50%; background: var(--mc); color: #fff;
  display: inline-flex; align-items: center; justify-content: center; font-weight: 700; font-size: 0.9rem; }
.mode .m-name { font-family: 'Bricolage Grotesque', 'Manrope', sans-serif; font-weight: 700; font-size: 1.1rem; }
.mode .m-desc { color: var(--muted); font-size: 0.86rem; line-height: 1.5; margin: 0 0 12px 0; }
.mode .stat { display: flex; justify-content: space-between; align-items: baseline;
  padding: 8px 0; border-top: 1px solid var(--line); font-size: 0.88rem; }
.mode .stat span:first-child { color: var(--muted); }
.mode .stat span:last-child { font-weight: 700; font-variant-numeric: tabular-nums; }

/* Notes */
.note { background: #fff; border: 1px solid var(--line); border-left: 4px solid var(--navy);
  border-radius: 4px 12px 12px 4px; padding: 12px 16px; color: var(--muted);
  font-size: 0.88rem; line-height: 1.55; margin: 0.8rem 0; }
.note b { color: var(--ink); }
.note.warn { border-left-color: var(--b); background: #fffaf6; }
.note.good { border-left-color: var(--c); }

/* Architecture flow */
.flow { display: flex; align-items: stretch; flex-wrap: wrap; gap: 0; margin: 0.5rem 0 1rem 0; }
.flow .node { flex: 1 1 150px; background: #fff; border: 1px solid var(--line); border-radius: 12px;
  padding: 14px 16px; font-size: 0.86rem; color: var(--muted); line-height: 1.45; }
.flow .node b { display: block; color: var(--ink); font-size: 0.98rem; margin-bottom: 2px; }
.flow .node.fast { border-top: 4px solid var(--b); }
.flow .node.slow { border-top: 4px solid var(--a); }
.flow .node.tool { border-top: 4px solid #8a8a8a; }
.flow .node.out { border-top: 4px solid var(--c); }
.flow .link { flex: 0 0 26px; display: flex; align-items: center; justify-content: center;
  color: var(--muted); font-size: 1.4rem; }

.prov { background: #fff; border: 1px solid var(--line); border-top: 4px solid var(--pc);
  border-radius: 6px 6px 14px 14px; padding: 14px 18px; height: 100%; }
.prov b { font-family: 'Bricolage Grotesque', 'Manrope', sans-serif; font-size: 1rem; }
.prov div { display: flex; justify-content: space-between; font-size: 0.86rem; padding: 4px 0;
  color: var(--muted); font-variant-numeric: tabular-nums; }
.prov div span:last-child { color: var(--ink); font-weight: 700; }

.rule-list { background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 6px 20px; }
.rule-list div { padding: 11px 0; border-bottom: 1px solid var(--line); font-size: 0.92rem; line-height: 1.5; }
.rule-list div:last-child { border-bottom: 0; }
.rule-list b { color: var(--ink); }

/* Streamlit widgets */
[data-testid="stMetric"] { background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 14px 18px; }
[data-testid="stMetricValue"] { font-family: 'Bricolage Grotesque', 'Manrope', sans-serif; font-variant-numeric: tabular-nums; }
[data-testid="stDataFrame"] { border: 1px solid var(--line); border-radius: 12px; overflow: hidden; background: #fff; }
.stTabs [data-baseweb="tab-list"] { gap: 8px; border-bottom: 0; margin-bottom: 0.6rem; }
.stTabs [data-baseweb="tab"] { padding: 8px 16px; font-weight: 600; background: #e8edf4;
  border-radius: 999px; height: auto; }
.stTabs [data-baseweb="tab"] p { color: var(--muted); font-weight: 600; }
.stTabs [aria-selected="true"] { background: var(--navy); }
.stTabs [aria-selected="true"] p { color: #ffffff; }
.stTabs [data-baseweb="tab-highlight"], .stTabs [data-baseweb="tab-border"] { display: none; }
div[data-testid="stExpander"] { background: #fff; border: 1px solid var(--line); border-radius: 12px; }
.stButton > button[kind="primary"] { background: var(--navy); border: 0; border-radius: 10px;
  font-weight: 700; padding: 0.65rem 1rem; }
.stButton > button[kind="primary"]:hover { background: #2a3b6e; }
div[data-testid="stVerticalBlockBorderWrapper"] { border-radius: 14px; }
.kpi, .mode, .prov { box-shadow: 0 1px 2px rgba(23,33,43,0.05);
  transition: transform 0.15s ease, box-shadow 0.15s ease; }
.kpi:hover, .mode:hover, .prov:hover { transform: translateY(-2px); box-shadow: 0 8px 20px rgba(23,33,43,0.08); }
.kpi.accent { border-left: 4px solid var(--kc); }
.kpi .k-value.sm { font-size: 1.5rem; }
.verdict { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;
  border: 1px solid var(--line); border-radius: 14px; padding: 14px 18px; margin-bottom: 0.7rem; background: #ffffff; }
.verdict b { font-family: 'Bricolage Grotesque', 'Manrope', sans-serif; font-size: 1.1rem; }
.verdict span { color: var(--muted); font-size: 0.85rem; }
.verdict.ok { border-left: 5px solid var(--c); background: #f3fbf7; }
.verdict.bad { border-left: 5px solid var(--b); background: #fff7f2; }
.empty { text-align: center; background: #ffffff; border: 1px dashed #c9d2de; border-radius: 14px;
  padding: 34px 20px; color: var(--muted); margin: 1rem 0; }
.empty b { display: block; color: var(--ink); font-family: 'Bricolage Grotesque', 'Manrope', sans-serif;
  font-size: 1.1rem; margin-bottom: 4px; }
.flow .node.review { border-top: 4px solid var(--c); }
.matrix { width: 100%; border-collapse: separate; border-spacing: 0; background: #ffffff;
  border: 1px solid var(--line); border-radius: 14px; overflow: hidden; }
.matrix th, .matrix td { padding: 13px 16px; text-align: left; font-size: 0.9rem; border-bottom: 1px solid var(--line); }
.matrix tr:last-child td { border-bottom: 0; }
.matrix th { background: #f8fafc; font-family: 'Bricolage Grotesque', 'Manrope', sans-serif; font-size: 0.95rem; }
.matrix td:first-child { font-weight: 600; color: var(--ink); width: 26%; }
.matrix .th-badge { width: 24px; height: 24px; border-radius: 50%; background: var(--mc); color: #ffffff;
  display: inline-flex; align-items: center; justify-content: center; font-size: 0.8rem; font-weight: 700; margin-right: 8px; }
.who { display: inline-block; padding: 3px 12px; border-radius: 999px; font-size: 0.8rem; font-weight: 700; }
.who.groq { background: #d9e8fa; color: #1b4f93; }
.who.jev { background: #fde3d6; color: #a3410f; }
.who.adv { background: #ffffff; border: 1.5px dashed #2a78d6; color: #1b4f93; padding: 1.5px 11px; }
.who.none { color: #a7b0bc; font-weight: 500; }

.sys-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.sys-tags code { background: #f1f4f8; border-radius: 6px; padding: 2px 8px; font-size: 0.78rem; color: var(--ink); }

.bars { background: #ffffff; border: 1px solid var(--line); border-radius: 14px; padding: 16px 20px 12px 20px; margin-top: 14px; }
.bars h4 { margin: 0 0 2px 0; font-size: 1.02rem; }
.bars .bar-group { font-size: 0.8rem; color: var(--muted); font-weight: 700; margin: 12px 0 2px 0; }
.bar-row { display: grid; grid-template-columns: 70px 1fr 80px; gap: 12px; align-items: center; padding: 4px 0; font-size: 0.86rem; }
.bar-row .track { background: #eef2f7; border-radius: 6px; height: 12px; overflow: hidden; }
.bar-row .fill { display: block; height: 100%; border-radius: 6px; background: var(--bc); }
.bar-row .val { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }

.thr { background: #ffffff; border: 1px solid var(--line); border-radius: 14px; padding: 16px 20px 10px 20px; margin-bottom: 12px; }
.thr-head { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
.thr-head b { font-family: 'Bricolage Grotesque', 'Manrope', sans-serif; font-size: 1.02rem; }
.thr-head span { color: var(--muted); font-size: 0.85rem; }
.thr-track { position: relative; height: 38px; border-radius: 8px; overflow: hidden; background: #eef2f7; }
.thr-track i { position: absolute; top: 0; bottom: 0; display: flex; align-items: center; justify-content: center;
  font-style: normal; font-size: 0.78rem; font-weight: 700; white-space: nowrap; }
.thr-track i.calm { background: #fde3d6; color: #a3410f; }
.thr-track i.esc { background: #2a78d6; color: #ffffff; }
.thr-ticks { position: relative; height: 24px; margin-top: 5px; }
.thr-ticks span { position: absolute; transform: translateX(-50%); font-size: 0.75rem; color: var(--muted);
  font-variant-numeric: tabular-nums; }
.thr-ticks span.first { transform: none; }
.thr-ticks span.last { transform: translateX(-100%); }

.sg-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 14px; }
.sg { background: #ffffff; border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px;
  box-shadow: 0 1px 2px rgba(23,33,43,0.05); transition: transform 0.15s ease, box-shadow 0.15s ease; }
.sg:hover { transform: translateY(-2px); box-shadow: 0 8px 20px rgba(23,33,43,0.08); }
.sg .n { width: 26px; height: 26px; border-radius: 8px; background: var(--navy); color: #ffffff; display: inline-flex;
  align-items: center; justify-content: center; font-weight: 700; font-size: 0.85rem; margin-bottom: 10px; }
.sg b { display: block; font-family: 'Bricolage Grotesque', 'Manrope', sans-serif; font-size: 1.02rem; margin-bottom: 4px; }
.sg p { margin: 0; color: var(--muted); font-size: 0.87rem; line-height: 1.5; }
.legend-row { display: flex; flex-wrap: wrap; gap: 18px; color: var(--muted); font-size: 0.84rem; margin: 2px 0 6px 0; }
.legend-row i { display: inline-block; width: 11px; height: 11px; border-radius: 3px; margin-right: 7px; vertical-align: -1px; }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
"""


def _html(markup: str) -> str:
    """Collapse indentation so Markdown never treats HTML as a code block."""
    return " ".join(line.strip() for line in markup.strip().splitlines())


def inject_css() -> None:
    st.markdown(f"<style>{_html(CSS)}</style>", unsafe_allow_html=True)


# ═══════════════════════════════════════════════════════════════
# Data loading
# ═══════════════════════════════════════════════════════════════

def load_benchmark_data() -> list[dict]:
    """Load benchmark results from CSV and JSONL, joined by run_id.

    Sources, in order:
    - ``experiments/benchmark_results.*`` — historical (pre-Phase 11)
      rows plus any live rows appended by the canonical live logger.
    - ``experiments/post_phase11_mocked/`` — the fresh post-Phase 11
      mocked benchmark; included so the dashboard can show the new
      cost-annotated records alongside the historical ones.

    Rows from the second source are tagged ``dataset = "post_phase11"``
    so historical and fresh records stay distinguishable. Falls back to
    ``experiments/demo_mocked/`` only when the main CSV is absent or
    empty, so the dashboard keeps working on a fresh clone. Mocked and
    live records are never filtered out here — the pages apply that
    separation themselves.
    """
    csv_path = PROJECT_ROOT / "experiments" / "benchmark_results.csv"
    jsonl_path = PROJECT_ROOT / "experiments" / "benchmark_results.jsonl"
    demo_dir = PROJECT_ROOT / "experiments" / "demo_mocked"
    fresh_dir = PROJECT_ROOT / "experiments" / "post_phase11_mocked"

    def _read_csv(path):
        if not path.exists():
            return []
        with open(path, "r", encoding="utf-8") as file:
            return [dict(row) for row in csv.DictReader(file)]

    def _read_jsonl(path):
        records = []
        if not path.exists():
            return records
        with open(path, "r", encoding="utf-8") as file:
            for line in file:
                line = line.strip()
                if line:
                    records.append(json.loads(line))
        return records

    def _join(rows, jsonl_records):
        by_id = {rec.get("run_id"): rec for rec in jsonl_records}
        merged = []
        for row in rows:
            record = dict(row)
            jr = by_id.get(record.get("run_id", ""))
            if jr:
                record["verification"] = jr.get("verification", {})
                record["raw_execution"] = jr.get("raw_execution", {})
            merged.append(record)
        return merged

    all_records = _join(_read_csv(csv_path), _read_jsonl(jsonl_path))

    fresh_csv = fresh_dir / "benchmark_results.csv"
    fresh_jsonl = fresh_dir / "benchmark_results.jsonl"
    if fresh_csv.exists():
        fresh = _join(_read_csv(fresh_csv), _read_jsonl(fresh_jsonl))
        for record in fresh:
            record.setdefault("dataset", "post_phase11")
        all_records.extend(fresh)

    # Fallback for a fresh clone with no main results yet.
    if not all_records and demo_dir.exists():
        demo_csv = demo_dir / "benchmark_results.csv"
        if demo_csv.exists():
            with open(demo_csv, "r", encoding="utf-8") as file:
                for row in csv.DictReader(file):
                    row["execution_type"] = "mocked"
                    all_records.append(row)

    return all_records


def load_live_runs() -> list[dict]:
    """Load recorded live runs.

    The canonical live destination is ``experiments/benchmark_results.*``
    (rows with ``execution_type == "live"``, written by the Phase 11+
    logger with cost fields). The legacy Phase 5/6 file
    ``experiments/results.csv`` is also loaded for completeness and
    normalised to the benchmark schema; its pre-Phase 11 rows carry no
    cost fields, which stay missing rather than zero.
    """
    live_rows: list[dict] = []

    # Canonical live rows from the benchmark logger.
    for record in load_benchmark_data():
        if str(record.get("execution_type", "")).lower() == "live":
            live_rows.append(record)

    # Legacy live rows (Phase 5/6 schema).
    live_path = PROJECT_ROOT / "experiments" / "results.csv"
    if live_path.exists():
        with open(live_path, "r", encoding="utf-8") as file:
            for row in csv.DictReader(file):
                live_rows.append({
                    "timestamp": row.get("timestamp"),
                    "run_id": row.get("run_id", ""),
                    "mode": row.get("mode"),
                    "task_id": row.get("task"),
                    "execution_type": "live",
                    "outcome": (
                        "verified" if row.get("success") in
                        ("True", "true", "1") else "unverifiable"
                    ),
                    "iterations": row.get("iterations"),
                    "llm_input_tokens": row.get("llm_input_tokens"),
                    "llm_output_tokens": row.get("llm_output_tokens"),
                    "llm_total_tokens": row.get("llm_total_tokens"),
                    "jev_input_tokens": row.get("jev_input_tokens"),
                    "jev_output_tokens": row.get("jev_output_tokens"),
                    "jev_total_tokens": row.get("jev_total_tokens"),
                    "combined_tokens": row.get("combined_tokens"),
                    "llm_latency_seconds": row.get("llm_latency_seconds"),
                    "jev_latency_seconds": row.get("jev_latency_seconds"),
                    "tool_latency_seconds": row.get("tool_latency_seconds"),
                    "total_latency_seconds": row.get("total_latency_seconds"),
                    "termination_reason": row.get("termination_reason"),
                    "agent_reported_success": row.get("success"),
                    "dataset": "legacy_live",
                })

    return live_rows


def _load_demo_mocked() -> list[dict]:
    """Load the clean single-version mocked dataset if present."""
    demo_csv = PROJECT_ROOT / "experiments" / "demo_mocked" / "benchmark_results.csv"
    if not demo_csv.exists():
        return []
    with open(demo_csv, "r", encoding="utf-8") as file:
        return [dict(row) for row in csv.DictReader(file)]


# ═══════════════════════════════════════════════════════════════
# Metric helpers — thin wrappers over the evaluation modules
# ═══════════════════════════════════════════════════════════════

def _safe_float(value: Any) -> Optional[float]:
    """Parse a CSV value to float; None when missing/invalid."""
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (ValueError, TypeError):
        return None


def _safe_int(value: Any) -> Optional[int]:
    """Parse a CSV value to int; None when missing/invalid."""
    if value is None or value == "":
        return None
    try:
        return int(value)
    except (ValueError, TypeError):
        return None


def get_mode_success_rates(records: list[dict]) -> dict:
    """Per-mode verified / agent-reported success counts."""
    modes = {
        m: {"verified_succ": 0, "verified_fail": 0, "unverifiable": 0,
            "agent_succ": 0, "run_count": 0}
        for m in MODES
    }
    for record in records:
        mode = record.get("mode", "")
        if mode not in modes:
            continue
        modes[mode]["run_count"] += 1

        verification = record.get("verification", {})
        outcome = verification.get("outcome", "") if isinstance(verification, dict) else ""
        if outcome == VERIFIED:
            modes[mode]["verified_succ"] += 1
        elif outcome == FAILED:
            modes[mode]["verified_fail"] += 1
        else:
            modes[mode]["unverifiable"] += 1

        if str(record.get("agent_reported_success", "")).lower() == "true":
            modes[mode]["agent_succ"] += 1
    return modes


def get_latency_data(records: list[dict]) -> dict:
    """Per-mode list of total latency values (seconds)."""
    latencies = {m: [] for m in MODES}
    for record in records:
        mode = record.get("mode", "")
        if mode not in latencies:
            continue
        latency = _safe_float(record.get("total_latency_seconds"))
        if latency is not None:
            latencies[mode].append(latency)
    return latencies


def get_token_data(records: list[dict]) -> dict:
    """Per-mode token lists (Groq / Jev / combined)."""
    tokens = {
        m: {"llm_total": [], "jev_total": [], "combined": []}
        for m in MODES
    }
    for record in records:
        mode = record.get("mode", "")
        if mode not in tokens:
            continue
        try:
            tokens[mode]["llm_total"].append(
                float(record.get("llm_total_tokens", 0) or 0)
            )
            tokens[mode]["jev_total"].append(
                float(record.get("jev_total_tokens", 0) or 0)
            )
            tokens[mode]["combined"].append(
                float(record.get("combined_tokens", 0) or 0)
            )
        except (ValueError, TypeError):
            pass
    return tokens


def get_escalation_data(records: list[dict]) -> dict:
    """Per-mode escalation counts from the CSV columns."""
    escalations = {
        m: {"count": 0, "tool_selection": 0, "completion": 0, "succeeded": 0}
        for m in MODES
    }
    for record in records:
        mode = record.get("mode", "")
        if mode not in escalations:
            continue
        count = _safe_int(record.get("escalation_count")) or 0
        tool_sel = _safe_int(record.get("tool_selection_escalations")) or 0
        completion = _safe_int(record.get("completion_escalations")) or 0
        succeeded = _safe_int(record.get("escalation_succeeded_count")) or 0
        escalations[mode]["count"] += count
        escalations[mode]["tool_selection"] += tool_sel
        escalations[mode]["completion"] += completion
        escalations[mode]["succeeded"] += succeeded
    return escalations


def get_cost_data(records: list[dict]) -> dict:
    """Per-mode economic cost data (Phase 11).

    Cost fields exist only in rows written by Phase 11+ code. Historical
    rows carry no cost columns, so every figure stays missing rather than
    fabricated as zero.
    """
    costs = {
        m: {"runs": 0, "groq_estimated": 0.0, "jev_estimated": 0.0,
            "total_estimated": 0.0, "groq_actual": None, "jev_actual": None,
            "total_actual": None, "pricing_version": None,
            "has_cost_data": False, "usage_methods": set()}
        for m in MODES
    }
    for record in records:
        mode = record.get("mode", "")
        if mode not in costs:
            continue
        costs[mode]["runs"] += 1

        estimated = _safe_float(record.get("total_estimated_cost"))
        if estimated is not None:
            costs[mode]["has_cost_data"] = True
            costs[mode]["total_estimated"] += estimated
            costs[mode]["groq_estimated"] += (
                _safe_float(record.get("groq_estimated_cost")) or 0.0
            )
            costs[mode]["jev_estimated"] += (
                _safe_float(record.get("jev_estimated_cost")) or 0.0
            )

            # Actual expenditure is only summed from measured values;
            # missing actuals stay None (never a fabricated 0.0).
            groq_act = _safe_float(record.get("groq_actual_cost"))
            jev_act = _safe_float(record.get("jev_actual_cost"))
            total_act = _safe_float(record.get("total_actual_cost"))
            if groq_act is not None:
                costs[mode]["groq_actual"] = (
                    (costs[mode]["groq_actual"] or 0.0) + groq_act
                )
            if jev_act is not None:
                costs[mode]["jev_actual"] = (
                    (costs[mode]["jev_actual"] or 0.0) + jev_act
                )
            if total_act is not None:
                costs[mode]["total_actual"] = (
                    (costs[mode]["total_actual"] or 0.0) + total_act
                )

            version = record.get("pricing_version")
            if version:
                costs[mode]["pricing_version"] = version

        method = record.get("usage_measurement_method")
        if method:
            costs[mode]["usage_methods"].add(method)
    return costs


def compute_mode_aggregates(records: list[dict]) -> dict:
    """Compute the full per-mode aggregate table used across pages.

    Returns {mode: {...}} with success rates, latency stats, token means,
    escalation counts and cost aggregates. Missing values stay None.
    """
    mode_stats = get_mode_success_rates(records)
    latencies = get_latency_data(records)
    tokens = get_token_data(records)
    escalations = get_escalation_data(records)
    costs = get_cost_data(records)

    from statistics import median

    aggregates: dict[str, dict] = {}
    for mode in MODES:
        stats = mode_stats[mode]
        lats = latencies.get(mode, [])
        combined = tokens.get(mode, {}).get("combined", [])
        llm = tokens.get(mode, {}).get("llm_total", [])
        jev = tokens.get(mode, {}).get("jev_total", [])
        cost = costs[mode]

        aggregates[mode] = {
            "runs": stats["run_count"],
            "verified_successes": stats["verified_succ"],
            "verified_failures": stats["verified_fail"],
            "unverifiable": stats["unverifiable"],
            "agent_reported_successes": stats["agent_succ"],
            "verified_success_rate": (
                stats["verified_succ"] / stats["run_count"]
                if stats["run_count"] else None
            ),
            "agent_reported_success_rate": (
                stats["agent_succ"] / stats["run_count"]
                if stats["run_count"] else None
            ),
            "latency_mean": sum(lats) / len(lats) if lats else None,
            "latency_median": median(lats) if lats else None,
            "latency_min": min(lats) if lats else None,
            "latency_max": max(lats) if lats else None,
            "combined_tokens_mean": (
                sum(combined) / len(combined) if combined else None
            ),
            "llm_tokens_mean": sum(llm) / len(llm) if llm else None,
            "jev_tokens_mean": sum(jev) / len(jev) if jev else None,
            "combined_tokens_total": sum(combined) if combined else None,
            "escalation_count": escalations[mode]["count"],
            "tool_selection_escalations": escalations[mode]["tool_selection"],
            "completion_escalations": escalations[mode]["completion"],
            "escalation_succeeded": escalations[mode]["succeeded"],
            "has_cost_data": cost["has_cost_data"],
            "groq_estimated_cost": cost["groq_estimated"] if cost["has_cost_data"] else None,
            "jev_estimated_cost": cost["jev_estimated"] if cost["has_cost_data"] else None,
            "total_estimated_cost": cost["total_estimated"] if cost["has_cost_data"] else None,
            "groq_actual_cost": cost["groq_actual"] if cost["has_cost_data"] else None,
            "total_actual_cost": cost["total_actual"] if cost["has_cost_data"] else None,
            "avg_cost_per_task": (
                cost["total_estimated"] / cost["runs"]
                if cost["has_cost_data"] and cost["runs"] else None
            ),
            "pricing_version": cost["pricing_version"],
            "usage_methods": sorted(cost["usage_methods"]) if cost["usage_methods"] else None,
        }
    return aggregates


# ═══════════════════════════════════════════════════════════════
# Shared UI primitives
# ═══════════════════════════════════════════════════════════════

def render_page_header(title: str, subtitle: str = "") -> None:
    """Top-of-page title with a short plain-language description."""
    sub = f"<p>{subtitle}</p>" if subtitle else ""
    mark = '<div class="mark"><span class="m1"></span><span class="m2"></span><span class="m3"></span></div>'
    st.markdown(_html(f'<div class="ph">{mark}<h2>{title}</h2>{sub}</div>'),
                unsafe_allow_html=True)


def render_section_header(title: str, subtitle: str = "") -> None:
    """Section heading with an optional one-line explanation."""
    sub = f"<p>{subtitle}</p>" if subtitle else ""
    st.markdown(_html(f'<div class="sh"><h3>{title}</h3>{sub}</div>'),
                unsafe_allow_html=True)


def render_note(text: str, kind: str = "") -> None:
    """Inline callout. kind: '' (neutral), 'warn' or 'good'."""
    st.markdown(_html(f'<div class="note {kind}">{text}</div>'),
                unsafe_allow_html=True)


def kpi_html(label: str, value: str, sub: str = "",
             color: Optional[str] = None, small: bool = False) -> str:
    """Metric card. ``color`` adds a coloured left edge (use a mode colour)."""
    sub_html = f'<div class="k-sub">{sub}</div>' if sub else ""
    accent = " accent" if color else ""
    style = f' style="--kc:{color}"' if color else ""
    size = " sm" if small else ""
    return _html(
        f'<div class="kpi{accent}"{style}><div class="k-label">{label}</div>'
        f'<div class="k-value{size}">{value}</div>{sub_html}</div>'
    )


def render_empty(title: str, body: str = "") -> None:
    """Friendly empty state."""
    st.markdown(_html(f'<div class="empty"><b>{title}</b>{body}</div>'),
                unsafe_allow_html=True)


def render_data_source_banner(records: list[dict]) -> None:
    """Show how many mocked/live records the current view is based on."""
    mocked = sum(
        1 for r in records
        if str(r.get("execution_type", "")).lower() == "mocked"
    )
    live = sum(
        1 for r in records
        if str(r.get("execution_type", "")).lower() == "live"
    )
    render_note(
        f"<b>Data source:</b> <code>experiments/benchmark_results.csv</code> and "
        f"<code>.jsonl</code>, {len(records)} runs "
        f'(<span class="chip mocked">{mocked} mocked</span> '
        f'<span class="chip live">{live} live</span>). '
        "Mocked and live runs are never mixed in one comparison."
    )


def render_na(value: Any, fmt: str = "{:.3f}") -> str:
    """Format a number, or render 'N/A' when the value is missing."""
    if value is None:
        return "N/A"
    if isinstance(value, float):
        return fmt.format(value)
    return str(value)


def show_table(df: pd.DataFrame, **kwargs: Any) -> None:
    st.dataframe(df, hide_index=True, width="stretch", **kwargs)


def configure_plotly_chart(fig: go.Figure, title: str) -> None:
    """Apply the dashboard's shared chart styling."""
    fig.update_layout(
        template=PLOT_TEMPLATE,
        title=dict(text=title, font=dict(size=15, family=FONT_HEAD, color=INK),
                   x=0, xanchor="left"),
        height=PLOT_HEIGHT,
        margin=dict(l=44, r=16, t=68, b=40),
        paper_bgcolor="rgba(0,0,0,0)",
        plot_bgcolor="rgba(0,0,0,0)",
        showlegend=True,
        legend=dict(orientation="h", yanchor="bottom", y=1.0, xanchor="right",
                    x=1, title_text=""),
        font=dict(family=FONT_BODY, size=12, color=INK),
        hoverlabel=dict(bgcolor="white", font_size=12),
        bargap=0.35,
    )
    fig.update_xaxes(showgrid=False, linecolor=LINE, title_text=None)
    fig.update_yaxes(gridcolor="#e8edf3", zeroline=False)


def show_chart(fig: go.Figure) -> None:
    st.plotly_chart(fig, width="stretch", config={"displayModeBar": False})


def render_cost_disclaimer() -> None:
    """Standard cost-labelling disclaimer (Phase 11)."""
    st.caption(
        "Estimated equivalent cost applies reference paid pricing to recorded "
        "tokens; it is not actual billing. Actual expenditure is tracked "
        "separately (Groq free tier = $0; Jev actual must come from its billing "
        "route). Historical rows predating cost tracking show no cost figures."
    )


# ═══════════════════════════════════════════════════════════════
# Page: Overview
# ═══════════════════════════════════════════════════════════════

def render_hero() -> None:
    st.markdown(_html("""
    <div class="hero-title">
      <h1>Fast decisions, slow thoughts</h1>
      <p>Can a small, fast model handle an agent's routine control decisions
      so the large reasoning model only does the thinking? This dashboard
      compares three ways of running the same customer-support agent on
      accuracy, speed, token use and cost.</p>
    </div>
    <div class="hero">
      <div class="hero-side fast">
        <span class="chip fast">System One</span>
        <h3>Jev decides quickly</h3>
        <p>Chooses the next tool, notices when the task is complete and
        spots when the agent is going in circles.</p>
        <div class="meta">Specialised control model, jev-1.14.0</div>
      </div>
      <div class="hero-side slow">
        <span class="chip slow">System Two</span>
        <h3>Groq thinks carefully</h3>
        <p>Plans the work, writes tool arguments, reviews uncertain calls
        and has the final say on the answer.</p>
        <div class="meta">Reasoning model, openai/gpt-oss-120b</div>
      </div>
    </div>
    """), unsafe_allow_html=True)


def mode_card_html(mode: str, agg: dict) -> str:
    rate = agg["verified_success_rate"]
    stats = [
        ("Verified success",
         render_na(rate, "{:.0%}") + f" ({agg['verified_successes']}/{agg['runs']})"),
        ("Mean latency", render_na(agg["latency_mean"], "{:.4f} s")),
        ("Mean combined tokens", render_na(agg["combined_tokens_mean"], "{:.1f}")),
    ]
    rows = "".join(f"<div class='stat'><span>{k}</span><span>{v}</span></div>"
                   for k, v in stats)
    return _html(
        f'<div class="mode" style="--mc:{C_COLORS[mode]}">'
        f'<div class="m-head"><span class="badge">{mode}</span>'
        f'<span class="m-name">{MODE_NAMES[mode]}</span></div>'
        f'<p class="m-desc">{MODE_BLURBS[mode]}</p>{rows}</div>'
    )


def _leaders(agg: dict, key: str, higher: bool) -> tuple[Optional[float], list[str]]:
    """Best value for a metric and the mode(s) that hold it."""
    vals = {m: agg[m][key] for m in MODES if agg[m]["runs"] and agg[m][key] is not None}
    if not vals:
        return None, []
    best = (max if higher else min)(vals.values())
    return best, [m for m, v in vals.items() if v == best]


def render_highlights(agg: dict) -> None:
    specs = [
        ("Highest verified success", "verified_success_rate", True, "{:.0%}"),
        ("Lowest mean latency", "latency_mean", False, "{:.4f} s"),
        ("Fewest tokens per run", "combined_tokens_mean", False, "{:.1f}"),
    ]
    for col, (label, key, higher, fmt) in zip(st.columns(len(specs)), specs):
        best, winners = _leaders(agg, key, higher)
        with col:
            if not winners:
                st.markdown(kpi_html(label, "N/A"), unsafe_allow_html=True)
                continue
            if len(winners) == len(MODES):
                who, color = "All modes tie", None
            elif len(winners) == 1:
                who, color = f"Mode {winners[0]}", C_COLORS[winners[0]]
            else:
                who, color = "Modes " + " and ".join(winners), None
            sub = fmt.format(best)
            if len(winners) == 1:
                sub = f"{MODE_NAMES[winners[0]]}, {sub}"
            st.markdown(kpi_html(label, who, sub, color=color), unsafe_allow_html=True)


def render_overview(records: list[dict], aggregates: dict) -> None:
    render_hero()

    mocked = [r for r in records if str(r.get("execution_type")).lower() == "mocked"]
    live = [r for r in records if str(r.get("execution_type")).lower() == "live"]

    render_section_header(
        "What has been recorded",
        "Runs in experiments/benchmark_results.*, with mocked and live shown separately.",
    )
    verified = sum(
        1 for r in records
        if isinstance(r.get("verification"), dict)
        and r["verification"].get("outcome") == VERIFIED
    )
    rate = verified / len(records) * 100 if records else None
    stat_cols = st.columns(4)
    kpis = [
        ("Recorded runs", str(len(records)), "all modes"),
        ("Mocked runs", str(len(mocked)), "deterministic, offline"),
        ("Live runs", str(len(live)), "real API calls"),
        ("Verified success", render_na(rate, "{:.1f}%"), "of all recorded runs"),
    ]
    for col, (label, value, sub) in zip(stat_cols, kpis):
        with col:
            st.markdown(kpi_html(label, value, sub), unsafe_allow_html=True)

    render_section_header(
        "The three modes, side by side",
        "Clean mocked dataset (experiments/demo_mocked/): 10 tasks run in each of the 3 modes.",
    )
    demo_records = _load_demo_mocked()
    if demo_records:
        demo_agg = compute_mode_aggregates(demo_records)
        cols = st.columns(3)
        for idx, mode in enumerate(MODES):
            with cols[idx]:
                st.markdown(mode_card_html(mode, demo_agg[mode]),
                            unsafe_allow_html=True)
        render_section_header(
            "Leaders on this dataset",
            "The mode ahead on each headline metric. Ties are shown as ties.",
        )
        render_highlights(demo_agg)
    else:
        render_note(
            "No mocked benchmark data found. Run "
            "<code>python scripts/run_benchmark.py --mode all --output experiments/demo_mocked</code> "
            "to generate it.", "warn",
        )

    # Economic cost summary (only when data exists)
    cost_agg = {m: aggregates[m] for m in MODES if aggregates[m]["has_cost_data"]}
    if cost_agg:
        render_section_header(
            "Estimated cost",
            "Equivalent cost from recorded tokens. Only runs written by cost-annotated code are included.",
        )
        cost_rows = []
        for mode in MODES:
            agg = aggregates[mode]
            if not agg["has_cost_data"]:
                continue
            cost_rows.append({
                "Mode": f"Mode {mode}",
                "Runs": agg["runs"],
                "Groq est. (USD)": f"{agg['groq_estimated_cost']:.6f}",
                "Jev est. (USD)": f"{agg['jev_estimated_cost']:.6f}",
                "Total est. (USD)": f"{agg['total_estimated_cost']:.6f}",
                "Avg/task (USD)": render_na(agg["avg_cost_per_task"], "{:.6f}"),
            })
        if cost_rows:
            show_table(pd.DataFrame(cost_rows))
            render_cost_disclaimer()
    else:
        render_note(
            "<b>No cost data yet.</b> Every stored row predates cost tracking, "
            "so cost is shown as unavailable rather than $0.00. A fresh mocked "
            "run produces cost-annotated rows. See Cost Analysis.", "warn",
        )

    render_data_source_banner(records)


# ═══════════════════════════════════════════════════════════════
# Page: Experiment Comparison
# ═══════════════════════════════════════════════════════════════

def render_experiment_comparison(records: list[dict]) -> None:
    render_page_header(
        "Experiment comparison",
        "Modes A, B and C on the same 10-task dataset with the same "
        "deterministic verification. Use the filters to keep mocked and live runs apart.",
    )

    # Filters
    with st.container(border=True):
        col1, col2, col3 = st.columns(3)
        with col1:
            mode_filter = st.radio(
                "Mode", ["All", "A", "B", "C"], index=0, horizontal=True,
                help="Filter benchmark results by execution mode.",
            )
        with col2:
            exec_type = st.radio(
                "Execution type", ["All", "Mocked", "Live"], index=0, horizontal=True,
                help="Filter by execution type (mocked or live).",
            )
        with col3:
            dataset_filter = st.selectbox(
                "Dataset",
                ["All", "Historical mocked", "Post-Phase 11 mocked"],
                index=0,
                help="Separate the historical benchmark rows from the fresh "
                     "post-Phase 11 cost-annotated rows. Live rows are "
                     "selected via Execution type.",
            )

    def _dataset_match(record):
        is_fresh = record.get("dataset") == "post_phase11"
        if dataset_filter == "Historical mocked":
            return not is_fresh
        if dataset_filter == "Post-Phase 11 mocked":
            return is_fresh
        return True

    filtered = records
    if mode_filter != "All":
        filtered = [r for r in filtered if r.get("mode") == mode_filter]
    if exec_type != "All":
        filtered = [
            r for r in filtered
            if str(r.get("execution_type", "")).lower() == exec_type.lower()
        ]
    filtered = [r for r in filtered if _dataset_match(r)]

    if not filtered:
        render_empty("Nothing matches these filters", "Set a filter back to All to see runs again.")
        return

    render_data_source_banner(filtered)

    aggregates = compute_mode_aggregates(filtered)

    tab_success, tab_latency, tab_tokens, tab_esc, tab_cost = st.tabs(
        ["Success", "Latency", "Tokens", "Escalations", "Cost"]
    )

    # Success rates
    with tab_success:
        success_rows = []
        for mode in MODES:
            agg = aggregates[mode]
            if agg["runs"] == 0:
                continue
            success_rows.append({
                "Mode": f"Mode {mode}",
                "Verified success rate (%)": (
                    agg["verified_success_rate"] * 100
                    if agg["verified_success_rate"] is not None else None
                ),
                "Agent-reported rate (%)": (
                    agg["agent_reported_success_rate"] * 100
                    if agg["agent_reported_success_rate"] is not None else None
                ),
                "Verified / total": f"{agg['verified_successes']}/{agg['runs']}",
            })
        if success_rows:
            left, right = st.columns([3, 2])
            with left:
                fig = px.bar(
                    success_rows, x="Mode",
                    y=["Verified success rate (%)", "Agent-reported rate (%)"],
                    color_discrete_sequence=[NAVY, "#b8c2cf"],
                    labels={"value": "Rate (%)", "variable": "Metric"},
                    text_auto=".0f", barmode="group",
                )
                configure_plotly_chart(fig, "Verified vs agent-reported success (%)")
                show_chart(fig)
            with right:
                render_section_header("Success rate")
                show_table(
                    pd.DataFrame(success_rows).round(1),
                    column_config={
                        "Verified success rate (%)": st.column_config.ProgressColumn(
                            "Verified (%)", min_value=0, max_value=100, format="%.1f"),
                        "Agent-reported rate (%)": st.column_config.ProgressColumn(
                            "Agent-reported (%)", min_value=0, max_value=100, format="%.1f"),
                    },
                )
            render_note(
                "<b>Verified</b> means an independent check confirmed the outcome. "
                "<b>Agent-reported</b> is what the agent claimed about itself."
            )

    # Latency
    with tab_latency:
        latency_rows = []
        for mode in MODES:
            agg = aggregates[mode]
            if agg["latency_mean"] is None:
                continue
            latency_rows.append({
                "Mode": f"Mode {mode}",
                "Mean (s)": agg["latency_mean"],
                "Median (s)": agg["latency_median"],
                "Min (s)": agg["latency_min"],
                "Max (s)": agg["latency_max"],
            })
        if latency_rows:
            left, right = st.columns([3, 2])
            with left:
                fig = px.bar(
                    latency_rows, x="Mode", y="Mean (s)",
                    color="Mode", color_discrete_map=C_COLORS,
                    labels={"Mean (s)": "Mean latency (s)"},
                    text_auto=".4f",
                )
                configure_plotly_chart(fig, "Mean total latency by mode (seconds)")
                fig.update_traces(showlegend=False)
                show_chart(fig)
            with right:
                render_section_header("Latency")
                show_table(pd.DataFrame(latency_rows).round(4))
        else:
            st.info("No latency values recorded for the selected filters.")

    # Token consumption
    with tab_tokens:
        token_rows = []
        for mode in MODES:
            agg = aggregates[mode]
            if agg["combined_tokens_mean"] is None:
                continue
            token_rows.append({
                "Mode": f"Mode {mode}",
                "Groq tokens/run": agg["llm_tokens_mean"],
                "Jev tokens/run": agg["jev_tokens_mean"],
                "Combined/run": agg["combined_tokens_mean"],
            })
        if token_rows:
            left, right = st.columns([3, 2])
            with left:
                fig = px.bar(
                    token_rows, x="Mode",
                    y=["Groq tokens/run", "Jev tokens/run"],
                    color_discrete_sequence=[PROVIDER_COLORS["Groq"], PROVIDER_COLORS["Jev"]],
                    labels={"value": "Tokens per run", "variable": "Provider"},
                    text_auto=".0f",
                )
                configure_plotly_chart(fig, "Tokens per run, by provider")
                show_chart(fig)
            with right:
                render_section_header("Token consumption")
                show_table(pd.DataFrame(token_rows).round(1))
        else:
            st.info("No token counts recorded for the selected filters.")

    # Tool usage and escalations
    with tab_esc:
        tool_rows = []
        for mode in MODES:
            agg = aggregates[mode]
            if agg["runs"] == 0:
                continue
            tool_rows.append({
                "Mode": f"Mode {mode}",
                "Runs": agg["runs"],
                "Escalations": agg["escalation_count"],
                "Tool-selection esc.": agg["tool_selection_escalations"],
                "Completion esc.": agg["completion_escalations"],
                "Esc. succeeded": agg["escalation_succeeded"],
            })
        esc_rows = [
            {"Mode": f"Mode {mode}",
             "Escalation frequency": aggregates[mode]["escalation_count"] / aggregates[mode]["runs"] * 100}
            for mode in MODES if aggregates[mode]["runs"] > 0
        ]
        if esc_rows:
            left, right = st.columns([3, 2])
            with left:
                fig = px.bar(
                    esc_rows, x="Mode", y="Escalation frequency",
                    color="Mode", color_discrete_map=C_COLORS,
                    labels={"Escalation frequency": "Escalations per run (%)"},
                    text_auto=".1f",
                )
                configure_plotly_chart(fig, "Escalation frequency by mode (% of runs)")
                fig.update_traces(showlegend=False)
                show_chart(fig)
            with right:
                render_section_header("Tool usage and escalations")
                show_table(pd.DataFrame(tool_rows))

    # Economic cost comparison
    with tab_cost:
        cost_rows = [
            {"Mode": f"Mode {mode}", **{
                "Groq est. (USD)": aggregates[mode]["groq_estimated_cost"],
                "Jev est. (USD)": aggregates[mode]["jev_estimated_cost"],
                "Total est. (USD)": aggregates[mode]["total_estimated_cost"],
                "Avg/task (USD)": aggregates[mode]["avg_cost_per_task"],
            }}
            for mode in MODES if aggregates[mode]["has_cost_data"]
        ]
        if cost_rows:
            show_table(pd.DataFrame(cost_rows).round(6))
            render_cost_disclaimer()
        else:
            render_note(
                "<b>No cost fields in the filtered records.</b> Historical rows "
                "predate Phase 11 cost tracking; new mocked runs produce "
                "cost-annotated rows.", "warn",
            )


# ═══════════════════════════════════════════════════════════════
# Page: Cost Analysis
# ═══════════════════════════════════════════════════════════════

def render_cost_analysis(records: list[dict]) -> None:
    render_page_header(
        "Cost analysis",
        "Estimated equivalent cost from recorded tokens, using the reference pricing "
        "in config/pricing.py. It is not actual billing.",
    )

    pr_cols = st.columns(3)
    with pr_cols[0]:
        st.markdown(kpi_html("Pricing version", "2026-11-16-v1", "config/pricing.py"),
                    unsafe_allow_html=True)
    with pr_cols[1]:
        st.markdown(kpi_html("Groq GPT-OSS 120B", "$0.15 / $0.60", "per 1M input / output tokens"),
                    unsafe_allow_html=True)
    with pr_cols[2]:
        st.markdown(kpi_html("Jev 1.14.0", "$0.042 / $0.00", "per 1M input / output tokens"),
                    unsafe_allow_html=True)

    costs = get_cost_data(records)
    cost_modes = [m for m in MODES if costs[m]["has_cost_data"]]

    if not cost_modes:
        render_note(
            "<b>No cost fields in the filtered records.</b> Every stored benchmark "
            "row predates Phase 11 cost tracking, so historical cost data is "
            "unavailable rather than zero.", "warn",
        )
        # Show what a fresh mocked run would produce (computed, not fabricated)
        render_fresh_run_cost_preview()
        return

    render_section_header("Per-mode cost summary")
    rows = []
    for mode in cost_modes:
        c = costs[mode]
        rows.append({
            "Mode": f"Mode {mode}",
            "Runs": c["runs"],
            "Groq est. (USD)": round(c["groq_estimated"], 6),
            "Jev est. (USD)": round(c["jev_estimated"], 6),
            "Total est. (USD)": round(c["total_estimated"], 6),
            "Groq actual (USD)": render_na(c["groq_actual"], "{:.6f}"),
            "Jev actual (USD)": render_na(c["jev_actual"], "{:.6f}"),
            "Total actual (USD)": render_na(c["total_actual"], "{:.6f}"),
            "Avg/task (USD)": round(c["total_estimated"] / c["runs"], 6) if c["runs"] else None,
            "Pricing version": c["pricing_version"] or "N/A",
            "Usage method": ", ".join(sorted(c["usage_methods"])) or "N/A",
        })
    show_table(pd.DataFrame(rows))
    render_cost_disclaimer()

    left, right = st.columns(2)
    with left:
        render_section_header("Who the cost comes from")
        share_rows = []
        for mode in cost_modes:
            c = costs[mode]
            if c["total_estimated"] > 0:
                share_rows.append({
                    "Mode": f"Mode {mode}",
                    "Groq share (%)": c["groq_estimated"] / c["total_estimated"] * 100,
                    "Jev share (%)": c["jev_estimated"] / c["total_estimated"] * 100,
                })
        if share_rows:
            fig = px.bar(
                share_rows, x="Mode",
                y=["Groq share (%)", "Jev share (%)"],
                color_discrete_sequence=[PROVIDER_COLORS["Groq"], PROVIDER_COLORS["Jev"]],
                labels={"value": "Share of estimated cost (%)", "variable": "Provider"},
                text_auto=".1f",
            )
            configure_plotly_chart(fig, "Estimated cost share by provider")
            show_chart(fig)
    with right:
        render_section_header("Cost per task")
        per_task_rows = []
        for mode in cost_modes:
            c = costs[mode]
            if c["runs"]:
                per_task_rows.append({
                    "Mode": f"Mode {mode}",
                    "Avg cost/task (USD)": c["total_estimated"] / c["runs"],
                    "Runs": c["runs"],
                })
        if per_task_rows:
            fig = px.bar(
                per_task_rows, x="Mode", y="Avg cost/task (USD)",
                color="Mode", color_discrete_map=C_COLORS,
                text_auto=".6f",
            )
            configure_plotly_chart(fig, "Average estimated cost per task (USD)")
            fig.update_traces(showlegend=False)
            show_chart(fig)

    render_section_header("Actual expenditure")
    st.markdown(
        "- **Groq actual:** $0 for mocked runs by construction (free-tier "
        "assumption in the synthetic clients). Live runs record actual "
        "billing only where the provider exposes it.\n"
        "- **Jev actual:** unavailable. The applicable billing route has "
        "not been established, and the implementation does not invent one."
    )


def render_fresh_run_cost_preview() -> None:
    """Show cost figures computed from a fresh mocked run, clearly labelled."""
    with st.expander("What a fresh mocked run would record", expanded=True):
        st.markdown(
            "A new mocked run through the current code produces cost-annotated "
            "rows. The figures below are computed live from the recorded token "
            "counts of `experiments/demo_mocked/` using the Phase 11 pricing "
            "config. They are **estimated equivalent cost**, not billing."
        )
        demo = _load_demo_mocked()
        if not demo:
            st.info("No `demo_mocked/` dataset available.")
            return
        # Recompute from tokens exactly as economic_metrics.py does
        pricing = get_pricing_config()
        groq_p = pricing.get_pricing_for_provider("groq")
        jev_p = pricing.get_pricing_for_provider("jev")
        rows = []
        for mode in MODES:
            sub = [r for r in demo if r["mode"] == mode]
            if not sub:
                continue
            gi = sum(int(r["llm_input_tokens"] or 0) for r in sub)
            go_ = sum(int(r["llm_output_tokens"] or 0) for r in sub)
            ji = sum(int(r["jev_input_tokens"] or 0) for r in sub)
            jo = sum(int(r["jev_output_tokens"] or 0) for r in sub)
            groq_cost = groq_p.calculate_cost(gi, go_)
            jev_cost = jev_p.calculate_cost(ji, jo)
            rows.append({
                "Mode": f"Mode {mode}",
                "Groq input tokens": gi,
                "Groq output tokens": go_,
                "Jev input tokens": ji or None,
                "Jev output tokens": jo or None,
                "Groq est. (USD)": round(groq_cost, 6),
                "Jev est. (USD)": round(jev_cost, 6),
                "Total est. (USD)": round(groq_cost + jev_cost, 6),
            })
        if rows:
            show_table(pd.DataFrame(rows))


# ═══════════════════════════════════════════════════════════════
# Page: Performance Analysis
# ═══════════════════════════════════════════════════════════════

def render_performance_analysis(records: list[dict]) -> None:
    render_page_header(
        "Performance analysis",
        "How latency and token use are spread across runs, and how each mode "
        "behaves per task. Mocked and live records are shown separately.",
    )

    mocked = [r for r in records if str(r.get("execution_type")).lower() == "mocked"]
    live = [r for r in records if str(r.get("execution_type")).lower() == "live"]

    if mocked:
        left, right = st.columns(2)
        with left:
            render_section_header("Latency distribution", "Mocked runs, one dot per run.")
            lat_df = pd.DataFrame([
                {"Mode": f"Mode {r['mode']}", "Total latency (s)": float(r["total_latency_seconds"])}
                for r in mocked if _safe_float(r.get("total_latency_seconds")) is not None
            ])
            if not lat_df.empty:
                fig = px.box(
                    lat_df, x="Mode", y="Total latency (s)", color="Mode",
                    color_discrete_map={f"Mode {m}": c for m, c in C_COLORS.items()},
                    points="all",
                )
                configure_plotly_chart(fig, "Latency by mode (mocked)")
                fig.update_traces(showlegend=False)
                show_chart(fig)
        with right:
            render_section_header("Token distribution", "Mocked runs. Provider buckets are never merged.")
            token_choice = st.radio(
                "Token metric", ["Combined", "Groq (LLM)", "Jev"],
                horizontal=True, key="perf_token_metric",
                help="Combined is the only summed figure; provider buckets are never merged.",
            )
            key_map = {"Combined": "combined_tokens", "Groq (LLM)": "llm_total_tokens", "Jev": "jev_total_tokens"}
            tok_df = pd.DataFrame([
                {"Mode": f"Mode {r['mode']}", "Tokens": float(r[key_map[token_choice]] or 0)}
                for r in mocked
            ])
            fig = px.box(
                tok_df, x="Mode", y="Tokens", color="Mode",
                color_discrete_map={f"Mode {m}": c for m, c in C_COLORS.items()},
                points="all",
            )
            configure_plotly_chart(fig, f"Tokens by mode ({token_choice})")
            fig.update_traces(showlegend=False)
            show_chart(fig)

        render_section_header("Iterations and tool calls", "Averages across mocked runs.")
        iter_rows = []
        for mode in MODES:
            sub = [r for r in mocked if r["mode"] == mode]
            if not sub:
                continue
            iters = [_safe_int(r.get("iterations")) or 0 for r in sub]
            calls = [_safe_int(r.get("tool_calls")) or 0 for r in sub]
            iter_rows.append({
                "Mode": f"Mode {mode}",
                "Mean iterations": sum(iters) / len(iters),
                "Mean tool calls": sum(calls) / len(calls),
                "Tool failures": sum(_safe_int(r.get("tool_execution_failures")) or 0 for r in sub),
            })
        if iter_rows:
            show_table(pd.DataFrame(iter_rows).round(2))

        # Per-task table
        render_section_header("Per-task results", "First 50 mocked records.")
        task_rows = []
        for r in mocked[:50]:
            verification = r.get("verification", {})
            task_rows.append({
                "Mode": r.get("mode"),
                "Task": r.get("task_id"),
                "Outcome": verification.get("outcome") if isinstance(verification, dict) else "N/A",
                "Agent reported": r.get("agent_reported_success"),
                "Iterations": r.get("iterations"),
                "Termination": r.get("termination_reason"),
            })
        if task_rows:
            show_table(pd.DataFrame(task_rows))
    else:
        st.info("No mocked records in the current data.")

    if live:
        render_section_header("Live records")
        live_rows = []
        for r in live:
            live_rows.append({
                "Mode": r.get("mode"),
                "Task": r.get("task", r.get("task_id")),
                "Success": r.get("success"),
                "Combined tokens": r.get("combined_tokens"),
                "Total latency (s)": r.get("total_latency_seconds"),
                "Termination": r.get("termination_reason"),
            })
        show_table(pd.DataFrame(live_rows))
        st.caption(
            "Live records carry real provider-reported usage. Only one live "
            "run exists in the repository; no comparison is possible."
        )


# ═══════════════════════════════════════════════════════════════
# Page: Run Experiment (Agent Playground)
# ═══════════════════════════════════════════════════════════════

def _pick_example_task() -> None:
    choice = st.session_state.get("example_task")
    if choice and choice != "Write my own":
        st.session_state.playground_task = choice


def render_run_experiment() -> None:
    render_page_header(
        "Run experiment",
        "Run one task in any mode. Mocked execution is the safe default; "
        "live execution makes real API calls and only starts when you press the button.",
    )

    with st.container(border=True):
        st.selectbox(
            "Start from an example task",
            ["Write my own"] + TASK_OPTIONS,
            key="example_task",
            on_change=_pick_example_task,
        )
        task = st.text_area(
            "Task",
            value=st.session_state.get("playground_task", TASK_OPTIONS[0]),
            height=100,
            help="Enter a customer-support task for the agent to execute.",
        )
        col1, col2, col3 = st.columns([1, 1, 2])
        with col1:
            mode = st.selectbox(
                "Mode", MODES,
                index=MODES.index(st.session_state.get("playground_mode", "A")),
                format_func=lambda m: f"{m}: {MODE_NAMES[m]}",
                help="A: LLM-only, B: LLM + Jev hybrid, C: Hybrid with escalation",
            )
        with col2:
            max_iterations = st.number_input(
                "Max iterations", min_value=1, max_value=10, value=5, step=1,
                help="Maximum number of control-loop iterations.",
            )
        with col3:
            execution_type = st.radio(
                "Execution type",
                ["Mocked (safe, offline)", "Live API (opt-in)"],
                index=0, horizontal=True,
                help="Mocked uses deterministic fake clients. Live uses real "
                     "Groq/Jev APIs and requires valid API keys.",
            )
    st.session_state.playground_mode = mode
    st.session_state.playground_task = task

    is_live = "Live" in execution_type
    if is_live:
        render_note(
            "<b>Live mode calls the real Groq and Jev APIs</b> and incurs real "
            "token cost. For a budgeted campaign use "
            "<code>scripts/run_benchmark.py --live --max-live-runs N --yes</code>.",
            "warn",
        )

    if st.button("Execute task", type="primary", width="stretch"):
        if not task.strip():
            st.error("Enter a task before executing.")
            return
        with st.spinner("Executing agent..."):
            try:
                if is_live:
                    result = _run_live_agent(task.strip(), mode, int(max_iterations))
                else:
                    result = _run_mocked_agent(task.strip(), mode, int(max_iterations))
                st.session_state.execution_result = result
            except Exception as exc:  # noqa: BLE001 — surface, never crash
                st.session_state.execution_result = {
                    "task": task.strip(),
                    "final_response": f"Error: {exc}",
                    "success": False,
                    "iterations": 0,
                    "tool_calls": [],
                    "decision_history": [],
                    "llm_input_tokens": 0, "llm_output_tokens": 0,
                    "llm_total_tokens": 0, "llm_latency_seconds": 0.0,
                    "jev_input_tokens": 0, "jev_output_tokens": 0,
                    "jev_total_tokens": 0, "jev_latency_seconds": 0.0,
                    "tool_latency_seconds": 0.0, "total_latency_seconds": 0.0,
                    "termination_reason": "execution_error",
                    "mode": mode,
                    "execution_type": "live" if is_live else "mocked",
                    "task_specification": {},
                }
                st.error(f"Execution failed: {exc}")

    if st.session_state.get("execution_result"):
        _render_execution_result(st.session_state.execution_result)


def _provider_card(title: str, color: str, lines: list[tuple[str, str]]) -> str:
    rows = "".join(f"<div><span>{k}</span><span>{v}</span></div>" for k, v in lines)
    return _html(f'<div class="prov" style="--pc:{color}"><b>{title}</b>{rows}</div>')


def _render_execution_result(result: dict) -> None:
    """Render one execution outcome with metrics and decision trace."""
    mode = result.get("mode", "A")
    exec_type = result.get("execution_type", "mocked")

    ok = bool(result.get("success"))
    verdict = "Agent reported success" if ok else "Agent did not report success"
    st.markdown(_html(
        f'<div class="verdict {"ok" if ok else "bad"}"><b>{verdict}</b>'
        f'<span>This is the agent\'s own claim, not an independent verification.</span></div>'
    ), unsafe_allow_html=True)
    render_section_header("Agent response")
    final_response = result.get("final_response", "")
    if final_response and "Error:" in final_response:
        st.error(final_response)
    elif final_response:
        st.success(final_response)
    else:
        st.info("No response generated.")

    chip_class = "live" if exec_type == "live" else "mocked"
    st.markdown(
        _html(
            f'<span class="chip" style="background:{C_COLORS.get(mode, "#8a8a8a")};color:#fff">'
            f'Mode {mode}: {MODE_NAMES.get(mode, "")}</span> '
            f'<span class="chip {chip_class}">{exec_type}</span> '
            f'<span class="chip">Ended: {escape(str(result.get("termination_reason", "—")))}</span>'
        ),
        unsafe_allow_html=True,
    )

    # Metric cards
    st.write("")
    c1, c2, c3, c4 = st.columns(4)
    combined = (result.get("llm_total_tokens", 0) or 0) + (result.get("jev_total_tokens", 0) or 0)
    with c1:
        st.markdown(kpi_html("Iterations", str(result.get("iterations", 0))), unsafe_allow_html=True)
    with c2:
        st.markdown(kpi_html("Tool calls", str(len(result.get("tool_calls", [])))), unsafe_allow_html=True)
    with c3:
        st.markdown(kpi_html("Combined tokens", str(combined)), unsafe_allow_html=True)
    with c4:
        st.markdown(
            kpi_html("Total latency",
                     render_na(result.get("total_latency_seconds", 0.0), "{:.3f} s")),
            unsafe_allow_html=True,
        )

    # Provider-distinguishable token breakdown
    render_section_header("Provider usage")
    tok_cols = st.columns(3)
    jev_in = result.get("jev_input_tokens")
    with tok_cols[0]:
        st.markdown(_provider_card("Groq (LLM)", PROVIDER_COLORS["Groq"], [
            ("Input tokens", str(result.get("llm_input_tokens", 0))),
            ("Output tokens", str(result.get("llm_output_tokens", 0))),
            ("Total tokens", str(result.get("llm_total_tokens", 0))),
        ]), unsafe_allow_html=True)
    with tok_cols[1]:
        st.markdown(_provider_card("Jev", PROVIDER_COLORS["Jev"], [
            ("Input tokens", str(jev_in if jev_in is not None else "N/A")),
            ("Output tokens", str(result.get("jev_output_tokens", 0))),
            ("Total tokens", str(result.get("jev_total_tokens", 0))),
        ]), unsafe_allow_html=True)
    with tok_cols[2]:
        st.markdown(_provider_card("Latency", "#8a8a8a", [
            ("LLM", f"{result.get('llm_latency_seconds', 0):.3f} s"),
            ("Jev", f"{result.get('jev_latency_seconds', 0):.3f} s"),
            ("Tools", f"{result.get('tool_latency_seconds', 0):.4f} s"),
        ]), unsafe_allow_html=True)

    # Decision history
    st.write("")
    with st.expander("Decision history (Jev decisions)", expanded=False):
        history = result.get("decision_history", [])
        if history:
            rows = []
            for entry in history:
                rows.append({
                    "Iteration": entry.get("iteration", "?"),
                    "Selected tool": entry.get("selected_tool", "?"),
                    "Escalated": "Yes" if entry.get("escalated") else "No",
                    "Tool confidence": render_na(entry.get("tool_confidence"), "{:.2f}"),
                    "Completion prob": render_na(entry.get("completion_probability"), "{:.2f}"),
                    "Loop prob": render_na(entry.get("loop_probability"), "{:.2f}"),
                    "Progress": entry.get("progress_score", "?"),
                    "Groq recommendation": entry.get("groq_recommendation", "—"),
                    "Final decision": entry.get("final_decision", "—"),
                    "Esc. succeeded": (
                        "Yes" if entry.get("escalation_succeeded") else
                        ("No" if entry.get("escalation_succeeded") is False else "—")
                    ),
                })
            show_table(pd.DataFrame(rows))
        else:
            st.info("No decision history available (Mode A has no Jev decisions).")

    # Tool execution results
    render_section_header("Tool execution results")
    tool_calls = result.get("tool_calls", [])
    if tool_calls:
        rows = []
        for call in tool_calls:
            res = call.get("result", {})
            rows.append({
                "Iteration": call.get("iteration", "?"),
                "Tool": call.get("tool_name", "?"),
                "Arguments": json.dumps(call.get("arguments", {}), ensure_ascii=False),
                "Status": call.get("execution_status", "?"),
                "Latency (s)": call.get("latency_seconds", "?"),
                "Result summary": _summarize_tool_result(res),
            })
        show_table(pd.DataFrame(rows))
    else:
        st.info("No tool calls were executed for this task.")

    with st.expander("Raw execution record (JSON)", expanded=False):
        st.json(result)


def _summarize_tool_result(result: Any) -> str:
    """Create a safe, readable summary of a tool result."""
    if not isinstance(result, dict):
        return str(result)[:200]
    if "error" in result:
        return f"Error: {result['error']}"
    if "status" in result and "message" in result:
        return (
            f"{result.get('service', '?')}: {result.get('status', '?')} — "
            f"{result.get('message', '?')[:80]}"
        )
    if "ticket_id" in result:
        return f"Ticket {result.get('ticket_id')} created (priority: {result.get('priority', '?')})"
    if "results" in result:
        return f"{result.get('result_count', 0)} knowledge-base results"
    return json.dumps(result, ensure_ascii=False)[:200]


def _infer_expected_tools(task: str) -> list[str]:
    """Infer which registered tools a free-text task needs.

    Uses simple keyword matching over the task text. This is only used
    to script the mocked clients; it never affects live execution.
    """
    lowered = task.lower()
    tools = []
    if any(word in lowered for word in ("status", "working", "down", "outage", "degraded", "available")):
        tools.append("check_service_status")
    if any(word in lowered for word in ("reset", "password", "troubleshoot", "troubleshooting", "how do i", "article", "steps", "faq", "guide", "slow", "dropping")):
        tools.append("search_knowledge_base")
    if any(word in lowered for word in ("ticket", "create", "raise", "open", "file", "submit", "log a")):
        tools.append("create_support_ticket")
    if not tools:
        tools.append("search_knowledge_base")
    return tools


def _run_mocked_agent(task: str, mode: str, max_iterations: int) -> dict:
    """Run an agent with deterministic fake clients (safe, offline).

    Reuses the benchmark's FakeLLMClient/FakeJevClient and scripted
    responses so the playground produces real execution records without
    contacting any live API.
    """
    from scripts.run_benchmark import (
        FakeLLMClient, FakeJevClient,
        _baseline_responses, _hybrid_responses, _jev_sequence,
    )

    benchmark_task = {
        "id": "playground_task",
        "description": task,
        "expected_outcome": "The requested information was retrieved.",
        "expected_tools": _infer_expected_tools(task),
    }
    registry = build_default_registry()

    if mode == "A":
        agent = BaselineAgent(
            llm_client=FakeLLMClient(_baseline_responses(benchmark_task)),
            registry=registry,
            max_iterations=max_iterations,
        )
        try:
            result = agent.run(task)
        finally:
            agent.close()
        return {
            "task": task,
            "final_response": result.final_response,
            "success": result.success,
            "iterations": result.iterations,
            "tool_calls": result.tool_calls,
            "decision_history": [],
            "llm_input_tokens": result.llm_input_tokens,
            "llm_output_tokens": result.llm_output_tokens,
            "llm_total_tokens": result.llm_total_tokens,
            "llm_latency_seconds": result.llm_latency_seconds,
            "jev_input_tokens": 0, "jev_output_tokens": 0,
            "jev_total_tokens": 0, "jev_latency_seconds": 0.0,
            "tool_latency_seconds": result.tool_latency_seconds,
            "total_latency_seconds": result.total_latency_seconds,
            "termination_reason": result.termination_reason,
            "mode": "A",
            "execution_type": "mocked",
            "task_specification": {},
        }

    agent = HybridAgent(
        llm_client=FakeLLMClient(_hybrid_responses(benchmark_task)),
        jev_client=FakeJevClient(_jev_sequence(benchmark_task)),
        registry=registry,
        max_iterations=max_iterations,
        enable_escalation=(mode == "C"),
    )
    try:
        result = agent.run(task)
    finally:
        agent.close()
    return {
        "task": task,
        "final_response": result.final_response,
        "success": result.success,
        "iterations": result.iterations,
        "tool_calls": result.tool_calls,
        "decision_history": result.decision_history,
        "llm_input_tokens": result.llm_input_tokens,
        "llm_output_tokens": result.llm_output_tokens,
        "llm_total_tokens": result.llm_total_tokens,
        "llm_latency_seconds": result.llm_latency_seconds,
        "jev_input_tokens": result.jev_input_tokens,
        "jev_output_tokens": result.jev_output_tokens,
        "jev_total_tokens": result.jev_total_tokens,
        "jev_latency_seconds": result.jev_latency_seconds,
        "tool_latency_seconds": result.tool_latency_seconds,
        "total_latency_seconds": result.total_latency_seconds,
        "termination_reason": result.termination_reason,
        "mode": mode,
        "execution_type": "mocked",
        "task_specification": result.task_specification,
    }


def _run_live_agent(task: str, mode: str, max_iterations: int) -> dict:
    """Run an agent against the real Groq/Jev APIs (opt-in only).

    Requires valid GROQ_API_KEY / TYPESAFE_API_KEY in .env. Errors are
    surfaced to the user without crashing the dashboard.
    """
    registry = build_default_registry()

    if mode == "A":
        agent = BaselineAgent(
            llm_client=GroqLLMClient(),
            registry=registry,
            max_iterations=max_iterations,
        )
        try:
            result = agent.run(task)
        finally:
            agent.close()
        return {
            "task": task,
            "final_response": result.final_response,
            "success": result.success,
            "iterations": result.iterations,
            "tool_calls": result.tool_calls,
            "decision_history": [],
            "llm_input_tokens": result.llm_input_tokens,
            "llm_output_tokens": result.llm_output_tokens,
            "llm_total_tokens": result.llm_total_tokens,
            "llm_latency_seconds": result.llm_latency_seconds,
            "jev_input_tokens": 0, "jev_output_tokens": 0,
            "jev_total_tokens": 0, "jev_latency_seconds": 0.0,
            "tool_latency_seconds": result.tool_latency_seconds,
            "total_latency_seconds": result.total_latency_seconds,
            "termination_reason": result.termination_reason,
            "mode": "A",
            "execution_type": "live",
            "task_specification": {},
        }

    agent = HybridAgent(
        llm_client=GroqLLMClient(),
        jev_client=JevClient(),
        registry=registry,
        max_iterations=max_iterations,
        enable_escalation=(mode == "C"),
    )
    try:
        result = agent.run(task)
    finally:
        agent.close()
    return {
        "task": task,
        "final_response": result.final_response,
        "success": result.success,
        "iterations": result.iterations,
        "tool_calls": result.tool_calls,
        "decision_history": result.decision_history,
        "llm_input_tokens": result.llm_input_tokens,
        "llm_output_tokens": result.llm_output_tokens,
        "llm_total_tokens": result.llm_total_tokens,
        "llm_latency_seconds": result.llm_latency_seconds,
        "jev_input_tokens": result.jev_input_tokens,
        "jev_output_tokens": result.jev_output_tokens,
        "jev_total_tokens": result.jev_total_tokens,
        "jev_latency_seconds": result.jev_latency_seconds,
        "tool_latency_seconds": result.tool_latency_seconds,
        "total_latency_seconds": result.total_latency_seconds,
        "termination_reason": result.termination_reason,
        "mode": mode,
        "execution_type": "live",
        "task_specification": result.task_specification,
    }


# ═══════════════════════════════════════════════════════════════
# Page: Experiment History
# ═══════════════════════════════════════════════════════════════

def render_experiment_history() -> None:
    render_page_header(
        "Experiment history",
        "Append-only recorded experiments. Original benchmark records are "
        "never modified to make the display look cleaner.",
    )

    records = load_benchmark_data()
    live_records = load_live_runs()

    # Source selector
    source = st.radio(
        "Record source",
        [
            "Benchmark results (benchmark_results.*)",
            "Live runs (results.csv + benchmark live rows)",
        ],
        horizontal=True,
        help="Benchmark results are the main dataset (historical mocked plus "
             "any live rows the canonical logger appended); the live source "
             "adds the legacy Phase 5/6 live Mode B run.",
    )

    if source.startswith("Live"):
        if not live_records:
            st.info("No live run recorded yet. Run a task in live mode from Run Experiment.")
            return
        render_note(
            f"<b>{len(live_records)} live run(s) recorded.</b> Canonical live rows "
            "carry Phase 11 cost fields. The legacy <code>results.csv</code> row is "
            "pre-Phase 11 and shows cost fields as N/A (unavailable, not $0)."
        )
        rows = []
        for r in live_records:
            rows.append({
                "Timestamp": r.get("timestamp"),
                "Mode": r.get("mode"),
                "Task": r.get("task_id") or r.get("task"),
                "Exec type": r.get("execution_type", "live"),
                "Dataset": r.get("dataset", "canonical_live"),
                "Success": r.get("agent_reported_success") or r.get("success"),
                "Outcome": (
                    r.get("outcome")
                    if r.get("outcome")
                    else ("verified" if str(r.get("success")).lower()
                          in ("true", "1") else "unverifiable")
                ),
                "Termination": r.get("termination_reason"),
                "Iterations": r.get("iterations"),
                "Combined tokens": r.get("combined_tokens"),
                "Total latency (s)": r.get("total_latency_seconds"),
                "Usage method": r.get("usage_measurement_method"),
                "Pricing version": r.get("pricing_version"),
                "Groq est. cost": _safe_float(r.get("groq_estimated_cost")),
                "Total est. cost": _safe_float(r.get("total_estimated_cost")),
                "Groq actual": _safe_float(r.get("groq_actual_cost")),
                "Total actual": _safe_float(r.get("total_actual_cost")),
            })
        show_table(pd.DataFrame(rows))
        return

    # Benchmark history with filters
    col1, col2 = st.columns(2)
    with col1:
        mode_filter = st.selectbox("Mode", ["All", "A", "B", "C"], index=0)
    with col2:
        exec_filter = st.selectbox("Execution type", ["All", "mocked", "live"], index=0)

    filtered = records
    if mode_filter != "All":
        filtered = [r for r in filtered if r.get("mode") == mode_filter]
    if exec_filter != "All":
        filtered = [
            r for r in filtered
            if str(r.get("execution_type", "")).lower() == exec_filter.lower()
        ]

    st.caption(
        f"Showing {len(filtered)} of {len(records)} benchmark records "
        f"(experiments/benchmark_results.* historical + "
        f"experiments/post_phase11_mocked/ fresh)."
    )

    if not filtered:
        st.info("No records match the selected filters.")
        return

    # Distinguish historical vs newly generated
    render_note(
        "<b>Record origin:</b> rows without cost fields are historical "
        "(pre-Phase 11). Rows with cost fields were written by the current "
        "cost-annotated code."
    )

    rows = []
    for r in filtered[:100]:
        verification = r.get("verification", {})
        outcome = verification.get("outcome") if isinstance(verification, dict) else None
        has_cost = _safe_float(r.get("total_estimated_cost")) is not None
        rows.append({
            "Timestamp": r.get("timestamp", "")[:19],
            "Run ID": r.get("run_id", ""),
            "Mode": r.get("mode"),
            "Task": r.get("task_id"),
            "Dataset": r.get("dataset", "historical"),
            "Exec type": r.get("execution_type"),
            "Outcome": outcome or "N/A",
            "Agent reported": r.get("agent_reported_success"),
            "Iterations": r.get("iterations"),
            "Combined tokens": r.get("combined_tokens"),
            "Latency (s)": r.get("total_latency_seconds"),
            "Escalations": r.get("escalation_count"),
            "Cost data": "Yes" if has_cost else "No (historical)",
            "Usage method": r.get("usage_measurement_method"),
            "Pricing version": r.get("pricing_version"),
            "Total est. cost": _safe_float(r.get("total_estimated_cost")),
            "Total actual": _safe_float(r.get("total_actual_cost")),
            "Termination": r.get("termination_reason"),
        })
    show_table(pd.DataFrame(rows))
    st.caption("Showing the first 100 matching records. The underlying files are append-only.")


# ═══════════════════════════════════════════════════════════════
# Page: Architecture
# ═══════════════════════════════════════════════════════════════

ARCH_STEPS = {
    "A": [
        ("groq", "Read task", "plans the work"),
        ("groq", "Choose tool", "and write arguments"),
        ("tool", "Run tool", "safeguards apply"),
        ("groq", "Judge progress", "done? looping?"),
        ("groq", "Write answer", "final response"),
    ],
    "B": [
        ("groq", "Plan task", "breaks down work"),
        ("jev", "Select tool", "fast routing"),
        ("groq", "Write arguments", "for chosen tool"),
        ("tool", "Run tool", "safeguards apply"),
        ("jev", "Check progress", "done? looping?"),
        ("groq", "Write answer", "final response"),
    ],
    "C": [
        ("groq", "Plan task", "breaks down work"),
        ("jev", "Select tool", "fast routing"),
        ("groq", "Review", "only if Jev unsure"),
        ("groq", "Write arguments", "for chosen tool"),
        ("tool", "Run tool", "safeguards apply"),
        ("jev", "Check progress", "done? looping?"),
        ("groq", "Write answer", "final response"),
    ],
}


def _arch_svg(mode: str) -> str:
    """Swimlane diagram: which system acts at each step of a mode."""
    W, LABEL_W, LANE_H, TOP, NH = 1040, 140, 118, 14, 54
    H = TOP + LANE_H * 3 + 18
    lanes = [
        ("groq", "System Two", "Groq reasons", "#eff5fd", PROVIDER_COLORS["Groq"]),
        ("jev", "System One", "Jev controls", "#fff5ef", PROVIDER_COLORS["Jev"]),
        ("tool", "Environment", "Tools", "#f1f3f6", "#8a97a8"),
    ]
    lane_cy = {k: TOP + i * LANE_H + LANE_H / 2 for i, (k, *_r) in enumerate(lanes)}
    lane_color = {l[0]: l[4] for l in lanes}

    steps = ARCH_STEPS[mode]
    optional = {2} if mode == "C" else set()
    n = len(steps)
    step_w = (W - LABEL_W - 16) / n
    nw = min(126, step_w - 14)
    nodes = []
    for i, (lane, title, sub) in enumerate(steps):
        cx = LABEL_W + step_w * (i + 0.5)
        cy = lane_cy[lane]
        nodes.append(dict(lane=lane, title=title, sub=sub, cx=cx, cy=cy,
                          l=cx - nw / 2, r=cx + nw / 2, t=cy - NH / 2, b=cy + NH / 2))

    out = [f'<svg viewBox="0 0 {W} {H}" xmlns="http://www.w3.org/2000/svg" role="img" '
           f'aria-label="Mode {mode} task flow">',
           '<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" '
           'markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#8a97a8"/></marker></defs>']

    # lane bands and labels
    for i, (key, small, big, bg, color) in enumerate(lanes):
        y0 = TOP + i * LANE_H + 3
        cy = lane_cy[key]
        out.append(f'<rect x="0" y="{y0}" width="{W}" height="{LANE_H - 6}" rx="12" fill="{bg}"/>')
        out.append(f'<rect x="0" y="{y0}" width="5" height="{LANE_H - 6}" rx="2.5" fill="{color}"/>')
        out.append(f'<text x="20" y="{cy - 4}" font-size="11" fill="{MUTED}">{small}</text>')
        out.append(f'<text x="20" y="{cy + 14}" font-size="13.5" font-weight="700" fill="{INK}">{big}</text>')
    if mode == "A":
        out.append(f'<text x="{(LABEL_W + W) / 2}" y="{lane_cy["jev"] + 4}" text-anchor="middle" '
                   f'font-size="12.5" fill="#a7b0bc">Not used in Mode A</text>')

    def path(d, dashed=False):
        dash = ' stroke-dasharray="5 4"' if dashed else ""
        out.append(f'<path d="{d}" fill="none" stroke="#8a97a8" stroke-width="1.7" '
                   f'stroke-linejoin="round"{dash} marker-end="url(#arr)"/>')

    def pill(x, y, text, w, color=MUTED, border="#c9d2de"):
        out.append(f'<rect x="{x - w / 2}" y="{y - 10}" width="{w}" height="20" rx="10" fill="#ffffff" stroke="{border}"/>')
        out.append(f'<text x="{x}" y="{y + 4}" text-anchor="middle" font-size="10.5" font-weight="600" fill="{color}">{text}</text>')

    def chain(a, b):
        if abs(a["cy"] - b["cy"]) < 1:
            path(f'M{a["r"]},{a["cy"]} H{b["l"]}')
        else:
            xm = (a["r"] + b["l"]) / 2
            path(f'M{a["r"]},{a["cy"]} H{xm} V{b["cy"]} H{b["l"]}')

    special = {(1, 2), (2, 3)} if mode == "C" else set()
    for i in range(n - 1):
        if (i, i + 1) not in special:
            chain(nodes[i], nodes[i + 1])

    if mode == "C":
        n1, n2, n3 = nodes[1], nodes[2], nodes[3]
        path(f'M{n1["cx"]},{n1["t"]} V{n2["cy"]} H{n2["l"]}', dashed=True)
        path(f'M{n2["r"]},{n2["cy"]} H{n3["l"]}', dashed=True)
        path(f'M{n1["r"]},{n1["cy"]} H{n3["cx"]} V{n3["b"]}')
        pill((n1["r"] + n3["cx"]) / 2, n1["cy"], "confident: skip review", 140)

    # loop back to the tool-selection step
    loop_from = {"A": 3, "B": 4, "C": 5}[mode]
    loop_to = 1
    a, b = nodes[loop_from], nodes[loop_to]
    yb = a["b"] + 15
    path(f'M{a["cx"]},{a["b"]} V{yb} H{b["cx"]} V{b["b"] + 2}')
    pill((a["cx"] + b["cx"]) / 2, yb, "not done: repeat", 112)

    # evidence gate before the final answer (modes B and C)
    if mode in ("B", "C"):
        chk, fin = nodes[-2], nodes[-1]
        pill((chk["r"] + fin["l"]) / 2, (chk["cy"] + fin["cy"]) / 2, "evidence gate", 88,
             color="#0f6b4a", border="#1baf7a")

    # nodes
    for i, nd in enumerate(nodes):
        color = lane_color[nd["lane"]]
        dash = ' stroke-dasharray="5 4"' if i in optional else ""
        out.append(f'<rect x="{nd["l"]}" y="{nd["t"]}" width="{nw}" height="{NH}" rx="10" fill="#ffffff" '
                   f'stroke="{color}" stroke-width="1.8"{dash}/>')
        out.append(f'<circle cx="{nd["l"] + 2}" cy="{nd["t"] + 2}" r="10" fill="{color}"/>')
        out.append(f'<text x="{nd["l"] + 2}" y="{nd["t"] + 6}" text-anchor="middle" font-size="10.5" '
                   f'font-weight="700" fill="#ffffff">{i + 1}</text>')
        out.append(f'<text x="{nd["cx"]}" y="{nd["cy"] - 1}" text-anchor="middle" font-size="12.5" '
                   f'font-weight="700" fill="{INK}">{nd["title"]}</text>')
        out.append(f'<text x="{nd["cx"]}" y="{nd["cy"] + 15}" text-anchor="middle" font-size="10" '
                   f'fill="{MUTED}">{nd["sub"]}</text>')

    out.append("</svg>")
    return "".join(out)


def _arch_diagram_html(mode: str) -> str:
    return (
        '<!doctype html><html><head><meta charset="utf-8">'
        '<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700&display=swap" rel="stylesheet">'
        "<style>html,body{margin:0;background:transparent;font-family:Manrope,'Segoe UI',sans-serif;}"
        "svg{display:block;width:100%;height:auto;}</style></head><body>"
        + _arch_svg(mode) + "</body></html>"
    )


def _price_per_million(provider: str) -> tuple[Optional[float], Optional[float]]:
    """Input / output USD price per 1M tokens, read from the pricing config."""
    try:
        pricing = get_pricing_config().get_pricing_for_provider(provider)
        return (float(pricing.calculate_cost(1_000_000, 0)),
                float(pricing.calculate_cost(0, 1_000_000)))
    except Exception:  # noqa: BLE001 — pricing is presentation only
        return None, None


def render_price_bars() -> None:
    g_in, g_out = _price_per_million("groq")
    j_in, j_out = _price_per_million("jev")
    vals = [v for v in (g_in, g_out, j_in, j_out) if v is not None]
    if not vals:
        render_note("Pricing could not be read from <code>config/pricing.py</code>, so the "
                    "price comparison is unavailable.", "warn")
        return
    top = max(vals) or 1.0

    def row(name: str, value: Optional[float], color: str) -> str:
        width = 0 if value is None else value / top * 100
        label = "N/A" if value is None else f"${value:.3f}"
        return (f'<div class="bar-row" style="--bc:{color}"><span>{name}</span>'
                f'<span class="track"><span class="fill" style="width:{width:.1f}%"></span></span>'
                f'<span class="val">{label}</span></div>')

    st.markdown(_html(
        '<div class="bars"><h4>Reference price per 1M tokens</h4>'
        '<div class="bar-group">Input tokens</div>'
        + row("Groq", g_in, PROVIDER_COLORS["Groq"]) + row("Jev", j_in, PROVIDER_COLORS["Jev"])
        + '<div class="bar-group">Output tokens</div>'
        + row("Groq", g_out, PROVIDER_COLORS["Groq"]) + row("Jev", j_out, PROVIDER_COLORS["Jev"])
        + "</div>"
    ), unsafe_allow_html=True)
    st.caption("Estimated equivalent pricing from config/pricing.py, not actual billing.")


def _who(kind: str) -> str:
    labels = {"groq": "Groq", "jev": "Jev", "adv": "Groq, advisory", "none": "Not used"}
    return f'<span class="who {kind}">{labels[kind]}</span>'


def render_responsibility_matrix() -> None:
    rows = [
        ("Planning", ("groq", "groq", "groq")),
        ("Tool selection", ("groq", "jev", "jev")),
        ("Tool arguments", ("groq", "groq", "groq")),
        ("Completion detection", ("groq", "jev", "jev")),
        ("Loop detection", ("groq", "jev", "jev")),
        ("Reviewing uncertain calls", ("none", "none", "adv")),
        ("Final response", ("groq", "groq", "groq")),
    ]
    head = "".join(
        f'<th><span class="th-badge" style="--mc:{C_COLORS[m]}">{m}</span>{MODE_NAMES[m]}</th>'
        for m in MODES
    )
    body = "".join(
        f"<tr><td>{name}</td>" + "".join(f"<td>{_who(k)}</td>" for k in kinds) + "</tr>"
        for name, kinds in rows
    )
    st.markdown(_html(f'<table class="matrix"><tr><th>Decision</th>{head}</tr>{body}</table>'),
                unsafe_allow_html=True)


def _threshold_html(title: str, rule: str, zones: list[tuple[float, float, str, str]],
                    ticks: list[float]) -> str:
    zone_html = "".join(
        f'<i class="{kind}" style="left:{lo * 100:.1f}%;width:{(hi - lo) * 100:.1f}%">{label}</i>'
        for lo, hi, kind, label in zones
    )
    tick_html = ""
    for t in ticks:
        cls = "first" if t == 0 else ("last" if t == 1 else "")
        tick_html += f'<span class="{cls}" style="left:{t * 100:.1f}%">{t:.2f}</span>'
    return _html(
        f'<div class="thr"><div class="thr-head"><b>{title}</b><span>{rule}</span></div>'
        f'<div class="thr-track">{zone_html}</div><div class="thr-ticks">{tick_html}</div></div>'
    )


def render_architecture() -> None:
    render_page_header(
        "Architecture",
        "System One (Jev) makes fast control decisions. System Two (Groq) "
        "provides reasoning, planning and advisory review.",
    )

    # 1. Task flow per mode
    render_section_header(
        "How a task flows",
        "Pick a mode. Numbers show the order of steps, and the loop shows what happens when the task is not done yet.",
    )
    st.markdown(_html(f"""
    <div class="legend-row">
      <span><i style="background:{PROVIDER_COLORS['Groq']}"></i>Groq step</span>
      <span><i style="background:{PROVIDER_COLORS['Jev']}"></i>Jev step</span>
      <span><i style="background:#8a97a8"></i>Tool step</span>
      <span>Dashed outline: optional step</span>
    </div>
    """), unsafe_allow_html=True)
    tabs = st.tabs([f"Mode {m}: {MODE_NAMES[m]}" for m in MODES])
    for tab, mode in zip(tabs, MODES):
        with tab:
            components.html(_arch_diagram_html(mode), height=455)
            render_note(f"<b>Mode {mode}.</b> {MODE_BLURBS[mode]}")

    # 2. Responsibility matrix
    render_section_header("Who decides what", "The same agent, three different divisions of labour.")
    render_responsibility_matrix()

    # 3. The two models
    render_section_header("The two models")
    col1, col2 = st.columns(2)
    with col1:
        st.markdown(_html(f"""
        <div class="mode" style="--mc:{PROVIDER_COLORS['Jev']}"><div class="m-head">
        <span class="chip fast">System One</span><span class="m-name">Jev, fast and cost-efficient</span></div>
        <p class="m-desc">Tool selection, completion detection, loop detection and progress tracking.</p>
        <div class="stat"><span>Model</span><span>TypeSafe API, jev-1.14.0</span></div>
        <div class="stat"><span>Used in</span><span>Modes B and C</span></div>
        <div class="sys-tags"><code>tool_confidence</code><code>completion_probability</code>
        <code>loop_probability</code><code>progress_score</code></div></div>
        """), unsafe_allow_html=True)
    with col2:
        st.markdown(_html(f"""
        <div class="mode" style="--mc:{PROVIDER_COLORS['Groq']}"><div class="m-head">
        <span class="chip slow">System Two</span><span class="m-name">Groq, slow and thorough</span></div>
        <p class="m-desc">Planning, tool arguments, the final response and review of uncertain decisions.</p>
        <div class="stat"><span>Model</span><span>openai/gpt-oss-120b</span></div>
        <div class="stat"><span>Used in</span><span>Modes A, B and C</span></div>
        <div class="sys-tags"><code>llm_input_tokens</code><code>llm_output_tokens</code>
        <code>llm_total_tokens</code></div></div>
        """), unsafe_allow_html=True)
    render_price_bars()

    # 4. Escalation thresholds
    render_section_header(
        "When Jev hands a decision to Groq",
        "Mode C only. Jev escalates when it is unsure, and Groq's answer is advisory. Thresholds are provisional.",
    )
    st.markdown(
        _threshold_html(
            "Tool confidence", "escalates at 0.60 or below",
            [(0.0, 0.60, "esc", "Groq reviews"), (0.60, 1.0, "calm", "Jev decides alone")],
            [0.0, 0.60, 1.0],
        )
        + _threshold_html(
            "Completion probability", "escalates from 0.50 up to, but not including, 0.70",
            [(0.0, 0.50, "calm", "Jev decides alone"), (0.50, 0.70, "esc", "Groq reviews"),
             (0.70, 1.0, "calm", "Jev decides alone")],
            [0.0, 0.50, 0.70, 1.0],
        ),
        unsafe_allow_html=True,
    )
    render_note("Groq always keeps final authority. Every safeguard below still applies after an escalation.", "good")

    # 5. Safeguards
    render_section_header("Safeguards")
    guards = [
        ("Allowed tools", "Filtering applies for the whole run, so the agent can only call tools it is permitted to use."),
        ("Ticket authorisation", "<code>create_support_ticket</code> needs explicit user authorisation before it runs."),
        ("Evidence gate", "Completion requires valid execution evidence from every required tool."),
        ("Deterministic guards", "Repeated identical calls, loops and runaway iterations are blocked."),
        ("Traceable endings", "Every termination path produces a machine-readable <code>termination_reason</code>."),
    ]
    cards = "".join(
        f'<div class="sg"><span class="n">{i}</span><b>{t}</b><p>{d}</p></div>'
        for i, (t, d) in enumerate(guards, start=1)
    )
    st.markdown(_html(f'<div class="sg-grid">{cards}</div>'), unsafe_allow_html=True)

    render_note(
        "<b>Data handling.</b> Mocked and live execution are recorded "
        "separately via <code>execution_type</code> and never merged in one "
        "comparison. Missing metrics render as N/A; nothing is invented."
    )


# ═══════════════════════════════════════════════════════════════
# App entry point
# ═══════════════════════════════════════════════════════════════

PAGES = [
    "Overview",
    "Experiment Comparison",
    "Cost Analysis",
    "Performance Analysis",
    "Run Experiment",
    "Experiment History",
    "Architecture",
]


def init_session_state() -> None:
    """Initialize session state variables."""
    if "execution_result" not in st.session_state:
        st.session_state.execution_result = None
    if "execution_pending" not in st.session_state:
        st.session_state.execution_pending = False
    if "playground_task" not in st.session_state:
        st.session_state.playground_task = TASK_OPTIONS[0]
    if "playground_mode" not in st.session_state:
        st.session_state.playground_mode = "A"
    if "benchmark_loaded" not in st.session_state:
        st.session_state.benchmark_loaded = False
    if "benchmark_data" not in st.session_state:
        st.session_state.benchmark_data = None


NAV_ICONS = {
    "Overview": ":material/dashboard:",
    "Experiment Comparison": ":material/compare_arrows:",
    "Cost Analysis": ":material/payments:",
    "Performance Analysis": ":material/speed:",
    "Run Experiment": ":material/play_circle:",
    "Experiment History": ":material/history:",
    "Architecture": ":material/account_tree:",
}


def _refresh_data() -> None:
    st.session_state.benchmark_loaded = False


def render_sidebar(records: list[dict]) -> str:
    """Brand block, navigation, dataset snapshot, colour key and safety note."""
    st.sidebar.markdown(_html("""
    <div class="brand">
      <div class="mark"><span class="m1"></span><span class="m2"></span><span class="m3"></span></div>
      <h2>Fast Decisions, Slow Thoughts</h2>
      <p>Research dashboard for a hybrid LLM + System One agent.</p>
    </div>
    <div class="sb-label">Navigate</div>
    """), unsafe_allow_html=True)
    page = st.sidebar.radio(
        "Go to", PAGES, index=0, label_visibility="collapsed",
        format_func=lambda p: f"{NAV_ICONS.get(p, '')} {p}",
    )

    mocked = sum(1 for r in records if str(r.get("execution_type", "")).lower() == "mocked")
    live = sum(1 for r in records if str(r.get("execution_type", "")).lower() == "live")
    st.sidebar.markdown(_html(f"""
    <div class="sb-label">Recorded runs</div>
    <div class="sb-stats">
      <div class="sb-stat"><b>{len(records)}</b><span>total</span></div>
      <div class="sb-stat"><b>{mocked}</b><span>mocked</span></div>
      <div class="sb-stat"><b>{live}</b><span>live</span></div>
    </div>
    <div class="sb-label">Colour key</div>
    <div class="sb-legend">
      <div><i style="background:{C_COLORS['A']}"></i>Mode A, {MODE_NAMES['A']}</div>
      <div><i style="background:{C_COLORS['B']}"></i>Mode B, {MODE_NAMES['B']}</div>
      <div><i style="background:{C_COLORS['C']}"></i>Mode C, {MODE_NAMES['C']}</div>
    </div>
    """), unsafe_allow_html=True)

    st.sidebar.button("Refresh data", icon=":material/refresh:", on_click=_refresh_data)
    st.sidebar.divider()
    st.sidebar.markdown(
        _html('<span class="chip mocked">Mocked by default</span>'),
        unsafe_allow_html=True,
    )
    st.sidebar.caption(
        "Live API calls only happen when you opt in, one task at a time."
    )
    return page


def main() -> None:
    st.set_page_config(
        page_title="Fast Decisions, Slow Thoughts — Research Dashboard",
        page_icon="🧠",
        layout="wide",
        initial_sidebar_state="expanded",
    )

    inject_css()
    init_session_state()
    if not st.session_state.benchmark_loaded:
        st.session_state.benchmark_data = load_benchmark_data()
        st.session_state.benchmark_loaded = True
    records = st.session_state.benchmark_data
    aggregates = compute_mode_aggregates(records)
    page = render_sidebar(records)

    if page == "Overview":
        render_overview(records, aggregates)
    elif page == "Experiment Comparison":
        render_experiment_comparison(records)
    elif page == "Cost Analysis":
        render_cost_analysis(records)
    elif page == "Performance Analysis":
        render_performance_analysis(records)
    elif page == "Run Experiment":
        render_run_experiment()
    elif page == "Experiment History":
        render_experiment_history()
    elif page == "Architecture":
        render_architecture()


if __name__ == "__main__":
    main()