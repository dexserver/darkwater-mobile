/* ================= UI ================= */
const SHORT={edmark:'에드마크',drolf:'드롤프',bren:'브렌',inara:'이나라',drasher:'드래셔',kelthannor:'켈타노르',jacobus:'자코부스'};
const BOSSES=['foulhoof','mulgoth','belga','gelgus'];
/* ---------- real-card bits ---------- */
function hexStat(label,val){
  return `<span class="hexb"><span class="hex"><b>${val}</b></span><i>${label}</i></span>`;
}
function hpTrack(hp,max){
  let o='';
  for(let i=1;i<=max;i++) o+=`<i class="${i<=hp?'':'off'}">${i}</i>`;
  return `<div class="hptrack">${o}</div>`;
}
const RARITY={sip:'common',flask:'common',seed:'common',feather:'uncommon',incense:'uncommon',ward:'uncommon',tablet:'rare',bomb:'rare'};
const RARITY_NAME={common:'일반',uncommon:'고급',rare:'희귀',legend:'전설'};
const RARITY_DOTS={common:1,uncommon:2,rare:3,legend:4};
function rewardCard(r,i,attr,sel){
  const q=RARITY[r.id]||'common';
  const kind=r.kind==='burst'?'공격':(r.kind==='healSelf'||r.kind==='healAlly')?'회복':'지원';
  return `<button class="rcard q-${q} ${sel?'sel':''}" ${attr?`data-${attr}="${i}"`:''}>
    <div class="rh"><span>${RARITY_NAME[q]}</span><span>· ${kind}</span>
      <span class="dots">${'<i></i>'.repeat(RARITY_DOTS[q])}</span></div>
    <div class="parch"><b>${r.name}</b><small>${r.text}</small></div>
  </button>`;
}

/* ---------- audio ---------- */
let AC=null;
function sfx(kind){
  if(!window.AudioContext&&!window.webkitAudioContext) return;
  try{
    if(!AC) AC=new (window.AudioContext||window.webkitAudioContext)();
    if(AC.state==='suspended') AC.resume();
    const t=AC.currentTime;
    const o=AC.createOscillator(), g=AC.createGain();
    o.connect(g); g.connect(AC.destination);
    const cfg={
      tap:[420,0.06,'triangle',0.05], roll:[180,0.08,'square',0.04], step:[240,0.05,'sine',0.04],
      hit:[120,0.12,'sawtooth',0.07], crit:[90,0.22,'sawtooth',0.09], miss:[150,0.05,'sine',0.03],
      block:[520,0.08,'triangle',0.05], heal:[660,0.16,'sine',0.05], down:[70,0.35,'sawtooth',0.09],
      kill:[110,0.25,'square',0.07], coin:[880,0.12,'triangle',0.05], win:[523,0.4,'sine',0.08],
      lose:[60,0.6,'sine',0.08], sum:[300,0.25,'sine',0.06], splat:[140,0.2,'sawtooth',0.06],
      clean:[560,0.12,'sine',0.04], ui:[380,0.04,'sine',0.03],
      shoot:[1180,0.1,'triangle',0.045], slash:[780,0.13,'sawtooth',0.05], thud:[95,0.16,'sine',0.07]
    }[kind]||[300,0.05,'sine',0.03];
    o.type=cfg[2]; o.frequency.setValueAtTime(cfg[0],t);
    if(kind==='roll') o.frequency.linearRampToValueAtTime(cfg[0]*2.2,t+cfg[1]);
    if(kind==='shoot'||kind==='slash') o.frequency.exponentialRampToValueAtTime(cfg[0]*0.28,t+cfg[1]);
    if(kind==='heal'||kind==='win') o.frequency.linearRampToValueAtTime(cfg[0]*1.4,t+cfg[1]);
    if(kind==='down'||kind==='lose') o.frequency.linearRampToValueAtTime(cfg[0]*0.5,t+cfg[1]);
    g.gain.setValueAtTime(cfg[3],t);
    g.gain.exponentialRampToValueAtTime(0.0001,t+cfg[1]);
    o.start(t); o.stop(t+cfg[1]+0.02);
  }catch(e){}
}

/* ---------- small ui ---------- */
function dieHtml(v,crit,small){
  let pips='';
  for(let i=1;i<=9;i++) pips+='<i></i>';
  return `<div class="die ${small?'small':''} ${crit?'crit':''}" data-f="${v}">${pips}</div>`;
}
document.head.insertAdjacentHTML('beforeend',`<style>
.die[data-f="1"] i:nth-child(5),
.die[data-f="2"] i:nth-child(1),.die[data-f="2"] i:nth-child(9),
.die[data-f="3"] i:nth-child(1),.die[data-f="3"] i:nth-child(5),.die[data-f="3"] i:nth-child(9),
.die[data-f="4"] i:nth-child(1),.die[data-f="4"] i:nth-child(3),.die[data-f="4"] i:nth-child(7),.die[data-f="4"] i:nth-child(9),
.die[data-f="5"] i:nth-child(1),.die[data-f="5"] i:nth-child(3),.die[data-f="5"] i:nth-child(5),.die[data-f="5"] i:nth-child(7),.die[data-f="5"] i:nth-child(9),
.die[data-f="6"] i:nth-child(1),.die[data-f="6"] i:nth-child(3),.die[data-f="6"] i:nth-child(4),.die[data-f="6"] i:nth-child(6),.die[data-f="6"] i:nth-child(7),.die[data-f="6"] i:nth-child(9){opacity:1}
.toast{position:fixed;left:50%;bottom:calc(26px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);
  z-index:80;background:rgba(20,30,24,.98);color:#e9e4d4;font-size:12px;padding:8px 14px;border-radius:999px;
  box-shadow:0 0 0 1px rgba(201,167,94,.45) inset,0 8px 24px rgba(0,0,0,.5);animation:tin .2s ease both}
@keyframes tin{from{opacity:0;transform:translate(-50%,6px)}to{opacity:1;transform:translate(-50%,0)}}
</style>`);
let toastTimer=null;
function toast(msg){
  let d=document.querySelector('.toast');
  if(d) d.remove();
  d=document.createElement('div'); d.className='toast'; d.textContent=msg;
  document.body.appendChild(d);
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>d.remove(),1700);
}
function nudgeEnergy(){
  toast('에너지가 부족하다 — 카드를 소모하세요');
  sfx('miss');
  const cards=document.querySelector('.cards');
  if(cards){ cards.animate([{transform:'translateX(-3px)'},{transform:'translateX(3px)'},{transform:'none'}],{duration:180}); }
}
function canAct(h){ return S&&S.phase==='hero'&&!S.busy&&!S.over&&!S.anim&&h===activeHero(); }
function showScreen(id){
  document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('on',s.id===id));
  if(id==='scr-battle') syncSidePanel();
}

/* ---------- 파티·로그 패널 토글 ---------- */
const SIDE_KEY='dw.side.open';
let sideOpen=false;
function loadSideState(){
  try{ sideOpen=sessionStorage.getItem(SIDE_KEY)==='1'; }catch(e){ sideOpen=false; }
}
function syncSidePanel(){
  const scr=document.getElementById('scr-battle');
  if(!scr) return;
  scr.classList.toggle('side-open',sideOpen);
  const btn=document.getElementById('btn-side');
  if(btn){
    btn.setAttribute('aria-pressed',sideOpen?'true':'false');
    btn.title=sideOpen?'파티·로그 닫기':'파티·로그 열기';
  }
  const scrim=document.getElementById('side-scrim');
  if(scrim) scrim.hidden=!sideOpen;
  if(sideOpen){
    const lg=document.getElementById('log');
    if(lg) lg.scrollTop=lg.scrollHeight;
  }
}
function setSidePanel(open){
  sideOpen=!!open;
  try{ sessionStorage.setItem(SIDE_KEY,sideOpen?'1':'0'); }catch(e){}
  syncSidePanel();
}

/* ---------- dice modal -> 3D felt tray ---------- */
function diceModal(o){
  const math=ds=>{
    const h=evalHits(ds,o.hit,6);
    const dmg=Math.max(0,h.hits-(o.def||0));
    return `명중 <span class="hit">${h.hits}</span>${h.crits?` <span class="crit">(치명 ${h.crits})</span>`:''}${o.def?` · 방어 ${o.def}`:''} → <span class="dmg">피해 ${dmg}</span>`;
  };
  const opts={
    kicker:o.kicker||'주사위', title:o.title||'', sub:o.sub||'',
    values:o.dice, math,
    reroll:!!o.reroll,
    onReroll:()=>o.onReroll?o.onReroll():o.dice.map(()=>d6()),
    note:o.reroll?'브렌 틸리스 — 이번 턴 한 번, 공격 주사위를 다시 굴린다':'',
    auto:!!o.auto
  };
  return Dice3D.open(opts).catch(err=>{
    console.error('dice tray',err);
    return {dice:o.dice.slice()};
  });
}
function showChip(html,ms){
  return new Promise(resolve=>{
    const c=document.getElementById('actchip');
    if(!c){ resolve(); return; }
    c.innerHTML=html; c.classList.add('on');
    setTimeout(()=>{ c.classList.remove('on'); c.innerHTML=''; resolve(); },ms);
  });
}
function showTray(html,ms){
  return new Promise(resolve=>{
    const lay=document.getElementById('dice');
    lay.hidden=false;
    lay.innerHTML=`<div class="dbox">${html}</div>`;
    setTimeout(()=>{ if(lay.innerHTML.indexOf(html.slice(0,40))>=0){lay.hidden=true;lay.innerHTML='';} resolve(); },ms);
  });
}

