#!/usr/bin/env python3
"""Semen: the unofficial spiritual successor to Blood (an independent parody)."""
from dataclasses import dataclass
import argparse
import json
import re
import sys
from pathlib import Path

VERSION = "0.1.1"


class LanguageError(Exception):
    pass


@dataclass(frozen=True)
class Token:
    kind: str
    value: str
    line: int
    col: int

    def fail(self, message):
        raise LanguageError(f"{self.line}:{self.col}: {message}")


PATTERN = re.compile(
    r'(?P<SPACE>[ \t\r]+)|(?P<NEWLINE>\n)|(?P<COMMENT>//[^\n]*)|'
    r'(?P<STRING>"(?:[^"\\\r\n]|\\[^\r\n])*")|(?P<NUMBER>[0-9]+)|'
    r'(?P<NAME>[A-Za-z_][A-Za-z_0-9]*)|'
    r'(?P<SYMBOL>==|!=|<=|>=|&&|\|\||[+*/%<>=!;(),{}-])|(?P<BAD>.)'
)
KEYWORDS = set("let fn return if else while print true false nil".split())


def lex(source):
    tokens = []
    line = col = 1
    for m in PATTERN.finditer(source):
        kind, val = m.lastgroup, m.group()
        if kind == "NEWLINE":
            line += 1
            col = 1
            continue
        t = Token(kind, val, line, col)
        col += len(val)
        if kind in {"SPACE", "COMMENT"}:
            continue
        if kind == "BAD":
            t.fail(f"unexpected character {val!r}")
        if kind == "SYMBOL" or (kind == "NAME" and val in KEYWORDS):
            t = Token(val, val, t.line, t.col)
        tokens.append(t)
    return tokens + [Token("EOF", "", line, col)]


# Expressions and statements are tuples beginning with their node type and source token.
class Parser:
    PRECEDENCE = {"||": 1, "&&": 2, "==": 3, "!=": 3, "<": 4, "<=": 4,
                  ">": 4, ">=": 4, "+": 5, "-": 5, "*": 6, "/": 6, "%": 6}

    def __init__(self, source):
        self.tokens = lex(source)
        self.i = 0
        self.in_function = False

    def peek(self):
        return self.tokens[self.i]

    def take(self):
        t = self.peek()
        if t.kind != "EOF":
            self.i += 1
        return t

    def accept(self, kind):
        return self.take() if self.peek().kind == kind else None

    def expect(self, kind):
        t = self.peek()
        if t.kind != kind:
            t.fail(f"expected {kind!r}, got {t.value or 'end of file'!r}")
        return self.take()

    def program(self):
        result = []
        while self.peek().kind != "EOF":
            result.append(self.function() if self.peek().kind == "fn" else self.statement())
        return result

    def function(self):
        t = self.expect("fn")
        name = self.expect("NAME")
        self.expect("(")
        params = []
        if self.peek().kind != ")":
            while True:
                param = self.expect("NAME")
                if param.value in params:
                    param.fail("duplicate parameter")
                params.append(param.value)
                if not self.accept(","):
                    break
        self.expect(")")
        self.in_function = True
        body = self.block()
        self.in_function = False
        return ("fn", t, name, params, body)

    def block(self):
        self.expect("{")
        result = []
        while self.peek().kind not in {"}", "EOF"}:
            result.append(self.statement())
        self.expect("}")
        return result

    def statement(self):
        t = self.peek()
        if self.accept("let"):
            name = self.expect("NAME")
            self.expect("=")
            value = self.expr()
            self.expect(";")
            return ("let", t, name, value)
        if self.accept("print"):
            value = self.expr()
            self.expect(";")
            return ("print", t, value)
        if self.accept("return"):
            if not self.in_function:
                t.fail("return outside a function")
            value = ("literal", t, None) if self.peek().kind == ";" else self.expr()
            self.expect(";")
            return ("return", t, value)
        if self.accept("if"):
            condition = self.expr()
            yes = self.block()
            no = self.block() if self.accept("else") else []
            return ("if", t, condition, yes, no)
        if self.accept("while"):
            return ("while", t, self.expr(), self.block())
        if t.kind == "NAME" and self.tokens[self.i + 1].kind == "=":
            name = self.take()
            self.take()
            value = self.expr()
            self.expect(";")
            return ("assign", t, name, value)
        if t.kind == "fn":
            t.fail("functions must be declared at top level")
        value = self.expr()
        self.expect(";")
        return ("expr", t, value)

    def expr(self, minimum=1):
        t = self.take()
        if t.kind == "NUMBER":
            try:
                value = int(t.value)
            except ValueError:
                t.fail("integer literal too large")
            left = ("literal", t, value)
        elif t.kind == "STRING":
            try:
                value = json.loads(t.value)
                value.encode("utf-8")
            except (ValueError, UnicodeError):
                t.fail("invalid string literal")
            left = ("literal", t, value)
        elif t.kind in {"true", "false", "nil"}:
            left = ("literal", t, {"true": True, "false": False, "nil": None}[t.kind])
        elif t.kind == "NAME":
            left = ("name", t)
            if self.accept("("):
                args = []
                if self.peek().kind != ")":
                    while True:
                        args.append(self.expr())
                        if not self.accept(","):
                            break
                self.expect(")")
                left = ("call", t, args)
        elif t.kind in {"-", "!"}:
            left = ("unary", t, self.expr(7))
        elif t.kind == "(":
            left = self.expr()
            self.expect(")")
        else:
            t.fail(f"expected expression, got {t.value or 'end of file'!r}")
        while self.PRECEDENCE.get(self.peek().kind, 0) >= minimum:
            op = self.take()
            right = self.expr(self.PRECEDENCE[op.kind] + 1)
            left = ("binary", op, left, right)
        return left


