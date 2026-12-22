// ===== 引擎常量 =====
const DIRS=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
const DNAME=['东','东北','西北','西','西南','东南'];
const INBOUND_EDGE=['BC','AB','FA','EF','DE','CD'];
const EDGE_CN={BC:'左侧',AB:'左下方',FA:'右下方',EF:'右侧',DE:'右上方',CD:'左上方'};


function exposedDirs(q,r){
  const out=[];for(let d=0;d<6;d++){const [dq,dr]=DIRS[d];if(!inBoard(q+dq,r+dr))out.push(d);}return out;
}
function wallNext(color,dir,exposed){
  let d=null;
  if(exposed.length===3){for(const e of exposed){if(exposed.includes((e+1)%6)&&exposed.includes((e+2)%6)&&!exposed.includes((e+5)%6)){d=e;break;}}}
  else if(exposed.length===2){for(const e of exposed){if(exposed.includes((e+1)%6)&&!exposed.includes((e+5)%6)){d=e;break;}}}
  if(d!==null){
    const rel=(dir-d+6)%6,out=k=>(d+k)%6;
    if(exposed.length===3){
      if(rel===0)return{to:out(4),path:'粉/从AB'};
      if(rel===2)return{to:out(4),path:'黄/从AB'};
      // 三面角墙情形一：蓝、红右拐（蓝路径）；绿、黄、紫左拐（橙路径）
      if(rel===1)return(color==='蓝'||color==='红')?{to:out(5),path:'蓝/从AF'}:{to:out(3),path:'橙/从BC'};
    }else{
      if(rel===0)return{to:out(4),path:'紫/从AB'};
      if(rel===1)return{to:out(3),path:'绿/从BC'};
    }
  }
  return{to:(dir+1)%6,path:'默认60°'};
}

const key=(q,r)=>q+','+r;
const inBoard=(q,r)=>Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))<=N;



const WALL_LIMIT=N+0.5;  // 与外圈格子暴露边的轴向位置对齐
const WALL_CORNERS=[[WALL_LIMIT,0],[0,WALL_LIMIT],[-WALL_LIMIT,WALL_LIMIT],[-WALL_LIMIT,0],[0,-WALL_LIMIT],[WALL_LIMIT,-WALL_LIMIT]];
// 每个方向对应的六边形边顶点索引：东/东北/西北/西/西南/东南
const EDGE_VERTS=[[1,2],[0,1],[5,0],[4,5],[3,4],[2,3]];

function wallContact(q,r,dq,dr){
  const bounds=[[q,dq],[r,dr],[q+r,dq+dr]];
  const distance=Math.min(...bounds.filter(([,delta])=>delta).map(([value,delta])=>(Math.sign(delta)*WALL_LIMIT-value)/delta));
  return [q+dq*distance,r+dr*distance];
}

// 回合结算优先级：撞墙爆炸 > 落点爆炸 > 落点裂/洞/4次掉落 > 两球相撞转向
// 爆炸两类互不混算：①同一回合同一落点格≥2球撞墙；②同一回合同一落点格≥3球落点。
// 撞墙爆炸的前提是落点相同：仅路径飞过同一墙格、落点不同，绝不算同时撞墙。
// 1撞墙+1落点不算撞墙爆炸，按两球同格相撞、地格受2次撞击处理。
// 爆炸球不砸地格、不掉落、不计入目标顺序；同一球同回合只爆一次，当回合立即爆。
// 累计撞击：每颗落点球给地格+1次（两球同格=2次）。第hits次成洞；
// 当回合累计到hits+1次（默认4次）时，本回合落在该格的球同时掉落。
function simulate(level){
  const hits=level.hits||HITS;
  const cells=new Map();
  for(let q=-N;q<=N;q++)for(let r=-N;r<=N;r++)if(inBoard(q,r))cells.set(key(q,r),{q,r,hits:0,hole:false});
  const initialHits=level.initialHits??INITIAL_HITS;
  for(const [q,r,count] of initialHits){
    const cell=cells.get(key(q,r));
    if(!cell)continue;
    cell.hits=count;
    cell.hole=count>=hits;
  }
  const initialBoard={
    hits:initialHits.filter(([, ,count])=>count<hits),
    holes:initialHits.filter(([, ,count])=>count>=hits).map(([q,r])=>[q,r])
  };
  const balls=level.balls.map((b,i)=>({id:b.id??i,color:b.color,speed:b.speed,q:b.q,r:b.r,dir:b.dir,
    alive:true,fallRound:null,fallPos:null,boomRound:null,boomPos:null,boomReason:null}));
  const initial=balls.map(b=>({id:b.id,color:b.color,speed:b.speed,q:b.q,r:b.r,dir:b.dir,alive:true}));
  const history=[];let round=0;
  while(round<MAX_ROUND&&balls.some(b=>b.alive)){
    round++;const events=[];const paths={};
    const landings=new Map();
    const wallHits=new Map();
    for(const b of balls){
      if(!b.alive)continue;
      let steps=b.speed,guard=0;
      const cellsOnPath=[[b.q,b.r]];const waypoints=[[b.q,b.r]];
      while(steps>0&&guard++<40){
        const [dq,dr]=DIRS[b.dir];const nq=b.q+dq,nr=b.r+dr;
        if(!inBoard(nq,nr)){
          const res=wallNext(b.color,b.dir,exposedDirs(b.q,b.r));
          const contact=wallContact(b.q,b.r,dq,dr);
          waypoints.push(contact);
          events.push({t:'wall',contact,waypoint:waypoints.length-1,ball:b.id,from:b.dir,to:res.to,
            path:res.path,inEdge:INBOUND_EDGE[b.dir],q:b.q,r:b.r});
          const wk=key(b.q,b.r);
          if(!wallHits.has(wk))wallHits.set(wk,{q:b.q,r:b.r,ids:new Set(),wps:new Map()});
          const wh=wallHits.get(wk);
          wh.ids.add(b.id);
          if(!wh.wps.has(b.id))wh.wps.set(b.id,waypoints.length-1);
          b.dir=res.to;continue;
        }
        b.q=nq;b.r=nr;steps--;cellsOnPath.push([b.q,b.r]);waypoints.push([b.q,b.r]);
      }
      paths[b.id]={cells:cellsOnPath,waypoints};
      const lk=key(b.q,b.r);
      if(!landings.has(lk))landings.set(lk,[]);
      landings.get(lk).push(b);
    }
    // 结算优先级：撞墙爆炸(e) > 落点爆炸(c) > 落点裂/洞/累计掉落 > 两球相撞改向(a/b)。
    // 用户口径（重梳理）：撞墙与否只看最终落点——落点格带边墙，且有球沿入射方向下一格出界
    // （来向受墙阻挡）→ 撞墙。飞行途中的墙拐弯只用于画路径与音效，不再是爆炸判据；
    // 路径重合但落点不带边墙绝不爆。f 例外：落点带墙但所有球来向都不受阻挡 → 按球球相撞
    // a/b 处理（≥3 球仍按 c 爆炸）。所有爆炸 at=.72 当回合立即结算。
    const exploded=new Set(),wallInfo=new Map();
    for(const [lk,group] of landings){
      const c0=cells.get(lk),exposed=c0?exposedDirs(c0.q,c0.r):[];
      // 入射方向 = 路径最后一段（cells 只含整数格，墙接触点不在此列）
      const incoming=group.map(b=>{
        const p=paths[b.id].cells;
        if(p.length<2)return -1;
        const dq=p[p.length-1][0]-p[p.length-2][0],dr=p[p.length-1][1]-p[p.length-2][1];
        return DIRS.findIndex(v=>v[0]===dq&&v[1]===dr);
      });
      const blocked=group.map((b,i)=>{
        const dir=incoming[i];
        if(dir<0||!exposed.length)return false;
        const [dq,dr]=DIRS[dir];
        return !inBoard(b.q+dq,b.r+dr);
      });
      const wallish=exposed.length>0&&blocked.some(Boolean);
      wallInfo.set(lk,{wallish,blocked,exposed});
      if(wallish&&group.length>=2){                 // e：同落点带墙且来向受阻挡 → 整组爆
        for(const b of group){
          b.alive=false;b.boomRound=round;b.boomPos={q:b.q,r:b.r};b.boomReason='wall';exploded.add(b.id);
        }
        events.push({t:'boom',reason:'wall',balls:group.map(b=>b.id),q:group[0].q,r:group[0].r,at:.72});
      }else if(group.length>=3){                    // c：三球及以上同落点 → 整组爆（含 f 例外的多球）
        for(const b of group){
          b.alive=false;b.boomRound=round;b.boomPos={q:b.q,r:b.r};b.boomReason='collide';exploded.add(b.id);
        }
        events.push({t:'boom',reason:'collide',balls:group.map(b=>b.id),q:group[0].q,r:group[0].r,at:.72});
      }
    }
    // ③ 落点结算：先累计撞击，再判成洞/4次掉落；两球同格按同向/异向分流。
    //    用户口径：两球同格＝地格受2次撞击。若地格原有2次，本回合两球再撞＝累计4次，
    //    两球在本回合同时掉落；第3次只成洞、当回合落点球不掉落。
    for(const [lk,group] of landings){
      const live=group.filter(b=>!exploded.has(b.id));
      if(!live.length)continue;
      const c=cells.get(lk);
      if(c.hole){
        for(const b of live){b.alive=false;b.fallRound=round;b.fallPos={q:b.q,r:b.r};events.push({t:'fall',reason:'hole',ball:b.id,q:b.q,r:b.r});}
        continue;
      }
      for(const b of live){c.hits++;events.push({t:'hit',ball:b.id,q:b.q,r:b.r,hits:c.hits});}
      if(c.hits>=hits){c.hole=true;events.push({t:'break',q:c.q,r:c.r});}
      if(c.hits>=hits+1){
        for(const b of live){b.alive=false;b.fallRound=round;b.fallPos={q:b.q,r:b.r};events.push({t:'fall',reason:'total',ball:b.id,q:b.q,r:b.r,hits:c.hits});}
        continue;
      }
      if(live.length===2){
        const ds=live.map(b=>b.dir),same=ds[0]===ds[1];
        if(!same)live.forEach((b,i)=>{b.dir=ds[(i+1)%2];});
        events.push({t:'collide',same,balls:live.map(b=>b.id),q:c.q,r:c.r,dirs:ds.slice(),at:.72});
      }
    }
    history.push({round,events,paths,balls:balls.map(b=>({id:b.id,q:b.q,r:b.r,dir:b.dir,alive:b.alive})),
      holes:[...cells.values()].filter(c=>c.hole).map(c=>[c.q,c.r]),
      hits:[...cells.values()].filter(c=>c.hits>0&&!c.hole).map(c=>[c.q,c.r,c.hits])});
  }
  const order=balls.slice().sort((a,b)=>(a.fallRound??Infinity)-(b.fallRound??Infinity)||a.id-b.id);
  const hitCounts=new Map([...cells].filter(([,cell])=>cell.hits).map(([k,cell])=>[k,cell.hits]));
  return {balls,initial,history,round,order,hitCounts,initialBoard};
}

// ===== 视图状态 =====
const S={level:0,sim:null,phase:'answer',round:0,answers:[],undo:[],pick:null,pending:null,verifying:false,
  anim:null, playing:false, raf:null, view:'2d', inspect:false, debugPath:false};
