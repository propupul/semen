#!/usr/bin/env python3
"""Semen: the unofficial spiritual successor to Blood (an independent parody)."""
from dataclasses import dataclass
import argparse
import json
import re
import sys
from pathlib import Path

VERSION = "0.2.1"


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
    r'(?P<SYMBOL>==|!=|<=|>=|&&|\|\||[+*/%<>=!;(),{}\[\]-])|(?P<BAD>.)'
)
KEYWORDS = set("let fn return if else while print true false nil".split())


def lex(source, keep_newlines=False):
    tokens = []
    line = col = 1
    for m in PATTERN.finditer(source):
        kind, val = m.lastgroup, m.group()
        if kind == "NEWLINE":
            if keep_newlines:
                tokens.append(Token("NEWLINE", val, line, col))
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

    def __init__(self, source, tokens=None):
        self.tokens = lex(source) if tokens is None else tokens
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

    def operator(self):
        return self.peek().kind, 1

    def unary(self, token):
        return token.kind if token.kind in {"-", "!"} else None

    def validate_name(self, token):
        pass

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
        elif self.unary(t):
            op = Token(self.unary(t), t.value, t.line, t.col)
            left = ("unary", op, self.expr(3 if t.value == "not" else 7))
        elif t.kind == "NAME":
            self.validate_name(t)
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
        elif t.kind == "[":
            values = []
            if self.peek().kind != "]":
                while True:
                    values.append(self.expr())
                    if not self.accept(","):
                        break
            self.expect("]")
            left = ("list", t, values)
        elif t.kind == "(":
            left = self.expr()
            self.expect(")")
        else:
            t.fail(f"expected expression, got {t.value or 'end of file'!r}")
        while True:
            kind, count = self.operator()
            if self.PRECEDENCE.get(kind, 0) < minimum:
                break
            first = self.take()
            for _ in range(count - 1):
                self.take()
            op = Token(kind, first.value, first.line, first.col)
            right = self.expr(self.PRECEDENCE[kind] + 1)
            left = ("binary", op, left, right)
        return left


class ReadableParser(Parser):
    # Longest words first: "is at least" is one operator, not three.
    PHRASES = [
        (("is", "at", "least"), ">="), (("is", "at", "most"), "<="),
        (("is", "greater", "than"), ">"), (("is", "less", "than"), "<"),
        (("is", "not"), "!="), (("divided", "by"), "/"),
        (("is",), "=="), (("plus",), "+"), (("minus",), "-"),
        (("times",), "*"), (("modulo",), "%"), (("and",), "&&"), (("or",), "||"),
    ]
    RESERVED = set("be set to define otherwise end for each in is at least most greater less than not plus minus times divided by modulo and or".split())

    def word(self, value):
        t = self.peek()
        return t.value == value and t.kind in {"NAME", value}

    def accept_word(self, value):
        return self.take() if self.word(value) else None

    def need_word(self, value, context=""):
        if not self.word(value):
            self.peek().fail(f"expected {value!r}" + (f" {context}" if context else ""))
        return self.take()

    def validate_name(self, token):
        if token.value in self.RESERVED:
            token.fail(f"{token.value!r} is a reserved word in readable syntax; choose another name")

    def name(self):
        t = self.expect("NAME")
        self.validate_name(t)
        return t

    def operator(self):
        for words, kind in self.PHRASES:
            end = self.i + len(words)
            if tuple(t.value for t in self.tokens[self.i:end]) == words:
                return kind, len(words)
        return super().operator()

    def unary(self, token):
        return "!" if token.kind == "NAME" and token.value == "not" else super().unary(token)

    def skip_lines(self):
        while self.accept("NEWLINE"):
            pass

    def line_end(self, header=False):
        if self.accept("NEWLINE"):
            self.skip_lines()
        elif self.peek().kind != "EOF" or header:
            self.peek().fail("expected the end of this line; put each instruction on its own line")

    def program(self):
        self.skip_lines()
        result = []
        while self.peek().kind != "EOF":
            result.append(self.function() if self.word("define") else self.statement())
        return result

    def body(self, opening, allow_otherwise=False):
        result = []
        while not self.word("end") and not (allow_otherwise and self.word("otherwise")):
            if self.peek().kind == "EOF":
                opening.fail(f"missing 'end' for this {opening.value} block")
            result.append(self.statement())
        return result

    def close(self):
        self.need_word("end")
        self.line_end()

    def function(self):
        t = self.need_word("define")
        name = self.name()
        self.expect("(")
        params = []
        if self.peek().kind != ")":
            while True:
                param = self.name()
                if param.value in params:
                    param.fail("duplicate parameter")
                params.append(param.value)
                if not self.accept(","):
                    break
        self.expect(")")
        self.line_end(header=True)
        self.in_function = True
        body = self.body(t)
        self.in_function = False
        self.close()
        return ("fn", t, name, params, body)

    def statement(self):
        t = self.peek()
        if self.accept("let"):
            name = self.name()
            self.need_word("be", "after the variable name")
            value = self.expr()
            self.line_end()
            return ("let", t, name, value)
        if self.accept_word("set"):
            name = self.name()
            self.need_word("to", "after the variable name")
            value = self.expr()
            self.line_end()
            return ("assign", t, name, value)
        if self.accept("print"):
            value = self.expr()
            self.line_end()
            return ("print", t, value)
        if self.accept("return"):
            if not self.in_function:
                t.fail("return outside a function")
            value = ("literal", t, None) if self.peek().kind in {"NEWLINE", "EOF"} else self.expr()
            self.line_end()
            return ("return", t, value)
        if self.accept("if"):
            condition = self.expr()
            self.line_end(header=True)
            yes = self.body(t, allow_otherwise=True)
            no = []
            if self.accept_word("otherwise"):
                self.line_end(header=True)
                no = self.body(t)
            self.close()
            return ("if", t, condition, yes, no)
        if self.accept("while"):
            condition = self.expr()
            self.line_end(header=True)
            loop = self.body(t)
            self.close()
            return ("while", t, condition, loop)
        if self.accept_word("for"):
            self.need_word("each", "after 'for'")
            name = self.name()
            self.need_word("in", "after the loop variable")
            items = self.expr()
            self.line_end(header=True)
            loop = self.body(t)
            self.close()
            return ("for", t, name, items, loop)
        if self.word("define") or t.kind == "fn":
            t.fail("functions must be declared at top level; use 'define name(...)'")
        if self.word("otherwise") or self.word("end"):
            t.fail(f"unexpected {t.value!r}; check which block it belongs to")
        value = self.expr()
        self.line_end()
        return ("expr", t, value)


