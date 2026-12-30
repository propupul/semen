"""Differential test: compare the Python and browser interpreters on random programs.

Each run mutates a fixed corpus (the example programs and the shared test cases)
into broken or unusual programs, and also writes new valid programs. It runs every
program through both interpreters and fails if they disagree on output, error
message, diagnostic code, working example or selection. A crash in either
interpreter also fails the run.

Agreement alone isn't enough: the run also fails if fewer than 90% of the valid
programs run to the end in both interpreters, so two interpreters that reject
everything the same way can't pass.

Runs are reproducible. Case N of seed S is always the same program, on any
platform and Python version, provided the corpus files are unchanged. The
corpus digest printed at the start identifies the corpus.

    python3 tests/differential.py --seed 1 --count 5000
    python3 tests/differential.py --seed 1 --case 1234   # show one program

Requires Node.js 22 or newer for the browser interpreter.
"""
import argparse
import hashlib
import json
import re
import signal
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from semen import Interpreter, LanguageError  # noqa: E402

NODE_RUNNER = ROOT / "tests" / "differential_node.mjs"
PYTHON_TIMEOUT = 2.0  # seconds per program; the browser stops runaway loops itself
MASK = (1 << 64) - 1
MAX_SEED = 2 ** 63 - 1
# Valid programs must mostly run to the end in both interpreters. Otherwise the
# harness could pass while comparing only identical errors.
MIN_VALID_RUN = 0.90
# Mutated programs are mostly errors by design. Require only that they're compared.
MIN_MUTATED_COMPARED = 0.50
# Below this many programs, chance alone can miss the thresholds; they become warnings.
MIN_COUNT_FOR_THRESHOLDS = 1000
# Python refuses to print integers above this many digits (Python 3.11+, some 3.9/3.10 patches).
INT_DIGITS_LIMIT = "integer string conversion"

# Words and symbols that beginners mistype, plus punctuation from other languages.
VOCABULARY = [
    "is", "greater", "less", "than", "then", "or", "equal", "to", "at", "least",
    "most", "not", "plus", "minus", "times", "divided", "by", "modulo", "and",
    "let", "be", "set", "print", "if", "otherwise", "end", "while", "for", "each",
    "in", "define", "return", "fn", "else", "true", "false", "nil", "If", "Print",
    "x", "names", "length", "of", "(", ")", "[", "]", ",", ";", "{", "}", "=",
    "==", "<=", ">=", "+", "-", "*", "!", "0", "1", "90", '"txt"', '""',
    '"a\\u0000"', "\n", "\n", "🐣", "'", ":", ".", "5.5", "\\",
]
TOKEN = re.compile(r'"(?:[^"\\\n]|\\.)*"|\n|[A-Za-z_0-9]+|\S')


class Random:
    """SplitMix64. Python's random module may change between versions; this won't."""

    def __init__(self, seed):
        self.state = seed & MASK

    def next(self):
        self.state = (self.state + 0x9E3779B97F4A7C15) & MASK
        z = self.state
        z = ((z ^ (z >> 30)) * 0xBF58476D1CE4E5B9) & MASK
        z = ((z ^ (z >> 27)) * 0x94D049BB133111EB) & MASK
        return z ^ (z >> 31)

    def below(self, n):
        return self.next() % n

    def chance(self):
        return self.next() / 2 ** 64

    def choice(self, items):
        return items[self.below(len(items))]


def load_corpus():
    sources = [path.read_text(encoding="utf-8") for path in sorted((ROOT / "examples").glob("*.semen"))]
    for name in ("readable_cases.json", "diagnostics.json"):
        cases = json.loads((ROOT / "tests" / name).read_text(encoding="utf-8"))
        sources.extend(case["source"] for case in cases)
    digest = hashlib.sha256("\0".join(sources).encode("utf-8")).hexdigest()[:12]
    return sources, digest


