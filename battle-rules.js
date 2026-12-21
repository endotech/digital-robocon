'use strict';

const ruleCanvas=$('rule-court');
const ruleContext=ruleCanvas.getContext('2d');
const ruleKeys=new Set(),rulePointerKeys=new Map();
const ruleKeyButtons=Array.from($('rule-keypad').querySelectorAll('[data-rule-key]'));
const ruleButtons=Array.from($('rule-demo-tabs').querySelectorAll('[data-demo]'));
let rulePattern=1;
const rulePatternButtons=Array.from($('rule-patterns').querySelectorAll('[data-pattern]'));
let ruleIndex=0,ruleFrame=0,ruleLastTime=null,ruleLastPaint=0,ruleState=null;
const ruleCompleted=[false,false,false];
const practiceBadge=(x,z,text,color='#143e55',height=0)=>({x,z,text,color,height});

function newRulePractice(index){
  const robot={index:0,id:'blue',mechanism:'links',profile:profiles.links,x:sortingZones(0).spots[1].x,y:490,
    heading:Math.PI/2,height:0,held:null,repair:0,score:0,note:0};
  if(index===0){
    const tip=fork(robot);
    return {robot,cargo:[{kind:'stick',owner:0,x:tip.x,y:tip.y,heading:0,height:0,heldBy:null}]};
  }
  if(index===1){
    const zone=sortingZones(0).balls[0];
    Object.assign(robot,{x:zone.x,y:zone.z-390,heading:Math.PI/2});
    return {robot,cargo:[{kind:'ball',owner:0,x:zone.x,y:zone.z-205,color:2,height:0,heldBy:null,heading:0}]};
  }
  const blue=sortingZones(0).spots,red=sortingZones(1).spots;
  const sticks=blue.flatMap((zone,i)=>i<rulePattern
    ?[-31,31].map(offset=>({kind:'stick',spot:i,x:zone.x+offset,y:zone.z,owner:0,height:spotDeckHeight,heading:Math.PI/2,heldBy:null,scored:true}))
    :[]);
  for(let i=0;i<rulePattern;i++)sticks.push({kind:'stick',spot:i,x:red[i].x,y:red[i].z,owner:1,
    height:spotDeckHeight,heading:Math.PI/2,heldBy:null,scored:true});
  const ball=sortingZones(0).balls[1];
  sticks.push({kind:'ball',x:ball.x,y:ball.z,owner:0,height:0,heading:0,heldBy:null,scored:true,color:1});
  return {robot:null,cargo:sticks};

}
function runRulePhysics(dt){
  const game={players,cargo,keys:[...pressed]};
  players=[ruleState.robot];cargo=ruleState.cargo;
  pressed.clear();
  for(const key of [...ruleKeys,...rulePointerKeys.values()])pressed.add(key);
  try{
    stepBattleRobots(dt,()=>1);
    stepBattleItems(dt);
  }finally{
    ({players,cargo}=game);
    pressed.clear();
    for(const key of game.keys)pressed.add(key);
  }
}
function practiceDirection(robot,x,y,width){
  const dx=x-robot.x,dy=y-robot.y,c=Math.cos(robot.heading),s=Math.sin(robot.heading);
  const forward=dx*c+dy*s,lateral=-dx*s+dy*c;
  if(Math.abs(lateral)>width)return lateral<0?'ArrowLeft':'ArrowRight';
  return forward<0?'ArrowDown':'ArrowUp';
}
const ruleKeyNames={KeyE:'E',KeyQ:'Q',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'};
function ruleFeedback(){
  const finished=ruleCompleted[ruleIndex],robot=ruleState.robot;
  if(ruleIndex===0){
    if(finished)return {key:null,text:'クリア！ Bの台に載せて＋3点。'};
    if(robot.held){
      const target=sortingZones(0).spots[1],tip=battleForkPlacement(robot);
      const height=forkSupport(robot).height;
      if(height>=spotWallHeight&&insideZone({...robot.held,...tip},target))
        return {key:'KeyQ',text:'ここで止まり、Qを押したまま台に下ろす。'};
      if(height<spotWallHeight+10)
        return {key:'KeyE',text:'Eを押したまま、フォークを台の縁より高くする。'};
      const key=practiceDirection(robot,target.x,target.z,24);
      return {key,text:key==='ArrowUp'?'↑を押して、光っているBの台まで前進。':
        key==='ArrowDown'?'↓で少し下がって位置を合わせる。':ruleKeyNames[key]+'で向きをBの台に合わせる。'};
    }
    if(pickupCandidate(robot,robot.height,ruleState.cargo))return {key:'KeyE',text:'Eを押したまま、目の前のスティックを持ち上げる。'};
    if(forkSupport(robot).height>20)return {key:'KeyQ',text:'Qでフォークを下げる。'};
    const item=ruleState.cargo[0],key=practiceDirection(robot,item.x,item.y,32);
    return {key,text:ruleKeyNames[key]+'でフォークをスティックに合わせる。'};
  }
  if(ruleIndex===1){
    if(finished)return {key:null,text:'クリア！ ボールがエリアに入り＋1点。'};
    const ball=ruleState.cargo[0],key=practiceDirection(robot,ball.x,ball.y,38);
    return {key,text:key==='ArrowUp'?'↑を押したまま、ボールを色のついたエリアに押し込む。':
      ruleKeyNames[key]+'でボールに向きを合わせる。'};
  }
  return {key:null,text:'青の得点：スティック '+(rulePattern*2)+'本 × 3点 ＋ ボール1点 ＋ ボーナス'+spotBonus(rulePattern)+'点'};
}
function renderSpotComparison(){
  const results=$('rule-spot-results');
  results.innerHTML=['A','B','C'].map((letter,spot)=>{
    const sticks=ruleState.cargo.filter(item=>item.kind==='stick'&&item.spot===spot);
    const blue=sticks.filter(item=>item.owner===0).length,red=sticks.length-blue;
    const result=blue===red?'引き分け':blue>red?'青が取る':'赤が取る';
    return '<tr><th scope="row">'+letter+'</th><td class="spot-blue">'+blue+'本</td><td class="spot-red">'+red+'本</td><td>'+result+'</td></tr>';
  }).join('');
}
function updateRuleControls(){
  for(const button of ruleButtons){
    const index=Number(button.dataset.demo);
    button.disabled=index>0&&!ruleCompleted[index-1];
    button.setAttribute('aria-pressed',String(index===ruleIndex));
  }
  $('rule-patterns').hidden=ruleIndex!==2;
  $('rule-spot-guide').hidden=ruleIndex!==2;
  $('rule-replay').hidden=ruleIndex===2;
  for(const button of rulePatternButtons)button.setAttribute('aria-pressed',String(Number(button.dataset.pattern)===rulePattern));
  $('rule-next').disabled=!ruleCompleted[ruleIndex];
  $('rule-skip').hidden=ruleIndex===2;
  $('rule-next').textContent=ruleIndex===2?'相手を選ぶ':'次の練習へ';
  $('rule-practice-score').textContent=ruleCompleted[ruleIndex]?['＋3点','＋1点','青 '+(rulePattern*6+1+spotBonus(rulePattern))+'点'][ruleIndex]:'0点';
  const cue=ruleFeedback();
  const current=$('rule-current-key');
  current.hidden=!cue.key;
  current.textContent=ruleKeyNames[cue.key]||'';
  $('rule-keypad').hidden=ruleIndex===2||ruleCompleted[ruleIndex];
  for(const button of ruleKeyButtons){
    const key=button.dataset.ruleKey;
    button.classList.toggle('is-next',cue.key===key);
    button.classList.toggle('is-held',ruleKeys.has(key)||[...rulePointerKeys.values()].includes(key));
  }
  if($('rule-demo-caption').textContent!==cue.text)$('rule-demo-caption').textContent=cue.text;
}
function paintRulePractice(){
  const index=ruleIndex,done=ruleCompleted[index],robot=ruleState.robot;
  const blue=sortingZones(0),red=sortingZones(1);
  const zip=blue.spots[1],ball=blue.balls[0];
  const badges=index===0?[practiceBadge(zip.x,zip.z,done?'＋3点':robot.held?'ここへ運ぶ':'Bの台','#0d6251',spotWallHeight)]:
    index===1?[practiceBadge(ball.x,ball.z,done?'＋1点':'ボールエリア','#0d6251')]:
    [...blue.spots.flatMap((zone,i)=>[
      practiceBadge(zone.x,zone.z,zone.letter+' 青'+(i<rulePattern?2:0)+'本','#12608d',55),
      practiceBadge(red.spots[i].x,red.spots[i].z,zone.letter+' 赤'+(i<rulePattern?1:0)+'本','#9a384b',55)
    ]),practiceBadge(900,1005,'青 ボーナス＋'+spotBonus(rulePattern),'#0d6251',75),
      practiceBadge(blue.balls[1].x,blue.balls[1].z,'ボール ＋1点','#185875')];
  if(index===0&&!done&&!robot.held){const item=ruleState.cargo[0];badges.push(practiceBadge(item.x,item.y,'この棒を回収','#8d5713',55));}
  drawBattle3D(ruleCanvas,ruleContext,robot?[robot]:[],ruleState.cargo,colors,W,H,
    {demo:true,focus:index<2,badges});
}
function ruleTick(time){
  const dt=ruleLastTime===null?0:Math.min(.035,(time-ruleLastTime)/1000);
  ruleLastTime=time;
  if(ruleState.robot&&!ruleCompleted[ruleIndex]){
    runRulePhysics(dt);
    if(ruleState.cargo[0].scored){
      ruleCompleted[ruleIndex]=true;
      ruleKeys.clear();rulePointerKeys.clear();
    }
  }
  if(time-ruleLastPaint>=65){
    ruleLastPaint=time;updateRuleControls();paintRulePractice();
  }
  ruleFrame=requestAnimationFrame(ruleTick);
}
function stopRuleDemo(){
  if(ruleFrame)cancelAnimationFrame(ruleFrame);
  ruleFrame=0;ruleLastTime=null;ruleKeys.clear();rulePointerKeys.clear();
}
function startRulePractice(index){
  stopRuleDemo();
  ruleIndex=index;ruleState=newRulePractice(index);
  ruleCompleted[index]=index===2;
  if(index===2)renderSpotComparison();
  for(let i=index+1;i<ruleCompleted.length;i++)ruleCompleted[i]=false;
  ruleLastPaint=-Infinity;
  updateRuleControls();
  ruleCanvas.focus();
  ruleFrame=requestAnimationFrame(ruleTick);
}
function openRulePractice(){rulePattern=1;startRulePractice(0);}
for(const button of rulePatternButtons)button.addEventListener('click',()=>{
  rulePattern=Number(button.dataset.pattern);ruleState=newRulePractice(2);renderSpotComparison();updateRuleControls();paintRulePractice();
});
for(const button of ruleButtons)
  button.addEventListener('click',()=>startRulePractice(Number(button.dataset.demo)));
$('rule-replay').addEventListener('click',()=>startRulePractice(ruleIndex));
$('rule-next').addEventListener('click',()=>{
  if(!ruleCompleted[ruleIndex])return;
  if(ruleIndex===2)showBattleLobby('opponent');
  else startRulePractice(ruleIndex+1);
});
window.addEventListener('keydown',event=>{
  if($('rule-screen').hidden||!playerKeys.includes(event.code)||
    ['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName))return;
  event.preventDefault();ruleKeys.add(event.code);
});
window.addEventListener('keyup',event=>ruleKeys.delete(event.code));
window.addEventListener('blur',()=>{ruleKeys.clear();rulePointerKeys.clear();});
for(const button of ruleKeyButtons){
  button.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    event.preventDefault();button.setPointerCapture(event.pointerId);
    rulePointerKeys.set(event.pointerId,button.dataset.ruleKey);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])
    button.addEventListener(type,event=>rulePointerKeys.delete(event.pointerId));
}