// 是否处于"看推演"状态：正式回放/验证，或作答阶段的逐回合检验
const replayMode=()=>S.phase==='replay'||S.phase==='done'||(S.phase==='answer'&&S.inspect&&S.round>0);
// 作答阶段能否开始逐回合检验：所有球已放置且没有待定方向
const canStep=()=>S.phase!=='answer'||(S.answers.every(Boolean)&&!S.pending);
const $=id=>document.getElementById(id);
const ballColorIndex=id=>LEVELS[S.level].ballColors?.[id]??+id;
const ballColor=id=>COLORS[ballColorIndex(id)];
function ballLabel(id){
  const color=ballColor(id).n;
  const palette=LEVELS[S.level].ballColors;
  const sameColor=palette?.flatMap((index,i)=>index===ballColorIndex(id)?[i]:[]);
  return sameColor?.length>1?color+(sameColor.indexOf(+id)+1):color;
}
const ballHeight=id=>JUMPH[ballColorIndex(id)];
const SZ=27;
const px=(q,r)=>({x:SZ*Math.sqrt(3)*(q+r/2),y:SZ*1.5*r});
const hexPts=(x,y,s)=>{
  s=s||1;let out='';for(let i=0;i<6;i++){const a=(-90+i*60)*Math.PI/180;out+=(x+SZ*s*Math.cos(a)).toFixed(1)+','+(y+SZ*s*Math.sin(a)).toFixed(1)+' ';}
  return out.trim();
};
// 与参考视频一致的饼干裂纹：不规则多边形网格，按格子坐标固定随机，棋盘与规则图共用
function crackArt(q,r,h,x,y,rad){
  if(h<=0)return '';
  // 第 1 次撞击：三道中心放射的细裂（用户指定，回退到早期式样）
  if(h===1){
    const k=rad/27,P=p=>`${(x+p[0]*k).toFixed(1)} ${(y+p[1]*k).toFixed(1)}`;
    const ds=[
      'M'+[[-12,-7],[-5,-3],[0,1],[6,4],[12,8]].map(P).join(' L '),
      'M'+[[0,1],[3,-4],[6,-7]].map(P).join(' L '),
      'M'+[[0,1],[-3,6],[-6,9]].map(P).join(' L ')
    ];
    return ds.map(d=>`<path data-crack="1" d="${d}" fill="none" stroke="#fff8e8" stroke-width="2.1" opacity=".8" stroke-linecap="round" stroke-linejoin="round"/><path data-crack="1" d="${d}" fill="none" stroke="#b08b55" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  }
  let seed=(((q+20)*73856093)^((r+20)*19349663))>>>0;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const seg=(a,b,j)=>{
    const mx=(a.x+b.x)/2+(rand()-.5)*rad*j,my=(a.y+b.y)/2+(rand()-.5)*rad*j;
    return `M${a.x.toFixed(1)} ${a.y.toFixed(1)} L${mx.toFixed(1)} ${my.toFixed(1)} L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  };
  // 三层错位散点连成不规则多边形网格，避免所有裂纹汇集到中心
  const rings=[{rr:.22,n:3},{rr:.48,n:6},{rr:.72,n:8}],pts=[];
  rings.forEach((ring,layer)=>{
    for(let i=0;i<ring.n;i++){
      const ang=(i/ring.n)*Math.PI*2+layer*.41+(rand()-.5)*.48,rr=rad*ring.rr*(.88+rand()*.2);
      pts.push({x:x+Math.cos(ang)*rr,y:y+Math.sin(ang)*rr,layer});
    }
  });
  const paths=[];
  pts.forEach((p,i)=>{
    const near=pts.map((o,j)=>({j,d:(o.x-p.x)**2+(o.y-p.y)**2,layer:o.layer})).filter(o=>o.j!==i&&o.layer>=p.layer).sort((a,b)=>a.d-b.d);
    near.slice(0,p.layer===2?2:3).forEach(o=>{if(o.j>i||o.layer>p.layer)paths.push(seg(p,pts[o.j],.2));});
  });
  if(h>=2){
    for(let k=0;k<6;k++){
      const a=pts[Math.floor(rand()*pts.length)],b=pts[Math.floor(rand()*pts.length)];
      if(a!==b&&Math.hypot(a.x-b.x,a.y-b.y)<rad*.75)paths.push(seg(a,b,.16));
    }
  }
  const hi=h===1?'#fff8e8':'#fff0d0',ink=h===1?'#b08b55':'#895827',w=h===1?1:1.9,hiw=h===1?2.1:3.3;
  let out='';
  for(const d of paths){
    out+=`<path data-crack="${h}" d="${d}" fill="none" stroke="${hi}" stroke-width="${hiw}" opacity=".8" stroke-linecap="round" stroke-linejoin="round"/>`;
    out+=`<path data-crack="${h}" d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return out;
}
const crackLines=(q,r,h,x,y)=>crackArt(q,r,h,x,y,SZ);

function interp(cells,t){
  const n=cells.length-1;
  if(n<=0)return{q:cells[0][0],r:cells[0][1],seg:0};
  const f=Math.max(0,Math.min(1,t))*n;
  const i=Math.min(n-1,Math.floor(f)),u=f-i;
  return{q:cells[i][0]+(cells[i+1][0]-cells[i][0])*u,
         r:cells[i][1]+(cells[i+1][1]-cells[i][1])*u,seg:i};
}
function animT(){
  return (replayMode()&&S.anim&&S.anim.round===S.round)?S.anim.t:1;
}
function boardState(t){
  
  if(!replayMode()||S.round===0)return {...S.sim.initialBoard,paths:{},balls:S.sim.initial.map(b=>({id:b.id,q:b.q,r:b.r,dir:b.dir,alive:true,speed:b.speed}))};
  const h=S.sim.history[S.round-1];
  if(t>=1)return h;
  const prev=S.round>1?S.sim.history[S.round-2]:S.sim.initialBoard;
  const balls=h.balls.map(b=>{
    const p=h.paths[b.id];
    if(!p)return{...b};
    const boom=h.events.find(e=>e.t==='boom'&&e.balls.includes(b.id));
    const boomAt=boom?(boom.at??.72):1;
    const collide=h.events.find(e=>e.t==='collide'&&e.balls.includes(b.id));
    const collideAt=collide?(collide.at??.72):1;
    // 撞墙/落点爆炸、两球相撞都在 .72 结算：到点即停在落点，方向切到结算后的 dir，
    // 剩 28% 时间留给火花/碎片收尾，保证"当回合就干净结束"，不拖到下一回合。
    let moveT=t;
    if(boom)moveT=Math.min(t,boomAt);
    else if(collide&&t>=collideAt)moveT=1;
    const ip=interp(p.waypoints,moveT);
    const fall=h.events.find(e=>e.t==='fall'&&e.ball===b.id);
    let alive=fall?t<1:b.alive;
    if(boom)alive=t<boomAt;   // 爆点前球仍在飞，爆点后由爆球特效接管
    let dir;
    if(collide&&t>=collideAt)dir=b.dir; // 引擎里已改向：同向保持、异向交换
    else{
      const p2=p.waypoints[Math.min(p.waypoints.length-1,ip.seg+1)];
      const dq=Math.sign(p2[0]-p.waypoints[ip.seg][0]),dr=Math.sign(p2[1]-p.waypoints[ip.seg][1]);
      dir=DIRS.findIndex(v=>v[0]===dq&&v[1]===dr);if(dir<0)dir=b.dir;
    }
    return{...b,q:ip.q,r:ip.r,dir,alive,boomed:!!boom,collided:!!collide&&t>=collideAt};
  });
  return{holes:prev.holes,hits:prev.hits,paths:h.paths,balls};
}

// 撞墙点做圆弧过渡：墙接触点是边界上的分数坐标，直接连到整数格中心会产生别扭的尖钩。
// 只在墙点把尖角换成一小段二次曲线，其余格间折线保持原样（60° 格向转角不变）。
function pathD(pts,wallIdx){
  if(pts.length<2)return '';
  const f=v=>v.toFixed(1);
  let d=`M${f(pts[0].x)} ${f(pts[0].y)}`;
  for(let i=1;i<pts.length;i++){
    if(wallIdx.has(i)&&i<pts.length-1){
      const a=pts[i-1],c=pts[i],b=pts[i+1];
      const n1=Math.hypot(c.x-a.x,c.y-a.y)||1,n2=Math.hypot(b.x-c.x,b.y-c.y)||1;
      const r=Math.min(9,n1*.34,n2*.34);
      const ax=c.x-(c.x-a.x)/n1*r,ay=c.y-(c.y-a.y)/n1*r;
      const bx=c.x+(b.x-c.x)/n2*r,by=c.y+(b.y-c.y)/n2*r;
      d+=` L${f(ax)} ${f(ay)} Q${f(c.x)} ${f(c.y)} ${f(bx)} ${f(by)}`;
    }else d+=` L${f(pts[i].x)} ${f(pts[i].y)}`;
  }
  return d;
}
function pathSvg(h,t){
  if(!$('pathChk').checked||!h||!h.paths||t<=0)return '';
  let out='';
  for(const bid in h.paths){
    const p=h.paths[bid],col=ballColor(bid).c,n=p.waypoints.length-1;
    if(n<1)continue;
    const cut=Math.min(n,t*n),i=Math.floor(cut),u=cut-i;
    const pts=p.waypoints.slice(0,i+1).map(([q,r])=>px(q,r));
    if(u>0&&i<n){
      const a=px(p.waypoints[i][0],p.waypoints[i][1]),b=px(p.waypoints[i+1][0],p.waypoints[i+1][1]);
      pts.push({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u});
    }
    const wallIdx=new Set(h.events.filter(e=>e.t==='wall'&&e.ball===+bid).map(e=>e.waypoint));
    const d=pathD(pts,wallIdx);
    if(d)out+=`<path class="path" stroke="${col}" d="${d}"/>`;
    const sp=px(p.waypoints[0][0],p.waypoints[0][1]);
    out+=`<circle class="pathstart" cx="${sp.x.toFixed(1)}" cy="${sp.y.toFixed(1)}" r="4.5" stroke="${col}"/>`;
    for(let k=1;k<=Math.min(n-1,i);k++){
      if(wallIdx.has(k))continue; // 墙点用转角标记，不重复画圆点
      const {x,y}=px(p.waypoints[k][0],p.waypoints[k][1]);
      out+=`<circle class="pathdot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="${col}" opacity=".6"/>`;
    }
    for(const ti of wallIdx){
      if(ti/n>t+0.02)continue;
      const {x,y}=px(p.waypoints[ti][0],p.waypoints[ti][1]);
      out+=`<circle class="turnring" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6"/>`;
    }
  }
  return out;
}

function svgPoints(points){
  return points.map(([q,r])=>{const {x,y}=px(q,r);return `${x},${y}`;}).join(' ');
}
// 沿外圈格子暴露的真实墙边生成线段，而不是画一个大六边形外框
function wallSegments(){
  const out=[];
  for(let q=-N;q<=N;q++)for(let r=-N;r<=N;r++){
    if(!inBoard(q,r))continue;
    const {x,y}=px(q,r);
    const v=hexPts(x,y).split(' ').map(s=>s.split(',').map(Number));
    for(const d of exposedDirs(q,r)){
      const [i,j]=EDGE_VERTS[d];
      out.push([v[i],v[j]]);
    }
  }
  return out;
}

function previewSvg(){
  return S.sim.initial.map(({id})=>{
    const pts=[],wallIdx=new Set();let base=0;
    for(const h of S.sim.history){
      const wp=h.paths[id]?.waypoints;if(!wp)continue;
      for(const e of h.events)if(e.t==='wall'&&e.ball===id)wallIdx.add(base+e.waypoint);
      for(const w of wp)pts.push(px(w[0],w[1]));
      base+=wp.length-1;
    }
    const d=pathD(pts,wallIdx);
    return d?`<path class="preview-path" stroke="${ballColor(id).c}" d="${d}"/>`:'';
  }).join('');
}

// 爆球：冲击圈 + 闪光 + 果冻碎片飞散，进度从爆点映射到回合末
function boomSvg(e,t){
  const at=e.at??.82;
  if(t<at)return '';
  const p=cl3((t-at)/(1-at));
  const {x,y}=px(e.q,e.r),col=ballColor(e.balls[0]).c;
  let s=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(8+34*p).toFixed(1)}" fill="none" stroke="${col}" stroke-width="${(3*(1-p)+.6).toFixed(1)}" opacity="${((1-p)*.7).toFixed(2)}"/>`;
  if(p<.45)s+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(15*(1-p/.45)+4).toFixed(1)}" fill="#fff4d0" opacity="${((.45-p)/.45*.85).toFixed(2)}"/>`;
  const n=e.balls.length*7;
  for(let k=0;k<n;k++){
    const a=k/n*Math.PI*2+hs(e.q,e.r,k)*.4,sp=.45+hs(e.q,e.r,k+7)*.95;
    const bx=x+Math.cos(a)*sp*40*p,by=y+Math.sin(a)*sp*40*p+26*p*p;
    s+=`<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${(3.4*(1-p)+.7).toFixed(1)}" fill="${k%2?col:'#f4dcae'}" opacity="${((1-p)*.95).toFixed(2)}"/>`;
  }
  return s;
}

// 两球相撞：碰撞瞬间的火花环 + 对向弹开的短箭头，进度在回合末归零收干净
function collideSvg(e,t){
  const at=e.at??.72;
  if(t<at)return '';
  const p=cl3((t-at)/(1-at)),{x,y}=px(e.q,e.r);
  let s=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(7+18*p).toFixed(1)}" fill="none" stroke="#fff3d0" stroke-width="${(3*(1-p)+.4).toFixed(1)}" opacity="${((1-p)*.9).toFixed(2)}"/>`;
  const ds=e.dirs||[];
  if(ds.length===2&&!e.same){
    for(const d of ds){
      const [dq,dr]=DIRS[d],tip=px(e.q+dq*.95,e.r+dr*.95);
      s+=`<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${tip.x.toFixed(1)}" y2="${tip.y.toFixed(1)}" stroke="#fff3d0" stroke-width="${(2.6*(1-p)).toFixed(1)}" opacity="${((1-p)*.85).toFixed(2)}" stroke-linecap="round"/>`;
    }
  }
  for(let k=0;k<8;k++){
    const a=k/8*Math.PI*2+hs(e.q,e.r,k)*.5,r=5+17*p;
    s+=`<circle cx="${(x+Math.cos(a)*r).toFixed(1)}" cy="${(y+Math.sin(a)*r).toFixed(1)}" r="${(2.2*(1-p)+.3).toFixed(1)}" fill="#fff3d0" opacity="${((1-p)*.9).toFixed(2)}"/>`;
  }
  return s;
}