def mutate(corpus, seed, case):
    # Each case gets its own stream, so any single case can be regenerated alone.
    key = hashlib.sha256(f"{seed}:{case}".encode()).digest()
    rng = Random(int.from_bytes(key[:8], "little"))
    parts = TOKEN.findall(rng.choice(corpus))
    for _ in range(1 + rng.below(3)):
        if not parts:
            parts = [rng.choice(VOCABULARY)]
        i = rng.below(len(parts))
        roll = rng.chance()
        if roll < 0.25:
            del parts[i]
        elif roll < 0.50:
            parts.insert(i, rng.choice(VOCABULARY))
        elif roll < 0.65:
            parts[i] = rng.choice(VOCABULARY)
        elif roll < 0.75 and i + 1 < len(parts):
            parts[i], parts[i + 1] = parts[i + 1], parts[i]
        elif roll < 0.85:
            parts.insert(i, parts[i])
        else:
            parts[i] = parts[i].capitalize() if parts[i].islower() else parts[i].lower()
    source = ""
    for part in parts:
        source += part if part == "\n" or not source or source.endswith("\n") else " " + part
    return source


class ProgramWriter:
    """Writes valid readable programs, so evaluation is exercised, not just parsing.

    Values range from small numbers to beyond 2**64, including negatives. Type
    mismatches and division by zero still occur and are compared like any error.
    """

    NUMBERS = ["0", "1", "2", "3", "7", "-1", "-7", "90", "1000", "9007199254740993",
               "18446744073709551617", "-36893488147419103233"]
    ARITHMETIC = ["plus", "minus", "times", "divided by", "modulo"]
    COMPARISON = ["is", "is not", "is less than", "is greater than", "is at least", "is at most"]

    def __init__(self, rng):
        self.rng = rng
        self.names = []
        self.counter = 0
        self.lines = []
        self.functions = []

    def name(self):
        self.counter += 1
        return f"v{self.counter}"

    def number(self, depth):
        rng = self.rng
        if depth > 2 or rng.chance() < 0.4 or not self.names:
            return rng.choice(self.NUMBERS) if rng.chance() < 0.7 or not self.names else rng.choice(self.names)
        if self.functions and rng.chance() < 0.15:
            function = rng.choice(self.functions)
            return f"{function}({self.number(depth + 1)})"
        left, right = self.number(depth + 1), self.number(depth + 1)
        operator = rng.choice(self.ARITHMETIC)
        if operator in {"divided by", "modulo"} and rng.chance() < 0.9:
            # Mostly nonzero divisors, so most programs run to the end.
            right = rng.choice([n for n in self.NUMBERS if n != "0"])
        expression = f"{left} {operator} {right}"
        return f"({expression})" if rng.chance() < 0.5 else expression

    def condition(self, depth=0):
        rng = self.rng
        roll = rng.chance()
        if depth < 2 and roll < 0.2:
            return f"{self.condition(depth + 1)} {rng.choice(['and', 'or'])} {self.condition(depth + 1)}"
        if depth < 2 and roll < 0.3:
            return f"not ({self.condition(depth + 1)})"
        if roll < 0.35:
            return rng.choice(["true", "false"])
        return f"{self.number(1)} {rng.choice(self.COMPARISON)} {self.number(1)}"

    def value(self):
        roll = self.rng.chance()
        if roll < 0.1:
            return self.rng.choice(['"ab"', '"é🐣"', '""', '"a\\nb"'])
        if roll < 0.2:
            return f"[{self.number(1)}, {self.number(1)}]"
        if roll < 0.3:
            return self.condition()
        return self.number(0)

    def block(self, indent, depth, count):
        for _ in range(count):
            self.statement(indent, depth)

    def emit(self, indent, text):
        self.lines.append("    " * indent + text)

    def statement(self, indent, depth):
        rng = self.rng
        roll = rng.chance()
        if roll < 0.3 or not self.names:
            name = self.name()
            self.emit(indent, f"let {name} be {self.number(0)}")
            if indent == 0:
                self.names.append(name)
        elif roll < 0.45:
            self.emit(indent, f"set {rng.choice(self.names)} to {self.number(0)}")
        elif roll < 0.7 or depth > 1:
            self.emit(indent, f"print {self.value()}")
        elif roll < 0.82:
            self.emit(indent, f"if {self.condition()}")
            self.block(indent + 1, depth + 1, 1 + rng.below(2))
            if rng.chance() < 0.5:
                self.emit(indent, "otherwise")
                self.block(indent + 1, depth + 1, 1 + rng.below(2))
            self.emit(indent, "end")
        elif roll < 0.92:
            item = self.name()
            self.emit(indent, f"for each {item} in [{', '.join(self.number(1) for _ in range(1 + rng.below(3)))}]")
            self.emit(indent + 1, f"print {item} {rng.choice(self.ARITHMETIC[:3])} {self.number(1)}")
            self.block(indent + 1, depth + 1, rng.below(2))
            self.emit(indent, "end")
        else:
            # A bounded loop: the counter is only ever changed by this loop.
            counter = self.name()
            self.emit(indent, f"let {counter} be 0")
            self.emit(indent, f"while {counter} is less than {1 + rng.below(4)}")
            self.emit(indent + 1, f"print {counter} times {self.number(1)}")
            self.emit(indent + 1, f"set {counter} to {counter} plus 1")
            self.emit(indent, "end")

    def program(self):
        rng = self.rng
        for _ in range(rng.below(3)):
            function, param = f"f{len(self.functions) + 1}", self.name()
            self.names.append(param)
            body = self.number(1)
            self.names.pop()
            self.lines.append(f"define {function}({param})")
            self.lines.append(f"    return {body} {rng.choice(self.ARITHMETIC[:3])} {param}")
            self.lines.append("end")
            self.functions.append(function)
        self.block(0, 0, 3 + rng.below(6))
        return "\n".join(self.lines)


