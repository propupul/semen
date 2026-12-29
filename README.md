# Semen 0.2.1 — Conception Mode

**Blood walked so Semen could swim.**

*A programming language so intuitive, even your first time feels natural.*

```text
let temperature be 82

if temperature is at least 78
    print "Too warm"
otherwise
    print "Comfortable"
end
```

Output: `Too warm`.

If you understood that program without ever having written code, we're doing something right.

Semen is an experimental, deterministic programming language designed for human comprehension. Our goal is to make software logic understandable to beginners while developing capabilities useful to experienced programmers.

**Conceived as a joke. Developed with purpose.**

## Why Semen?

Python is an excellent, mature programming language. We aren't trying to replace it. Compare this Python decision with the Semen example above:

```python
temperature = 82

if temperature >= 78:
    print("Too warm")
else:
    print("Comfortable")
```

Both programs do the same thing. Semen favors explicit wording and clear block endings over concise notation, so people who don't program can still read and discuss the logic.

Every feature should answer three questions:

- Can a non-programmer understand what it does?
- Can a programmer use it to solve a real problem?
- Does it avoid unnecessary complexity?

**Semen is not about writing fewer lines of code. It's about leaving fewer people confused.**

## Get started

Semen's interpreter currently supports variables, strings, integers, lists, functions, recursion, and control flow. English-like instructions follow a strict grammar, not AI-powered guesswork. Existing classic 0.1 programs still work.

### Your first time with Semen

Start with our [four beginner lessons](GETTING_STARTED.md). Read the program, predict what it will do, run it, and then modify it.

To run locally, install Python 3.9 or newer (no other Python dependencies required):

```sh
git clone https://github.com/propupul/semen.git
cd semen
python3 semen.py examples/first_time.semen
```

On Windows, use `py -3` in place of `python3` if needed.

### Reproduction Lab

Want to experiment without running the CLI? Start the browser playground from the repository:

```sh
python3 -m http.server 8000 --directory docs
```

Open [http://localhost:8000](http://localhost:8000). Edit code and run it locally in the browser; the playground has bounded execution and output.

**Conception Mode** lets you predict the output, record a real execution, and replay it one step at a time. See which instructions ran, why a branch was chosen, what variables held at each step, and what had been printed so far. Then change the code, record it again, or make your own program. This is a browser-only inspection feature, not a change to language syntax.

## Language reference

See the [language reference](LANGUAGE_REFERENCE.md) for the complete syntax, operators, scope rules, classic syntax, and runtime limits.

Version 0.2 is experimental, not a production security sandbox. Real-world file, HTTP, shell, device, scheduling and database APIs are not implemented yet. Run only trusted programs through the CLI.

## Roadmap

| Milestone | Direction |
| --- | --- |
| 0.1 — Conception | Working interpreter and playground — available |
| 0.2 — Fertilization | Readable syntax, lists, loops and beginner lessons — available |
| 0.2.1 — Conception Mode | Step-by-step execution replay, scoped variable inspection and guided debugging — available |
| Practical standard library | Plan useful data processing, JSON and explicit permission-based automation |
| Multiplication and beyond | Explore concurrency and other advanced capabilities when they serve the mission |

Future items are goals, not delivery promises.

## Why the name?

It all started with a simple question: if someone can name a programming language Blood, why stop there?

Semen was conceived as a parody of questionable programming language names. What began as a joke developed into a genuine experiment in making programming understandable to everyone.

No shared DNA. No affiliation with Blood, Anomaly, or OpenCode. The joke is about the name, not the engineering behind it.

**S**imple **E**xpression, **M**inimal **E**xecution **N**otation.

## Contributing

Run the interpreter tests:

```sh
python3 -m unittest -v
node tests/playground.mjs
```

The Python CLI and browser runtime share conformance cases. Node.js 22+ is recommended for the browser tests. Bug reports and pull requests are welcome; reproduction steps are appreciated.

**We take software development seriously. We take ourselves considerably less seriously.**

*Easy to conceive. Simple to execute. Impossible to forget.*
