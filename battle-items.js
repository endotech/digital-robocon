'use strict';

const itemRadius=kind=>kind==='ball'?29:26;
const itemSamples=item=>item.kind==='ball'?[{x:item.x,y:item.y}]:[-24,0,24].map(offset=>({
  x:item.x+Math.cos(item.heading)*offset,y:item.y+Math.sin(item.heading)*offset
}));
function circleBoxContact(x,y,r,cx,cy,halfWidth,halfDepth){
  const dx=x-cx,dy=y-cy;
  const nx=dx-clamp(dx,-halfWidth,halfWidth),ny=dy-clamp(dy,-halfDepth,halfDepth);
  const distance=Math.hypot(nx,ny);
  if(distance>=r)return null;
  if(distance>.001)return {x:nx/distance,y:ny/distance,depth:r-distance};
  const gapX=halfWidth-Math.abs(dx),gapY=halfDepth-Math.abs(dy);
  return gapX<gapY?{x:Math.sign(dx)||1,y:0,depth:r+gapX}:{x:0,y:Math.sign(dy)||1,depth:r+gapY};
}
function moveBattleItem(item,normal,depth,speed,contact){
  item.x+=normal.x*depth;item.y+=normal.y*depth;
  if(speed<=0)return;
  item.vx=(item.vx||0)+normal.x*speed;
  item.vy=(item.vy||0)+normal.y*speed;
  if(item.kind==='stick'&&contact){
    const leverage=(contact.x-item.x)*normal.y-(contact.y-item.y)*normal.x;
    item.spin=clamp((item.spin||0)+leverage*speed/2200,-6,6);
  }
}
function contactWithRobot(item,robot){
  const cos=Math.cos(robot.heading),sin=Math.sin(robot.heading),radius=itemRadius(item.kind);
  const boxes=item.height>0
    ?(Math.abs(item.height-robot.height)<16?[[107,-30,36,6],[107,30,36,6]]:[])
    :[[0,0,76,91],...(robot.height<=15?[[108,-30,34,6],[108,30,34,6]]:[])];
  let best=null;
  for(const point of itemSamples(item)){
    const dx=point.x-robot.x,dy=point.y-robot.y;
    const x=dx*cos+dy*sin,y=-dx*sin+dy*cos;
    for(const [cx,cy,hw,hd] of boxes){
      const contact=circleBoxContact(x,y,radius,cx,cy,hw,hd);
      if(contact&&(!best||contact.depth>best.depth))best={...contact,point};
    }
  }
  if(!best)return;
  const normal={x:best.x*cos-best.y*sin,y:best.x*sin+best.y*cos};
  const vx=(robot.vx||0)-(robot.turnRate||0)*(best.point.y-robot.y);
  const vy=(robot.vy||0)+(robot.turnRate||0)*(best.point.x-robot.x);
  const closing=(vx-(item.vx||0))*normal.x+(vy-(item.vy||0))*normal.y;
  moveBattleItem(item,normal,best.depth+.01,clamp(closing,0,520)*.83,best.point);
}
function contactItems(a,b){
  if(a.owner!==b.owner||a.height!==b.height||Math.abs(a.x-b.x)>102||Math.abs(a.y-b.y)>102)return;
  const radius=itemRadius(a.kind)+itemRadius(b.kind);
  let best=null;
  for(const first of itemSamples(a))for(const second of itemSamples(b)){
    const dx=second.x-first.x,dy=second.y-first.y,distance=Math.hypot(dx,dy);
    if(distance<radius&&(!best||distance<best.distance))best={first,second,dx,dy,distance};
  }
  if(!best)return;
  const n=best.distance>.001?{x:best.dx/best.distance,y:best.dy/best.distance}:{x:1,y:0};
  const inward=((a.vx||0)-(b.vx||0))*n.x+((a.vy||0)-(b.vy||0))*n.y;
  const amount=(radius-best.distance)*.5;
  const impulse=Math.max(0,inward)*.58;
  moveBattleItem(a,{x:-n.x,y:-n.y},amount,impulse,best.first);
  moveBattleItem(b,n,amount,impulse,best.second);
}
function containBattleItem(item,barriers){
  const r=itemRadius(item.kind);
  const samples=itemSamples(item);
  const minX=Math.min(...samples.map(p=>p.x))-r,maxX=Math.max(...samples.map(p=>p.x))+r;
  const minY=Math.min(...samples.map(p=>p.y))-r,maxY=Math.max(...samples.map(p=>p.y))+r;
  const z0=item.owner?1110:0,z1=z0+900;
  if(minX<0){item.x-=minX;item.vx=Math.abs(item.vx||0)*.34;}
  else if(maxX>W){item.x-=maxX-W;item.vx=-Math.abs(item.vx||0)*.34;}
  if(minY<z0){item.y+=z0-minY;item.vy=Math.abs(item.vy||0)*.34;}
  else if(maxY>z1){item.y-=maxY-z1;item.vy=-Math.abs(item.vy||0)*.34;}
  for(const zone of barriers){
    if(item.height>=zone.h)continue;
    let best=null;
    for(const p of itemSamples(item)){
      const hit=circleBoxContact(p.x,p.y,r,zone.x,zone.y,zone.w/2,zone.d/2);
      if(hit&&(!best||hit.depth>best.depth))best=hit;
    }
    if(!best)continue;
    const impact=-((item.vx||0)*best.x+(item.vy||0)*best.y);
    moveBattleItem(item,best,best.depth+.01,Math.max(0,impact)*1.28);
  }
}
function stepBattleItems(dt){
  if(dt<=0)return;
  const items=cargo.filter(item=>item.heldBy===null&&!item.lost);
  const zones=[sortingZones(0),sortingZones(1)], barriers=[battleBarriers(0),battleBarriers(1)];
  const slices=Math.max(1,Math.ceil(dt*100)),elapsed=dt/slices;
  let scoreChanged=false;
  for(let substep=0;substep<slices;substep++){
    for(const item of items){
      const resistance=Math.exp(-(item.kind==='ball'?1.35:4.5)*elapsed);
      item.vx=clamp((item.vx||0)*resistance,-680,680);
      item.vy=clamp((item.vy||0)*resistance,-680,680);
      item.x+=item.vx*elapsed;item.y+=item.vy*elapsed;
      if(item.kind==='stick'){
        item.heading+=(item.spin||0)*elapsed;
        item.spin=(item.spin||0)*resistance;
      }else item.roll=(item.roll||0)+Math.hypot(item.vx,item.vy)*elapsed/29;
      for(const player of players)if(player.index===item.owner&&Math.hypot(player.x-item.x,player.y-item.y)<215)contactWithRobot(item,player);
    }
    for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++)contactItems(items[i],items[j]);
    for(const item of items){
      const area=zones[item.owner];
      containBattleItem(item,barriers[item.owner]);
      if(item.height>0&&!insideZone(item,area.spots[item.spot])){
        item.height=0;item.scored=false;item.spot=null;scoreChanged=true;
      }
      if(item.kind==='ball'){
        const zone=area.balls.findIndex(bin=>insideZone(item,bin));
        if(item.scored!==(zone>=0)||item.ballArea!==zone){
          item.scored=zone>=0;item.ballArea=zone;scoreChanged=true;
        }
      }
    }
  }
  if(scoreChanged)refreshScore();
}