function directionPicker(){
  const {q,r,id}=S.pending;
  const {x,y}=px(q,r),color=ballColor(id).c;
  const buttons=DIRS.map(([dq,dr],dir)=>{
    const p=px(dq,dr), angle=Math.atan2(p.y,p.x)*180/Math.PI;
    return `<g class="dir-choice" data-dir="${dir}" role="button" tabindex="0" aria-label="${DNAME[dir]}" transform="translate(${x+p.x*.72} ${y+p.y*.72})">
      <title>${DNAME[dir]}</title><circle r="14"/><path d="M-7 0H7 M2 -5L7 0L2 5" transform="rotate(${angle})"/></g>`;
  }).join('');
  return `<circle class="ball" cx="${x}" cy="${y}" r="11.5" fill="${color}"/>${buttons}`;
}


function renderTiles(st){
  const holeSet=new Set(st.holes.map(([q,r])=>key(q,r)));
  const hitMap=new Map(st.hits.map(([q,r,h])=>[key(q,r),h]));
  const showDebug=(S.phase==='answer'&&!replayMode()&&S.debugPath);
  let svg='';
  for(let q=-N;q<=N;q++)for(let r=-N;r<=N;r++){
    if(!inBoard(q,r))continue;
    const {x,y}=px(q,r),k=key(q,r),hole=holeSet.has(k),h=hitMap.get(k)||0;
    const pick=(S.phase==='answer'&&!replayMode())?' pick':'',deg=!hole&&h?` h${Math.min(h,2)}`:'';
    svg+=`<polygon class="tile${hole?' hole':deg}${pick}" data-q="${q}" data-r="${r}" points="${hexPts(x,y)}"/>`;
    if(hole){
      svg+=`<polygon points="${hexPts(x,y,.72)}" fill="#262523" stroke="#6a6154" stroke-width=".8" pointer-events="none"/>`;
      svg+=`<circle cx="${x-SZ*.3}" cy="${y-SZ*.22}" r="1.8" fill="#6a6154" opacity=".8" pointer-events="none"/>`;
      svg+=`<circle cx="${x+SZ*.34}" cy="${y+SZ*.14}" r="1.4" fill="#6a6154" opacity=".8" pointer-events="none"/>`;
    }else svg+=crackLines(q,r,h,x,y);
    if(S.phase==='answer'&&!replayMode())svg+=`<text class="coord" x="${x}" y="${y+3}">${q},${r}</text>`;
    const count=showDebug?S.sim.hitCounts.get(k):0;
    if(count)svg+=`<text class="hit-count" x="${x+13}" y="${y+14}" aria-label="敲击 ${count} 次">×${count}</text>`;
  }
  for(const [a,b] of wallSegments())svg+=`<line class="outer-wall" x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}"/>`;
  return svg;
}

let tileLayerState;
function renderBoard(){
  const t=animT(),st=boardState(t);
  const round=replayMode()?Math.max(0,S.round-(t<1?1:0)):0;
  if(tileLayerState?.sim!==S.sim||tileLayerState.phase!==S.phase||tileLayerState.round!==round||tileLayerState.debug!==S.debugPath){
    $('boardTiles').innerHTML=renderTiles(st);
    tileLayerState={sim:S.sim,phase:S.phase,round,debug:S.debugPath};
  }
  let svg='';
  if(S.phase==='answer'&&!replayMode()&&S.debugPath)svg+=previewSvg();
  if(replayMode())svg+=pathSvg({...st,events:S.sim.history[S.round-1]?.events??[]},t);
  for(const b of st.balls){
    if(S.pending?.id===b.id)continue;
    const {x,y}=px(b.q,b.r),col=ballColor(b.id).c;
    if(!b.alive){if(!b.boomed)svg+=`<text class="mark" x="${x}" y="${y+6}">✕</text>`;continue;}
    const [dq,dr]=DIRS[b.dir],tip=px(b.q+dq*0.68,b.r+dr*0.68);
    svg+=`<line class="arrow" stroke="${col}" x1="${x}" y1="${y}" x2="${tip.x.toFixed(1)}" y2="${tip.y.toFixed(1)}"/>`;
    svg+=`<circle class="ballglow" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="16" fill="${col}"/>`;
    svg+=`<circle class="ball" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11.5" fill="${col}"/>`;
    svg+=`<text class="blabel" x="${x.toFixed(1)}" y="${y+4}">${ballLabel(b.id)}</text>`;
    if(S.phase==='answer'&&!replayMode())svg+=`<text class="spd" x="${x.toFixed(1)}" y="${y+23}">${b.speed}格</text>`;
  }
  if(replayMode()&&S.round>0){
    const h=S.sim.history[S.round-1];
    for(const e of h.events){
      if(e.t==='boom')svg+=boomSvg(e,t);
      else if(e.t==='collide')svg+=collideSvg(e,t);
    }
  }
  if(S.pending)svg+=directionPicker();
  $('boardMotion').innerHTML=svg;
}

// ===== 3D 演示视图：内嵌 Canvas 立体渲染（纯程序化，无外部资源） =====
// 饼干格与裂纹沿用原始样式；只强化"第 3 次撞击 → 碎裂成洞"的过程。
// 每回合球只跳一次：起点 →（撞墙折返）→ 落点，空过的格子不落地、不留裂痕。
const P3={CX:480,CY:375,SZ:38,TILT:.55,SHEAR:.10,ZS:.90,TILE_H:16,WALL_H:62};
const JUMPH=[30,58,92,38,70]; // 蓝/红/黄/绿/紫：互不相同的弹跳高度
const LAND=.82;               // 一回合中 t≤LAND 为飞行，之后为落点反应
const px3=(q,r)=>({x:P3.CX+P3.SZ*Math.sqrt(3)*(q+r/2),y:P3.CY+P3.SZ*1.5*r});
function proj(x,y,z){const dx=x-P3.CX,dy=y-P3.CY;return{x:P3.CX+dx*.96+dy*P3.SHEAR,y:P3.CY+dy*P3.TILT-(z||0)*P3.ZS};}
function hexPts3(x,y,s,z){const a=[];for(let i=0;i<6;i++){const ang=(-90+60*i)*Math.PI/180;a.push(proj(x+s*Math.cos(ang),y+s*Math.sin(ang),z));}return a;}
function shade(hex,f){const c=hex.replace('#','');const v=[0,2,4].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(c.slice(i,i+2),16)*f))));return`rgb(${v.join(',')})`;}
function poly3(g,pts){g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.closePath();g.fill();}
function ell3(g,x,y,rx,ry){g.beginPath();g.ellipse(x,y,Math.max(.2,rx),Math.max(.2,ry),0,0,Math.PI*2);}
function hs(q,r,k){let x=(Math.round(q)*374761393+Math.round(r)*668265263+Math.round(k)*2246822519)|0;x=Math.imul(x^(x>>>13),1274126177);return((x^(x>>>16))>>>0)/4294967296;}
const cl3=v=>Math.max(0,Math.min(1,v));

// ---------- 原始饼干地格样式（未改动） ----------
function tile3(g,q,r,h,hole){
  const {x,y}=px3(q,r),s=P3.SZ-1.4;
  const top=hexPts3(x,y,s,P3.TILE_H),bot=hexPts3(x,y,s,0);
  const base=hole?'#3a3936':(h>=2?'#e0b47a':h===1?'#f4e6c8':'#f3f0e8');
  const cyp=proj(x,y,P3.TILE_H).y;
  g.fillStyle=shade(base,.60);poly3(g,bot);
  for(let i=0;i<6;i++){
    const j=(i+1)%6;
    if((top[i].y+top[j].y)/2>cyp-0.5){
      g.fillStyle=shade(base,.72);
      g.beginPath();g.moveTo(top[i].x,top[i].y);g.lineTo(top[j].x,top[j].y);g.lineTo(bot[j].x,bot[j].y);g.lineTo(bot[i].x,bot[i].y);g.closePath();g.fill();
      g.strokeStyle='rgba(90,80,70,.22)';g.lineWidth=.7;g.stroke();
    }
  }
  g.fillStyle=base;poly3(g,top);g.strokeStyle=hole?'#2d2c29':'rgba(150,140,125,.5)';g.lineWidth=1;g.stroke();
  if(hole){
    const c=proj(x,y,P3.TILE_H+.5);
    g.beginPath();g.ellipse(c.x,c.y,12,6.5,0,0,Math.PI*2);g.fillStyle='#1e1d1b';g.fill();
    g.strokeStyle='#5c5a55';g.lineWidth=1.5;g.stroke();
    g.fillStyle='#6b6861';[[-8,-4,1.7],[9,3,1.4],[2,6,1.1]].forEach(([a,b,rr])=>{g.beginPath();g.ellipse(c.x+a,c.y+b,rr,rr*.7,0,0,Math.PI*2);g.fill();});
  }else if(h>0)crack3(g,h,x,y);
}
// 原始裂纹样式：1 次三道中心放射细裂，2 次琥珀网裂。静态显示，不做生长/闪烁。
function crack3(g,h,x,y){
  const segs=(h===1
    ? [[[-12,-7],[0,0],[6,4],[12,8]],[[0,0],[3,-4],[6,-7]],[[0,0],[-3,6],[-6,9]]]
    : [[[-12,-8],[-5,-3],[0,1],[6,5],[12,9]],[[11,-9],[5,-4],[0,1],[-6,6],[-11,10]],[[0,1],[3,-6],[7,-10]],[[5,-4],[9,2],[11,6]]]);
  for(const pts of segs){
    const p=pts.map(([a,b])=>proj(x+a,y+b,P3.TILE_H+.4));
    g.beginPath();p.forEach((v,i)=>i?g.lineTo(v.x,v.y):g.moveTo(v.x,v.y));
    g.strokeStyle=h===1?'#fff6e4':'#fff0d0';g.lineWidth=h===1?2.4:3.4;g.lineJoin='round';g.lineCap='round';g.stroke();
    g.strokeStyle=h===1?'#a9824f':'#895827';g.lineWidth=h===1?1.1:1.9;g.stroke();
  }
}

// ---------- 唯一新增的动画：第 3 次撞击后饼干碎裂成洞 ----------
// p=0 完整裂格 → 裂痕发亮 → 顶面裂成六瓣向外剥落 → 洞口由中心扩大 → 碎屑飞溅 → p=1 落定成原样洞格
function tile3Break(g,q,r,p){
  p=cl3(p);
  const {x,y}=px3(q,r),s=P3.SZ-1.4;
  const top=hexPts3(x,y,s,P3.TILE_H),bot=hexPts3(x,y,s,0);
  const cyp=proj(x,y,P3.TILE_H).y;
  const base='#e0b47a'; // 碎裂前是 2 次裂痕的琥珀色
  g.fillStyle=shade(base,.60);poly3(g,bot);
  for(let i=0;i<6;i++){
    const j=(i+1)%6;
    if((top[i].y+top[j].y)/2>cyp-0.5){
      g.fillStyle=shade(base,.72);
      g.beginPath();g.moveTo(top[i].x,top[i].y);g.lineTo(top[j].x,top[j].y);g.lineTo(bot[j].x,bot[j].y);g.lineTo(bot[i].x,bot[i].y);g.closePath();g.fill();
      g.strokeStyle='rgba(90,80,70,.22)';g.lineWidth=.7;g.stroke();
    }
  }
  g.fillStyle=base;poly3(g,top);g.strokeStyle='rgba(150,140,125,.5)';g.lineWidth=1;g.stroke();
  // 原有裂纹短暂发亮后随碎裂淡出（不是反复闪烁）
  g.save();g.globalAlpha=Math.max(0,1-p*2.1);poly3(g,top);g.clip();crack3(g,2,x,y);g.restore();
  const ctr=proj(x,y,P3.TILE_H+.4),c=proj(x,y,P3.TILE_H+.5);
  // 六瓣顶面剥落：先裂开，再向外飞出并旋转、淡出
  const ease=p*p*(3-2*p);
  for(let i=0;i<6;i++){
    const j=(i+1)%6,a=top[i],b=top[j];
    const mx=(a.x+b.x+ctr.x)/3,my=(a.y+b.y+ctr.y)/3;
    const dx=mx-ctr.x,dy=my-ctr.y,len=Math.hypot(dx,dy)||1;
    const alpha=p<.55?1:Math.max(0,1-(p-.55)/.45);
    g.save();g.globalAlpha=alpha;
    g.translate(dx/len*17*ease,dy/len*17*ease+24*p*p);
    g.rotate((hs(q,r,i)-.5)*1.5*ease);g.translate(-mx,-my);
    g.beginPath();g.moveTo(ctr.x,ctr.y);g.lineTo(a.x,a.y);g.lineTo(b.x,b.y);g.closePath();
    g.fillStyle=shade(base,.96);g.fill();
    g.strokeStyle='rgba(92,58,26,.72)';g.lineWidth=1.3;g.stroke();
    g.restore();
  }
  // 洞口：从中心扩大，边缘一圈碎渣
  const eg=cl3((p-.10)/.72),er=s*.66*eg;
  if(er>0){
    g.save();poly3(g,top);g.clip();
    g.fillStyle='#1e1d1b';ell3(g,c.x,c.y,er,er*.56);g.fill();
    g.strokeStyle='#5c5a55';g.lineWidth=1.2;g.stroke();
    g.restore();
  }
  // 饼干碎屑飞溅（带重力与旋转）
  for(let k=0;k<20;k++){
    const ang=hs(q,r,k)*Math.PI*2,sp=.4+hs(q,r,k+6)*.95;
    const px=c.x+Math.cos(ang)*sp*48*p,py=c.y+Math.sin(ang)*sp*24*p-Math.sin(Math.PI*p)*sp*28+38*p*p;
    g.save();g.globalAlpha=Math.max(0,1-p*.8);g.fillStyle=k%3===0?'#f8e2b8':(k%3===1?'#b67b38':'#e0b47a');
    g.translate(px,py);g.rotate(ang+p*4);g.fillRect(-2.8,-1.8,5.6,3.6);g.restore();
  }
  // 落定后与原始洞格完全一致
  if(p>.965)tile3(g,q,r,0,true);
}

