/* ================= ENGINE ================= */
const SAVE_KEY='wq_darkwater_v1';
let S=null;
const UI={party:['edmark','drolf','bren','inara'], tab:'heroes', lastScreen:'title'};

const CARDS={
  move:{name:'이동',sub:'D6 이동',icon:'move'},
  attack:{name:'공격',sub:'무기 공격',icon:'attack'},
  aid:{name:'지원',sub:'D3 회복',icon:'aid'}
};
const VCARDS={
  move:{name:'발버둥',sub:'2칸 이동',icon:'move'},
  attack:{name:'방해',sub:'적 약화',icon:'attack'},
  aid:{name:'엄호',sub:'방어 +1',icon:'aid'}
};
const FACE={
  advance:{k:'전진',t:'가장 가까운 영웅을 향해 이동'},
  advance2:{k:'전진 ×2',t:'두 번 이동'},
  advanceOnslaught:{k:'전진 + 맹공',t:'이동한 뒤 공격'},
  repositionQuick:{k:'재배치 + 속공',t:'먼 영웅에게 붙어 약하게 공격'},
  quick:{k:'속공',t:'치명타 없는 공격'},
  grievous:{k:'치명 일격',t:'모든 명중이 치명타'},
  special:{k:'특수 행동',t:'적 고유 능력'},
  retch:{k:'오염 구토',t:'영웅을 오염시킨다'}
};
const TRACK_FACES={
  1:[{f:'advance'},{f:'advance'},{f:'advance2'},{f:'repositionQuick'},{f:'advanceOnslaught'},{f:'special'}],
  2:[{f:'advance'},{f:'quick'},{f:'repositionQuick'},{f:'advanceOnslaught'},{f:'grievous'},{f:'special'}],
  3:[{f:'special'},{f:'retch'},{f:'advanceOnslaught'},{f:'grievous'},{f:'quick'},{f:'advance2'}]
};
const TRACK_NAME={1:'검은 주사위',2:'붉은 주사위',3:'오염의 조류'};

