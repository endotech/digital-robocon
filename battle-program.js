'use strict';

const programLab={active:false,contest:false,run:null,finished:false,sources:new Map(),best:new Map()};
const programArea=$('program-source');
const programProgress=$('program-progress');
const programCourse=()=>programLab.contest?'solo':'stick';
const isContestRun=()=>programLab.active&&programLab.contest&&phase==='play';
const programKey=()=>programLab.contest?'solo-0':'delivery-'+$('blue').value;
function programCourtOptions(){
  if(!programLab.active||programLab.contest||!cargo.length)return {};
  const zone=sortingZones(0).spots[1],item=cargo[0];
  const badges=[{x:zone.x,z:zone.z,text:'ゴール B',color:'#0c6355',height:60}];
  if(!players[0].held&&!item.scored&&!item.lost)badges.push({x:item.x,z:item.y,text:'スティック',color:'#825211',height:35});
  return {badges};
}
function saveProgramDraft(){
  programLab.sources.set(programKey(),programArea.value);
}
function restoreProgramDraft(){
  programArea.value=programLab.sources.get(programKey())??'';
  programLab.currentRow=null;
}
function setProgramMessage(message,error=false){
  if(programProgress.textContent!==message)programProgress.textContent=message;
  programProgress.dataset.error=String(error);
}
function lockProgramLab(running){
  for(const id of ['program-step','program-load','program-run'])$(id).disabled=running;
  const contest=programLab.contest;
  $('program-run').textContent=contest?'▶ 本番スタート':'▶ 最初から実行';
  $('program-step').hidden=contest;
  $('program-stop').hidden=contest;
  $('program-stop').disabled=!running||contest;
  $('program-reset').hidden=contest&&!running&&phase==='ready';
  $('program-reset').textContent=contest?'やり直す':'位置を戻す';
  $('program-practice').disabled=running;
  $('program-contest').disabled=running;
  $('return-lobby').disabled=running&&contest;
  $('program-wide').disabled=running&&contest;
  $('pause').hidden=contest;
  $('program-file').disabled=running;
  programArea.readOnly=running;
  for(const b of document.querySelectorAll('#program-tools button,#program-library button'))b.disabled=running;
}
function resetProgramCourse(){
  programLab.run=null;
  programLab.finished=false;
  programLab.elapsed=0;
  programLab.currentRow=null;
  const contest=programLab.contest;
  $('program-result').hidden=true;
  $('program-values').textContent='';
  $('program-practice').setAttribute('aria-pressed',String(!contest));
  $('program-contest').setAttribute('aria-pressed',String(contest));
  silenceRobot();
  $('program-lab').classList.toggle('contest-run',contest);
  $('mode').value='solo';
  prepare();
  if(!contest){
    const zone=sortingZones(0).spots[1];
    cargo=[{kind:'stick',owner:0,x:zone.x,y:640,heading:0,height:0,heldBy:null,scored:false,spot:null}];
  }
  $('pause').textContent='一時停止';
  $('program-model').textContent=players[0].profile.name;
  $('program-goal').textContent=contest?
    '1人で90秒間の得点に挑戦。「やり直す」でコードを残してスタート位置に戻れます。':
    'スタート枠からスティックを1本運ぼう。B台に置いてフォークを離すと3点。';
  $('status').textContent=contest?'本番コート　制限時間90秒':'前進して拾う → 上げて運ぶ → 下げて置く → 後退する';
  showProgramRecord();
  lockProgramLab(false);
  setProgramMessage(contest?'本番用のコードを確認して、本番スタートを押そう。':'下の命令を1つ選んで「1命令ずつ実行」を押そう。');
  updateHud();
}
function openProgramLab(){
  programLab.active=true;
  programLab.sources.clear();
  programLab.contest=false;
  $('mode').value='solo';
  showBattleLobby('match');
  networkControls();
  $('match-view').classList.add('programming');
  $('program-lab').hidden=false;
  $('start').hidden=true;
  $('blue-label').textContent='得点';
  document.querySelector('.match-key').hidden=true;
  programLab.previousZoom=battleZoom;
  if(!battleZoom)$('court-zoom').click();
  restoreProgramDraft();
  resetProgramCourse();
}
function closeProgramLab(){
  saveProgramDraft();
  silenceRobot();
  programLab.active=false;
  programLab.contest=false;
  $('pause').hidden=false;
  $('return-lobby').disabled=false;
  $('program-wide').disabled=false;
  programLab.run=null;
  $('match-view').classList.remove('programming');
  $('program-lab').hidden=true;
  $('start').hidden=false;
  $('blue-label').textContent='青';
  $('program-record').hidden=true;
  setEditorWide(false);
  document.querySelector('.match-key').hidden=false;
  if(battleZoom!==programLab.previousZoom)$('court-zoom').click();
  $('mode').value='solo';
  $('pause').textContent='一時停止';
  prepare();
}
function showProgramRecord(){
  const record=$('program-record');
  record.hidden=programCourse()!=='solo';
  if(record.hidden)return;
  const key=(programLab.contest?'robocon-dtl-final-':'robocon-dtl-best-')+players[0].mechanism;
  let best=programLab.best.get(key)??0;
  try{best=Math.max(best,Number(localStorage.getItem(key))||0);}catch{}
  if(phase==='done'&&!programLab.run.error&&players[0].score>best){
    best=players[0].score;
    programLab.best.set(key,best);
    try{localStorage.setItem(key,String(best));}catch{}
  }
  record.textContent=(programLab.contest?'本番':'練習')+'の最高記録　'+best+' 点（この端末）';
}
function switchProgramStage(contest){
  if(programArea.readOnly||programLab.contest===contest)return;
  saveProgramDraft();
  programLab.contest=contest;
  restoreProgramDraft();
  resetProgramCourse();
}
$('program-practice').addEventListener('click',()=>switchProgramStage(false));
$('program-contest').addEventListener('click',()=>switchProgramStage(true));

