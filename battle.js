'use strict';

const profiles = {
  links:{name:'平行リンク式', speed:52, drop:.13, fault:.016, repair:2.4, lift:64},
  direct:{name:'直結アーム式', speed:91, drop:.58, fault:.009, repair:1.4, lift:81},
  pulley:{name:'プーリー式', speed:66, down:44, drop:.24, fault:.041, repair:3.5, lift:50},
  rack:{name:'ラック・ピニオン式', speed:76, drop:.09, fault:.028, repair:3.0, lift:44}
};
const playerKeys=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyE'];
const controls=[playerKeys,playerKeys];
const opponentPressed=new Set();
const $=id=>document.getElementById(id);
const canvas=$('court'),ctx=canvas.getContext('2d');
const W=1800,H=2010, matchLength=90;
const spotDeckHeight=38, spotWallHeight=50;
// ラックの可動部を3 mm高く取り付け、爪の下面も50 mmの縁を越えられるようにする。
// モデル座標は1 mmあたり4単位。描画・支持点・衝突判定で同じ頂点を使う。
const rackFrames=battleModels.rack.frames;
const rackMovingVertices=[];
rackFrames[0].v.forEach(([x,y,z],i)=>{
  const [topX,topY,topZ]=rackFrames.at(-1).v[i];
  if(topX===x&&topZ===z&&topY-y===profiles.rack.lift*4)rackMovingVertices.push(i);
});
for(const frame of rackFrames)for(const i of rackMovingVertices)frame.v[i][1]+=3*4;
const colors=['#267eb8','#b54b4a'];
const pressed=new Set();
let players=[],cargo=[],remaining=matchLength, phase='ready',draft=null, lastTime=null;

function refillOptions(){
  for(const id of ['blue','red']){
    const select=$(id), prior=select.value;
    const entries=Object.entries(profiles);
    if(draft)entries.push(['free',draft]);
    select.replaceChildren(...entries.map(([key,profile])=>new Option(profile.name,key)));
    select.value=entries.some(([k])=>k===prior)?prior:id==='blue'?'links':'direct';
  }
}
window.addEventListener('message',({source,data})=>{
  if(source!==window.parent||!data)return;
  if(data.type==='battle-pause'){if(phase==='play')togglePause();if(typeof stopQRCamera==='function')stopQRCamera();return;}
  if(data.type!=='battle-draft')return;
  const p=data.profile, basic=p&&profiles[p.mechanism];
  draft=basic&&Number.isFinite(p.lift)&&p.lift>=5 ? {
    ...basic,name:'自由設計',mechanism:p.mechanism,lift:Math.min(150,p.lift),
    speed:basic.speed/(1+Math.min(.25,Math.max(0,p.parts-6)*.018)), geometry:p.geometry
  }:null;
  if(!programLab.active&&(phase==='ready'||phase==='done')){refillOptions();prepare();}
  else refillOptions();
  if(typeof renderLobbyCards==='function')renderLobbyCards();
});