/* ---------- helpers ---------- */
const rnd=n=>Math.floor(Math.random()*n);
const d6=()=>1+rnd(6);
const d3=()=>1+rnd(3);
const pick=a=>a[rnd(a.length)];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const esc=s=>String(s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
const key=(c,r)=>c+','+r;
const trackOf=round=>((round-1)%3)+1;
function axial(c,r){ return {q:c-((r-(r&1))/2), r}; }
function offsetOf(q,r){ return {c:q+((r-(r&1))/2), r}; }
function hexDist(a,b){
  const A=axial(a.c,a.r), B=axial(b.c,b.r);
  const dq=A.q-B.q, dr=A.r-B.r;
  return (Math.abs(dq)+Math.abs(dr)+Math.abs(dq+dr))/2;
}
const HEX={s:30, cols:9, rows:10, ox:28, oy:26};
function neighbors(c,r){
  const A=axial(c,r);
  const out=[];
  for(const [dq,dr] of [[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,1]]){
    const rr=A.r+dr, qq=A.q+dq;
    const p=offsetOf(qq,rr);
    if(p.c>=0&&p.c<HEX.cols&&p.r>=0&&p.r<HEX.rows) out.push(p);
  }
  return out;
}
function px(c,r){
  const A=axial(c,r);
  return {x:HEX.ox+HEX.s*Math.sqrt(3)*(A.q+A.r/2), y:HEX.oy+HEX.s*1.5*A.r};
}
function hexPoints(cx,cy,s){
  const pts=[];
  for(let i=0;i<6;i++){
    const a=Math.PI/180*(60*i-90);
    pts.push((cx+s*Math.cos(a)).toFixed(1)+','+(cy+s*Math.sin(a)).toFixed(1));
  }
  return pts.join(' ');
}

/* ---------- campaign / save ---------- */
function makeHero(id){
  const def=HEROES.find(h=>h.id===id);
  return {id, def, name:def.name, title:def.title, hp:def.hp, maxhp:def.hp,
    c:0, r:0, energy:0,
    cards:{move:{used:false,inf:false},attack:{used:false,inf:false},aid:{used:false,inf:false}},
    equipUsed:false, ranger:false, fury:0, wisper:null, barrier:null,
    splattered:false, vulnerable:false, guard:0, atkBonus:0, weaken:0,
    reroll:'attack', rerollUsed:false, rewards:[]};
}
function newCampaign(party){
  S={view:'battle', enc:0, round:1, turnIdx:0, phase:'hero', busy:false, pending:null,
     heroes:party.map(makeHero), enemies:[], objects:[], barriers:[], floats:[],
     log:[], over:null, completed:[], objectives:{treasure:0},
     map:[], turnCount:0, seed:Date.now()};
  startEncounter(0);
}
function saveCampaign(){
  try{
    const data={v:1, enc:S.enc, completed:S.completed, party:S.heroes.map(h=>h.id),
      heroes:S.heroes.map(h=>({id:h.id,hp:h.hp,rewards:h.rewards.map(r=>r.id)}))};
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  }catch(e){}
}
function loadCampaign(){
  try{
    const raw=localStorage.getItem(SAVE_KEY);
    if(!raw) return null;
    const d=JSON.parse(raw);
    if(!d||!d.party||!d.party.length) return null;
    return d;
  }catch(e){ return null; }
}
function continueCampaign(){
  const d=loadCampaign(); if(!d) return;
  S={view:'battle', enc:Math.min(d.enc,ENCOUNTERS.length-1), round:1, turnIdx:0, phase:'hero', busy:false, pending:null,
     heroes:d.party.map(makeHero), enemies:[], objects:[], barriers:[], floats:[],
     log:[], over:null, completed:d.completed||[], objectives:{treasure:0}, map:[], turnCount:0, seed:Date.now()};
  S.heroes.forEach(h=>{
    const sv=(d.heroes||[]).find(x=>x.id===h.id);
    if(sv){ h.hp=Math.max(1,Math.min(h.maxhp,sv.hp)); h.rewards=(sv.rewards||[]).map(id=>REWARDS.find(r=>r.id===id)).filter(Boolean).map(r=>({...r})); }
  });
  startEncounter(S.enc);
}

/* ---------- encounter setup ---------- */
function startEncounter(idx){
  const E=ENCOUNTERS[idx];
  S.enc=idx; S.round=1; S.turnIdx=0; S.phase='hero'; S.busy=false; S.pending=null; S.over=null;
  S.map=E.map.map(row=>row.split(''));
  S.enemies=[]; S.objects=[]; S.barriers=[]; S.floats=[]; S.objectives={treasure:0};
  let n=0;
  E.spawns.forEach(sp=>sp.at.forEach(([c,r])=>{
    const d=ENEMIES[sp.type];
    S.enemies.push({uid:'e'+(n++), type:sp.type, c, r, hp:d.hp, maxhp:d.hp, alive:true, atkBonus:0, weaken:0});
  }));
  S.objects=E.objects.map((o,k)=>({id:'o'+k, kind:o.kind, c:o.at[0], r:o.at[1], hp:o.hp||3, maxhp:o.hp||3, alive:true, taken:false}));
  S.heroes.forEach((h,i)=>{
    const p=E.deploy[i]||E.deploy[E.deploy.length-1];
    h.c=p[0]; h.r=p[1];
    h.energy=0; h.guard=0; h.atkBonus=0; h.splattered=false; h.wisper=null; h.barrier=null;
    h.equipUsed=false; h.ranger=false; h.rerollUsed=false; h.weaken=0;
    if(h.hp<=0){ h.hp=1; h.vulnerable=false; }
    h.vulnerable=h.hp<=0;
    h.cards={move:{used:false,inf:false},attack:{used:false,inf:false},aid:{used:false,inf:false}};
    h.reroll = 'attack';
  });
  S.log=[];
  log(`<b>${E.name}</b> — ${E.objective}`);
  saveCampaign();
  render();
}

/* ---------- accessors ---------- */
const activeHero=()=>S.heroes[S.turnIdx]||S.heroes[0];
function heroAt(c,r){ return S.heroes.find(h=>h.c===c&&h.r===r); }
function enemyAt(c,r){ return S.enemies.find(e=>e.alive&&e.c===c&&e.r===r); }
function objectAt(c,r){ return S.objects.find(o=>o.alive&&!o.taken&&o.c===c&&o.r===r); }
function barrierAt(c,r){ return S.barriers.find(b=>b.c===c&&b.r===r); }
function terrainAt(c,r){ if(c<0||r<0||c>=HEX.cols||r>=HEX.rows) return '#'; return S.map[r][c]; }
function passable(c,r,opt={}){
  const t=terrainAt(c,r);
  if(t==='#'||t==='W') return false;
  if(barrierAt(c,r)) return false;
  if(opt.blocked && opt.blocked.has(key(c,r))) return false;
  return true;
}
function log(msg){
  S.log.push(msg);
  if(S.log.length>120) S.log.shift();
  const el=document.getElementById('logline');
  if(el) el.innerHTML=`<span class="ic">◆</span><span>${msg}</span>`;
  const side=document.getElementById('log');
  if(side) side.innerHTML=S.log.slice(-50).map(m=>`<p>${m}</p>`).join('');
  if(side) side.scrollTop=side.scrollHeight;
  const ticker=document.querySelector('#strip-log .tx');
  if(ticker) ticker.innerHTML=msg;
}
function floatAt(c,r,text,cls){
  if(window.FX&&FX.ready()){ FX.text(c,r,text,cls); return; }
  const id='f'+(S.floats.length)+Date.now();
  S.floats.push({id,c,r,text,cls:cls||''});
  setTimeout(()=>{ S.floats=S.floats.filter(f=>f.id!==id); if(S) render(); }, 1000);
}

/* ---------- energy & cards ---------- */
function cardCost(h,which){ return h.cards[which].inf?2:1; }
function expendCard(which){
  const h=activeHero();
  if(S.phase!=='hero'||S.busy||S.over) return;
  if(h.cards[which].used) return;
  h.cards[which].used=true;
  h.energy+=1;
  sfx('tap');
  const btn=document.querySelector(`#actbar [data-expend="${which}"]`);
  if(btn){
    btn.classList.add('tapping');
    const cr=btn.getBoundingClientRect(), ab=document.querySelector('#actbar .energy');
    if(ab){
      const ar=ab.getBoundingClientRect();
      const fly=document.createElement('div');
      fly.className='efly';
      fly.textContent='+1';
      fly.style.left=(cr.left+cr.width/2)+'px';
      fly.style.top=(cr.top+14)+'px';
      document.body.appendChild(fly);
      const dx=ar.left+ar.width-6-(cr.left+cr.width/2), dy=ar.top+ar.height/2-(cr.top+14);
      fly.animate([{transform:'translate(0,0) scale(.8)',opacity:0},{transform:'translate(0,-4px) scale(1.1)',opacity:1,offset:.25},
        {transform:`translate(${dx}px,${dy}px) scale(.5)`,opacity:0}],{duration:420,easing:'cubic-bezier(.3,.8,.3,1)'})
        .onfinish=()=>fly.remove();
    }
    setTimeout(()=>{ if(S) render(); },270);
  }else render();
}
function pay(n){
  const h=activeHero();
  if(h.energy<n) return false;
  h.energy-=n;
  return true;
}
function refreshTurn(h){
  for(const k of ['move','attack','aid']) h.cards[k].used=false;
  h.energy=0; h.equipUsed=false; h.guard=0; h.atkBonus=0; h.ranger=false; h.rerollUsed=false;
}
function startHeroTurn(){
  const h=activeHero();
  refreshTurn(h);
  if(h.vulnerable){ /* flipped cards, still refresh */ }
  log(`<b>${h.name}</b>의 차례`);
}

/* ---------- movement ---------- */
function reachableFrom(h,steps,opt={}){
  const blocked=new Set();
  S.heroes.forEach(o=>{ if(o!==h) blocked.add(key(o.c,o.r)); });
  if(!opt.ignoreEnemies){
    S.enemies.forEach(e=>{ if(!e.alive) return;
      if(opt.passLesser && ENEMIES[e.type].group>=2) return;
      blocked.add(key(e.c,e.r));
    });
  }
  const dist={}; dist[key(h.c,h.r)]=0;
  const q=[[h.c,h.r]];
  const out={};
  while(q.length){
    const [c,r]=q.shift(); const d=dist[key(c,r)];
    if(d>=steps) continue;
    for(const nb of neighbors(c,r)){
      const k=key(nb.c,nb.r);
      if(dist[k]!==undefined||blocked.has(k)) continue;
      const t=terrainAt(nb.c,nb.r);
      if(t==='W'||barrierAt(nb.c,nb.r)) continue;
      if(t==='#'&&!opt.ignoreBlocked) continue;
      dist[k]=d+1;
      const lethal=(t==='^')&&!opt.ignoreHazards;
      const snare=(t==='~')&&!opt.ignoreHazards;
      out[k]={c:nb.c,r:nb.r,d:d+1,lethal,snare};
      if(lethal||snare) continue;
      q.push([nb.c,nb.r]);
    }
  }
  delete out[key(h.c,h.r)];
  return out;
}

async function actMove(sprint){
  const h=activeHero();
  if(!canAct(h)) return;
  if(h.splattered){ toast('오염 상태 — 발버둥으로 먼저 벗어나야 한다'); return; }
  const cost=sprint?2:1;
  if(h.energy<cost){ nudgeEnergy(); return; }
  pay(cost);
  let steps=0;
  if(h.vulnerable && !sprint){
    steps=2;
    log(`${h.name}: 발버둥 — 2헥스`);
  }else if(sprint){
    steps=6;
    await showTray(`<div class="dhead"><div class="k">질주</div><h4>${h.name}</h4></div><div class="dsub">에너지 2 — 주사위 없이 6헥스</div>`,700);
  }else if(h.def.move.fixed){
    steps=h.def.move.fixed;
    log(`${h.name}: 이동 ${steps}`);
  }else{
    let v=d6();
    if(h.id==='bren'&&!h.rerollUsed&&h.reroll==='move'&&v<=2){ h.rerollUsed=true; v=d6(); log('성녀의 인도 — 이동 재굴림'); }
    const mr=await Dice3D.open({
      kicker:'이동 주사위', title:`${h.name} · 이동`,
      sub:`${h.def.title} — 굴린 눈만큼 헥스를 움직인다`,
      values:[v],
      math:ds=>`<span class="hit">${ds[0]}</span> 헥스 이동`,
      note:'흔들기 · 트레이 스와이프 · 버튼, 무엇으로든 던져 보세요'
    });
    v=mr.dice[0];
    steps=v;
  }
  if(h.id==='inara' && S.barriers.some(b=>hexDist(b,h)===1)){ steps+=1; log('흐르는 물의 검 — 이동 +1'); }
  const opt={ignoreHazards: sprint && h.id==='drolf',
             ignoreBlocked: h.ranger,
             passLesser: h.id==='kelthannor'};
  if(h.ranger){ h.ranger=false; log('레인저 키트 — 막힌 헥스 통과'); }
  const reach=reachableFrom(h,steps,opt);
  S.pending={type:'move',reach,steps};
  render();
}

function pathTo(h,c,r,reach){
  const cells=[{c,r}];
  let cur={c,r}, guard=0;
  while(!(cur.c===h.c&&cur.r===h.r) && guard++<30){
    const cell=reach[key(cur.c,cur.r)];
    const d=cell?cell.d:0;
    const nb=neighbors(cur.c,cur.r).find(n=>{
      if(n.c===h.c&&n.r===h.r) return d===1;
      const k2=reach[key(n.c,n.r)];
      return k2&&k2.d===d-1;
    });
    if(!nb) break;
    cur={c:nb.c,r:nb.r};
    cells.unshift(cur);
  }
  return cells;
}

async function moveHero(h,c,r){
  const p=S.pending;
  const cell=p&&p.reach?p.reach[key(c,r)]:null;
  if(!cell) return;
  const path=pathTo(h,c,r,p.reach);
  S.pending=null;
  S.anim=true;
  render();
  try{
    if(path.length>1){
      await FX.moveTok('h',S.heroes.indexOf(h),path,Math.max(70,Math.min(115,Math.round(620/path.length))));
    }
    if(cell.lethal) hurtHero(h,1,'치명 헥스');
    h.c=c; h.r=r;
    collectAt(h);
  } finally { S.anim=false; }
  render();
  checkObjectives();
}
function collectAt(h){
  const o=objectAt(h.c,h.r);
  if(o&&o.kind==='treasure'){
    o.taken=true; o.alive=false;
    S.objectives.treasure=(S.objectives.treasure||0)+1;
    floatAt(h.c,h.r,'보물!','good');
    log(`<b>${h.name}</b>이(가) 보물을 확보했다 (${S.objectives.treasure}/2)`);
    sfx('coin');
  }
}

/* ---------- attack ---------- */
function weaponFor(h,target){
  if(!h.def.weapons||h.def.weapons.length===1) return h.def.weapons[0];
  const dist=attackDistance(h,target);
  const sorted=[...h.def.weapons].sort((a,b)=>a.range-b.range);
  return sorted.find(w=>dist<=w.range)||sorted[sorted.length-1];
}
function attackDistance(h,target){
  let d=hexDist(h,target);
  if(h.id==='jacobus'&&h.wisper) d=Math.min(d,hexDist(h.wisper,target));
  return d;
}
function attackTargets(){
  const h=activeHero();
  const maxR=Math.max(...h.def.weapons.map(w=>w.range));
  const list=[];
  S.enemies.forEach(e=>{ if(e.alive&&attackDistance(h,e)<=maxR) list.push({kind:'enemy',e}); });
  S.objects.forEach(o=>{ if(o.alive&&!o.taken&&(o.kind==='nest'||o.kind==='growth')&&attackDistance(h,o)<=maxR) list.push({kind:'obj',o}); });
  return list;
}
async function actAttack(){
  const h=activeHero();
  if(!canAct(h)) return;
  if(h.splattered){ toast('오염 상태 — 발버둥으로 먼저 벗어나야 한다'); return; }
  if(h.vulnerable){
    if(h.energy<cardCost(h,'attack')){ nudgeEnergy(); return; }
    const tg=enemyAt2(1);
    if(!tg.length){ toast('인접한 적이 없다'); return; }
    pay(cardCost(h,'attack'));
    S.pending={type:'hinder',targets:tg};
    render(); return;
  }
  const c=cardCost(h,'attack');
  if(h.energy<c){ nudgeEnergy(); return; }
  const tg=attackTargets();
  if(!tg.length){ toast('사거리 안에 적이 없다'); return; }
  pay(c);
  S.pending={type:'attack'};
  render();
}
function enemyAt2(range){
  const h=activeHero();
  return S.enemies.filter(e=>e.alive&&hexDist(h,e)<=range);
}

async function resolveHeroAttack(target){
  const h=activeHero();
  if(h.vulnerable) return;
  S.anim=true;
  try{
  const isObj=target.kind==='obj';
  const ent=isObj?target.o:target.e;
  const w=isObj?h.def.weapons[0]:weaponFor(h,ent);
  const dist=attackDistance(h,ent);
  if(dist>w.range){ toast('사거리 밖'); return; }
  if(h.wisper&&h.id==='jacobus') log('위스퍼를 통해 공격');
  S.pending=null;
  let bonus=h.atkBonus||0; h.atkBonus=0;
  if(h.id==='drasher'&&h.fury>=3){ h.fury-=3; bonus+=2; log('분노 폭발! 공격 주사위 +2'); }
  const n=w.dice+bonus;
  let dice=[]; for(let i=0;i<n;i++) dice.push(d6());
  let rerollable=(h.id==='bren'&&!h.rerollUsed&&h.reroll==='attack');
  const ev=evalHits(dice,w.hit,6);
  const def=isObj?0:(ENEMIES[ent.type].def);
  const dmg=Math.max(0,ev.hits-def);
  const confirm=await diceModal({
    kicker:isObj?(target.o.kind==='nest'?'산란 구둥이':'부패 덩굴'):'공격',
    title:isObj?(target.o.kind==='nest'?'산란 구덩이':'부패 덩굴'):ENEMIES[ent.type].name,
    sub:`${w.name} · 사거리 ${w.range} · ${w.dice}D6 ${w.hit}+${def?` · 방어 ${def}`:''}${h.wisper&&h.id==='jacobus'?' · 위스퍼 경유':''}`,
    dice, hit:w.hit, def, damage:dmg, reroll:rerollable,
    onReroll:()=>{ h.rerollUsed=true; return Array.from({length:n},()=>d6()); }
  });
  if(!confirm) return;
  let useDice=confirm.dice;
  const ev2=evalHits(useDice,w.hit,6);
  let finalDmg=Math.max(0,ev2.hits-def);
  // boss protections
  if(!isObj){
    if(ent.type==='mulgoth'&&S.enemies.some(e=>e.alive&&e.type==='templar')&&finalDmg>0){ finalDmg-=1; log('부패의 성소 — 멀고스의 피해 감소'); }
    if(ent.type==='belga'&&S.objects.some(o=>o.kind==='growth'&&o.alive)){ finalDmg=0; floatAt(ent.c,ent.r,'무효','warn'); log('살아 있는 부패 — 벨가가 피해를 받지 않는다'); }
  }
  sfx(finalDmg>0?(ev2.crits&&!isObj?'crit':'hit'):'miss');
  await attackFeel(h,ent,isObj,w);
  if(finalDmg<=0){
    await FX.hit(ent.c,ent.r,{block:true,text:'방어',cls:'good'});
    log(`<b>${h.name}</b>의 공격 — 막혔다`);
  }else{
    if(isObj){ hurtObject(target.o,finalDmg); }
    else { hurtEnemy(ent,finalDmg,ev2.crits>0); }
    await FX.hit(ent.c,ent.r,{text:'-'+finalDmg,cls:ev2.crits?'crit':''});
    if(!ent.alive) FX.burst(ent.c,ent.r,isObj?'#9fbf5a':'#c2513f');
    log(`<b>${h.name}</b> → ${isObj?(target.o.kind==='nest'?'둥지':'부패 덩굴'):ENEMIES[ent.type].name} 피해 ${finalDmg}${ev2.crits?' (치명타)':''}`);
  }
  if(h.id==='drasher'&&finalDmg>0){ /* fury on kill handled in hurtEnemy */ }
  if(h.id==='bren'&&isObj===false&&ent.type==='foulhoof'){}
  S.pending=null;
  render();
  checkObjectives();
  } finally { S.anim=false; }
}
/* 보드 위 손맛: 돌진/투사체 연출 */
async function attackFeel(h,ent,isObj,w){
  if(!window.FX||!FX.ready()) return;
  const ranged=(w.range>1)||hexDist(h,ent)>1;
  if(ranged){
    const kind=h.id==='inara'?'물':h.id==='jacobus'?'마법':(w.tag==='마법'?'마법':'원거리');
    await FX.projectile(h.c,h.r,ent.c,ent.r,kind);
    sfx('shoot');
  }else{
    await FX.lunge('h',S.heroes.indexOf(h),h.c,h.r,ent.c,ent.r,215);
    FX.slash(ent.c,ent.r,px(h.c,h.r));
    sfx('slash');
  }
}
function evalHits(dice,hit,critOn=6){
  let hits=0,crits=0;
  dice.forEach(v=>{ if(v>=hit){ if(v>=critOn){crits++;hits+=2;} else hits++; }});
  return {hits,crits};
}
function hurtEnemy(e,dmg,crit){
  e.hp-=dmg;
  if(e.hp<=0){
    e.hp=0; e.alive=false;
    log(`${ENEMIES[e.type].name} 처치`);
    if(e.type==='kelpie'&&crit){
      S.heroes.forEach(h=>{ if(hexDist(h,e)===1&&!h.splattered){ h.splattered=true; log(`켈피가 터져 ${h.name}이(가) 오염됐다`); } });
    }
    if(activeHero().id==='drasher'){ activeHero().fury+=2; }
    if(e.type==='foulhoof') log('파울후프의 주술이 흩어진다 — 탈출구가 열린다');
    sfx('kill');
  }
}
function hurtObject(o,dmg){
  o.hp-=dmg;
  if(o.hp<=0){
    o.hp=0; o.alive=false;
    log(o.kind==='nest'?'산란 구덩이 파괴':'부패 덩굴 파괴');
    if(o.kind==='nest'){
      const done=S.objects.filter(x=>x.kind==='nest'&&!x.alive).length;
      if(done>=2) log('모든 둥지가 파괴됐다 — 탈출구가 열린다');
    }
    sfx('kill');
  }
}

/* ---------- aid / specials ---------- */
async function actAid(){
  const h=activeHero();
  if(!canAct(h)) return;
  if(h.splattered){ toast('오염 상태에서는 발버둥만 가능하다'); return; }
  const c=cardCost(h,'aid');
  if(h.energy<c){ nudgeEnergy(); return; }
  const allies=S.heroes.filter(o=>o!==h&&hexDist(h,o)===1);
  if(!allies.length){ toast('인접한 아군이 없다'); return; }
  pay(c);
  S.pending={type:'aid',allies};
  render();
}
function resolveAid(ally){
  const h=activeHero();
  S.pending=null;
  if(h.vulnerable){
    ally.guard+=1;
    log(`${h.name}의 엄호 — ${ally.name} 방어 +1`);
    floatAt(ally.c,ally.r,'방어 +1','good');
  }else{
    const v=d3();
    healHero(ally,v);
    if(ally.splattered){ ally.splattered=false; log(`${ally.name}의 오염 정화`); }
    log(`${h.name}의 지원 — ${ally.name} 체력 +${v}`);
    sfx('heal');
  }
  render(); checkObjectives();
}
function healHero(h,v){
  h.hp=Math.min(h.maxhp,h.hp+v);
  if(h.hp>0&&h.vulnerable){ h.vulnerable=false; for(const k in h.cards) h.cards[k].inf=false; }
  floatAt(h.c,h.r,'+'+v,'good');
}
async function struggleFree(){
  const h=activeHero();
  if(!h.splattered) return;
  if(h.energy<1){ nudgeEnergy(); return; }
  pay(1); h.splattered=false; sfx('clean');
  log(`${h.name}이(가) 오염에서 벗어났다`);
  render();
}

async function actEquip(){
  const h=activeHero();
  if(!canAct(h)||h.equipUsed) return;
  if(h.id==='edmark'){ h.equipUsed=true; h.guard+=1; log('만티코어의 방패 — 다음 피해 1 자동 방어'); }
  else if(h.id==='drolf'){ h.equipUsed=true; h.ranger=true; log('레인저 키트 준비 — 다음 이동에서 막힌 헥스 1개 통과'); }
  else if(h.id==='drasher'){ h.equipUsed=true; h.fury+=2; hurtHero(h,1,'흑단 발톱'); log('흑단 발톱 — 스스로 상처를 내어 분노 +2'); }
  else if(h.id==='kelthannor'){
    if(h.energy<1){ nudgeEnergy(); return; }
    const allies=S.heroes.filter(o=>o!==h);
    if(!allies.length) return;
    pay(1); h.equipUsed=true; S.pending={type:'hornAlly'};
  }
  render();
}
async function actSpecial(){
  const h=activeHero();
  if(!canAct(h)) return;
  if(h.id==='inara'){
    const c=1; if(h.energy<c){ nudgeEnergy(); return; }
    pay(c); S.pending={type:'barrier'}; render();
  }else if(h.id==='jacobus'){
    const c=1; if(h.energy<c){ nudgeEnergy(); return; }
    if(!h.wisper){
      const free=neighbors(h.c,h.r).filter(p=>passable(p.c,p.r)&&!heroAt(p.c,p.r)&&!enemyAt(p.c,p.r));
      if(!free.length){ toast('소환할 빈 헥스가 없다'); return; }
      pay(c);
      const p=free[0];
      h.wisper={c:p.c,r:p.r};
      log('위스퍼 소환'); sfx('summon');
    }else{
      pay(c);
      const old={c:h.c,r:h.r};
      h.c=h.wisper.c; h.r=h.wisper.r; h.wisper=old;
      log('위스퍼와 위치 교환'); sfx('summon');
    }
    render(); checkObjectives();
  }
}
function placeBarrier(c,r){
  const h=activeHero();
  S.barriers=[{c,r}];
  h.barrier={c,r};
  S.pending=null;
  log('물의 장벽이 솟아올랐다');
  sfx('summon'); render();
}
function hornMove(ally){
  S.pending={type:'hornMove',ally};
  render();
}
function doHornMove(c,r){
  const p=S.pending; if(!p||p.type!=='hornMove') return;
  const a=p.ally;
  if(hexDist(a,{c,r})!==1||!passable(c,r)||heroAt(c,r)||enemyAt(c,r)) return;
  a.c=c; a.r=r; S.pending=null; collectAt(a);
  log(`사냥 뿔피리 — ${a.name} 이동`);
  render(); checkObjectives();
}

/* ---------- rewards ---------- */
function useReward(idx,target){
  const h=activeHero();
  const r=h.rewards[idx];
  if(!r) return;
  let keep=false;
  if(h.id==='bren'&&d6()>=5){ keep=true; log('과거의 유물 — 보상 카드를 보존한다'); }
  switch(r.kind){
    case 'healSelf': { const hv=d6(); healHero(h,hv); log(`${r.name} — 체력 +${hv}`); break; }
    case 'healAlly': if(target) healHero(target,d3()); break;
    case 'energy': h.energy+=r.val; log(`${r.name} — 에너지 +${r.val}`); break;
    case 'cleanse': S.heroes.filter(o=>hexDist(o,h)<=3).forEach(o=>{o.splattered=false;}); log('오염 정화'); break;
    case 'atkBonus': h.atkBonus=(h.atkBonus||0)+r.val; log(`다음 공격 주사위 +${r.val}`); break;
    case 'healNear': S.heroes.filter(o=>hexDist(o,h)<=1).forEach(o=>healHero(o,r.val)); break;
    case 'guard': h.guard+=r.val; break;
    case 'burst': if(target&&target.e) hurtEnemy(target.e,r.val,false); break;
  }
  if(!keep){ h.rewards.splice(idx,1); log(`${r.name} 사용(버림)`); } else { h.rewards.splice(idx,1); h.rewards.push(r); }
  render();
}

/* ---------- hero damage ---------- */
function hurtHero(h,dmg,src,srcEnt){
  if(dmg<=0||S.over) return;
  if(h.guard>0){ h.guard--; floatAt(h.c,h.r,'방어','good'); log(`${h.name} 방어 — 피해 무시`); return; }
  h.hp-=dmg;
  if(window.FX&&FX.ready()){
    const a=px(h.c,h.r);
    const b=srcEnt?px(srcEnt.c,srcEnt.r):{x:a.x,y:a.y-40};
    FX.recoil('h',S.heroes.indexOf(h),a.x-b.x,a.y-b.y,190);
    FX.hit(h.c,h.r,{text:'-'+dmg,cls:''});
  }else floatAt(h.c,h.r,'-'+dmg,'blood');
  if(h.id==='drasher') h.fury+=1;
  if(h.hp<=0){
    h.hp=0;
    if(!h.vulnerable){
      h.vulnerable=true;
      h._flip=Date.now();
      log(`<b>${h.name}</b> 취약 상태 — 카드가 뒤집혔다`);
      sfx('down');
    }else{
      const open=Object.keys(h.cards).filter(k=>!h.cards[k].inf);
      if(open.length){ h.cards[pick(open)].inf=true; log(`${h.name}의 카드가 감염됐다`); }
    }
  }
  if(S.heroes.every(x=>x.hp<=0)) lose();
}

/* ---------- enemy turn ---------- */
function distToHeroes(e){ return Math.min(...S.heroes.map(h=>hexDist(e,h))); }
function pickEnemyGroup(){
  const alive=S.enemies.filter(e=>e.alive);
  if(!alive.length) return null;
  const types={};
  alive.forEach(e=>(types[e.type]=types[e.type]||[]).push(e));
  let best=null;
  for(const t in types){
    const list=types[t], def=ENEMIES[t];
    const near=Math.min(...list.map(distToHeroes));
    if(!best||near<best.near-(def.group>1?0:0.01)) best={t,def,list,near};
  }
  best.list.sort((a,b)=>distToHeroes(a)-distToHeroes(b));
  return {name:best.def.name,type:best.t,actors:best.list.slice(0,best.def.group)};
}

async function endTurn(){
  if(S.busy||S.phase!=='hero'||S.over) return;
  try{ await runEnemyPhase(); }
  catch(err){ console.error('enemy phase',err); S.busy=false; S.phase='hero'; render(); }
}

async function runEnemyPhase(){
  S.pending=null;
  S.busy=true; S.phase='enemy'; render();
  const group=pickEnemyGroup();
  if(group){
    log(`적 활성화 — <b>${group.name}</b> ×${group.actors.length}`);
    render();
    await sleep(320);
    for(const e of group.actors){
      if(!e.alive||S.over) continue;
      await activateEnemy(e);
      if(S.over) break;
    }
  }
  if(S.over){ S.busy=false; return; }
  S.turnIdx++;
  if(S.turnIdx>=S.heroes.length){
    S.turnIdx=0;
    await endRound();
  }
  if(S.over){ S.busy=false; return; }
  S.busy=false; S.phase='hero';
  startHeroTurn();
  render();
}

async function endRound(){
  S.round++;
  await encounterRoundEnd();
  if(S.over) return;
  S.heroes.forEach(h=>{ h.weaken=Math.max(0,(h.weaken||0)); });
  render();
}

async function encounterRoundEnd(){
  const E=ENCOUNTERS[S.enc];
  if(E.goal==='nests'){
    S.objects.filter(o=>o.kind==='nest'&&o.alive).forEach(o=>{
      const free=neighbors(o.c,o.r).filter(p=>passable(p.c,p.r)&&!enemyAt(p.c,p.r)&&!heroAt(p.c,p.r));
      if(free.length){
        const p=free[0];
        const d=ENEMIES.kelpie;
        S.enemies.push({uid:'e'+Date.now()+rnd(999), type:'kelpie', c:p.c, r:p.r, hp:d.hp, maxhp:d.hp, alive:true, atkBonus:0});
        log('산란 구덩이에서 켈피가 태어났다');
      }
    });
  }
  if(E.goal==='treasure'){
    const empties=[];
    for(let r=0;r<HEX.rows;r++) for(let c=0;c<HEX.cols;c++){
      if(terrainAt(c,r)==='.'&&!heroAt(c,r)&&!enemyAt(c,r)&&!barrierAt(c,r)) empties.push([c,r]);
    }
    if(empties.length){ const p=pick(empties); S.map[p[1]][p[0]]='~'; log('진흙이 회랑을 삼킨다'); }
  }
  if(E.goal==='final'){
    const g=S.enemies.find(e=>e.alive&&e.type==='gelgus');
    if(g){ g.atkBonus=(g.atkBonus||0)+1; log('겔거스가 절망을 먹고 강해진다 (공격 +1)'); }
  }
  render();
}

async function activateEnemy(e){
  const d=ENEMIES[e.type];
  const track=trackOf(S.round);
  const fi=rnd(6);
  const face=TRACK_FACES[track][fi];
  await sleep(120);
  await Dice3D.open({
    kicker:TRACK_NAME[track], title:d.name, sub:'행동 주사위',
    values:[fi+1],
    math:ds=>`<span class="hit">${FACE[face.f].k}</span><span class="miss"> — ${FACE[face.f].t}</span>`,
    auto:true, autoMs:620
  });
  // adjacency override
  const adj=S.heroes.filter(h=>hexDist(h,e)===1);
  let f=face.f;
  if((f==='advance'||f==='advance2')&&adj.length) f='quick';
  if(f==='advance'){ await enemyAdvance(e,1); }
  else if(f==='advance2'){ await enemyAdvance(e,1); await enemyAdvance(e,1); }
  else if(f==='advanceOnslaught'){ await enemyAdvance(e,1); await enemyStrikeIfPossible(e,'onslaught'); }
  else if(f==='quick'){ if(!(await enemyStrikeIfPossible(e,'quick'))) await enemyAdvance(e,1); }
  else if(f==='repositionQuick'){ await enemyReposition(e); await enemyStrikeIfPossible(e,'quick'); }
  else if(f==='grievous'){ if(!(await enemyStrikeIfPossible(e,'grievous'))){ await enemyAdvance(e,1); await enemyStrikeIfPossible(e,'grievous'); } }
  else if(f==='special'){ await enemySpecial(e); }
  else if(f==='retch'){ await enemyRetch(e); }
  render();
  checkObjectives();
  await sleep(120);
}

async function enemyAdvance(e,times){
  const path=[{c:e.c,r:e.r}];
  for(let i=0;i<times;i++){
    const d=ENEMIES[e.type];
    const target=S.heroes.slice().sort((a,b)=>hexDist(e,a)-hexDist(e,b))[0];
    if(!target) break;
    const np=enemyBestStep(e,target,d.move);
    if(!np) break;
    e.c=np.c; e.r=np.r;
    path.push({c:np.c,r:np.r});
  }
  if(path.length>1&&window.FX&&FX.ready()) await FX.moveTok('e',e.uid,path,105);
  return path.length-1;
}
async function enemyReposition(e){
  const d=ENEMIES[e.type];
  const cands=S.heroes.filter(h=>hexDist(e,h)<=d.move+d.range);
  let target;
  if(cands.length){ cands.sort((a,b)=>hexDist(e,b)-hexDist(e,a)); target=cands[0]; }
  else target=S.heroes.slice().sort((a,b)=>hexDist(e,a)-hexDist(e,b))[0];
  if(!target) return;
  const np=enemyBestStep(e,target,d.move);
  if(!np) return;
  if(window.FX&&FX.ready()) await FX.moveTok('e',e.uid,[{c:e.c,r:e.r},{c:np.c,r:np.r}],105);
  e.c=np.c; e.r=np.r;
}
function enemyBestStep(e,target,steps){
  const blocked=new Set();
  S.heroes.forEach(h=>blocked.add(key(h.c,h.r)));
  S.enemies.forEach(o=>{ if(o.alive&&o!==e) blocked.add(key(o.c,o.r)); });
  const startK=key(e.c,e.r);
  const dist={[startK]:0};
  const q=[[e.c,e.r]];
  while(q.length){
    const [c,r]=q.shift(); const dd=dist[key(c,r)];
    if(dd>=steps) continue;
    for(const nb of neighbors(c,r)){
      const k=key(nb.c,nb.r);
      if(dist[k]!==undefined||blocked.has(k)||!passable(nb.c,nb.r)) continue;
      dist[k]=dd+1; q.push([nb.c,nb.r]);
    }
  }
  let best=null;
  for(const k in dist){
    const [c,r]=k.split(',').map(Number);
    const hd=hexDist({c,r},target);
    const score=hd*100-dist[k];
    if(!best||score<best.score) best={c,r,score};
  }
  if(!best||(best.c===e.c&&best.r===e.r)) return null;
  return {c:best.c,r:best.r};
}
function enemyInRange(e){
  const d=ENEMIES[e.type];
  return S.heroes.filter(h=>hexDist(h,e)<=d.range);
}
async function enemyStrikeIfPossible(e,mode){
  const tg=enemyInRange(e);
  if(!tg.length) return false;
  tg.sort((a,b)=>a.hp-b.hp);
  const target=tg[0];
  await sleep(160);
  await enemyAttack(e,target,mode);
  return true;
}
async function enemyAttack(e,target,mode){
  const d=ENEMIES[e.type];
  const n=Math.max(1,d.dice+(e.atkBonus||0));
  const roll=Array.from({length:Math.max(1,n-(e.weaken>0?1:0))},()=>d6());
  const hitsFor=ds=>{ let h2=0; ds.forEach(v=>{
    if(v>=d.hit){ if(mode==='quick') h2+=1; else if(mode==='grievous'||v===6) h2+=2; else h2+=1; }
  }); return h2; };
  let hits=hitsFor(roll);
  await Dice3D.open({
    kicker:mode==='grievous'?'치명 일격':mode==='quick'?'속공':'맹공',
    title:`${d.name} → ${target.name}`,
    sub:`${roll.length}D6 · ${d.hit}+ · 피해는 방어 굴림으로 막는다`,
    values:roll,
    math:ds=>`명중 <span class="hit">${hitsFor(ds)}</span>`,
    auto:true, autoMs:560
  });
  // shield auto
  let autoBlock=false;
  if(target.id==='edmark'&&!target.equipUsed&&hits>=2){ target.equipUsed=true; autoBlock=true; }
  // saves
  const saves=[]; let blocked=autoBlock?1:0; let retaliate=0;
  let guard=target.guard||0;
  for(let i=0;i<hits;i++){
    if(i===0&&autoBlock){ saves.push({guard:true}); continue; }
    if(guard>0){ guard--; blocked++; saves.push({guard:true}); continue; }
    let s=d6();
    if(s<target.def.def && target.id==='bren' && !target.rerollUsed && target.reroll==='save'){ target.rerollUsed=true; s=d6(); log('성녀의 인도 — 방어 재굴림'); }
    if(s>=target.def.def){
      blocked++; saves.push({v:s,ok:true});
      if(target.id==='edmark'){ if(d6()>=5) retaliate++; }
    }else saves.push({v:s,ok:false});
  }
  target.guard=guard;
  const dmg=Math.max(0,hits-blocked);
  if(window.FX&&FX.ready()){
    if(d.range>1){ await FX.projectile(e.c,e.r,target.c,target.r,'독'); }
    else { await FX.lunge('e',e.uid,e.c,e.r,target.c,target.r,200); FX.slash(target.c,target.r,px(e.c,e.r)); }
    sfx('slash');
  }
  await showChip(`<span class="k">방어 ${target.def.def}+</span><b>${saves.map(s=>s.guard?'방패':(s.v+(s.ok?'✓':'✗'))).join(' ')||'—'}</b><span class="act">피해 ${dmg}${autoBlock?' · 방패 1':''}${retaliate?' · 반격 '+retaliate:''}</span>`,760);
  if(retaliate>0){ hurtEnemy(e,retaliate,false); log(`타오르는 성미 — ${d.name}에게 피해 ${retaliate}`); }
  if(dmg>0){ hurtHero(target,dmg,d.name,e); log(`${d.name} → ${target.name} 피해 ${dmg}`); }
  else { FX.hit(target.c,target.r,{block:true,text:'방어',cls:'good'}); }
}

async function enemyRetch(e){
  const d=ENEMIES[e.type];
  const cands=S.heroes.filter(h=>hexDist(h,e)<=3&&!h.splattered);
  if(!cands.length) return;
  const t=cands.sort((a,b)=>hexDist(e,a)-hexDist(e,b))[0];
  t.splattered=true;
  floatAt(t.c,t.r,'오염!','rot');
  log(`${d.name}의 구토 — ${t.name} 오염`);
  sfx('splat');
  await sleep(420);
}
async function enemySpecial(e){
  const d=ENEMIES[e.type];
  log(`${d.name} — ${d.specialName}`);
  if(d.special==='retch'){ await enemyRetch(e); }
  else if(d.special==='summon'){
    const dead=S.enemies.find(o=>!o.alive&&o.type==='wretch');
    if(dead){
      const free=neighbors(e.c,e.r).filter(p=>passable(p.c,p.r)&&!enemyAt(p.c,p.r)&&!heroAt(p.c,p.r));
      if(free.length){ const p=free[0]; dead.alive=true; dead.hp=dead.maxhp; dead.c=p.c; dead.r=p.r; log('역병노예가 다시 일어섰다'); }
    }
  }
  else if(d.special==='frenzy'){
    const pack=S.enemies.filter(o=>o.alive&&o.type==='pestigor'&&hexDist(o,e)<=3);
    for(const o of pack){ await enemyAdvance(o,1); }
  }
  else if(d.special==='rotaura'){
    const adj=S.heroes.filter(h=>hexDist(h,e)===1);
    adj.forEach(h=>{
      const open=Object.keys(h.cards).filter(k=>!h.cards[k].used);
      if(open.length){ h.cards[pick(open)].used=true; log(`${h.name}의 카드가 부식됐다`); }
    });
  }
  else if(d.special==='stench'){
    S.heroes.filter(h=>hexDist(h,e)<=2).forEach(h=>hurtHero(h,1,d.name));
    log('역겨운 악취 — 2헥스 안의 영웅 피해 1');
  }
  else if(d.special==='rust'){
    const tg=S.heroes.filter(h=>hexDist(h,e)<=3).sort((a,b)=>a.hp-b.hp)[0];
    if(tg){ tg.equipUsed=true; if(tg.rewards.length&&!(tg.id==='bren'&&d6()>=5)){ const r=tg.rewards.pop(); log(`${tg.name}의 ${r.name}이(가) 부식됐다`); } floatAt(tg.c,tg.r,'부식','warn'); }
  }
  else if(d.special==='spine'){
    const adj=S.heroes.filter(h=>hexDist(h,e)===1);
    if(adj.length){ const t=adj[0]; hurtHero(t,2,d.name); log(`${t.name}의 척추가 꺾인다 — 피해 2`); }
  }
  else if(d.special==='cauldron'){
    S.heroes.filter(h=>hexDist(h,e)<=3).forEach(h=>hurtHero(h,d3(),d.name));
    log('역병 가마솥이 끓어오른다');
  }
  else if(d.special==='despair'){
    const adj=S.heroes.filter(h=>hexDist(h,e)===1);
    if(adj.length) hurtHero(adj[0],2,d.name);
    e.atkBonus=(e.atkBonus||0)+1;
    log('절망이 겔거스를 강화한다 (공격 +1)');
  }
  await sleep(520);
}

/* ---------- objectives ---------- */
function onExit(h){ const E=ENCOUNTERS[S.enc]; return (E.exit||[]).some(([c,r])=>h.c===c&&h.r===r); }
function exitOpen(){
  const E=ENCOUNTERS[S.enc];
  if(E.goal==='nests') return S.objects.filter(o=>o.kind==='nest').every(o=>!o.alive);
  if(E.goal==='treasure') return S.objectives.treasure>=2||!S.enemies.some(e=>e.alive&&e.type==='foulhoof');
  return false;
}
function checkObjectives(){
  if(!S||S.over) return;
  const E=ENCOUNTERS[S.enc];
  let done=false;
  if(E.goal==='nests') done=exitOpen()&&S.heroes.some(onExit);
  if(E.goal==='treasure') done=exitOpen()&&S.heroes.some(onExit);
  if(E.goal==='boss') done=!S.enemies.some(e=>e.alive&&e.type==='mulgoth');
  if(E.goal==='growths') done=S.objects.filter(o=>o.kind==='growth').every(o=>!o.alive)&&!S.enemies.some(e=>e.alive&&e.type==='belga');
  if(E.goal==='final') done=!S.enemies.some(e=>e.alive&&e.type==='gelgus');
  if(done){ winEncounter(); return; }
  if(S.heroes.every(h=>h.hp<=0)) lose();
}
async function winEncounter(){
  if(S.over) return;
  S.over='win'; S.busy=true; S.pending=null; render();
  sfx('win');
  log('<b>조우 완료!</b>');
  await sleep(900);
  showRewardScreen();
}
function lose(){
  if(S.over) return;
  S.over='lose'; S.busy=true; render();
  sfx('lose');
  log('<b>파티 전멸...</b>');
  showDefeat();
}

/* ---------- campaign progression ---------- */
function finishEncounter(){
  S.heroes.forEach(h=>{ h.hp=Math.max(1,h.hp); h.vulnerable=false; for(const k in h.cards) h.cards[k].inf=false; });
  S.completed.push(S.enc);
  const next=S.enc+1;
  if(next>=ENCOUNTERS.length){
    saveCampaign();
    showCampaignEnd();
    return;
  }
  S.enc=next;
  saveCampaign();
  startEncounter(next);
  showScreen('scr-campaign');
  renderCampaign();
}
