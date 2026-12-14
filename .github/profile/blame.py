"""Count lines belonging to GitHub-verified commits. Only totals leave this process."""

import base64
from collections import Counter
import json
import os
import re
import subprocess
import sys
import tempfile

from notebook import code_lines
from source_files import classify, generated


ATTRIBUTES = ("linguist-language", "linguist-generated", "linguist-vendored",
              "linguist-documentation", "linguist-detectable")


def git_runner(directory, token):
    # Keep authentication out of URLs, command arguments and on-disk Git config.
    auth = base64.b64encode(f"x-access-token:{token}".encode()).decode()
    env = {key: os.environ[key] for key in ("PATH", "HOME", "SystemRoot") if key in os.environ}
    env.update(GIT_TERMINAL_PROMPT="0", GIT_ALLOW_PROTOCOL="https", GIT_LITERAL_PATHSPECS="1",
               GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_COUNT="1",
               GIT_CONFIG_KEY_0="http.https://github.com/.extraheader",
               GIT_CONFIG_VALUE_0=f"Authorization: Basic {auth}")

    def git(*args, data=b""):
        return subprocess.run(["git", *args], cwd=directory, env=env, input=data,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                              check=True, timeout=300).stdout
    return git


def source_files(git, revision):
    # A bare index lets check-attr see .gitattributes without checking out code.
    git("read-tree", revision)
    files = {}
    for entry in git("ls-tree", "-rz", revision).split(b"\0"):
        if not entry.startswith((b"100644 ", b"100755 ")):
            continue  # No symlinks or submodules.
        info, path = entry.split(b"\t", 1)
        files[path] = info.split()[2].decode("ascii")
    if not files:
        return

    raw = git("check-attr", "--cached", "-z", "--stdin", *ATTRIBUTES,
              data=b"\0".join(files) + b"\0")
    fields = iter(raw.split(b"\0"))
    attrs = {}
    for path, key, value in zip(fields, fields, fields):
        if value != b"unspecified":
            attrs.setdefault(path, {})[key.decode()] = os.fsdecode(value)
    for path, blob in files.items():
        filename = os.fsdecode(path)
        language = classify(filename, attrs.get(path, {}))
        if language:
            yield filename, blob, language


def attributed_lines(git, revision, path, commits):
    # Incremental headers are SHA, original line, current line, number of lines.
    result = git("blame", "--no-textconv", "-w", "--incremental", revision, "--", path)
    lines = set()
    for sha, start, length in re.findall(rb"^([a-f0-9]{40}) \d+ (\d+) (\d+)$", result, re.M):
        if sha.decode() in commits:
            lines.update(range(int(start), int(start) + int(length)))
    return lines


def count_lines(git, revision, commits):
    totals = Counter()
    for path, blob, language in source_files(git, revision):
        raw = git("cat-file", "blob", blob)
        if generated(raw):
            continue
        mine = attributed_lines(git, revision, path, commits)
        if not mine:
            continue
        if language == "Jupyter Notebook":
            totals.update(lang for line, lang, _ in code_lines(raw) if line in mine)
        else:
            n = sum(1 for line, text in enumerate(raw.split(b"\n"), 1)
                    if line in mine and text.strip())
            if n:
                totals[language] += n
    return totals


def collect(repository, revision, commits):
    if not re.fullmatch(r"[\w.-]+/[\w.-]+", repository, re.ASCII) or not re.fullmatch(r"[0-9a-f]{40}", revision):
        raise ValueError("Invalid GitHub snapshot")
    with tempfile.TemporaryDirectory() as directory:
        git = git_runner(directory, os.environ["GH_TOKEN"])
        # Keep the entire default-branch history but fetch large blobs only on demand.
        git("clone", "--quiet", "--bare", "--single-branch", "--no-tags",
            "--filter=blob:limit=2m", f"https://github.com/{repository}.git", ".")
        return count_lines(git, revision, set(commits))


if __name__ == "__main__":
    try:
        json.dump(collect(**json.load(sys.stdin)), sys.stdout)
    except Exception:
        # Private repository names and paths can appear in subprocess exceptions.
        sys.exit("Could not attribute source lines.")