/* ---------- battle render ---------- */
function render(){
  if(!S) return;
  if(!document.getElementById('scr-battle').classList.contains('on')) return;
  renderTop(); renderMap(); renderInitiative(); renderActbar(); renderRoster(); renderPending();
}
function objectiveText(){
  const E=ENCOUNTERS[S.enc];
  if(E.goal==='nests'){ const d=S.objects.filter(o=>o.kind==='nest'&&!o.alive).length; return `둥지 ${d}/2 파괴${exitOpen()?' · 탈출구 열림':''}`; }
  if(E.goal==='treasure'){
    const g=S.objectives.treasure||0;
    const boss=S.enemies.find(e=>e.type==='foulhoof');
    return `보물 ${Math.min(g,2)}/2${boss&&!boss.alive?' · 주술사 처치':''}${exitOpen()?' · 탈출구 열림':''}`;
  }
  if(E.goal==='boss'){ const b=S.enemies.find(e=>e.type==='mulgoth'); return `멀고스 ${b?b.hp:0}/${b?b.maxhp:0}`; }
  if(E.goal==='growths'){ const d=S.objects.filter(o=>o.kind==='growth'&&!o.alive).length; const b=S.enemies.find(e=>e.type==='belga'); return `부패 ${d}/3${d>=3&&b?` · 벨가 ${b.hp}/${b.maxhp}`:''}`; }
  if(E.goal==='final'){ const b=S.enemies.find(e=>e.type==='gelgus'); return `겔거스 ${b?b.hp:0}/${b?b.maxhp:0}`; }
  return E.objective;
}
function renderTop(){
  const E=ENCOUNTERS[S.enc];
  document.getElementById('bt-enc').textContent=`${E.act} · ${E.name}`;
  document.getElementById('bt-obj').textContent=objectiveText();
  const t=trackOf(S.round);
  document.getElementById('rtrack').innerHTML=
    [1,2,3].map(i=>`<span class="dot ${i===1?'b':i===2?'r':'g'} ${i===t?'on':''}"></span>`).join('')+
    `<span class="rd">R${S.round}</span>`;
}

/* ---------- battle render ---------- */
/* 실제 다크워터 맵북: 하드백 펼침면 위에 인쇄된 보드 일러스트 + 헥스 타일 표기 */
const BOARD={x:-14,y:-18,w:528,h:504};
const SPIRAL_D=(()=>{let d='',n=48,rad=9.6,turns=1.9;
  for(let i=0;i<=n;i++){const a=-Math.PI/2+i/n*turns*Math.PI*2, rr=rad*i/n;
    d+=(i?'L':'M')+(rr*Math.cos(a)).toFixed(2)+' '+(rr*Math.sin(a)).toFixed(2);}
  return d;})();

