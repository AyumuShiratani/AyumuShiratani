import json
from pathlib import Path
import subprocess
import tempfile
import unittest

from blame import count_lines, git_runner


class BlameTest(unittest.TestCase):
    def test_only_surviving_lines_by_selected_commits(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp, "work")
            work.mkdir()

            def git(*args):
                return subprocess.check_output(
                    ["git", "-c", "user.name=Test", "-c", "user.email=test@example.org",
                     "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", *args],
                    cwd=work,
                )

            def commit(message):
                git("add", ".")
                git("commit", "-qm", message)
                return git("rev-parse", "HEAD").decode().strip()

            def write_files(python, second_cell_line):
                (work / "shared file.py").write_text(python, encoding="utf-8")
                notebook = {
                    "metadata": {"language_info": {"name": "python"}},
                    "cells": [
                        {"cell_type": "markdown", "source": ["notes"]},
                        {"cell_type": "code", "source": ["x = 1\n", second_cell_line],
                         "outputs": [{"text": ["result"]}]},
                    ],
                }
                (work / "test.ipynb").write_text(json.dumps(notebook, indent=2), encoding="utf-8")

            git("init", "-q")
            write_files("x = 1\ny = 2\n\n", "print(x)")
            (work / "compiled.js").write_text("ignored")
            (work / ".gitattributes").write_text("compiled.js linguist-generated\n")
            first = commit("initial code")
            write_files("x=1\ny = 3\n\n", "print(2)")
            (work / "other.ts").write_text("const z = 4;\n")
            second = commit("format one line and replace two others")

            bare = Path(tmp, "snapshot.git")
            git("clone", "--quiet", "--bare", "--no-hardlinks", ".", str(bare))
            run = git_runner(bare, "test")
            self.assertEqual(count_lines(run, second, {first}), {"Python": 2})
            self.assertEqual(count_lines(run, second, {second}), {"Python": 2, "TypeScript": 1})
            self.assertEqual(count_lines(run, second, {"0" * 40}), {})


if __name__ == "__main__":
    unittest.main()
