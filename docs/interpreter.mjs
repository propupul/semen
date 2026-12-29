// Independent, bounded browser implementation of Semen 0.1.x.
export const VERSION = "0.1.1";
export class LanguageError extends Error {}
const keyword = new Set("let fn return if else while print true false nil".split(" "));
const precedence = {"||":1,"&&":2,"==":3,"!=":3,"<":4,"<=":4,">":4,">=":4,"+":5,"-":5,"*":6,"/":6,"%":6};
const fail=(t,m)=>{throw new LanguageError(t.line+":"+t.col+": "+m);};
const quote = s => "'" + s + "'";
function lex(src) {
  if (src.length>20000) throw new LanguageError("Playground source limit: 20,000 characters.");
  const regex = /[ \t\r]+|\n|\/\/[^\n]*|"(?:[^"\\\r\n]|\\[^\r\n])*"|[0-9]+|[A-Za-z_][A-Za-z_0-9]*|==|!=|<=|>=|&&|\|\||[+*/%<>=!;(),{}-]|[^]/gy;
  const tokens=[]; let line=1,col=1;
  while (regex.lastIndex<src.length) {
    let m=regex.exec(src); if(!m) throw new LanguageError("Unable to tokenize source");
    const v=m[0], t={v,line,col,k:v}; col+=v.length;
    if(v==="\n"){line++;col=1;continue;}
    if (/^[ \t\r]/.test(v)||v.startsWith("//")) continue;
    if(v.startsWith('"')&&v.length>=2)t.k="STRING";
    else if (/^[0-9]+$/.test(v))t.k="NUMBER";
    else if (/^[A-Za-z_]/.test(v))t.k=keyword.has(v)?v:"NAME";
    else if (!/^(==|!=|<=|>=|&&|\|\||[+*/%<>=!;(),{}-])$/.test(v))fail(t,"unexpected character "+quote(v));
    tokens.push(t);
  }
  tokens.push({k:"EOF",v:"",line,col}); return tokens;
}

class Parser {
  constructor(src){this.tokens=lex(src);this.i=0;this.inFn=false;}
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
  expr(min=1){
    const t=this.take();let left;
    if(t.k==="NUMBER"){if(t.v.length>4096)fail(t,"playground integer limit");left={kind:"literal",t,value:BigInt(t.v)};}
    else if(t.k==="STRING"){let v;try{v=JSON.parse(t.v);if(/\p{Surrogate}/u.test(v))throw Error();}catch{fail(t,"invalid string literal");}left={kind:"literal",t,value:v};}
    else if(["true","false","nil"].includes(t.k))left={kind:"literal",t,value:t.k==="true"?true:t.k==="false"?false:null};
    else if(t.k==="NAME"){left={kind:"name",t};if(this.accept("(")){const args=[];if(this.peek().k!==")")do{args.push(this.expr());}while(this.accept(","));this.need(")");left={kind:"call",t,args};}}
    else if(t.k==="-"||t.k==="!")left={kind:"unary",t,value:this.expr(7)};
    else if(t.k==="("){left=this.expr();this.need(")");}
    else fail(t,"expected expression, got "+quote(t.v||"end of file"));
    while((precedence[this.peek().k]||0)>=min){const op=this.take();left={kind:"binary",t:op,left,right:this.expr(precedence[op.k]+1)};}
    return left;
  }
}

class Scope{
  constructor(parent=null){this.parent=parent;this.values=new Map();}
  lookup(t){for(let e=this;e;e=e.parent)if(e.values.has(t.v))return e;fail(t,"undefined variable "+quote(t.v));}
  define(t,v){if(this.values.has(t.v))fail(t,"variable "+quote(t.v)+" already declared in this scope");this.values.set(t.v,v);}
}
class Returned{constructor(value){this.value=value;}}
const bool=(t,v)=>{if(typeof v!=="boolean")fail(t,"expected a boolean");return v;};
const display=v=>v===null?"nil":String(v);
const floor=(a,b)=>{const q=a/b,r=a%b;return r!==0n&&((a<0n)!==(b<0n))?q-1n:q;};
const bounded=(t,v)=>{if(typeof v==="bigint"&&String(v).length>4097)fail(t,"playground integer limit");if(typeof v==="string"&&v.length>32000)fail(t,"playground string limit");return v;};

