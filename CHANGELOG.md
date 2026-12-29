# Changelog

## 0.2.3 — Lost in Translation

- Suggest `is at least`, `is at most` and `is` for common longer comparisons. **Go to mistake** selects the phrase so you can replace it. Try **Check a boundary** in the playground.
- Explain lowercase keywords, unsupported list indexing and counting items with `for each`. Preserve short quoted text in working examples.
- Show how many values a function expects and give working examples for common classic syntax errors.
- Generate the browser's phrase hints and operator table from the Python source. Apply phrase hints only after a readable parse fails.
- Check 124 diagnostic cases and 58 shared language cases in both interpreters. The accepted syntax and type rules are unchanged.

## 0.2.2 — Better Communication

- Added guidance for 49 kinds of beginner mistakes. Both interpreters show the operator as written and a working example for each recognized mistake.
- Added **Fix a typo** and **Go to mistake** in the playground. Conception Mode shows the example at the final step.
- Kept valid classic programs working. Readable declarations with a stray semicolon now point to the punctuation.
- Added shared tests for the messages, source positions, runnable examples and their output. The language grammar and type rules stay the same.

## 0.2.1 — Conception Mode

- Added browser execution replay with previous, next, restart and finish controls.
- Record actual decisions, loop iterations, function calls, returns, errors, variable scopes and output.
- Added prediction prompts and make-your-own challenges to beginner lessons.
- Bound recordings to 400 events and bounded value/scope previews; final output remains available.
- No changes to language syntax or CLI execution semantics.

## 0.2.0 — Fertilization

- Added readable, newline-delimited English-like syntax with explicit end blocks.
- Added lists, list iteration, word-based arithmetic and comparisons.
- Preserved valid classic 0.1 syntax and expanded CLI error hints.
- Added beginner tutorials and a matching browser interpreter.
- Added shared conformance cases for both runtimes.

## 0.1.1 — Conception

- Independent parody branding and language documentation.
- Repository-ready test workflow.
- No changes to language semantics.

## 0.1.0

- Initial tree-walking interpreter written in Python.
- Integers, booleans, strings, nil, lexical scopes and mutable bindings.
- Functions, recursion, control flow and diagnostic errors.
- Example program and automated tests.
