#!/usr/bin/env node
"use strict";

const childProcess = require("child_process");
const fs = require("fs");
const path = require("path");

const REPO_ROOT = path.resolve(__dirname, "..", "..");
const DATASET = "terminal-bench/terminal-bench-2-1";
const DATASET_REF = "sha256:7d7bdc1cbedad549fc1140404bd4dc45e5fd0ea7c4186773687d177ad3a0699a";
const CCA_VERSION = "0.2.0";
const CCA_INTEGRITY = "sha512-tc1QCLxo/CHeOcPH0XFXE7fo+wGTF+hCubiVl2fjAlOC/1iKRXtFZLiNAsRhjJzV6aaqivqd5taTkY11MIubQg==";
const CODEX_VERSION = "0.147.0";
const MODEL = "gpt-5.6-luna";
const REASONING_EFFORT = "max";
const DEFAULT_REPEATS = 4;
const DEFAULT_CONCURRENCY = 2;
const DEFAULT_SEED = 20260812;
const EXPERIMENT_ID = "terminal-bench-2.1-full-npm-0.2.0-4x";

const TASKS = [
  "write-compressor",
  "torch-tensor-parallelism",
  "schemelike-metacircular-eval",
  "kv-store-grpc",
  "pypi-server",
  "dna-assembly",
  "torch-pipeline-parallelism",
  "qemu-alpine-ssh",
  "openssl-selfsigned-cert",
  "regex-chess",
  "log-summary-date-ranges",
  "model-extraction-relu-logits",
  "path-tracing",
  "regex-log",
  "caffe-cifar-10",
  "mteb-leaderboard",
  "llm-inference-batching-scheduler",
  "pytorch-model-recovery",
  "circuit-fibsqrt",
  "merge-diff-arc-agi-task",
  "build-pov-ray",
  "cobol-modernization",
  "mcmc-sampling-stan",
  "gpt2-codegolf",
  "filter-js-from-html",
  "sam-cell-seg",
  "mteb-retrieve",
  "adaptive-rejection-sampler",
  "vulnerable-secret",
  "extract-elf",
  "nginx-request-logging",
  "make-doom-for-mips",
  "configure-git-webserver",
  "build-cython-ext",
  "train-fasttext",
  "compile-compcert",
  "fix-ocaml-gc",
  "gcode-to-text",
  "dna-insert",
  "raman-fitting",
  "overfull-hbox",
  "video-processing",
  "sanitize-git-repo",
  "qemu-startup",
  "hf-model-inference",
  "reshard-c4-data",
  "feal-differential-cryptanalysis",
  "rstan-to-pystan",
  "make-mips-interpreter",
  "password-recovery",
  "sqlite-db-truncate",
  "query-optimize",
  "cancel-async-tasks",
  "financial-document-processor",
  "install-windows-3.11",
  "polyglot-c-py",
  "pytorch-model-cli",
  "db-wal-recovery",
  "largest-eigenval",
  "large-scale-text-editing",
  "break-filter-js-from-html",
  "count-dataset-tokens",
  "extract-moves-from-video",
  "path-tracing-reverse",
  "chess-best-move",
  "prove-plus-comm",
  "git-multibranch",
  "multi-source-data-merger",
  "sqlite-with-gcov",
  "polyglot-rust-c",
  "feal-linear-cryptanalysis",
  "crack-7z-hash",
  "sparql-university",
  "protein-assembly",
  "custom-memory-heap-crash",
  "code-from-image",
  "fix-git",
  "winning-avg-corewars",
  "modernize-scientific-stack",
  "git-leak-recovery",
  "distribution-search",
  "build-pmars",
  "mailman",
  "headless-terminal",
  "bn-fit-modify",
  "constraints-scheduling",
  "tune-mjcf",
  "fix-code-vulnerability",
  "portfolio-optimization",
];

