# Semen 0.2.3 — Lost in Translation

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

**Easy to write. Easy to read. Easy to verify.**

Semen is an experimental programming language for people learning to code and people who want to check what an AI wrote. If you know the rule a program should follow, you should be able to help review it.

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

**Semen is not about writing fewer lines of code. It's about leaving fewer people confused.**

## Artificial intelligence. Natural reproduction.

You ask an AI to warn you when disk usage reaches 90%. Would this draft warn you at exactly 90%?

```text
let usage be 90

if usage is greater than 90
    print "Disk space is running low"
otherwise
    print "Everything is fine"
end
```

<details>
<summary>Check your answer</summary>

It prints `Everything is fine`. With whole percentages, `is greater than 90` waits until 91% to warn you.

Change `is greater than` to `is at least`. Now try 89%, 90%, and 91%. You should get the all-clear once and a warning twice.

If you spotted that before running the code, congratulations. You just did a code review.

</details>

[Try the review exercise](GETTING_STARTED.md#review-an-ai-draft) with sample values in the browser. These checks cover one rule. They can't establish that an entire program is correct or secure.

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

Open [the playground](http://localhost:8000) or jump to [the AI code review](http://localhost:8000/#review). Code runs locally in your browser with limits on execution and output.

**Conception Mode** lets you predict the output, record a real execution, and replay it one step at a time. See which instructions ran, why a branch was chosen, what variables held at each step, and what had been printed so far. Then change the code, record it again, or make your own program. This is a browser-only inspection feature, not a change to language syntax.

### Lost in Translation

If you write `if usage is greater than or equal to 90`, Semen suggests `is at least`. The warning should fire at exactly 90%.

```text
let usage be 90
if usage is at least 90
    print "Warn"
otherwise
    print "OK"
end
```

Try **Check a boundary** in the playground. Choose **Go to mistake** to select the entire comparison, then type `is at least`. Your variable and the number stay put. Run the program with 89, 90 and 91 to check where the warning starts.

The longer wording is a common mistake. Semen suggests an edit and waits for you to make it. [See more examples](GETTING_STARTED.md#check-a-boundary).

### Better Communication

Even a one-letter mistake deserves a useful answer. Try **Fix a typo** in the playground.

```text
if age is greater then 18
                  ^
Did you mean 'is greater than'? Change 'then' to 'than'.
```

The interpreter points to the word that needs attention. For common mistakes it also gives you a complete, runnable example. Choose **Go to mistake** in the playground to edit your own code. The [beginner guide](GETTING_STARTED.md#when-something-goes-wrong) walks through the fix.

## Language reference

See the [language reference](LANGUAGE_REFERENCE.md) for the complete syntax, operators, scope rules, classic syntax, and runtime limits.

Version 0.2 is experimental, not a production security sandbox. Real-world file, HTTP, shell, device, scheduling and database APIs are not implemented yet. Run only trusted programs through the CLI.

## Roadmap

| Milestone | Direction |
| --- | --- |
| 0.1 — Conception | Working interpreter and playground — available |
| 0.2 — Fertilization | Readable syntax, lists, loops and beginner lessons — available |
| 0.2.1 — Conception Mode | Step-by-step execution replay, scoped variable inspection and guided debugging — available |
| 0.2.2 — Better Communication | Beginner-friendly errors, source pointers and working examples — available |
| 0.2.3 — Lost in Translation | Comparison hints, list guidance, function call corrections and classic syntax help — available |
| 0.3 — Shared DNA | Define the meaning of each instruction and a common program format for both interpreters |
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

The Python CLI and browser runtime share conformance cases. Both test the error location, exact wording, working example and its output against `tests/diagnostics.json`. When updating messages, comparison rules or the operator table in `semen.py`, refresh the browser catalog with `python3 tools/export_diagnostics.py` and update the affected test cases.

Node.js 22+ is recommended for the browser tests. Bug reports and pull requests are welcome; reproduction steps are appreciated.

The differential test runs both interpreters on thousands of random programs and fails if they disagree on any output, message, working example or selection:

```sh
python3 tests/differential.py --seed 1
```

Each seed always generates the same programs. A failure prints a command such as `python3 tests/differential.py --seed 1 --case 42` that shows the program and both results. The run also fails if fewer than 90% of the generated valid programs run to the end, so two interpreters that reject everything the same way can't pass. CI runs seeds 1–3 on every push and a new seed each night.

**We take software development seriously. We take ourselves considerably less seriously.**

*Easy to conceive. Simple to execute. Impossible to forget.*
