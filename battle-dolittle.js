'use strict';

// 授業用ドリトルの一部を解釈する。ユーザー入力を JavaScript として実行しない。
const dolittleOperations={
  '前進':0,'後退':1,'左回り':2,'右回り':3,'左旋回':2,'右旋回':3,'下げる':4,'上げる':5,'待つ':6,'音を鳴らす':7
};
function parseDolittle(source){
  if(source.length>12000)throw Error('プログラムは12000文字以内にしてください。');
  const src=source.normalize('NFKC').replace(/\/\/[^\n]*|#[^\n]*/g,'').replace(/。/g,';').replace(/≧/g,'>=').replace(/≦/g,'<=');
  let pos=0;
  const line=()=>src.slice(0,pos).split('\n').length;
  function fail(message){throw Error(line()+'行目　'+message);}
  function space(){while(pos<src.length&&/\s/.test(src[pos]))pos++;}
  function read(pattern){
    space();
    const m=src.slice(pos).match(pattern);
    if(m)pos+=m[0].length;
    return m;
  }
  function need(token){
    if(!read(token))fail('繰り返すブロックの後に「！」を付けてください。');
  }
  const variables=new Set();
  function operand(){
    const literal=read(/^(?:\d+(?:\.\d+)?|\.\d+)/);
    if(literal)return Number(literal[0]);
    const name=read(/^[\p{L}_][\p{L}\p{N}_]*/u)?.[0];
    if(name&&variables.has(name))return name;
    fail('数値か、先に値を入れた変数を書いてください。');
  }
  function sequence(depth){
    if(depth>12)fail('「 」の入れ子は12段までです。');
    const nodes=[];
    for(;;){
      space();
      if(pos>=src.length){
        if(depth)fail('ブロックを閉じる 」 が必要です。');
        return nodes;
      }
      if(depth&&read(/^」/))return nodes;
      const row=line();
      if(read(/^「/)){
        const sensor=read(/^\(?\s*ロボット\s*!\s*(荷物あり|得点|高さ|前方距離)\s*\)?\s*(>=|<=|==|=|>|<)/);
        if(sensor){
          const value=operand();
          if(!read(/^」\s*!\s*なら\s*「/))fail('条件の後は 」！なら「 と書きます。');
          const body=sequence(depth+1);
          if(!read(/^実行/))fail('条件の最後に 実行。 を書きます。');
          nodes.push({row,test:sensor[1],op:sensor[2],value,body});
        }else{
          const body=sequence(depth+1);
          need(/^!/);
          const value=operand();
          if(!read(/^回\s*(?:繰り返す|繰りかえす|くりかえす)/))fail('例　「ロボット！100 前進。」！3 回繰り返す。');
          nodes.push({row,repeat:true,value,body});
        }
      }else if(read(/^ロボット\s*!/)){
        const value=/^(?:上げる|下げる|音を鳴らす)/.test(src.slice(pos).trimStart())?null:operand();
        const operation=read(/^(前進|後退|左回り|右回り|左旋回|右旋回|下げる|上げる|待つ|音を鳴らす)/);
        if(!operation)fail('前進・後退・左回り・右回り・上げる・下げる・待つ・音を鳴らす から選んでください。');
        nodes.push({row,command:operation[1],value});
      }else{
        const name=read(/^([\p{L}_][\p{L}\p{N}_]*)\s*=(?!=)/u)?.[1];
        if(!name)fail('命令は ロボット！100 前進。 のように書きます。');
        const value=operand();
        const op=read(/^[+\-*/]/)?.[0];
        const right=op?operand():null;
        nodes.push({row,name,value,op,right});
        variables.add(name);
      }
      if(!read(/^;/))fail('命令の最後に「。」を付けてください。');
    }
  }
  const nodes=sequence(0);
  if(!nodes.length)fail('命令を書いてから実行してください。');
  return nodes;
}

function robotSensor(robot,name){
  if(name==='荷物あり')return robot.held?1:0;
  if(name==='得点')return robot.score;
  if(name==='高さ')return robot.height;
  // 台や外壁に当たるまで今の向きで進める距離を、10 mmごとに測る。
  for(let n=10;n<=1000;n+=10){
    if(!canBattlePose({...robot,x:robot.x+n*Math.cos(robot.heading),y:robot.y+n*Math.sin(robot.heading)}))return n-10;
  }
  return 1000;
}
function* dolittleCommands(nodes,robot,variables=new Map()){
  let budget=10000;
  function* run(block){
    for(const node of block){
      const {row,command,name,op,test}=node;
      const fail=message=>{throw Error(row+'行目　'+message);};
      if(--budget<0)fail('命令が多すぎます。繰り返す回数を減らそう。');
      function evaluate(arg){
        if(typeof arg==='number'||arg===null)return arg;
        if(!variables.has(arg))fail(arg+' に値が入っていません。');
        return variables.get(arg);
      }
      const value=evaluate(node.value);
      if(name){
        const b=evaluate(node.right);
        const result=op==='+'?value+b:op==='-'?value-b:op==='*'?value*b:op==='/'?value/b:value;
        if(!Number.isFinite(result)||Math.abs(result)>100000)fail('計算結果を確認してください。');
        variables.set(name,result);
      }else if(node.repeat){
        if(!Number.isInteger(value)||value<0||value>500)fail('繰り返す回数は0～500の整数です。');
        for(let i=0;i<value;i++){
          if(--budget<0)fail('繰り返しが多すぎます。');
          yield* run(node.body);
        }
      }else if(test){
        const v=robotSensor(robot,test);
        const ok=op==='>'?v>value:op==='<'?v<value:op==='>='?v>=value:op==='<='?v<=value:v===value;
        if(ok)yield* run(node.body);
      }else{
        if(value!==null&&(value<0||value>10000))fail('命令の数値は0～10000です。');
        yield {row,command,axis:dolittleOperations[command],value};
      }
    }
  }
  yield* run(nodes);
}
