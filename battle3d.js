'use strict';

let battleCamera='angled',battleZoom=false;
document.getElementById('court-zoom').addEventListener('click',event=>{
  battleZoom=!battleZoom;
  event.currentTarget.setAttribute('aria-pressed',String(battleZoom));
  event.currentTarget.textContent=battleZoom?'全体を表示':'自陣を拡大';
});
const battleBallColors=['#ad2767','#075cc3','#006b55'];
const battleItemOutline='#172936';
for(const name of ['top','angled']){
  document.getElementById('court-'+name).addEventListener('click',()=>{
    battleCamera=name;
    for(const choice of ['top','angled'])document.getElementById('court-'+choice)
      .setAttribute('aria-pressed',String(choice===name));
  });
}

function drawBattle3D(canvas,ctx,players,cargo,colors,width,depth,options={}){
  const size=canvas.getBoundingClientRect(),pixel=Math.min(devicePixelRatio||1,2);
  if(!size.width||!size.height)return;
  const w=Math.round(size.width*pixel),h=Math.round(size.height*pixel);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  const top=options.demo?false:battleCamera==='top';
  const zoom=options.demo?Boolean(options.focus):battleZoom;
  const visibleDepth=zoom?900:depth;
  const center=zoom?(options.demo?450:typeof battleGuest==='function'&&battleGuest()?1560:450):depth/2;
  const k=top?Math.min(w/(visibleDepth+95),h/(width+65)):
    Math.min(w/(visibleDepth+width*.13+80),h/(width*.59+205));
  const project=top
    ? ([x,y,z])=>[w/2+k*(z-center),h/2+k*(x-width/2)]
    : ([x,y,z])=>[w/2+k*(z-center+.13*(x-width/2)),h*.54+k*(.59*(x-width/2)-y)];
  const faces=[];
  function face(v,color,stroke){faces.push({v,color,stroke,depth:v.reduce((a,p)=>a+(top?p[1]:p[0]+p[1]*.48),0)/v.length});}
  function solid(v,color){
    const panels=[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]];
    for(let i=0;i<panels.length;i++)face(panels[i].map(j=>v[j]),i===1?color:i%2===0?color:'#233c49');
  }
  function box(x,y,z,l,h,d,color,transform=p=>p){
    solid([[x,y,z],[x+l,y,z],[x+l,y,z+d],[x,y,z+d],
      [x,y+h,z],[x+l,y+h,z],[x+l,y+h,z+d],[x,y+h,z+d]].map(transform),color);
  }
  function plane(x,z,l,d,color){
    const p=[[x,0,z],[x+l,0,z],[x+l,0,z+d],[x,0,z+d]].map(project);
    paint(p,color);
  }
  function paint(points,color){
    ctx.beginPath();ctx.moveTo(...points[0]);
    for(const p of points.slice(1))ctx.lineTo(...p);
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
  }
  function beam(a,b,z,color,pose){
    const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);
    if(!l)return;
    const nx=-2*dy/l,ny=2*dx/l;
    solid([[a[0]+nx,a[1]+ny,z-2],[b[0]+nx,b[1]+ny,z-2],[b[0]+nx,b[1]+ny,z+2],[a[0]+nx,a[1]+ny,z+2],
      [a[0]-nx,a[1]-ny,z-2],[b[0]-nx,b[1]-ny,z-2],[b[0]-nx,b[1]-ny,z+2],[a[0]-nx,a[1]-ny,z+2]].map(pose),color);
  }
  ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#e3edf2';ctx.fillRect(0,0,w,h);
  function marking(x,z,w,d,color){
    plane(x,z,w,4,color);plane(x,z+d-4,w,4,color);
    plane(x,z,4,d,color);plane(x+w-4,z,4,d,color);
  }
  for(const index of [0,1]){
    const start=index?1110:0;
    const courtColor=index?'#c18a55':'#c59d69';
    plane(0,start,width,900,courtColor);
    for(let x=100;x<width;x+=100)plane(x,start,1.5,900,'#a87e54');
    const tint=index?'#7d2233':'#14577e';
    marking(index?1500:0,index?1710:0,300,300,tint);
    marking(index?800:400,index?1310:220,600,440,tint);
    for(const wall of battleBarriers(index)){
      if(wall.platform)continue;
      box(wall.x-wall.w/2,0,wall.y-wall.d/2,wall.w,wall.h,wall.d,'#7b654f');
    }
    const zones=sortingZones(index);
    for(const zone of zones.balls){
      plane(zone.x-zone.w/2,zone.z-zone.d/2,zone.w,zone.d,index?'#b35b58':'#6196ac');
      box(zone.x-zone.w/2,0,zone.guideZ-5,zone.w,10,10,'#5b717c');
    }
    for(const zone of zones.spots){
      box(zone.x-zone.w/2,0,zone.z-zone.d/2,zone.w,spotDeckHeight,zone.d,'#ecdaab');
      const [sx,sy]=project([zone.x,spotDeckHeight,zone.z]);
      ctx.fillStyle='#244350';ctx.textAlign='center';ctx.font='bold '+Math.max(10,30*k)+'px system-ui';ctx.fillText(zone.letter,sx,sy-10);
    }
    box(-18,0,start-18,width+36,89,18,'#8d6849');
    box(-18,0,start+900,width+36,89,18,'#8d6849');
    box(-18,0,start,18,89,900,'#8d6849');
    box(width,0,start,18,89,900,'#8d6849');
  }
  function itemSilhouette(vertices){
    const points=vertices.map(p=>project(p)).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    function chain(list){
      const edge=[];
      for(const p of list){
        while(edge.length>1&&turn(edge.at(-2),edge.at(-1),p)<=0)edge.pop();
        edge.push(p);
      }
      return edge.slice(0,-1);
    }
    const hull=[...chain(points),...chain(points.slice().reverse())];
    if(hull.length<3)return;
    const depth=Math.min(...vertices.map(p=>p[0]+p[1]*.48))-.01;
    faces.push({screen:hull,depth,color:battleItemOutline,stroke:battleItemOutline,outline:true});
  }
  function drawItem(item,x,y,z,heading){
    const ballColor=battleBallColors[item.color??0]||battleBallColors[0];
    if(top){
      if(item.kind==='ball'){
        const rim=Array.from({length:24},(_,i)=>[x+29*Math.cos(i*Math.PI/12),y+58,z+29*Math.sin(i*Math.PI/12)]);
        face(rim,ballColor,battleItemOutline);
        const gleam=Array.from({length:12},(_,i)=>[x-7+5*Math.cos(i*Math.PI/6),y+59,z-7+5*Math.sin(i*Math.PI/6)]);
        face(gleam,'#fff');
      }else{
        const c=Math.cos(heading),s=Math.sin(heading);
        const point=([u,v],h=54)=>[x+u*c-v*s,y+h,z+u*s+v*c];
        face([[-50,-26],[50,-26],[50,26],[-50,26]].map(p=>point(p)),'#d7ee31',battleItemOutline);
        for(const end of [-1,1])face([[end*40,-24],[end*48,-24],[end*48,24],[end*40,24]].map(p=>point(p,55)),'#334557');
      }
      return;
    }
    if(item.kind==='ball'){
      const rings=6,count=12,r=29;
      const point=(i,j)=>{
        const a=Math.PI*i/rings,b=2*Math.PI*j/count;
        const horizontal=r*Math.sin(a)*Math.cos(b), vertical=r*Math.cos(a);
        const roll=item.roll||0, c=Math.cos(roll),s=Math.sin(roll);
        const direction=Math.atan2(item.vy||0,item.vx||0),dx=Math.cos(direction),dz=Math.sin(direction);
        const forward=horizontal*c+vertical*s, side=r*Math.sin(a)*Math.sin(b);
        return [x+forward*dx-side*dz,y+r+vertical*c-horizontal*s,z+forward*dz+side*dx];
      };
      itemSilhouette(Array.from({length:(rings+1)*count},(_,i)=>point(Math.floor(i/count),i%count)));
      for(let i=0;i<rings;i++)for(let j=0;j<count;j++)
        face([point(i,j),point(i,j+1),point(i+1,j+1),point(i+1,j)],(i+j)%9===0?'#f5f9ff':ballColor);
    }else{
      const c=Math.cos(heading),s=Math.sin(heading);
      const point=(a,t)=>{const side=27*Math.cos(t);return [x+a*c-side*s,y+27+27*Math.sin(t),z+a*s+side*c];};
      const left=[],right=[];
      for(let i=0;i<12;i++){
        const t=i*Math.PI/6,next=t+Math.PI/6;
        left.push(point(-50,t));right.push(point(50,t));
        face([point(-50,t),point(50,t),point(50,next),point(-50,next)],['#8fa326','#aab92b','#c7d832','#e4f044','#eff858','#dbea38','#b8cc29','#8d9e21','#677a1b','#5c6d18','#6f811d','#849520'][i]);
      }
      itemSilhouette([...left,...right]);
      face(left,'#24374a',battleItemOutline);face(right,'#24374a',battleItemOutline);
      for(const end of [-50,50]){
        const accent=Array.from({length:12},(_,i)=>{
          const t=i*Math.PI/6;
          return [x+end*c-14*Math.cos(t)*s,y+27+14*Math.sin(t),z+end*s+14*Math.cos(t)*c];
        });
        face(accent,'#142d27','#d7ee31');
      }
    }
  }
  for(const item of cargo)if(item.heldBy===null&&!item.lost)drawItem(item,item.x,item.height,item.y,item.heading);
  for(const p of players){
    const c=Math.cos(p.heading),s=Math.sin(p.heading);
    const pose=([x,y,z])=>[p.x+x*c-z*s,y,p.y+x*s+z*c];
    const kind=p.mechanism==='free'?'links':p.mechanism;
    const model=battleModels[kind]||battleModels.links;
    const lift=Math.round((model.frames.length-1)*p.height/p.profile.lift);
    const drawMesh=mesh=>{
      const vertices=mesh.v.map(([x,y,z])=>pose([x/4,y/4,z/4]));
      for(const [ink,...indices] of mesh.f)face(indices.map(i=>vertices[i]),mesh.palette[ink]);
    };
    drawMesh(model.base);
    const frames=p.profile.geometry;
    if(p.mechanism==='free'&&frames?.length){
      const frame=frames.reduce((best,f)=>Math.abs(f.height-p.height)<Math.abs(best.height-p.height)?f:best);
      for(const vertices of frame.solids)if(vertices.length===8)
        solid(vertices.map(([x,y,z])=>pose([x,41+y,z])),'#ab8259');
    }else drawMesh(model.frames[lift]);
    if(p.held){
      const tip=battleForkPlacement(p,p.held,p.height,true);
      drawItem(p.held,tip.x,tip.support,tip.y,tip.heading);
    }
    const pickup=fork(p);
    const marker=Array.from({length:20},(_,i)=>{
      const angle=i*Math.PI/10;return [pickup.x+30*Math.cos(angle),.2,pickup.y+30*Math.sin(angle)];
    });
    face(marker,p.index?'#ce7d7b':'#76adca');
    const label=pose([0,150,0]);
    face([[label[0]-25,label[1],label[2]],[label[0]+25,label[1],label[2]],
      [label[0]+25,label[1]+22,label[2]],[label[0]-25,label[1]+22,label[2]]],p.repair?'#c57838':colors[p.index]);
  }

  faces.sort((a,b)=>a.depth-b.depth);
  for(const f of faces){
    paint(f.screen||f.v.map(project),f.color);
    if(f.stroke){ctx.strokeStyle=f.stroke;ctx.lineWidth=f.outline?Math.max(3,10*k):Math.max(1.25,4*k);ctx.stroke();}
  }
  {
    ctx.textAlign='center';
    ctx.font='bold '+Math.max(12,32*k)+'px system-ui';
    for(const index of [0,1]){
      const [x,y]=project([45,0,index?1560:450]);
      ctx.fillStyle=index?'#801d2c':'#084d71';
      ctx.fillText(index?'赤陣':'青陣',x,y+9);
      for(const zone of sortingZones(index).spots){
        const point=project([zone.x,0,zone.z]);
        ctx.fillStyle='#263c46';
        ctx.fillText(options.demo?zone.letter:zone.letter+' · 3点',point[0],point[1]+4);
      }
      if(!options.demo){
        for(const zone of sortingZones(index).balls){
          const point=project([zone.x,0,zone.z]);
          ctx.fillStyle=index?'#562738':'#0e4763';
          ctx.font='bold '+Math.max(10,25*k)+'px system-ui';
          ctx.fillText('ボール 1点',point[0],point[1]+4);
        }
        ctx.font='bold '+Math.max(12,32*k)+'px system-ui';
      }
    }
  }
  for(const badge of options.badges||[]){
    const [x,y]=project([badge.x,badge.height??0,badge.z]);
    const text=badge.text;
    ctx.font='bold '+Math.max(14,18*pixel)+'px system-ui';
    const width=ctx.measureText(text).width+20*pixel;
    const left=Math.max(4,Math.min(w-width-4,x-width/2)), topY=Math.max(4,y-39*pixel);
    ctx.fillStyle=badge.color||'#173143';
    ctx.fillRect(left,topY,width,28*pixel);
    ctx.fillStyle='white';ctx.textAlign='center';
    ctx.fillText(text,left+width/2,topY+19*pixel);
  }

}