function runProgramLab(single=false){
  if(programArea.readOnly||single&&programLab.contest)return;
  const source=programArea.value;
  if(!source.trim()){
    setProgramMessage('まず「前進」など、下の命令ボタンを押してください。');
    programArea.focus();
    return;
  }
  saveProgramDraft();
  let nodes;
  try{nodes=parseDolittle(source);}
  catch(error){setProgramMessage(error.message,true);programArea.focus();return;}
  const previous=programLab.run;
  const resume=single&&previous?.single&&!previous.error&&phase==='done'&&remaining>0;
  let run;
  if(resume){
    // すでに動かした部分は繰り返さず、追加した命令だけを後ろにつなぐ。
    if(!source.startsWith(previous.source)){
      setProgramMessage('前の行が変わりました。「最初に戻す」でスタート位置に戻してから試そう。',true);
      return;
    }
    run=previous;
    if(source!==run.source){
      run.pending.push(...nodes.slice(run.count));
      run.source=source;
      run.count=nodes.length;
    }
    if(run.exhausted&&!run.pending.length)return setProgramMessage('ここまで実行しました。下のボタンで次の命令を追加しよう。');
    run.done=false;run.blocked=0;run.exhausted=false;
    programLab.finished=false;
  }else{
    resetProgramCourse();
    const vars=new Map();
    run={iterator:dolittleCommands(nodes,players[0],vars),vars,pending:[],source,count:nodes.length,
      single,keys:new Set(),message:'準備中'};
    programLab.run=run;
  }
  if(programLab.contest&&!confirm('このプログラムで90秒の本番を始めますか？　実行中にコードを直すときは「やり直す」を押してください。')){
    programLab.run=null;
    return;
  }
  enableRobotSound();
  setEditorWide(false);
  lockProgramLab(true);
  phase='play';
  $('pause').disabled=programLab.contest;
  $('status').textContent=programLab.contest?'本番ロボコン　自動走行中':'プログラムを実行中';
}
function nextRobotInput(run,p,dt){
  const keys=run.keys;
  keys.clear();
  keys.duration=0;
  if(run.done)return keys;
  if(p.pit){
    run.done=true;run.message='故障で停止。もう一度実行しよう。';
    return keys;
  }
  try{
    while(!run.action){
      const result=run.iterator.next();
      if(result.done&&run.pending.length){
        run.iterator=dolittleCommands(run.pending.splice(0),p,run.vars);
        continue;
      }
      if(result.done){
        run.exhausted=true;
        run.done=true;
        run.message=run.blocked?'終了 · '+run.blocked+'行目で台や壁に接触':'終了';
        return keys;
      }
      const action=result.value;
      const axis=action.axis;
      const amount=action.value??(axis===7 ? 0.3 : axis===4?p.height:p.profile.lift-p.height);
      const speed=axis<2?330:axis<4?2.55*180/Math.PI:axis===4?(p.profile.down??p.profile.speed):axis===5?p.profile.speed:1;
      const distance=axis===4?Math.min(amount,p.height):axis===5?Math.min(amount,p.profile.lift-p.height):amount;
      if(distance<=1e-8){
        if(!run.single)continue;
        run.done=true;
        run.message=action.row+'行目　'+action.command+'（すでに端、または指定量が0です）';
        return keys;
      }
      if(axis===7)playRobotBeep(Math.min(distance,90));
      run.action=action;
      run.time=distance/speed;
      run.message=action.row+'行目　'+action.command;
    }
    const {axis}=run.action;
    if(axis<6)keys.add(controls[p.index][axis]);
    keys.duration=Math.min(dt,run.time);
    run.time-=keys.duration;
    run.before=[p.x,p.y,p.heading,p.height];
  }catch(error){
    run.done=true;run.error=true;run.message=error.message;
  }
  return keys;
}
function stepPrograms(dt){
  if(dt<=0)return;
  const run=programLab.run, p=players[0];
  const inputs=nextRobotInput(run,p,dt);
  // 同じコードで動きを比べられるように、自動制御中は故障を止める。
  stepBattleRobots(dt,()=>1,[inputs]);
  if(run.action&&!run.done){
    const [x,y,heading,height]=run.before;
    if(run.action.axis<4&&x===p.x&&y===p.y&&heading===p.heading&&height===p.height){
      run.blocked=run.action.row;
      run.time=0;
    }
    if(run.time<1e-8){
      if(run.single){
        run.done=true;
        run.message=run.action.row+'行目　'+run.action.command+' を確認';
      }
      run.action=null;
    }
  }
  programLab.finished=run.done&&!programLab.contest;
}
// 端末の描画速度によって旋回や荷物の接触位置が変わらないようにする。
function advanceProgramClock(dt){
  if(phase==='play'){
    programLab.elapsed+=dt;
    while(phase==='play'&&programLab.elapsed>=.025){
      step(.025);
      programLab.elapsed-=.025;
    }
  }
  programReadout();
}
function programReadout(){
  const run=programLab.run;
  if(!programLab.active||!run||phase==='ready')return;
  const row=run.action?.row;
  if(row&&phase==='play'&&programLab.currentRow!==programKey()+':'+row){
    programLab.currentRow=programKey()+':'+row;
    const lines=programArea.value.split('\n');
    const start=lines.slice(0,row-1).reduce((n,s)=>n+s.length+1,0);
    programArea.setSelectionRange(start,start+lines[row-1].length);
    programArea.scrollTop=Math.max(0,(row-3)*parseFloat(getComputedStyle(programArea).lineHeight));
  }
  if(phase==='done'){
    if(!programArea.readOnly)return;
    lockProgramLab(false);
    const score=players[0].score;
    $('status').textContent=(remaining>0?'実行終了　':'時間切れ　')+score+' 点';
    showProgramRecord();
    if(programLab.contest){
      const p=players[0];
      $('program-result').hidden=false;
      $('program-total').textContent='本番結果　'+score+' 点';
      $('program-summary').textContent='スティック '+p.sticks+'本 × 3点 ＋ ボール '+p.balls+'個 × 1点 ＋ ボーナス '+p.bonus+'点';
      $('status').textContent='競技終了　'+score+' 点';
      setProgramMessage(run.error?run.message:run.done?'プログラム終了。練習に戻って得点を伸ばそう。':'90秒で終了しました。',run.error);
      return;
    }
    programArea.setSelectionRange(run.source.length,run.source.length);
    if(run.error)return setProgramMessage(run.message,true);
    const p=players[0], item=cargo[0];
    if(run.single){
      if(!score){
        const text=run.blocked?run.blocked+'行目で台や壁に接触。':run.message;
        $('status').textContent=p.held?'スティックを運んでいます。':'スタートからの位置　横 '+Math.round(p.x-150)+' mm ／ 奥行 '+Math.round(p.y-150)+' mm';
        setProgramMessage(text+'　次の命令を追加するか、続きの命令を実行しよう。');
        return;
      }
    }
    const success=item.scored&&item.spot===1&&score>=3;
    const hint=success?'成功！ Bの台に置いてフォークを離せました。':
      p.held?'運んでいます。Bの台の上で下げてから後退しよう。':
      item.scored&&item.spot===1?'台に置けました。後退してフォークを離そう。':
      item.scored?'置く台を確認しよう。ゴールは中央のB台です。':
      item.lost?'コートの外に出ました。前進する距離を短くしよう。':
      run.blocked?run.blocked+'行目で台や壁に当たりました。高さと距離を確認しよう。':
      '棒にフォークを合わせてから上げよう。荷物あり が1になると運べます。';
    $('status').textContent=hint;
    setProgramMessage(score+' 点　'+hint);
  }else if(run.done&&programLab.contest){
    setProgramMessage(run.message+'　残り時間はコート上のアイテムの動きを見よう。',run.error);
  }else setProgramMessage(run.message,run.error);
}

