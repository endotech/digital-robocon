'use strict';

let battleRoom=null, networkBusy=false, guestActions=0, seenActions=0;
const remoteKeys=new Set();
const sharedKeys=()=>controls[1].slice(0,6).filter(code=>remoteKeys.has(code));
const battleGuest=()=>battleRoom?.role==='guest';
const battleSessionActive=()=>Boolean(battleRoom);
const supportedNetwork=()=>location.protocol==='http:'||location.protocol==='https:';
const networkMessage=value=>{$('network-status').textContent=value;};

async function battleRequest(path,body){
  const response=await fetch('battle-api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!response.ok){
    let message='通信できません。両方の端末で通信対戦用のURLを開いてください。';
    try{message=(await response.json()).error||message;}catch{}
    throw Error(message);
  }
  return response.json();
}
function networkControls(){
  const online=$('mode').value==='online', peer=$('mode').value==='peer';
  updatePeerControls(peer);
  if(battleRoom?.connected&&typeof showBattleLobby==='function'&&lobbyStage==='connect')showBattleLobby('match');
  $('network').hidden=!online||Boolean(battleRoom?.connected);
  if(battleRoom?.direct&&battleRoom.connected)$('peer-panel').hidden=true;
  $('room-create').disabled=Boolean(battleRoom);
  $('room-join').disabled=Boolean(battleRoom);
  $('room-leave').disabled=!battleRoom;
  $('mode').disabled=Boolean(battleRoom)||peerPending();
  $('blue').disabled=battleGuest()||Boolean(battleRoom&&phase==='play');
  $('red').disabled=battleGuest()?phase==='play':Boolean(battleRoom);
  $('start').disabled=(online||peer)&&(!battleRoom||battleGuest()||!battleRoom.connected);
  if(battleGuest())$('pause').disabled=true;
  if(online&&!battleRoom)networkMessage(supportedNetwork()?'部屋を作るか、相手の部屋コードを入力します。':'通信対戦には同じWi-Fiで開けるサーバー版が必要です。');
}
async function connectRoom(create){
  if(networkBusy||!supportedNetwork())return;
  networkBusy=true;
  try{
    const code=$('room-code').value.trim().toUpperCase();
    const result=await battleRequest(create?'create':'join',{code});
    battleRoom={...result,role:create?'host':'guest',connected:!create};
    $('room-code').value=result.code;guestActions=0;seenActions=0;remoteKeys.clear();prepare();
    networkControls();
    networkMessage(create?'部屋 '+result.code+' · 相手の参加を待っています。':'部屋 '+result.code+' · 赤のロボットを選んでください。');
  }catch(error){networkMessage(error.message);}
  finally{networkBusy=false;}
}
function clearNetwork(){
  battleRoom=null;remoteKeys.clear();pressed.clear();prepare();networkControls();
}
$('mode').addEventListener('change',networkControls);
$('room-create').addEventListener('click',()=>connectRoom(true));
$('room-join').addEventListener('click',()=>connectRoom(false));
$('room-leave').addEventListener('click',async()=>{
  const room=battleRoom;if(!room)return;
  clearNetwork();
  try{await battleRequest('leave',room);}catch{}
});
window.addEventListener('blur',()=>remoteKeys.clear());
function battleStartOnline(){
  if(!['online','peer'].includes($('mode').value))return false;
  if(!battleRoom||battleGuest()||!battleRoom.connected)return true;
  start();
  if(battleRoom.red){
    players[1].mechanism=battleRoom.red.mechanism;
    players[1].profile=battleRoom.red.profile;
  }
  networkControls();
  return true;
}
function battleNetworkKey(event,down){
  if(!battleRoom)return false;
  const list=battleGuest()?controls[1]:controls[0];
  if(list.includes(event.code)){
    event.preventDefault();
    if(battleGuest()){
      if(down)remoteKeys.add(event.code);
      else remoteKeys.delete(event.code);
    }else if(down){
      pressed.add(event.code);

    }else pressed.delete(event.code);
  }
  return true;
}
function battlePayload(room){
  const selected=$('red').value;
  const payload={code:room.code,token:room.token};
  if(battleGuest()){
      payload.keys=sharedKeys();payload.actions=guestActions;
      const profile=selected==='free'&&draft?draft:profiles[selected]||profiles.direct;
      payload.red={mechanism:selected,profile};
    }else payload.state={players,cargo,phase,remaining,status:$('status').textContent};
  return payload;
}
function receiveBattleSync(room,result){
  if(room!==battleRoom)return;
    if(battleGuest()){
      if(result.state){
        ({players,cargo,phase,remaining}=result.state);
        $('status').textContent=result.state.status;
      }
      if(!room.direct)networkMessage('赤で接続中 · 矢印とQ/E');
    }else{
      if(room.connected&&!result.connected){opponentPressed.clear();seenActions=0;if(phase==='play')togglePause();}
      room.connected=result.connected;
      const red=result.red;
      if(red?.mechanism==='free'&&Number.isFinite(red.profile.lift)&&Number.isFinite(red.profile.speed)){
        const geometry=Array.isArray(red.profile.geometry)?red.profile.geometry.filter(frame=>
          frame&&Number.isFinite(frame.height)&&Array.isArray(frame.solids)&&frame.solids.every(solid=>
            Array.isArray(solid)&&solid.length===8&&solid.every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)))).slice(0,32):[];
        room.red={mechanism:'free',profile:{...profiles.links,name:'自由設計',
          lift:clamp(red.profile.lift,5,150),speed:clamp(red.profile.speed,20,100),
          drop:clamp(Number(red.profile.drop)||.13,0,1),fault:clamp(Number(red.profile.fault)||.016,0,.2),
          repair:clamp(Number(red.profile.repair)||2.4,.5,8),geometry}};
      }else room.red=red&&profiles[red.mechanism]?{mechanism:red.mechanism,profile:profiles[red.mechanism]}:null;
      for(const key of controls[1].slice(0,6)){
        if(result.keys?.includes(key))opponentPressed.add(key);else opponentPressed.delete(key);
      }

      if(phase==='play'&&Number.isInteger(result.actions)&&result.actions>seenActions)battlePitAction(players[1]);
      seenActions=result.actions||0;
      if(!room.direct)networkMessage(result.connected?'部屋 '+room.code+' · 参加者あり':'部屋 '+room.code+' · 相手の参加を待っています。');
    }
  networkControls();
}
async function exchange(){
  const room=battleRoom;
  if(!room||networkBusy)return;
  if(room.direct){sendPeerBattle(battlePayload(room));return;}
  networkBusy=true;
  try{
    receiveBattleSync(room,await battleRequest('sync',battlePayload(room)));
  }catch(error){
    if(room===battleRoom){clearNetwork();networkMessage(error.message);}
  }finally{networkBusy=false;}
}
refillOptions();prepare();networkControls();
setInterval(exchange,85);
requestAnimationFrame(animate);
