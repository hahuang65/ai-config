"""Disposable process fixtures shared by the added Rust compatibility tests."""
import json
import os
from pathlib import Path
import subprocess
import sys

import test_remote

ROOT = Path(__file__).resolve().parents[1]
BINARY = Path(os.environ.get("WT_RUST_BINARY", ROOT / "target/debug/wt")).resolve()


def current_rust_help(output):
    """Project explicit Rust-only help additions from the Python oracle."""
    return output.replace(
        "Remove integrated, clean tasks; ignored files are\n                        disposable",
        "Remove integrated tasks; preserve private docs first").replace(
        "{new,enter,list,clean}", "{new,enter,leave,list,clean,abandon}").replace(
        "Create, resume, and safely remove task worktrees.", "Create, find, and remove task worktrees.").replace(
        "Remove integrated tasks; preserve private docs first\n", "Remove integrated tasks; preserve private docs first\n"
        "    abandon             Discard one task checkout and its local branch\n").replace(
        "    list                List this project's worktrees without network access",
        "    leave               Print this repository's primary checkout path\n"
        "    list                List this project's worktrees without network access").replace(
        "(choose from 'new', 'enter', 'list', 'clean')",
        "(choose from 'new', 'enter', 'leave', 'list', 'clean', 'abandon')").replace(
        "list [-h] [--json] [--all]", "list [-h] [--json] [--all] [--global]").replace(
        "  --all       Show every worktree instead of the first 50\n",
        "  --all       Show every worktree instead of the first 50\n"
        "  --global    List all registered worktrees under WT_ROOT, grouped by project\n")


class RustFixture(test_remote.GitFixture):
    def command(self, arguments, *, cwd=None, original=False, timeout=20):
        executable = [sys.executable, str(ROOT / "bin/wt")] if original else [str(BINARY)]
        return subprocess.run([*executable, *arguments], cwd=cwd or self.repo,
                              env=self.env, text=True, capture_output=True, timeout=timeout)

    def wt(self, *arguments, cwd=None, ok=True):
        result = self.command(arguments, cwd=cwd)
        if ok:
            self.assertEqual(result.returncode, 0, result.stderr)
        else:
            self.assertNotEqual(result.returncode, 0, result.stdout)
        return result

    def assert_parity(self, *arguments, cwd=None):
        original = self.command(arguments, cwd=cwd, original=True)
        rust = self.command(arguments, cwd=cwd)
        self.assertEqual(rust.returncode, original.returncode)
        self.assertEqual(rust.stderr, current_rust_help(original.stderr))
        if "--json" in arguments and original.returncode == 0:
            self.assertEqual(json.loads(rust.stdout), json.loads(original.stdout))
        else:
            self.assertEqual(rust.stdout, current_rust_help(original.stdout))
        return rust

    def delivery(self, task):
        created = self.create(task, "--local")
        return json.loads(self.record_path(created["worktree"]["path"]).read_text())["delivery"]