// ---------- 玻璃墙沿外圈格子真实暴露边竖立，与 2D 棕色墙边一一对应 ----------
// 关键修正：hexPts3 返回的已经是 proj 后的屏幕坐标，墙顶点必须直接用这批屏幕坐标，
// 不能再 proj 一次（否则二次投影会把墙整体平移/缩放，导致与格子边缘错开）。
function walls3(g,near){
  for(let q=-N;q<=N;q++)for(let r=-N;r<=N;r++){
    if(!inBoard(q,r))continue;
    const {x,y}=px3(q,r);
    // 世界坐标下格子的六个顶点（未投影），六边形顶点角序与 EDGE_VERTS 一致
    const world=[];for(let i=0;i<6;i++){const ang=(-90+60*i)*Math.PI/180;world.push({x:x+(P3.SZ-1.4)*Math.cos(ang),y:y+(P3.SZ-1.4)*Math.sin(ang)});}
    for(const d of exposedDirs(q,r)){
      const [i,j]=EDGE_VERTS[d],wa=world[i],wb=world[j];
      const fa=proj(wa.x,wa.y,0),fb=proj(wb.x,wb.y,0);
      if(((fa.y+fb.y)/2>P3.CY)!==near)continue;
      const floor=P3.TILE_H,top=floor+P3.WALL_H;
      const ga=proj(wa.x,wa.y,floor),gb=proj(wb.x,wb.y,floor);
      const pa=proj(wa.x,wa.y,top),pb=proj(wb.x,wb.y,top);
      g.fillStyle=near?'rgba(180,212,220,.12)':'rgba(172,206,214,.23)';
      poly3(g,[ga,gb,pb,pa]);
      g.beginPath();g.moveTo(pa.x,pa.y);g.lineTo(pb.x,pb.y);
      g.lineWidth=1.8;g.strokeStyle=near?'rgba(120,168,178,.5)':'rgba(130,82,54,.75)';g.stroke();
    }
  }
}

// ---------- 跳跃航点：起点 → 撞墙点 → 落点 ----------
function jumpPos(wp,t){
  const n=wp.length-1;if(n<=0)return{q:wp[0][0],r:wp[0][1]};
  const seg=[];for(let i=0;i<n;i++)seg.push(Math.max(1,Math.hypot(wp[i+1][0]-wp[i][0],wp[i+1][1]-wp[i][1])));
  const total=seg.reduce((a,b)=>a+b,0);let d=cl3(t)*total,i=0;
  while(i<n-1&&d>seg[i]){d-=seg[i];i++;}
  const u=cl3(d/seg[i]);
  return{q:wp[i][0]+(wp[i+1][0]-wp[i][0])*u,r:wp[i][1]+(wp[i+1][1]-wp[i][1])*u};
}

// ---------- QQ 软糖球：半透明果冻质感，无白高光点、无描边 ----------
function ghost3(g,bid,q,r,z,a){
  const f=px3(q,r),gp=proj(f.x,f.y,P3.TILE_H),cx=gp.x,cy=gp.y-z*P3.ZS-14,R=12.5,col=ballColor(bid).c;
  const gr=g.createRadialGradient(cx-R*.2,cy-R*.24,R*.05,cx,cy,R);
  gr.addColorStop(0,shade(col,1.22));gr.addColorStop(.5,shade(col,1.02));gr.addColorStop(1,shade(col,.72));
  g.save();g.globalAlpha=a;g.fillStyle=gr;ell3(g,cx,cy,R,R);g.fill();g.restore();
}
function ball3(g,bid,q,r,z,sx,sy,a){
  const f=px3(q,r),gp=proj(f.x,f.y,P3.TILE_H),col=ballColor(bid).c;
  const sh=1+z/150;
  g.save();g.globalAlpha=a*Math.max(.09,.28-z/320);g.fillStyle='rgba(82,74,62,.6)';ell3(g,gp.x,gp.y+3,12*sh,5.2*sh);g.fill();g.restore();
  const cx=gp.x,cy=gp.y-z*P3.ZS-14*sy,R=14;
  g.save();g.globalAlpha=a*.95;g.translate(cx,cy);g.scale(sx,sy);
  // 果冻主体：柔和渐变，中心透光，边缘加深，不出现纯白高光
  const gr=g.createRadialGradient(-R*.22,-R*.26,R*.05,0,0,R*1.05);
  gr.addColorStop(0,shade(col,1.28));gr.addColorStop(.46,shade(col,1.05));
  gr.addColorStop(.82,col);gr.addColorStop(1,shade(col,.64));
  g.fillStyle=gr;ell3(g,0,0,R,R);g.fill();
  // 内部柔光：模拟软糖的次表面透光，无硬边
  const inn=g.createRadialGradient(-R*.18,-R*.20,1,-R*.18,-R*.20,R*.74);
  inn.addColorStop(0,'rgba(255,255,255,.26)');inn.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=inn;ell3(g,0,0,R*.94,R*.94);g.fill();
  // 底部透光，做出软糖厚度
  g.save();g.globalAlpha=.26;g.fillStyle=shade(col,1.32);
  g.beginPath();g.ellipse(0,R*.52,R*.50,R*.22,0,0,Math.PI*2);g.fill();g.restore();
  g.fillStyle='#fff';g.font='bold 10px sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillText(ballLabel(bid),0,0);
  g.restore();
}
function ballDead3(g,bid,q,r){
  const f=px3(q,r),gp=proj(f.x,f.y,P3.TILE_H);
  g.save();g.globalAlpha=.5;g.strokeStyle=shade(ballColor(bid).c,.7);g.lineWidth=2;
  g.beginPath();g.arc(gp.x,gp.y-11,8.5,0,Math.PI*2);g.stroke();
  g.beginPath();g.moveTo(gp.x-4,gp.y-15);g.lineTo(gp.x+4,gp.y-7);g.moveTo(gp.x+4,gp.y-15);g.lineTo(gp.x-4,gp.y-7);g.stroke();g.restore();
}

// 立体爆球：果冻碎块带重力飞散 + 冲击波 + 瞬时闪光
function boom3(g,e,t){
  const at=e.at??.82;
  if(t<at)return;
  const p=cl3((t-at)/(1-at));
  const f=px3(e.q,e.r),c=proj(f.x,f.y,P3.TILE_H+8),col=ballColor(e.balls[0]).c;
  g.save();g.globalAlpha=(1-p)*.7;g.strokeStyle=col;g.lineWidth=2.5*(1-p)+.5;
  ell3(g,c.x,c.y,10+42*p,5+21*p);g.stroke();g.restore();
  if(p<.4){
    g.save();g.globalAlpha=(.4-p)/.4*.85;
    const gr=g.createRadialGradient(c.x,c.y,1,c.x,c.y,22);
    gr.addColorStop(0,'#fff6d8');gr.addColorStop(1,'rgba(255,246,216,0)');
    g.fillStyle=gr;ell3(g,c.x,c.y,22,22);g.fill();g.restore();
  }
  const n=e.balls.length*9;
  for(let k=0;k<n;k++){
    const a=hs(e.q,e.r,k)*Math.PI*2,sp=.45+hs(e.q,e.r,k+6)*1.0;
    const px=c.x+Math.cos(a)*sp*54*p,py=c.y+Math.sin(a)*sp*26*p-Math.sin(Math.PI*p)*sp*30+42*p*p;
    g.save();g.globalAlpha=Math.max(0,1-p);g.translate(px,py);g.rotate(a+p*5);
    const rr=5.2*(1-p)+1.4;
    const gr=g.createRadialGradient(-rr*.25,-rr*.25,0,0,0,rr);
    gr.addColorStop(0,shade(col,1.3));gr.addColorStop(1,shade(col,.68));
    g.fillStyle=gr;ell3(g,0,0,rr,rr*.86);g.fill();g.restore();
  }
}

// 立体相撞：落点火花圈 + 两球改向的小箭头，回合末归零，不残留到下一回合
function collide3(g,e,t){
  const at=e.at??.72;
  if(t<at)return;
  const p=cl3((t-at)/(1-at)),f=px3(e.q,e.r),c=proj(f.x,f.y,P3.TILE_H+9);
  g.save();g.globalAlpha=(1-p)*.9;g.strokeStyle='#fff3d0';g.lineWidth=2.8*(1-p)+.4;
  ell3(g,c.x,c.y,8+20*p,4+10*p);g.stroke();
  if(e.dirs?.length===2&&!e.same){
    for(const d of e.dirs){
      const [dq,dr]=DIRS[d],tip=px3(e.q+dq*.85,e.r+dr*.85),tp=proj(tip.x,tip.y,P3.TILE_H+9);
      g.beginPath();g.moveTo(c.x,c.y);g.lineTo(tp.x,tp.y);g.stroke();
    }
  }
  for(let k=0;k<8;k++){
    const a=k/8*Math.PI*2+hs(e.q,e.r,k)*.5,r=6+18*p;
    g.beginPath();g.arc(c.x+Math.cos(a)*r,c.y+Math.sin(a)*r*.5,2.2*(1-p)+.3,0,Math.PI*2);
    g.fillStyle='#fff3d0';g.fill();
  }
  g.restore();
}

