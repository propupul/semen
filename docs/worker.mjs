import {run} from "./interpreter.mjs";
self.onmessage=({data})=>{
  const start=performance.now(),lines=[],trace=[];
  let traceLimited=false;
  const options={onOutput:line=>lines.push(line)};
  if(data.trace===true){
    options.onTrace=step=>trace.push(step);
    options.onTraceLimit=()=>{traceLimited=true;};
  }
  try{
    run(data.source,options);
    self.postMessage({ok:true,lines,trace,traceLimited,ms:performance.now()-start});
  }catch(error){
    self.postMessage({ok:false,lines,trace,traceLimited,message:error.message||String(error),
      code:error.code??null,selection:error.selection??null,example:error.example??null,ms:performance.now()-start});
  }
};