def parse_source(source):
    tokens = lex(source, keep_newlines=True)
    # Older valid sources retain their original syntax and whitespace behavior.
    if any(t.kind in {";", "{", "}"} for t in tokens):
        return Parser(source, [t for t in tokens if t.kind != "NEWLINE"]).program()
    return ReadableParser(source, tokens).program()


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
        token.fail(f"undefined variable {token.value!r}; create it before using it")

    def define(self, token, value):
        if token.value in self.values:
            token.fail(f"variable {token.value!r} already declared in this scope")
        self.values[token.value] = value


class Returned(Exception):
    def __init__(self, value):
        self.value = value


def list_display(value):
    if type(value) is list:
        return "[" + ", ".join(list_display(item) for item in value) + "]"
    if type(value) is str:
        return json.dumps(value, ensure_ascii=False)
    return display(value)


def equal_values(left, right):
    if type(left) is not type(right):
        return False
    if type(left) is list:
        return len(left) == len(right) and all(equal_values(a, b) for a, b in zip(left, right))
    return left == right


def display(value):
    if type(value) is list:
        return list_display(value)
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
        program = parse_source(source)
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
            elif kind == "for":
                name, items, loop = args
                values = self.evaluate(items, env)
                if type(values) is not list:
                    t.fail("for each expects a list; use square brackets, such as [1, 2, 3]")
                for value in values:
                    local = Scope(env)
                    local.define(name, value)
                    self.execute(loop, local)

    def evaluate(self, node, env):
        kind, t, *args = node
        if kind == "literal":
            return args[0]
        if kind == "list":
            return [self.evaluate(item, env) for item in args[0]]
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
            same = equal_values(left, right)
            return same if op == "==" else not same
        if op == "+" and type(left) is type(right) is str:
            return left + right
        if type(left) is not int or type(right) is not int:
            t.fail(f"operator {op!r} requires integers" + (" or two strings" if op == "+" else ""))
        if op in {"/", "%"} and right == 0:
            t.fail("division by zero; choose a divisor other than zero")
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
        source = args.file.read_text(encoding="utf-8")
        Interpreter().run(source)
    except LanguageError as exc:
        print(f"{args.file}: {exc}", file=sys.stderr)
        match = re.match(r"^(\d+):(\d+): ", str(exc))
        if match:
            line, col = map(int, match.groups())
            lines = source.split("\n")
            if 1 <= line <= len(lines):
                excerpt = lines[line - 1]
                print("  " + excerpt.expandtabs(4), file=sys.stderr)
                print("  " + " " * len(excerpt[:col - 1].expandtabs(4)) + "^", file=sys.stderr)
        return 1
    except (OSError, UnicodeError) as exc:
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