def generate(seed, case):
    key = hashlib.sha256(f"valid:{seed}:{case}".encode()).digest()
    return ProgramWriter(Random(int.from_bytes(key[:8], "little"))).program()


class Timeout(BaseException):
    pass


def _alarm(signum, frame):
    raise Timeout


def run_python(source):
    output = []
    timed = hasattr(signal, "setitimer")  # Not available on Windows: no timeout there.
    if timed:
        signal.signal(signal.SIGALRM, _alarm)
        signal.setitimer(signal.ITIMER_REAL, PYTHON_TIMEOUT)
    try:
        Interpreter(output.append).run(source)
        return {"status": "ok", "output": output}
    except LanguageError as error:
        return {"status": "error", "output": output, "message": str(error), "code": error.code,
                "example": error.example,
                "selection": list(error.selection) if error.selection else None}
    except (Timeout, RecursionError) as error:
        # The command line has no execution limits. These are its limit failures.
        return {"status": "limit", "detail": type(error).__name__, "output": output}
    except ValueError as error:
        if INT_DIGITS_LIMIT in str(error):
            return {"status": "limit", "detail": "integer too large to print", "output": output}
        return {"status": "crash", "detail": f"ValueError: {error}", "output": output}
    except Exception as error:  # noqa: BLE001 - any other exception is a crash
        return {"status": "crash", "detail": f"{type(error).__name__}: {error}", "output": output}
    finally:
        if timed:
            signal.setitimer(signal.ITIMER_REAL, 0)


def run_browser(sources):
    result = subprocess.run(["node", str(NODE_RUNNER)], input=json.dumps(sources),
                            capture_output=True, text=True, encoding="utf-8", check=False)
    if result.returncode != 0:
        sys.exit(f"Browser runner failed:\n{result.stderr}")
    results = json.loads(result.stdout)
    if len(results) != len(sources):
        sys.exit(f"Browser runner returned {len(results)} results for {len(sources)} programs")
    return results


def compare(sources, label):
    python = [run_python(source) for source in sources]
    browser = run_browser(sources)
    tally = {"same": 0, "ran": 0, "errors": 0, "limit": 0, "crash": 0, "different": 0}
    failures = []
    for index, (source, py, js) in enumerate(zip(sources, python, browser)):
        if "crash" in (py["status"], js["status"]):
            tally["crash"] += 1
            failures.append((index, source, py, js))
        elif "limit" in (py["status"], js["status"]):
            tally["limit"] += 1  # The two runtimes have different limits by design.
        elif py == js:
            tally["same"] += 1
            # Count only results both interpreters agree on.
            tally["ran" if py["status"] == "ok" else "errors"] += 1
        else:
            tally["different"] += 1
            failures.append((index, source, py, js))
    print(f"{label}: {len(sources)} programs, {tally['same']} identical "
          f"({tally['ran']} ran, {tally['errors']} errors), "
          f"{tally['limit']} skipped at a limit, {tally['crash']} crashes, "
          f"{tally['different']} differences")
    return tally, failures


