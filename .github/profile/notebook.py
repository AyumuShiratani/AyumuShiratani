"""Map Jupyter code to the physical JSON lines attributed by git blame."""

import json
import re


class _Located(str):
    line: int


def _decode(raw):
    # The pure Python JSON scanner lets us retain each string's position even
    # when outputs contain identical text or several values share a line.
    decoder = json.JSONDecoder()
    previous, line = 0, 1

    def located(text, start, strict):
        nonlocal previous, line
        value, end = json.decoder.scanstring(text, start, strict)
        line += text.count("\n", previous, start)
        previous = end
        result = _Located(value)
        result.line = line
        return result, end

    decoder.parse_string = located
    decoder.scan_once = json.scanner.py_make_scanner(decoder)
    return decoder.decode(raw.decode("utf-8-sig"))


_LANGUAGES = {
    lang.lower(): lang for lang in (
        "Python", "R", "Julia", "C", "C++", "C#", "F#", "Java", "Scala", "Kotlin",
        "SQL", "Shell", "PowerShell", "Ruby", "Perl", "Rust", "Go", "Swift", "Lua",
        "JavaScript", "TypeScript", "HTML", "CSS", "Cython", "MATLAB", "PHP",
    )
}
_LANGUAGES.update({
    "py": "Python", "ipython": "Python", "ir": "R", "cpp": "C++", "xcpp": "C++",
    "csharp": "C#", "fsharp": "F#", "js": "JavaScript", "node": "JavaScript",
    "nodejs": "JavaScript", "ts": "TypeScript", "deno": "TypeScript",
    "bash": "Shell", "sh": "Shell", "zsh": "Shell", "pwsh": "PowerShell",
})


def _language(name):
    if isinstance(name, str):
        key = name.strip().lower().split(" ", 1)[0]
        return _LANGUAGES.get(re.sub(r"[-_]?\d[\d.]*$", "", key))


def _field(value, key):
    return value.get(key) if isinstance(value, dict) else None


def _source_lines(source):
    # nbformat allows a string or arbitrary string fragments joined with "".
    parts = source if isinstance(source, list) else [source]
    if not all(isinstance(part, _Located) for part in parts):
        return
    pending = []
    for part in parts:
        for chunk in part.splitlines(keepends=True):
            if not pending:
                start = part.line
            pending.append(chunk)
            if chunk.endswith(("\r", "\n")):
                yield start, "".join(pending).rstrip("\r\n")
                pending.clear()
    if pending:
        yield start, "".join(pending)


def code_lines(raw: bytes) -> list[tuple[int, str, str]]:
    """Return physical line, language and nonblank source for each code line."""
    try:
        notebook = _decode(raw)
    except (ValueError, RecursionError):
        return []
    cells = _field(notebook, "cells")
    if not isinstance(cells, list):
        return []
    metadata = notebook.get("metadata")
    kernel = _field(metadata, "kernelspec")
    default = (_language(_field(_field(metadata, "language_info"), "name"))
               or _language(_field(kernel, "language")) or _language(_field(kernel, "name")))
    result = []
    for cell in cells:
        if _field(cell, "cell_type") != "code":
            continue
        vscode = _field(cell.get("metadata"), "vscode")
        language = _language(_field(vscode, "languageId")) or default
        for index, (line, source) in enumerate(_source_lines(cell.get("source"))):
            if index == 0 and source.startswith("%%"):
                magic, *args = source[2:].lower().split() or [""]
                if magic == "script" and args:
                    magic = args[0]
                if magic not in {"time", "timeit", "capture", "prun", "debug"}:
                    language = _language(magic)
                continue
            if language and source.strip():
                result.append((line, language, source))
    return result