function renderBoard3D(){
  const c=$('board3d'),g=c.getContext('2d'),W=960,H=720;
  const sc=c.width/960;g.setTransform(sc,0,0,sc,0,0);g.clearRect(0,0,W,H);
  g.fillStyle='#faf9f6';g.fillRect(0,0,W,H); // 与程序页面背景一致，不加渐变底纹
  g.textAlign='left';g.textBaseline='alphabetic';
  g.fillStyle='#31414a';g.font='600 17px "Microsoft YaHei",sans-serif';
  const rnd=replayMode()?` · 回合 ${S.round}/${S.sim.round}`:' · 初始布局';
  g.fillText(`第${S.level+1}关${rnd}`,26,32);

  const t=animT(),replay=replayMode()&&S.round>0;
  const landed=t>=LAND,settle=cl3((t-LAND)/(1-LAND));
  const st=boardState(landed?1:0);
  const h=replay?S.sim.history[S.round-1]:null;

  walls3(g,false);
  const holeSet=new Set(st.holes.map(v=>key(v[0],v[1])));
  const hitMap=new Map(st.hits.map(v=>[key(v[0],v[1]),v[2]]));
  const breaking=new Set(landed&&h?h.events.filter(e=>e.t==='break').map(e=>key(e.q,e.r)):[]);
  const cells=[];for(let q=-N;q<=N;q++)for(let r=-N;r<=N;r++)if(inBoard(q,r))cells.push([q,r]);
  cells.sort((A,B)=>px3(...A).y-px3(...B).y);
  const brks=[];
  for(const [q,r] of cells){
    const k=key(q,r);
    if(breaking.has(k))brks.push([q,r]);
    else tile3(g,q,r,hitMap.get(k)||0,holeSet.has(k));
  }
  for(const [q,r] of brks)tile3Break(g,q,r,settle); // 碎裂格最后画，碎瓣不会被邻格盖住
  walls3(g,true);

  // 后台查看：仅在主动开启后显示当前布置的预览轨迹，默认只显示已放置方向与初始裂痕
  if(!replay&&S.phase==='answer'&&S.debugPath){
    for(const b of S.sim.initial){
      const pts=[];
      for(const hh of S.sim.history){const wp=hh.paths[b.id]?.waypoints;if(!wp)continue;for(const w of wp)pts.push(px3(w[0],w[1]));}
      if(pts.length<2)continue;
      g.save();g.strokeStyle=ballColor(b.id).c;g.globalAlpha=.24;g.lineWidth=1.8;g.setLineDash([4,5]);g.beginPath();
      pts.forEach((pt,k)=>{const s=proj(pt.x,pt.y,P3.TILE_H+2);k?g.lineTo(s.x,s.y):g.moveTo(s.x,s.y);});
      g.stroke();g.restore();
    }
  }
  if(h&&$('pathChk').checked&&t>0){
    const fly=cl3(t/LAND);
    for(const bid in h.paths){
      const p=h.paths[bid],wp=p.waypoints,col=ballColor(bid).c,H0=ballHeight(bid);
      g.save();g.strokeStyle=col;g.globalAlpha=.26;g.lineWidth=1.8;g.setLineDash([4,5]);g.beginPath();
      for(let k=0;k<=28;k++){
        const u=fly*k/28,ip=jumpPos(wp,u),f=px3(ip.q,ip.r),z=H0*Math.sin(Math.PI*u);
        const pt=proj(f.x,f.y,P3.TILE_H+z+1);k?g.lineTo(pt.x,pt.y):g.moveTo(pt.x,pt.y);
      }
      g.stroke();g.restore();
      const sf=px3(wp[0][0],wp[0][1]),sp=proj(sf.x,sf.y,P3.TILE_H+.5);
      g.beginPath();g.arc(sp.x,sp.y,4,0,Math.PI*2);g.strokeStyle=col;g.globalAlpha=.5;g.lineWidth=1.4;g.stroke();g.globalAlpha=1;
    }
  }
  if(h){
    const fly=cl3(t/LAND);
    for(const e of h.events)if(e.t==='wall'){
      const p=h.paths[e.ball];if(!p)continue;
      const wp=p.waypoints;
      const u=waypointTime(wp,e.waypoint,true);
      if(Math.abs(fly-u)<.05){
        const f=px3(...e.contact),pt=proj(f.x,f.y,P3.TILE_H+ballHeight(e.ball)*Math.sin(Math.PI*u));
        const gr=g.createRadialGradient(pt.x,pt.y,1,pt.x,pt.y,24);
        gr.addColorStop(0,'rgba(255,216,154,.88)');gr.addColorStop(1,'rgba(255,216,154,0)');
        g.fillStyle=gr;ell3(g,pt.x,pt.y,24,24);g.fill();
      }
    }
  }

  const bs=st.balls.map(b=>{
    const p=h&&h.paths[b.id],wp=p?p.waypoints:null;
    let q=b.q,r=b.r,z=0,sx=1,sy=1,fly=0;
    if(replay&&!landed&&wp){
      fly=cl3(t/LAND);const ip=jumpPos(wp,fly);q=ip.q;r=ip.r;
      const v=Math.cos(Math.PI*fly);z=ballHeight(b.id)*Math.sin(Math.PI*fly);sx=1-.10*v;sy=1+.14*v;
    }else if(replay&&landed&&b.alive){
      const d=Math.exp(-5.5*settle)*Math.cos(2*Math.PI*1.2*settle);
      z=ballHeight(b.id)*.07*Math.max(0,Math.sin(Math.PI*Math.min(1,settle*1.6)))*Math.exp(-3*settle);
      sx=1+.13*d;sy=1-.18*d;
    }
    return{...b,q,r,z,sx,sy,fly,wp,dead:!b.alive,boomed:b.boomed};
  });
  if(replay&&!landed)for(const b of bs){
    if(!b.wp||b.dead)continue;
    for(const [back,a] of [[.05,.13],[.10,.08],[.15,.04]]){
      const u=b.fly-back;if(u<=0)continue;
      const ip=jumpPos(b.wp,u);ghost3(g,b.id,ip.q,ip.r,ballHeight(b.id)*Math.sin(Math.PI*u),a);
    }
  }
  bs.sort((A,B)=>{const a=px3(A.q,A.r),b=px3(B.q,B.r);return(a.y-A.z*.3)-(b.y-B.z*.3);});
  for(const b of bs){if(b.dead){if(!b.boomed)ballDead3(g,b.id,b.q,b.r);}else ball3(g,b.id,b.q,b.r,b.z,b.sx,b.sy,1);}
  if(h)for(const e of h.events){
    if(e.t==='boom')boom3(g,e,t);
    else if(e.t==='collide')collide3(g,e,t);
  }

}

function renderActive(){if(S.view==='3d')renderBoard3D();else renderBoard();}
function syncDebugPathBtn(){
  const btn=$('debugPathBtn');if(!btn)return;
  btn.textContent=S.debugPath?'关闭后台路径':'后台查看路径';
  btn.setAttribute('aria-pressed',String(S.debugPath));
  btn.disabled=S.phase!=='answer'||replayMode();
}

function renderForm(){
  const target=LEVELS[S.level].targetOrder;
  $('targetOrder').innerHTML=target.map(id=>`<span class="tag" style="background:${ballColor(id).c}">${ballLabel(id)}</span>`).join(' <span aria-hidden="true">→</span> ');
  const req=LEVELS[S.level].requiredBoomRounds||[];
  const bc=$('boomConstraint');
  if(req.length){bc.hidden=false;bc.textContent=`第 ${req.join('、')} 回合炸球。`;}
  else{bc.hidden=true;bc.textContent='';}
  $('answerForm').innerHTML=S.answers.map((ball,id)=>{
    const color=ballColor(id);
    const label=ball?`(${ball.q}, ${ball.r}) · ${DNAME[ball.dir]}`:'未放置';
    return `<div class="row"><button data-pick="${id}" aria-pressed="${S.pick===id}" ${S.phase!=='answer'||S.pending?'disabled':''}>
      <span class="tag" style="background:${color.c}">${ballLabel(id)}</span> ${label}</button>
      <span>每回合 ${SPEED[color.n]} 格</span></div>`;
  }).join('');
  $('placementHint').textContent=replayMode()?'逐回合检验中：用「上一回合 / 下一回合」或自动播放查看路径；回到初始布局后可继续布置。'
    :S.phase!=='answer'?'':S.pending?'选择棋盘上小球周围的箭头。':S.pick!==null?`点击棋盘放置${ballLabel(S.pick)}球。`:'选择一颗球开始放置，已放置的球也可以重新设置。';
}

function simulatePlacement(){
  S.sim=simulate({...LEVELS[S.level],balls:S.answers.filter(Boolean)});
}

function chooseDirection(dir){
  if(!S.pending)return;
  const {id,q,r}=S.pending;
  const color=ballColor(id).n;
  S.undo.push({id,previous:S.answers[id]});
  S.answers[id]={id,q,r,dir,color,speed:SPEED[color]};
  S.pending=null;S.pick=null;
  simulatePlacement();
  render();
  $('answerForm').querySelector(`[data-pick="${id}"]`)?.focus();
}

function undoPlacement(){
  if(S.phase!=='answer')return;
  if(S.inspect){S.inspect=false;S.round=0;}
  if(S.pending){
    S.pending=null;
  }else{
    const last=S.undo.pop();
    if(!last)return;
    S.answers[last.id]=last.previous;
    S.pick=null;
    simulatePlacement();
  }
  render();
}

function renderLog(){
  if(!replayMode()||S.round===0){$('log').innerHTML='<div>尚未开始推演。放好全部糖球后，可用「下一回合」逐回合检验路径。</div>';return;}
  const ev=S.sim.history[S.round-1].events;
  const txt=ev.map(e=>{
    if(e.t==='wall')return `R${S.round} ${ballLabel(e.ball)}从${EDGE_CN[e.inEdge]}飞来 → ${DNAME[e.to]}（${e.path.split('/')[0]}路径）`;
    if(e.t==='hit')return `R${S.round} ${ballLabel(e.ball)}踩(${e.q},${e.r}) 裂痕${e.hits}`;
    if(e.t==='break')return `R${S.round} (${e.q},${e.r}) 碎裂成洞`;
    if(e.t==='fall')return e.reason==='total'
      ? `R${S.round} ${ballLabel(e.ball)}踩(${e.q},${e.r}) 累计${e.hits}次 → 本回合同时掉落`
      : `R${S.round} ${ballLabel(e.ball)}落入(${e.q},${e.r}) 出局`;
    if(e.t==='collide')return e.same
      ? `R${S.round} ${e.balls.map(i=>ballLabel(i)).join('+')}同向并行 → 不改向，地格受两次撞击`
      : `R${S.round} ${e.balls.map(i=>ballLabel(i)).join('+')}异向相撞 → 交换方向，地格受两次撞击`;
    if(e.t==='boom')return `R${S.round} ${e.balls.map(i=>ballLabel(i)).join('+')}在落点(${e.q},${e.r})${e.reason==='wall'?'带墙格撞墙':'三球及以上同落点'} → 当回合爆炸消失，地格不受撞击`;
  });
  $('log').innerHTML=txt.map(t=>'<div>'+t+'</div>').join('');
  $('log').scrollTop=$('log').scrollHeight;
}

function renderLegend(){
  if(S.phase==='answer'&&!replayMode()){
    $('legend').textContent=S.debugPath
      ?'后台查看已开启：虚线是当前布置的联合轨迹，格内 ×数字为累计敲击次数（含开局已有裂痕）。再次点击「关闭后台路径」可还原。'
      :'已放置的球只显示初始方向，不显示弹跳路径。放好球后可逐回合检验；需要检查布置时可点「后台查看路径」。';
    return;
  }
  const bh=LEVELS[S.level].hits||HITS;
  $('legend').textContent=`1–${bh-1} 次撞击显示裂痕，第 ${bh} 次成洞，第 ${bh+1} 次掉落（两球同格一次给 2 次撞击，累计到 ${bh+1} 次则两球同回合一起掉）。球球相撞＝落点同格：两球同向不改向、异向交换，各撞地格一次；三球及以上同格落点 → 当回合整组爆。球墙相撞＝落点落在带边墙的格子且小球方向被边墙阻挡（路径中途撞墙不算）：单球改向、两球及以上同格 → 当回合整组爆；小球方向不被边墙阻挡按球球相撞处理。`;
}
function render(){
  syncDebugPathBtn();renderActive();renderForm();renderLog();renderLegend();
  $('phase').textContent=S.phase==='answer'?(replayMode()?'布置预览':'放置'):({replay:S.verifying?'验证中':'回放',done:'验证完成'})[S.phase];
  $('roundInfo').textContent=!replayMode()?`已放置 ${S.answers.filter(Boolean).length} / ${S.answers.length}`:`回合 ${S.round} / ${S.sim.round}`;
  const stepable=canStep();
  $('editBtn').disabled=!stepable||S.verifying;
  $('prevBtn').disabled=!stepable||S.round<=0||S.playing;
  $('nextBtn').disabled=!stepable||S.round>=S.sim.round||S.playing;
  $('playBtn').disabled=!stepable||S.verifying;
  $('submitBtn').disabled=S.phase!=='answer'||!!S.pending||S.answers.some(b=>!b);
  $('cancelVerifyBtn').hidden=!S.verifying;
  renderDropProgress(S.phase==='done'?S.sim.round:Math.max(0,S.round-(S.anim?.landed?0:1)));
  $('resetAnswerBtn').disabled=S.phase!=='answer'||(S.pick===null&&!S.answers.some(Boolean));
  $('undoAnswerBtn').disabled=S.phase!=='answer'||(!S.pending&&!S.undo.length);
}

