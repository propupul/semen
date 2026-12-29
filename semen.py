#!/usr/bin/env python3
"""Semen: the unofficial spiritual successor to Blood (an independent parody)."""
from dataclasses import dataclass
import argparse
import json
import re
import sys
from pathlib import Path

VERSION = "0.2.3"


# The command-line program stays self-contained. Export this catalog for the
# browser with tools/export_diagnostics.py. Each example is a complete program.
# Only token spellings (never evaluated values) go into the templates.
DIAGNOSTICS = {
    "inclusive": ("write '{replacement}' for '{phrase}'. This includes the limit itself.",
                  'let {name} be {value}\nif {name} {replacement} {value}\n    print "Match"\nend'),
    "equal_to": ("use 'is' by itself to compare values. Leave out 'equal to'.",
                 'let {name} be {value}\nif {name} is {value}\n    print "Match"\nend'),
    "lowercase": ("keywords are lowercase. Write '{keyword}' instead of '{spelling}'.", '{block}'),
    "index": ("Semen can't select a list item by position yet. Use 'for each' to visit every item.",
              'let names be ["Ada", "Bob"]\nfor each name in names\n    print name\nend'),
    "length": ("'length of' isn't supported yet. Start at zero and count once for each item.",
               'let count be 0\nfor each item in [1, 2]\n    set count to count plus 1\nend\nprint count'),
    "arguments": ("'{name}' needs {expected} {unit} inside the parentheses. You gave it {given}.",
                  'define {name}({params})\n    return {result}\nend\nprint {name}({values})'),
    "classic_arguments": ("{name} expects {expected} {unit}, got {given}. Check the values inside the parentheses.",
                          'fn {name}({params}) {{ return {result}; }}\nprint {name}({values});'),
    "classic_semicolon": ("expected ';' at the end of the previous instruction. Add a semicolon there.",
                          'if true {{ print 1; }}'),
    "classic_close": ("expected '}}' to close this block. Add a closing brace after its last instruction.",
                      'if true {{ print 1; }}'),
    "classic_open": ("expected '{{' before the first instruction in this block.",
                     'if true {{ print 1; }}'),
    "classic_equals": ("expected '=' after the variable name in classic syntax.",
                       'let score = 5;\nprint score;'),
    "classic_paren": ("expected ')' after the last value. Separate values with commas.",
                      'print (2 + 3) * 4;'),
    "classic_list": ("expected ']' after the final list item. Separate items with commas.",
                     'print [1, 2, 3];'),
    "then_than": ("Did you mean 'is {direction} than'? Change 'then' to 'than'.",
                  'if 5 is {direction} than 3\n    print "Yes"\nend'),
    "missing_than": ("write 'is {direction} than' to compare two numbers.",
                     'print 5 is {direction} than 3'),
    "missing_is": ("start this comparison with 'is'. Try 'is {direction} than'.",
                   'print 5 is {direction} than 3'),
    "at_least": ("Did you mean 'is at least'? Use it to include the limit itself.",
                 'print 90 is at least 90'),
    "divided_by": ("write 'divided by' before the number you want to divide by.",
                   'print 12 divided by 3'),
    "compare": ("to compare values, use 'is' in place of '='.",
                'let {name} be {value}\nif {name} is {value}\n    print "Match"\nend'),
    "assignment": ("use 'let' to create a name or 'set' to change its value.",
                   'let {name} be 1\nset {name} to 2\nprint {name}'),
    "let_be": ("expected 'be' after the variable name. Use 'let' to give it a value.",
               'let {name} be {value}\nprint {name}'),
    "set_to": ("expected 'to' after the name you want to change.",
               'let {name} be 0\nset {name} to {value}\nprint {name}'),
    "first_set": ("undefined variable '{name}'. 'set' changes an existing value. Create it with 'let' first.",
                  'let {name} be {value}\nprint {name}'),
    "unknown_name": ("undefined variable '{name}'. Check the spelling or create it with 'let' before using it.",
                     'let {name} be 5\nprint {name}'),
    "repeat_let": ("'{name}' already has a value here. Use 'set' to change it.",
                   'let {name} be 1\nset {name} to 2\nprint {name}'),
    "name": ("a name must start with a letter or an underscore. Use a name like 'score'.",
             'let score be 10\nprint score'),
    "reserved": ("'{name}' is a reserved word. Choose a different name, like 'score'.",
                 'let score be 10\nprint score'),
    "no_value": ("a value is missing. Add a number, a name or text in double quotes.",
                 'let score be 10\nprint score'),
    "empty_print": ("what should 'print' show? Add text in double quotes or a value.",
                    'print "Hello"'),
    "print_many": ("'print' shows one value per line. Use a separate 'print' for each value.",
                   'print "Total:"\nprint 42'),
    "mixed_plus": ("can't join text and a number with '{op}'. To show both, print them on separate lines.",
                   'print "Total:"\nprint 42'),
    "plus": ("'{op}' needs two whole numbers or two pieces of text.",
             'print 2 plus 3\nprint "Hi" plus "!"'),
    "numbers": ("'{op}' needs a whole number on each side. Remove any quotes around numbers.",
                'print 8 {op} 2'),
    "logic": ("'{op}' needs true or false. Compare values to get a true or false answer.",
              'print true {op} false'),
    "negate": ("'{op}' needs a true or false value.", 'print {op} false'),
    "negative": ("use a minus sign only before a whole number.", 'print -3'),
    "zero": ("division by zero is undefined. Choose a number other than zero after '{op}'.",
             'print 12 {op} 3'),
    "condition": ("expected a boolean. The condition after '{head}' must be true or false. Try a comparison.",
                  '{block}'),
    "no_condition": ("'{head}' needs a condition on the same line.",
                     '{block}'),
    "end": ("missing 'end' for this {head} block. Add 'end' on its own line after the last instruction.",
            '{block}'),
    "extra_end": ("unexpected 'end'. Each block needs just one closing 'end'.",
                  'if true\n    print "Hello"\nend'),
    "otherwise": ("unexpected 'otherwise'. Put it inside an 'if' block before its 'end'.",
                  'if true\n    print "Yes"\notherwise\n    print "No"\nend'),
    "else": ("write 'otherwise' on its own line for the alternative branch.",
             'if false\n    print "Yes"\notherwise\n    print "No"\nend'),
    "otherwise_if": ("put the second 'if' on a new line after 'otherwise'. Close both decisions with 'end'.",
                     'let n be 2\nif n is 1\n    print "One"\notherwise\n    if n is 2\n        print "Two"\n    end\nend'),
    "semicolon": ("remove the semicolon. In readable code, put each instruction on its own line.",
                  'let x be 5\nprint x'),
    "brace": ("remove the braces. Start the next instruction on a new line and close the block with 'end'.",
              'if true\n    print "Hello"\nend'),
    "colon": ("remove the colon. Start the next instruction on a new line and close the block with 'end'.",
              'if true\n    print "Hello"\nend'),
    "lines": ("expected the end of this line. Put each instruction on its own line.",
              'print 1\nprint 2'),
    "quote": ("this text needs a closing double quote on the same line.", 'print "Hello"'),
    "single_quote": ("put text inside double quotes.", 'print "Hello"'),
    "decimal": ("only whole numbers are supported. Use whole units such as cents.",
                'let cents be 1250\nprint cents'),
    "list_comma": ("expected ']' or a comma between list items. Separate items with commas.",
                   'print [1, 2, 3]'),
    "list_close": ("close the list with ']' on the same line.", 'print [1, 2, 3]'),
    "list_tail": ("a list item is missing. Remove the extra comma or add a value.", 'print [1, 2]'),
    "paren": ("close the parentheses with ')' on the same line. Separate arguments with commas.",
              'print (2 plus 3) times 4'),
    "each": ("write 'for each' followed by a name, 'in' and a list.",
             'for each item in [1, 2]\n    print item\nend'),
    "in": ("put 'in' before the list to visit each item.",
           'for each item in [1, 2]\n    print item\nend'),
    "not_list": ("for each expects a list. Put the items inside square brackets.",
                 'for each item in [1, 2]\n    print item\nend'),
    "return": ("return outside a function. Put 'return' inside 'define' or use 'print' to show a value.",
               'define double(n)\n    return n times 2\nend\nprint double(3)'),
    "function": ("put parentheses after the function name, even if it takes no values.",
                 'define greet()\n    print "Hello"\nend\ngreet()'),
    "unknown_function": ("undefined function '{name}'. Check the spelling or create it with 'define'.",
                         'define {name}()\n    print "Hello"\nend\n{name}()'),
    "duplicate_param": ("duplicate parameter '{name}'. Give each input a different name.",
                        'define sum(a, b)\n    return a plus b\nend\nprint sum(1, 2)'),
}

