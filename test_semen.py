import unittest
import json
from pathlib import Path
from semen import Interpreter, LanguageError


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
            ("fn f(x) {} f();", "expects 1 arguments"),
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


if __name__ == "__main__":
    unittest.main()
