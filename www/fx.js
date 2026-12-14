/* ============================================================
   DARKWATER — board feel: hops, lunges, projectiles, impacts
   ============================================================ */
const FX=(function(){
  const NS='http://www.w3.org/2000/svg';
  const layer=()=>document.getElementById('fx');
  function boardOn(){
    const b=document.getElementById('scr-battle');
    return !!(b && b.classList.contains('on') && layer());
  }
  function el(tag,attrs,parent){
    const e=document.createElementNS(NS,tag);
    if(attrs) for(const k in attrs) e.setAttribute(k,attrs[k]);
    if(parent) parent.appendChild(e);
    return e;
  }
  function tokEl(kind,id){ return document.querySelector('#map [data-tok="'+kind+':'+id+'"]'); }
  const ease=t=>t<0.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  function raf(ms,fn){
    return new Promise(res=>{
      const t0=performance.now();
      function step(t){
        let k=Math.min(1,(t-t0)/(ms||1));
        fn(k);
        if(k<1) requestAnimationFrame(step); else res();
      }
      requestAnimationFrame(step);
    });
  }

  /* ---------- dust / impact rings ---------- */
  function dust(c,r,scale){
    if(!boardOn()) return;
    const p=px(c,r);
    const g=el('g',{transform:`translate(${p.x},${p.y})`},layer());
    const e=el('ellipse',{cx:0,cy:r0(),rx:6,ry:3,fill:'none',stroke:'rgba(226,238,222,.55)','stroke-width':1.5},g);
    function r0(){ return 9; }
    const t0=performance.now();
    function anim(t){
      const k=Math.min(1,(t-t0)/420);
      e.setAttribute('rx',(6+k*16*(scale||1)).toFixed(1));
      e.setAttribute('ry',(3+k*7*(scale||1)).toFixed(1));
      e.setAttribute('opacity',(0.6*(1-k)).toFixed(2));
      if(k<1) requestAnimationFrame(anim); else g.remove();
    }
    requestAnimationFrame(anim);
  }

  /* ---------- token hop along hex cells ---------- */
  async function moveTok(kind,id,cells,msPerCell,opts){
    const t=tokEl(kind,id);
    if(!t||!boardOn()||!cells||cells.length<2) return null;
    const base=t.getAttribute('transform')||'';
    const per=msPerCell||100;
    let last=cells[0];
    for(let i=1;i<cells.length;i++){
      const a=px(last.c,last.r), b=px(cells[i].c,cells[i].r);
      await raf(per,(k)=>{
        const e2=ease(k);
        const lift=Math.sin(Math.PI*k)*(opts&&opts.lift||15);
        const sc=1+Math.sin(Math.PI*k)*0.07;
        const x=a.x+(b.x-a.x)*e2, y=a.y+(b.y-a.y)*e2;
        t.setAttribute('transform',`translate(${x.toFixed(1)},${y.toFixed(1)}) translate(0,${(-lift).toFixed(1)}) scale(${sc.toFixed(3)})`);
      });
      dust(cells[i].c,cells[i].r,1);
      sfx('step');
      last=cells[i];
    }
    t.setAttribute('transform',base);
    return true;
  }

  /* ---------- melee lunge ---------- */
  async function lunge(kind,id,fromC,fromR,toC,toR,ms){
    const t=tokEl(kind,id);
    if(!t||!boardOn()) return;
    const base=t.getAttribute('transform')||'';
    const a=px(fromC,fromR), b=px(toC,toR);
    const dx=(b.x-a.x)*0.46, dy=(b.y-a.y)*0.46;
    const dur=ms||240;
    await raf(dur,k=>{
      const p=k<0.42?ease(k/0.42):1-ease((k-0.42)/0.58);
      t.setAttribute('transform',`translate(${(a.x+dx*p).toFixed(1)},${(a.y+dy*p).toFixed(1)}) translate(0,${(-Math.sin(Math.PI*k)*6).toFixed(1)}) scale(${(1+0.06*p).toFixed(3)})`);
    });
    t.setAttribute('transform',base);
  }

  /* ---------- slash arc ---------- */
  function slash(c,r,fromPx){
    if(!boardOn()) return;
    const p=px(c,r);
    const ang=fromPx?Math.atan2(p.y-fromPx.y,p.x-fromPx.x)*180/Math.PI:0;
    const g=el('g',{class:'fxslash',transform:`translate(${p.x},${p.y}) rotate(${ang})`},layer());
    el('defs',{},g).innerHTML='';
    const grad=el('linearGradient',{id:'slashg',x1:'0',y1:'0',x2:'1',y2:'0'},g);
    el('stop',{offset:'0','stop-color':'#fff8e2'},grad);
    el('stop',{offset:'1','stop-color':'#ffb07a'},grad);
    [-9,3,14].forEach((off,i)=>{
      el('path',{
        d:`M ${-24+off*0.2} ${-20+off} Q ${12+off*0.3} ${-4+off*0.4} ${-24+off*0.2} ${20+off*0.6}`,
        fill:'none',stroke:'url(#slashg)','stroke-width':i===1?4.6:2.8,'stroke-linecap':'round',
        opacity:i===1?1:.75, style:`animation-delay:${i*40}ms`
      },g);
    });
    const f=el('circle',{r:4,fill:'rgba(255,244,220,.9)'},g);
    raf(300,k=>{ f.setAttribute('r',(4+k*22).toFixed(1)); f.setAttribute('opacity',(0.9*(1-k)).toFixed(2)); });
    setTimeout(()=>g.remove(),700);
  }

  /* ---------- projectile ---------- */
  function projectile(fromC,fromR,toC,toR,kind){
    if(!boardOn()) return wait(0);
    const a=px(fromC,fromR), b=px(toC,toR);
    const g=el('g',{},layer());
    const isMagic=(kind==='마법'||kind==='물'||kind==='독');
    const trail=[];
    for(let i=1;i<=4;i++) trail.push(el('circle',{r:4.4-i*0.7,fill:isMagic?'#8fe6f0':'#e8d9b0',opacity:0},g));
    let body;
    if(kind==='원거리'){
      body=el('g',{},g);
      el('ellipse',{cx:-6,cy:0,rx:16,ry:4,fill:'rgba(239,215,156,.12)'},body);
      el('line',{x1:-24,y1:0,x2:0,y2:0,stroke:'#8a7038','stroke-width':3.4,'stroke-linecap':'round'},body);
      el('line',{x1:-24,y1:0,x2:-2,y2:0,stroke:'#f2e6c4','stroke-width':1.8,'stroke-linecap':'round'},body);
      el('path',{d:'M 2 0 l -9 -5 l 0 10 z',fill:'#fff8e2',stroke:'#c9a75e','stroke-width':.8},body);
      el('path',{d:'M -24 0 l -6 -5 M -24 0 l -6 5',stroke:'#e8d9b0','stroke-width':2,'stroke-linecap':'round',fill:'none'},body);
    }else{
      body=el('g',{},g);
      const c=kind==='물'?'#7fe4f0':kind==='독'?'#b7d858':'#c8a6ff';
      el('circle',{r:13,fill:c,opacity:.22},body);
      el('circle',{r:7.5,fill:c,opacity:.75},body);
      el('circle',{r:4,fill:'#ffffff',opacity:.95},body);
    }
    const ang=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
    const arc=isMagic?20:11;
    const dur=kind==='원거리'?235:310;
    const at=k=>{
      const e=ease(k);
      return [a.x+(b.x-a.x)*e, a.y+(b.y-a.y)*e-Math.sin(Math.PI*k)*arc];
    };
    return raf(dur,k=>{
      const [x,y]=at(k);
      body.setAttribute('transform',`translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${ang.toFixed(1)})`);
      trail.forEach((t,i)=>{
        const kk=Math.max(0,k-0.05*(i+1));
        const [tx,ty]=at(kk);
        t.setAttribute('cx',tx.toFixed(1));
        t.setAttribute('cy',ty.toFixed(1));
        t.setAttribute('opacity',(0.4*(1-i/5)*Math.min(1,k*4)).toFixed(2));
      });
    }).then(()=>{ g.remove(); });
  }

  /* ---------- hit impact ---------- */
  function hit(c,r,opts){
    if(!boardOn()) return wait(0);
    const o=opts||{};
    const p=px(c,r);
    const g=el('g',{transform:`translate(${p.x},${p.y})`},layer());
    const flash=el('circle',{r:8,fill:o.block?'rgba(140,240,220,.5)':'rgba(255,110,80,.55)'},g);
    const ring=el('circle',{r:8,fill:'none',stroke:o.block?'#8ff0d8':'#ffb199','stroke-width':2,opacity:.9},g);
    raf(330,k=>{
      flash.setAttribute('r',(8+k*26).toFixed(1));
      flash.setAttribute('opacity',(0.55*(1-k)).toFixed(2));
      ring.setAttribute('r',(8+k*20).toFixed(1));
      ring.setAttribute('opacity',(0.9*(1-k)).toFixed(2));
    });
    if(!o.block){
      for(let i=0;i<7;i++){
        const ang=(i/7)*Math.PI*2+Math.random()*0.5;
        const sp=14+Math.random()*16;
        const ln=el('line',{x1:0,y1:0,x2:0,y2:0,stroke:i%2?'#ffdf9e':'#ff8f72','stroke-width':1.8,'stroke-linecap':'round',opacity:.9},g);
        raf(300,k=>{
          const d=sp*k;
          ln.setAttribute('x2',(Math.cos(ang)*d).toFixed(1));
          ln.setAttribute('y2',(Math.sin(ang)*d).toFixed(1));
          ln.setAttribute('opacity',(0.9*(1-k)).toFixed(2));
        });
      }
    }
    setTimeout(()=>g.remove(),480);
    if(!o.noShake){
      const mf=document.querySelector('.map-frame');
      if(mf){ mf.classList.remove('shake'); void mf.offsetWidth; mf.classList.add('shake'); setTimeout(()=>mf.classList.remove('shake'),330); }
    }
    if(o.text) text(c,r,o.text,o.cls||'');
    return wait(o.block?200:260);
  }

  /* ---------- token recoil ---------- */
  async function recoil(kind,id,dx,dy,ms){
    const t=tokEl(kind,id);
    if(!t||!boardOn()) return;
    const base=t.getAttribute('transform')||'';
    const m=/translate\(([-\d.]+),([-\d.]+)\)/.exec(base);
    const x=m?parseFloat(m[1]):0, y=m?parseFloat(m[2]):0;
    const ang=Math.atan2(dy,dx);
    const d=Math.hypot(dx,dy)||1;
    await raf(ms||200,k=>{
      const p=k<0.3?k/0.3:1-(k-0.3)/0.7;
      const ox=Math.cos(ang)*d*0.35*p, oy=Math.sin(ang)*d*0.35*p;
      t.setAttribute('transform',`translate(${(x+ox).toFixed(1)},${(y+oy).toFixed(1)}) rotate(${(p*7).toFixed(2)}) scale(${(1-0.06*p).toFixed(3)})`);
    });
    t.setAttribute('transform',base);
  }

  /* ---------- floating number ---------- */
  function text(c,r,txt,cls){
    if(!boardOn()) return;
    const p=px(c,r);
    const t=el('text',{
      x:p.x,y:p.y-30,'text-anchor':'middle',class:'fxtext',
      'font-size':cls==='crit'?31:cls==='big'?27:24,
      fill:cls==='good'?'#8ff0c8':cls==='warn'?'#f0d79c':cls==='crit'?'#ffe9ad':cls==='critdmg'?'#ffd15c':'#ffd9cf'
    },layer());
    t.textContent=txt;
    setTimeout(()=>t.remove(),1100);
  }

  /* ---------- death scatter ---------- */
  function burst(c,r,color){
    if(!boardOn()) return;
    const p=px(c,r);
    const g=el('g',{transform:`translate(${p.x},${p.y})`},layer());
    const col=color||'#9fbf5a';
    const ring=el('circle',{r:5,fill:'none',stroke:col,'stroke-width':2,opacity:.85},g);
    raf(380,k=>{
      ring.setAttribute('r',(5+k*26).toFixed(1));
      ring.setAttribute('opacity',(0.85*(1-k)).toFixed(2));
    });
    for(let i=0;i<9;i++){
      const ang=Math.random()*Math.PI*2, sp=8+Math.random()*22;
      const dot=el('circle',{r:1.2+Math.random()*2.2,fill:col},g);
      raf(420,k=>{
        const d=sp*k;
        dot.setAttribute('cx',(Math.cos(ang)*d).toFixed(1));
        dot.setAttribute('cy',(Math.sin(ang)*d-Math.sin(Math.PI*k)*8).toFixed(1));
        dot.setAttribute('opacity',(1-k).toFixed(2));
      });
    }
    setTimeout(()=>g.remove(),560);
  }

  function clear(){ const l=layer(); if(l) l.innerHTML=''; }
  function ready(){ return boardOn(); }
  return {moveTok,lunge,slash,projectile,hit,recoil,text,dust,burst,clear,ready,raf,wait};
})();
