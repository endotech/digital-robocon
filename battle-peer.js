'use strict';

let peerConnection=null, peerChannel=null, peerRole=null, peerWorking=false;
const peerPending=()=>Boolean(peerConnection);
const peerNotice=text=>{$('peer-status').textContent=text;};

function updatePeerControls(active){
  $('peer-panel').hidden=!active;
  $('peer-codes').hidden=Boolean(battleRoom?.direct);
  $('peer-host').disabled=peerPending()||peerWorking;
  $('peer-accept').disabled=peerPending()||peerWorking;
  $('peer-finish').disabled=peerRole!=='host'||!$('peer-output').value||peerWorking||Boolean(battleRoom);
  $('peer-copy').disabled=!$('peer-output').value;
  $('peer-leave').disabled=!peerPending();
  if(typeof refreshBattleQR==='function')refreshBattleQR();
}
async function peerCode(description){
  const data=JSON.stringify({type:description.type,sdp:description.sdp});
  if(typeof CompressionStream!=='function')return btoa(data);
  const stream=new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'));
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  return 'R1.'+btoa(String.fromCharCode(...bytes)).replace(/=+$/,'');
}
async function readPeerCode(expected){
  const raw=$('peer-input').value.replace(/\s/g,'');
  if(!raw||raw.length>60000)throw Error('相手のコードを入力してください。');
  let data;
  try{
    if(raw.startsWith('R1.')){
      const bytes=Uint8Array.from(atob(raw.slice(3)),c=>c.charCodeAt(0));
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
      const reader=stream.getReader();
      const decoder=new TextDecoder();
      let value='',length=0;
      for(;;){
        const part=await reader.read();
        if(part.done)break;
        length+=part.value.length;
        if(length>60000){await reader.cancel();throw Error('long code');}
        value+=decoder.decode(part.value,{stream:true});
      }
      data=JSON.parse(value+decoder.decode());
    }else data=JSON.parse(atob(raw));
  }catch{throw Error('コードを読み取れません。全文をコピーしてください。');}
  if(data?.type!==expected||typeof data.sdp!=='string'||!data.sdp.startsWith('v=0'))
    throw Error(expected==='offer'?'招待コードを貼り付けてください。':'応答コードを貼り付けてください。');
  return {type:data.type,sdp:data.sdp};
}
function gatherPeerCandidates(connection){
  if(connection.iceGatheringState==='complete')return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{
      connection.removeEventListener('icegatheringstatechange',onGather);
      reject(Error('接続情報を集められませんでした。同じWi-Fiへの接続を確認してください。'));
    },10000);
    function onGather(){
      if(connection.iceGatheringState!=='complete')return;
      clearTimeout(timer);
      connection.removeEventListener('icegatheringstatechange',onGather);
      resolve();
    }
    connection.addEventListener('icegatheringstatechange',onGather);
    onGather();
  });
}
function stopPeer(message='切断しました。'){
  if(typeof stopQRCamera==='function')stopQRCamera();
  const connection=peerConnection,channel=peerChannel;
  peerConnection=null;peerChannel=null;peerRole=null;
  channel?.close();connection?.close();
  $('peer-input').value='';$('peer-output').value='';
  if(battleRoom?.direct)clearNetwork();
  networkControls();
  peerNotice(message);
}
function openPeer(role){
  if(typeof RTCPeerConnection!=='function')throw Error('このブラウザではWebRTCを利用できません。');
  const connection=new RTCPeerConnection({iceServers:[]});
  peerConnection=connection;peerRole=role;
  connection.addEventListener('connectionstatechange',()=>{
    if(peerConnection!==connection)return;
    if(connection.connectionState==='failed')stopPeer('接続できません。同じWi-Fiで端末間通信が許可されているか確認してください。');
    if(connection.connectionState==='disconnected'){
      pressed.clear();remoteKeys.clear();
      if(role==='host'&&phase==='play')togglePause();
      peerNotice('通信が途切れました。');
    }
  });
  connection.addEventListener('datachannel',event=>{
    if(peerConnection===connection&&role==='guest'&&event.channel.label==='robocon')bindPeer(event.channel,role);
  });
  return connection;
}
function bindPeer(channel,role){
  peerChannel=channel;
  channel.addEventListener('open',()=>{
    if(channel!==peerChannel)return;
    battleRoom={direct:true,connected:true,role};
    guestActions=0;seenActions=0;remoteKeys.clear();
    prepare();networkControls();
    peerNotice(role==='host'?'接続済み · 青 · 「開始」で試合':'接続済み · 赤 · ホストの開始を待っています');
    exchange();
  });
  channel.addEventListener('message',event=>{
    const room=battleRoom;
    if(channel!==peerChannel||!room?.direct||typeof event.data!=='string'||event.data.length>500000)return;
    let result;
    try{result=JSON.parse(event.data);}catch{return;}
    if(!result||typeof result!=='object')return;
    if(role==='guest'){
      const s=result.state;
      if(!s||!Array.isArray(s.players)||s.players.length!==2||!Array.isArray(s.cargo)||!Number.isFinite(s.remaining))return;
      receiveBattleSync(room,{state:s});
    }else receiveBattleSync(room,{connected:true,keys:Array.isArray(result.keys)?result.keys:[],
      actions:result.actions,red:result.red});
  });
  channel.addEventListener('close',()=>{if(channel===peerChannel)stopPeer('相手との接続が終了しました。');});
}
function sendPeerBattle(payload){
  if(peerChannel?.readyState!=='open'||peerChannel.bufferedAmount>180000)return;
  peerChannel.send(JSON.stringify(payload));
}
async function peerStep(action){
  if(peerWorking)return;
  peerWorking=true;networkControls();
  try{await action();}
  catch(error){stopPeer(error.message||'通信できませんでした。');}
  finally{peerWorking=false;networkControls();}
}
$('peer-host').addEventListener('click',()=>peerStep(async()=>{
  const connection=openPeer('host');
  bindPeer(connection.createDataChannel('robocon'),'host');
  await connection.setLocalDescription(await connection.createOffer());
  await gatherPeerCandidates(connection);
  if(connection!==peerConnection)return;
  $('peer-output').value=await peerCode(connection.localDescription);
  peerNotice('招待コードを相手に渡し、返ってきた応答コードを貼り付けます。');
}));
$('peer-accept').addEventListener('click',()=>peerStep(async()=>{
  const offer=await readPeerCode('offer');
  const connection=openPeer('guest');
  await connection.setRemoteDescription(offer);
  await connection.setLocalDescription(await connection.createAnswer());
  await gatherPeerCandidates(connection);
  if(connection!==peerConnection)return;
  $('peer-output').value=await peerCode(connection.localDescription);
  peerNotice('応答コードを招待した人に返します。');
}));
$('peer-finish').addEventListener('click',async()=>{
  let answer;
  try{answer=await readPeerCode('answer');}catch(error){peerNotice(error.message);return;}
  if(peerRole!=='host'||!peerConnection)return;
  peerStep(async()=>{
    await peerConnection.setRemoteDescription(answer);
    peerNotice('接続中。同じWi-Fiに接続してください。');
  });
});
$('peer-copy').addEventListener('click',async()=>{
  const output=$('peer-output');
  try{await navigator.clipboard.writeText(output.value);peerNotice('コードをコピーしました。');}
  catch{output.focus();output.select();peerNotice('選択したコードをコピーしてください。');}
});
$('peer-leave').addEventListener('click',()=>stopPeer());