def coverage_problems(mutated, valid, count):
    """Return the reasons a run compared too little to be trusted."""
    problems = []
    if mutated["same"] < count * MIN_MUTATED_COMPARED:
        problems.append(f"only {mutated['same']} of {count} mutated programs were compared "
                        f"(minimum {MIN_MUTATED_COMPARED:.0%})")
    if valid["ran"] < count * MIN_VALID_RUN:
        problems.append(f"only {valid['ran']} of {count} valid programs ran to the end in both "
                        f"interpreters (minimum {MIN_VALID_RUN:.0%}). The generator may no longer "
                        "produce valid programs, or both interpreters reject them the same way.")
    return problems


def report(failures, seed, kind, show):
    for index, source, py, js in failures[:show]:
        command = f"python3 tests/differential.py --seed {seed} --case {index}"
        if kind == "valid":
            command += " --kind valid"
        print(f"\n--- {kind} case {index}" + ("" if kind == "corpus" else f" (reproduce: {command})"))
        print("source:  " + json.dumps(source, ensure_ascii=False))
        print("python:  " + json.dumps(py, ensure_ascii=False))
        print("browser: " + json.dumps(js, ensure_ascii=False))
    if len(failures) > show:
        print(f"\n... and {len(failures) - show} more")


def bounded_int(low, high):
    def parse(text):
        # Only ASCII digits: str.isdigit() would also accept digits such as '١٢'.
        if not re.fullmatch(r"[0-9]{1,19}", text) or not low <= int(text) <= high:
            raise argparse.ArgumentTypeError(f"expected a whole number from {low} to {high}, got {text!r}")
        return int(text)
    return parse


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--seed", type=bounded_int(0, MAX_SEED), default=1,
                        help="seed for the random programs (default 1)")
    parser.add_argument("--count", type=bounded_int(1, 1_000_000), default=5000,
                        help="number of programs of each kind (default 5000)")
    parser.add_argument("--case", type=bounded_int(0, 10 ** 9),
                        help="print one generated program and both results, then exit")
    parser.add_argument("--kind", choices=["mutated", "valid"], default="mutated",
                        help="which generator --case refers to (default mutated)")
    parser.add_argument("--show", type=int, default=10, help="maximum failures to print (default 10)")
    args = parser.parse_args()

    corpus, digest = load_corpus()
    if args.case is not None:
        source = mutate(corpus, args.seed, args.case) if args.kind == "mutated" else generate(args.seed, args.case)
        print(json.dumps(source, ensure_ascii=False))
        print(source)
        tally, failures = compare([source], f"seed {args.seed} {args.kind} case {args.case}")
        report([(args.case, *failure[1:]) for failure in failures], args.seed, args.kind, 1)
        return 1 if failures else 0

    print(f"Semen differential test: seed {args.seed}, corpus {digest} ({len(corpus)} programs)")
    # The corpus itself must agree before any mutation is meaningful.
    _, base_failures = compare(corpus, "unmodified corpus")
    mutated = [mutate(corpus, args.seed, case) for case in range(args.count)]
    mutated_tally, mutated_failures = compare(mutated, "mutated programs")
    valid = [generate(args.seed, case) for case in range(args.count)]
    valid_tally, valid_failures = compare(valid, "valid programs")
    report(base_failures, args.seed, "corpus", args.show)
    report(mutated_failures, args.seed, "mutated", args.show)
    report(valid_failures, args.seed, "valid", args.show)

    # Guard against a harness that passes only because it compares too little.
    problems = coverage_problems(mutated_tally, valid_tally, args.count)
    enforced = args.count >= MIN_COUNT_FOR_THRESHOLDS
    for problem in problems:
        if enforced:
            print(f"\nInsufficient coverage: {problem}")
        else:
            print(f"\nWarning (not enforced below {MIN_COUNT_FOR_THRESHOLDS} programs): {problem}")
    if problems and enforced:
        return 1
    return 1 if base_failures or mutated_failures or valid_failures else 0


if __name__ == "__main__":
    sys.exit(main())
