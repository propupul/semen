// Independent, bounded browser implementation of Semen 0.2.1.
export const VERSION = "0.2.1";
export class LanguageError extends Error {}
const keyword = new Set("let fn return if else while print true false nil".split(" "));
const precedence = {"||":1,"&&":2,"==":3,"!=":3,"<":4,"<=":4,">":4,">=":4,"+":5,"-":5,"*":6,"/":6,"%":6};
const fail=(t,m)=>{throw new LanguageError(t.line+":"+t.col+": "+m);};
const quote = s => "'" + s + "'";
function lex(src,keepNewlines=false) {
  if (src.length>20000) throw new LanguageError("Playground source limit: 20,000 characters.");
  const regex = /[ \t\r]+|\n|\/\/[^\n]*|"(?:[^"\\\r\n]|\\[^\r\n])*"|[0-9]+|[A-Za-z_][A-Za-z_0-9]*|==|!=|<=|>=|&&|\|\||[+*/%<>=!;(),{}\[\]-]|[^]/gy;
  const tokens=[]; let line=1,col=1;
  while (regex.lastIndex<src.length) {
    let m=regex.exec(src); if(!m) throw new LanguageError("Unable to tokenize source");
    const v=m[0], t={v,line,col,k:v}; col+=[...v].length;
    if(v==="\n"){if(keepNewlines)tokens.push({...t,k:"NEWLINE"});line++;col=1;continue;}
    if (/^[ \t\r]/.test(v)||v.startsWith("//")) continue;
    if(v.startsWith('"')&&v.length>=2)t.k="STRING";
    else if (/^[0-9]+$/.test(v))t.k="NUMBER";
    else if (/^[A-Za-z_]/.test(v))t.k=keyword.has(v)?v:"NAME";
    else if (!/^(==|!=|<=|>=|&&|\|\||[+*/%<>=!;(),{}\[\]-])$/.test(v))fail(t,"unexpected character "+quote(v));
    tokens.push(t);
  }
  tokens.push({k:"EOF",v:"",line,col}); return tokens;
}

class Parser {
  constructor(src,tokens=null){this.tokens=tokens||lex(src);this.i=0;this.inFn=false;}
  peek(){return this.tokens[this.i];}
  take(){const t=this.peek();if(t.k!=="EOF")this.i++;return t;}
  accept(k){return this.peek().k===k?this.take():null;}
  need(k){const t=this.peek();if(t.k!==k)fail(t,"expected "+quote(k)+", got "+quote(t.v||"end of file"));return this.take();}
  program(){const b=[];while(this.peek().k!=="EOF")b.push(this.peek().k==="fn"?this.fn():this.stmt());return b;}
  fn(){
    const t=this.need("fn"),name=this.need("NAME"),params=[];this.need("(");
    if(this.peek().k!==")")do{const p=this.need("NAME");if(params.includes(p.v))fail(p,"duplicate parameter");params.push(p.v);}while(this.accept(","));
    this.need(")");this.inFn=true;const body=this.block();this.inFn=false;return {kind:"fn",t,name,params,body};
  }
  block(){this.need("{");const b=[];while(!["}","EOF"].includes(this.peek().k))b.push(this.stmt());this.need("}");return b;}
  stmt(){
    const t=this.peek();
    if(this.accept("let")){const name=this.need("NAME");this.need("=");const value=this.expr();this.need(";");return {kind:"let",t,name,value};}
    if(this.accept("print")){const value=this.expr();this.need(";");return {kind:"print",t,value};}
    if(this.accept("return")){if(!this.inFn)fail(t,"return outside a function");const value=this.peek().k===";"?{kind:"literal",t,value:null}:this.expr();this.need(";");return {kind:"return",t,value};}
    if(this.accept("if")){const cond=this.expr(),yes=this.block(),no=this.accept("else")?this.block():[];return {kind:"if",t,cond,yes,no};}
    if(this.accept("while")){const cond=this.expr(),body=this.block();return {kind:"while",t,cond,body};}
    if(t.k==="NAME"&&this.tokens[this.i+1]?.k==="="){const name=this.take();this.take();const value=this.expr();this.need(";");return {kind:"assign",t,name,value};}
    if(t.k==="fn")fail(t,"functions must be declared at top level");
    const value=this.expr();this.need(";");return {kind:"expr",t,value};
  }
  operator(){return [this.peek().k,1];}
  unary(t){return t.k==="-"||t.k==="!"?t.k:null;}
  validateName(t){}
  expr(min=1){
    const t=this.take();let left;
    if(t.k==="NUMBER"){if(t.v.length>4096)fail(t,"playground integer limit");left={kind:"literal",t,value:BigInt(t.v)};}
    else if(t.k==="STRING"){let v;try{v=JSON.parse(t.v);if(/\p{Surrogate}/u.test(v))throw Error();}catch{fail(t,"invalid string literal");}left={kind:"literal",t,value:v};}
    else if(["true","false","nil"].includes(t.k))left={kind:"literal",t,value:t.k==="true"?true:t.k==="false"?false:null};
    else if(this.unary(t))left={kind:"unary",t:{...t,k:this.unary(t)},value:this.expr(t.v==="not"?3:7)};
    else if(t.k==="NAME"){this.validateName(t);left={kind:"name",t};if(this.accept("(")){const args=[];if(this.peek().k!==")")do{args.push(this.expr());}while(this.accept(","));this.need(")");left={kind:"call",t,args};}}
    else if(t.k==="["){const values=[];if(this.peek().k!=="]")do{values.push(this.expr());}while(this.accept(","));this.need("]");left={kind:"list",t,values};}
    else if(t.k==="("){left=this.expr();this.need(")");}
    else fail(t,"expected expression, got "+quote(t.v||"end of file"));
    while(true){const [k,count]=this.operator();if((precedence[k]||0)<min)break;const op={...this.take(),k};for(let i=1;i<count;i++)this.take();left={kind:"binary",t:op,left,right:this.expr(precedence[k]+1)};}
    return left;
  }
}

