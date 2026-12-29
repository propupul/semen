// Independent, bounded browser implementation of Semen 0.2.3.
export const VERSION = "0.2.3";
import {diagnostics, blocks, statements, classicExpected, hints, phrases} from "./diagnostics.mjs";

export class LanguageError extends Error {
  constructor(message, code=null, example=null, token=null, selection=null) {
    super(message);
    this.selection=selection;
    this.token=token;
    this.code=code;
    this.example=example;
  }
}

function problem(t,code,fields={}){
  const format=template=>template.replace(/\{\{|\}\}|\{(\w+)\}/g,(match,key)=>key?fields[key]:match[0]);
  let [message,example]=diagnostics[code];
  const explanation=format(message);
  if(fields.name?.length>64)fields={...fields,name:"score"};
  if(["arguments","classic_arguments"].includes(code)&&fields.expected>12){
    fields={...fields,name:"smallExample"};
    example="// A smaller example with one value\n"+example;
  }
  throw new LanguageError(t.line+":"+t.col+": "+explanation,code,format(example),t,fields.selection);
}
function sampleValue(t){
  if(["NUMBER","true","false","nil"].includes(t.k)&&t.v.length<=12)return t.v;
  if(t.k==="STRING"){
    if([...t.v].length<=128){
      try{if(!/\p{Surrogate}/u.test(JSON.parse(t.v)))return t.v;}catch{}
    }
    return '"Example"';
  }
  return "3";
}
function wrongArity(t,expected,given,readable){
  const count=expected<=12?expected:1;
  const params=Array.from({length:count},(_,i)=>"x"+(i+1));
  const unit=(readable?"value":"argument")+(expected===1?"":"s");
  problem(t,readable?"arguments":"classic_arguments",{
    name:t.v,expected,given,unit,params:params.join(", "),
    values:params.map((_,i)=>i+1).join(", "),result:params[0]||"1"
  });
}
const keyword = new Set("let fn return if else while print true false nil".split(" "));
const precedence = {"||":1,"&&":2,"==":3,"!=":3,"<":4,"<=":4,">":4,">=":4,"+":5,"-":5,"*":6,"/":6,"%":6};
const fail=(t,m)=>{throw new LanguageError(t.line+":"+t.col+": "+m);};
const quote = s => "'" + s.replaceAll("\\","\\\\") + "'";
function lex(src,keepNewlines=false) {
  if (src.length>20000) throw new LanguageError("Playground source limit: 20,000 characters.");
  const regex = /[ \t\r]+|\n|\/\/[^\n]*|"(?:[^"\\\r\n]|\\[^\r\n])*"|[0-9]+|[A-Za-z_][A-Za-z_0-9]*|==|!=|<=|>=|&&|\|\||[+*/%<>=!;(),{}\[\]-]|[^]/gyu;
  const tokens=[]; let line=1,col=1;
  while (regex.lastIndex<src.length) {
    let m=regex.exec(src); if(!m) throw new LanguageError("Unable to tokenize source");
    const v=m[0], t={v,line,col,k:v}; col+=[...v].length;
    if(v==="\n"){if(keepNewlines)tokens.push({...t,k:"NEWLINE"});line++;col=1;continue;}
    if (/^[ \t\r]/.test(v)||v.startsWith("//")) continue;
    if(v==='"')problem(t,"quote");
    if(v==="'")problem(t,"single_quote");
    if(v===":")problem(t,"colon");
    if(v==="."&&/[0-9]/.test(src[regex.lastIndex]||""))problem(t,"decimal");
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
  need(k){
    const t=this.peek();
    if(t.k===k)return this.take();
    if(this.readable){
      if(k==="]")problem(t,["NEWLINE","EOF"].includes(t.k)?"list_close":"list_comma");
      if(k===")")problem(t,"paren");
      if(k==="(")problem(t,"function");
      if(k==="NAME"){
        if(keyword.has(t.k))problem(t,"reserved",{name:t.v});
        problem(t,"name");
      }
    }else if(Object.hasOwn(classicExpected,k))problem(t,classicExpected[k]);
    fail(t,"expected "+quote(k)+", got "+quote(t.v||"end of file"));
  }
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
    else if(t.k==="["){
      const values=[];
      if(this.peek().k!=="]")do{
        if(this.readable&&["]",","].includes(this.peek().k))problem(this.peek(),"list_tail");
        values.push(this.expr());
      }while(this.accept(","));
      this.need("]");left={kind:"list",t,values};
    }
    else if(t.k==="("){left=this.expr();this.need(")");}
    else {
      if(this.readable){
        if([";","{","}"].includes(t.k))problem(t,t.k===";"?"semicolon":"brace");
        if(["NEWLINE","EOF",")","]"].includes(t.k))problem(t,"no_value");
      }
      fail(t,"expected expression, got "+quote(t.v||"end of file"));
    }
    while(true){
      const [k,count]=this.operator();
      if((precedence[k]||0)<min)break;
      const op={...this.take(),k};
      for(let i=1;i<count;i++)op.v+=" "+this.take().v;
      left={kind:"binary",t:op,left,right:this.expr(precedence[k]+1)};
    }
    return left;
  }
}

