import {examples} from "./examples.mjs";
const byId=id=>document.getElementById(id);
const code=byId("code"),highlight=byId("highlight"),gutter=byId("line-numbers"),example=byId("example"),output=byId("output"),status=byId("status"),timing=byId("timing"),runButton=byId("run");
let active=null,timer=null;
const tokenPattern=/(\/\/[^\n]*|"(?:[^"\\\r\n]|\\[^\r\n])*"|\b(?:define|fn|let|be|set|to|return|if|otherwise|else|while|for|each|in|end|print|true|false|nil|is|at|least|most|greater|less|than|not|plus|minus|times|divided|by|modulo|and|or)\b|\b[0-9]+\b)/g;
function renderEditor(){
  const src=code.value,frag=document.createDocumentFragment();let last=0;
  for(const match of src.matchAll(tokenPattern)){
    frag.append(document.createTextNode(src.slice(last,match.index)));
    const span=document.createElement("span"),v=match[0];span.className=v.startsWith("//")?"comment":v.startsWith('"')?"str":/^\d/.test(v)?"num":"kw";span.textContent=v;frag.append(span);last=match.index+v.length;
  }
  frag.append(document.createTextNode(src.slice(last)+"\n"));
  highlight.replaceChildren(frag);gutter.textContent=Array.from({length:src.split("\n").length},(_,i)=>i+1).join("\n");
  sync();
}
function sync(){
  highlight.scrollTop=code.scrollTop;highlight.scrollLeft=code.scrollLeft;
  gutter.style.transform="translateY("+(-code.scrollTop)+"px)";
}
function setStatus(text,type=""){status.textContent=text;status.className=type?("status-"+type):"";}
function running(on){runButton.replaceChildren();if(!on){const icon=document.createElement("span");icon.className="triangle";icon.setAttribute("aria-hidden","true");runButton.append(icon);}runButton.append(document.createTextNode(on?"Stop":"Run code"));}
function finish(){if(active){active.terminate();active=null;}clearTimeout(timer);timer=null;running(false);}
function stop(message="Execution stopped."){finish();setStatus("Stopped");timing.textContent="";output.textContent=message;output.className="";}
function formatDiagnostic(message,source){
  const match=/^(\d+):(\d+): ([\s\S]*)$/.exec(message);
  if(!match)return "Error: "+message;
  const line=Number(match[1]),column=Number(match[2]),excerpt=source.split("\n")[line-1]||"";
  const expanded=excerpt.replace(/\t/g,"    ");
  const pad=[...excerpt].slice(0,column-1).join("").replace(/\t/g,"    ").length;
  const explanation=match[3].charAt(0).toUpperCase()+match[3].slice(1);
  return "Line "+line+", column "+column+": "+explanation+"\n\n"+expanded+"\n"+" ".repeat(pad)+"^";
}
function runCode(){
  if(active){stop();return;}
  output.textContent="Running…";output.className="";setStatus("Running");timing.textContent="";running(true);
  let worker;try{worker=new Worker(new URL("./worker.mjs",import.meta.url),{type:"module"});}catch(e){finish();output.textContent="Unable to start the browser runtime: "+e.message;output.className="error";setStatus("Runtime error","error");return;}
  active=worker;
  const source=code.value;
  worker.onmessage=({data})=>{
    if(active!==worker)return;
    finish();
    const lines=data.lines||[];
    output.textContent=lines.join("\n")+(data.ok?(lines.length?"":"Program completed without output."):(lines.length?"\n\n":"")+formatDiagnostic(data.message,source));
    output.className=data.ok?"":"error";setStatus(data.ok?"Completed":"Execution error",data.ok?"success":"error");timing.textContent=data.ms.toFixed(1)+" ms";
    byId("output-body").scrollTop=0;
  };
  worker.onerror=e=>{if(active!==worker)return;finish();output.textContent="Runtime error: "+(e.message||"worker failed");output.className="error";setStatus("Runtime error","error");};
  timer=setTimeout(()=>{if(active!==worker)return;finish();setStatus("Execution limit","error");output.textContent="Error: playground time limit reached.";output.className="error";},2000);
  worker.postMessage({source});
}
function loadExample(){
  if(active)finish();
  const chosen=examples[example.value];
  code.value=chosen.source;code.scrollTop=0;code.scrollLeft=0;renderEditor();
  byId("lesson-hint").hidden=!chosen.lesson;
  byId("lesson-text").textContent=chosen.lesson||"";
  output.textContent="Ready. Press Run code.";output.className="";timing.textContent="";setStatus("Ready");
}
async function copyText(button,text){
  const original=button.textContent;
  try{await navigator.clipboard.writeText(text);button.textContent="Copied";}catch{
    const temp=document.createElement("textarea");temp.value=text;temp.style.position="fixed";temp.style.opacity="0";document.body.append(temp);temp.select();let copied=false;try{copied=document.execCommand("copy");}catch{}temp.remove();button.textContent=copied?"Copied":"Copy failed";
  }
  setTimeout(()=>{button.textContent=original;},1700);
}
code.addEventListener("input",renderEditor);code.addEventListener("scroll",sync);
code.addEventListener("keydown",e=>{
  if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();runCode();}
  if(e.key==="Tab"&&!e.shiftKey){e.preventDefault();const start=code.selectionStart,end=code.selectionEnd;code.setRangeText("    ",start,end,"end");renderEditor();}
});
example.addEventListener("change",loadExample);
for(const button of document.querySelectorAll("[data-lesson]"))button.addEventListener("click",()=>{
  example.value=button.dataset.lesson;loadExample();
  byId("playground").scrollIntoView({behavior:"auto",block:"start"});
  code.focus({preventScroll:true});
});
byId("reset").addEventListener("click",loadExample);
byId("run").addEventListener("click",runCode);
byId("copy-code").addEventListener("click",()=>copyText(byId("copy-code"),code.value));
byId("copy-install").addEventListener("click",()=>copyText(byId("copy-install"),byId("install-code").textContent));
byId("download").addEventListener("click",()=>{
  const url=URL.createObjectURL(new Blob([code.value],{type:"text/plain;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="main.semen";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
byId("clear-output").addEventListener("click",()=>{if(active)finish();output.textContent="";output.className="";setStatus("Ready");timing.textContent="";});
document.querySelector(".editor").classList.add("ready");
loadExample();runCode();
