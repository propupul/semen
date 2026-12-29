import {run} from "./interpreter.mjs";
self.onmessage=({data})=>{
  const start=performance.now(),lines=[];
  try{
    run(data.source,{onOutput:line=>lines.push(line)});
    self.postMessage({ok:true,lines,ms:performance.now()-start});
  }catch(error){
    self.postMessage({ok:false,lines,message:error.message||String(error),ms:performance.now()-start});
  }
};
