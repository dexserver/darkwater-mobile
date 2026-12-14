/* ============================================================
   DARKWATER — 3D felt dice tray (real physics, no libraries)
   ============================================================ */
const Dice3D=(function(){
  /* ---- world ---- */
  const HS=0.255;                 // die half size
  const TW=1.72, TD=1.58;         // tray half extent (x,z)
  const RIMH=0.30, RIMO=0.24;
  const GRAV=16.5;
  const EYE=[0,7.40,5.90], TGT=[0,0,0.0], FOV=41*Math.PI/180;
  const LIGHT=(function(){ const v=[-0.42,0.92,0.34], l=Math.hypot(...v); return v.map(x=>x/l); })();

  const FACES=[
    {v:6,n:[0,1,0], u:[1,0,0],  w:[0,0,1]},
    {v:1,n:[0,-1,0],u:[1,0,0],  w:[0,0,-1]},
    {v:3,n:[1,0,0], u:[0,0,-1], w:[0,1,0]},
    {v:4,n:[-1,0,0],u:[0,0,1],  w:[0,1,0]},
    {v:2,n:[0,0,1], u:[1,0,0],  w:[0,1,0]},
    {v:5,n:[0,0,-1],u:[-1,0,0], w:[0,1,0]}
  ];
  const PIPS={
    1:[[0,0]],
    2:[[-1,-1],[1,1]],
    3:[[-1,-1],[0,0],[1,1]],
    4:[[-1,-1],[1,-1],[-1,1],[1,1]],
    5:[[-1,-1],[1,-1],[0,0],[-1,1],[1,1]],
    6:[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]]
  };

  /* ---- vec / quat ---- */
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>{ const l=Math.hypot(a[0],a[1],a[2])||1; return [a[0]/l,a[1]/l,a[2]/l]; };
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const mulS=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
  const lerp=(a,b,t)=>a+(b-a)*t;
  const rand=(a,b)=>a+Math.random()*(b-a);

  function qMul(a,b){
    const [aw,ax,ay,az]=a,[bw,bx,by,bz]=b;
    return [aw*bw-ax*bx-ay*by-az*bz, aw*bx+ax*bw+ay*bz-az*by,
            aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw];
  }
  function qNorm(q){ const l=Math.hypot(q[0],q[1],q[2],q[3])||1; return [q[0]/l,q[1]/l,q[2]/l,q[3]/l]; }
  function qRot(q,v){
    const [w,x,y,z]=q, [vx,vy,vz]=v;
    const tx=2*(y*vz-z*vy), ty=2*(z*vx-x*vz), tz=2*(x*vy-y*vx);
    return [vx+w*tx+(y*tz-z*ty), vy+w*ty+(z*tx-x*tz), vz+w*tz+(x*ty-y*tx)];
  }
  function qAxis(ax,ay,az,ang){
    const s=Math.sin(ang/2), l=Math.hypot(ax,ay,az)||1;
    return [Math.cos(ang/2), ax/l*s, ay/l*s, az/l*s];
  }
  function qFromTo(from,to){
    const d=dot(from,to);
    if(d>0.99999) return [1,0,0,0];
    if(d<-0.99999){
      let ax=cross(from,[1,0,0]);
      if(Math.hypot(...ax)<1e-4) ax=cross(from,[0,1,0]);
      return qAxis(ax[0],ax[1],ax[2],Math.PI);
    }
    const ax=cross(from,to);
    return qAxis(ax[0],ax[1],ax[2],Math.acos(Math.max(-1,Math.min(1,d))));
  }
  function qSlerp(a,b,t){
    let d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3];
    let bb=b.slice();
    if(d<0){ d=-d; bb=bb.map(x=>-x); }
    if(d>0.9995) return qNorm([lerp(a[0],bb[0],t),lerp(a[1],bb[1],t),lerp(a[2],bb[2],t),lerp(a[3],bb[3],t)]);
    const th=Math.acos(d), s=Math.sin(th);
    const w1=Math.sin((1-t)*th)/s, w2=Math.sin(t*th)/s;
    return qNorm([a[0]*w1+bb[0]*w2, a[1]*w1+bb[1]*w2, a[2]*w1+bb[2]*w2, a[3]*w1+bb[3]*w2]);
  }
  const easeOut=t=>1-Math.pow(1-t,3);

  /* ---- camera ---- */
  function makeCam(w,h){
    const f=norm(sub(TGT,EYE)), r=norm(cross(f,[0,1,0])), u=cross(r,f);
    /* unit-focal projection of the outer rim corners -> fit the tray to the canvas */
    let minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9;
    [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([sx,sz])=>{
      const x=sx*(TW+RIMO), z=sz*(TD+RIMO);
      [0,RIMH+0.04].forEach(y=>{
        const d=sub([x,y,z],EYE);
        const X=dot(d,r)/Math.max(0.1,dot(d,f));
        const Y=dot(d,u)/Math.max(0.1,dot(d,f));
        minX=Math.min(minX,X); maxX=Math.max(maxX,X);
        minY=Math.min(minY,Y); maxY=Math.max(maxY,Y);
      });
    });
    const focal=Math.min((w*0.98)/(maxX-minX),(h*0.98)/(maxY-minY));
    const cx=w/2-focal*(minX+maxX)/2;
    const cy=h/2+focal*(minY+maxY)/2;
    return {f,r,u,focal,cx,cy};
  }
  function proj(p,C){
    const d=sub(p,EYE);
    const X=dot(d,C.r), Y=dot(d,C.u), Z=Math.max(0.08,dot(d,C.f));
    return [C.cx+X/Z*C.focal, C.cy-Y/Z*C.focal, Z];
  }

  /* ---- sound ---- */
  let noiseBuf=null;
  function clack(vol){
    try{
      if(!window.AudioContext&&!window.webkitAudioContext) return;
      if(!AC) AC=new (window.AudioContext||window.webkitAudioContext)();
      if(AC.state==='suspended') AC.resume();
      if(!noiseBuf){
        const n=Math.floor(AC.sampleRate*0.09);
        noiseBuf=AC.createBuffer(1,n,AC.sampleRate);
        const d=noiseBuf.getChannelData(0);
        for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/n,2.6);
      }
      const t=AC.currentTime;
      const src=AC.createBufferSource(); src.buffer=noiseBuf;
      const bp=AC.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=1500+Math.random()*900; bp.Q.value=1.1;
      const g=AC.createGain(); g.gain.value=Math.min(0.22,0.05+vol*0.16);
      g.gain.exponentialRampToValueAtTime(0.0001,t+0.11);
      src.connect(bp); bp.connect(g); g.connect(AC.destination);
      src.start(t); src.stop(t+0.12);
      /* wooden knock body */
      const o=AC.createOscillator(), g2=AC.createGain();
      o.type='triangle'; o.frequency.setValueAtTime(180+Math.random()*120,t);
      o.frequency.exponentialRampToValueAtTime(90,t+0.08);
      g2.gain.value=Math.min(0.12,0.03+vol*0.09);
      g2.gain.exponentialRampToValueAtTime(0.0001,t+0.1);
      o.connect(g2); g2.connect(AC.destination); o.start(t); o.stop(t+0.11);
    }catch(e){}
  }
  function whoosh(){
    try{
      if(!window.AudioContext&&!window.webkitAudioContext) return;
      if(!AC) AC=new (window.AudioContext||window.webkitAudioContext)();
      if(AC.state==='suspended') AC.resume();
      const t=AC.currentTime, n=Math.floor(AC.sampleRate*0.26);
      const b=AC.createBuffer(1,n,AC.sampleRate), d=b.getChannelData(0);
      for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*(1-i/n);
      const src=AC.createBufferSource(); src.buffer=b;
      const bp=AC.createBiquadFilter(); bp.type='bandpass';
      bp.frequency.setValueAtTime(500,t); bp.frequency.linearRampToValueAtTime(2600,t+0.22);
      const g=AC.createGain(); g.gain.value=0.07; g.gain.exponentialRampToValueAtTime(0.0001,t+0.25);
      src.connect(bp); bp.connect(g); g.connect(AC.destination); src.start(t); src.stop(t+0.27);
    }catch(e){}
  }

  /* ---- one simulation ---- */
  function Sim(cv){
    this.cv=cv; this.ctx=cv.getContext('2d');
    this.dice=[]; this.rings=[]; this.thrown=false; this.settling=false;
    this.next=0; this.bg=null; this.w=0; this.h=0; this.dpr=1; this.timeScale=1;
  }
  Sim.prototype.resize=function(){
    const r=this.cv.getBoundingClientRect();
    const dpr=Math.min(2.5,window.devicePixelRatio||1);
    this.w=Math.max(1,r.width); this.h=Math.max(1,r.height); this.dpr=dpr;
    this.cv.width=Math.round(this.w*dpr); this.cv.height=Math.round(this.h*dpr);
    this.C=makeCam(this.w,this.h);
    this.buildBg();
  };
  Sim.prototype.buildBg=function(){
    const b=document.createElement('canvas');
    b.width=this.cv.width; b.height=this.cv.height;
    const x=b.getContext('2d'); x.scale(this.dpr,this.dpr);
    const C=this.C;
    /* felt floor */
    const fl=[proj([-TW,0,-TD],C),proj([TW,0,-TD],C),proj([TW,0,TD],C),proj([-TW,0,TD],C)];
    const g=x.createLinearGradient(0,fl[0][1],0,fl[2][1]);
    g.addColorStop(0,'#0c221e'); g.addColorStop(.55,'#123029'); g.addColorStop(1,'#0e2721');
    x.beginPath(); x.moveTo(fl[0][0],fl[0][1]);
    for(let i=1;i<4;i++) x.lineTo(fl[i][0],fl[i][1]);
    x.closePath(); x.fillStyle=g; x.fill();
    /* felt fibre */
    x.save(); x.clip();
    for(let i=0;i<900;i++){
      const p=proj([rand(-TW,TW),0,rand(-TD,TD)],C);
      x.fillStyle=`rgba(${150+Math.random()*70},${210+Math.random()*40},${185+Math.random()*50},${0.02+Math.random()*0.05})`;
      x.fillRect(p[0],p[1],1.1,1.1);
    }
    /* jade glow at the middle */
    const c0=proj([0,0,0],C);
    const rg=x.createRadialGradient(c0[0],c0[1],4,c0[0],c0[1],this.w*0.55);
    rg.addColorStop(0,'rgba(95,214,184,.13)'); rg.addColorStop(1,'rgba(95,214,184,0)');
    x.fillStyle=rg; x.fillRect(0,0,this.w,this.h);
    x.restore();
    /* inner groove */
    x.beginPath(); x.moveTo(fl[0][0],fl[0][1]);
    for(let i=1;i<4;i++) x.lineTo(fl[i][0],fl[i][1]);
    x.closePath();
    x.strokeStyle='rgba(201,167,94,.30)'; x.lineWidth=1.4; x.stroke();
    /* wooden rim: 4 walls */
    const side=(a,b)=>{
      const p1=proj(a,C), p2=proj(b,C);
      const oa=add(a,[Math.sign(a[0])*RIMO,0,Math.sign(a[2])*RIMO]);
      const ob=add(b,[Math.sign(b[0])*RIMO,0,Math.sign(b[2])*RIMO]);
      const q1=proj([oa[0],RIMH,oa[2]],C), q2=proj([ob[0],RIMH,ob[2]],C);
      const gg=x.createLinearGradient(p1[0],p1[1],q1[0],q1[1]);
      gg.addColorStop(0,'#2a1a10'); gg.addColorStop(.55,'#5a3a22'); gg.addColorStop(1,'#7d5730');
      x.beginPath(); x.moveTo(p1[0],p1[1]); x.lineTo(p2[0],p2[1]);
      x.lineTo(q2[0],q2[1]); x.lineTo(q1[0],q1[1]); x.closePath();
      x.fillStyle=gg; x.fill();
      x.strokeStyle='rgba(239,215,156,.16)'; x.lineWidth=1; x.stroke();
      /* top highlight of the rim */
      x.beginPath(); x.moveTo(q1[0],q1[1]); x.lineTo(q2[0],q2[1]);
      x.strokeStyle='rgba(239,215,156,.34)'; x.lineWidth=1.6; x.stroke();
    };
    side([-TW,0,-TD],[TW,0,-TD]);
    side([TW,0,-TD],[TW,0,TD]);
    side([TW,0,TD],[-TW,0,TD]);
    side([-TW,0,TD],[-TW,0,-TD]);
    /* brass corner studs */
    [[-TW,-TD],[TW,-TD],[TW,TD],[-TW,TD]].forEach(([x0,z0])=>{
      const p=proj([x0+Math.sign(x0)*RIMO*0.5,RIMH,z0+Math.sign(z0)*RIMO*0.5],C);
      x.beginPath(); x.arc(p[0],p[1],2.4,0,Math.PI*2);
      x.fillStyle='rgba(239,215,156,.55)'; x.fill();
    });
    this.bg=b;
  };
  Sim.prototype.reset=function(values){
    this.values=values.slice();
    const n=values.length;
    this.dice=values.map((v,i)=>{
      /* 던지기 전: 트레이에 나란히 놓여 있다 */
      const ang=(i/Math.max(1,n))*Math.PI*2+rand(-0.3,0.3);
      const rr=n===1?0:Math.min(TW*0.62,0.42+n*0.30);
      const f=FACES[rnd(6)];
      const q0=qFromTo(f.n,[0,1,0]);
      return {
        v, p:[Math.cos(ang)*rr,HS,Math.sin(ang)*rr*0.82],
        vel:[0,0,0],
        q:qMul(qAxis(0,1,0,rand(0,Math.PI*2)),q0),
        w:[0,0,0], done:false, still:0, st:null, val:v
      };
    });
    this.rings=[]; this.thrown=false; this.finished=false;
  };
  Sim.prototype.throwIt=function(power,dirx,dirz){
    if(!this.dice.length) return;
    this.thrown=true; this.finished=false;
    this.dice.forEach((d,i)=>{
      const side=(i%2?1:-1)*rand(0.1,0.35);
      d.p=[rand(-TW*0.42,TW*0.42),rand(1.0,1.6),TD*0.55+rand(-0.08,0.2)];
      d.vel=[(dirx||0)*rand(0.8,1.1)+side*0.9, rand(0.9,1.7)*(power||1), -Math.abs(dirz||1)*rand(0.72,1.2)*(power||1)];
      d.w=[rand(-14,14),rand(-14,14),rand(-14,14)];
      d.done=false; d.still=0; d.st=null;
    });
    whoosh();
  };
  Sim.prototype.step=function(dt){
    const D=this.dice;
    /* integration (sub-stepped by caller) */
    for(let i=0;i<D.length;i++){
      const d=D[i];
      if(d.st){ /* settling to a face */
        d.st.t+=dt/0.30;
        const t=Math.min(1,d.st.t);
        d.q=qSlerp(d.st.from,d.st.to,easeOut(t));
        d.p[1]=lerp(d.st.y0,HS,Math.min(1,t*1.6));
        if(t>=1){ d.st=null; d.done=true; d.q=d.st_to||d.q; }
        continue;
      }
      if(d.done) continue;
      d.vel[1]-=GRAV*dt;
      d.p[0]+=d.vel[0]*dt; d.p[1]+=d.vel[1]*dt; d.p[2]+=d.vel[2]*dt;
      /* spin */
      const q=d.q, w=d.w;
      const dq=[0, w[0]*.5, w[1]*.5, w[2]*.5];
      d.q=qNorm([q[0]+(dq[0]*q[0]-dq[1]*q[1]-dq[2]*q[2]-dq[3]*q[3])*dt,
                 q[1]+(dq[0]*q[1]+dq[1]*q[0]+dq[2]*q[3]-dq[3]*q[2])*dt,
                 q[2]+(dq[0]*q[2]-dq[1]*q[3]+dq[2]*q[0]+dq[3]*q[1])*dt,
                 q[3]+(dq[0]*q[3]+dq[1]*q[2]-dq[2]*q[1]+dq[3]*q[0])*dt]);
      /* floor */
      if(d.p[1]<HS){
        d.p[1]=HS;
        if(d.vel[1]<-0.55){
          const imp=-d.vel[1];
          d.vel[1]=imp*0.44;
          d.vel[0]*=0.82; d.vel[2]*=0.82;
          d.w[0]+=rand(-1,1)*imp*2.4; d.w[1]+=rand(-1,1)*imp*1.2; d.w[2]+=rand(-1,1)*imp*2.4;
          if(imp>1.4){ clack(Math.min(1,imp/5)); this.rings.push({x:d.p[0],z:d.p[2],t:0}); }
        }else{
          d.vel[1]=0;
          d.vel[0]*=(1-7*dt); d.vel[2]*=(1-7*dt);
          d.w=d.w.map(x=>x*(1-4.2*dt));
        }
      }
      /* walls */
      const lim=[TW-HS*1.05,TD-HS*1.05];
      if(d.p[0]>lim[0]){ d.p[0]=lim[0]; if(d.vel[0]>0){ d.vel[0]=-d.vel[0]*0.56; d.w[1]+=rand(-4,4); clack(0.45); } }
      if(d.p[0]<-lim[0]){ d.p[0]=-lim[0]; if(d.vel[0]<0){ d.vel[0]=-d.vel[0]*0.56; d.w[1]+=rand(-4,4); clack(0.45); } }
      if(d.p[2]>lim[1]){ d.p[2]=lim[1]; if(d.vel[2]>0){ d.vel[2]=-d.vel[2]*0.56; d.w[0]+=rand(-4,4); clack(0.45); } }
      if(d.p[2]<-lim[1]){ d.p[2]=-lim[1]; if(d.vel[2]<0){ d.vel[2]=-d.vel[2]*0.56; d.w[0]+=rand(-4,4); clack(0.45); } }
      /* rest check */
      const sp=Math.hypot(d.vel[0],d.vel[1],d.vel[2]), aw=Math.hypot(d.w[0],d.w[1],d.w[2]);
      if(d.p[1]<=HS+0.02 && sp<0.42 && aw<6){ d.still+=dt; } else d.still=0;
      if(d.still>0.16) this.beginSettle(d);
    }
    /* die-die collision */
    for(let i=0;i<D.length;i++) for(let j=i+1;j<D.length;j++){
      const a=D[i], b=D[j];
      if(a.done||b.done||a.st||b.st) continue;
      const dx=b.p[0]-a.p[0], dz=b.p[2]-a.p[2], dy=b.p[1]-a.p[1];
      const dist=Math.hypot(dx,dz);
      const need=HS*2.2;
      if(dist>0.001 && dist<need){
        const nx=dx/dist, nz=dz/dist, push=(need-dist)/2;
        a.p[0]-=nx*push; a.p[2]-=nz*push; b.p[0]+=nx*push; b.p[2]+=nz*push;
        const rvx=b.vel[0]-a.vel[0], rvz=b.vel[2]-a.vel[2];
        const vn=rvx*nx+rvz*nz;
        if(vn<0){
          const imp=-vn*0.55;
          a.vel[0]-=nx*imp; a.vel[2]-=nz*imp;
          b.vel[0]+=nx*imp; b.vel[2]+=nz*imp;
          a.w[1]+=rand(-3,3); b.w[1]+=rand(-3,3);
          if(imp>0.6) clack(Math.min(0.8,imp/3));
        }
      }else if(dist<=0.001){
        a.p[0]+=rand(-0.05,0.05); b.p[0]+=rand(-0.05,0.05);
      }
    }
    /* rings */
    for(let i=this.rings.length-1;i>=0;i--){ this.rings[i].t+=dt*2.6; if(this.rings[i].t>1) this.rings.splice(i,1); }
    /* all done? */
    this.allDone=D.every(d=>d.done);
  };
  Sim.prototype.relax=function(){
    const D=this.dice;
    const need=HS*2.55;
    for(let it=0;it<6;it++){
      for(let i=0;i<D.length;i++) for(let j=i+1;j<D.length;j++){
        const a=D[i], b=D[j];
        let dx=b.p[0]-a.p[0], dz=b.p[2]-a.p[2];
        let dist=Math.hypot(dx,dz);
        if(dist<0.0005){ dx=rand(-1,1)*0.01; dz=rand(-1,1)*0.01; dist=Math.hypot(dx,dz)||0.01; }
        if(dist<need){
          const nx=dx/dist, nz=dz/dist, push=(need-dist)*0.52;
          a.p[0]-=nx*push; a.p[2]-=nz*push;
          b.p[0]+=nx*push; b.p[2]+=nz*push;
        }
      }
      D.forEach(d=>{
        d.p[0]=Math.max(-TW+HS*1.15,Math.min(TW-HS*1.15,d.p[0]));
        d.p[2]=Math.max(-TD+HS*1.15,Math.min(TD-HS*1.15,d.p[2]));
      });
    }
  };
  Sim.prototype.beginSettle=function(d){
    this.relax();
    /* keep every die's area free of the others so they lie apart */
    const others=this.dice.filter(o=>o!==d);
    others.forEach(o=>{
      const dx=d.p[0]-o.p[0], dz=d.p[2]-o.p[2], dist=Math.hypot(dx,dz), need=HS*2.35;
      if(dist<need && dist>0.001){ d.p[0]=o.p[0]+dx/dist*need; d.p[2]=o.p[2]+dz/dist*need; }
    });
    d.p[0]=Math.max(-TW+HS*1.1,Math.min(TW-HS*1.1,d.p[0]));
    d.p[2]=Math.max(-TD+HS*1.1,Math.min(TD-HS*1.1,d.p[2]));
    /* choose the value-up target nearest to the current orientation */
    const f=FACES.find(f=>f.v===d.v);
    const q0=qFromTo(f.n,[0,1,0]);
    let best=null, bd=-2;
    for(let k=0;k<24;k++){
      const qt=qMul(qAxis(0,1,0,k*Math.PI/12),q0);
      const dd=Math.abs(qt[0]*d.q[0]+qt[1]*d.q[1]+qt[2]*d.q[2]+qt[3]*d.q[3]);
      if(dd>bd){ bd=dd; best=qt; }
    }
    d.st={from:d.q.slice(),to:best,t:0,y0:d.p[1]};
    d.st_to=best;
    d.vel=[0,0,0]; d.w=[0,0,0];
  };
  Sim.prototype.update=function(ms){
    const dt=Math.min(0.05,ms/1000)*this.timeScale;
    if(this.thrown){
      const n=Math.max(1,Math.ceil(dt/0.011));
      for(let i=0;i<n;i++) this.step(dt/n);
    }
    if(this.thrown && this.dice.length && this.dice.every(d=>d.done) && !this.finished){
      this.finished=true;
      if(this.onDone) this.onDone();
    }
  };
  Sim.prototype.faceCorners=function(d,f){
    const n=f.n,u=f.u,w=f.w;
    const out=[];
    [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([a,b])=>{
      const local=[n[0]*HS+u[0]*a*HS+w[0]*b*HS,
                   n[1]*HS+u[1]*a*HS+w[1]*b*HS,
                   n[2]*HS+u[2]*a*HS+w[2]*b*HS];
      const r=qRot(d.q,local);
      out.push([r[0]+d.p[0], r[1]+d.p[1], r[2]+d.p[2]]);
    });
    return out;
  };
  Sim.prototype.draw=function(){
    const x=this.ctx, C=this.C, w=this.w, h=this.h;
    x.setTransform(this.dpr,0,0,this.dpr,0,0);
    x.clearRect(0,0,w,h);
    if(this.bg) x.drawImage(this.bg,0,0,w,h);
    /* shadows */
    this.dice.forEach(d=>{
      const p=proj([d.p[0],0.004,d.p[2]],C);
      const hgt=Math.max(0,d.p[1]-HS);
      const r=(HS*1.5+hgt*0.55)*C.focal/p[2];
      const g=x.createRadialGradient(p[0],p[1],1,p[0],p[1],Math.max(3,r));
      g.addColorStop(0,`rgba(0,0,0,${Math.max(0.05,0.62-hgt*0.2)})`);
      g.addColorStop(0.6,`rgba(0,0,0,${Math.max(0.03,0.3-hgt*0.1)})`);
      g.addColorStop(1,'rgba(0,0,0,0)');
      x.save(); x.translate(p[0],p[1]); x.scale(1,0.38);
      x.beginPath(); x.arc(0,0,Math.max(3,r),0,Math.PI*2); x.fillStyle=g; x.fill(); x.restore();
    });
    /* impact rings */
    this.rings.forEach(r=>{
      const p=proj([r.x,0.01,r.z],C);
      const rad=HS*(1.1+r.t*2.4)*C.focal/p[2];
      x.beginPath(); x.ellipse(p[0],p[1],rad,rad*0.42,0,0,Math.PI*2);
      x.strokeStyle=`rgba(160,240,215,${0.34*(1-r.t)})`; x.lineWidth=1.6; x.stroke();
    });
    /* dice faces, far to near */
    const list=[];
    this.dice.forEach(d=>{
      FACES.forEach(f=>{
        const corners=this.faceCorners(d,f);
        const pts=corners.map(c=>proj(c,C));
        const nw=qRot(d.q,f.n);
        const zc=pts.reduce((a,p)=>a+p[2],0)/4;
        list.push({d,f,pts,nw,z:zc});
      });
    });
    list.sort((a,b)=>b.z-a.z);
    list.forEach(({d,f,pts,nw})=>{
      /* back-face cull: normal must face the eye */
      const center=[d.p[0]+nw[0]*HS, d.p[1]+nw[1]*HS, d.p[2]+nw[2]*HS];
      const toEye=norm(sub(EYE,center));
      if(dot(nw,toEye)<0.02) return;
      const lum=0.60+0.46*Math.max(0,dot(nw,LIGHT));
      const base=[243,234,213];
      const col=base.map(c=>Math.min(255,Math.round(c*lum)));
      /* purple-ish rim light on the dark side */
      const shade=`rgb(${col[0]},${col[1]},${col[2]})`;
      x.beginPath(); x.moveTo(pts[0][0],pts[0][1]);
      for(let i=1;i<4;i++) x.lineTo(pts[i][0],pts[i][1]);
      x.closePath();
      x.fillStyle=shade; x.fill();
      x.strokeStyle='rgba(60,48,32,.42)'; x.lineWidth=1; x.stroke();
      /* pips */
      const gold=(f.v===6);
      PIPS[f.v].forEach(([a,b])=>{
        const local=[f.n[0]*HS*1.001+f.u[0]*a*HS*0.58+f.w[0]*b*HS*0.58,
                     f.n[1]*HS*1.001+f.u[1]*a*HS*0.58+f.w[1]*b*HS*0.58,
                     f.n[2]*HS*1.001+f.u[2]*a*HS*0.58+f.w[2]*b*HS*0.58];
        const r=qRot(d.q,local);
        const pp=proj([r[0]+d.p[0],r[1]+d.p[1],r[2]+d.p[2]],C);
        const rad=Math.max(0.6, HS*0.225*C.focal/pp[2]);
        x.beginPath(); x.arc(pp[0],pp[1],rad,0,Math.PI*2);
        if(gold){ x.fillStyle='#b8863a'; }
        else x.fillStyle='rgba(38,30,20,.92)';
        x.fill();
        if(gold){ x.strokeStyle='rgba(255,236,180,.65)'; x.lineWidth=0.8; x.stroke(); }
      });
      /* top sheen */
      if(f.v===6 && Math.max(0,dot(nw,[0,1,0]))>0.75){
        x.beginPath(); x.moveTo(pts[0][0],pts[0][1]);
        for(let i=1;i<4;i++) x.lineTo(pts[i][0],pts[i][1]);
        x.closePath(); x.strokeStyle='rgba(239,215,156,.55)'; x.lineWidth=1.6; x.stroke();
      }
    });
  };

  /* ---- UI ---- */
  let live=null;
  function open(o){
    return new Promise(resolve=>{
      const lay=document.getElementById('dice');
      lay.hidden=false;
      lay.className='dice-layer d3-open';
      const auto=!!o.auto;
      lay.innerHTML=`<div class="d3box ${auto?'auto':''}">
        <div class="d3head">
          <div class="k">${o.kicker||'주사위'}</div>
          <button class="d3x" data-x aria-label="닫기">✕</button>
        </div>
        <div class="d3title">${o.title||''}</div>
        ${o.sub?`<div class="d3sub">${o.sub}</div>`:''}
        <div class="d3tray" data-tray>
          <canvas data-cv></canvas>
          <div class="d3hint" data-hint><span>흔들거나 스와이프해서 던지세요</span></div>
          <div class="d3res" data-res></div>
        </div>
        <div class="d3math" data-math></div>
        <div class="d3btns">
          ${o.reroll?`<button class="btn ghost sm" data-rr>재굴림</button>`:''}
          <button class="btn ghost sm" data-skip>바로 확정</button>
          <button class="btn" data-throw>🎲 던지기</button>
          <button class="btn" data-ok hidden>확정</button>
        </div>
        ${o.note?`<div class="dnote">${o.note}</div>`:''}
      </div>`;
      const box=lay.querySelector('.d3box');
      const cv=lay.querySelector('[data-cv]');
      const sim=new Sim(cv);
      live=sim; try{ window.__diceSim=sim; }catch(e){}
      sim.upFace=upFace;
      sim.timeScale=auto?1.75:1;
      const btnThrow=lay.querySelector('[data-throw]');
      const btnOk=lay.querySelector('[data-ok]');
      const btnSkip=lay.querySelector('[data-skip]');
      const btnRr=lay.querySelector('[data-rr]');
      const mathEl=lay.querySelector('[data-math]');
      const hintEl=lay.querySelector('[data-hint]');
      let values=(o.values||[1]).slice();
      let raf=null, last=0, phase='ready', autoTimer=null;
      let closed=false, resolveVal=null;

      function finish(v){
        if(closed) return; closed=true;
        stop();
        lay.hidden=true; lay.innerHTML=''; lay.className='dice-layer';
        live=null; try{ window.__diceSim=null; }catch(e){}
        resolve(v);
      }
      function stop(){
        if(raf) cancelAnimationFrame(raf); raf=null;
        clearTimeout(autoTimer);
        window.removeEventListener('devicemotion',onMotion);
        window.removeEventListener('pointerup',onUp);
      }
      function loop(t){
        if(closed) return;
        if(!last) last=t;
        const ms=Math.min(48,t-last); last=t;
        sim.update(ms); sim.draw();
        raf=requestAnimationFrame(loop);
      }
      function startLoop(){ if(!raf){ last=0; raf=requestAnimationFrame(loop); } }

      function armThrow(power,dx,dz){
        if(phase==='flying') return;
        if(phase==='landed'){
          /* throw again with the same face values is meaningless: keep it for reroll only */
          return;
        }
        phase='flying'; sim.finished=false;
        hintEl.classList.remove('on');
        sim.throwIt(power,dx,dz);
        startLoop();
      }
      function doThrow(){
        if(phase==='flying') return;
        if(phase==='landed') return;
        sfx('ui');
        armThrow(1.15,0,1);
      }
      function land(){
        phase='landed';
        mathEl.innerHTML=o.math?o.math(sim.values):'';
        mathEl.classList.add('on');
        lay.querySelector('[data-res]').innerHTML=sim.values.map(v=>`<b class="${v===6?'crit':''}">${v}</b>`).join('');
        lay.querySelector('[data-res]').classList.add('on');
        btnThrow.hidden=true;
        btnOk.hidden=false;
        btnOk.textContent=auto?'계속':'확정';
        sfx(sim.values.some(v=>v===6)?'crit':'tap');
        if(auto){
          autoTimer=setTimeout(()=>{ if(!closed) finish({dice:sim.values.slice()}); }, o.autoMs||520);
        }
      }
      sim.onDone=()=>{ if(phase==='flying') land(); };

      /* shake */
      let lastMag=null, shakeCool=0;
      function onMotion(e){
        if(phase!=='ready'||closed) return;
        const a=e.accelerationIncludingGravity||e.acceleration;
        if(!a) return;
        const m=Math.hypot(a.x||0,a.y||0,a.z||0);
        const j=Math.abs(m-(lastMag==null?m:lastMag));
        lastMag=m;
        const now=performance.now();
        if(j>9.5 && now-shakeCool>700){ shakeCool=now; armThrow(1.25,rand(-0.4,0.4),1); }
      }
      function armMotion(){
        if(!window.DeviceMotionEvent) return;
        try{ window.removeEventListener('devicemotion',onMotion); }catch(e){}
        window.addEventListener('devicemotion',onMotion);
      }
      armMotion();
      const touch=('ontouchstart' in window)||navigator.maxTouchPoints>0;
      if(touch && window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission==='function'){
        hintEl.innerHTML='<span>📱 흔들기 권한을 허용하면 흔들어서 던질 수 있어요</span><button data-perm>흔들기 켜기</button>';
        hintEl.classList.add('on');
        hintEl.querySelector('[data-perm]').onclick=async ev=>{
          ev.stopPropagation();
          try{
            const r=await DeviceMotionEvent.requestPermission();
            if(r==='granted'){ armMotion(); hintEl.innerHTML='<span>📱 흔들어서 던지세요</span>'; }
            else hintEl.innerHTML='<span>스와이프하거나 버튼으로 던지세요</span>';
          }catch(err){ hintEl.innerHTML='<span>스와이프하거나 버튼으로 던지세요</span>'; }
        };
      }else if(touch){
        hintEl.innerHTML='<span>📱 흔들거나 트레이를 스와이프해 던지세요</span>';
      }else{
        hintEl.innerHTML='<span>트레이를 스와이프하거나 던지기 버튼</span>';
      }

      /* swipe */
      const tray=lay.querySelector('[data-tray]');
      let sx=0, sy=0, st=0, lx=0, ly=0, lt=0, dragging=false;
      tray.addEventListener('pointerdown',ev=>{
        if(phase!=='ready') return;
        dragging=true; sx=lx=ev.clientX; sy=ly=ev.clientY; st=lt=performance.now();
        try{ tray.setPointerCapture(ev.pointerId); }catch(e){}
      });
      function onUp(ev){
        if(!dragging) return; dragging=false;
      }
      window.addEventListener('pointerup',onUp);
      tray.addEventListener('pointermove',ev=>{
        if(!dragging) return;
        lx=ev.clientX; ly=ev.clientY; lt=performance.now();
      });
      tray.addEventListener('pointerup',ev=>{
        if(!dragging) return; dragging=false;
        if(phase!=='ready') return;
        const dx=lx-sx, dy=ly-sy;
        const dist=Math.hypot(dx,dy);
        const ms=Math.max(16,lt-st);
        const speed=dist/ms;
        if(dist>16){
          const pw=Math.min(2.1,0.85+speed*1.3);
          armThrow(pw, Math.max(-1.6,Math.min(1.6,dx/70)), 0.7+Math.max(0,Math.min(1.6,-dy/70)));
        }else{
          doThrow();
        }
      });

      btnThrow.onclick=()=>{ doThrow(); };
      btnOk.onclick=()=>{ if(!closed) finish({dice:sim.values.slice()}); };
      btnSkip.onclick=()=>{
        if(closed) return;
        if(phase==='ready'){ sim.throwIt(1.1,0,1); sim.finished=false; phase='flying'; }
        /* fast-forward physics */
        for(let i=0;i<400 && !sim.allDone;i++) sim.update(16);
        sim.draw();
        finish({dice:sim.values.slice()});
      };
      if(btnRr) btnRr.onclick=()=>{
        if(!o.onReroll) return;
        values=o.onReroll();
        sim.reset(values);
        sim.finished=false; phase='ready';
        mathEl.classList.remove('on'); mathEl.innerHTML='';
        lay.querySelector('[data-res]').classList.remove('on');
        lay.querySelector('[data-res]').innerHTML='';
        btnOk.hidden=true; btnThrow.hidden=false;
        btnRr.disabled=true;
        sim.draw();
        setTimeout(()=>{ if(!closed) armThrow(1.2,0,1); },110);
      };
      lay.querySelector('[data-x]').onclick=()=>finish({dice:sim.values.slice()});

      /* go */
      sim.reset(values);
      requestAnimationFrame(()=>{
        sim.resize(); sim.draw(); startLoop();
        hintEl.classList.add('on');
        if(auto){
          autoTimer=setTimeout(()=>{ if(!closed && phase==='ready') armThrow(1.15,0,1); }, 90);
        }
        if(o.onOpen) o.onOpen();
      });
    });
  }

  /* which value is facing up right now */
  function upFace(d){
    let best=-9,bv=0;
    FACES.forEach(f=>{ const n=qRot(d.q,f.n); if(n[1]>best){ best=n[1]; bv=f.v; } });
    return bv;
  }

  return {open, Sim, upFace};
})();