const reserved=new Set("be set to define otherwise end for each in is at least most greater less than not plus minus times divided by modulo and or".split(" "));
class ReadableParser extends Parser {
  get readable(){return true;}
  word(word){const t=this.peek();return t.v===word&&(t.k==="NAME"||t.k===word);}
  acceptWord(word){return this.word(word)?this.take():null;}
  needWord(word,context=""){
    if(this.word(word))return this.take();
    if(word==="be"||word==="to"){
      const after=this.i+(this.peek().k==="="?1:0);
      problem(this.peek(),word==="be"?"let_be":"set_to",{
        name:this.tokens[this.i-1].v,value:sampleValue(this.tokens[after])
      });
    }
    if(word==="in"||word==="each")problem(this.peek(),word);
    fail(this.peek(),"expected "+quote(word)+(context?" "+context:""));
  }
  validateName(t){if(reserved.has(t.v))problem(t,"reserved",{name:t.v});}
  name(){const t=this.need("NAME");this.validateName(t);return t;}
  operator(){
    for(const [words,k] of phrases)if(words.every((word,i)=>this.tokens[this.i+i]?.v===word))return [k,words.length];
    return super.operator();
  }
  unary(t){return t.k==="NAME"&&t.v==="not"?"!":super.unary(t);}
  skipLines(){while(this.accept("NEWLINE")){}}
  lineEnd(){
    if(this.accept("NEWLINE")){this.skipLines();return;}
    const t=this.peek();
    if(t.k==="EOF")return;
    if([";","{","}"].includes(t.k))problem(t,t.k===";"?"semicolon":"brace");
    const prev=this.tokens[this.i-1];
    if(t.k==="="&&!reserved.has(prev.v)){
      problem(t,"compare",{name:prev.k==="NAME"?prev.v:"x",value:sampleValue(this.tokens[this.i+1])});
    }
    problem(t,"lines");
  }
  program(){this.skipLines();const b=[];while(this.peek().k!=="EOF")b.push(this.word("define")?this.fn():this.stmt());return b;}
  body(opening,allowOtherwise=false){
    const b=[];while(!this.word("end")&&!(allowOtherwise&&this.word("otherwise"))){if(this.peek().k==="EOF")problem(opening,"end",{head:opening.v,block:blocks[opening.v]});b.push(this.stmt());}return b;
  }
  close(){this.needWord("end");this.lineEnd();}
  fn(){
    const t=this.needWord("define"),name=this.name(),params=[];this.need("(");
    if(this.peek().k!==")")do{const p=this.name();if(params.includes(p.v))problem(p,"duplicate_param",{name:p.v});params.push(p.v);}while(this.accept(","));
    this.need(")");this.lineEnd();this.inFn=true;const body=this.body(t);this.inFn=false;this.close();return {kind:"fn",t,name,params,body};
  }
  stmt(){
    const t=this.peek();
    if(this.accept("let")){const name=this.name();this.needWord("be","after the variable name");const value=this.expr();this.lineEnd();return {kind:"let",t,name,value};}
    if(this.acceptWord("set")){const name=this.name();this.needWord("to","after the variable name");const value=this.expr();this.lineEnd();return {kind:"assign",t,name,value};}
    if(this.accept("print")){
      if(["NEWLINE","EOF"].includes(this.peek().k))problem(this.peek(),"empty_print");
      const value=this.expr();
      if(this.peek().k===",")problem(this.peek(),"print_many");
      this.lineEnd();return {kind:"print",t,value};
    }
    if(["if","while"].includes(t.k)&&["NEWLINE","EOF"].includes(this.tokens[this.i+1].k)){
      problem(t,"no_condition",{head:t.v,block:blocks[t.v]});
    }
    if(this.accept("return")){if(!this.inFn)problem(t,"return");const value=["NEWLINE","EOF"].includes(this.peek().k)?{kind:"literal",t,value:null}:this.expr();this.lineEnd();return {kind:"return",t,value};}
    if(this.accept("if")){const cond=this.expr();this.lineEnd();const yes=this.body(t,true);let no=[];if(this.acceptWord("otherwise")){if(this.peek().k==="if")problem(this.peek(),"otherwise_if");this.lineEnd();no=this.body(t);}this.close();return {kind:"if",t,cond,yes,no};}
    if(this.accept("while")){const cond=this.expr();this.lineEnd();const body=this.body(t);this.close();return {kind:"while",t,cond,body};}
    if(this.acceptWord("for")){this.needWord("each","after 'for'");const name=this.name();this.needWord("in","after the loop variable");const items=this.expr();this.lineEnd();const body=this.body(t);this.close();return {kind:"for",t,name,items,body};}
    if(this.word("define")||t.k==="fn")fail(t,"functions must be declared at top level; use 'define name(...)'");
    if(this.word("otherwise")||this.word("end")||this.word("else"))problem(t,t.v==="end"?"extra_end":t.v);
    if(t.k==="NAME"&&!reserved.has(t.v)&&this.tokens[this.i+1].k==="=")problem(this.tokens[this.i+1],"assignment",{name:t.v});
    const value=this.expr();this.lineEnd();return {kind:"expr",t,value};
  }
}
// Only failed parses are eligible for a phrase hint. Tokens inside strings
// and comments cannot match these rules.
function explainReadableFailure(tokens,error){
  if(!["reserved","lines","paren","list_comma"].includes(error.code))return;
  const i=tokens.indexOf(error.token),prev=tokens[i-1];
  if(prev&&error.code==="lines"&&(i===1||tokens[i-2].k==="NEWLINE")){
    const key=prev.v.toLowerCase();
    if(key!==prev.v&&Object.hasOwn(statements,key))
      problem(prev,"lowercase",{keyword:key,spelling:prev.v,block:statements[key]});
  }
  if(prev&&error.token.k==="["&&["NAME","]",")"].includes(prev.k))problem(error.token,"index");
  for(const rule of hints){
    const start=i-rule.failed;
    if(start<0||(rule.failed===0&&error.code==="reserved")||!rule.words.every((word,n)=>tokens[start+n]?.v===word))continue;
    const fields={...rule.fields};
    if(["inclusive","equal_to"].includes(rule.code)){
      const left=tokens[start-1],right=tokens[start+rule.words.length];
      fields.name=left?.k==="NAME"&&!reserved.has(left.v)?left.v:"x";
      fields.value=right.k==="NUMBER"||rule.code==="equal_to"?sampleValue(right):"3";
      fields.phrase=rule.words.join(" ");
      const last=tokens[start+rule.words.length-1];
      fields.selection=[tokens[start].col,last.col+last.v.length];
    }
    problem(tokens[start+rule.point],rule.code,fields);
  }
}