async function main(argv = process.argv.slice(2)) {
  const command = argv[0] || "help";
  const flags = parseFlags(argv.slice(1));
  if (command === "help" || command === "--help" || command === "-h") {
    help();
    return 0;
  }
  if (command === "plan") {
    const plan = createPlan({
      repeats: numberFlag(flags.repeats, DEFAULT_REPEATS),
      concurrency: numberFlag(flags.concurrency, DEFAULT_CONCURRENCY),
      seed: numberFlag(flags.seed, DEFAULT_SEED),
    });
    const out = path.resolve(flags.out || defaultPlanPath());
    writeJson(out, plan);
    print({ out, tasks: plan.tasks.length, repeats: plan.repeats, trials: plan.trials.length });
    return 0;
  }
  if (command === "run") {
    if (!flags.plan) throw new Error("--plan is required");
    return runPlan(path.resolve(flags.plan), flags);
  }
  if (command === "report") {
    if (!flags.plan) throw new Error("--plan is required");
    const plan = readJson(path.resolve(flags.plan));
    validatePlan(plan);
    const jobsDir = path.resolve(flags["jobs-dir"] || defaultJobsDir(plan.experiment_id));
    const report = buildReport(plan, jobsDir);
    if (flags.out) writeJson(path.resolve(flags.out), report);
    print(report.summary);
    return 0;
  }
  throw new Error(`Unknown command: ${command}`);
}

function createPlan(options = {}) {
  const repeats = Number(options.repeats || DEFAULT_REPEATS);
  const concurrency = Number(options.concurrency || DEFAULT_CONCURRENCY);
  const seed = Number(options.seed == null ? DEFAULT_SEED : options.seed);
  if (!Number.isInteger(repeats) || repeats < 1) throw new Error("repeats must be positive");
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4) {
    throw new Error("concurrency must be between 1 and 4");
  }
  if (!Number.isInteger(seed) || seed < 0) throw new Error("seed must be non-negative");
  const trials = [];
  for (const task of TASKS) {
    for (let repeat = 1; repeat <= repeats; repeat += 1) {
      trials.push({ id: `${task}--r${repeat}`, task, repeat });
    }
  }
  shuffle(trials, seed);
  trials.forEach((trial, index) => { trial.order = index + 1; });
  return {
    schema_version: 1,
    experiment_id: EXPERIMENT_ID,
    created_at: new Date().toISOString(),
    dataset: DATASET,
    dataset_ref: DATASET_REF,
    tasks: [...TASKS],
    repeats,
    concurrency,
    seed,
    model: MODEL,
    reasoning_effort: REASONING_EFFORT,
    codex_cli_version: CODEX_VERSION,
    cca: {
      package: "@linger-alpha/cca",
      version: CCA_VERSION,
      integrity: CCA_INTEGRITY,
      source: "npm-registry",
    },
    retention: {
      per_trial_result: true,
      aggregate_cca_metrics: true,
      agent_trajectory: false,
      agent_session: false,
      raw_tool_results: false,
    },
    trials,
  };
}

function makeJobConfig(plan, trial, jobsDir, attempt) {
  return {
    job_name: retryJobName(trial, attempt),
    jobs_dir: jobsDir,
    n_attempts: 1,
    n_concurrent_trials: 1,
    quiet: false,
    retry: { max_retries: 0 },
    environment: { type: "docker", force_build: false, delete: true },
    agents: [{
      import_path: "research.benchmark.npm_cca_codex_agent:NpmCcaCodex",
      model_name: plan.model,
      kwargs: {
        version: plan.codex_cli_version,
        reasoning_effort: plan.reasoning_effort,
        cca_version: plan.cca.version,
        cca_integrity: plan.cca.integrity,
        wrapper_path: path.join(REPO_ROOT, "research", "benchmark", "codex-trust-wrapper.sh"),
      },
    }],
    datasets: [{
      name: plan.dataset,
      ref: plan.dataset_ref,
      task_names: [`terminal-bench/${trial.task}`],
    }],
  };
}