BLOCK_EXAMPLES = {
    "if": 'let age be 18\nif age is at least 18\n    print "Welcome"\nend',
    "while": 'let n be 1\nwhile n is greater than 0\n    print n\n    set n to n minus 1\nend',
    "for": 'for each item in [1, 2]\n    print item\nend',
    "define": 'define greet()\n    print "Hello"\nend\ngreet()',
}


# Match token spellings at the first parse failure, never arbitrary source text.
# Each rule records where parsing stopped and where to point within the phrase.
# Put longer patterns before their prefixes.
def phrase_hint(phrase, failed, point, code, **fields):
    return {"words": phrase.split(), "failed": failed, "point": point,
            "code": code, "fields": fields}


PHRASE_HINTS = [
    phrase_hint("is equal to", 2, 1, "equal_to"),
    phrase_hint("length of", 1, 0, "length"),
    phrase_hint("is at lease", 1, 2, "at_least"),
    phrase_hint("is at lest", 1, 2, "at_least"),
    phrase_hint("divided", 0, 0, "divided_by"),
]
for direction, replacement in (("greater", "is at least"), ("less", "is at most")):
    PHRASE_HINTS.extend([
        phrase_hint(f"is {direction} than or equal to", 3, 3, "inclusive", replacement=replacement),
        phrase_hint(f"is {direction} then", 1, 2, "then_than", direction=direction),
        phrase_hint(f"is {direction}", 1, 2, "missing_than", direction=direction),
        phrase_hint(f"{direction} than", 0, 0, "missing_is", direction=direction),
    ])

