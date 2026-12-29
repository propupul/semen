import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {run,LanguageError} from "../docs/interpreter.mjs";
import {examples} from "../docs/examples.mjs";
const cases=[
 ["print 2+3*4; print (2+3)*4; print -2*3;",["14","20","-6"]],
 ["print -7/3; print -7%3; print 7/3;",["-3","2","2"]],
 ['print "a"+"b"; print true; print false; print nil;',["ab","true","false","nil"]],
 ['print "hello\\nworld"; print "\\u263a";',["hello\nworld","☺"]],
 ["print 1==true; print 1!=true; print nil==nil;",["false","true","true"]],
 ["print false && missing; print true || missing; print !false;",["false","true","true"]],
 ["let x=1; if true { let x=2; print x; } else { print 9; } print x;",["2","1"]],
 ["if false { print 1; } else { print 2; }",["2"]],
 ["let i=0; while i<3 { let x=i*2; print x; i=i+1; }",["0","2","4"]],
 ["print f(5); fn f(n) { if n<=1 {return 1;} return n*f(n-1); }",["120"]],
 ["let x=3; fn f() { x=x+1; return x; } print f(); print x;",["4","4"]],
 ["let x=1; fn f() {return x;} fn g(x) {return f();} print g(9);",["1"]],
 ["fn f() {} fn g() {return;} print f(); print g();",["nil","nil"]],
 ["// test\nprint 7; // test",["7"]],
 ["print 9007199254740993+1;",["9007199254740994"]],
 ["print 7/-3; print 7%-3; print -7/-3;",["-3","-2","2"]],
 [examples.factorial.source,["Result:","120"]],
 [examples.hello.source,["Hello, world!","Blood walked so Semen could swim."]],
 [examples.fibonacci.source,["0","1","1","2","3","5","8","13","21","34"]],
 [examples.branching.source,["odd","even","odd","even","odd"]]
];
const errors=[
 ["print 1/0;",/division by zero/],["print x;",/undefined variable/],["print true+1;",/requires integers/],
 ["if 1 {}",/expected a boolean/],["let x=1; let x=2;",/already declared/],["x=1;",/undefined variable/],
 ["return 1;",/return outside/],["fn f(x,x) {}",/duplicate parameter/],["fn f() {} fn f() {}",/already declared/],
 ["fn f(x) {} f();",/expects 1 arguments/],["f();",/undefined function/],["print 1; print 2",/expected ';'/],
 ["while true {",/expected '}'/],["print @;",/unexpected character/],['print "\\q";',/invalid string/],
 ["if true { fn f() {} }",/top level/],["if true { let x=1; } print x;",/undefined variable/],
 ["// comment\nprint unknown;",/2:7: undefined variable/],[examples.error.source,/3:11: division by zero/],
 ["while true {}",/execution limit/],["fn f(){f();} f();",/recursion limit/]
];
for(const [src,expected] of cases)assert.deepEqual(run(src),expected,src);
for(const [src,expected] of errors)assert.throws(()=>run(src),e=>e instanceof LanguageError&&expected.test(e.message),src);
console.log(`${cases.length+errors.length} browser runtime cases passed.`);

const shared=JSON.parse(readFileSync(new URL("./readable_cases.json",import.meta.url),"utf8"));
for(const c of shared){
  if(c.error)assert.throws(()=>run(c.source),e=>e instanceof LanguageError&&e.message.includes(c.error),c.name);
  else assert.deepEqual(run(c.source),c.output,c.name);
}
assert.deepEqual(run(examples.variables.source),["Hello, Luis","42"]);
assert.deepEqual(run(examples.access.source),["Access granted"]);
assert.deepEqual(run(examples.expenses.source),["Total:","32"]);
assert.deepEqual(run(examples.classic.source),["120"]);
console.log(`${shared.length} shared readable cases and 4 new example checks passed.`);