// Choose the diagnostic dialect only after ruling out a complete classic
// program. This keeps classic identifiers like "end" and "times" valid.
function preferReadableError(tokens){
  if(tokens.some((t,i)=>t.k==="fn"||(t.k==="let"&&tokens[i+2]?.k==="=")))return false;
  const markers=new Set("be set define otherwise end each is plus minus times divided modulo and or not".split(" "));
  if(tokens.some(t=>t.k==="NAME"&&markers.has(t.v)))return true;
  if(tokens.some(t=>["=","{","}"].includes(t.k)))return false;
  return tokens.every((t,i)=>t.k!==";"||["NEWLINE","EOF"].includes(tokens[i+1].k));
}
function parseSource(source){
  const tokens=lex(source,true);
  if(tokens.some(t=>[";","{","}"].includes(t.k))){
    try{
      const parser=new Parser(source,tokens.filter(t=>t.k!=="NEWLINE"));
      return [parser.program(),false];
    }catch(error){
      if(!(error instanceof LanguageError)||!preferReadableError(tokens))throw error;
    }
  }
  try{
    return [new ReadableParser(source,tokens).program(),true];
  }catch(error){
    if(error instanceof LanguageError)explainReadableFailure(tokens,error);
    throw error;
  }
}

class Scope{
  constructor(parent=null,label="Program"){this.parent=parent;this.label=label;this.values=new Map();}
  lookup(t,readable,assignment=null){
    for(let e=this;e;e=e.parent)if(e.values.has(t.v))return e;
    if(readable){
      if(assignment)problem(t,"first_set",{name:t.v,value:sampleValue(assignment)});
      problem(t,"unknown_name",{name:t.v});
    }
    fail(t,"undefined variable "+quote(t.v)+"; create it before using it");
  }
  define(t,v,readable){
    if(this.values.has(t.v)){
      if(readable)problem(t,"repeat_let",{name:t.v});
      fail(t,"variable "+quote(t.v)+" already declared in this scope");
    }
    this.values.set(t.v,v);
  }
}
class Returned{constructor(value){this.value=value;}}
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
  let readable=true;
  function bool(t,v){
    if(typeof v==="boolean")return v;
    if(readable){
      if(["if","while"].includes(t.k))problem(t,"condition",{head:t.v,block:blocks[t.v]});
      problem(t,t.k==="!"?"negate":"logic",{op:t.v});
    }
    fail(t,"expected a boolean");
  }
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
          const value=evaluate(n.value,env);env.define(n.name,value,readable);
          record("declare",t,env,()=> "Remember "+shorten(n.name.v)+" as "+preview(value).value+".");
        }
        else if(kind==="assign"){
          const target=env.lookup(n.name,readable,n.value.t),value=evaluate(n.value,env);target.values.set(n.name.v,value);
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
          const items=evaluate(n.items,env);if(!Array.isArray(items))problem(t,"not_list");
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
    if(kind==="name")return env.lookup(t,readable).values.get(t.v);
    if(kind==="call"){
      const f=functions.get(t.v);if(!f){if(readable)problem(t,"unknown_function",{name:t.v});fail(t,"undefined function "+quote(t.v));}
      if(f.params.length!==n.args.length)wrongArity(t,f.params.length,n.args.length,readable);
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
    if(kind==="unary"){const v=evaluate(n.value,env);if(t.k==="!")return !bool(t,v);if(typeof v!=="bigint"){if(readable)problem(t,"negative");fail(t,"unary - requires an integer");}return -v;}
    const l=evaluate(n.left,env),op=t.k;
    if(op==="&&")return bool(t,l)&&bool(t,evaluate(n.right,env));
    if(op==="||")return bool(t,l)||bool(t,evaluate(n.right,env));
    const r=evaluate(n.right,env);
    if(op==="=="||op==="!="){const same=equalValues(t,l,r,tick);return op==="=="?same:!same;}
    if(op==="+"&&typeof l==="string"&&typeof r==="string")return bounded(t,l+r);
    if(typeof l!=="bigint"||typeof r!=="bigint"){
      if(readable){
        const types=[typeof l,typeof r];
        if(op==="+"&&types.includes("string")&&types.includes("bigint"))problem(t,"mixed_plus",{op:t.v});
        problem(t,op==="+"?"plus":"numbers",{op:t.v});
      }
      fail(t,"operator "+quote(op)+" requires integers"+(op==="+"?" or two strings":""));
    }
    if((op==="/"||op==="%")&&r===0n){
      if(readable)problem(t,"zero",{op:t.v});
      fail(t,"division by zero; choose a divisor other than zero");
    }
    switch(op){case "+":return bounded(t,l+r);case "-":return bounded(t,l-r);case "*":return bounded(t,l*r);case "/":return floor(l,r);case "%":return l-floor(l,r)*r;case "<":return l<r;case "<=":return l<=r;case ">":return l>r;case ">=":return l>=r;default:fail(t,"unknown operator");}
  }
  try{
    const [parsed,isReadable]=parseSource(source);
    readable=isReadable;
    for(const n of parsed)if(n.kind==="fn"){if(functions.has(n.name.v))fail(n.name,"function "+quote(n.name.v)+" already declared");functions.set(n.name.v,n);}
    record("start",null,global,()=> "Ready. No instructions have executed yet.");
    execute(parsed.filter(n=>n.kind!=="fn"),global);
    record("complete",null,global,()=> "Program finished. Review the final output and compare it with your prediction.");
    return lines;
  }catch(error){recordError(error,global);throw error;}
}