// ===== 音效：Web Audio 合成，柔和钟琴音色，无外部资源 =====
let audioCtx=null,soundOn=true;
function ensureAudio(){
  try{
    if(!audioCtx)audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    if(audioCtx.state==='suspended')audioCtx.resume();
    return audioCtx;
  }catch(e){return null;}
}
// 钟琴：基频 + 两个轻微泛音，快速衰减，避免锯齿波/方波的刺耳感
function chime(freq,dur,vol,delay){
  const ctx=ensureAudio();if(!ctx)return;
  const t=ctx.currentTime+(delay||0),g=ctx.createGain();
  g.gain.setValueAtTime(.0001,t);
  g.gain.exponentialRampToValueAtTime(vol||.025,t+.008);
  g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  g.connect(ctx.destination);
  [[1,1],[2.01,.22],[3.02,.08]].forEach(([mul,amp])=>{
    const o=ctx.createOscillator(),pg=ctx.createGain();
    o.type='sine';o.frequency.setValueAtTime(freq*mul,t);
    pg.gain.value=amp;o.connect(pg);pg.connect(g);
    o.start(t);o.stop(t+dur+.02);
  });
}
// 掉落：柔和下滑音
function glide(from,to,dur,vol,delay){
  const ctx=ensureAudio();if(!ctx)return;
  const t=ctx.currentTime+(delay||0),o=ctx.createOscillator(),g=ctx.createGain();
  o.type='sine';o.frequency.setValueAtTime(from,t);
  o.frequency.exponentialRampToValueAtTime(to,t+dur);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol||.025,t+.02);
  g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+dur+.02);
}
const PENTA=[523.25,587.33,659.25,783.99,880,1046.5]; // C5 D5 E5 G5 A5 C6
function playSfx(kind,e,delay){
  if(!soundOn)return;
  switch(kind){
    case 'wall':    chime(392,.09,.012,delay); break;                       // 轻"嗒"
    case 'hit':     chime(PENTA[Math.min(Math.max(e.hits-1,0),5)],.17,.020,delay); break;
    case 'break':   chime(196,.32,.028,delay);chime(293.66,.28,.016,delay+.03); break;
    case 'fall':    glide(440,196,.34,.028,delay); break;
    case 'collide': chime(659.25,.15,.018,delay);chime(783.99,.15,.015,delay+.035); break;
    case 'boom':    chime(146.83,.42,.032,delay);chime(220,.3,.020,delay+.02); break;
  }
}
// 手动翻回合（无动画）：一次性播放，轻微错开
function sfxBurst(events){
  if(!soundOn||!events)return;
  let d=0;
  for(const e of events){
    playSfx(e.t,e,d);
    d+=e.t==='wall'?.05:.07;
  }
}
// 自动播放：把每个事件映射到动画时间轴。撞墙在球走到墙格那一刻响，
// 落点类事件在回合末球真正落地时才响，不再在回合开头一股脑播完。
function waypointTime(points,index,weighted){
  if(!weighted)return index/Math.max(1,points.length-1);
  const lengths=points.slice(1).map(([q,r],i)=>Math.max(1,Math.hypot(q-points[i][0],r-points[i][1])));
  return lengths.slice(0,index).reduce((a,b)=>a+b,0)/lengths.reduce((a,b)=>a+b,0);
}

function buildSfxQueue(h){
  const is3d=S.view==='3d';
  return h.events.map(e=>{
    let at;
    if(e.t==='wall')at=waypointTime(h.paths[e.ball].waypoints,e.waypoint,is3d)*(is3d?LAND:1);
    else if(e.at!==undefined)at=is3d?Math.min(e.at,LAND):e.at; // 相撞/爆炸在结算点响，不堆到回合末
    else at=is3d?LAND:1;
    return{at,kind:e.t,ev:e};
  }).sort((a,b)=>a.at-b.at);
}

// ===== 动画控制 =====
function maxSteps(h){
  let n=0;for(const bid in h.paths)n=Math.max(n,h.paths[bid].cells.length-1);return n;
}
function stopPlay(){
  if(S.raf)cancelAnimationFrame(S.raf);
  S.raf=null;S.playing=false;S.anim=null;
  $('playBtn').textContent='自动播放';
}
function startRoundAnim(ts){
  const h=S.sim.history[S.round-1];
  const per=+$('speedSel').value;

  S.anim={round:S.round,startTs:ts,duration:Math.max(520,maxSteps(h)*per),t:0,
    sfxQueue:buildSfxQueue(h),sfxIdx:0};
}
function playLoop(ts){
  if(!S.playing)return;
  const cur=S.anim;
  cur.t=Math.min(1,(ts-cur.startTs)/cur.duration);
  renderActive();
  if(S.verifying&&cur.t>=(S.view==='3d'?LAND:1)&&!cur.landed){
    cur.landed=true;
    renderDropProgress(S.round);
    renderBoomProgress(S.round);
  }
  let endDelay=0;
  while(cur.sfxIdx<cur.sfxQueue.length&&cur.sfxQueue[cur.sfxIdx].at<=cur.t){
    const item=cur.sfxQueue[cur.sfxIdx++];
    playSfx(item.kind,item.ev,item.at>=1?endDelay:0);
    if(item.at>=1)endDelay+=.055;
  }
  if(cur.t===1){
    if(S.round>=S.sim.round){
      stopPlay();
      if(S.verifying)finishVerification();
      render();
      return;
    }
    S.round++;
    startRoundAnim(ts);
    renderLog();
    $('roundInfo').textContent=`回合 ${S.round} / ${S.sim.round}`;
  }
  S.raf=requestAnimationFrame(playLoop);
}
function setLevel(i){
  stopPlay();
  S.level=i;S.phase='answer';S.round=0;S.verifying=false;S.inspect=false;S.debugPath=false;
  const ballCount=LEVELS[i].ballColors?.length??LEVELS[i].targetOrder.length;
  S.answers=Array(ballCount).fill(null);S.undo=[];S.pick=null;S.pending=null;
  simulatePlacement();
  $('dropProgress').hidden=true;$('boomProgress').hidden=true;
  $('resultCard').style.display='none';
  setView('2d');
  render();
}

function submit(){
  if(S.phase!=='answer'||S.pending||S.answers.some(b=>!b))return;
  $('resultCard').style.display='none';
  S.verifying=true;
  S.inspect=false;
  S.round=0;
  renderDropProgress(0);renderBoomProgress(0);
  startPlayback(false);
}

function renderDropProgress(completedRound=0){
  const line=$('dropProgress');
  line.hidden=!S.verifying&&S.phase!=='done';
  if(line.hidden)return;
  const groups=[];
  for(const b of S.sim.order){
    if(b.fallRound===null||b.fallRound>completedRound)break;
    const last=groups.at(-1);
    if(last?.round===b.fallRound)last.labels.push(ballLabel(b.id));
    else groups.push({round:b.fallRound,labels:[ballLabel(b.id)]});
  }
  const order=groups.map(({labels})=>labels.length>1?labels.join('、')+'（并列）':labels[0]).join(' → ')||'暂无';
  const caption='已落球顺序  '+order;
  if(line.textContent!==caption)line.textContent=caption;
}
function renderBoomProgress(completedRound=0){
  const line=$('boomProgress');if(!line)return;
  line.hidden=!S.verifying&&S.phase!=='done';
  if(line.hidden)return;
  const groups=[];
  for(let i=0;i<completedRound&&i<S.sim.history.length;i++){
    for(const e of S.sim.history[i].events){
      if(e.t!=='boom')continue;
      const names=e.balls.map(id=>ballLabel(id));
      const label=names.join('+');
      const last=groups.at(-1);
      if(last?.round===i+1){last.labels.push(label);}
      else groups.push({round:i+1,labels:[label]});
    }
  }
  const caption=groups.length
    ?`已炸球回合  ${groups.map(g=>`${g.labels.join('+')}  第 ${g.round} 回合`).join(' → ')}`
    :'已炸球回合  暂无';
  if(line.textContent!==caption)line.textContent=caption;
}
function finishVerification(){
  S.verifying=false;S.phase='done';
  const target=LEVELS[S.level].targetOrder;
  const req=LEVELS[S.level].requiredBoomRounds||[];
  const fallen=S.sim.order.filter(b=>b.fallRound!==null);
  const boomedBalls=S.sim.balls.filter(b=>b.boomRound!==null);
  const boomed=boomedBalls.map(b=>ballLabel(b.id)+'球');
  const boomRounds=[...new Set(boomedBalls.map(b=>b.boomRound))].sort((a,b)=>a-b);
  const remaining=S.sim.balls.filter(b=>b.alive).map(b=>ballLabel(b.id)+'球');
  const orderOk=fallen.length===target.length&&fallen.every((b,i)=>b.id===target[i]&&(!i||b.fallRound>fallen[i-1].fallRound));
  const boomOk=!req.length||JSON.stringify(boomRounds)===JSON.stringify(req);
  const clearOk=remaining.length===0;
  const correct=orderOk&&boomOk&&clearOk;
  const boomFail=`炸球回合不符：要求第 ${req.join('、')} 回合，实际第 ${boomRounds.join('、')||'无'} 回合`;
  const verdict=correct?'作答成功':!orderOk?'未达到目标顺序':!boomOk?boomFail:'仍有小球未消掉';
  const groups=[];
  for(const b of fallen){
    const last=groups.at(-1);
    const label=`${ballLabel(b.id)}球`;
    if(last?.round===b.fallRound)last.labels.push(label);
    else groups.push({round:b.fallRound,labels:[label]});
  }
  const actual=groups.map(({round,labels})=>`${labels.join('、')}（第 ${round} 回合）`).join(' → ')||'无';
  $('result').innerHTML=`<strong class="${correct?'ok':'bad'}">${verdict}</strong>
    <p>实际掉落顺序　${actual}</p>
    ${req.length?`<p>指定炸球回合　第 ${req.join('、')} 回合　／　实际　第 ${boomRounds.join('、')||'无'} 回合</p>`:''}
    ${boomed.length?`<p>相撞／撞墙爆炸消失　${boomed.join('、')}</p>`:''}
    ${remaining.length?`<p>到达回合上限时仍未落洞　${remaining.join('、')}</p>`:''}`;
  $('resultCard').style.display='block';
  renderDropProgress(S.sim.round);renderBoomProgress(S.sim.round);
}

