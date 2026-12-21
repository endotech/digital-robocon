(() => {
  const canvas = document.getElementById('assembly-canvas');
  const ctx = canvas.getContext('2d');
  const next = document.getElementById('assembly-next');
  const previous = document.getElementById('assembly-prev');
  const list = document.getElementById('assembly-steps');
  const detail = document.getElementById('assembly-detail');
  const stages = [
    ['土台の穴を確認', 'ラックが通る丸い縁側を手前にします。オレンジの8穴を使います。中央4穴がギヤボックス用、左右各2穴がガイド脚用です。'],
    ['昇降用ギヤボックス', 'ケースを土台の内側に向け、土台に4本のボルトで直接固定します。六角軸の端がラックを通す側に出ます。'],
    ['ガイド脚と100 mmリンク', 'ガイド脚は土台に仮留め。木製リンクを深い溝に差し、一番下の穴に横からM3×20を1本ずつ通します。'],
    ['台車とフォーク', 'L字取付脚の上側は台車の上からM3×25を下へ通し、下側でナットを締めます。爪は下からM3×12を入れ、脚の上側でナットを締めます。左右とも同じです。'],
    ['ラック', '台車上面の六角くぼみにM3ナットを2個はめ、ラック上端の耳からM3×20を下から締めます。それから台車をガイドに差し込み、軽く滑る位置でガイド脚を本締めします。'],
    ['直結ピニオン', '軸の対辺寸法に合うピニオンを差し、歯幅をラックにそろえます。ハブの止めねじを締め、手で上下の動作を確認します。'],
    ['脱落止め', '上下動を確認したら、左右のガイドの下から25 mmと95 mmの穴にボルトと座金を付けます。']
  ];
  const parts = [];
  const add = (step, color, faces, options={}) => parts.push({stage:step>=2?step-1:step, color, faces,
    moving:step===4||step===5, ...options});
  const mesh = (stage, name, transform) => add(stage, '#4f829b', assemblyMeshes[name].map(face => face.map(transform)));
  function prism(stage, color, outline, low, high, place = p => p, options = {}) {
    const a = outline.map(([x,y]) => place([x,y,low]));
    const b = outline.map(([x,y]) => place([x,y,high]));
    const faces = [];
    for (let i = 1; i < a.length - 1; i++) faces.push([a[0], a[i + 1], a[i]], [b[0], b[i], b[i + 1]]);
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      faces.push([a[i],a[j],b[j],b[i]]);
    }
    add(stage,color,faces,options);
  }
  const rect = (x,y,w,d) => [[x,y],[x+w,y],[x+w,y+d],[x,y+d]];
  const disk = (r, n=18) => Array.from({length:n}, (_,i) => [r*Math.cos(i*2*Math.PI/n),r*Math.sin(i*2*Math.PI/n)]);
  function fastener(stage,x,y,z,side=false) {
    prism(stage,'#708692',disk(2.2,6),0,1.8,([a,b,c]) => side ? [x+c,y+a,z+b] : [x+a,y+b,z+c],{bolt:true});
  }

  function hardware(step, origin, axis, length, nut=false, delay=0) {
    const place=([a,b,c])=>axis==='x' ? [origin[0]+c,origin[1]+a,origin[2]+b] :
      [origin[0]+a,origin[1]+b,origin[2]+(axis==='down'?-c:c)];
    const offset=axis==='x'?[nut?-22:25,0,0]:[0,0,(nut?24:-25)*(axis==='down'?-1:1)];
    const options={bolt:true,offset,delay};
    if(nut){
      prism(step,'#b8732c',disk(3.18,6).map(([a,b])=>[a*Math.cos(Math.PI/6)-b*.5,a*.5+b*Math.cos(Math.PI/6)]),0,2.4,place,options);
    }else{
      prism(step,'#3976a4',disk(2.75,6),axis==='x'?0:-2,axis==='x'?2:0,place,options);
      prism(step,'#3976a4',disk(1.5),axis==='x'?-length:0,axis==='x'?0:length,place,options);
    }
  }
  function clipDeck(axis, limit, keepLower, outline) {
    const result=[];
    const inside=p=>keepLower ? p[axis]<=limit : p[axis]>=limit;
    for(let i=0;i<outline.length;i++){
      const a=outline[i], b=outline[(i+1)%outline.length];
      if(inside(a))result.push(a);
      if(inside(a)!==inside(b)){
        const t=(limit-a[axis])/(b[axis]-a[axis]);
        result.push(a.map((v,j)=>v+(b[j]-v)*t));
      }
    }
    return result;
  }
  const deck=assemblyMeshes.deck;
  prism(-1,'#ac8660',clipDeck(1,12,true,deck),-3,0);
  prism(-1,'#ac8660',clipDeck(1,22,false,deck),-3,0);
  prism(-1,'#ac8660',clipDeck(0,44,true,clipDeck(1,22,true,clipDeck(1,12,false,deck))),-3,0);
  for (const y of [-30,30]) for (const x of [35,45])
    prism(0,'#4b6370',disk(1.65),0,.12,([a,b,c])=>[a+x,b+y,c]);
  for (const y of [-7.5,7.5]) for (const x of [10,62])
    prism(0,'#4b6370',disk(1.6),0,.12,([a,b,c])=>[a+x,b+y,c]);

  prism(2,'#526778',rect(3,-11,69,22),0,2);
  prism(2,'#3b596c',rect(27,-11,40,22),2,22);
  prism(2,'#3b596c',rect(-3,-7.5,30,15),2,22);
  prism(2,'#718b99',disk(1.6,6),-26,26,([x,y,z])=>[55+x,z,12+y]);
  for (const y of [-7.5,7.5]) for (const x of [10,62]) fastener(2,x,y,2);

  for (const y of [-30,30]) {
    mesh(3,'guide_foot',([x,v,z])=>[x+31,v+y-8,z]);
    prism(3,'#ad835f',rect(55,y-5,3,10),4,104);
    for (const x of [35,45]) fastener(3,x,y,4);
    hardware(3,[65,y,9],'x',20,false,.28);
    hardware(3,[47.6,y,9],'x',0,true);
    mesh(4,'drop',([x,v,z])=>[x+77,z+y-6,-v-35]);
    prism(4,'#b18b62',rect(80,y-5,80,10),-38,-35);
    for (const x of [86,96]) {
      hardware(4,[x,y,43.5],'down',25,false,.28);
      hardware(4,[x,y,26],'down',0,true);
    }
    for (const x of [85,95]) {
      hardware(4,[x,y,-38],'z',12,false,.28);
      hardware(4,[x,y,-30],'z',0,true);
    }
    for (const z of [29,99]) fastener(7,58,y,z,true);
  }
  mesh(4,'carriage',([x,y,z])=>[x+49,y-38,z+31.5]);
  mesh(5,'rack',([x,y,z])=>[x+68.25,21-z,y-36]);
  for (const x of [78.25,84.25]) {
    hardware(5,[x,17,40.7],'z',0,true);
    hardware(5,[x,17,27.5],'z',20,false,.38);
  }
  add(6,'#ce943e',assemblyMeshes.pinion_hex_3mm.map(face=>face.map(([x,y,z])=>[55+x,13+z,12+y])),{pinion:true});

  const hideBolts=document.getElementById('assembly-hide-bolts');
  const travel=document.getElementById('assembly-travel');
  const travelValue=document.getElementById('assembly-travel-value');
  const replay=document.getElementById('assembly-replay');
  const run=document.getElementById('assembly-run');
  const inspection=document.getElementById('assembly-inspection');
  const lowerOffset=1.5, stroke=44;
  let demoStart=null, position=0;
  let stage = 0, yaw = .7, tilt = .5, started = -Infinity, frame = 0, pointer;
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function draw(now) {
    frame = 0;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width*ratio);
    canvas.height = Math.round(height*ratio);
    ctx.scale(ratio,ratio);
    const scale = Math.min(width/277,height/245);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
    if(demoStart!==null){
      const elapsed=Math.min(1,(now-demoStart)/3400);
      position=stroke*(1-Math.abs(2*elapsed-1));
      travel.value=position;
      travelValue.textContent=position.toFixed(1)+' mm';
      if(elapsed===1)demoStart=null;
    }
    const progress = Math.min(1,Math.max(0,(now-started)/1500));
    const faces = [];
    for (const part of parts) {
      if (part.stage > stage || (part.bolt && hideBolts.checked)) continue;
      const active = part.stage === stage;
      const color = part.color;
      const remaining=active && motion ? 1-Math.min(1,Math.max(0,(progress-(part.delay||0))/.6)) : 0;
      const offset=part.offset||[0,0,stage===2||stage===4?0:30];
      const rise=part.moving?lowerOffset+position:0;
      const angle=(7.4+lowerOffset+position-53)/13-Math.PI/12;
      for (const face of part.faces) {
        const vector = face.map(([x,y,z]) => {
          if(part.pinion){
            const a=x-55,b=z-12;
            x=55+a*Math.cos(angle)-b*Math.sin(angle);
            z=12+a*Math.sin(angle)+b*Math.cos(angle);
          }
          x+=offset[0]*remaining; y+=offset[1]*remaining;
          const xx=x-42, zz=z-22+rise+(active && stage>0 ? offset[2]*remaining : 0);
          const depth=xx*sy+y*cy;
          return [width*.5+(xx*cy-y*sy)*scale,height*.5+(depth*st-zz*ct)*scale,depth*ct+zz*st];
        });
        const [a,b,c]=vector;
        const area=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);
        if (Math.abs(area)<.005) continue;
        faces.push({vector,depth:vector.reduce((sum,p)=>sum+p[2],0)/vector.length,color,shade:area>0?.11:0});
      }
    }
    faces.sort((a,b)=>a.depth-b.depth);
    for (const {vector,color,shade} of faces) {
      ctx.beginPath();
      ctx.moveTo(vector[0][0],vector[0][1]);
      for (const [x,y] of vector.slice(1)) ctx.lineTo(x,y);
      ctx.closePath();
      ctx.fillStyle=color;
      ctx.fill();
      ctx.strokeStyle=color;
      ctx.lineWidth=.45;
      ctx.stroke();
      if(shade){ctx.fillStyle='rgba(0,0,0,'+shade+')';ctx.fill();}
    }
    if ((motion && stage>0 && progress<1)||demoStart!==null) schedule();
  }
  const buttons = stages.map(([title],index) => {
    const row = document.createElement('li');
    const button = document.createElement('button');
    button.type='button';
    button.textContent=(index+1)+'. '+title;
    button.addEventListener('click',()=>select(index));
    row.append(button);
    list.append(row);
    return button;
  });
  function select(index) {
    stage = Math.max(0,Math.min(stages.length-1,index));
    started = performance.now();
    demoStart=null;
    position=0;
    travel.value=0;
    travelValue.textContent='0.0 mm';
    inspection.hidden=stage!==stages.length-1;
    previous.disabled=stage===0;
    next.disabled=stage===stages.length-1;
    detail.textContent=stages[stage][1];
    buttons.forEach((button,i)=>i===stage ? button.setAttribute('aria-current','step') : button.removeAttribute('aria-current'));
    schedule();
  }
  function rotate(dx,dy) {
    yaw+=dx;
    tilt=Math.max(-.45,Math.min(1.4,tilt+dy));
    schedule();
  }
  replay.addEventListener('click',()=>select(stage));
  travel.addEventListener('input',()=>{
    demoStart=null;position=Number(travel.value);
    travelValue.textContent=position.toFixed(1)+' mm';schedule();
  });
  run.addEventListener('click',()=>{demoStart=performance.now();schedule();});
  hideBolts.addEventListener('change',schedule);
  previous.addEventListener('click',()=>select(stage-1));
  next.addEventListener('click',()=>select(stage+1));
  document.getElementById('assembly-reset').addEventListener('click',()=>{yaw=.7;tilt=.5;schedule();});
  canvas.addEventListener('pointerdown',event=>{
    pointer={id:event.pointerId,x:event.clientX,y:event.clientY};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
    if (pointer?.id!==event.pointerId) return;
    rotate((event.clientX-pointer.x)*.009,(event.clientY-pointer.y)*.009);
    pointer={id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    canvas.addEventListener(type,event=>{if(pointer?.id===event.pointerId) pointer=null;});
  }
  canvas.addEventListener('keydown',event=>{
    const angles={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]};
    if (angles[event.key]) {event.preventDefault();rotate(...angles[event.key]);}
  });
  new ResizeObserver(schedule).observe(canvas);
  select(0);
})();