const phrases=[
  [["is","at","least"],">="],[["is","at","most"],"<="],
  [["is","greater","than"],">"],[["is","less","than"],"<"],
  [["is","not"],"!="],[["divided","by"],"/"],[["is"],"=="],
  [["plus"],"+"],[["minus"],"-"],[["times"],"*"],[["modulo"],"%"],
  [["and"],"&&"],[["or"],"||"]
];
const reserved=new Set("be set to define otherwise end for each in is at least most greater less than not plus minus times divided by modulo and or".split(" "));
class ReadableParser extends Parser {
  word(word){const t=this.peek();return t.v===word&&(t.k==="NAME"||t.k===word);}
  acceptWord(word){return this.word(word)?this.take():null;}
  needWord(word,context=""){if(!this.word(word))fail(this.peek(),"expected "+quote(word)+(context?" "+context:""));return this.take();}
  validateName(t){if(reserved.has(t.v))fail(t,quote(t.v)+" is a reserved word in readable syntax; choose another name");}
  name(){const t=this.need("NAME");this.validateName(t);return t;}
  operator(){for(const [words,k] of phrases)if(words.every((word,i)=>this.tokens[this.i+i]?.v===word))return [k,words.length];return super.operator();}
  unary(t){return t.k==="NAME"&&t.v==="not"?"!":super.unary(t);}
  skipLines(){while(this.accept("NEWLINE")){}}
  lineEnd(header=false){if(this.accept("NEWLINE"))this.skipLines();else if(this.peek().k!=="EOF"||header)fail(this.peek(),"expected the end of this line; put each instruction on its own line");}
  program(){this.skipLines();const b=[];while(this.peek().k!=="EOF")b.push(this.word("define")?this.fn():this.stmt());return b;}
  body(opening,allowOtherwise=false){
    const b=[];while(!this.word("end")&&!(allowOtherwise&&this.word("otherwise"))){if(this.peek().k==="EOF")fail(opening,"missing 'end' for this "+opening.v+" block");b.push(this.stmt());}return b;
  }
  close(){this.needWord("end");this.lineEnd();}
  fn(){
    const t=this.needWord("define"),name=this.name(),params=[];this.need("(");
    if(this.peek().k!==")")do{const p=this.name();if(params.includes(p.v))fail(p,"duplicate parameter");params.push(p.v);}while(this.accept(","));
    this.need(")");this.lineEnd(true);this.inFn=true;const body=this.body(t);this.inFn=false;this.close();return {kind:"fn",t,name,params,body};
  }
  stmt(){
    const t=this.peek();
    if(this.accept("let")){const name=this.name();this.needWord("be","after the variable name");const value=this.expr();this.lineEnd();return {kind:"let",t,name,value};}
    if(this.acceptWord("set")){const name=this.name();this.needWord("to","after the variable name");const value=this.expr();this.lineEnd();return {kind:"assign",t,name,value};}
    if(this.accept("print")){const value=this.expr();this.lineEnd();return {kind:"print",t,value};}
    if(this.accept("return")){if(!this.inFn)fail(t,"return outside a function");const value=["NEWLINE","EOF"].includes(this.peek().k)?{kind:"literal",t,value:null}:this.expr();this.lineEnd();return {kind:"return",t,value};}
    if(this.accept("if")){const cond=this.expr();this.lineEnd(true);const yes=this.body(t,true);let no=[];if(this.acceptWord("otherwise")){this.lineEnd(true);no=this.body(t);}this.close();return {kind:"if",t,cond,yes,no};}
    if(this.accept("while")){const cond=this.expr();this.lineEnd(true);const body=this.body(t);this.close();return {kind:"while",t,cond,body};}
    if(this.acceptWord("for")){this.needWord("each","after 'for'");const name=this.name();this.needWord("in","after the loop variable");const items=this.expr();this.lineEnd(true);const body=this.body(t);this.close();return {kind:"for",t,name,items,body};}
    if(this.word("define")||t.k==="fn")fail(t,"functions must be declared at top level; use 'define name(...)'");
    if(this.word("otherwise")||this.word("end"))fail(t,"unexpected "+quote(t.v)+"; check which block it belongs to");
    const value=this.expr();this.lineEnd();return {kind:"expr",t,value};
  }
}
function parseSource(source){
  const tokens=lex(source,true);
  return tokens.some(t=>[";","{","}"].includes(t.k))
    ? new Parser(source,tokens.filter(t=>t.k!=="NEWLINE")).program()
    : new ReadableParser(source,tokens).program();
}

