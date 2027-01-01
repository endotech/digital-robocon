'use strict';

$('return-design').addEventListener('click',event=>{
  if(window.parent===window)return;
  event.preventDefault();
  window.parent.postMessage({type:'battle-return-to-design'},'*');
});

let lobbyStage='robot', lobbyChoice=null;
const robotTraits={
  links:'フォークの傾きが変わりにくく、運搬が安定。',
  direct:'昇降が速い。旋回や昇降で荷物が落ちやすい。',
  pulley:'糸で巻き上げる方式。下降はゆっくり。',
  rack:'荷物が落ちにくい。故障時の復旧は長め。',
  free:'設計した機構の昇降幅で対戦。'
};

const robotReasons={
  links:'上下のリンクが平行に動き、フォークが水平に近いまま上がります。昇降はゆっくりにして、荷物を安定して運べる機体にしました。',
  direct:'モーターの回転がアームに直接伝わるので、昇降を最速にしました。上げるとフォークも傾くため、急な方向転換などで荷物を落としやすくしています。',
  pulley:'糸をドラムに巻き取って荷物を上げます。下ろすときは糸をゆっくり繰り出す設定です。糸の巻き方が乱れた場合を想定し、故障しやすく、修理にも時間がかかります。',
  rack:'ギヤが歯の付いた棒を動かし、フォークはガイドに沿ってまっすぐ上がります。荷物は最も安定します。修理時間は、歯のかみ合わせを直す場面を想定しています。',
  free:'組み立てた機構の種類に応じて、安定性や修理時間が決まります。部品が多いと昇降が遅くなり、昇降量は設計画面で干渉せず動けた範囲を使います。'
};

