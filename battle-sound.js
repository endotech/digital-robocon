'use strict';

// 音源はブラウザで合成する。ボタン・キー操作の後にだけオーディオを開始する。
let robotAudio=null;
let robotAudible=true;
const soundSwitch=document.getElementById('robot-sound');
function enableRobotSound(){
  if(!robotAudible)return;
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return;
  try{
    if(!robotAudio){
      const ctx=new Audio();
      const motor=ctx.createOscillator(),gain=ctx.createGain();
      motor.type='triangle';
      gain.gain.value=0;
      motor.connect(gain);gain.connect(ctx.destination);
      motor.start();
      robotAudio={ctx,motor,gain,motion:'',signals:new Set()};
    }
    if(robotAudio.ctx.state==='suspended')robotAudio.ctx.resume().catch(()=>{});
  }catch{
    soundSwitch.disabled=true;
    soundSwitch.textContent='音を利用できません';
  }
}
function silenceRobot(){
  if(!robotAudio)return;
  const {ctx,gain,signals}=robotAudio;
  gain.gain.setTargetAtTime(0,ctx.currentTime,.012);
  robotAudio.motion='';
  for(const tone of signals)tone.stop();
  signals.clear();
}
function playRobotBeep(seconds){
  if(!robotAudible||!robotAudio||seconds<=0)return;
  const {ctx,signals}=robotAudio;
  const tone=ctx.createOscillator(),level=ctx.createGain();
  const begin=ctx.currentTime,end=begin+seconds;
  tone.frequency.value=880;
  level.gain.setValueAtTime(0,begin);
  level.gain.linearRampToValueAtTime(.085,begin+Math.min(.008,seconds/3));
  level.gain.setValueAtTime(.085,end-Math.min(.02,seconds/3));
  level.gain.linearRampToValueAtTime(0,end);
  tone.connect(level);level.connect(ctx.destination);
  signals.add(tone);
  tone.onended=()=>{signals.delete(tone);tone.disconnect();level.disconnect();};
  tone.start(begin);tone.stop(end);
}
function updateRobotSound(p){
  if(!robotAudio||!robotAudible)return;
  if(phase!=='play'||!p||document.hidden){
    if(robotAudio.motion||robotAudio.signals.size)silenceRobot();
    return;
  }
  const {ctx,motor,gain}=robotAudio;
  const lifting=p.height!==robotAudio.height&&robotAudio.robot===p;
  robotAudio.height=p.height;robotAudio.robot=p;
  const motion=lifting?'lift':Math.hypot(p.vx||0,p.vy||0)>1?'drive':Math.abs(p.turnRate||0)>.01?'turn':'';
  if(motion===robotAudio.motion)return;
  robotAudio.motion=motion;
  motor.frequency.setTargetAtTime(motion==='lift'?310:motion==='turn'?148:104,ctx.currentTime,.018);
  gain.gain.setTargetAtTime(motion ? .038 : 0,ctx.currentTime,.025);
}
soundSwitch.addEventListener('click',()=>{
  robotAudible=!robotAudible;
  soundSwitch.setAttribute('aria-pressed',String(robotAudible));
  soundSwitch.textContent=robotAudible?'音：オン':'音：オフ';
  if(robotAudible){enableRobotSound();playRobotBeep(.12);}
  else silenceRobot();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)silenceRobot();});