async function runPlan(planPath, flags = {}) {
  const plan = readJson(planPath);
  validatePlan(plan);
  const jobsDir = path.resolve(flags["jobs-dir"] || defaultJobsDir(plan.experiment_id));
  const configsDir = path.join(jobsDir, "configs");
  const statePath = path.resolve(flags.state || path.join(jobsDir, "run-state.json"));
  const state = fs.existsSync(statePath)
    ? readJson(statePath)
    : { schema_version: 1, plan: planPath, trials: {} };
  const python = path.resolve(flags.python || path.join(REPO_ROOT, "..", ".venv", "bin", "python"));
  const harborSource = path.resolve(
    flags["harbor-source"] || path.join(REPO_ROOT, "..", "external", "taco", "src")
  );
  for (const pathname of [python, harborSource]) {
    if (!fs.existsSync(pathname)) throw new Error(`Missing Harbor path: ${pathname}`);
  }
  fs.mkdirSync(configsDir, { recursive: true });
  const selectedTask = flags.task ? String(flags.task) : null;
  const selectedTrial = flags.trial ? String(flags.trial) : null;
  const maxTrials = numberFlag(flags["max-trials"], Infinity);
  const concurrency = numberFlag(flags.concurrency, plan.concurrency);
  const pending = [];
  for (const trial of plan.trials) {
    if (selectedTask && trial.task !== selectedTask) continue;
    if (selectedTrial && trial.id !== selectedTrial) continue;
    const previous = state.trials[trial.id];
    if (!flags.force && previous && previous.status === "completed") continue;
    if (pending.length >= maxTrials) break;
    pending.push(trial);
  }

  let cursor = 0;
  let firstFailure = 0;
  const pythonPath = [REPO_ROOT, harborSource, process.env.PYTHONPATH]
    .filter(Boolean)
    .join(path.delimiter);

  async function worker() {
    while (cursor < pending.length) {
      const index = cursor;
      cursor += 1;
      const trial = pending[index];
      const previous = state.trials[trial.id];
      const attempt = Number(previous && previous.attempt || 0) + 1;
      const config = makeJobConfig(plan, trial, jobsDir, attempt);
      const configPath = path.join(
        configsDir,
        `${String(trial.order).padStart(3, "0")}-${trial.id}.json`
      );
      writeJson(configPath, config);
      state.trials[trial.id] = {
        status: "running",
        order: trial.order,
        attempt,
        job_name: config.job_name,
        config: configPath,
        started_at: new Date().toISOString(),
      };
      writeJson(statePath, state);
      const processExitCode = await spawnHarbor(python, configPath, pythonPath);
      const jobDir = path.join(jobsDir, config.job_name);
      pruneAgentLogs(jobDir);
      const result = readTrialResult(jobDir);
      const infraFailure = result ? transientInfrastructureFailure(result) : null;
      const completed = Boolean(result) && !result.exception_info;
      const exitCode = processExitCode || (infraFailure ? 3 : completed ? 0 : 2);
      state.trials[trial.id] = {
        ...state.trials[trial.id],
        status: exitCode === 0 ? "completed" : infraFailure ? "infra_failed" : "failed",
        exit_code: exitCode,
        harbor_process_exit_code: processExitCode,
        infrastructure_failure: infraFailure,
        finished_at: new Date().toISOString(),
      };
      writeJson(statePath, state);
      if (exitCode !== 0) firstFailure ||= exitCode;
    }
  }

  await Promise.all(Array.from(
    { length: Math.min(concurrency, pending.length) },
    () => worker()
  ));
  return flags["continue-on-error"] ? 0 : firstFailure;
}

function spawnHarbor(python, configPath, pythonPath) {
  return new Promise((resolve) => {
    const child = childProcess.spawn(
      python,
      ["-m", "harbor.cli.main", "run", "--config", configPath],
      {
        cwd: REPO_ROOT,
        env: { ...process.env, PYTHONPATH: pythonPath },
        stdio: "inherit",
        shell: false,
      }
    );
    child.once("error", () => resolve(1));
    child.once("exit", (code) => resolve(Number.isInteger(code) ? code : 1));
  });
}

