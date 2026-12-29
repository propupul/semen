import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {run,LanguageError} from "../docs/interpreter.mjs";
import {diagnostics} from "../docs/diagnostics.mjs";
import {examples, diskAlert, reviewRules} from "../docs/examples.mjs";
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
 ["fn f(x) {} f();",/expects 1 argument, got 0/],["f();",/undefined function/],["print 1; print 2",/expected ';'/],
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

const mistakes=JSON.parse(readFileSync(new URL("./diagnostics.json",import.meta.url),"utf8"));
assert.deepEqual(new Set(mistakes.map(c=>c.code)),new Set(Object.keys(diagnostics)));
for(const c of mistakes){
  assert.throws(()=>run(c.source),error=>{
    assert.ok(error instanceof LanguageError);
    assert.equal(error.code,c.code,c.source);
    assert.equal(error.message,c.message,c.source);
    assert.equal(error.example,c.example,c.source);
    assert.deepEqual(error.selection,c.selection??null,c.source);
    assert.deepEqual(run(error.example),c.output,c.source);
    return true;
  },c.source);
  const r=recorded(c.source);
  assert.equal(r.error?.message,c.message,c.source);
  assert.equal(r.error?.example,c.example,c.source);
  assert.deepEqual(r.error?.selection,c.selection??null,c.source);
  assert.equal(r.trace.at(-1).kind,"error",c.source);
  assert.equal(r.trace.at(-1).line,Number(c.message.split(":")[0]),c.source);
}
console.log(mistakes.length+" shared diagnostic cases passed in normal and replay modes, including all working examples.");