// ===== 规则弹窗（图文并茂） =====
const PC={粉:'#d4537e',红:'#d8483f',黄:'#e0a02c',蓝:'#2f7fd0',橙:'#d85a30',紫:'#7f77dd',绿:'#4f9e57'};
function ruleHex(cx,cy,opt){
  opt=opt||{};const R=opt.r||30,pts=[];
  for(let i=0;i<6;i++){const a=(-90+i*60)*Math.PI/180;pts.push((cx+R*Math.cos(a)).toFixed(1)+','+(cy+R*Math.sin(a)).toFixed(1));}
  // 与游戏画面共用同一套裂纹与底色；成洞后不再画裂纹（第 3 次撞击直接变洞）
  const h=opt.hole?0:(opt.hits||0);
  const fill=opt.hole?'#3a3936':(h===1?'#f7ecd4':h>=2?'#eac48c':(opt.fill||'#f2f0ea'));
  let s=`<polygon points="${pts.join(' ')}" fill="${fill}" stroke="#c9c7bf" stroke-width="1.4"/>`;
  if(opt.hole){
    const ir=R*.72,ipts=[];
    for(let i=0;i<6;i++){const a=(-90+i*60)*Math.PI/180;ipts.push((cx+ir*Math.cos(a)).toFixed(1)+','+(cy+ir*Math.sin(a)).toFixed(1));}
    s+=`<polygon points="${ipts.join(' ')}" fill="#262523" stroke="#6a6154" stroke-width=".8"/>`;
    s+=`<circle cx="${(cx-R*.3).toFixed(1)}" cy="${(cy-R*.22).toFixed(1)}" r="1.8" fill="#6a6154" opacity=".8"/>`;
    s+=`<circle cx="${(cx+R*.34).toFixed(1)}" cy="${(cy+R*.14).toFixed(1)}" r="1.4" fill="#6a6154" opacity=".8"/>`;
  }else if(h>0){
    s+=crackArt(opt.q||0,opt.seedR||0,h,cx,cy,R);
  }
  return s;
}
const RV=32,RVX={},RVY={};
['A','B','C','D','E','F'].forEach((n,i)=>{const a=(90+i*60)*Math.PI/180;RVX[n]=RV*Math.cos(a);RVY[n]=RV*Math.sin(a);});
const REDGE={AB:['A','B'],BC:['B','C'],CD:['C','D'],DE:['D','E'],EF:['E','F'],FA:['F','A']};
function remid(e){if(e==='AF')e='FA';const p=REDGE[e];return{x:(RVX[p[0]]+RVX[p[1]])/2,y:(RVY[p[0]]+RVY[p[1]])/2};}
function rarrow(x1,y1,x2,y2,color,w){
  w=w||2.6;const ang=Math.atan2(y2-y1,x2-x1),L=8;
  const ax=x2+L*Math.cos(ang+Math.PI-0.48),ay=y2+L*Math.sin(ang+Math.PI-0.48);
  const bx=x2+L*Math.cos(ang+Math.PI+0.48),by=y2+L*Math.sin(ang+Math.PI+0.48);
  return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/><polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${ax.toFixed(1)},${ay.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}" fill="${color}"/>`;
}
function rpath(fromE,toE,color,off,offOut){
  const a=remid(fromE),b=remid(toE);
  // 同一条边上有两条路径时，沿边方向分别错开入端和出端，避免四个箭头重叠成两三个
  const dirOf=e=>{if(e==='AF')e='FA';const p=REDGE[e],ex=RVX[p[1]]-RVX[p[0]],ey=RVY[p[1]]-RVY[p[0]],L=Math.hypot(ex,ey)||1;return[ex/L,ey/L];};
  const [ix,iy]=dirOf(fromE),[ox0,oy0]=dirOf(toE);
  const si=off||0,so=offOut||0;
  const sx=a.x*1.75+ix*si,sy=a.y*1.75+iy*si,mx=a.x*.22+ix*si*.35,my=a.y*.22+iy*si*.35;
  const nx=b.x*.22+ox0*so*.35,ny=b.y*.22+oy0*so*.35,ex2=b.x*1.75+ox0*so,ey2=b.y*1.75+oy0*so;
  let s=rarrow(sx,sy,mx,my,color);
  s+=`<line x1="${mx.toFixed(1)}" y1="${my.toFixed(1)}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="${color}" stroke-width="2" opacity=".7"/>`;
  s+=rarrow(nx,ny,ex2,ey2,color);
  return s;
}
function wallFig(walls,paths,label){
  let s='<svg viewBox="-66 -66 132 134" width="150" height="152">';
  s+=ruleHex(0,0,{r:RV});
  for(const w of walls){const p=REDGE[w];s+=`<line x1="${RVX[p[0]]}" y1="${RVY[p[0]]}" x2="${RVX[p[1]]}" y2="${RVY[p[1]]}" stroke="#825236" stroke-width="5" stroke-linecap="round" opacity=".85"/>`;}
  for(const p of paths)s+=rpath(p.from,p.to,p.color,p.off);
  if(label)s+=`<text x="0" y="61" text-anchor="middle" font-size="11" fill="#6b6a65">${label}</text>`;
  return s+'</svg>';
}
function collideFig(in1,out1,in2,out2,label,o1,oo1,o2,oo2){
  let s='<svg viewBox="-72 -66 144 134" width="160" height="150">';
  s+=ruleHex(0,0,{r:RV})+rpath(in1,out1,'#2f7fd0',o1,oo1)+rpath(in2,out2,'#d8483f',o2,oo2);
  s+=`<text x="0" y="61" text-anchor="middle" font-size="11" fill="#6b6a65">${label}</text>`;
  return s+'</svg>';
}
function boomFig(count,label){
  let s='<svg viewBox="-72 -66 144 134" width="160" height="150">';
  s+=ruleHex(0,0,{r:RV});
  const cols=[PC.蓝,PC.红,PC.黄];
  for(let i=0;i<count;i++){
    const a=(-90+i*120)*Math.PI/180;
    s+=`<circle cx="${(RV*.5*Math.cos(a)).toFixed(1)}" cy="${(RV*.5*Math.sin(a)).toFixed(1)}" r="8" fill="${cols[i]}" stroke="#fff" stroke-width="2"/>`;
  }
  for(let i=0;i<10;i++){
    const a=i*36*Math.PI/180;
    s+=`<line x1="${(RV*.70*Math.cos(a)).toFixed(1)}" y1="${(RV*.70*Math.sin(a)).toFixed(1)}" x2="${(RV*1.12*Math.cos(a)).toFixed(1)}" y2="${(RV*1.12*Math.sin(a)).toFixed(1)}" stroke="#d85a30" stroke-width="2.4" stroke-linecap="round"/>`;
  }
  s+=`<text x="0" y="61" text-anchor="middle" font-size="11" fill="#6b6a65">${label}</text>`;
  return s+'</svg>';
}
// 同格撞墙爆炸图例：棕色墙 + 两球从同格撞上墙 + 爆炸（爆炸射线仍用橙色）
function wallBoomFig(label){
  let s='<svg viewBox="-72 -66 144 134" width="160" height="150">';
  s+=ruleHex(0,0,{r:RV});
  for(const w of ['EF','DE']){const p=REDGE[w];s+=`<line x1="${RVX[p[0]]}" y1="${RVY[p[0]]}" x2="${RVX[p[1]]}" y2="${RVY[p[1]]}" stroke="#825236" stroke-width="5" stroke-linecap="round" opacity=".9"/>`;}
  s+=`<circle cx="-6" cy="6" r="7" fill="${PC.蓝}" stroke="#fff" stroke-width="2"/><circle cx="4" cy="9" r="7" fill="${PC.红}" stroke="#fff" stroke-width="2"/>`;
  for(let i=0;i<10;i++){
    const a=i*36*Math.PI/180;
    s+=`<line x1="${(RV*.55*Math.cos(a)).toFixed(1)}" y1="${(RV*.55*Math.sin(a)).toFixed(1)}" x2="${(RV*1.12*Math.cos(a)).toFixed(1)}" y2="${(RV*1.12*Math.sin(a)).toFixed(1)}" stroke="#d85a30" stroke-width="2.4" stroke-linecap="round"/>`;
  }
  if(label)s+=`<text x="0" y="61" text-anchor="middle" font-size="11" fill="#6b6a65">${label}</text>`;
  return s+'</svg>';
}
function speedFig(){
  const R=19,gap=38,N=7,startX=70,rows=[
    {n:'蓝',c:'#2f7fd0',step:1,d:'每格一跳'},
    {n:'绿',c:'#4f9e57',step:1,d:'每格一跳'},
    {n:'红',c:'#d8483f',step:2,d:'空一格跳'},
    {n:'紫',c:'#7f77dd',step:2,d:'空一格跳'},
    {n:'黄',c:'#e0a02c',step:3,d:'空两格跳'}
  ];
  let s=`<svg viewBox="0 0 ${startX+N*gap+96} 338" width="100%" height="338">`;
  rows.forEach((row,ri)=>{
    const y=30+ri*66;
    s+=`<text x="4" y="${y+4}" font-size="12" font-weight="600" fill="#2c2c2a">${row.n}</text>`;
    for(let k=0;k<N;k++){
      const cx=startX+k*gap;s+=ruleHex(cx,y,{r:R});
      if(k%row.step===0){
        s+=`<circle cx="${cx}" cy="${y}" r="10" fill="${row.c}" stroke="#fff" stroke-width="2.4"/>`;
        s+=`<text x="${cx}" y="${y+3}" text-anchor="middle" font-size="9" fill="#fff">${k+1}</text>`;
      }else{
        s+=`<circle cx="${cx}" cy="${y}" r="9" fill="none" stroke="${row.c}" stroke-width="1.4" stroke-dasharray="3 2" opacity=".6"/>`;
        s+=`<text x="${cx}" y="${y+3}" text-anchor="middle" font-size="8" fill="${row.c}">跳过</text>`;
      }
    }
    s+=`<text x="${startX+N*gap+4}" y="${y+4}" font-size="12" fill="#6b6a65">${row.d}</text>`;
  });
  return s+'</svg>';
}
function crackFig(hits){
  // 与游戏一致：前 hits-1 次显示裂痕，第 hits 次直接碎裂成洞（深色无裂纹）
  hits=hits||4;
  const steps=[{h:0,t:'完整'}];
  for(let i=1;i<hits;i++)steps.push({h:i,t:i+' 次'});
  // 基本规则图只画到"第 hits+1 次掉落"；"两球同格 2+2 同掉"是特殊情况，另设独立说明区
  steps.push({hole:1,t:hits+' 次→洞'},{hole:1,t:'第'+(hits+1)+'次→掉'});
  let s=`<svg viewBox="0 0 ${steps.length*94+20} 150" width="100%" height="150">`;
  steps.forEach((st,i)=>{
    const cx=48+i*94;
    s+=ruleHex(cx,52,{r:26,hits:st.h,hole:st.hole,q:i,seedR:0});
    s+=`<text x="${cx}" y="106" text-anchor="middle" font-size="11" fill="#6b6a65">${st.t}</text>`;
    if(i<steps.length-1)s+=`<text x="${cx+47}" y="57" text-anchor="middle" font-size="15" fill="#a5a39c">→</text>`;
  });
  s+=`<circle cx="${48+(steps.length-1)*94}" cy="22" r="9" fill="#4f9e57" class="rbouncer"/>`;
  return s+'</svg>';
}
// 特殊情况：地格已 2 次（深咖），两球同格再砸 +2，累计 4 次 → 两球当回合同掉。
// 独立成图，不放进基本碎裂流程，避免把"第 4 次掉落"和"2+2 同掉"混成一条基本规则。
function specialDropFig(){
  let s='<svg viewBox="0 0 420 150" width="100%" height="150">';
  const cap=(x,t)=>`<text x="${x}" y="116" text-anchor="middle" font-size="11" fill="#6b6a65">${t}</text>`;
  const arr=x=>`<text x="${x}" y="60" text-anchor="middle" font-size="15" fill="#a5a39c">→</text>`;
  s+=ruleHex(56,54,{r:26,hits:2,q:0,seedR:1})+cap(56,'地格已 2 次（深咖）')+arr(111);
  s+=ruleHex(196,54,{r:26,hits:2,q:1,seedR:2});
  s+=`<circle cx="187" cy="45" r="7" fill="${PC.蓝}" stroke="#fff" stroke-width="2"/><circle cx="205" cy="57" r="7" fill="${PC.红}" stroke="#fff" stroke-width="2"/>`;
  s+=cap(196,'两球同格 +2 次')+arr(251);
  s+=ruleHex(336,54,{r:26,hole:1});
  s+=`<circle cx="328" cy="24" r="7" fill="${PC.蓝}" stroke="#fff" stroke-width="2"/><circle cx="345" cy="24" r="7" fill="${PC.红}" stroke="#fff" stroke-width="2"/>`;
  s+=cap(336,'累计 4 次 → 两球同回合掉');
  return s+'</svg>';
}
// f 例外配图：两球落到带墙格（右上 DE + 右侧 EF），但小球方向都不被边墙阻挡，撞墙判定失败，退回球碰球处理。
// kind='same'：同侧同向 → 平行通过、都不改向（按同向处理）；
// kind='oppo'：对侧反向 → 一进一出成对、各自原路弹回（按异向处理，不做交叉穿身）。
function fCaseFig(kind,label){
  let s='<svg viewBox="-66 -66 132 134" width="150" height="152">';
  s+=ruleHex(0,0,{r:RV});
  for(const w of ['DE','EF']){const p=REDGE[w];s+=`<line x1="${RVX[p[0]]}" y1="${RVY[p[0]]}" x2="${RVX[p[1]]}" y2="${RVY[p[1]]}" stroke="#825236" stroke-width="5" stroke-linecap="round" opacity=".9"/>`;}
  if(kind==='same'){
    s+=rpath('CD','FA','#2f7fd0',-7,7)+rpath('CD','FA','#d8483f',7,-7);
  }else{
    s+=rpath('CD','CD','#2f7fd0',-7,7)+rpath('FA','FA','#d8483f',-7,7);
  }
  if(label)s+=`<text x="0" y="61" text-anchor="middle" font-size="11" fill="#6b6a65">${label}</text>`;
  return s+'</svg>';
}
function figRow(cards){
  return '<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">'+cards.map(c=>`<div style="flex:1;min-width:180px;background:#fbfaf7;border:1px solid var(--line);border-radius:10px;padding:8px;text-align:center"><div>${c.svg}</div><div style="font-size:12px;color:var(--mut);padding:4px 2px 2px">${c.cap}</div></div>`).join('')+'</div>';
}
function renderRules(){
  let h='';
  // 一套编号：①~⑤；所有"相撞/撞墙"判定合并进④一张表，配图按表分组
  h+=`<section class="rsec"><h3>① 玩法</h3>
  <p class="lead">按题目给出的顺序，让糖球依次落洞。同回合落洞视为并列。</p>
  <div class="steps">
    <div class="step"><b>选球</b><span>从右侧选一颗糖球</span></div>
    <div class="step"><b>放置</b><span>点格子，再点球周围的方向箭头</span></div>
    <div class="step"><b>推理</b><span>在脑中推出每一颗糖球的跃动路径</span></div>
    <div class="step"><b>验证</b><span>全部放好后提交验证，按指定顺序落洞即成功</span></div>
  </div></section>`;
  h+=`<section class="rsec"><h3>② 五种球的速度</h3>
  <div class="rfig">${speedFig()}</div></section>`;
  const bh=LEVELS[S.level].hits||HITS;
  h+=`<section class="rsec"><h3>③ 地格怎么裂、怎么掉</h3>
  <p class="lead">每格饼干累计被砸：<b>1–${bh-1} 次</b>只出现裂痕（第 2 次呈深咖色），<b>第 ${bh} 次碎裂成洞</b>。砸成洞的那颗球不掉，下一颗落到洞上才出局（第 ${bh+1} 次）。</p>
  <div class="rfig">${crackFig(bh)}</div>
  <div class="rcallout">特殊情况：若一地格已受 2 次撞击呈深咖色，同一回合两球同时在该格相撞，即该地格累计 4 次撞击——<b>两球当回合在该格同时掉落</b>。</div>
  <div class="rfig">${specialDropFig()}</div></section>`;
  h+=`<section class="rsec"><h3>④ 单球撞墙怎么拐弯：七种情形</h3>
  <p class="lead">棕色主线代表墙。小球路径经过有墙地格且方向被墙阻挡即会拐弯改向。<b>小球方向被边墙阻挡怎么判：</b>沿小球前进方向<b>再走一格</b>，走出棋盘＝被阻挡，还在棋盘内＝不被阻挡（情形五方向未被阻挡，所以不拐）。</p>
  ${figRow([
    {svg:wallFig(['EF','DE','CD'],[{from:'AB',to:'AF',color:PC.蓝,off:-6}],'情形一'),cap:'蓝球、红球 → 右拐弹开（蓝路径）'},
    {svg:wallFig(['EF','DE','CD'],[{from:'AB',to:'BC',color:PC.橙,off:6}],'情形二'),cap:'绿球、黄球、紫球 → 左拐弹开（橙路径）'},
    {svg:wallFig(['EF','DE','CD'],[{from:'AF',to:'AB',color:PC.黄}],'情形三'),cap:'所有球 → 左拐弹开（黄路径）'},
    {svg:wallFig(['EF','DE','CD'],[{from:'BC',to:'AB',color:PC.粉}],'情形四'),cap:'所有球 → 右拐弹开（粉路径）'},
    {svg:wallFig(['EF','DE'],[{from:'AF',to:'CD',color:'#888780'}],'情形五'),cap:'所有球 → 不拐原向（灰路径）'},
    {svg:wallFig(['EF','DE'],[{from:'BC',to:'AB',color:PC.紫}],'情形六'),cap:'所有球 → 右拐弹开（紫路径）'},
    {svg:wallFig(['EF','DE'],[{from:'AB',to:'BC',color:PC.绿}],'情形七'),cap:'所有球 → 左拐弹开（绿路径）'}
  ])}</section>`;
  h+=`<section class="rsec"><h3>⑤ 多球相撞与撞墙：八种情形</h3>
  <div class="rcallout"><b>大前提：</b>同一回合两球<b>落到同一格</b>才算相遇。由于各球步长不同，跳跃高度也不同，飞行途中哪怕同时飞过同一条墙格，只要<b>最终落点不同</b>，就各走各的——两球不相撞。</div>
  <table class="rtable"><thead><tr><th>同一回合同格的落点</th><th>结果</th></tr></thead><tbody>
    <tr><td>球落在不同格</td><td>各走各的，互不影响</td></tr>
    <tr><td><b>情形一~四 · 两球</b>落到同一<b>无墙</b>地格</td><td>同向平行通过、对向各自原路弹回、相邻/隔边交换方向，地格受 2 次撞击</td></tr>
    <tr><td><b>情形五 · 两球</b>落到同一<b>有墙</b>地格、方向被墙阻挡</td><td>两球当回合爆炸，地格不受撞击</td></tr>
    <tr><td><b>情形六~七 · 两球</b>落到同一有墙地格、方向不被边墙阻挡</td><td>同向平行通过、对向各自原路弹回，地格受 2 次撞击</td></tr>
    <tr><td><b>情形八 · 多球</b>落到同一地格（无论地格是否有边墙）</td><td>多球当回合爆炸，地格不受撞击</td></tr>
  </tbody></table>
  <p class="lead" style="margin-top:10px"><b>情形一~四 · 两球同一回合内落到同一无墙地格</b></p>
  ${figRow([
    {svg:collideFig('AB','DE','AB','DE','情形一',-7,7,7,-7),cap:'同向 → 两球平行通过，地格受 2 次撞击'},
    {svg:collideFig('AB','AB','DE','DE','情形二',-6,6,-6,6),cap:'对向 → 两球各自原路弹回，地格受 2 次撞击'},
    {svg:collideFig('AB','EF','BC','DE','情形三',-5,-3,5,3),cap:'相邻 → 两球交换方向，地格受 2 次撞击'},
    {svg:collideFig('AB','AF','CD','DE','情形四',-5,3,5,-3),cap:'隔边 → 两球交换方向，地格受 2 次撞击'}
  ])}
  <p class="lead" style="margin-top:10px"><b>情形五~七 · 两球同一回合内落到同一有墙地格</b></p>
  ${figRow([
    {svg:wallBoomFig('情形五'),cap:'两球中任意一球方向被墙阻挡、或两球方向均被墙阻挡 → 两球当回合爆炸，地格不受撞击'},
    {svg:fCaseFig('same','情形六'),cap:'两球同向且方向不被边墙阻挡 → 两球平行通过，地格受 2 次撞击'},
    {svg:fCaseFig('oppo','情形七'),cap:'两球对向且方向均不被边墙阻挡 → 两球各自原路弹回，地格受 2 次撞击'}
  ])}
  <p class="lead" style="margin-top:10px"><b>情形八 · 多球同一回合内落到同一地格</b></p>
  ${figRow([{svg:boomFig(3,'情形八'),cap:'三球及三球以上同一回合内落到同一地格，无论地格是否有边墙 → 多球当回合爆炸，地格不受撞击'}])}
  </section>`;
  $('rulesBody').innerHTML=h;
}
$('rulesBtn').onclick=()=>{renderRules();$('rulesModal').hidden=false;};
$('rulesClose').onclick=()=>{$('rulesModal').hidden=true;};
$('rulesModal').addEventListener('click',e=>{if(e.target===$('rulesModal'))$('rulesModal').hidden=true;});