STATEMENT_EXAMPLES = {
    **BLOCK_EXAMPLES,
    "let": 'let score be 5\nprint score',
    "set": 'let score be 1\nset score to 2\nprint score',
    "print": 'print "Hello"',
    "return": 'define double(n)\n    return n times 2\nend\nprint double(3)',
}
CLASSIC_EXPECTED = {
    ";": "classic_semicolon", "}": "classic_close", "{": "classic_open",
    "=": "classic_equals", ")": "classic_paren", "]": "classic_list",
}


class LanguageError(Exception):
    def __init__(self, message, *, code=None, example=None, token=None, selection=None):
        super().__init__(message)
        self.selection = selection
        self.token = token
        self.code = code
        self.example = example


def problem(token, code, *, selection=None, **fields):
    message, example = DIAGNOSTICS[code]
    explanation = message.format(**fields)
    if len(fields.get("name", "")) > 64:
        fields["name"] = "score"
    if code in {"arguments", "classic_arguments"} and fields["expected"] > 12:
        fields["name"] = "smallExample"
        example = "// A smaller example with one value\n" + example
    raise LanguageError(f"{token.line}:{token.col}: {explanation}",
                        code=code, example=example.format(**fields), token=token, selection=selection) from None


def sample_value(token):
    # Never execute the right-hand side to build a suggestion.
    if token.kind in {"NUMBER", "true", "false", "nil"} and len(token.value) <= 12:
        return token.value
    if token.kind == "STRING":
        if len(token.value) <= 128:
            try:
                json.loads(token.value).encode("utf-8")
                return token.value  # Keep the original JSON quotes and escapes.
            except (ValueError, UnicodeError):
                pass
        return '"Example"'
    return "3"


