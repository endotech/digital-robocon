'use strict';

const qrCanvas=$('peer-qr'),qrVideo=$('peer-video');
let qrStream=null,qrCameraRequest=0;
const qrStatus=text=>peerNotice(text);
function refreshBattleQR(){
  const code=$('peer-output').value;
  qrCanvas.hidden=!code||Boolean(battleRoom?.direct);
  $('peer-qr-area').hidden=Boolean(battleRoom?.direct);
  if(qrCanvas.hidden||qrCanvas.dataset.code===code)return;
  try{
    const qr=qrcode(0,'L');
    qr.addData(code,'Byte');qr.make();
    const modules=qr.getModuleCount(),pixels=Math.max(3,Math.floor(530/(modules+8)));
    qrCanvas.width=qrCanvas.height=(modules+8)*pixels;
    const ctx=qrCanvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,qrCanvas.width,qrCanvas.height);
    ctx.fillStyle='#102329';
    for(let y=0;y<modules;y++)for(let x=0;x<modules;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*pixels,(y+4)*pixels,pixels,pixels);
    qrCanvas.dataset.code=code;
  }catch{
    qrCanvas.hidden=true;qrStatus('QRに収まらないため、コードをコピーして交換してください。');
  }
}
function stopQRCamera(){
  qrCameraRequest++;
  qrStream?.getTracks().forEach(track=>track.stop());qrStream=null;
  qrVideo.srcObject=null;qrVideo.hidden=true;
  $('peer-camera').textContent='カメラで読み取る';
}
function readQRImage(source,width,height){
  const frame=document.createElement('canvas');
  const scale=Math.min(1,1050/Math.max(width,height));
  frame.width=Math.max(1,Math.round(width*scale));frame.height=Math.max(1,Math.round(height*scale));
  const ctx=frame.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source,0,0,frame.width,frame.height);
  const image=ctx.getImageData(0,0,frame.width,frame.height);
  return jsQR(image.data,frame.width,frame.height)?.data;
}
async function acceptQR(code){
  $('peer-input').value=code;
  const expected=peerRole==='host'?'answer':'offer';
  try{await readPeerCode(expected);}
  catch(error){qrStatus(error.message);return;}
  stopQRCamera();
  $(expected==='answer'?'peer-finish':'peer-accept').click();
}
$('peer-camera').addEventListener('click',async()=>{
  if(qrStream){stopQRCamera();return;}
  const request=++qrCameraRequest;
  try{
    if(!navigator.mediaDevices?.getUserMedia)throw Error();
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if(request!==qrCameraRequest){stream.getTracks().forEach(track=>track.stop());return;}
    qrStream=stream;qrVideo.srcObject=stream;qrVideo.hidden=false;
    $('peer-camera').textContent='カメラを止める';await qrVideo.play();
    function scan(){
      if(!qrStream||request!==qrCameraRequest)return;
      if(qrVideo.readyState>=2){
        const code=readQRImage(qrVideo,qrVideo.videoWidth,qrVideo.videoHeight);
        if(code){stopQRCamera();acceptQR(code);return;}
      }
      setTimeout(scan,150);
    }
    scan();
  }catch{
    if(request===qrCameraRequest){stopQRCamera();qrStatus('カメラを使えません。QR画像を開くか、コードを貼り付けてください。');}
  }
});
$('peer-image').addEventListener('click',()=>$('peer-image-file').click());
$('peer-image-file').addEventListener('change',async event=>{
  const file=event.target.files[0];
  if(!file)return;
  try{
    const image=await createImageBitmap(file);
    let code;
    try{code=readQRImage(image,image.width,image.height);}finally{image.close();}
    if(code)await acceptQR(code);
    else qrStatus('QRコードを読み取れませんでした。');
  }catch{qrStatus('QR画像を開けませんでした。');}
  finally{event.target.value='';}
});