// Conception Mode uses the same evaluator, not a simulated lesson.
function recorded(source,options={}){
  const trace=[],lines=[];let limited=false,error=null;
  try{run(source,{...options,onOutput:line=>lines.push(line),onTrace:step=>trace.push(step),onTraceLimit:()=>{limited=true;}});}
  catch(e){error=e;}
  return {trace,lines,limited,error};
}
const lookup=(step,name)=>step.scopes.flatMap(s=>s.variables).find(v=>v.name===name);
let checks=0;
function check(name,fn){fn();checks++;console.log("  ✓ "+name);}
check("True and false paths reflect edited source",()=>{
  for(const [age,expected,line] of [[18,"Access granted",4],[17,"Access denied",6]]){
    const r=recorded(examples.access.source.replace("be 18","be "+age));
    assert.equal(r.error,null);assert.deepEqual(r.lines,[expected]);
    assert.deepEqual(r.trace.filter(t=>t.kind==="print").map(t=>t.line),[line]);
    assert.equal(lookup(r.trace.find(t=>t.kind==="condition"),"age").value,String(age));
    assert.match(r.trace.find(t=>t.kind==="condition").description,age===18?/true/:/false/);
    assert.equal(r.trace[0].kind,"start");assert.equal(r.trace.at(-1).kind,"complete");
  }
});
check("Loop values, scope exit and snapshot immutability",()=>{
  const r=recorded(examples.expenses.source);
  assert.equal(r.error,null);
  assert.deepEqual(r.trace.filter(t=>t.kind==="for").map(t=>lookup(t,"expense").value),["10","15","7"]);
  assert.deepEqual(r.trace.filter(t=>t.kind==="assign").map(t=>lookup(t,"total").value),["10","25","32"]);
  assert.equal(lookup(r.trace.find(t=>t.kind==="loop-end"),"expense"),undefined);
  assert.deepEqual(r.lines,["Total:","32"]);
  assert.equal(r.trace.find(t=>t.kind==="print").outputCount,1);
  assert.equal(r.trace.at(-1).outputCount,2);
});
check("While loop records the final false condition",()=>{
  const r=recorded("let n be 0\nwhile n is less than 2\n set n to n plus 1\nend\n");
  assert.deepEqual(r.trace.filter(t=>t.kind==="while").map(t=>lookup(t,"n").value),["0","1","2"]);
  assert.match(r.trace.filter(t=>t.kind==="while").at(-1).description,/false/);
});
check("Recursion and scoped parameters",()=>{
  const r=recorded(examples.factorial.source);
  assert.equal(r.error,null);assert.deepEqual(r.lines,["Result:","120"]);
  assert.deepEqual(r.trace.filter(t=>t.kind==="call").map(t=>lookup(t,"n").value),["5","4","3","2","1"]);
  assert.deepEqual(r.trace.filter(t=>t.kind==="return").map(t=>t.callDepth),[5,4,3,2,1]);
  assert.equal(lookup(r.trace.at(-1),"n"),undefined);
  assert.equal(lookup(r.trace.at(-1),"answer").value,"120");
});
check("Shadowed bindings show their respective lexical scopes",()=>{
  const r=recorded("let x be 1\nif true\n let x be 2\n print x\nend\nprint x\n");
  const p=r.trace.find(t=>t.kind==="print");
  assert.deepEqual(p.scopes.map(s=>[s.label,s.variables.find(v=>v.name==="x")?.value]),[["If branch","2"],["Program","1"]]);
  assert.deepEqual(r.lines,["2","1"]);
});
check("Runtime error captures exact line, memory and prior output",()=>{
  const r=recorded('let x be 0\nprint "before"\nprint 1 divided by x\n');
  assert.match(r.error.message,/3:9: division by zero/);
  assert.equal(r.trace.at(-1).kind,"error");
  assert.equal(r.trace.at(-1).line,3);assert.equal(lookup(r.trace.at(-1),"x").value,"0");
  assert.equal(r.trace.at(-1).outputCount,1);
  assert.deepEqual(r.lines,["before"]);
});
check("Syntax errors record their diagnostic without fictitious execution",()=>{
  const r=recorded("let x be\n");
  assert.ok(r.error instanceof LanguageError);
  assert.deepEqual(r.trace.map(t=>t.kind),["error"]);
  assert.equal(r.trace[0].line,1);
});
check("Classic syntax preserves sequential execution even on one line",()=>{
  const r=recorded("let x=1; x=x+1; print x;");
  assert.deepEqual(r.lines,["2"]);
  assert.deepEqual(r.trace.filter(t=>t.line===1).map(t=>t.kind),["declare","assign","print"]);
  assert.equal(lookup(r.trace.at(-1),"x").value,"2");
});
check("Recording cap does not alter the result",()=>{
  const r=recorded(examples.expenses.source,{maxTraceSteps:3});
  assert.equal(r.trace.length,3);assert.equal(r.limited,true);
  assert.deepEqual(r.lines,run(examples.expenses.source));
  const full=recorded("let n be 0\nwhile n is less than 500\n set n to n plus 1\nend\nprint n");
  assert.equal(full.trace.length,400);assert.equal(full.limited,true);assert.deepEqual(full.lines,["500"]);
});
check("Execution limits remain enforced under tracing",()=>{
  const r=recorded("while true\nend",{maxSteps:20});
  assert.match(r.error.message,/execution limit/);assert.equal(r.trace.at(-1).kind,"error");
});
check("Snapshot previews are serializable and bounded",()=>{
  const source=Array.from({length:30},(_,i)=>'let v'+i+' be "'+"a".repeat(500)+'"').join("\n")+"\n";
  const r=recorded(source);
  assert.equal(r.error,null);assert.equal(r.trace.at(-1).truncated,true);
  assert.equal(r.trace.at(-1).scopes[0].variables.length,24);
  assert.ok(r.trace.at(-1).scopes[0].variables.every(v=>v.value.length<=160));
  assert.equal(JSON.parse(JSON.stringify(r.trace)).length,r.trace.length);
});
check("All shared cases behave identically with tracing enabled",()=>{
  for(const c of shared){
    const r=recorded(c.source);
    if(c.error)assert.ok(r.error?.message.includes(c.error),c.name);
    else{assert.equal(r.error,null,c.name);assert.deepEqual(r.lines,c.output,c.name);}
  }
});
check("Review choices run the actual disk rule at and around 90%",()=>{
  assert.equal(examples.review.source,diskAlert());
  assert.deepEqual(reviewRules,["is greater than","is","is at least"]);
  const expectedWarnings={
    "is greater than":[false,false,true],
    "is":[false,true,false],
    "is at least":[false,true,true]
  };
  for(const rule of reviewRules){
    for(const [i,usage] of [89,90,91].entries()){
      const program=diskAlert(usage,rule);
      const warning=expectedWarnings[rule][i];
      if(rule!=="is"){
        const variant=rule==="is at least"?"corrected":"draft";
        const fixture=shared.find(test=>test.name===`disk alert ${variant} at ${usage}%`);
        assert.equal(program,fixture.source);
      }
      const r=recorded(program);
      assert.equal(r.error,null);
      assert.deepEqual(r.lines,[warning?"Disk space is running low":"Everything is fine"]);
      assert.equal(r.trace.find(t=>t.kind==="print").line,warning?4:6);
      assert.equal(lookup(r.trace.find(t=>t.kind==="condition"),"usage").value,String(usage));
    }
  }
  assert.throws(()=>diskAlert(90,"invalid"),RangeError);
  assert.throws(()=>diskAlert("90"),RangeError);
});
console.log(`${checks} trace checks passed.`);
// Run the actual worker message handler in Node using a minimal self mock.
const messages=[];
globalThis.self={postMessage:message=>messages.push(structuredClone(message))};
await import("../docs/worker.mjs");
self.onmessage({data:{source:examples.access.source,trace:true}});
assert.equal(messages[0].ok,true);assert.equal(messages[0].trace[0].outputCount,0);
assert.deepEqual(messages[0].lines,["Access granted"]);
self.onmessage({data:{source:examples.error.source,trace:true}});
assert.equal(messages[1].ok,false);assert.equal(messages[1].trace.at(-1).kind,"error");
self.onmessage({data:{source:examples.hello.source}});
assert.equal(messages[2].ok,true);assert.deepEqual(messages[2].trace,[]);
for(const trace of [false,true]){
  self.onmessage({data:{source:examples.typo.source,trace}});
  const result=messages.at(-1);
  assert.equal(result.code,"then_than");
  assert.match(result.message,/^2:19: Did you mean 'is greater than'/);
  assert.deepEqual(run(result.example),["Yes"]);
  assert.equal(result.trace.length>0,trace);
}
self.onmessage({data:{source:examples.typo.source.replace("then","than")}});
assert.equal(messages.at(-1).ok,true);
assert.equal(messages.at(-1).example,undefined);
assert.deepEqual(messages.at(-1).lines,["Welcome"]);
for(const trace of [false,true]){
  const source=examples.inclusive.source;
  self.onmessage({data:{source,trace}});
  const issue=messages.at(-1);
  assert.equal(issue.code,"inclusive");
  const [start,end]=issue.selection;
  const lines=source.split("\n");
  assert.equal(lines[1].slice(start-1,end-1),"is greater than or equal to");
  lines[1]=lines[1].slice(0,start-1)+"is at least"+lines[1].slice(end-1);
  for(const usage of [89,90,91]){
    const revision=lines.join("\n").replace("be 90","be "+usage);
    self.onmessage({data:{source:revision,trace}});
    const result=messages.at(-1);
    assert.equal(result.ok,true);
    assert.deepEqual(result.lines,[usage<90?"OK":"Warn"]);
    assert.equal(result.selection,undefined);
  }
}
delete globalThis.self;
console.log(messages.length+" worker integration checks passed.");
