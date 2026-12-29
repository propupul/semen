# Semen 0.2.0 — Fertilization

### Blood walked so Semen could swim.

*A programming language so intuitive, even your first time feels natural.*

**Mission:** Make programming understandable to everyone.

**Philosophy:** If you can read it, you can reproduce it.

**Promise:** We take software development seriously. We take ourselves considerably less seriously.

**Semen is not about writing fewer lines of code. It's about leaving fewer people confused.**

*Conceived as a joke. Developed with purpose.*

Semen is a small, deterministic programming language with an unserious identity. Its readable syntax uses familiar English words instead of requiring braces and semicolons. It does not use AI to guess what a program means.

**S**imple **E**xpression, **M**inimal **E**xecution **N**otation.

This is an independent parody project, not a fork or official successor to Blood, and not affiliated with Blood, Anomaly, or OpenCode. No premature benchmark claims.

## Why Semen instead of Python?

Python is an excellent, mature general-purpose programming language. Semen isn't trying to replace it. Our priority is that people who have never written code can still read a program, understand its intent, and discuss it with the people who maintain it.

**Python**

```python
temperature = 82
if temperature >= 78:
    print("Too warm")
```

**Semen**

```text
let temperature be 82
if temperature is at least 78
    print "Too warm"
end
```

Both print `Too warm`. Semen favors explicit wording over compact notation, even when that means more typing.

Three questions guide every new feature:

1. Can a non-programmer understand what it does?
2. Can a professional use it to solve a real problem?
3. Does it introduce unnecessary complexity?

We're building toward practical, reviewable automation as well as education. The current language is experimental; Python has a much larger ecosystem, and Semen's real-world automation APIs are still planned.

**Fewer confused people. More productive ones.**

*Simple enough for your first time. Powerful enough for regular use.*

## Your first time with Semen

No programming experience required. Read this and predict what it prints:

```text
let age be 18

if age is at least 18
    print "Access granted"
otherwise
    print "Access denied"
end
```

Change the age to 17, and the output becomes `Access denied`.

Want to add up a list of expenses?

```text
let expenses be [10, 15, 7]
let total be 0

for each expense in expenses
    set total to total plus expense
end

print total
```

Output: `32`. Add another expense and watch the total change. Reproduction steps appreciated.

Continue with [your first four lessons](GETTING_STARTED.md).

## Run on Linux, macOS or Windows

The command-line interpreter requires Python 3.9 or later; it has no external Python dependencies. Run from the repository:

```sh
git clone https://github.com/propupul/semen.git
cd semen
python3 semen.py examples/first_time.semen
python3 semen.py examples/expenses.semen
python3 semen.py --version
```

On Windows, replace `python3` with `py -3` if needed.

## Browser playground

The website lives in `docs/` and has a bounded, dependency-free JavaScript implementation of Semen 0.2.0. Programs execute locally in a Web Worker with limits on execution, recursion, source size and output. These limits are deliberately stricter than the Python CLI.

```sh
python3 -m http.server 8000 --directory docs
```

Open `http://localhost:8000`. The Reproduction Lab lets you run sample programs, edit them, and download your own `.semen` files. The static files are also ready for GitHub Pages hosting from the `main` branch's `/docs` folder.

## Language reference

### Readable syntax

Write one instruction per line. Indentation improves readability but explicit `end` words close blocks. Blank lines and comments beginning with `//` are allowed.

| Instruction | Meaning |
| --- | --- |
| `let x be 10` | Create a variable called x with value 10 |
| `set x to x plus 1` | Change an existing variable |
| `print x` | Show a value |
| `if x is at least 10` … `otherwise` … `end` | Choose a path; otherwise is optional |
| `while x is less than 10` … `end` | Repeat while a condition remains true |
| `for each item in [1, 2, 3]` … `end` | Repeat for every item in a list |
| `define square(n)` … `end` | Define a reusable function at top level |
| `return n times n` | Send a value back from a function |

Words such as `end`, `is`, `be`, `plus`, and `for` are reserved in readable syntax. Variable and function names use letters, digits and underscores, starting with a letter or underscore. Strings use double quotes with JSON-style escapes. A list uses square brackets and commas; a list may contain other lists. Lists cannot yet be indexed or modified in place. You can assign a new list to a variable.

### Expressions

| English | Symbol | Meaning |
| --- | --- | --- |
| `plus` | `+` | Add integers or join two strings |
| `minus` | `-` | Subtract |
| `times` | `*` | Multiply |
| `divided by` | `/` | Integer division (rounds down) |
| `modulo` | `%` | Remainder using floor division |
| `is` | `==` | Equal |
| `is not` | `!=` | Not equal |
| `is less than` | `<` | Less than |
| `is at most` | `<=` | Less than or equal |
| `is greater than` | `>` | Greater than |
| `is at least` | `>=` | Greater than or equal |
| `and` | `&&` | Both conditions must be true |
| `or` | `\|\|` | At least one condition must be true |
| `not` | `!` | Negate a boolean |

Values are integers, strings, booleans (`true` and `false`), `nil`, and lists. Equality is type-sensitive, including nested lists. Conditions must evaluate to booleans. Arithmetic does not silently convert strings or booleans.

Operator precedence, strongest to weakest: unary `-` and `!`; multiplication, division and remainder; addition and subtraction; ordering comparisons; equality; readable `not`; `and`; `or`. Binary operators associate left-to-right. Use parentheses to make intent clear. Logical operators short-circuit.

### Functions

```text
define square(n)
    return n times n
end

print square(5)
```

Output: `25`. Functions can call each other or themselves. They can access global variables but not their caller's local variables. Falling through a function or using `return` without a value returns `nil`. Each block has its own variable scope; each list iteration introduces a new local loop variable.

### Classic syntax remains available

Valid 0.1 programs still run. A file using classic statement semicolons or curly-braced blocks uses the classic grammar; otherwise it uses readable syntax. Use one style per file rather than mixing them. Classic code retains symbol operators, `fn`, `let name = value;`, assignment, and curly-braced `if`, `else`, and `while` blocks. Lists also work in classic expressions, but `for each` is a readable-syntax instruction.

```text
fn square(n) {
    return n * n;
}
print square(5);
```

### Errors and limits

Errors identify the source line and column and offer practical hints for common mistakes. The CLI highlights the affected source line when available.

Semen 0.2 is an experimental interpreter, not a native compiler or production security sandbox. There is no file, HTTP, shell, device, scheduling or database API yet; hypothetical automation examples are not implemented. There is no static type checker, object/dictionary type, import system, package manager or floating point. The CLI can consume unbounded time or memory, so do not run untrusted programs with it. The browser has stricter limits, and no program in the playground is allowed to execute raw JavaScript.

## Roadmap

| Milestone | Codename | Direction |
| --- | --- | --- |
| 0.1 | Conception | Working interpreter, initial playground — complete |
| 0.2 | Fertilization | Readable syntax, lists and beginner lessons — available |
| 0.2+ | Getting practical | Explore structured data and explicit permission-based automation |
| 0.3 | Multiplication | Explore concurrency |
| 0.5 | Maturation | Explore type checking and bytecode |
| 1.0 | Delivery | Explore native compilation |

The roadmap is aspirational, not a promise of delivery dates. The goal isn't to beat other languages. It's to make code understandable.

## Contributing

Run the Python and browser interpreter suites. Both runtimes use the same readable-syntax conformance cases.

```sh
python3 -m unittest -v
node tests/playground.mjs
```

Bug reports and pull requests are welcome. Include minimal reproduction steps and the expected behavior.

**Easy to conceive. Simple to execute. Impossible to forget.**