function prepare(){
  const solo=$('mode').value==='solo';
  players=['blue','red'].slice(0,solo?1:2).map((id,i)=>({
    id,index:i,mechanism:$(id).value,profile:$(id).value==='free'&&draft?draft:profiles[$(id).value]||profiles.links,
    x:i?1650:150,y:i?1860:150,heading:i?Math.PI:0,height:0,score:0,
    held:null,repair:0,pit:null,message:'',note:0
  }));
  cargo=players.flatMap(p=>Array.from({length:30},(_,i)=>({
    owner:p.index,kind:i<10?'stick':'ball',color:i%3,x:(p.index?1100:700)+(i%6)*73-180,
    y:(p.index?1530:440)+Math.floor(i/6)*73-145,
    heading:i%2*Math.PI/2,heldBy:null,scored:false,spot:null,height:0
  })));
  for(const id of ['red-label','red-card'])$(id).hidden=solo;
  remaining=matchLength;pressed.clear();opponentPressed.clear();phase='ready';
  $('pause').disabled=true;$('pause').textContent='一時停止';
  $('status').textContent='スティックはスポットに、ボールはボールエリアへ。';
  updateHud();
}
function start(){
  prepare();phase='play';
  $('pause').disabled=false;
  $('status').textContent='試合開始';
  canvas.focus();
}
function togglePause(){
  if(isContestRun())return;
  if(phase!=='play'&&phase!=='pause')return;
  phase=phase==='play'?'pause':'play';pressed.clear();opponentPressed.clear();
  $('pause').textContent=phase==='pause'?'再開':'一時停止';
  $('status').textContent=phase==='pause'?'一時停止中':'試合再開';
  if(phase==='play')canvas.focus();
}
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const chance=(rate,dt)=>1-Math.exp(-rate*dt);
const forkSupportCache=new Map();
function supportFromVertices(vertices){
  const tip=Math.max(...vertices.map(v=>v[0]));
  const nose=vertices.filter(v=>v[0]>=tip-23&&v[0]<=tip-13);
  const sample=nose.length?nose:vertices.filter(v=>v[0]>=tip-6);
  const height=Math.max(...sample.map(v=>v[1]));
  const side=Math.max(...sample.map(v=>Math.abs(v[2])));
  return {forward:tip-18,height,side:Math.max(0,side-5)};
}
function forkSupport(p,height=p.height,visual=false){
  const geometry=p.mechanism==='free'?p.profile.geometry:null;
  if(geometry?.length){
    const frame=geometry.reduce((a,b)=>Math.abs(a.height-height)<Math.abs(b.height-height)?a:b);
    const forward=frame.solids.flat().filter(v=>v[0]>20);
    if(forward.length)return supportFromVertices(forward.map(([x,y,z])=>[x,41+y,z]));
  }
  const kind=p.mechanism==='free'?(p.profile.mechanism||'links'):p.mechanism;
  const model=battleModels[kind]||battleModels.links;
  if(!forkSupportCache.has(kind))forkSupportCache.set(kind,model.frames.map(frame=>
    supportFromVertices(frame.v.map(v=>v.map(n=>n/4)))));
  const samples=forkSupportCache.get(kind);
  const i=clamp(height/p.profile.lift,0,1)*(samples.length-1);
  if(visual)return samples[Math.round(i)];
  const first=samples[Math.floor(i)],last=samples[Math.ceil(i)],ratio=i%1;
  return {forward:first.forward+(last.forward-first.forward)*ratio,height:first.height+(last.height-first.height)*ratio,
    side:first.side+(last.side-first.side)*ratio};
}
function fork(p){return battleForkPlacement(p);}
function battleForkPlacement(p,item=p.held,height=p.height,visual=false){
  const support=forkSupport(p,height,visual);
  const lateral=item?.kind==='ball'?support.side:0,c=Math.cos(p.heading),sn=Math.sin(p.heading);
  return {x:p.x+c*support.forward-sn*lateral,y:p.y+sn*support.forward+c*lateral,
    heading:p.heading+(item?.kind==='stick'?Math.PI/2:0),support:support.height};
}
const courtLayout=[0,1].map(side=>{
  const edge=side?1110:900;
  const inward=side?1:-1;
  // Figure on p. 2: start from the 38 mm end wall. The three outer spot
  // widths are 184 / 146 / 184 mm, with a 450 mm guide between spots.
  const outerWidths=[184,146,184],outerDepths=[126,184,126];
  const usableWidths=[178,140,178],usableDepths=[120,178,120];
  const guideLength=450,smallDepth=outerDepths[0];
  const boardX=x=>side?x:W-x;
  let cursor=38;
  const spots=[],balls=[];
  for(let i=0;i<3;i++){
    const x=boardX(cursor+outerWidths[i]/2);
    spots.push({x,z:edge+inward*outerDepths[i]/2,w:usableWidths[i],d:usableDepths[i]});
    cursor+=outerWidths[i];
    if(i<2){
      balls.push({x:boardX(cursor+guideLength/2),z:edge+inward*smallDepth/2,
        w:guideLength,d:smallDepth,guideZ:edge+inward*smallDepth});
      cursor+=guideLength;
    }
  }
  if(!side){spots.reverse();balls.reverse();}
  spots.forEach((spot,i)=>{spot.letter='ABC'[i];});
  return {spots,balls};
});
function sortingZones(side){return courtLayout[side];}
function insideZone(item,zone){
  const halfX=item.kind==='stick'?50*Math.abs(Math.cos(item.heading))+28*Math.abs(Math.sin(item.heading)):30;
  const halfY=item.kind==='stick'?50*Math.abs(Math.sin(item.heading))+28*Math.abs(Math.cos(item.heading)):30;
  return Math.abs(item.x-zone.x)+halfX<=zone.w/2&&Math.abs(item.y-zone.z)+halfY<=zone.d/2;
}
const spotBonus=count=>[0,1,4,6][count];
function refreshScore(final=false){
  const owned=players.map(p=>cargo.filter(it=>it.owner===p.index&&it.scored&&
    (!final||Math.hypot(it.x-fork(p).x,it.y-fork(p).y)>35)));
  const counts=owned.map(items=>[0,1,2].map(i=>items.filter(it=>it.spot===i).length));
  for(const p of players){
    const mine=owned[p.index];
    const other=counts[1-p.index];
    const won=other?counts[p.index].filter((n,i)=>n>other[i]).length:0;
    p.bonus=spotBonus(won);
    p.sticks=counts[p.index].reduce((a,b)=>a+b,0);
    p.bestSpot=Math.max(...counts[p.index]);
    p.ballAreas=new Set(mine.filter(item=>item.kind==='ball').map(item=>item.ballArea)).size;
    p.balls=mine.filter(it=>it.kind==='ball').length;
    p.score=p.sticks*3+p.balls+p.bonus;
  }
}
function note(p,message){p.message=message;p.note=1.7;}
function release(p,delivery,releaseHeight=p.height){
  const item=p.held, tip=fork(p);
  if(!item)return;
  item.heldBy=null;
  item.x=tip.x;item.y=tip.y;item.heading=tip.heading;
  item.vx=delivery?0:(p.vx||0)*.48;item.vy=delivery?0:(p.vy||0)*.48;item.spin=0;
  const zones=sortingZones(p.index);
  const spot=zones.spots.findIndex(zone=>insideZone(item,zone));
  item.scored=false;item.spot=null;item.height=0;
  if(delivery&&item.kind==='stick'&&spot>=0&&releaseHeight>=spotWallHeight){
    item.scored=true;item.spot=spot;item.height=spotDeckHeight;
    note(p,'スポット '+zones.spots[spot].letter+' · 3点');
  }else if(delivery&&item.kind==='ball'&&zones.balls.some(zone=>insideZone(item,zone))){
    item.scored=true;item.ballArea=zones.balls.findIndex(zone=>insideZone(item,zone));note(p,'ボールエリア · 1点');
  }else if(!delivery)note(p,'アイテムを落としました');
  else if(item.kind==='stick'&&spot>=0)note(p,'スポットの縁（50 mm）より上げてください');
  const bounds=p.index?[1110,2010]:[0,900];
  if(item.x<0||item.x>W||item.y<bounds[0]||item.y>bounds[1]){item.lost=true;item.scored=false;note(p,'コート外 · ロスト');}
  refreshScore();
  p.held=null;p.shake=0;p.lastMotion=0;p.motionGap=0;
}
function battleReach(p){
  const kind=p.mechanism==='free'?(p.profile.mechanism||'links'):p.mechanism;
  return {links:[92,159,49],direct:[103,191,38],pulley:[96,164,45],rack:[88,148,43]}[kind]||[90,160,46];
}
function pickupCandidate(p,height,items=cargo){
  let best=null,distance=Infinity;
  const c=Math.cos(p.heading),sn=Math.sin(p.heading),[, ,width]=battleReach(p);
  const support=forkSupport(p,height);
  const near=support.forward-47,far=support.forward+18;
  for(const item of items){
    if(item.owner!==p.index||item.lost||item.heldBy!==null||Math.abs(support.height-item.height)>13)continue;
    for(const point of itemSamples(item)){
      const dx=point.x-p.x,dy=point.y-p.y;
      const forward=dx*c+dy*sn,lateral=-dx*sn+dy*c;
      const radius=itemRadius(item.kind);
      if(forward+radius*.65<near||forward-radius*.65>far||Math.abs(lateral)>width+radius*.35)continue;
      const d=Math.hypot(forward-(near+far)/2,lateral);
      if(d<distance){best=item;distance=d;}
    }
  }
  return best;
}
function automaticFork(p,before){
  if(p.height>before&&!p.held){
    const best=pickupCandidate(p,before);
    if(!best)return;
    best.heldBy=p.index;best.scored=false;best.spot=null;
    best.vx=0;best.vy=0;best.spin=0;p.held=best;p.shake=0;p.lastMotion=0;p.motionGap=0;
    refreshScore();note(p,'回収');
  }else if(p.held&&p.height<before){
    const position=battleForkPlacement(p);
    const item={...p.held,...position};
    const zones=sortingZones(p.index);
    const onSpot=item.kind==='stick'&&zones.spots.some(zone=>insideZone(item,zone));
    const oldSupport=forkSupport(p,before).height;
    const floorSupport=forkSupport(p,0).height;
    if(onSpot&&oldSupport>=spotWallHeight&&position.support<=spotWallHeight)release(p,true,spotWallHeight);
    else if(p.height<=1.5||position.support<=floorSupport+.4)release(p,true,0);
  }
}
function battleBarriers(side){
  return sortingZones(side).spots.flatMap(({x,z,w,d})=>[
    {x,y:z,w,d,h:spotDeckHeight,platform:true},
    ...[-1,1].flatMap(sign=>[
      {x:x+sign*(w/2+2),y:z,w:4,d:d+8,h:spotWallHeight},
      {x,y:z+sign*(d/2+2),w,d:4,h:spotWallHeight}
    ])
  ]);
}
const battleWallShapes=new Map();
function battleWallPoints(p){
  const kind=p.mechanism==='free'?'links':p.mechanism;
  const model=battleModels[kind]||battleModels.links;
  const frame=Math.round((model.frames.length-1)*p.height/p.profile.lift);
  const cacheKey=kind+':'+frame;
  if(!battleWallShapes.has(cacheKey)){
    const scale=v=>v.map(a=>a/4);
    const joint=model.frames[frame].v.map(scale);
    const body=model.base.v.map(scale);
    battleWallShapes.set(cacheKey,{body,joint});
  }
  const {body,joint}=battleWallShapes.get(cacheKey);
  if(p.mechanism==='free'&&p.profile.geometry?.length){
    const nearest=p.profile.geometry.reduce((a,b)=>Math.abs(a.height-p.height)<Math.abs(b.height-p.height)?a:b);
    return [...body,...nearest.solids.flat().map(([x,y,z])=>[x,41+y,z])];
  }
  return body.concat(joint);
}
function canBattlePose(p){
  const floor=p.index?1110:0, ceiling=floor+900;
  const barriers=battleBarriers(p.index);
  const c=Math.cos(p.heading),s=Math.sin(p.heading);
  for(const b of barriers){
    const dx=b.x-p.x,dy=b.y-p.y;
    const x=b.w/2,y=b.d/2;
    const separated=Math.abs(dx)>=90*Math.abs(c)+108*Math.abs(s)+x||
      Math.abs(dy)>=90*Math.abs(s)+108*Math.abs(c)+y||
      Math.abs(dx*c+dy*s)>=90+x*Math.abs(c)+y*Math.abs(s)||
      Math.abs(-dx*s+dy*c)>=108+x*Math.abs(s)+y*Math.abs(c);
    if(!separated)return false;
  }
  return battleWallPoints(p).every(([x,h,z])=>{
    if(h>=89)return true;
    const a=p.x+x*c-z*s,b=p.y+x*s+z*c;
    if(a<0||a>W||b<floor||b>ceiling)return false;
    return !barriers.some(box=>h<box.h-.1&&Math.abs(a-box.x)<box.w/2&&Math.abs(b-box.y)<box.d/2);
  });
}
function updateCargoShake(p,dt){
  if(!p.held)return;
  const speed=Math.hypot(p.vx||0,p.vy||0);
  const signed=(p.vx||0)*Math.cos(p.heading)+(p.vy||0)*Math.sin(p.heading);
  const direction=Math.abs(signed)>80?Math.sign(signed):0;
  const tolerance=1.03-p.profile.drop*.74;
  p.shake=Math.max(0,(p.shake||0)-.48*dt);
  p.motionGap=(p.motionGap||0)+dt;
  if(direction){
    if(p.lastMotion&&direction!==p.lastMotion&&p.motionGap<.7)p.shake+=.61;
    p.lastMotion=direction;p.motionGap=0;
  }else if(p.motionGap>=.7)p.lastMotion=0;
  const turn=Math.abs(p.turnRate||0)/2.55;
  const heightFactor=clamp(forkSupport(p).height/90,0,1);
  p.shake+=turn*(speed>80?.67:.27)*(1+heightFactor*.45)*dt;
  if(p.shake>=tolerance){
    release(p,false);
    note(p,'操作の揺れで落下');
  }
}
function enterBattlePit(p,reason){
  if(p.pit)return;
  if(p.held){
    const item=p.held;
    Object.assign(item,{x:p.index?1100:700,y:p.index?1530:440,heldBy:null,height:0,vx:0,vy:0,spin:0,scored:false,spot:null});
    p.held=null;
  }
  Object.assign(p,{x:p.index?1650:150,y:p.index?1860:150,heading:p.index?Math.PI:0,height:0,
    vx:0,vy:0,turnRate:0,shake:0,lastMotion:0,motionGap:0,pit:'repairing',repair:p.profile.repair});
  note(p,reason+' · スタート位置へ');
}
function battlePitAction(p){
  if(phase!=='play'||p?.pit!=='ready')return;
  p.pit=null;
  const keys=p.index?opponentPressed:pressed;
  keys.clear();
  note(p,'再スタート');
}
function localPitAction(){
  const guest=typeof battleGuest==='function'&&battleGuest();
  const player=players[guest?1:0];
  if(phase!=='play'||player?.pit!=='ready')return;
  if(guest)guestActions++;
  else battlePitAction(player);
}
function stepBattleRobots(dt,random,programKeys=null){
  for(const p of players){
    p.note=Math.max(0,p.note-dt);
    if(p.pit){
      p.vx=0;p.vy=0;p.turnRate=0;
      if(p.pit==='repairing'){
        p.repair=Math.max(0,p.repair-dt);
        if(p.repair===0){p.pit='ready';note(p,'修理完了 · 再スタートを宣言');}
      }
      continue;
    }
    const [forward,back,left,right,down,up]=controls[p.index];
    const keys=programKeys?programKeys[p.index]:p.index===0?pressed:opponentPressed;
    const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
    const drive=axis(forward,back), turn=axis(right,left), lift=axis(up,down);
    const oldX=p.x,oldY=p.y,oldHeading=p.heading;
    const move=pose=>{
      if(!canBattlePose({...p,...pose}))return false;
      Object.assign(p,pose);return true;
    };
    const commandTime=programKeys?programKeys[p.index].duration:dt;
    if(turn)move({heading:oldHeading+turn*2.55*commandTime});
    const dx=drive*Math.cos(p.heading)*330*commandTime,dy=drive*Math.sin(p.heading)*330*commandTime;
    if(dx)move({x:p.x+dx});
    if(dy)move({y:p.y+dy});
    p.vx=(p.x-oldX)/Math.max(dt,.0001);p.vy=(p.y-oldY)/Math.max(dt,.0001);
    p.turnRate=(p.heading-oldHeading)/Math.max(dt,.0001);
    const oldHeight=p.height;
    if(lift)move({height:clamp(p.height+lift*(lift<0?p.profile.down??p.profile.speed:p.profile.speed)*commandTime,0,p.profile.lift)});
    automaticFork(p,oldHeight);
    // A spot top supports a held item even when the fork cannot descend further.
    if(lift<0&&p.held&&p.height===oldHeight&&forkSupport(p).height>=spotWallHeight&&forkSupport(p).height<spotWallHeight+16&&
       p.held.kind==='stick'&&sortingZones(p.index).spots.some(zone=>insideZone({...p.held,...battleForkPlacement(p)},zone)))
      release(p,true,spotWallHeight);
    const moved=p.height!==oldHeight;
    if(moved&&random()<chance(p.profile.fault,commandTime)){
      enterBattlePit(p,'故障');continue;
    }
    updateCargoShake(p,dt);
  }
}
function step(dt,random=Math.random){
  if(phase!=='play')return;
  remaining=Math.max(0,remaining-dt);
  if(remaining<1e-8)remaining=0;
  if(programLab.active)stepPrograms(dt);
  else stepBattleRobots(dt,random);
  stepBattleItems(dt);
  if(!remaining||programLab.active&&programLab.finished){
    refreshScore(true);
    phase='done';pressed.clear();$('pause').disabled=true;
    const [blue,red]=players;
    const difference=red&&(blue.score-red.score||Number(blue.ballAreas===2)-Number(red.ballAreas===2)||
      blue.sticks-red.sticks||blue.bestSpot-red.bestSpot);
    $('status').textContent=red ? difference===0?'同点 · 公式ルールではVゴール再試合':difference>0?'青の勝ち':'赤の勝ち' : '練習終了　'+blue.score+'点';
  }
}
function stickPlacementGuide(p){
  if(p.held?.kind!=='stick')return '';
  const tip=battleForkPlacement(p);
  const spots=sortingZones(p.index).spots;
  if(tip.support<spotWallHeight)return forkSupport(p,p.profile.lift).height<spotWallHeight?
    'この機体では台の縁に届きません':'E で持ち上げる（縁の高さは50 mm）';
  // 平行リンクなどは、下降中に荷物が前後にも動く。
  let placement=tip;
  if(p.mechanism!=='free'){
    for(let height=p.height-1;height>=0;height--){
      const next=battleForkPlacement(p,p.held,height);
      if(next.support<spotWallHeight)break;
      placement=next;
    }
  }
  const spot=spots.find(zone=>insideZone({...p.held,...placement},zone));
  if(spot)return 'スポット '+spot.letter+' に置けます。止まって Q で下ろす';
  if(spots.some(zone=>Math.abs(tip.x-zone.x)<zone.w/2+50&&Math.abs(tip.y-zone.z)<zone.d/2+60))
    return 'スティックの両端を台の内側に合わせる';
  return 'A・B・Cの台へ運ぶ';
}
function updateHud(){
  $('clock').textContent=Math.ceil(remaining)+' 秒';
  const local=players[typeof battleGuest==='function'&&battleGuest()?1:0];
  const notice=$('pit-notice');
  const state=local?.pit;
  notice.hidden=programLab.active||!state||!['play','pause'].includes(phase);
  if(!notice.hidden){
    const repairing=state==='repairing';
    notice.dataset.state=state;
    const title=$('pit-title'), text=repairing?'故障・修理中':'修理完了';
    if(title.textContent!==text)title.textContent=text;
    $('pit-countdown').hidden=!repairing;
    $('pit-action').hidden=repairing;
    $('pit-action').disabled=phase!=='play';
    if(repairing)$('pit-seconds').textContent=(Math.ceil(local.repair*10)/10).toFixed(1);
  }
  for(const p of players){
    const spec=p.profile,stability=spec.drop<.15?'安定':spec.drop<.35?'標準':'落としやすい';
    $(p.id+'-score').textContent=p.score+' 点';
    $(p.id+'-breakdown').textContent='棒 '+(p.sticks||0)+'本 ×3 ＋ 球 '+(p.balls||0)+'個 ×1 ＋ ボーナス '+(p.bonus||0);
    $(p.id+'-spec').textContent=Math.round(spec.speed)+' mm/s · 荷物 '+stability+' · 復旧 '+spec.repair.toFixed(1)+' 秒'+(forkSupport(p,spec.lift).height<spotWallHeight?' · スティックの縁に届きません':'');
    $(p.id+'-state').textContent=p.pit==='repairing'?'修理中 '+p.repair.toFixed(1)+' 秒':p.pit==='ready'?'修理完了 · 再スタート待ち':
      Math.round(p.height)+' mm · '+(p.held?((p.shake||0)>.35?'運搬中・揺れ注意':'運搬中'):'空荷')+(p.note?' · '+p.message:'')+(p===local&&p.held?.kind==='stick'?' · '+stickPlacementGuide(p):'');
  }
}
function animate(time){
  const dt=lastTime===null?0:Math.min(.05,(time-lastTime)/1000);
  lastTime=time;
  if(programLab.active)advanceProgramClock(dt);
  else if(!battleGuest())step(dt);
  updateHud();
  updateRobotSound(players[battleGuest()?1:0]);
  drawBattle3D(canvas,ctx,players,cargo,colors,W,H,programCourtOptions());
  requestAnimationFrame(animate);
}
const gameKeys=new Set(controls.flat());
$('pit-action').addEventListener('click',localPitAction);
window.addEventListener('keydown',event=>{
  if(programLab.active||phase!=='play'||['SELECT','INPUT','TEXTAREA'].includes(event.target.tagName))return;
  if(event.code==='KeyP'){
    if(!event.repeat){event.preventDefault();localPitAction();}
    return;
  }
  if(!gameKeys.has(event.code))return;
  enableRobotSound();
  if(battleNetworkKey(event,true))return;
  event.preventDefault();pressed.add(event.code);

});
window.addEventListener('keyup',event=>{if(!battleNetworkKey(event,false))pressed.delete(event.code);});
window.addEventListener('blur',()=>pressed.clear());
for(const id of ['blue','red','mode'])$(id).addEventListener('change',()=>{if(!battleSessionActive())prepare();});
$('start').addEventListener('click',()=>{enableRobotSound();if(!battleStartOnline())start();});$('pause').addEventListener('click',togglePause);