function buildReport(plan, jobsDir) {
  const trials = [];
  for (const trial of plan.trials) {
    const jobDir = latestJobDir(jobsDir, trial);
    const result = jobDir ? readTrialResult(jobDir) : null;
    if (!result) continue;
    const agent = result.agent_result || {};
    const metadata = agent.metadata || {};
    const input = numberOrNull(agent.n_input_tokens);
    const cached = numberOrNull(agent.n_cache_tokens);
    const output = numberOrNull(agent.n_output_tokens);
    const total = numberOrNull(metadata.total_tokens) ?? (
      input == null || output == null ? null : input + output
    );
    const reward = trialReward(result);
    trials.push({
      id: trial.id,
      task: trial.task,
      repeat: trial.repeat,
      order: trial.order,
      reward,
      passed: reward != null && reward >= 1,
      exception: result.exception_info
        ? result.exception_info.exception_type || result.exception_info.message || "unknown"
        : null,
      tokens: {
        input,
        cached_input: cached,
        uncached_input: input == null || cached == null ? null : Math.max(0, input - cached),
        output,
        reasoning_output: numberOrNull(metadata.reasoning_output_tokens),
        total,
      },
      duration_seconds: elapsedSeconds(result.started_at, result.finished_at),
      cca: readCcaSummary(result),
      job: jobDir ? path.basename(jobDir) : null,
    });
  }
  const byTask = plan.tasks.map((task) => {
    const rows = trials.filter((trial) => trial.task === task);
    return {
      task,
      results: rows.length,
      passed: rows.filter((row) => row.passed).length,
      errors: rows.filter((row) => row.exception).length,
      median_input_tokens: median(rows.map((row) => row.tokens.input).filter(isNumber)),
      median_total_tokens: median(rows.map((row) => row.tokens.total).filter(isNumber)),
      total_input_tokens: sum(rows.map((row) => row.tokens.input)),
      total_output_tokens: sum(rows.map((row) => row.tokens.output)),
    };
  });
  const summary = {
    experiment_id: plan.experiment_id,
    dataset: `${plan.dataset}@${plan.dataset_ref}`,
    cca: `${plan.cca.package}@${plan.cca.version}`,
    codex_cli_version: plan.codex_cli_version,
    model: plan.model,
    reasoning_effort: plan.reasoning_effort,
    planned_tasks: plan.tasks.length,
    planned_trials: plan.trials.length,
    completed_results: trials.length,
    passed: trials.filter((trial) => trial.passed).length,
    errors: trials.filter((trial) => trial.exception).length,
    trials_with_token_stats: trials.filter((trial) => trial.tokens.input != null).length,
    total_input_tokens: sum(trials.map((trial) => trial.tokens.input)),
    total_cached_input_tokens: sum(trials.map((trial) => trial.tokens.cached_input)),
    total_uncached_input_tokens: sum(trials.map((trial) => trial.tokens.uncached_input)),
    total_output_tokens: sum(trials.map((trial) => trial.tokens.output)),
    total_reasoning_output_tokens: sum(trials.map((trial) => trial.tokens.reasoning_output)),
    total_tokens: sum(trials.map((trial) => trial.tokens.total)),
    median_input_tokens: median(trials.map((trial) => trial.tokens.input).filter(isNumber)),
    median_total_tokens: median(trials.map((trial) => trial.tokens.total).filter(isNumber)),
    retained_agent_trajectories: countAgentTrajectories(jobsDir),
  };
  return { schema_version: 1, generated_at: new Date().toISOString(), summary, by_task: byTask, trials };
}