class Scope{
  constructor(parent=null,label="Program"){this.parent=parent;this.label=label;this.values=new Map();}
  lookup(t){for(let e=this;e;e=e.parent)if(e.values.has(t.v))return e;fail(t,"undefined variable "+quote(t.v)+"; create it before using it");}
  define(t,v){if(this.values.has(t.v))fail(t,"variable "+quote(t.v)+" already declared in this scope");this.values.set(t.v,v);}
}
class Returned{constructor(value){this.value=value;}}
const bool=(t,v)=>{if(typeof v!=="boolean")fail(t,"expected a boolean");return v;};
const scalar=v=>v===null?"nil":String(v);
function display(t,v,tick){
  if(!Array.isArray(v))return scalar(v);
  const chunks=[];let size=0;
  const add=s=>{size+=s.length;if(size>32000)fail(t,"playground output limit reached");chunks.push(s);};
  function visit(value){tick(t);if(Array.isArray(value)){add("[");for(let i=0;i<value.length;i++){if(i)add(", ");visit(value[i]);}add("]");}else add(typeof value==="string"?JSON.stringify(value):scalar(value));}
  visit(v);return chunks.join("");
}
function equalValues(t,a,b,tick){
  tick(t);
  if(a===b)return true;
  if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length)return false;
  for(let i=0;i<a.length;i++)if(!equalValues(t,a[i],b[i],tick))return false;
  return true;
}
const floor=(a,b)=>{const q=a/b,r=a%b;return r!==0n&&((a<0n)!==(b<0n))?q-1n:q;};
const bounded=(t,v)=>{if(typeof v==="bigint"&&String(v).length>4097)fail(t,"playground integer limit");if(typeof v==="string"&&v.length>32000)fail(t,"playground string limit");return v;};