// ===== 参考答案：列出该关一组已验证的可行布置，可一键载入盘面 =====
function renderAnswerModal(){
  const li=S.level,target=LEVELS[li].targetOrder,sol=SOLUTIONS[li];
  $('answerLevelNo').textContent=li+1;
  const rows=sol.map((cell,id)=>{
    const color=ballColor(id);
    const inTarget=target.indexOf(id)>=0;
    const pos=`(${cell[0]}, ${cell[1]}) · 朝${DNAME[cell[2]]}`;
    return `<div class="ans-row"><span class="tag" style="background:${color.c}">${ballLabel(id)}</span>
      <span class="ans-meta">${pos}</span><span class="ans-meta">每回合 ${SPEED[color.n]} 格</span>
      ${inTarget?'<span class="ans-meta" style="color:#0f6e56">需落洞</span>':'<span class="ans-meta" style="color:#a32d2d">需消掉</span>'}</div>`;
  }).join('');
  const orderTags=target.map(id=>`<span class="tag" style="background:${ballColor(id).c}">${ballLabel(id)}</span>`).join(' → ');
  $('answerBody').innerHTML=`
    <div class="ans-note">这是一组<b>已验证可行</b>的布置：按此放置可通过验证。注意自由布置下解并不唯一，其它摆法若能得到同样的掉落顺序也算正确，这里给出的是其中一组。</div>
    <div class="ans-meta" style="margin-bottom:6px">目标掉落顺序：${orderTags}</div>
    ${rows}
    <div style="margin-top:14px;display:flex;gap:8px">
      <button id="loadAnswerBtn" class="primary">把答案载入盘面</button>
      <button id="clearAnswerBtn" class="primary">清空盘面</button>
    </div>`;
  $('loadAnswerBtn').onclick=()=>loadAnswer(false);
  $('clearAnswerBtn').onclick=()=>loadAnswer(true);
}
function loadAnswer(clear){
  const li=S.level,sol=SOLUTIONS[li];
  if(S.phase!=='answer')returnToPlacement();
  S.undo=[];S.pick=null;S.pending=null;
  S.answers=clear?Array(LEVELS[li].ballColors.length).fill(null)
    :sol.map((cell,id)=>{
      const color=ballColor(id).n;
      return{id,q:cell[0],r:cell[1],dir:cell[2],color,speed:SPEED[color]};
    });
  simulatePlacement();render();
  $('answerModal').hidden=true;
}
$('answerBtn').onclick=()=>{renderAnswerModal();$('answerModal').hidden=false;};
$('answerClose').onclick=()=>{$('answerModal').hidden=true;};
$('answerModal').addEventListener('click',e=>{if(e.target===$('answerModal'))$('answerModal').hidden=true;});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('rulesModal').hidden=true;});
renderRules();

// ===== 初始化 =====
const sel=$('levelSel');
LEVELS.forEach((_,i)=>{const o=document.createElement('option');o.value=i;o.textContent='关卡 '+(i+1);sel.appendChild(o);});
sel.onchange=e=>setLevel(+e.target.value);
$('resetBtn').onclick=()=>setLevel(S.level);
$('resetAnswerBtn').onclick=()=>{if(S.phase==='answer')setLevel(S.level);};
$('undoAnswerBtn').onclick=undoPlacement;
function returnToPlacement(){
  stopPlay();S.phase='answer';S.round=0;S.verifying=false;S.inspect=false;
  $('dropProgress').hidden=true;$('boomProgress').hidden=true;
  $('resultCard').style.display='none';render();
}
$('editBtn').onclick=returnToPlacement;
$('cancelVerifyBtn').onclick=returnToPlacement;
// 逐回合翻页：作答阶段进入"布置预览"，不触发提交验证；正式回放阶段保持原行为
function stepRound(delta){
  stopPlay();
  if(!canStep())return;
  if(S.phase==='answer')S.inspect=true;
  const next=S.round+delta;
  if(next<0||next>S.sim.round)return;
  S.round=next;
  if(next===0&&S.phase==='answer')S.inspect=false;
  render();
  if(S.round>0)sfxBurst(S.sim.history[S.round-1].events);
}
$('prevBtn').onclick=()=>stepRound(-1);
$('nextBtn').onclick=()=>stepRound(1);
function startPlayback(inspect){
  if(!canStep())return;
  if(S.round===0||S.round>=S.sim.round)S.round=1;
  if(inspect){S.phase='answer';S.inspect=true;}
  else S.phase='replay';
  S.playing=true;
  startRoundAnim(performance.now());
  $('playBtn').textContent='暂停';
  render();
  S.raf=requestAnimationFrame(playLoop);
}
$('playBtn').onclick=()=>{
  if(S.playing){stopPlay();render();return;}
  startPlayback(S.phase==='answer');
};

$('submitBtn').onclick=submit;
$('soundBtn').onclick=()=>{soundOn=!soundOn;$('soundBtn').textContent=soundOn?'🔊 音效：开':'🔇 音效：关';if(soundOn)ensureAudio();};
$('pathChk').onchange=renderActive;
$('debugPathBtn').onclick=()=>{S.debugPath=!S.debugPath;render();};
function setView(v){
  S.view=v;
  $('view2d').classList.toggle('on',v==='2d');$('view3d').classList.toggle('on',v==='3d');
  $('board').style.display=v==='2d'?'block':'none';
  $('board3d').hidden=v!=='3d';
  $('legend').style.display=v==='2d'?'block':'none';
  $('legend3d').style.display=v==='3d'?'block':'none';
  renderActive();
}
$('view2d').onclick=()=>setView('2d');
$('view3d').onclick=()=>setView('3d');
$('speedSel').onchange=()=>{if(S.playing&&S.anim)startRoundAnim(performance.now());};
$('answerForm').addEventListener('click',e=>{
  const button=e.target.closest('[data-pick]');
  if(!button||S.phase!=='answer'||S.pending)return;
  if(S.inspect){S.inspect=false;S.round=0;}
  S.pick=+button.dataset.pick;render();
  $('answerForm').querySelector(`[data-pick="${S.pick}"]`)?.focus();
});
$('board').addEventListener('click',e=>{
  const direction=e.target.closest('[data-dir]');
  if(direction){chooseDirection(+direction.dataset.dir);return;}
  const tile=e.target.closest('[data-q]');
  if(!tile||S.phase!=='answer'||S.pick===null||S.pending)return;
  const q=+tile.dataset.q,r=+tile.dataset.r;
  if(S.answers.some(b=>b&&b.id!==S.pick&&b.q===q&&b.r===r)){
    $('placementHint').textContent='这一格已经有球，请选择其他格子。';return;
  }
  S.pending={id:S.pick,q,r};render();
  $('board').querySelector('[data-dir]')?.focus();
});
$('board').addEventListener('keydown',e=>{
  const direction=e.target.closest('[data-dir]');
  if(direction&&(e.key==='Enter'||e.key===' ')){e.preventDefault();chooseDirection(+direction.dataset.dir);}
  if(e.key==='Escape'&&S.pending){S.pending=null;render();$('answerForm').querySelector(`[data-pick="${S.pick}"]`)?.focus();}
});

setLevel(0);