def wrong_arity(token, expected, given, readable):
    # Keep the standalone teaching example small even for huge definitions.
    count = expected if expected <= 12 else 1
    params = [f"x{i + 1}" for i in range(count)]
    unit = "value" if readable else "argument"
    problem(token, "arguments" if readable else "classic_arguments",
            name=token.value, expected=expected, given=given,
            unit=unit if expected == 1 else unit + "s",
            params=", ".join(params), values=", ".join(str(i + 1) for i in range(count)),
            result=params[0] if params else "1")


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
            if val == '"':
                problem(t, "quote")
            if val == "'":
                problem(t, "single_quote")
            if val == ":":
                problem(t, "colon")
            if val == "." and m.end() < len(source) and source[m.end()].isdigit():
                problem(t, "decimal")
            t.fail(f"unexpected character {val!r}")
        if kind == "SYMBOL" or (kind == "NAME" and val in KEYWORDS):
            t = Token(val, val, t.line, t.col)
        tokens.append(t)
    return tokens + [Token("EOF", "", line, col)]


# Expressions and statements are tuples beginning with their node type and source token.
class Parser:
    readable = False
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
            if self.readable:
                if kind == "]":
                    problem(t, "list_close" if t.kind in {"NEWLINE", "EOF"} else "list_comma")
                if kind == ")":
                    problem(t, "paren")
                if kind == "(":
                    problem(t, "function")
                if kind == "NAME":
                    if t.kind in KEYWORDS:
                        problem(t, "reserved", name=t.value)
                    problem(t, "name")
            elif kind in CLASSIC_EXPECTED:
                problem(t, CLASSIC_EXPECTED[kind])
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
                    if self.readable and self.peek().kind in {"]", ","}:
                        problem(self.peek(), "list_tail")
                    values.append(self.expr())
                    if not self.accept(","):
                        break
            self.expect("]")
            left = ("list", t, values)
        elif t.kind == "(":
            left = self.expr()
            self.expect(")")
        else:
            if self.readable:
                if t.kind in {";", "{", "}"}:
                    problem(t, "semicolon" if t.kind == ";" else "brace")
                if t.kind in {"NEWLINE", "EOF", ")", "]"}:
                    problem(t, "no_value")
            t.fail(f"expected expression, got {t.value or 'end of file'!r}")
        while True:
            kind, count = self.operator()
            if self.PRECEDENCE.get(kind, 0) < minimum:
                break
            first = self.take()
            spelling = " ".join([first.value] + [self.take().value for _ in range(count - 1)])
            op = Token(kind, spelling, first.line, first.col)
            right = self.expr(self.PRECEDENCE[kind] + 1)
            left = ("binary", op, left, right)
        return left


class ReadableParser(Parser):
    readable = True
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
            if value in {"be", "to"}:
                after = self.i + int(self.peek().kind == "=")
                problem(self.peek(), "let_be" if value == "be" else "set_to",
                        name=self.tokens[self.i - 1].value, value=sample_value(self.tokens[after]))
            if value in {"in", "each"}:
                problem(self.peek(), value)
            self.peek().fail(f"expected {value!r}" + (f" {context}" if context else ""))
        return self.take()

    def validate_name(self, token):
        if token.value in self.RESERVED:
            problem(token, "reserved", name=token.value)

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

    def line_end(self):
        if self.accept("NEWLINE"):
            self.skip_lines()
        elif self.peek().kind != "EOF":
            t = self.peek()
            if t.kind in {";", "{", "}"}:
                problem(t, "semicolon" if t.kind == ";" else "brace")
            prev = self.tokens[self.i - 1]
            if t.kind == "=" and prev.value not in self.RESERVED:
                problem(t, "compare", name=prev.value if prev.kind == "NAME" else "x",
                        value=sample_value(self.tokens[self.i + 1]))
            problem(t, "lines")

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
                problem(opening, "end", head=opening.value, block=BLOCK_EXAMPLES[opening.value])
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
                    problem(param, "duplicate_param", name=param.value)
                params.append(param.value)
                if not self.accept(","):
                    break
        self.expect(")")
        self.line_end()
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
            if self.peek().kind in {"NEWLINE", "EOF"}:
                problem(self.peek(), "empty_print")
            value = self.expr()
            if self.peek().kind == ",":
                problem(self.peek(), "print_many")
            self.line_end()
            return ("print", t, value)
        if self.accept("return"):
            if not self.in_function:
                problem(t, "return")
            value = ("literal", t, None) if self.peek().kind in {"NEWLINE", "EOF"} else self.expr()
            self.line_end()
            return ("return", t, value)
        if t.kind in {"if", "while"} and self.tokens[self.i + 1].kind in {"NEWLINE", "EOF"}:
            problem(t, "no_condition", head=t.value, block=BLOCK_EXAMPLES[t.value])
        if self.accept("if"):
            condition = self.expr()
            self.line_end()
            yes = self.body(t, allow_otherwise=True)
            no = []
            if self.accept_word("otherwise"):
                if self.peek().kind == "if":
                    problem(self.peek(), "otherwise_if")
                self.line_end()
                no = self.body(t)
            self.close()
            return ("if", t, condition, yes, no)
        if self.accept("while"):
            condition = self.expr()
            self.line_end()
            loop = self.body(t)
            self.close()
            return ("while", t, condition, loop)
        if self.accept_word("for"):
            self.need_word("each", "after 'for'")
            name = self.name()
            self.need_word("in", "after the loop variable")
            items = self.expr()
            self.line_end()
            loop = self.body(t)
            self.close()
            return ("for", t, name, items, loop)
        if self.word("define") or t.kind == "fn":
            t.fail("functions must be declared at top level; use 'define name(...)'")
        if self.word("otherwise") or self.word("end") or self.word("else"):
            problem(t, "extra_end" if self.word("end") else t.value)
        if t.kind == "NAME" and t.value not in self.RESERVED and self.tokens[self.i + 1].kind == "=":
            problem(self.tokens[self.i + 1], "assignment", name=t.value)
        value = self.expr()
        self.line_end()
        return ("expr", t, value)


