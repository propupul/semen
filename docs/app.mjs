import {examples, diskAlert, reviewRules} from "./examples.mjs";
import {run} from "./interpreter.mjs";
const byId=id=>document.getElementById(id);
const code=byId("code"),highlight=byId("highlight"),gutter=byId("line-numbers"),example=byId("example"),output=byId("output"),status=byId("status"),timing=byId("timing"),runButton=byId("run");
let active=null,timer=null,mode="normal",replay=null,stepIndex=0,activeLine=null;
const tokenPattern=/(\/\/[^\n]*|"(?:[^"\\\r\n]|\\[^\r\n])*"|\b(?:define|fn|let|be|set|to|return|if|otherwise|else|while|for|each|in|end|print|true|false|nil|is|at|least|most|greater|less|than|not|plus|minus|times|divided|by|modulo|and|or)\b|\b[0-9]+\b)/g;
function colorize(row,line){
  let last=0;
  for(const match of line.matchAll(tokenPattern)){
    row.append(document.createTextNode(line.slice(last,match.index)));
    const span=document.createElement("span"),v=match[0];span.className=v.startsWith("//")?"comment":v.startsWith('"')?"str":/^\d/.test(v)?"num":"kw";span.textContent=v;row.append(span);last=match.index+v.length;
  }
  row.append(document.createTextNode(line.slice(last)));
}
function renderEditor(){
  const frag=document.createDocumentFragment(),numbers=document.createDocumentFragment();
  code.value.split("\n").forEach((line,i)=>{
    const row=document.createElement("span"),num=document.createElement("span");
    row.className="code-line";num.className="gutter-line";num.textContent=i+1;
    if(i+1===activeLine){row.classList.add("executed");num.classList.add("executed");}
    colorize(row,line);if(!line)row.append("\u200b");frag.append(row);numbers.append(num);
  });
  highlight.replaceChildren(frag);gutter.replaceChildren(numbers);sync();
}
function sync(){
  highlight.scrollTop=code.scrollTop;highlight.scrollLeft=code.scrollLeft;
  gutter.style.transform="translateY("+(-code.scrollTop)+"px)";
}
function showLine(line){
  if(activeLine!==null){highlight.children[activeLine-1]?.classList.remove("executed");gutter.children[activeLine-1]?.classList.remove("executed");}
  activeLine=line;
  if(line!==null){
    highlight.children[line-1]?.classList.add("executed");gutter.children[line-1]?.classList.add("executed");
    const height=parseFloat(getComputedStyle(code).lineHeight),top=(line-1)*height+15;
    if(top<code.scrollTop||top+height>code.scrollTop+code.clientHeight-15)code.scrollTop=Math.max(0,top-code.clientHeight/2);
    sync();
  }
}
function setStatus(text,type=""){status.textContent=text;status.className=type?("status-"+type):"";}
function running(on){runButton.replaceChildren();if(!on){const icon=document.createElement("span");icon.className="triangle";icon.setAttribute("aria-hidden","true");runButton.append(icon);}runButton.append(document.createTextNode(on?"Stop":mode==="trace"?"Record steps":"Run code"));}
function finish(){if(active){active.terminate();active=null;}clearTimeout(timer);timer=null;running(false);}
function stop(message="Execution stopped."){finish();setStatus("Stopped");timing.textContent="";output.textContent=message;output.className="";}
function expandTabs(line){
  let result="",width=0;
  for(const ch of line){
    const n=ch==="\t"?4-width%4:1;
    result+=ch==="\t"?" ".repeat(n):ch;
    width+=n;
  }
  return result;
}
function formatDiagnostic(message,source){
  const match=/^(\d+):(\d+): ([\s\S]*)$/.exec(message);
  if(!match)return "Error: "+message;
  const line=Number(match[1]),column=Number(match[2]),excerpt=source.split("\n")[line-1]||"";
  const expanded=expandTabs(excerpt);
  const pad=[...expandTabs([...excerpt].slice(0,column-1).join(""))].length;
  const explanation=match[3].charAt(0).toUpperCase()+match[3].slice(1);
  return "Line "+line+", column "+column+": "+explanation+"\n\n"+expanded+"\n"+" ".repeat(pad)+"^";
}
function showRepair(data){
  const repair=byId("repair"),button=byId("go-error"),sample=byId("repair-code");
  repair.hidden=true;
  button.onclick=null;
  sample.replaceChildren();
  if(!data?.example)return;
  const where=/^(\d+):(\d+): /.exec(data.message);
  if(!where)return;
  const line=Number(where[1]),column=Number(where[2]);
  colorize(sample,data.example);
  repair.hidden=false;
  button.onclick=()=>{
    const lines=code.value.split("\n"),row=lines[line-1]||"";
    // Interpreter columns count code points. Textarea offsets count UTF-16 units.
    const offset=col=>[...row].slice(0,col-1).join("").length;
    const left=offset(data.selection?.[0]??column);
    const start=lines.slice(0,line-1).reduce((sum,s)=>sum+s.length+1,0)+left;
    const token=row.slice(left).match(/^[a-zA-Z_0-9]+|^./u)?.[0]||"";
    const width=data.selection?offset(data.selection[1])-left:token.length;
    code.focus();
    code.setSelectionRange(start,start+width);
    showLine(line);
  };
}
function showOutput(lines,diagnostic="",empty="No output yet."){
  output.textContent=lines.length?lines.join("\n")+(diagnostic?"\n\n"+diagnostic:""):diagnostic||empty;
  output.className=diagnostic?"error":"";
  const body=byId("output-body");
  body.scrollTop=diagnostic&&lines.length?body.scrollHeight:0;
}
function renderMemory(scopes,unavailable=false){
  const container=byId("trace-memory");container.replaceChildren();
  if(unavailable||!scopes?.some(s=>s.variables.length)){
    const p=document.createElement("p");p.className="trace-empty";p.textContent=unavailable?"No snapshot was recorded for this result.":"No variables in scope yet.";container.append(p);return;
  }
  for(const scope of scopes){
    if(!scope.variables.length)continue;
    const title=document.createElement("div");title.className="scope-label";title.textContent=scope.label;
    const table=document.createElement("table");table.className="scope-table";table.setAttribute("aria-label",scope.label+" variables");const body=document.createElement("tbody");
    for(const variable of scope.variables){
      const row=document.createElement("tr");
      for(const value of [variable.name,variable.value,variable.type]){const cell=document.createElement("td");cell.textContent=value;row.append(cell);}
      body.append(row);
    }
    table.append(body);container.append(title,table);
  }
}
function clearReplay(){
  showRepair(null);
  replay=null;stepIndex=0;showLine(null);byId("trace-nav").hidden=true;
  byId("output-label").textContent=mode==="trace"?"OUTPUT SO FAR":"OUTPUT";
  byId("trace-description").textContent="Record steps to investigate your program.";
  byId("trace-kind").textContent="Conception Mode";byId("trace-location").textContent="";
  byId("trace-call-stack").hidden=true;byId("trace-limits").hidden=true;renderMemory([]);
}
function setMode(next){
  if(active)finish();
  mode=next;clearReplay();
  const trace=mode==="trace";
  byId("normal-mode").setAttribute("aria-pressed",String(!trace));byId("trace-mode").setAttribute("aria-pressed",String(trace));
  byId("prediction-panel").hidden=!trace;byId("trace-inspector").hidden=!trace;byId("clear-output").hidden=trace;
  byId("output-label").textContent=trace?"OUTPUT SO FAR":"OUTPUT";
  document.querySelector(".lab").classList.toggle("trace-active",trace);
  running(false);showOutput([], "",trace?"Predict the output, then record steps.":"Ready. Press Run code.");
  timing.textContent="";setStatus("Ready");
}
function renderStep(){
  const {data,source,steps}=replay,step=steps[stepIndex],final=stepIndex===steps.length-1;
  showLine(step.line);
  const labels={start:"Before execution",declare:"Remember a value",assign:"Change a value",condition:"Make a decision",while:"Check loop condition",for:"Visit an item","loop-end":"Leave the loop",print:"Print",call:"Call a function",return:"Return a value",expression:"Evaluate",complete:"Completed",error:"Execution error",result:"Final result"};
  byId("trace-kind").textContent=labels[step.kind]||step.kind;
  byId("trace-location").textContent=step.line===null?"":"Line "+step.line;
  byId("trace-description").textContent=step.description;
  byId("trace-call-stack").hidden=!step.callDepth;
  if(step.callDepth)byId("trace-call-stack").textContent="Function calls ("+step.callDepth+"): "+(step.callDepth>8?"… / ":"")+step.callStack.join(" / ");
  renderMemory(step.scopes,!step.scopes);
  const notes=[];
  if(step.truncated)notes.push("Some variables or scopes are omitted. Long values may be shortened.");
  if(data.traceLimited)notes.push("Recording limit reached: only the first "+data.trace.length+" events are shown. The final result is from the full execution.");
  byId("trace-limits").hidden=!notes.length;byId("trace-limits").textContent=notes.join(" ");
  byId("trace-progress").textContent="Step "+(stepIndex+1)+" of "+steps.length;
  byId("trace-restart").disabled=byId("trace-prev").disabled=stepIndex===0;
  byId("trace-next").disabled=byId("trace-end").disabled=final;
  byId("output-label").textContent=final?"FINAL OUTPUT":"OUTPUT SO FAR";
  showOutput(data.lines.slice(0,step.outputCount),final&&!data.ok?formatDiagnostic(data.message,source):"",final?"Program completed without output.":"No output yet.");
  showRepair(final?data:null);
  setStatus(final?(data.ok?"Completed":"Execution error"):"Replaying",final?(data.ok?"success":"error"):"");
  timing.textContent=final?data.ms.toFixed(1)+" ms":"";
}
function moveStep(i){if(!replay)return;stepIndex=Math.max(0,Math.min(i,replay.steps.length-1));renderStep();}
function runCode({focusReplay=false}={}){
  if(active){stop();return;}
  clearReplay();showOutput([], "",mode==="trace"?"Recording execution…":"Running…");setStatus("Running");timing.textContent="";running(true);
  let worker;try{worker=new Worker(new URL("./worker.mjs",import.meta.url),{type:"module"});}catch(e){finish();showOutput([],"Unable to start the browser runtime: "+e.message);setStatus("Runtime error","error");return;}
  active=worker;
  const source=code.value,trace=mode==="trace";
  worker.onmessage=({data})=>{
    if(active!==worker)return;
    finish();
    if(trace){
      const steps=(data.trace||[]).slice(),last=steps.at(-1);
      if(!last||!["complete","error"].includes(last.kind)||data.traceLimited){
        steps.push({kind:"result",line:null,description:data.ok?"Full execution finished. Compare the final output with your prediction.":"Execution stopped with an error. Review the diagnostic below.",outputCount:data.lines.length});
      }
      replay={data,source,steps};byId("trace-nav").hidden=false;moveStep(0);
      if(focusReplay)byId("trace-next").focus({preventScroll:true});
      return;
    }
    showOutput(data.lines||[],data.ok?"":formatDiagnostic(data.message,source),"Program completed without output.");
    showRepair(data);
    setStatus(data.ok?"Completed":"Execution error",data.ok?"success":"error");timing.textContent=data.ms.toFixed(1)+" ms";
  };
  worker.onerror=e=>{if(active!==worker)return;finish();showOutput([],"Runtime error: "+(e.message||"worker failed"));setStatus("Runtime error","error");};
  timer=setTimeout(()=>{if(active!==worker)return;finish();setStatus("Execution limit","error");showOutput([],"Error: playground time limit reached.");},2000);
  worker.postMessage({source,trace});
}
function loadExample({source}={}){
  if(active)finish();
  clearReplay();
  const chosen=examples[example.value];
  code.value=source??chosen.source;code.scrollTop=0;code.scrollLeft=0;renderEditor();
  byId("prediction").value="";
  byId("lesson-hint").hidden=!chosen.lesson;
  byId("lesson-text").textContent=chosen.lesson||"";
  byId("make-task").hidden=!chosen.make||mode!=="trace";
  byId("make-task").textContent=chosen.make?"Make it yours: "+chosen.make:"";
  showOutput([],"",mode==="trace"?"Predict the output, then record steps.":"Ready. Press Run code.");
  timing.textContent="";setStatus("Ready");
}
function edited(){
  if(active)finish();
  clearReplay();showOutput([],"",mode==="trace"?"Code changed. Record new steps to investigate it.":"Code changed. Run it again.");setStatus("Ready");timing.textContent="";
  renderEditor();
}
async function copyText(button,text){
  const original=button.textContent;
  try{await navigator.clipboard.writeText(text);button.textContent="Copied";}catch{
    const temp=document.createElement("textarea");temp.value=text;temp.style.position="fixed";temp.style.opacity="0";document.body.append(temp);temp.select();let copied=false;try{copied=document.execCommand("copy");}catch{}temp.remove();button.textContent=copied?"Copied":"Copy failed";
  }
  setTimeout(()=>{button.textContent=original;},1700);
}
code.addEventListener("input",edited);code.addEventListener("scroll",sync);
code.addEventListener("keydown",e=>{
  if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();runCode();}
  if(e.key==="Tab"&&!e.shiftKey){e.preventDefault();const start=code.selectionStart,end=code.selectionEnd;code.setRangeText("    ",start,end,"end");edited();}
});
example.addEventListener("change",()=>loadExample());
for(const button of document.querySelectorAll("[data-lesson]"))button.addEventListener("click",()=>{
  const guidedFix=["typo","inclusive"].includes(button.dataset.lesson);
  if(guidedFix&&code.value!==examples[example.value].source&&!window.confirm("Replace your edited playground code with this exercise?"))return;
  example.value=button.dataset.lesson;setMode(guidedFix?"normal":"trace");loadExample();
  if(guidedFix)runCode();
  byId("playground").scrollIntoView({behavior:"auto",block:"start"});
  code.focus({preventScroll:true});
});
byId("normal-mode").addEventListener("click",()=>{if(mode!=="normal"){setMode("normal");byId("make-task").hidden=true;}});
byId("trace-mode").addEventListener("click",()=>{if(mode!=="trace"){setMode("trace");byId("make-task").hidden=!examples[example.value].make;}});
byId("trace-restart").addEventListener("click",()=>moveStep(0));
byId("trace-prev").addEventListener("click",()=>moveStep(stepIndex-1));
byId("trace-next").addEventListener("click",()=>moveStep(stepIndex+1));
byId("trace-end").addEventListener("click",()=>moveStep(replay.steps.length-1));
byId("reset").addEventListener("click",()=>loadExample());
byId("run").addEventListener("click",()=>runCode());
byId("copy-code").addEventListener("click",()=>copyText(byId("copy-code"),code.value));
byId("copy-install").addEventListener("click",()=>copyText(byId("copy-install"),byId("install-code").textContent));
byId("download").addEventListener("click",()=>{
  const url=URL.createObjectURL(new Blob([code.value],{type:"text/plain;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="main.semen";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
byId("clear-output").addEventListener("click",()=>{if(active)finish();clearReplay();output.textContent="";output.className="";setStatus("Ready");timing.textContent="";});
// Only the fixed exercise uses the interpreter directly. Free-form editor
// programs continue to run in a terminable worker.
const comparison=document.createElement("select");
comparison.id="review-comparison";
comparison.setAttribute("aria-label","Compare disk usage with 90 percent");
for(const rule of reviewRules)comparison.add(new Option(rule,rule));
const [prefix,suffix]=diskAlert().split(reviewRules[0]);
colorize(byId("review-code"),prefix);
byId("review-code").append(comparison);
colorize(byId("review-code"),suffix);

function clearChecks(){
  const original=comparison.value===reviewRules[0];
  byId("review-version").textContent=original?"Sample AI draft":"Your revision";
  byId("review-reset").disabled=original;
  byId("review-results").hidden=true;
  byId("review-rows").replaceChildren();
  byId("review-summary").textContent="";
}
comparison.addEventListener("change",clearChecks);
byId("review-reset").addEventListener("click",()=>{
  comparison.value=reviewRules[0];clearChecks();comparison.focus();
});
byId("review-test").addEventListener("click",()=>{
  clearChecks();
  const misses=[];
  for(const usage of [89,90,91]){
    const expected=usage<90?"Everything is fine":"Disk space is running low";
    const actual=run(diskAlert(usage,comparison.value)).join("\n");
    const matched=expected===actual;
    if(!matched)misses.push(usage+"%");
    const row=document.createElement("tr");
    row.className=matched?"match":"miss";
    for(const value of [usage+"%",expected,actual,matched?"Pass":"Fail"]){
      const cell=document.createElement(row.cells.length?"td":"th");
      if(!row.cells.length)cell.scope="row";
      cell.textContent=value;row.append(cell);
    }
    byId("review-rows").append(row);
  }
  byId("review-results").hidden=false;
  byId("review-summary").textContent=misses.length
    ?"The rule misses "+misses.join(" and ")+". Which comparison includes 90% and everything above it?"
    :"All three cases pass. You just reviewed and corrected an AI draft.";
});
byId("review-open").addEventListener("click",()=>{
  const source=diskAlert(90,comparison.value);
  if(code.value!==examples[example.value].source && code.value!==source &&
     !window.confirm("Replace your edited playground code with the 90% example?"))return;
  example.value="review";setMode("trace");loadExample({source});
  byId("playground").scrollIntoView({block:"start"});
  runCode({focusReplay:true});
});

document.querySelector(".editor").classList.add("ready");
loadExample();