class Scope:
    def __init__(self, parent=None):
        self.parent = parent
        self.values = {}

    def lookup(self, token):
        env = self
        while env is not None:
            if token.value in env.values:
                return env
            env = env.parent
        token.fail(f"undefined variable {token.value!r}")

    def define(self, token, value):
        if token.value in self.values:
            token.fail(f"variable {token.value!r} already declared in this scope")
        self.values[token.value] = value


class Returned(Exception):
    def __init__(self, value):
        self.value = value


def display(value):
    if value is None:
        return "nil"
    if type(value) is bool:
        return "true" if value else "false"
    return str(value)


def boolean(token, value):
    if type(value) is not bool:
        token.fail("expected a boolean")
    return value


class Interpreter:
    def __init__(self, output=print):
        self.global_scope = Scope()
        self.functions = {}
        self.output = output

    def run(self, source):
        program = Parser(source).program()
        for node in program:
            if node[0] == "fn":
                _, _, name, params, body = node
                if name.value in self.functions:
                    name.fail(f"function {name.value!r} already declared")
                self.functions[name.value] = (params, body)
        self.execute([node for node in program if node[0] != "fn"], self.global_scope)

    def execute(self, body, env):
        for node in body:
            kind, t, *args = node
            if kind == "let":
                name, value = args
                env.define(name, self.evaluate(value, env))
            elif kind == "assign":
                name, value = args
                target = env.lookup(name)
                target.values[name.value] = self.evaluate(value, env)
            elif kind == "print":
                self.output(display(self.evaluate(args[0], env)))
            elif kind == "expr":
                self.evaluate(args[0], env)
            elif kind == "return":
                raise Returned(self.evaluate(args[0], env))
            elif kind == "if":
                cond, yes, no = args
                self.execute(yes if boolean(t, self.evaluate(cond, env)) else no, Scope(env))
            elif kind == "while":
                cond, loop = args
                while boolean(t, self.evaluate(cond, env)):
                    self.execute(loop, Scope(env))

    def evaluate(self, node, env):
        kind, t, *args = node
        if kind == "literal":
            return args[0]
        if kind == "name":
            return env.lookup(t).values[t.value]
        if kind == "call":
            if t.value not in self.functions:
                t.fail(f"undefined function {t.value!r}")
            params, body = self.functions[t.value]
            if len(params) != len(args[0]):
                t.fail(f"{t.value} expects {len(params)} arguments, got {len(args[0])}")
            values = [self.evaluate(arg, env) for arg in args[0]]
            local = Scope(self.global_scope)
            local.values.update(zip(params, values))
            try:
                self.execute(body, local)
            except Returned as result:
                return result.value
            return None
        if kind == "unary":
            value = self.evaluate(args[0], env)
            if t.kind == "!":
                return not boolean(t, value)
            if type(value) is not int:
                t.fail("unary - requires an integer")
            return -value
        left = self.evaluate(args[0], env)
        op = t.kind
        if op == "&&":
            return boolean(t, left) and boolean(t, self.evaluate(args[1], env))
        if op == "||":
            return boolean(t, left) or boolean(t, self.evaluate(args[1], env))
        right = self.evaluate(args[1], env)
        if op in {"==", "!="}:
            same = type(left) is type(right) and left == right
            return same if op == "==" else not same
        if op == "+" and type(left) is type(right) is str:
            return left + right
        if type(left) is not int or type(right) is not int:
            t.fail(f"operator {op!r} requires integers" + (" or two strings" if op == "+" else ""))
        if op in {"/", "%"} and right == 0:
            t.fail("division by zero")
        operations = {
            "+": lambda: left + right, "-": lambda: left - right,
            "*": lambda: left * right, "/": lambda: left // right,
            "%": lambda: left % right, "<": lambda: left < right,
            ">": lambda: left > right, "<=": lambda: left <= right,
            ">=": lambda: left >= right,
        }
        return operations[op]()


def main():
    parser = argparse.ArgumentParser(description="Semen — Blood walked so Semen could swim. An independent parody language.")
    parser.add_argument("file", nargs="?", type=Path, help="source file (.semen)")
    parser.add_argument("--version", action="version", version=f"Semen {VERSION}")
    args = parser.parse_args()
    if args.file is None:
        parser.error("provide a .semen source file")
    try:
        Interpreter().run(args.file.read_text(encoding="utf-8"))
    except (LanguageError, OSError, UnicodeError) as exc:
        print(f"{args.file}: {exc}", file=sys.stderr)
        return 1
    except RecursionError:
        print(f"{args.file}: nesting or recursion limit exceeded", file=sys.stderr)
        return 1
    except (ValueError, OverflowError) as exc:
        print(f"{args.file}: numeric limit exceeded: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