def explain_readable_failure(tokens, error):
    """Refine only a matching local failure. Leave valid identifiers alone."""
    if error.code not in {"reserved", "lines", "paren", "list_comma"}:
        return
    i = tokens.index(error.token)
    prev = tokens[i - 1] if i else None
    if prev and error.code == "lines" and (i == 1 or tokens[i - 2].kind == "NEWLINE"):
        key = prev.value.lower()
        if key != prev.value and key in STATEMENT_EXAMPLES:
            problem(prev, "lowercase", keyword=key, spelling=prev.value, block=STATEMENT_EXAMPLES[key])
    if prev and error.token.kind == "[" and prev.kind in {"NAME", "]", ")"}:
        problem(error.token, "index")
    for rule in PHRASE_HINTS:
        start = i - rule["failed"]
        if start < 0 or (rule["failed"] == 0 and error.code == "reserved"):
            continue
        words = rule["words"]
        end = start + len(words)
        if [t.value for t in tokens[start:end]] != words:
            continue
        fields = dict(rule["fields"])
        if rule["code"] in {"inclusive", "equal_to"}:
            left = tokens[start - 1] if start else None
            fields["name"] = left.value if left and left.kind == "NAME" and left.value not in ReadableParser.RESERVED else "x"
            right = tokens[end]
            fields["value"] = sample_value(right) if right.kind == "NUMBER" or rule["code"] == "equal_to" else "3"
            fields["phrase"] = " ".join(words)
            last = tokens[end - 1]
            fields["selection"] = [tokens[start].col, last.col + len(last.value)]
        problem(tokens[start + rule["point"]], rule["code"], **fields)


def _prefer_readable_error(tokens):
    # Only consulted after a classic parse has failed. A trailing semicolon
    # must not turn a readable declaration into a request to write '='.
    if any(t.kind == "fn" or (t.kind == "let" and i + 2 < len(tokens) and tokens[i + 2].kind == "=")
           for i, t in enumerate(tokens)):
        return False
    markers = {"be", "set", "define", "otherwise", "end", "each", "is",
               "plus", "minus", "times", "divided", "modulo", "and", "or", "not"}
    if any(t.kind == "NAME" and t.value in markers for t in tokens):
        return True
    if any(t.kind in {"=", "{", "}"} for t in tokens):
        return False
    return all(tokens[i + 1].kind in {"NEWLINE", "EOF"}
               for i, t in enumerate(tokens) if t.kind == ";")


