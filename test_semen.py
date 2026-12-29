import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from semen import DIAGNOSTICS, Interpreter, LanguageError
from tools.export_diagnostics import render


ROOT = Path(__file__).resolve().parent


class SemenTests(unittest.TestCase):
    def run_source(self, source):
        output = []
        Interpreter(output.append).run(source)
        return output

    def test_precedence(self):
        self.assertEqual(self.run_source("print 2+3*4; print (2+3)*4; print -2*3;"), ["14", "20", "-6"])

    def test_division(self):
        self.assertEqual(self.run_source("print -7/3; print -7%3; print 7/3;"), ["-3", "2", "2"])

    def test_literals(self):
        self.assertEqual(self.run_source('print "a" + "b"; print true; print false; print nil;'), ["ab", "true", "false", "nil"])

    def test_strings(self):
        self.assertEqual(self.run_source(r'print "hello\nworld"; print "\u263a";'), ["hello\nworld", "☺"])

    def test_equality(self):
        self.assertEqual(self.run_source("print 1==true; print 1!=true; print nil==nil;"), ["false", "true", "true"])

    def test_logic(self):
        self.assertEqual(self.run_source("print false && missing; print true || missing; print !false;"), ["false", "true", "true"])

    def test_branch_scope(self):
        self.assertEqual(self.run_source("let x=1; if true { let x=2; print x; } else { print 9; } print x;"), ["2", "1"])

    def test_else(self):
        self.assertEqual(self.run_source("if false { print 1; } else { print 2; }"), ["2"])

    def test_loop(self):
        self.assertEqual(self.run_source("let i=0; while i<3 { let x=i*2; print x; i=i+1; }"), ["0", "2", "4"])

    def test_recursion(self):
        self.assertEqual(self.run_source("print f(5); fn f(n) { if n<=1 {return 1;} return n*f(n-1); }"), ["120"])

    def test_globals(self):
        self.assertEqual(self.run_source("let x=3; fn f() { x=x+1; return x; } print f(); print x;"), ["4", "4"])

    def test_lexical_not_dynamic_scope(self):
        self.assertEqual(self.run_source("let x=1; fn f() {return x;} fn g(x) {return f();} print g(9);"), ["1"])

    def test_nil_return(self):
        self.assertEqual(self.run_source("fn f() {} fn g() {return;} print f(); print g();"), ["nil", "nil"])

    def test_comment(self):
        self.assertEqual(self.run_source("// test\nprint 7; // test"), ["7"])

    def test_errors(self):
        cases = [
            ("print 1/0;", "division by zero"),
            ("print x;", "undefined variable"),
            ("print true+1;", "requires integers"),
            ("if 1 {}", "expected a boolean"),
            ("let x=1; let x=2;", "already declared"),
            ("x=1;", "undefined variable"),
            ("return 1;", "return outside"),
            ("fn f(x,x) {}", "duplicate parameter"),
            ("fn f() {} fn f() {}", "already declared"),
            ("fn f(x) {} f();", "expects 1 argument, got 0"),
            ("f();", "undefined function"),
            ("print 1; print 2", "expected ';'"),
            ("while true {", "expected '}'"),
            ("print @;", "unexpected character"),
            ('print "\\q";', "invalid string"),
            ("if true { fn f() {} }", "top level"),
            ("if true { let x=1; } print x;", "undefined variable"),
        ]
        for source, expected in cases:
            with self.subTest(source=source):
                with self.assertRaisesRegex(LanguageError, expected):
                    self.run_source(source)

    def test_source_location(self):
        with self.assertRaisesRegex(LanguageError, r"2:7: undefined variable"):
            self.run_source("// comment\nprint unknown;")

    def test_readable_shared_cases(self):
        cases = json.loads((Path(__file__).parent / "tests/readable_cases.json").read_text(encoding="utf-8"))
        for case in cases:
            with self.subTest(name=case["name"]):
                if "error" in case:
                    with self.assertRaises(LanguageError) as ctx:
                        self.run_source(case["source"])
                    self.assertIn(case["error"], str(ctx.exception))
                else:
                    self.assertEqual(self.run_source(case["source"]), case["output"])

    def test_diagnostic_catalog(self):
        browser = (ROOT / "docs/diagnostics.mjs").read_text(encoding="utf-8")
        self.assertEqual(browser, render(), "Run python3 tools/export_diagnostics.py")

    def test_diagnostics_and_working_examples(self):
        cases = json.loads((ROOT / "tests/diagnostics.json").read_text(encoding="utf-8"))
        self.assertEqual({case["code"] for case in cases}, set(DIAGNOSTICS))
        for case in cases:
            with self.subTest(source=case["source"]):
                with self.assertRaises(LanguageError) as ctx:
                    self.run_source(case["source"])
                error = ctx.exception
                self.assertEqual(error.code, case["code"])
                self.assertEqual(str(error), case["message"])
                self.assertEqual(error.example, case["example"])
                self.assertEqual(error.selection, case.get("selection"))
                self.assertEqual(self.run_source(error.example), case["output"])

    def test_replacing_only_the_suggested_comparison(self):
        for phrase, replacement, expected in (
            ("is greater than or equal to", "is at least", ["false", "true", "true"]),
            ("is less than or equal to", "is at most", ["true", "true", "false"]),
            ("is equal to", "is", ["false", "true", "false"]),
        ):
            source = f"for each x in [2, 3, 4]\n    print true and x {phrase} 3\nend"
            with self.subTest(phrase=phrase):
                with self.assertRaises(LanguageError) as ctx:
                    self.run_source(source)
                start, end = ctx.exception.selection
                lines = source.splitlines()
                self.assertEqual(lines[1][start - 1:end - 1], phrase)
                lines[1] = lines[1][:start - 1] + replacement + lines[1][end - 1:]
                self.assertEqual(self.run_source("\n".join(lines)), expected)

    def test_cli_keeps_output_and_points_to_the_original_word(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "mistake.semen"
            path.write_text('print "Start"\n\tprint "x" plus 1\n', encoding="utf-8")
            result = subprocess.run([sys.executable, str(ROOT / "semen.py"), str(path)],
                                    capture_output=True, text=True)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(result.stdout, "Start\n")
        self.assertIn("2:12: can't join text and a number with 'plus'", result.stderr)
        self.assertIn('      print "x" plus 1\n                ^', result.stderr)
        self.assertIn('Working example\n  print "Total:"\n  print 42', result.stderr)


if __name__ == "__main__":
    unittest.main()