function setEditorWide(wide){
  $('match-view').classList.toggle('editor-wide',wide);
  $('program-wide').setAttribute('aria-pressed',String(wide));
  $('program-wide').textContent=wide?'コートも表示する':'コードを全画面表示';
}
$('program-wide').addEventListener('click',()=>{
  if(isContestRun())return;
  setEditorWide($('program-wide').getAttribute('aria-pressed')!=='true');
});

$('program-run').addEventListener('click',()=>runProgramLab(false));
$('program-step').addEventListener('click',()=>runProgramLab(true));
$('program-reset').addEventListener('click',()=>{
  if(isContestRun()&&!confirm('今の挑戦を終了して、スタート位置に戻りますか？　途中の得点は記録されません。コードは残ります。'))return;
  resetProgramCourse();
  if(programLab.contest){
    programArea.setSelectionRange(0,0);
    programArea.scrollTop=0;
    programArea.focus();
    setProgramMessage('コードを直せます。「本番スタート」で90秒の競技を始めよう。');
  }
});
$('program-stop').addEventListener('click',()=>{
  silenceRobot();
  phase='ready';pressed.clear();opponentPressed.clear();
  programLab.run=null;lockProgramLab(false);
  $('pause').disabled=true;$('pause').textContent='一時停止';
  $('status').textContent='停止しました。実行すると最初から動きます。';
  setProgramMessage('コードを直して、もう一度実行できます。');
});
programArea.addEventListener('input',saveProgramDraft);
$('program-sense').addEventListener('click',()=>{
  const p=players[0];
  const show=(label,unit='')=>label+' '+(Math.round(robotSensor(p,label)*10)/10)+unit;
  $('program-values').textContent=[show('荷物あり'),show('高さ',' mm'),show('前方距離',' mm'),show('得点','点')].join('　');
});
const programReference=[
  ['前進','100 mm前に進む','ロボット！100 前進。'],
  ['後退','100 mm後ろに戻る','ロボット！100 後退。'],
  ['左回り','左へ90度回る','ロボット！90 左回り。'],
  ['右回り','右へ90度回る','ロボット！90 右回り。'],
  ['上げる','フォークを一番上へ。20 上げる なら20 mm上がる','ロボット！上げる。'],
  ['下げる','フォークを一番下へ。10 下げる なら10 mm下がる','ロボット！下げる。'],
  ['待つ','1秒だけ待つ','ロボット！1 待つ。'],
  ['音を鳴らす','ブザーを鳴らす時間を秒で指定。省略すると0.3秒','ロボット！0.3 音を鳴らす。'],
  ['繰り返し','50 mmの前進を3回行う','「\n  ロボット！50 前進。\n」！3 回繰り返す。'],
  ['条件分岐','前に100 mmより広い空きがあれば進む','「（ロボット！前方距離）＞100」！なら「\n  ロボット！100 前進。\n」実行。'],
  ['変数','距離に100を入れ、その値を使う','距離＝100。\nロボット！距離 前進。'],
  ['計算','四則計算は ＋、－、＊、／。ここでは50を足す','距離＝100。\n距離＝距離＋50。\nロボット！距離 前進。'],
  ['荷物あり','持っていれば1、空荷なら0。持っていたら前進','「（ロボット！荷物あり）＝1」！なら「\n  ロボット！100 前進。\n」実行。'],
  ['高さ','今の昇降量が30 mm未満なら上げる','「（ロボット！高さ）＜30」！なら「\n  ロボット！上げる。\n」実行。'],
  ['前方距離','台や壁までの走れる距離。最大1000 mm。近ければ止まって待つ','「（ロボット！前方距離）≦50」！なら「\n  ロボット！1 待つ。\n」実行。'],
  ['得点','3点以上取れたら後退する','「（ロボット！得点）≧3」！なら「\n  ロボット！100 後退。\n」実行。']
];
function insertRobotCode(code){
  if(programArea.readOnly)return;
  const i=programArea.selectionStart;
  const prefix=i&&programArea.value[i-1]!=='\n'?'\n':'';
  programArea.setRangeText(prefix+code+'\n',i,programArea.selectionEnd,'end');
  programArea.focus();
  saveProgramDraft();
}
for(const [label,hint,code] of programReference){
  const button=document.createElement('button');
  button.type='button';button.textContent=label;button.title=hint;
  button.addEventListener('click',()=>insertRobotCode(code));
  if($('program-tools').children.length<11)$('program-tools').append(button);
  const entry=document.createElement('button');
  entry.type='button';
  entry.textContent=label+'　'+hint;
  const sample=document.createElement('code');
  sample.textContent=code;
  entry.append(sample);
  entry.addEventListener('click',()=>insertRobotCode(code));
  $('program-library').append(entry);
}
$('program-save').addEventListener('click',()=>{
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([programArea.value],{type:'text/plain;charset=utf-8'}));
  link.download='robot-'+programCourse()+'.dtl';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
});
$('program-load').addEventListener('click',()=>$('program-file').click());
$('program-file').addEventListener('change',async event=>{
  const file=event.target.files[0];
  event.target.value='';
  if(!file)return;
  if(file.size>48000)return setProgramMessage('ファイルが大きすぎます。',true);
  const key=programKey();
  try{
    const source=await file.text();
    if(key!==programKey()||programArea.readOnly||!programLab.active)return;
    if(programArea.value.trim()&&!confirm('今のコードをファイルの内容に置き換えますか？'))return;
    programArea.value=source;saveProgramDraft();
  }catch{setProgramMessage('ファイルを読み込めませんでした。',true);}
});