export function run(source,{maxSteps=50000,maxDepth=100,onOutput=()=>{}}={}){
  let remaining=maxSteps,depth=0,outputSize=0; const lines=[],global=new Scope(),functions=new Map();
  const tick=t=>{if(--remaining<0)fail(t,"playground execution limit reached");};
  const parsed=new Parser(source).program();
  for(const n of parsed)if(n.kind==="fn"){if(functions.has(n.name.v))fail(n.name,"function "+quote(n.name.v)+" already declared");functions.set(n.name.v,n);}
  function execute(body,env){
    for(const n of body){const {kind,t}=n;tick(t);
      if(kind==="let")env.define(n.name,evaluate(n.value,env));
      else if(kind==="assign"){const target=env.lookup(n.name);target.values.set(n.name.v,evaluate(n.value,env));}
      else if(kind==="print"){const line=display(evaluate(n.value,env));outputSize+=line.length+1;if(outputSize>32000||lines.length>=1000)fail(t,"playground output limit reached");lines.push(line);onOutput(line);}
      else if(kind==="expr")evaluate(n.value,env);
      else if(kind==="return")throw new Returned(evaluate(n.value,env));
      else if(kind==="if")execute(bool(t,evaluate(n.cond,env))?n.yes:n.no,new Scope(env));
      else if(kind==="while")while(bool(t,evaluate(n.cond,env)))execute(n.body,new Scope(env));
    }
  }
  function evaluate(n,env){
    const {kind,t}=n;tick(t);
    if(kind==="literal")return n.value;
    if(kind==="name")return env.lookup(t).values.get(t.v);
    if(kind==="call"){
      const f=functions.get(t.v);if(!f)fail(t,"undefined function "+quote(t.v));if(f.params.length!==n.args.length)fail(t,t.v+" expects "+f.params.length+" arguments, got "+n.args.length);
      const vals=n.args.map(a=>evaluate(a,env)),local=new Scope(global);
      f.params.forEach((p,i)=>local.values.set(p,vals[i]));
      if(++depth>maxDepth)fail(t,"playground recursion limit reached");
      try{execute(f.body,local);}catch(e){if(e instanceof Returned)return e.value;throw e;}finally{depth--;}
      return null;
    }
    if(kind==="unary"){const v=evaluate(n.value,env);if(t.k==="!")return !bool(t,v);if(typeof v!=="bigint")fail(t,"unary - requires an integer");return -v;}
    const l=evaluate(n.left,env),op=t.k;
    if(op==="&&")return bool(t,l)&&bool(t,evaluate(n.right,env));
    if(op==="||")return bool(t,l)||bool(t,evaluate(n.right,env));
    const r=evaluate(n.right,env);
    if(op==="=="||op==="!=")return op==="=="?l===r:l!==r;
    if(op==="+"&&typeof l==="string"&&typeof r==="string")return bounded(t,l+r);
    if(typeof l!=="bigint"||typeof r!=="bigint")fail(t,"operator "+quote(op)+" requires integers"+(op==="+"?" or two strings":""));
    if((op==="/"||op==="%")&&r===0n)fail(t,"division by zero");
    switch(op){case "+":return bounded(t,l+r);case "-":return bounded(t,l-r);case "*":return bounded(t,l*r);case "/":return floor(l,r);case "%":return l-floor(l,r)*r;case "<":return l<r;case "<=":return l<=r;case ">":return l>r;case ">=":return l>=r;default:fail(t,"unknown operator");}
  }
  execute(parsed.filter(n=>n.kind!=="fn"),global);return lines;
}