def _parse(source):
    tokens = lex(source, keep_newlines=True)
    if any(t.kind in {";", "{", "}"} for t in tokens):
        try:
            classic = Parser(source, [t for t in tokens if t.kind != "NEWLINE"])
            return classic.program(), False
        except LanguageError:
            if not _prefer_readable_error(tokens):
                raise
    try:
        return ReadableParser(source, tokens).program(), True
    except LanguageError as error:
        explain_readable_failure(tokens, error)
        raise


def parse_source(source):
    return _parse(source)[0]


class Scope:
    def __init__(self, parent=None):
        self.parent = parent
        self.values = {}

    def lookup(self, token, readable=False, assignment=None):
        env = self
        while env is not None:
            if token.value in env.values:
                return env
            env = env.parent
        if readable:
            if assignment is not None:
                problem(token, "first_set", name=token.value, value=sample_value(assignment))
            problem(token, "unknown_name", name=token.value)
        token.fail(f"undefined variable {token.value!r}; create it before using it")

    def define(self, token, value, readable=False):
        if token.value in self.values:
            if readable:
                problem(token, "repeat_let", name=token.value)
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


def boolean(token, value, readable=False):
    if type(value) is not bool:
        if readable:
            if token.kind in {"if", "while"}:
                problem(token, "condition", head=token.value, block=BLOCK_EXAMPLES[token.value])
            problem(token, "negate" if token.kind == "!" else "logic", op=token.value)
        token.fail("expected a boolean")
    return value


class Interpreter:
    def __init__(self, output=print):
        self.global_scope = Scope()
        self.functions = {}
        self.output = output
        self.readable = True

    def run(self, source):
        program, self.readable = _parse(source)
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
                env.define(name, self.evaluate(value, env), self.readable)
            elif kind == "assign":
                name, value = args
                target = env.lookup(name, self.readable, value[1])
                target.values[name.value] = self.evaluate(value, env)
            elif kind == "print":
                self.output(display(self.evaluate(args[0], env)))
            elif kind == "expr":
                self.evaluate(args[0], env)
            elif kind == "return":
                raise Returned(self.evaluate(args[0], env))
            elif kind == "if":
                cond, yes, no = args
                self.execute(yes if boolean(t, self.evaluate(cond, env), self.readable) else no, Scope(env))
            elif kind == "while":
                cond, loop = args
                while boolean(t, self.evaluate(cond, env), self.readable):
                    self.execute(loop, Scope(env))
            elif kind == "for":
                name, items, loop = args
                values = self.evaluate(items, env)
                if type(values) is not list:
                    problem(t, "not_list")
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
            return env.lookup(t, self.readable).values[t.value]
        if kind == "call":
            if t.value not in self.functions:
                if self.readable:
                    problem(t, "unknown_function", name=t.value)
                t.fail(f"undefined function {t.value!r}")
            params, body = self.functions[t.value]
            if len(params) != len(args[0]):
                wrong_arity(t, len(params), len(args[0]), self.readable)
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
                return not boolean(t, value, self.readable)
            if type(value) is not int:
                if self.readable:
                    problem(t, "negative")
                t.fail("unary - requires an integer")
            return -value
        left = self.evaluate(args[0], env)
        op = t.kind
        if op == "&&":
            return boolean(t, left, self.readable) and boolean(t, self.evaluate(args[1], env), self.readable)
        if op == "||":
            return boolean(t, left, self.readable) or boolean(t, self.evaluate(args[1], env), self.readable)
        right = self.evaluate(args[1], env)
        if op in {"==", "!="}:
            same = equal_values(left, right)
            return same if op == "==" else not same
        if op == "+" and type(left) is type(right) is str:
            return left + right
        if type(left) is not int or type(right) is not int:
            if self.readable:
                if op == "+" and {type(left), type(right)} == {int, str}:
                    problem(t, "mixed_plus", op=t.value)
                problem(t, "plus" if op == "+" else "numbers", op=t.value)
            t.fail(f"operator {op!r} requires integers" + (" or two strings" if op == "+" else ""))
        if op in {"/", "%"} and right == 0:
            if self.readable:
                problem(t, "zero", op=t.value)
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
        if exc.example:
            print("\nWorking example", file=sys.stderr)
            for line in exc.example.split("\n"):
                print("  " + line, file=sys.stderr)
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
