// Runs the browser interpreter on programs from tests/differential.py.
// Reads a JSON array of sources on stdin and writes one result per source.
import {readFileSync} from "node:fs";
import {run, LanguageError} from "../docs/interpreter.mjs";

const LIMIT = /^(\d+:\d+: )?playground .*limit|^Playground source limit/;
const sources = JSON.parse(readFileSync(0, "utf8"));
const results = sources.map(source => {
  const output = [];
  try {
    run(source, {onOutput: line => output.push(line)});
    return {status: "ok", output};
  } catch (error) {
    if (!(error instanceof LanguageError)) {
      return {status: "crash", detail: `${error?.constructor?.name}: ${error?.message}`, output};
    }
    if (LIMIT.test(error.message)) return {status: "limit", detail: error.message, output};
    return {status: "error", output, message: error.message, code: error.code,
            example: error.example, selection: error.selection ?? null};
  }
});
process.stdout.write(JSON.stringify(results));
