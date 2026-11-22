warning: in the working copy of 'scripts/run_live_validation.py', LF will be replaced by CRLF the next time Git touches it
[1mdiff --git a/scripts/run_live_validation.py b/scripts/run_live_validation.py[m
[1mindex efa6bfb..51bf95f 100644[m
[1m--- a/scripts/run_live_validation.py[m
[1m+++ b/scripts/run_live_validation.py[m
[36m@@ -24,6 +24,7 @@[m [mUsage:[m
     python scripts/run_live_validation.py --yes[m
     python scripts/run_live_validation.py --tasks 3 --yes[m
     python scripts/run_live_validation.py --max-live-runs 15 --yes[m
[32m+[m[32m    python scripts/run_live_validation.py --escalate-before-completion --max-live-runs 15 --yes --output experiments/session3_live[m
 """[m
 [m
 import argparse[m
[36m@@ -83,6 +84,13 @@[m [mdef main():[m
         "--quiet", action="store_true",[m
         help="Suppress per-run progress lines."[m
     )[m
[32m+[m[32m    parser.add_argument([m
[32m+[m[32m        "--output", default=None,[m
[32m+[m[32m        help="Directory for benchmark_results.{csv,jsonl}. When set, writes "[m
[32m+[m[32m             "to a new isolated directory instead of appending to the "[m
[32m+[m[32m             "canonical experiments/ destination. Use to keep the Session 3 "[m
[32m+[m[32m             "campaign separate from prior live records."[m
[32m+[m[32m    )[m
     args = parser.parse_args()[m
 [m
     if not args.yes:[m
[36m@@ -123,9 +131,18 @@[m [mdef main():[m
         f"= {total} run(s); budget {args.max_live_runs}."[m
     )[m
 [m
[31m-    # Canonical live destination: the same append-only benchmark files[m
[31m-    # the campaign runner writes, never the legacy Phase 5/6 files.[m
[31m-    logger = ExperimentLogger()[m
[32m+[m[32m    # Destination: canonical append-only benchmark files, or an[m
[32m+[m[32m    # explicitly requested isolated output directory (e.g. for a new[m
[32m+[m[32m    # campaign). Never the legacy Phase 5/6 files.[m
[32m+[m[32m    if args.output:[m
[32m+[m[32m        out_dir = Path(args.output)[m
[32m+[m[32m        out_dir.mkdir(parents=True, exist_ok=True)[m
[32m+[m[32m        logger = ExperimentLogger([m
[32m+[m[32m            csv_path=out_dir / "benchmark_results.csv",[m
[32m+[m[32m            jsonl_path=out_dir / "benchmark_results.jsonl"[m
[32m+[m[32m        )[m
[32m+[m[32m    else:[m
[32m+[m[32m        logger = ExperimentLogger()[m
     verifier = TaskVerifier()[m
     calculator = EconomicMetricsCalculator()[m
 [m
[36m@@ -236,7 +253,8 @@[m [mdef main():[m
             f"escalations={summary.escalation_count}"[m
         )[m
 [m
[31m-    print("\nRecords appended to experiments/benchmark_results.{csv,jsonl}")[m
[32m+[m[32m    dest = args.output if args.output else "experiments/benchmark_results.{csv,jsonl}"[m
[32m+[m[32m    print(f"\nRecords written to {dest}")[m
     print("with execution_type='live'. Estimated cost is an equivalent,")[m
     print("not billing; actual expenditure is unavailable unless a billing")[m
     print("source supplies it.")[m
