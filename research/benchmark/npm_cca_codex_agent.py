"""Harbor Codex agent using the published CCA npm package.

This research-only adapter deliberately keeps only aggregate CCA metrics and
Codex's final token counters. Agent sessions and trajectories are deleted as
soon as the counters have been extracted.
"""

from __future__ import annotations

import asyncio
import json
import shutil
from pathlib import Path

from harbor.agents.installed.codex import Codex
from harbor.environments.base import BaseEnvironment
from harbor.models.agent.context import AgentContext
from harbor.models.trial.paths import EnvironmentPaths


class NpmCcaCodex(Codex):
    """Codex with CCA installed from the public npm registry."""

    def __init__(
        self,
        *args,
        cca_version: str,
        cca_integrity: str,
        wrapper_path: str,
        **kwargs,
    ):
        if not cca_version:
            raise ValueError("cca_version is required")
        if not cca_integrity.startswith("sha512-"):
            raise ValueError("cca_integrity must be a sha512 npm integrity")
        self._cca_version = cca_version
        self._cca_integrity = cca_integrity
        self._wrapper_path = Path(wrapper_path).expanduser().resolve()
        if not self._wrapper_path.is_file():
            raise ValueError(f"Missing Codex trust wrapper: {self._wrapper_path}")
        super().__init__(*args, **kwargs)

    async def install(self, environment: BaseEnvironment) -> None:
        for attempt in range(3):
            try:
                await super().install(environment)
                break
            except Exception:
                if attempt == 2:
                    raise
                await asyncio.sleep(2**attempt)

        await self.exec_as_root(
            environment,
            command=(
                f"mkdir -p {EnvironmentPaths.artifacts_dir} "
                f"{EnvironmentPaths.agent_dir}/cca"
            ),
        )

        container_wrapper = "/tmp/cca-codex-trust-wrapper.sh"
        await environment.upload_file(self._wrapper_path, container_wrapper)
        await self.exec_as_root(
            environment,
            command=f"chmod 0755 {container_wrapper}",
        )

        config_path = f"{EnvironmentPaths.agent_dir}/cca/config.json"
        hooks_path = f"{EnvironmentPaths.agent_dir}/hooks.json"
        artifact_path = f"{EnvironmentPaths.artifacts_dir}/cca-package.json"
        install_path = f"{EnvironmentPaths.artifacts_dir}/cca-install.json"
        await self.exec_as_agent(
            environment,
            command=(
                "set -euo pipefail; "
                "if [ -s ~/.nvm/nvm.sh ]; then . ~/.nvm/nvm.sh; fi; "
                f"npm install -g '@linger-alpha/cca@{self._cca_version}'; "
                f"cca install --codex --global --settings '{hooks_path}' "
                f"--config '{config_path}' --json > '{install_path}'; "
                'CCA_ROOT="$(npm root -g)/@linger-alpha/cca"; '
                'CCA_INSTALLED="$(node -p "require(process.argv[1]).version" '
                '"$CCA_ROOT/package.json")"; '
                f'test "$CCA_INSTALLED" = "{self._cca_version}"; '
                "node -e 'const fs=require(\"fs\"); const p=process.argv; "
                "fs.writeFileSync(p[1], JSON.stringify({"
                "package:\"@linger-alpha/cca\", version:p[2], "
                "expected_integrity:p[3], source:\"npm-registry\"}, null, 2)+\"\\n\")' "
                f"'{artifact_path}' '{self._cca_version}' '{self._cca_integrity}'; "
                'CODEX_BIN="$(command -v codex)"; test -n "$CODEX_BIN"; '
                'if [ ! -e "${CODEX_BIN}-cca-real" ]; then '
                'mv "$CODEX_BIN" "${CODEX_BIN}-cca-real"; fi; '
                f"cp '{container_wrapper}' \"$CODEX_BIN\"; chmod 0755 \"$CODEX_BIN\""
            ),
        )

    async def run(
        self,
        instruction: str,
        environment: BaseEnvironment,
        context: AgentContext,
    ) -> None:
        try:
            await super().run(instruction, environment, context)
        finally:
            config_path = f"{EnvironmentPaths.agent_dir}/cca/config.json"
            summary_path = f"{EnvironmentPaths.artifacts_dir}/cca-gain-summary.json"
            try:
                await self.exec_as_agent(
                    environment,
                    command=(
                        "if [ -s ~/.nvm/nvm.sh ]; then . ~/.nvm/nvm.sh; fi; "
                        f"cca gain --config '{config_path}' --json > '{summary_path}'"
                    ),
                )
            except Exception:
                pass

    def populate_context_post_run(self, context: AgentContext) -> None:
        usage = self._read_final_token_usage()
        if usage:
            context.n_input_tokens = _positive_or_zero(usage.get("input_tokens"))
            context.n_cache_tokens = _positive_or_zero(
                usage.get("cached_input_tokens")
            )
            context.n_output_tokens = _positive_or_zero(usage.get("output_tokens"))
            context.metadata = {
                "token_source": "codex_final_token_count",
                "reasoning_output_tokens": _positive_or_zero(
                    usage.get("reasoning_output_tokens")
                ),
                "total_tokens": _positive_or_zero(usage.get("total_tokens")),
                "cca_package": f"@linger-alpha/cca@{self._cca_version}",
            }
        self._purge_agent_logs()

    def _read_final_token_usage(self) -> dict | None:
        session_dir = self._get_session_dir()
        if session_dir is None:
            return None
        latest: dict | None = None
        for session_file in session_dir.glob("*.jsonl"):
            try:
                with session_file.open("r", encoding="utf-8") as source:
                    for line in source:
                        try:
                            event = json.loads(line)
                        except json.JSONDecodeError:
                            continue
                        if event.get("type") != "event_msg":
                            continue
                        payload = event.get("payload")
                        if not isinstance(payload, dict) or payload.get("type") != "token_count":
                            continue
                        info = payload.get("info")
                        total = info.get("total_token_usage") if isinstance(info, dict) else None
                        if isinstance(total, dict):
                            latest = total
            except OSError:
                continue
        return latest

    def _purge_agent_logs(self) -> None:
        try:
            shutil.rmtree(self.logs_dir)
        except FileNotFoundError:
            pass
        self.logs_dir.mkdir(parents=True, exist_ok=True)


def _positive_or_zero(value: object) -> int:
    try:
        return max(0, int(value or 0))
    except (TypeError, ValueError):
        return 0