function drawRobotCard(canvas,kind,scale=1){
  const model=battleModels[kind]||battleModels.links;
  const ctx=canvas.getContext('2d');
  canvas.width=290*scale;canvas.height=170*scale;
  ctx.scale(scale,scale);
  ctx.fillStyle='#dce9ed';ctx.fillRect(0,0,290,170);
  const parts=[model.base,model.frames[2]];
  if(kind==='free'&&draft?.geometry?.length){
    const geometry=draft.geometry[0].solids.filter(vertices=>vertices.length===8);
    const v=[],f=[],palette=['#bc9764','#8b6645','#aa8255'];
    const sides=[[0,1,2,3],[4,5,6,7],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]];
    for(const solid of geometry){
      const start=v.length;
      v.push(...solid.map(([x,y,z])=>[4*x,4*(y+41),4*z]));
      for(let i=0;i<sides.length;i++)f.push([i%3,...sides[i].map(n=>n+start)]);
    }
    parts[1]={v,f,palette};
  }
  const faces=[];
  for(const mesh of parts){
    const vertices=mesh.v.map(([x,y,z])=>[127+x*.11-z*.07,126-y*.135+(x+z)*.034,x+z+y*.4]);
    for(const [ink,...indices] of mesh.f){
      const p=indices.map(i=>vertices[i]);faces.push({p,color:mesh.palette[ink],depth:p.reduce((sum,v)=>sum+v[2],0)/p.length});
    }
  }
  faces.sort((a,b)=>a.depth-b.depth);
  for(const {p,color} of faces){
    ctx.beginPath();ctx.moveTo(p[0][0],p[0][1]);
    for(const [x,y] of p.slice(1))ctx.lineTo(x,y);
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
  }
}
function renderLobbyCards(){
  if(lobbyStage!=='robot')return;
  if(lobbyChoice==='free'&&!draft)lobbyChoice=null;
  $('robot-next').disabled=!lobbyChoice;
  $('robot-skip-tutorial').disabled=!lobbyChoice;
  $('robot-program').disabled=!lobbyChoice;
  const cards=$('robot-cards');
  cards.replaceChildren();
  for(const [key,spec] of [...Object.entries(profiles),['free',draft]]){
    const card=document.createElement('button');
    card.type='button';card.className='robot-card';
    card.disabled=!spec;
    card.setAttribute('aria-pressed',String(lobbyChoice===key));
    const thumbnail=document.createElement('canvas');thumbnail.setAttribute('aria-hidden','true');
    const title=document.createElement('strong');title.textContent=spec?.name||'自由設計';
    const feature=document.createElement('small');feature.textContent=spec?robotTraits[key]:'動作確認できる設計がありません。';
    card.append(thumbnail,title,feature);
    drawRobotCard(thumbnail,key);
    card.addEventListener('click',()=>{
      lobbyChoice=key;
      for(const sibling of cards.children)sibling.setAttribute('aria-pressed',String(sibling===card));
      $('robot-next').disabled=false;
      $('robot-skip-tutorial').disabled=false;
      $('robot-program').disabled=false;
      renderRobotDetail();
    });
    cards.append(card);
  }
  renderRobotDetail();
}
function renderRobotDetail(){
  const panel=$('robot-detail');
  const spec=lobbyChoice==='free'?draft:profiles[lobbyChoice];
  panel.hidden=!spec;
  if(!spec)return;
  $('robot-detail-name').textContent=spec.name;
  const art=$('robot-detail-art');
  art.setAttribute('aria-label',spec.name+'の3D図');
  drawRobotCard(art,lobbyChoice,2);
  const stable=spec.drop<.10?'とても安定':spec.drop<.15?'安定':spec.drop<.35?'ふつう':'落としやすい';
  const stats=[
    ['上昇／下降',Math.round(spec.speed)+'／'+Math.round(spec.down??spec.speed)+' mm/s'],
    ['最大昇降量',Math.round(spec.lift)+' mm'],
    ['荷物の安定性',stable],
    ['故障の目安（昇降1秒）','約'+(chance(spec.fault,1)*100).toFixed(1)+'%'],
    ['修理時間',spec.repair.toFixed(1)+' 秒']
  ];
  $('robot-detail-stats').replaceChildren(...stats.map(([label,value])=>{
    const cell=document.createElement('div');
    const term=document.createElement('dt'), description=document.createElement('dd');
    term.textContent=label;
    description.textContent=value;
    cell.append(term,description);
    return cell;
  }));
  $('robot-detail-reason').textContent=robotReasons[lobbyChoice];
}
function showBattleLobby(stage){
  if(stage!=='match'&&programLab.active)closeProgramLab();
  lobbyStage=stage;
  $('robot-picker').hidden=stage!=='robot';
  $('opponent-picker').hidden=stage!=='opponent';
  $('rule-screen').hidden=stage!=='rules';
  if(stage==='rules')openRulePractice();
  else stopRuleDemo();
  $('match-view').hidden=stage!=='match';
  $('match-controls').hidden=stage!=='match';

  $('robot-next').disabled=!lobbyChoice;
  $('robot-skip-tutorial').disabled=!lobbyChoice;
  $('robot-program').disabled=!lobbyChoice;
  $('back-from-connect').hidden=stage!=='connect';
  $('peer-panel').hidden=stage!=='connect'&&stage!=='match'||$('mode').value!=='peer';
  $('network').hidden=stage!=='connect'&&stage!=='match'||$('mode').value!=='online';
  renderLobbyCards();
}
$('robot-program').addEventListener('click',()=>{
  if(!lobbyChoice)return;
  $('blue').value=lobbyChoice;
  openProgramLab();
});
$('robot-next').addEventListener('click',()=>{
  if(!lobbyChoice)return;
  $('blue').value=lobbyChoice;
  showBattleLobby('rules');
});
$('robot-skip-tutorial').addEventListener('click',()=>{
  if(!lobbyChoice)return;
  $('blue').value=lobbyChoice;
  showBattleLobby('opponent');
});
$('rule-skip').addEventListener('click',()=>showBattleLobby('opponent'));
function chooseBattleOpponent(mode){
  $('mode').value=mode;
  if(mode==='peer'||mode==='online')$('red').value=$('blue').value;
  prepare();showBattleLobby(mode==='peer'||mode==='online'?'connect':'match');networkControls();
}
for(const [button,mode] of [['choose-peer','peer'],['choose-solo','solo'],['choose-server','online']])
  $(button).addEventListener('click',()=>chooseBattleOpponent(mode));
$('rule-back').addEventListener('click',()=>showBattleLobby('robot'));

$('lobby-back').addEventListener('click',()=>showBattleLobby('rules'));
$('back-from-connect').addEventListener('click',()=>{
  if(peerPending())stopPeer();
  else if(battleRoom)$('room-leave').click();
  stopQRCamera();
  $('mode').value='solo';showBattleLobby('opponent');networkControls();
});
$('return-lobby').addEventListener('click',()=>{
  if(peerPending())stopPeer();
  else if(battleRoom)$('room-leave').click();
  stopQRCamera();
  lobbyChoice=null;$('mode').value='solo';
  prepare();showBattleLobby('robot');networkControls();
});
showBattleLobby('robot');