function validatePlan(plan) {
  if (!plan || plan.schema_version !== 1) throw new Error("Invalid plan");
  if (plan.dataset !== DATASET || plan.dataset_ref !== DATASET_REF) {
    throw new Error("Plan dataset does not match the pinned Terminal-Bench 2.1 release");
  }
  if (!plan.cca || plan.cca.version !== CCA_VERSION || plan.cca.integrity !== CCA_INTEGRITY) {
    throw new Error("Plan does not pin the published CCA 0.2.0 package");
  }
  if (plan.tasks.length !== TASKS.length || new Set(plan.tasks).size !== TASKS.length) {
    throw new Error(`Expected ${TASKS.length} unique tasks`);
  }
  if (plan.trials.length !== plan.tasks.length * plan.repeats) {
    throw new Error("Plan trial count does not match tasks × repeats");
  }
  const ids = new Set();
  for (const trial of plan.trials) {
    if (!plan.tasks.includes(trial.task) || trial.id !== `${trial.task}--r${trial.repeat}` || ids.has(trial.id)) {
      throw new Error(`Invalid trial: ${trial.id}`);
    }
    ids.add(trial.id);
  }
}

function pruneAgentLogs(jobDir) {
  if (!fs.existsSync(jobDir)) return;
  for (const entry of fs.readdirSync(jobDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === "configs") continue;
    const agentDir = path.join(jobDir, entry.name, "agent");
    if (fs.existsSync(agentDir)) fs.rmSync(agentDir, { recursive: true, force: true });
  }
}

function transientInfrastructureFailure(result) {
  const trialDir = result && result.trial_uri && decodeURIComponent(
    String(result.trial_uri).replace(/^file:\/\//, "")
  );
  if (!trialDir) return null;
  const files = [
    path.join(trialDir, "verifier", "test-stdout.txt"),
    path.join(trialDir, "exception.txt"),
  ];
  const text = files
    .filter((pathname) => fs.existsSync(pathname))
    .map((pathname) => fs.readFileSync(pathname, "utf8"))
    .join("\n");
  const patterns = [
    /Could not resolve host/i,
    /Temporary failure (?:in name resolution|resolving)/i,
    /SSL_ERROR_SYSCALL in connection to [^\s]+:443/i,
    /Failed to connect to (?:archive\.ubuntu\.com|security\.ubuntu\.com|releases\.astral\.sh)/i,
    /(?:archive\.ubuntu\.com|security\.ubuntu\.com).*unexpected EOF/i,
    /TLS connection was non-properly terminated/i,
  ];
  const matched = patterns.find((pattern) => pattern.test(text));
  return matched ? matched.source : null;
}

function countAgentTrajectories(jobsDir) {
  if (!fs.existsSync(jobsDir)) return 0;
  let count = 0;
  for (const job of fs.readdirSync(jobsDir, { withFileTypes: true })) {
    if (!job.isDirectory()) continue;
    const jobDir = path.join(jobsDir, job.name);
    for (const trial of fs.readdirSync(jobDir, { withFileTypes: true })) {
      if (!trial.isDirectory()) continue;
      const agentDir = path.join(jobDir, trial.name, "agent");
      if (fs.existsSync(agentDir) && fs.readdirSync(agentDir).length) count += 1;
    }
  }
  return count;
}

function readCcaSummary(result) {
  const trialDir = result && result.trial_uri && decodeURIComponent(
    String(result.trial_uri).replace(/^file:\/\//, "")
  );
  if (!trialDir) return null;
  const summaryPath = path.join(trialDir, "artifacts", "cca-gain-summary.json");
  if (!fs.existsSync(summaryPath)) return null;
  try {
    const summary = readJson(summaryPath);
    return {
      observations: Number(summary.observations || 0),
      compressed_observations: Number(summary.compressed_observations || 0),
      raw_tokens_est: Number(summary.raw_tokens_est || 0),
      effective_tokens_est: Number(summary.effective_tokens_est || 0),
      saved_tokens_est: Number(summary.saved_tokens_est || 0),
    };
  } catch {
    return null;
  }
}

function readTrialResult(jobDir) {
  if (!fs.existsSync(jobDir)) return null;
  for (const entry of fs.readdirSync(jobDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === "configs") continue;
    const resultPath = path.join(jobDir, entry.name, "result.json");
    if (!fs.existsSync(resultPath)) continue;
    try { return readJson(resultPath); } catch { return null; }
  }
  return null;
}

function latestJobDir(jobsDir, trial) {
  if (!fs.existsSync(jobsDir)) return null;
  const base = jobName(trial);
  let latest = null;
  let latestAttempt = 0;
  for (const entry of fs.readdirSync(jobsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const attempt = entry.name === base
      ? 1
      : entry.name.startsWith(`${base}-retry`)
        ? Number(entry.name.slice(`${base}-retry`.length)) + 1
        : NaN;
    if (Number.isInteger(attempt) && attempt > latestAttempt) {
      latestAttempt = attempt;
      latest = path.join(jobsDir, entry.name);
    }
  }
  return latest;
}

function trialReward(result) {
  const rewards = result && result.verifier_result && result.verifier_result.rewards;
  if (!rewards || typeof rewards !== "object") return null;
  const value = rewards.reward != null ? rewards.reward
    : rewards.overall != null ? rewards.overall
      : Object.values(rewards)[0];
  return numberOrNull(value);
}

function jobName(trial) {
  return ["cca-tb21-full", String(trial.order).padStart(3, "0"), trial.task, `r${trial.repeat}`].join("-");
}

function retryJobName(trial, attempt) {
  const base = jobName(trial);
  return attempt <= 1 ? base : `${base}-retry${attempt - 1}`;
}

function defaultJobsDir(experimentId) {
  return path.join(REPO_ROOT, "research", "jobs", experimentId || EXPERIMENT_ID);
}

function defaultPlanPath() {
  return path.join(REPO_ROOT, "research", "artifacts", `${EXPERIMENT_ID}-plan.json`);
}

function parseFlags(args) {
  const flags = {};
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    const next = args[index + 1];
    flags[key] = next && !next.startsWith("--") ? next : true;
    if (flags[key] !== true) index += 1;
  }
  return flags;
}

function numberFlag(value, fallback) {
  if (value == null) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) && parsed !== Infinity) throw new Error(`Invalid number: ${value}`);
  return parsed;
}

