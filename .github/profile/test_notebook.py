"""Synthetic notebook fixtures, without repository data."""

import json
import unittest

from notebook import code_lines


class NotebookTest(unittest.TestCase):
    def test_only_source_in_code_cells_is_counted(self):
        raw = rb'''{
          "cells": [
            {"cell_type":"markdown", "source":["print(1)"]},
            {"cell_type":"raw", "source":"print(1)"},
            {"cell_type":"code",
             "outputs":[{"source":"print(1)", "text":"x = 2"}],
             "metadata":{"source":["x = 2"]},
             "source":[
               "print(1)\n",
               "x = 2\nprint(x)\n",
               "print(\"\\n\")"
             ]},
            {"cell_type":"code", "source":"print(1)"}
          ],
          "metadata":{"kernelspec":{"name":"python3"}}
        }'''
        self.assertEqual(code_lines(raw.replace(b"\n", b"\r\n")), [
            (9, "Python", "print(1)"), (10, "Python", "x = 2"),
            (10, "Python", "print(x)"), (11, "Python", r'print("\n")'),
            (13, "Python", "print(1)"),
        ])

    def test_compact_and_fragmented_sources(self):
        raw = json.dumps({
            "metadata": {"kernelspec": {"name": "julia-1.10"}},
            "cells": [{"cell_type": "code", "source": ["x", " = 1\n\n", "x + 1"]}],
        }).encode()
        self.assertEqual(code_lines(raw), [(1, "Julia", "x = 1"), (1, "Julia", "x + 1")])

    def test_cell_languages(self):
        raw = json.dumps({
            "metadata": {"language_info": {"name": "R"}},
            "cells": [
                {"cell_type": "code", "source": "%%bash\necho test"},
                {"cell_type": "code", "source": "%%time\nmean(x)"},
                {"cell_type": "code", "source": "%%markdown\ntext"},
                {"cell_type": "code", "source": "%%script python3\nx = 1"},
                {"cell_type": "code", "source": "x <- 1"},
            ],
        }).encode()
        self.assertEqual(code_lines(raw), [
            (1, "Shell", "echo test"), (1, "R", "mean(x)"),
            (1, "Python", "x = 1"), (1, "R", "x <- 1"),
        ])

    def test_invalid_or_unidentified_input_is_skipped(self):
        for raw in (b"\xff", b"{", b"null", b'{"cells":7}',
                    b'{"cells":[1,{"cell_type":"code","source":5}]}',
                    b'{"cells":[{"cell_type":"code","source":"x"}]}'):
            self.assertEqual(code_lines(raw), [])


if __name__ == "__main__":
    unittest.main()