// Trace previews are deliberately bounded; they never mutate program state or
// use the interpreter's execution budget. Only active lexical scopes are shown.
const shorten=(s,n=100)=>s.length>n?s.slice(0,n-1)+"…":s;
function preview(v,level=0){
  if(v===null)return {type:"nil",value:"nil"};
  if(typeof v==="string")return {type:"text",value:shorten(JSON.stringify(shorten(v,100)),160)};
  if(Array.isArray(v)){
    if(level>=2)return {type:"list",value:"[…]"};
    const items=v.slice(0,6).map(x=>preview(x,level+1).value);
    if(v.length>6)items.push("…");
    return {type:"list",value:shorten("["+items.join(", ")+"]",160)};
  }
  return {type:typeof v==="bigint"?"integer":"boolean",value:shorten(String(v),160)};
}
function snapshot(env){
  const scopes=[];let count=0,truncated=false;
  for(let e=env;e;e=e.parent){
    if(scopes.length>=8){truncated=true;break;}
    const variables=[];
    for(const [name,value] of e.values){
      if(count>=24){truncated=true;break;}
      variables.push({name:shorten(name),...preview(value)});count++;
    }
    scopes.push({label:shorten(e.label),variables});
  }
  return {scopes,truncated};
}

export function run(source,{maxSteps=50000,maxDepth=100,onOutput=()=>{},onTrace=null,maxTraceSteps=400,onTraceLimit=()=>{}}={}){
  let remaining=maxSteps,depth=0,outputSize=0; const lines=[],global=new Scope(),functions=new Map(),calls=[];
  let traceCount=0,traceLimited=false,errorRecorded=false;
  // Recording is observational. The same evaluator runs with or without it.
  // Limit the number of snapshots independently of ordinary execution limits.
  const record=(kind,t,env,describe)=>{
    if(!onTrace)return;
    if(traceCount>=Math.max(0,Math.min(400,maxTraceSteps))){
      if(!traceLimited){traceLimited=true;onTraceLimit();}
      return;
    }
    traceCount++;
    onTrace({kind,line:t?.line??null,column:t?.col??null,description:describe(),
      ...snapshot(env),callStack:calls.slice(-8).map(x=>shorten(x)),callDepth:calls.length,outputCount:lines.length});
  };
  const tick=t=>{if(--remaining<0)fail(t,"playground execution limit reached");};
  function recordError(error,env){
    if(errorRecorded||error instanceof Returned)return;
    errorRecorded=true;
    const match=/^(\d+):(\d+): ([\s\S]*)$/.exec(error.message||String(error));
    record("error",match?{line:Number(match[1]),col:Number(match[2])}:null,env,
      ()=>shorten(match?match[3]:error.message||String(error),300));
  }
  function execute(body,env){
    try{
      for(const n of body){const {kind,t}=n;tick(t);
        if(kind==="let"){
          const value=evaluate(n.value,env);env.define(n.name,value);
          record("declare",t,env,()=> "Remember "+shorten(n.name.v)+" as "+preview(value).value+".");
        }
        else if(kind==="assign"){
          const target=env.lookup(n.name),value=evaluate(n.value,env);target.values.set(n.name.v,value);
          record("assign",t,env,()=> "Change "+shorten(n.name.v)+" to "+preview(value).value+".");
        }
        else if(kind==="print"){
          const line=display(t,evaluate(n.value,env),tick);outputSize+=line.length+1;if(outputSize>32000||lines.length>=1000)fail(t,"playground output limit reached");lines.push(line);onOutput(line);
          record("print",t,env,()=> "Print "+shorten(JSON.stringify(shorten(line,100)),160)+" to the output.");
        }
        else if(kind==="expr"){
          const value=evaluate(n.value,env);
          record("expression",t,env,()=> "Evaluate this expression: "+preview(value).value+".");
        }
        else if(kind==="return"){
          const value=evaluate(n.value,env);
          record("return",t,env,()=> "Return "+preview(value).value+" to the caller.");
          throw new Returned(value);
        }
        else if(kind==="if"){
          const yes=bool(t,evaluate(n.cond,env));
          record("condition",t,env,()=>yes?"The condition is true. Follow the if branch.":n.no.length?"The condition is false. Follow the alternative branch.":"The condition is false. Skip the if block.");
          execute(yes?n.yes:n.no,new Scope(env,yes?"If branch":"Alternative branch"));
        }
        else if(kind==="while"){
          let iteration=0;
          while(true){
            const yes=bool(t,evaluate(n.cond,env));
            record("while",t,env,()=>yes?"The condition is true. Start loop iteration "+(iteration+1)+".":"The condition is false. Leave the loop.");
            if(!yes)break;
            execute(n.body,new Scope(env,"While iteration "+(++iteration)));
          }
        }
        else if(kind==="for"){
          const items=evaluate(n.items,env);if(!Array.isArray(items))fail(t,"for each expects a list; use square brackets, such as [1, 2, 3]");
          let iteration=0;
          for(const item of items){
            tick(t);const local=new Scope(env,"List iteration "+(++iteration));local.define(n.name,item);
            record("for",t,local,()=> "Item "+iteration+" of "+items.length+": "+shorten(n.name.v)+" is "+preview(item).value+".");
            execute(n.body,local);
          }
          record("loop-end",t,env,()=>items.length?"Every item has been visited. Leave the loop.":"The list is empty. Skip the loop.");
        }
      }
    }catch(error){recordError(error,env);throw error;}
  }
  function evaluate(n,env){
    const {kind,t}=n;tick(t);
    if(kind==="literal")return n.value;
    if(kind==="list")return n.values.map(item=>evaluate(item,env));
    if(kind==="name")return env.lookup(t).values.get(t.v);
    if(kind==="call"){
      const f=functions.get(t.v);if(!f)fail(t,"undefined function "+quote(t.v));if(f.params.length!==n.args.length)fail(t,t.v+" expects "+f.params.length+" arguments, got "+n.args.length);
      const vals=n.args.map(a=>evaluate(a,env)),local=new Scope(global,"Function "+shorten(t.v));
      f.params.forEach((p,i)=>local.values.set(p,vals[i]));
      if(++depth>maxDepth)fail(t,"playground recursion limit reached");
      calls.push(t.v);
      try{
        record("call",t,local,()=> "Call "+shorten(t.v)+" with its own local variables.");
        execute(f.body,local);
        record("return",f.t,local,()=> "The function ended without a return instruction. Return nil.");
        return null;
      }catch(e){if(e instanceof Returned)return e.value;throw e;}finally{depth--;calls.pop();}
    }
    if(kind==="unary"){const v=evaluate(n.value,env);if(t.k==="!")return !bool(t,v);if(typeof v!=="bigint")fail(t,"unary - requires an integer");return -v;}
    const l=evaluate(n.left,env),op=t.k;
    if(op==="&&")return bool(t,l)&&bool(t,evaluate(n.right,env));
    if(op==="||")return bool(t,l)||bool(t,evaluate(n.right,env));
    const r=evaluate(n.right,env);
    if(op==="=="||op==="!="){const same=equalValues(t,l,r,tick);return op==="=="?same:!same;}
    if(op==="+"&&typeof l==="string"&&typeof r==="string")return bounded(t,l+r);
    if(typeof l!=="bigint"||typeof r!=="bigint")fail(t,"operator "+quote(op)+" requires integers"+(op==="+"?" or two strings":""));
    if((op==="/"||op==="%")&&r===0n)fail(t,"division by zero; choose a divisor other than zero");
    switch(op){case "+":return bounded(t,l+r);case "-":return bounded(t,l-r);case "*":return bounded(t,l*r);case "/":return floor(l,r);case "%":return l-floor(l,r)*r;case "<":return l<r;case "<=":return l<=r;case ">":return l>r;case ">=":return l>=r;default:fail(t,"unknown operator");}
  }
  try{
    const parsed=parseSource(source);
    for(const n of parsed)if(n.kind==="fn"){if(functions.has(n.name.v))fail(n.name,"function "+quote(n.name.v)+" already declared");functions.set(n.name.v,n);}
    record("start",null,global,()=> "Ready. No instructions have executed yet.");
    execute(parsed.filter(n=>n.kind!=="fn"),global);
    record("complete",null,global,()=> "Program finished. Review the final output and compare it with your prediction.");
    return lines;
  }catch(error){recordError(error,global);throw error;}
}
