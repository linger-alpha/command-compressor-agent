"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const {
  CCA_VERSION,
  CODEX_VERSION,
  DATASET_REF,
  TASKS,
  buildReport,
  createPlan,
  makeJobConfig,
  pruneAgentLogs,
  transientInfrastructureFailure,
  validatePlan,
} = require("../npm-full");

const plan = createPlan({ repeats: 4, concurrency: 2, seed: 20260812 });
assert.strictEqual(plan.tasks.length, 89);
assert.strictEqual(plan.trials.length, 356);
assert.strictEqual(new Set(plan.trials.map((trial) => trial.id)).size, 356);
assert.strictEqual(plan.dataset_ref, DATASET_REF);
assert.strictEqual(plan.cca.version, CCA_VERSION);
assert.strictEqual(plan.codex_cli_version, CODEX_VERSION);
assert.deepStrictEqual(plan.tasks, TASKS);
assert.strictEqual(plan.retention.agent_trajectory, false);
assert.strictEqual(plan.retention.raw_tool_results, false);
validatePlan(plan);

for (const task of TASKS) {
  assert.strictEqual(plan.trials.filter((trial) => trial.task === task).length, 4);
}

const first = plan.trials[0];
const config = makeJobConfig(plan, first, "/tmp/cca-jobs", 1);
assert.strictEqual(config.datasets[0].ref, DATASET_REF);
assert.deepStrictEqual(config.datasets[0].task_names, [`terminal-bench/${first.task}`]);
assert.strictEqual(config.agents[0].kwargs.cca_version, CCA_VERSION);
assert.strictEqual(config.agents[0].kwargs.version, CODEX_VERSION);

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "cca-npm-full-test-"));
try {
  const jobDir = path.join(temp, config.job_name);
  const trialDir = path.join(jobDir, `${first.task}__test`);
  const agentDir = path.join(trialDir, "agent", "sessions");
  const artifactsDir = path.join(trialDir, "artifacts");
  fs.mkdirSync(agentDir, { recursive: true });
  fs.mkdirSync(artifactsDir, { recursive: true });
  fs.writeFileSync(path.join(agentDir, "private.jsonl"), "should be deleted\n");
  fs.writeFileSync(path.join(artifactsDir, "cca-gain-summary.json"), JSON.stringify({
    observations: 3,
    compressed_observations: 2,
    raw_tokens_est: 100,
    effective_tokens_est: 60,
    saved_tokens_est: 40,
  }));
  fs.writeFileSync(path.join(trialDir, "result.json"), JSON.stringify({
    trial_uri: `file://${trialDir}`,
    agent_result: {
      n_input_tokens: 1000,
      n_cache_tokens: 800,
      n_output_tokens: 120,
      metadata: { reasoning_output_tokens: 30, total_tokens: 1120 },
    },
    verifier_result: { rewards: { reward: 1 } },
    exception_info: null,
    started_at: "2026-08-12T00:00:00Z",
    finished_at: "2026-08-12T00:01:00Z",
  }));

  pruneAgentLogs(jobDir);
  assert.strictEqual(fs.existsSync(path.join(trialDir, "agent")), false);

  const report = buildReport(plan, temp);
  assert.strictEqual(report.summary.completed_results, 1);
  assert.strictEqual(report.summary.passed, 1);
  assert.strictEqual(report.summary.trials_with_token_stats, 1);
  assert.strictEqual(report.summary.total_input_tokens, 1000);
  assert.strictEqual(report.summary.total_cached_input_tokens, 800);
  assert.strictEqual(report.summary.total_uncached_input_tokens, 200);
  assert.strictEqual(report.summary.total_output_tokens, 120);
  assert.strictEqual(report.summary.total_reasoning_output_tokens, 30);
  assert.strictEqual(report.summary.retained_agent_trajectories, 0);
  assert.strictEqual(report.trials[0].cca.saved_tokens_est, 40);

  const verifierDir = path.join(trialDir, "verifier");
  fs.mkdirSync(verifierDir, { recursive: true });
  fs.writeFileSync(
    path.join(verifierDir, "test-stdout.txt"),
    "curl: (35) OpenSSL SSL_connect: SSL_ERROR_SYSCALL in connection to releases.astral.sh:443\n"
  );
  assert.match(transientInfrastructureFailure(readJson(path.join(trialDir, "result.json"))), /SSL_ERROR/);
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}

process.stdout.write("full npm benchmark tests passed\n");

function readJson(pathname) {
  return JSON.parse(fs.readFileSync(pathname, "utf8"));
}