function mapArt(id){
  const src=`assets/maps/map_${id}.webp`;
  return `<image href="${src}" x="${BOARD.x}" y="${BOARD.y}" width="${BOARD.w}" height="${BOARD.h}" preserveAspectRatio="xMidYMid slice" class="boardart"/>`;
}
function renderMap(){
  const svg=document.getElementById('map');
  if(!svg) return;
  const E=ENCOUNTERS[S.enc];
  const h=activeHero();
  const p=S.pending||{};
  const maxR=h?Math.max(...h.def.weapons.map(w=>w.range)):1;
  const open=exitOpen();
  const mf=document.querySelector('.map-frame');
  if(mf&&mf.dataset.art!==String(E.id)){
    mf.dataset.art=String(E.id);
    mf.style.setProperty('--boardart',`url(assets/maps/map_${E.id}.webp)`);
  }

  let shadow='', grid='', decor='';
  for(let r=0;r<HEX.rows;r++){
    for(let c=0;c<HEX.cols;c++){
      const t=terrainAt(c,r);
      const q=px(c,r);
      const pts=hexPoints(q.x,q.y,HEX.s-1.6);
      shadow+=`<polygon points="${pts}"/>`;
      const cls=['hex'];
      if(t==='#') cls.push('blocked');
      else if(t==='~') cls.push('snare');
      else if(t==='^') cls.push('lethal');
      else if(t==='W') cls.push('water');
      else if(t==='E'){ cls.push('exit'); if(open) cls.push('open'); }
      else if((c+r)%2) cls.push('alt');
      if(p.type==='move'&&p.reach[key(c,r)]) cls.push('mv');
      if(p.type==='barrier'&&barrierTargetOk(c,r)) cls.push('mv');
      if(p.type==='hornMove'&&p.ally&&hexDist(p.ally,{c,r})===1&&passable(c,r)&&!heroAt(c,r)&&!enemyAt(c,r)) cls.push('mv');
      if(p.type==='aid'&&p.allies&&p.allies.some(a=>a.c===c&&a.r===r)) cls.push('sel');
      if(p.type==='hornAlly'&&S.heroes.some(x=>x.c===c&&x.r===r)) cls.push('sel');
      if(p.type==='attack'){
        const tg=S.enemies.find(e=>e.alive&&e.c===c&&e.r===r)||S.objects.find(o=>o.alive&&!o.taken&&o.kind!=='treasure'&&o.c===c&&o.r===r);
        if(tg&&h&&attackDistance(h,tg)<=maxR) cls.push('tgt');
      }
      if(p.type==='hinder'&&p.targets&&p.targets.some(e=>e.c===c&&e.r===r)) cls.push('tgt');
      grid+=`<polygon class="${cls.join(' ')}" points="${pts}" data-hex="${c},${r}"/>`;
      /* 인쇄된 타일 위 표기 */
      if(t==='~') decor+=`<path d="M${q.x-14} ${q.y+4} q7 -7 14 0 q7 7 14 0" stroke="#e5c14f" stroke-width="1.2" fill="none" opacity=".38" pointer-events="none"/>`;
      if(t==='^') decor+=`<path d="M${q.x-9} ${q.y+8} l6 -15 l6 15" stroke="#e5534b" stroke-width="1.3" fill="none" opacity=".6" pointer-events="none"/>`;
      if(t==='W'){
        decor+=`<g transform="translate(${q.x},${q.y}) scale(.92)" pointer-events="none"><use href="#a-spiral" stroke="#8be9f2" stroke-width="1.5" opacity=".8"/></g>`;
        decor+=`<path d="M${q.x-14} ${q.y+13} q7 5 14 0 q7 -5 14 0" stroke="#4fc4cf" stroke-width="1.1" fill="none" opacity=".45" pointer-events="none"/>`;
      }
      if(t==='#'){
        decor+=`<path d="M${q.x-10} ${q.y+3} l6 -7 M${q.x-1} ${q.y+6} l7 -9 M${q.x+9} ${q.y+2} l4 -6" stroke="rgba(238,244,238,.34)" stroke-width="1.3" fill="none" pointer-events="none"/>`;
      }
      if(t==='E'){
        if(open){
          decor+=`<g pointer-events="none" transform="translate(${q.x},${q.y})">
            <circle r="17" fill="url(#glowg)"/>
            <circle r="10.5" fill="rgba(9,26,22,.55)"/>
            <use href="#a-spiral" stroke="#8ff5da" stroke-width="1.8"/>
            <circle r="12.5" fill="none" stroke="#7ff0cd" stroke-width="1" opacity=".55"/>
          </g>`;
        }else{
          decor+=`<g pointer-events="none" transform="translate(${q.x},${q.y})">
            <circle r="10" fill="rgba(8,13,10,.5)"/>
            <use href="#a-spiral" stroke="rgba(239,215,156,.6)" stroke-width="1.5"/>
          </g>`;
        }
      }
    }
  }

  let out=`<defs>
    <radialGradient id="glowg"><stop offset="0" stop-color="#5fd6b8" stop-opacity=".42"/><stop offset="1" stop-color="#5fd6b8" stop-opacity="0"/></radialGradient>
    <radialGradient id="tokshade"><stop offset="0" stop-color="#050907" stop-opacity=".74"/><stop offset=".55" stop-color="#050907" stop-opacity=".44"/><stop offset="1" stop-color="#050907" stop-opacity="0"/></radialGradient>
    <radialGradient id="tokhalo"><stop offset="0" stop-color="#f4e8c8" stop-opacity=".26"/><stop offset=".6" stop-color="#f4e8c8" stop-opacity=".07"/><stop offset="1" stop-color="#f4e8c8" stop-opacity="0"/></radialGradient>
    <path id="a-spiral" d="${SPIRAL_D}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  </defs>`;
  /* 1) 맵북 보드 일러스트 */
  out+=`<g class="board-layer" pointer-events="none">${mapArt(E.id)}</g>`;
  /* 2) 인쇄된 헥스 그리드 — 어두운 홈 + 상아색 선 */
  out+=`<g class="grid-shadow" pointer-events="none">${shadow}</g>`;
  out+=`<g class="grid-line">${grid}</g>`;
  /* 3) 타일 표기 글리프 */
  out+=`<g class="tile-marks" pointer-events="none">${decor}</g>`;
  /* 4) 보드 테두리 */
  out+=`<rect x="${BOARD.x+1.5}" y="${BOARD.y+1.5}" width="${BOARD.w-3}" height="${BOARD.h-3}" fill="none" stroke="rgba(12,8,5,.85)" stroke-width="3" pointer-events="none"/>`;
  out+=`<rect x="${BOARD.x+4}" y="${BOARD.y+4}" width="${BOARD.w-8}" height="${BOARD.h-8}" fill="none" stroke="rgba(239,215,156,.12)" stroke-width="1" pointer-events="none"/>`;
  // barrier
  S.barriers.forEach(b=>{
    const q=px(b.c,b.r);
    out+=`<g pointer-events="none" transform="translate(${q.x},${q.y})"><use href="#a-barrier" x="-16" y="-20" width="32" height="38"/><circle r="19" fill="none" stroke="#5fd6b8" stroke-width="1.2" opacity=".5"/></g>`;
  });
  // objects
  S.objects.forEach(o=>{
    if(!o.alive||o.taken) return;
    const q=px(o.c,o.r);
    if(o.kind==='treasure'){
      out+=`<g class="tok" data-tok="o:${o.id}" transform="translate(${q.x},${q.y})">
        <circle r="15" fill="#1a1408" opacity=".6"/><use href="#a-treasure" x="-15" y="-19" width="30" height="36"/>
        <circle r="17" fill="none" stroke="#c9a75e" stroke-width="1" opacity=".5"/></g>`;
      return;
    }
    const ring=o.kind==='nest'?'#7fc89a':'#a4bf43';
    out+=`<g class="tok" data-tok="o:${o.id}" transform="translate(${q.x},${q.y})">
      <circle r="19" fill="#0c1410" stroke="${ring}" stroke-width="1.4"/>
      <clipPath id="oc-${o.id}"><circle r="17"/></clipPath>
      <g clip-path="url(#oc-${o.id})"><rect x="-17" y="-17" width="34" height="34" fill="rgba(30,45,32,.9)"/><use href="#a-${o.kind}" x="-17" y="-21" width="34" height="41"/></g>
      ${hpPips(o,17)}
    </g>`;
  });
  // enemies
  S.enemies.forEach(e=>{
    if(!e.alive) return;
    const d=ENEMIES[e.type];
    const q=px(e.c,e.r);
    const rr=d.boss?23:17;
    const isT=S.pending&&(S.pending.type==='attack'||S.pending.type==='hinder')&&(
      S.pending.type==='hinder'?S.pending.targets.some(x=>x===e):(h&&attackDistance(h,e)<=maxR));
    const eTok=tokArt(e.type,rr+2);
    out+=`<g class="tok ${isT?'target':''}" data-tok="e:${e.uid}" transform="translate(${q.x},${q.y})">
      ${eTok?`<ellipse cx="0" cy="-${Math.round(rr*0.55)}" rx="${Math.round(rr*1.6)}" ry="${Math.round(rr*1.85)}" fill="url(#tokshade)" pointer-events="none"/>
      <circle cx="0" cy="-${Math.round(rr*0.7)}" r="${Math.round(rr*1.7)}" fill="url(#tokhalo)" pointer-events="none"/>
      <ellipse class="ring" cx="0" cy="${Math.round(rr*0.42)}" rx="${rr+1}" ry="${Math.round(rr*0.4)}" fill="#151f1a" stroke="${d.boss?'#e8cd8f':'#7f9c4a'}" stroke-width="${d.boss?1.9:1.3}"/>${eTok}`:
        `<circle class="ring" r="${rr+2}" fill="#0b1210" stroke="${d.boss?'#e8cd8f':'#7f9c4a'}" stroke-width="${d.boss?2:1.4}"/>`}
      ${eTok?'':`<clipPath id="ec-${e.uid}"><circle r="${rr}"/></clipPath>
      <g clip-path="url(#ec-${e.uid})"><rect x="-${rr}" y="-${rr}" width="${rr*2}" height="${rr*2}" fill="${d.bg}"/><use href="#a-${e.type}" x="${-rr}" y="${-rr-4}" width="${rr*2}" height="${rr*2*1.18}"/></g>`}
      ${hpPips(e,rr)}
      ${d.boss?`<text x="0" y="${-rr-8}" text-anchor="middle" font-size="9" font-weight="700" fill="#efd79c" style="font-family:Pretendard;paint-order:stroke;stroke:#0b1210;stroke-width:2.6">${d.name.replace('주술사 ','').replace('도살자 ','').replace('낭종마녀 ','').replace('병마 대공 ','')}</text>`:''}
    </g>`;
  });
  // heroes
  S.heroes.forEach((hh,idx)=>{
    const q=px(hh.c,hh.r);
    const active=idx===S.turnIdx&&S.phase==='hero'&&!S.over;
    const hTok=tokArt(hh.id,19);
    out+=`<g class="tok ${active?'active':''}" data-tok="h:${idx}" transform="translate(${q.x},${q.y})">
      ${hTok?`<ellipse cx="0" cy="-10" rx="31" ry="36" fill="url(#tokshade)" pointer-events="none"/>
      <circle cx="0" cy="-16" r="30" fill="url(#tokhalo)" pointer-events="none"/>
      <ellipse class="ring" cx="0" cy="9" rx="18" ry="7.4" fill="#151f1a" stroke="#c9a75e" stroke-width="1.5"/>
      <ellipse cx="0" cy="9" rx="18" ry="7.4" fill="none" stroke="#efd79c" stroke-width=".7" opacity=".45"/>${hTok}`:
        `<circle class="ring" r="19" fill="#0b1210" stroke="#c9a75e" stroke-width="1.6"/>`}
      ${hTok?'':`<clipPath id="hc-${idx}"><circle r="17"/></clipPath>
      <g clip-path="url(#hc-${idx})"><rect x="-17" y="-17" width="34" height="34" fill="${hh.def.bg}"/><use href="#a-${hh.id}" x="-17" y="-21" width="34" height="41"/></g>`}
      ${hpPips(hh,17)}
      ${active?`<text x="0" y="31" text-anchor="middle" font-size="9" font-weight="700" fill="#efd79c" style="font-family:Pretendard;paint-order:stroke;stroke:#0b1210;stroke-width:2.4">${SHORT[hh.id]}</text>`:''}
      ${hh.splattered?`<circle cx="14" cy="-13" r="5" fill="#a4bf43" stroke="#0b1210" stroke-width="1"/><text x="14" y="-10" text-anchor="middle" font-size="6" fill="#1a2010">✱</text>`:''}
      ${hh.vulnerable?`<circle cx="-14" cy="-13" r="5" fill="#c2513f" stroke="#0b1210" stroke-width="1"/>`:''}
      ${hh.guard>0?`<circle cx="14" cy="10" r="4.5" fill="#5fd6b8" stroke="#0b1210" stroke-width="1"/>`:''}
    </g>`;
    if(hh.wisper){
      const w=px(hh.wisper.c,hh.wisper.r);
      const wTok=tokArt('wisper',13);
      out+=`<g pointer-events="none" transform="translate(${w.x},${w.y})"><circle r="13" fill="none" stroke="#6fd8b6" stroke-width="1" opacity=".7"/>${wTok||`<use href="#a-wisper" x="-11" y="-13" width="22" height="26"/>`}</g>`;
    }
  });
  // floats
  S.floats.forEach(f=>{
    const q=px(f.c,f.r);
    out+=`<text class="float" x="${q.x}" y="${q.y-22}" text-anchor="middle" fill="${f.cls==='good'?'#8ff0c8':f.cls==='warn'?'#f0d79c':'#ffd9cf'}">${esc(f.text)}</text>`;
  });
  svg.innerHTML=out;
  animHpBars(svg);
}
function objectiveTextSafe(){ return ''; }
function hpPips(e,r){
  const w=r*1.7, x=-w/2, y=r+3.5;
  const pct=Math.max(0,e.hp/e.maxhp);
  const from=(e._hpw===undefined)?pct:e._hpw;
  e._hpw=pct;
  return `<g class="hpbar"><rect x="${x}" y="${y}" width="${w}" height="3.4" rx="1.7" fill="#101a14" opacity=".9"/>
    <rect class="hpfill" data-from="${from.toFixed(4)}" data-to="${pct.toFixed(4)}" x="${x}" y="${y}" width="${(w*from).toFixed(1)}" height="3.4" rx="1.7" fill="${pct>.5?'#5fd6b8':pct>.25?'#d8b23a':'#c2513f'}"/></g>`;
}
function animHpBars(root){
  (root||document).querySelectorAll('rect.hpfill').forEach(rc=>{
    const from=parseFloat(rc.getAttribute('data-from'))||0, to=parseFloat(rc.getAttribute('data-to'))||0;
    const w=parseFloat(rc.parentElement.children[0].getAttribute('width'));
    if(Math.abs(to-from)<0.005){ rc.setAttribute('width',(w*to).toFixed(1)); return; }
    const t0=performance.now();
    const step=t=>{
      const k=Math.min(1,(t-t0)/320), e2=1-Math.pow(1-k,3);
      rc.setAttribute('width',(w*(from+(to-from)*e2)).toFixed(1));
      if(k<1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
function barrierTargetOk(c,r){
  const h=activeHero();
  if(!h) return false;
  return hexDist(h,{c,r})<=3&&passable(c,r)&&!heroAt(c,r)&&!enemyAt(c,r)&&!objectAt(c,r)&&!(c===h.c&&r===h.r);
}

function renderInitiative(){
  const box=document.getElementById('initiative');
  if(!box) return;
  let out='';
  S.heroes.forEach((h,i)=>{
    let st='';
    if(S.phase==='hero'&&i===S.turnIdx) st='on';
    else if(S.phase==='enemy'&&i===S.turnIdx) st='on';
    else if(i<S.turnIdx) st='done';
    out+=`<div class="initch ${st}"><div class="av">${portrait(h.id)}</div><span>${SHORT[h.id]}</span></div>`;
  });
  const grp=S.enemies.filter(e=>e.alive);
  out+=`<div class="initch enemy ${S.phase==='enemy'?'on':''}"><div class="dotx">✖</div><span>적 ${grp.length}</span></div>`;
  // 넓은 화면에서 패널을 닫았을 때는 티커를 이 줄 오른쪽에 붙여 보드 높이를 잡아먹지 않게 한다
  const last=(S.log&&S.log.length)?S.log[S.log.length-1]:'';
  out+=`<div class="strip-log" id="strip-log"><span class="ic">◆</span><span class="tx">${last}</span></div>`;
  box.innerHTML=out;
}

function renderRoster(){
  const box=document.getElementById('roster');
  if(!box) return;
  box.innerHTML=`<div class="rosterh">파티</div>`+S.heroes.map((h,i)=>{
    const pct=Math.max(0,h.hp/h.maxhp*100);
    return `<div class="rrow ${i===S.turnIdx?'act':''}">
      <div class="av">${portrait(h.id)}</div>
      <div class="nm"><b>${h.name}</b><div class="hpbar2 ${pct<35?'low':''}"><i style="width:${pct}%"></i></div></div>
      <div class="st">${h.vulnerable?'<span class="chip blood">취약</span>':''}${h.splattered?'<span class="chip rot">오염</span>':''}</div>
    </div>`;
  }).join('');
}

function renderActbar(){
  const bar=document.getElementById('actbar');
  if(!bar) return;
  const h=activeHero();
  if(S.over){
    bar.innerHTML=`<div class="ab-hero"><div class="pf">${portrait(h.id)}</div><div class="who"><b>${S.over==='win'?'조우 완료':'파티 전멸'}</b><div class="st"><span class="chip ${S.over==='win'?'gold':'blood'}">${S.over==='win'?'승리':'패배'}</span></div></div></div>`;
    return;
  }
  if(S.phase==='enemy'||S.busy){
    const alive=[...new Set(S.enemies.filter(e=>e.alive).map(e=>ENEMIES[e.type].name))].slice(0,3);
    bar.innerHTML=`<div class="ab-hero">
      <div class="pf" style="display:grid;place-items:center;background:rgba(60,72,30,.5)">${icon('skull')}</div>
      <div class="who"><b>적의 차례</b><div class="st"><span class="chip rot">${TRACK_NAME[trackOf(S.round)]} · R${S.round}</span><span class="chip">${alive.join(' · ')||'적 없음'}</span></div></div>
    </div>
    <div class="enemywait"><span></span><span></span><span></span> 적 그룹 활성화 중</div>`;
    return;
  }
  const pct=Math.max(0,h.hp/h.maxhp*100);
  const energyPips=Array.from({length:Math.max(4,h.energy)},(_,i)=>`<span class="p ${i<h.energy?'on':''}"></span>`).join('');
  const statuses=[
    h.vulnerable?'<span class="chip blood">취약</span>':'',
    h.splattered?'<span class="chip rot">오염</span>':'',
    h.guard>0?`<span class="chip gold">방어 ${h.guard}</span>`:'',
    h.id==='drasher'?`<span class="chip ${h.fury>=3?'gold':''}">분노 ${h.fury}</span>`:'',
    Object.values(h.cards).some(c=>c.inf)?`<span class="chip rot">감염 ${Object.values(h.cards).filter(c=>c.inf).length}</span>`:'',
    h.equipUsed?'<span class="chip">장비 소모</span>':''
  ].join('');
  const v=h.vulnerable;
  const flipNow=!!(h._flip && Date.now()-h._flip<900);
  const cards=['move','attack','aid'].map(k=>{
    const st=h.cards[k]; const info=(v?VCARDS:CARDS)[k];
    const used=st.used;
    const tp=k==='move'?'MOVE':k==='attack'?'ATTACK':'AID';
    return `<button class="acard ${used?'exp':''} ${st.inf?'inf':''} ${v?'vback':''} ${flipNow?'flipin':''}" data-expend="${k}" ${used?'disabled':''} aria-label="${info.name}">
      ${v?'<svg class="bsig" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="17" fill="none" stroke="currentColor" stroke-width="1"/><circle cx="24" cy="24" r="12.5" fill="none" stroke="currentColor" stroke-width=".6"/><path d="M24 8 L27.4 20.6 L40 24 L27.4 27.4 L24 40 L20.6 27.4 L8 24 L20.6 20.6 Z" fill="currentColor"/></svg>':''}
      <span class="band">${icon(info.icon)}<i></i><i></i><span class="tp">${v?'BACK':tp}</span></span>
      <span class="nm">${info.name}</span>
      <span class="sb">${st.inf?'감염 · 비용 2':info.sub}</span>
      <span class="cost">+1</span>
      <span class="stamp">소모</span>
    </button>`;
  }).join('');
  const cM=cardCost(h,'move'),cA=cardCost(h,'attack'),cD=cardCost(h,'aid');
  const moveName=v?'발버둥':'이동', atkName=v?'방해':'공격', aidName=v?'엄호':'지원';
  const splat=h.splattered;
  const equipActive=['edmark','drolf','drasher','kelthannor'].includes(h.id);
  const specialActive=['inara','jacobus'].includes(h.id);
  const specLabel=h.id==='inara'?(h.barrier?'물의 장벽 재설치':'물의 장벽'):h.id==='jacobus'?(h.wisper?'위치 교환':'위스퍼 소환'):'특수';
  const equipLabel={edmark:'방패',drolf:'레인저 키트',drasher:'흑단 발톱',kelthannor:'뿔피리'}[h.id]||'장비';
  const rerollChip=h.id==='bren'?`<button class="chip gold" data-act="rerollcat">성녀의 인도: ${{move:'이동',attack:'공격',save:'방어'}[h.reroll]}</button>`:'';
  bar.innerHTML=`
    <div class="ab-hero">
      <div class="pf">${portrait(h.id)}</div>
      <div class="who">
        <b>${h.name}</b>
        <div class="st">
          <span class="hpwrap"><span class="hpbar2 ${pct<35?'low':''}"><i style="width:${pct}%"></i></span> ${h.hp}/${h.maxhp}</span>
          <span class="energy"><span class="lbl">E</span>${energyPips}</span>
          ${rerollChip}
          ${statuses}
        </div>
      </div>
    </div>
    <div class="cards">${cards}</div>
    ${splat?`<div class="acts solo"><button class="a hot" data-act="struggle" ${h.energy<1?'disabled':''}>${icon('aid')}오염 벗어나기 <span class="c">1</span></button></div>`
    :`<div class="acts">
        <button class="a" data-act="move" ${h.energy<cM?'disabled':''}>${icon('move')}${moveName}<span class="c">${cM}</span></button>
        <button class="a" data-act="attack" ${h.energy<cA?'disabled':''}>${icon('attack')}${atkName}<span class="c">${cA}</span></button>
        <button class="a" data-act="aid" ${h.energy<cD||!S.heroes.some(o=>o!==h&&hexDist(h,o)===1)?'disabled':''}>${icon('aid')}${aidName}<span class="c">${cD}</span></button>
        <button class="a" data-act="sprint" ${h.energy<2?'disabled':''}>${icon('sprint')}질주<span class="c">2</span></button>
      </div>`}
    <div class="ab-row2">
      ${specialActive
        ? `<button class="a" data-act="special" ${h.energy<1?'disabled':''}>${icon('star')}${specLabel}</button>`
        : equipActive
          ? `<button class="a" data-act="equip" ${h.equipUsed?'disabled':''}>${icon('equip')}${equipLabel}</button>`
          : `<button class="a" disabled style="opacity:.45">${icon('equip')}패시브</button>`}
      <button class="a" data-act="rewards" ${h.rewards.length?'':'disabled'}>${icon('star')}보상 ${h.rewards.length}/${REWARD_CAP}</button>
      <button class="a endbtn ready" data-act="end">턴 종료</button>
    </div>
  `;
  renderPending();
  // rewards button also for active-equip heroes
  if(equipActive){
    const btn=bar.querySelector('[data-act="rewards"]');
  }
}
function renderPending(){
  const el=document.getElementById('pendhint');
  if(!el) return;
  if(!S||!S.pending||S.phase!=='hero'||S.over){ el.hidden=true; el.innerHTML=''; return; }
  el.hidden=false;
  el.innerHTML=`<span>${pendingHint().replace(' · 취소','')}</span><button data-pend-cancel>취소</button>`;
}
function pendingHint(){
  const p=S.pending;
  if(!p) return '';
  if(p.type==='move') return '이동할 헥스를 탭하세요 · 취소';
  if(p.type==='attack') return '공격할 적을 탭하세요 · 취소';
  if(p.type==='aid') return '지원할 아군을 탭하세요 · 취소';
  if(p.type==='barrier') return '장벽을 세울 헥스를 탭하세요 · 취소';
  if(p.type==='hornAlly') return '이동시킬 아군을 탭하세요 · 취소';
  if(p.type==='hornMove') return '1헥스 이동할 곳을 탭하세요 · 취소';
  if(p.type==='hinder') return '방해할 적을 탭하세요 · 취소';
  return '취소';
}

/* ---------- battle input ---------- */
function bindBattle(){
  const svg=document.getElementById('map');
  svg.addEventListener('click',ev=>{
    const t=ev.target.closest('[data-tok]');
    if(t){ onToken(t.dataset.tok); return; }
    const hx=ev.target.closest('[data-hex]');
    if(hx){ const [c,r]=hx.dataset.hex.split(',').map(Number); onHexTap(c,r); }
  });
  document.getElementById('pendhint').addEventListener('click',ev=>{
    if(ev.target.closest('[data-pend-cancel]')){ S.pending=null; render(); }
  });
  document.getElementById('actbar').addEventListener('click',ev=>{
    const b=ev.target.closest('button'); if(!b) return;
    if(b.dataset.expend) return expendCard(b.dataset.expend);
    if(!b.dataset.act) return;
    const a=b.dataset.act;
    if(a==='move') actMove(false);
    else if(a==='sprint') actMove(true);
    else if(a==='attack') actAttack();
    else if(a==='aid') actAid();
    else if(a==='end') endTurn();
    else if(a==='equip') actEquip();
    else if(a==='special') actSpecial();
    else if(a==='struggle') struggleFree();
    else if(a==='cancel'){ S.pending=null; render(); }
    else if(a==='rewards') openRewards();
    else if(a==='rerollcat'){
      const h=activeHero();
      h.reroll = h.reroll==='attack'?'save':h.reroll==='save'?'move':'attack';
      sfx('ui'); render();
    }
  });
}
function onToken(tok){
  const [kind,id]=tok.split(':');
  if(kind==='h'){
    const idx=+id; const h=S.heroes[idx];
    const p=S.pending;
    if(p&&p.type==='aid'&&p.allies.includes(h)) return resolveAid(h);
    if(p&&p.type==='hornAlly'&&h!==activeHero()){ return hornMove(h); }
    if(!p) return heroDetail(h);
    return;
  }
  if(kind==='e'){
    const e=S.enemies.find(x=>x.uid===id);
    if(!e||!e.alive) return;
    const p=S.pending;
    if(p&&p.type==='attack') return resolveHeroAttack({kind:'enemy',e});
    if(p&&p.type==='hinder') return resolveHinder(e);
    if(p&&p.type==='burst'){ const idx=p.ridx; S.pending=null; if(hexDist(activeHero(),e)<=2) useReward(idx,{e}); return; }
    if(!p&&S.phase==='hero'&&!S.busy) return enemyDetail(e);
    return;
  }
  if(kind==='o'){
    const o=S.objects.find(x=>x.id===id);
    if(!o) return;
    const p=S.pending;
    if(p&&p.type==='attack') return resolveHeroAttack({kind:'obj',o});
    return;
  }
}
function onHexTap(c,r){
  const p=S.pending;
  if(!p) return;
  if(p.type==='move') return moveHero(activeHero(),c,r);
  if(p.type==='barrier'){ if(barrierTargetOk(c,r)) placeBarrier(c,r); return; }
  if(p.type==='hornMove') return doHornMove(c,r);
  if(p.type==='attack'){
    const e=enemyAt(c,r); if(e) return resolveHeroAttack({kind:'enemy',e});
    const o=objectAt(c,r); if(o&&o.kind!=='treasure') return resolveHeroAttack({kind:'obj',o});
  }
  if(p.type==='aid'){ const h=heroAt(c,r); if(h&&h!==activeHero()) return resolveAid(h); }
  if(p.type==='hinder'){ const e=enemyAt(c,r); if(e) return resolveHinder(e); }
  if(p.type==='flask'){ const h=heroAt(c,r); if(h){ const idx=p.ridx; S.pending=null; const w=activeHero(); if(hexDist(w,h)<=3){ useReward(idx,h); } else toast('3헥스 안의 아군만'); } return; }
  if(p.type==='burst'){ const e=enemyAt(c,r); if(e){ const idx=p.ridx; S.pending=null; const w=activeHero(); if(hexDist(w,e)<=2) useReward(idx,{e}); else toast('2헥스 안의 적만'); } return; }
}
async function resolveHinder(e){
  const h=activeHero();
  S.pending=null;
  const v=d6();
  const res=await Dice3D.open({
    kicker:'방해', title:ENEMIES[e.type].name, sub:'4+ 약화 — 방어 -1, 공격 -1',
    values:[v], math:ds=>ds[0]>=4?'<span class="hit">약화 — 방어 -1, 공격 -1</span>':'<span class="miss">효과 없음</span>'
  });
  if(res.dice[0]>=4){ e.weaken=(e.weaken||0)+1; log(`${ENEMIES[e.type].name} 약화`); }
  render();
}
function heroDetail(h){
  openModal(`<div class="mhead"><div><div class="k">영웅</div><h3>${h.name}</h3></div><button class="x" data-close>✕</button></div>
    <div style="display:flex;gap:12px">
      <div style="width:96px;height:112px;border-radius:12px;overflow:hidden;background:${h.def.bg};flex:0 0 auto">${portrait(h.id,'lg')}</div>
      <div style="flex:1;min-width:0">
        <div class="tiny" style="color:var(--gold)">${h.def.title}</div>
        <div class="mtext" style="margin-top:5px">${h.def.lore}</div>
      </div>
    </div>
    <div class="parch" style="margin-top:8px;padding:8px 6px 8px">
      <div class="hexrow">${hexStat('이동',h.def.move.fixed?h.def.move.fixed:'D6')}${hexStat('방어',h.def.def+'+')}${hexStat('체력',h.hp+'/'+h.maxhp)}${hexStat('에너지',h.energy)}</div>
      ${hpTrack(h.hp,h.maxhp)}
    </div>
    <div class="msec"><h4>무기</h4><div class="list">${h.def.weapons.map(w=>`<div class="li"><div class="tx"><b>${w.name}</b><small>사거리 ${w.range} · ${w.dice}D6 · ${w.hit}+ · ${w.tag}</small></div></div>`).join('')}</div></div>
    <div class="msec"><h4>고유 능력</h4><div class="mtext"><b>${h.def.passive.name}</b> — ${h.def.passive.desc}</div></div>
    <div class="msec"><h4>시그니처 장비</h4><div class="mtext"><b>${h.def.equip.name}</b> — ${h.def.equip.desc}</div></div>
    ${h.rewards.length?`<div class="msec"><h4>보상 · ${h.rewards.length}/${REWARD_CAP}</h4><div class="list">${h.rewards.map(r=>`<div class="li"><div class="tx"><b>${r.name}</b><small>${r.text}</small></div></div>`).join('')}</div></div>`:''}
    <div class="mfoot"><button class="btn ghost" data-close>닫기</button></div>`);
}
function enemyDetail(e){
  const d=ENEMIES[e.type];
  openModal(`<div class="mhead"><div><div class="k">${d.boss?'보스':'적'}</div><h3>${d.name}</h3></div><button class="x" data-close>✕</button></div>
    <div style="display:flex;gap:12px">
      <div style="width:96px;height:112px;border-radius:6px;overflow:hidden;background:${d.bg};flex:0 0 auto;box-shadow:0 0 0 1px rgba(201,167,94,.4) inset">${portrait(e.type,'lg')}</div>
      <div style="flex:1">
        <div class="parch" style="padding:7px 5px 6px">
          <div class="hexrow">${hexStat('체력',e.hp+'/'+e.maxhp)}${hexStat('방어',d.def)}${hexStat('이동',d.move)}${hexStat('활성',d.group)}</div>
          ${hpTrack(e.hp,e.maxhp)}
        </div>
        <div class="tiny" style="margin-top:6px">공격 ${d.dice}D6 · ${d.hit}+ · 사거리 ${d.range}</div>
      </div>
    </div>
    <div class="msec"><h4>특수 행동</h4><div class="mtext"><b>${d.specialName}</b> — ${d.specialDesc}</div></div>
    ${d.deathDesc?`<div class="msec"><h4>죽음</h4><div class="mtext">${d.deathDesc}</div></div>`:''}
    <div class="mfoot"><button class="btn ghost" data-close>닫기</button></div>`);
}

/* ---------- modals ---------- */
function openModal(html,cls){
  const m=document.getElementById('modal');
  m.innerHTML=`<div class="mbox ${cls||''}">${html}</div>`;
  m.hidden=false;
  m.onclick=ev=>{ if(ev.target===m||ev.target.closest('[data-close]')) closeModal(); };
}
function closeModal(){ const m=document.getElementById('modal'); m.hidden=true; m.innerHTML=''; }
function openRewards(){
  const h=activeHero();
  if(!h.rewards.length) return;
  openModal(`<div class="mhead"><div><div class="k">보상 카드</div><h3>사용할 카드</h3></div><button class="x" data-close>✕</button></div>
    <div class="list">${h.rewards.map((r,i)=>rewardCard(r,i,'reward')).join('')}</div>`);
  document.querySelectorAll('[data-reward]').forEach(b=>b.onclick=()=>{
    const i=+b.dataset.reward; const r=h.rewards[i];
    closeModal();
    if(r.kind==='healAlly'||r.kind==='burst'){
      S.pending={type:r.kind==='healAlly'?'flask':'burst',ridx:i};
      render();
    } else { useReward(i); }
  });
}

/* ---------- party screen ---------- */
function renderParty(){
  const slots=document.getElementById('slots');
  if(slots) slots.innerHTML=[0,1,2,3].map(i=>{
    const id=UI.party[i];
    if(!id) return `<div class="slot empty"><span class="num">${i+1}</span>＋</div>`;
    return `<div class="slot on">${portrait(id)}<div class="nm">${SHORT[id]}</div></div>`;
  }).join('');
  const grid=document.getElementById('hgrid');
  if(grid) grid.innerHTML=HEROES.map(h=>{
    const sel=UI.party.includes(h.id);
    return `<button class="hcard ${sel?'sel':''}" data-hero="${h.id}">
      <div class="art">${portrait(h.id)}<div class="tick">✓</div></div>
      <div class="nmplate"><span class="tp">HERO · ${h.title}</span><b>${h.name}</b></div>
      <div class="parch">
        <div class="hexrow">${hexStat('이동',h.move.fixed?h.move.fixed:'D6')}${hexStat('방어',h.def+'+')}${hexStat('체력',h.hp)}</div>
        ${hpTrack(h.hp,h.hp)}
        <div class="ab">${h.passive.name}</div>
      </div>
    </button>`;
  }).join('');
  document.getElementById('party-count').textContent=UI.party.length;
  document.getElementById('btn-begin').classList.toggle('dim',UI.party.length===0);
  document.querySelectorAll('[data-hero]').forEach(b=>b.onclick=()=>{
    const id=b.dataset.hero;
    const i=UI.party.indexOf(id);
    if(i>=0) UI.party.splice(i,1);
    else if(UI.party.length<4) UI.party.push(id);
    else toast('최대 4명까지 선택할 수 있다');
    sfx('tap'); renderParty();
  });
}

/* ---------- campaign ---------- */
function campaignEnc(){ return S?S.enc:(loadCampaign()?.enc??0); }
function renderCampaign(){
  const path=document.getElementById('path');
  if(!path) return;
  const cur=campaignEnc();
  const done=S?S.completed:(loadCampaign()?.completed||[]);
  path.innerHTML=ENCOUNTERS.map((e,i)=>{
    const isDone=done.includes(i);
    const isCur=!isDone&&i===cur;
    const lock=!isDone&&i>cur;
    return `<li><button class="node ${isDone?'done':''} ${isCur?'cur':''} ${lock?'lock':''}" data-node="${i}" ${lock?'disabled':''}>
      <div class="act">${e.act}</div>
      <h3>${e.name}</h3>
      <div class="obj">${e.objective}</div>
      <div class="foot">
        ${isDone?'<span class="chip gold">완료</span>':''}
        ${isCur?'<span class="chip">다음 조우</span>':''}
        ${lock?'<span class="chip">잠김</span>':''}
        <span class="chip">${e.spawns.reduce((a,s)=>a+s.at.length,0)} 적</span>
        ${isCur?'<span class="go">출발</span>':''}
      </div>
    </button></li>`;
  }).join('');
  const team=document.getElementById('teamline');
  if(team){
    const hs=S?S.heroes:UI.party.map(makeHero);
    team.innerHTML=hs.map(h=>`<div class="av">${portrait(h.id)}<i class="hp" style="width:${Math.max(0,h.hp/h.maxhp*100)}%"></i></div>`).join('');
  }
  const sub=document.getElementById('camp-sub');
  if(sub) sub.textContent=S?`${S.heroes.length}명의 영웅 · ${done.length}/5 조우 완료`:'부패가 번지는 순서를 따라 나아가세요.';
  document.querySelectorAll('[data-node]').forEach(b=>b.onclick=()=>{
    const i=+b.dataset.node;
    if(i>cur) return;
    briefEncounter(i);
  });
}
function briefEncounter(i){
  const e=ENCOUNTERS[i];
  const roster={};
  e.spawns.forEach(s=>{ roster[s.type]=(roster[s.type]||0)+s.at.length; });
  openModal(`<div class="mhead"><div><div class="k">${e.act}</div><h3>${e.name}</h3></div><button class="x" data-close>✕</button></div>
    <div class="mtext">${e.brief}</div>
    <div class="msec"><h4>목표</h4><div class="mtext"><b>${e.objective}</b></div></div>
    <div class="msec"><h4>조우 규칙</h4><div class="mtext">${e.rule}</div></div>
    <div class="msec"><h4>적 편성</h4><div class="list">${Object.keys(roster).map(t=>{
      const d=ENEMIES[t];
      return `<div class="li"><div class="av">${portrait(t)}</div><div class="tx"><b>${d.name}</b><small>${d.role} · 체력 ${d.hp} · 방어 ${d.def} · 활성 ${d.group}기</small></div><div class="n">×${roster[t]}</div></div>`;
    }).join('')}${e.objects.length?`<div class="li"><div class="av">${portrait(e.objects[0].kind)}</div><div class="tx"><b>${e.objects[0].kind==='nest'?'산란 구덩이':e.objects[0].kind==='growth'?'부패 덩굴':'보물'}</b><small>목표물 ${e.objects.length}개 · 체력 ${e.objects[0].hp}</small></div></div>`:''}</div></div>
    <div class="mfoot"><div class="mrow"><button class="btn ghost" data-close>돌아가기</button><button class="btn" data-start>전투 시작</button></div></div>`);
  document.querySelector('[data-start]').onclick=()=>{
    closeModal();
    if(!S) newCampaign(UI.party.length?UI.party:['edmark','drolf','bren','inara']);
    else startEncounter(i);
    showScreen('scr-battle');
    S.view='battle';
    startHeroTurn();
    render();
    sfx('ui');
    if(S.enc===0&&S.round===1&&S.turnIdx===0){
      setTimeout(()=>{ if(S&&!S.over) showChip('<b>카드를 탭해 에너지 +1</b><span class="act">그 에너지로 이동·공격</span>',2200); },300);
    }
  };
}

/* ---------- reward / end ---------- */
const REWARD_CAP=4;
function showRewardScreen(){
  const E=ENCOUNTERS[S.enc];
  /* 원작 규칙: 조우를 마친 시점의 취약 상태로 공개 장수가 정해진다 (휴식 회복 전 기준) */
  const anyVuln=S.heroes.some(h=>h.vulnerable);
  const heals=S.heroes.map(h=>({h,v:d3()}));
  heals.forEach(({h,v})=>healHero(h,v));
  const count=anyVuln?5:6;
  const pool=[...REWARDS].sort(()=>Math.random()-0.5).slice(0,count);
  UI.reward={pool,heals,vuln:anyVuln,turn:0,picks:S.heroes.map(()=>null)};
  const box=document.getElementById('reward-in');
  box.innerHTML=`<div class="reward-head">
      <svg class="seal" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M32 12l5 15 15 5-15 5-5 15-5-15-15-5 15-5Z" fill="currentColor" opacity=".8"/></svg>
      <div class="eyebrow">Encounter Clear</div>
      <h3>조우 완료</h3>
      <p>${E.name} — 부패의 물결을 밀어냈다</p>
    </div>
    <div class="restline">${heals.map(({h,v})=>`<span class="rl"><span class="av">${portrait(h.id)}</span><b>${h.name}</b><i>+${v}</i></span>`).join('')}</div>
    <div class="rnotice ${anyVuln?'warn':'bonus'}">${anyVuln?'취약한 영웅이 있어 <b>5장</b> 공개':'모든 영웅이 건재해 보너스 +1장 <b>(총 6장)</b>'}<span class="rprog" id="rprog"></span></div>
    <div class="msec"><h4>보상 카드 펼치기 · 영웅마다 1장</h4>
      <div class="horder" id="horder"></div>
      <div class="rgrid" id="rpool"></div>
    </div>
    <div class="mfoot rfoot"><p class="tiny" id="reward-hint"></p>
      <button class="btn" id="btn-next" disabled>${S.enc+1>=ENCOUNTERS.length?'캠페인 마무리':'다음 조우'}</button></div>`;
  renderReward();
  document.getElementById('btn-next').onclick=()=>{
    if(!S.heroes.every((h,i)=>UI.reward.picks[i])){ toast('영웅 모두가 한 장씩 받아야 진행할 수 있어요'); sfx('miss'); return; }
    finishEncounter();
  };
  showScreen('scr-reward');
  renderCampaign();
}
function renderReward(){
  const R=UI.reward; if(!R) return;
  const done=S.heroes.every((h,i)=>R.picks[i]);
  const finalNext=S.enc+1>=ENCOUNTERS.length;
  const bar=document.getElementById('horder');
  if(bar){
    bar.innerHTML=S.heroes.map((h,i)=>{
      const p=R.picks[i], cur=!done&&i===R.turn, full=h.rewards.length>=REWARD_CAP;
      return `<button type="button" class="hchip${cur?' on':''}${p?' done':''}" data-hero="${i}">
        <span class="av">${portrait(h.id)}</span>
        <span class="tx"><b>${h.name}</b><small>${p?`✔ ${p.name}`:(cur?'선택 중':'대기 중')}</small></span>
        <span class="st">${p?'✔':(full?'가득':'')}</span>
      </button>`;
    }).join('');
    bar.querySelectorAll('[data-hero]').forEach(b=>b.onclick=()=>{
      const i=+b.dataset.hero;
      if(R.picks[i]){ toast(`${S.heroes[i].name}은(는) 이미 이번 보상을 받았어요`); sfx('miss'); return; }
      if(done) return;
      R.turn=i; renderReward(); sfx('ui');
    });
  }
  const grid=document.getElementById('rpool');
  if(grid){
    grid.innerHTML=R.pool.map((r,i)=>{
      const owner=R.picks.findIndex(p=>p&&p.id===r.id);
      const q=RARITY[r.id]||'common';
      const kind=r.kind==='burst'?'공격':(r.kind==='healSelf'||r.kind==='healAlly')?'회복':'지원';
      return `<button type="button" class="rcard q-${q}${owner>=0?' off':''}" data-pick="${i}"${owner>=0?' aria-disabled="true"':''}>
        <div class="rh"><span>${RARITY_NAME[q]}</span><span>· ${kind}</span><span class="dots">${'<i></i>'.repeat(RARITY_DOTS[q])}</span>${owner>=0?`<span class="rhown">✔ ${S.heroes[owner].name}</span>`:''}</div>
        <div class="parch"><b>${r.name}</b><small>${r.text}</small></div>
      </button>`;
    }).join('');
    grid.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>pickRewardCard(+b.dataset.pick));
  }
  const left=S.heroes.filter((h,i)=>!R.picks[i]).length;
  const prog=document.getElementById('rprog');
  if(prog) prog.textContent=`· ${S.heroes.length-left}/${S.heroes.length} 수령`;
  const hint=document.getElementById('reward-hint');
  if(hint) hint.innerHTML=done
    ? '✔ 모든 영웅이 이번 조우 보상을 받았어요. 남은 카드는 버려집니다.'
    : `<b>${S.heroes[R.turn].name}</b> 차례 — 카드를 누르면 바로 지급됩니다. 아직 받지 않은 영웅을 눌러 순서를 바꿀 수 있어요. 영웅당 최대 ${REWARD_CAP}장.`;
  const nx=document.getElementById('btn-next');
  if(nx){
    nx.disabled=!done;
    nx.textContent=done?(finalNext?'캠페인 마무리':'다음 조우'):'모두 받으면 진행';
  }
}
function pickRewardCard(i){
  const R=UI.reward; if(!R) return;
  if(S.heroes.every((h,j)=>R.picks[j])){ toast('모든 영웅이 이번 조우 보상을 받았어요'); sfx('miss'); return; }
  const r=R.pool[i]; if(!r) return;
  const owner=R.picks.findIndex(p=>p&&p.id===r.id);
  if(owner>=0){ toast(`이미 ${S.heroes[owner].name}이(가) 가져간 카드예요`); sfx('miss'); return; }
  const idx=R.turn, h=S.heroes[idx];
  const give=()=>{
    R.picks[idx]=r;
    const nx=S.heroes.findIndex((x,j)=>!R.picks[j]);
    if(nx>=0) R.turn=nx;
    renderReward();
    sfx('coin');
  };
  if(h.rewards.length>=REWARD_CAP){ replaceRewardFor(h,r,give,{cancelLabel:'취소 · 다른 카드 고르기'}); return; }
  giveReward(h,r);
  give();
}
function giveReward(h,reward){
  h.rewards.push({...reward});
  closeModal();
  log(`${h.name}이(가) ${reward.name} 획득 — 보상 ${h.rewards.length}/${REWARD_CAP}`);
}
function replaceRewardFor(h,reward,cb,opts){
  const o=opts||{};
  openModal(`<div class="mhead"><div><div class="k">보상 교체 · ${h.rewards.length}/${REWARD_CAP}장</div><h3>${h.name}</h3></div><button class="x" data-close>✕</button></div>
    <div class="mtext">보상 카드는 영웅마다 <b>${REWARD_CAP}장</b>까지입니다. 새 카드 <b>${reward.name}</b>을(를) 받으려면 버릴 카드를 하나 고르세요.</div>
    <div class="msec"><h4>새로 받을 카드</h4><div class="rgrid">${rewardCard(reward,0,'',true)}</div></div>
    <div class="msec"><h4>버릴 카드</h4><div class="list">${h.rewards.map((r,i)=>`<button class="li" data-drop="${i}" style="text-align:left"><div class="tx"><b>${r.name}</b><small>${r.text}</small></div><div class="n">버리기</div></button>`).join('')}</div></div>
    <div class="mfoot"><div class="mrow"><button class="btn ghost" data-cancel>${o.cancelLabel||'취소'}</button></div></div>`);
  document.querySelectorAll('[data-drop]').forEach(b=>b.onclick=()=>{
    const i=+b.dataset.drop, dropped=h.rewards[i];
    h.rewards[i]={...reward};
    closeModal();
    log(`${h.name}이(가) ${dropped.name}을(를) 버리고 ${reward.name} 획득 — 보상 ${h.rewards.length}/${REWARD_CAP}`);
    cb(h);
  });
  const c=document.querySelector('[data-cancel]');
  if(c) c.onclick=()=>{ if(o.onCancel) o.onCancel(); else closeModal(); };
}
function showDefeat(){
  openModal(`<div class="mhead"><div><div class="k">여정 중단</div><h3>파티가 쓰러졌다</h3></div></div>
    <div class="mtext">비취 수도원의 부패가 영웅들을 삼켰다. 조우를 다시 시작할 수 있다.</div>
    <div class="mfoot"><div class="mrow"><button class="btn ghost" data-camp>캠페인으로</button><button class="btn" data-retry>조우 재시작</button></div></div>`);
  document.querySelector('[data-retry]').onclick=()=>{
    closeModal();
    S.heroes.forEach(h=>{ h.hp=Math.max(1,Math.ceil(h.maxhp/2)); h.vulnerable=false; });
    startEncounter(S.enc); showScreen('scr-battle'); startHeroTurn(); render();
  };
  document.querySelector('[data-camp]').onclick=()=>{
    closeModal(); S.over=null; S.busy=false; S.heroes.forEach(h=>{ if(h.hp<=0) h.hp=1; });
    showScreen('scr-campaign'); renderCampaign();
  };
}
function showCampaignEnd(){
  openModal(`<div class="mhead"><div><div class="k">캠페인 완료</div><h3>영원샘의 심장</h3></div></div>
    <div class="mtext">겔거스 퍼스트가 쓰러지고 비취 수도원의 물이 다시 맑아진다. 다섯 조우를 모두 통과했다.</div>
    <div class="mfoot"><button class="btn" data-again>새 여정</button></div>`);
  document.querySelector('[data-again]').onclick=()=>{ closeModal(); localStorage.removeItem(SAVE_KEY); S=null; UI.party=['edmark','drolf','bren','inara']; showScreen('scr-party'); renderParty(); };
}

/* ---------- bestiary ---------- */
function renderBestiary(){
  const box=document.getElementById('bestiary-in');
  if(!box) return;
  let list='';
  if(UI.tab==='heroes'){
    list=HEROES.map(h=>`<div class="beast"><div class="av">${portrait(h.id)}</div><div class="tx">
      <div class="k">HERO · ${h.title}</div><b>${h.name}</b>
      <div class="parch"><div class="hexrow">${hexStat('이동',h.move.fixed?h.move.fixed:'D6')}${hexStat('방어',h.def+'+')}${hexStat('체력',h.hp)}</div>${hpTrack(h.hp,h.hp)}</div>
      <p>${h.lore}</p>
      <p style="color:#c9b88a">${h.passive.name} — ${h.passive.desc}</p>
      <p style="color:#9cab9e">${h.equip.name} — ${h.equip.desc}</p>
    </div></div>`).join('');
  }else{
    const keys=UI.tab==='enemies'?Object.keys(ENEMIES).filter(k=>!BOSSES.includes(k)):BOSSES;
    list=keys.map(k=>{ const d=ENEMIES[k];
      return `<div class="beast"><div class="av">${portrait(k)}</div><div class="tx">
        <div class="k">${d.boss?'BOSS':'ENEMY'} · ${d.role}</div><b>${d.name}</b>
        <div class="parch"><div class="hexrow">${hexStat('체력',d.hp)}${hexStat('방어',d.def)}${hexStat('이동',d.move)}${hexStat('활성',d.group)}</div></div>
        <p>${d.specialName} — ${d.specialDesc}</p>
        ${d.deathDesc?`<p style="color:#c9b88a">${d.deathDesc}</p>`:''}
      </div></div>`;
    }).join('');
  }
  box.innerHTML=list + (UI.tab!=='heroes'?`<p class="tiny center" style="margin-top:12px">수도원의 부패 — 너글의 추종자들</p>`:'');
}

/* ---------- rules / menu ---------- */
function openRules(){
  openModal(`<div class="mhead"><div><div class="k">규칙</div><h3>다크워터 핵심 규칙</h3></div><button class="x" data-close>✕</button></div>
    <div class="mtext">
      <p><b>에너지</b> — 영웅은 턴마다 이동·공격·지원 카드 3장을 새로 받는다. 카드를 <b>소모</b>하면 에너지 1을 얻고, 행동은 에너지 1을 쓴다. 행동은 에너지가 있는 한 여러 번 할 수 있다.</p>
      <p style="margin-top:8px"><b>질주</b> — 에너지 2로 주사위 없이 6헥스 이동.</p>
      <p style="margin-top:8px"><b>공격</b> — 무기 주사위를 굴려 명중치 이상이면 1히트, 6은 치명타로 2히트. 적의 방어만큼 히트를 깎고 남은 만큼 피해.</p>
      <p style="margin-top:8px"><b>방어</b> — 적이 공격하면 히트마다 방어 굴림. 방어 수치 이상이면 막는다.</p>
      <p style="margin-top:8px"><b>취약</b> — 체력 0이 되면 쓰러지지 않고 취약이 되어 카드가 발버둥·방해·엄호로 뒤집힌다. 취약 상태에서 또 피해를 받으면 카드가 감염되어 비용이 2가 된다.</p>
      <p style="margin-top:8px"><b>오염</b> — 오염 상태에서는 발버둥(에너지 1)으로만 벗어날 수 있다.</p>
      <p style="margin-top:8px"><b>적 턴</b> — 영웅 한 명의 턴이 끝날 때마다 가장 가까운 적 그룹이 활성화된다. 라운드가 바뀌면 검은 → 붉은 → 오염의 조류 순으로 행동 주사위가 바뀐다.</p>
      <p style="margin-top:8px"><b>조우</b> — 목표를 달성하면 D3 휴식 회복과 함께 보상 카드를 펼친다. 파티에 취약한 영웅이 하나라도 있으면 <b>5장</b>, 모두 건재하면 보너스로 <b>6장</b>을 공개하고, 영웅이 돌아가며 각자 <b>1장</b>씩 고른다. 영웅 한 명이 보유할 수 있는 보상 카드는 <b>최대 4장</b> — 가득 차면 기존 카드 하나를 버리고 교체한다. 진행은 자동 저장된다.</p>
    </div>
    <div class="mfoot"><button class="btn ghost" data-close>닫기</button></div>`);
}
function openMenu(){
  openModal(`<div class="mhead"><div><div class="k">메뉴</div><h3>${ENCOUNTERS[S.enc].name}</h3></div><button class="x" data-close>✕</button></div>
    <div class="msec"><h4>캐릭터 아트</h4>${artSwitch('wide')}<p class="tiny" style="margin-top:6px">보드 위 피규어와 초상화가 곧바로 바뀝니다. 선택은 저장됩니다.</p></div>
    <div class="mfoot">
      <button class="btn" data-close>계속하기</button>
      <button class="btn ghost" data-rules>규칙 보기</button>
      <button class="btn ghost" data-restart>조우 재시작</button>
      <button class="btn ghost" data-quit>캠페인으로</button>
    </div>`);
  document.querySelector('[data-rules]').onclick=()=>{ closeModal(); openRules(); };
  document.querySelector('[data-restart]').onclick=()=>{ closeModal(); startEncounter(S.enc); render(); };
  document.querySelector('[data-quit]').onclick=()=>{ closeModal(); showScreen('scr-campaign'); renderCampaign(); };
}

/* ---------- init ---------- */
function init(){
  document.getElementById('artdefs').innerHTML=artSymbols();
  document.addEventListener('click',e=>{
    const b=e.target&&e.target.closest?e.target.closest('.artsw button'):null;
    if(b){ e.preventDefault(); setArtStyle(b.dataset.art); }
  });
  document.querySelectorAll('[data-artsw]').forEach(el=>{ el.innerHTML=artSwitch(el.dataset.wide?'wide':''); });
  syncArtSwitch();
  renderParty(); renderCampaign(); renderBestiary();

  document.getElementById('btn-new').onclick=()=>{ sfx('ui'); UI.party=['edmark','drolf','bren','inara']; showScreen('scr-party'); renderParty(); };
  document.getElementById('btn-continue').onclick=()=>{
    const d=loadCampaign();
    if(!d){ toast('저장된 여정이 없다'); return; }
    sfx('ui');
    continueCampaign();
    showScreen('scr-campaign');
    renderCampaign();
  };
  document.getElementById('btn-bestiary').onclick=()=>{ sfx('ui'); showScreen('scr-bestiary'); renderBestiary(); };
  document.getElementById('btn-camp-bestiary').onclick=()=>{ showScreen('scr-bestiary'); renderBestiary(); };
  document.getElementById('btn-recommend').onclick=()=>{ UI.party=['edmark','drolf','bren','inara']; sfx('ui'); renderParty(); };
  document.getElementById('btn-begin').onclick=()=>{
    if(!UI.party.length){ toast('영웅을 한 명 이상 고르세요'); return; }
    sfx('ui');
    newCampaign(UI.party.slice());
    showScreen('scr-campaign');
    renderCampaign();
  };
  document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>{
    const to=b.dataset.back;
    if(to==='title'){ showScreen('scr-title'); }
    sfx('ui');
  });
  document.getElementById('btn-menu').onclick=()=>{ if(S) openMenu(); };
  loadSideState(); syncSidePanel();
  document.getElementById('btn-side').onclick=()=>{ sfx('ui'); setSidePanel(!sideOpen); };
  document.getElementById('btn-side-close').onclick=()=>{ sfx('ui'); setSidePanel(false); };
  document.getElementById('side-scrim').onclick=()=>{ setSidePanel(false); };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&sideOpen&&document.getElementById('modal').hidden){ setSidePanel(false); }
  });
  document.querySelectorAll('#btabs button').forEach(b=>b.onclick=()=>{
    UI.tab=b.dataset.tab;
    document.querySelectorAll('#btabs button').forEach(x=>x.classList.toggle('on',x===b));
    renderBestiary();
  });
  bindBattle();
  const saved=loadCampaign();
  const cb=document.getElementById('btn-continue');
  if(saved&&saved.party&&saved.party.length){
    cb.innerHTML=`이어서 하기 · ${ENCOUNTERS[Math.min(saved.enc,4)].act}`;
  }else{
    cb.classList.add('dim');
  }
}
init();