function numberOrNull(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function sum(values) {
  return values.filter(isNumber).reduce((total, value) => total + value, 0);
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function elapsedSeconds(start, end) {
  const value = (Date.parse(end) - Date.parse(start)) / 1000;
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function shuffle(items, seed) {
  const random = xorshift32(seed || 1);
  for (let index = items.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [items[index], items[other]] = [items[other], items[index]];
  }
}

function xorshift32(seed) {
  let state = Number(seed) >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
}

function readJson(pathname) {
  return JSON.parse(fs.readFileSync(pathname, "utf8"));
}

function writeJson(pathname, value) {
  fs.mkdirSync(path.dirname(pathname), { recursive: true });
  fs.writeFileSync(pathname, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function print(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function help() {
  process.stdout.write([
    "CCA full Terminal-Bench 2.1 npm-package benchmark",
    "",
    "Usage:",
    "  node research/benchmark/npm-full.js plan [--repeats 4] [--concurrency 1-4] [--out PLAN]",
    "  node research/benchmark/npm-full.js run --plan PLAN [--concurrency 1-4] [--task TASK] [--trial ID] [--max-trials N] [--force] [--continue-on-error]",
    "  node research/benchmark/npm-full.js report --plan PLAN [--out REPORT]",
    "",
  ].join("\n"));
}

if (require.main === module) {
  main().then(
    (code) => { process.exitCode = code; },
    (error) => {
      process.stderr.write(`cca full benchmark: ${error && error.message ? error.message : String(error)}\n`);
      process.exitCode = 1;
    }
  );
}

module.exports = {
  CCA_INTEGRITY,
  CCA_VERSION,
  CODEX_VERSION,
  DATASET,
  DATASET_REF,
  TASKS,
  buildReport,
  createPlan,
  makeJobConfig,
  pruneAgentLogs,
  transientInfrastructureFailure,
  validatePlan,
};
