# Semen 0.1.1

### The unofficial spiritual successor to Blood.

> Blood walked so Semen could swim.

Blood was only the beginning. Semen is the next generation.

**S**imple **E**xpression, **M**inimal **E**xecution **N**otation.

A small programming language born from a deeply questionable naming convention.

## Why Semen?

- **Actually executable.** The joke is the name. The interpreter works.
- **Highly expressive.** Write functions, loops, conditions, and recursive programs.
- **Remarkably lightweight.** A dependency-free Python implementation.
- **No shared DNA.** Not a fork, derivative, or official successor to Blood.
- **No premature benchmark claims.** We'll leave the speed wars to other bodily fluids.

Semen is an independent parody project, not affiliated with Blood, Anomaly,
or OpenCode. Its initial interpreter is written in Python and is not a native
compiler. This release changes the branding, not the language semantics.

## Browser playground

The project website lives in `docs/` and includes a bounded, dependency-free JavaScript implementation of Semen 0.1.1. It runs programs locally in a Web Worker without evaluating JavaScript source supplied by visitors. Its execution and output limits are deliberately stricter than the Python CLI.

Run it locally from the repository:

```sh
python3 -m http.server 8000 --directory docs
```

Open `http://localhost:8000` in your browser. Run the browser runtime tests with Node.js 22+:

```sh
node tests/playground.mjs
```

The static files are also ready for GitHub Pages hosting from the `main` branch's `/docs` folder.

## Run on Linux, macOS or Windows

Requires Python 3.9 or later. Tested on Python 3.12.16.

From the extracted directory:

```sh
python3 semen.py examples/hello.semen
python3 -m unittest -v
python3 semen.py --version
```

On Windows, replace `python3` with `py -3` if needed.

Create a UTF-8 file with the extension `.semen`:

```semen
fn factorial(n) {
    if n <= 1 {
        return 1;
    }
    return n * factorial(n - 1);
}

let answer = factorial(5);
print answer;
```

Output: `120`.

## Language reference

- Values: integers, double-quoted strings with JSON escapes, booleans
  (`true` and `false`), and `nil`.
- Variables: `let name = expression;` declares a mutable binding.
  `name = expression;` changes the nearest existing binding.
- Functions: `fn name(parameters) { ... }` defines a named function
  at top level. Functions may call one another or themselves; they can
  access global variables but not their caller's locals. Function names
  and variable names occupy separate namespaces.
- Return: `return expression;` exits a function. Falling through or
  using `return;` returns `nil`.
- Branches: `if condition { ... } else { ... }` (else is optional).
- Loops: `while condition { ... }`.
- Output: `print expression;` writes one value and a newline.
- Blocks create a new lexical variable scope. Shadowing an outer name
  is allowed; declaring the same name twice in one scope is an error.
- Statements end in semicolons, except function definitions, branches
  and loops. Comments start with two slashes and extend to end of line.
- Conditions must be booleans; there is no implicit truthiness.
- Integers use exact Python integer arithmetic; division rounds toward
  negative infinity and remainder uses the same floor-division convention.
  A zero divisor is an error. Addition also joins two strings.
- Equality is type-sensitive; for example, `1 == true` is false.
- Operator precedence from highest to lowest: unary `-` and `!`;
  `* / %`; `+ -`; `< <= > >=`; `== !=`; `&&`; `||`.
  Binary operators associate left-to-right; logical operators short-circuit.
- Function calls evaluate arguments left-to-right.
- Errors include a source position when available and exit the CLI with
  nonzero status.

## Limits

This is a prototype, not a production compiler or security sandbox.
It has no static type checker, arrays, objects, imports, packages,
filesystem/network API, floating point, or native machine-code backend.
Programs may consume unbounded time or memory; do not run untrusted code.
Recursion and nesting are subject to the host's limits.
The interpreter is tested but not formally verified; the tests do not
prove an absence of defects.

## Roadmap

| Milestone | Codename | Planned scope |
| --- | --- | --- |
| 0.1 | Conception | Working interpreter |
| 0.2 | Fertilization | Collections and more useful built-ins |
| 0.3 | Multiplication | Concurrency experiments |
| 0.5 | Maturation | Explore type checking and bytecode |
| 1.0 | Delivery | Explore native compilation |

The roadmap is aspirational, not a promise of delivery dates.

## Contributing

Bug reports and pull requests are welcome. Please include a minimal
reproduction and the expected behavior, and run:

```sh
python3 -m unittest -v
```

The joke is the branding. Correctness matters.
