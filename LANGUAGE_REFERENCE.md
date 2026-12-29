# Semen 0.2 — Language reference

For an introduction and examples, see the [README](README.md) and [beginner lessons](GETTING_STARTED.md).

## Readable syntax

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

## Expressions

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

## Functions

```text
define square(n)
    return n times n
end

print square(5)
```

Output: `25`. Functions can call each other or themselves. They can access global variables but not their caller's local variables. Falling through a function or using `return` without a value returns `nil`. Each block has its own variable scope; each list iteration introduces a new local loop variable.

## Classic syntax remains available

Valid 0.1 programs still run. A file using classic statement semicolons or curly-braced blocks uses the classic grammar; otherwise it uses readable syntax. Use one style per file rather than mixing them. Classic code retains symbol operators, `fn`, `let name = value;`, assignment, and curly-braced `if`, `else`, and `while` blocks. Lists also work in classic expressions, but `for each` is a readable-syntax instruction.

```text
fn square(n) {
    return n * n;
}
print square(5);
```

## Errors and limits

Errors identify the source line and column and offer practical hints for common mistakes. The CLI highlights the affected source line when available.

Semen 0.2 is an experimental interpreter, not a native compiler or production security sandbox. There is no file, HTTP, shell, device, scheduling or database API yet; hypothetical automation examples are not implemented. There is no static type checker, object/dictionary type, import system, package manager or floating point. The CLI can consume unbounded time or memory, so do not run untrusted programs with it. The browser has stricter limits, and no program in the playground is allowed to execute raw JavaScript.
