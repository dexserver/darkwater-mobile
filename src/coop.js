/* ============================================================
   DARKWATER CO-OP — invite-link realtime co-op (host authoritative)
   ------------------------------------------------------------
   · 공개 MQTT-over-WebSocket 브로커 (broker.emqx.io → hivemq 폴백)
   · 방 코드 DW-XXXXXX + 초대 링크 + 코드 직접 입력
   · 호스트가 G(S)를 들고 STATE 스냅샷과 FX(주사위/이동/타격)를
     방 토픽으로 브로드캐스트, 게스트는 ACTION만 보낸다.
   · 혼자 할 때(방 미참가)는 기존 오프라인 동작 그대로.
   ============================================================ */
const Coop = (function(){
  'use strict';

  const VERSION = '1.0.0';
  const LS = { nick:'dw_nick', broker:'dw_broker' };
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const TOPIC_ROOT = 'darkwater/v1';
  const BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://broker-cn.emqx.io:8084/mqtt',
    'wss://mqtt.eclipseprojects.io/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];

  const st = {
    enabled:false, role:null,            // 'host' | 'guest'
    code:null, myId:null, myName:'', hostId:null,
    party:[], members:[], claims:{},     // claims: heroIdx -> memberId
    started:false, screen:'scr-title',
    client:null, broker:null, connected:false, connecting:false,
    seq:0, dirty:false, timer:null, lastJson:'',
    chain:Promise.resolve(), latest:null, stateQueued:false,
    remoteAction:false, reconnect:0, heartbeat:null, watch:null,
    view:'idle', tab:'create', err:'', busyMsg:'', pick:[], lastLobbyAt:0, pendingCode:''
  };

  /* ---------- tiny utils ---------- */
  const now = () => Date.now();
  const rndId = () => Math.random().toString(36).slice(2,8) + Math.random().toString(36).slice(2,6);
  const escH = s => String(s==null?'':s).replace(/[&<>"]/g, m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
  const clamp = (s,n) => { s=String(s||'').replace(/\s+/g,' ').trim(); return s.length>n ? s.slice(0,n) : s; };
  const isHost  = () => st.role==='host';
  const isGuest = () => st.role==='guest';
  const inRoom  = () => !!(st.enabled && st.code);
  const saveNick = n => { try{ localStorage.setItem(LS.nick, n); }catch(e){} };
  const readNick = () => { try{ return localStorage.getItem(LS.nick)||''; }catch(e){ return ''; } };

  function newCode(){
    let s=''; for(let i=0;i<6;i++) s+=CODE_CHARS[Math.floor(Math.random()*CODE_CHARS.length)];
    return 'DW-'+s;
  }
  function normalizeCode(raw){
    if(!raw) return '';
    let s = String(raw);
    const m = s.match(/room=([A-Za-z0-9\-]+)/);
    if(m) s = m[1];
    s = s.toUpperCase().replace(/[^A-Z0-9]/g,'');
    if(s.startsWith('DW')) s = s.slice(2);
    if(s.length!==6) return '';
    return 'DW-'+s;
  }
  function isNativeShell(){
    const p = location.protocol;
    if(p==='capacitor:' || p==='file:') return true;
    const h = location.hostname;
    return (h==='localhost' || h==='127.0.0.1') && p!=='https:';
  }
  function publicBase(){
    const q = new URLSearchParams(location.search).get('public');
    if(q) return q;
    if(isNativeShell() && window.DW_PUBLIC_URL) return window.DW_PUBLIC_URL;
    return location.origin + location.pathname;
  }
  function inviteUrl(code){
    const base = publicBase();
    try{
      const u = new URL(base, location.href);
      u.search=''; u.hash='';
      u.searchParams.set('room', code);
      return u.toString();
    }catch(e){
      return base + (base.indexOf('?')>=0?'&':'?') + 'room=' + code;
    }
  }
  function brokerList(){
    const q = new URLSearchParams(location.search).get('broker');
    let saved=''; try{ saved = localStorage.getItem(LS.broker)||''; }catch(e){}
    const first = q || window.DW_MQTT_URL || saved;
    const list = BROKERS.slice();
    if(first){ const i=list.indexOf(first); if(i>=0) list.splice(i,1); list.unshift(first); }
    return list;
  }

  /* ---------- DOM ---------- */
  let modal, box, pill, turnbar, built=false;
  function buildDom(){
    if(built) return; built=true;
    modal = document.createElement('div');
    modal.id='cw-modal';
    modal.innerHTML='<div class="cw-box" id="cw-box"></div>';
    document.body.appendChild(modal);
    box = modal.querySelector('#cw-box');

    pill = document.createElement('button');
    pill.id='cw-pill'; pill.type='button'; pill.setAttribute('aria-label','멀티플레이 방');
    document.body.appendChild(pill);

    turnbar = document.createElement('div');
    turnbar.id='cw-turnbar';
    document.body.appendChild(turnbar);

    modal.addEventListener('click', onModalClick);
    pill.addEventListener('click', ()=>{ if(inRoom()) openLobby(); else openIdle(); });
    turnbar.addEventListener('click', ev=>{
      if(turnbar.classList.contains('mine')) return;
      if(inRoom()) toast(st.role==='guest' ? (ownerName(S?S.turnIdx:-1)+' 님의 턴입니다') : '내 영웅의 턴이 아닙니다');
    });
  }

  /* ---------- modal views ---------- */
  function openModal(){ modal.classList.add('on'); renderModal(); }
  function closeModal(){ modal.classList.remove('on'); }
  function openIdle(){
    buildDom();
    if(inRoom()){ st.view='lobby'; }
    else { st.view='idle'; st.err=''; if(!st.pick.length) st.pick = (typeof UI!=='undefined'&&UI.party?UI.party.slice(0,4):['edmark','drolf','bren','inara']); }
    openModal();
  }
  function openLobby(){ buildDom(); st.view='lobby'; st.err=''; openModal(); }
  function busy(msg){ buildDom(); st.view='busy'; st.busyMsg=msg||'연결하는 중…'; openModal(); }

  function renderModal(){
    if(!box) return;
    if(st.view==='busy'){ box.innerHTML = viewBusy(); return; }
    if(st.view==='lobby' && inRoom()){ box.innerHTML = viewLobby(); return; }
    box.innerHTML = viewIdle();
  }

  function heroChipHtml(id, idx, ownerId){
    const mine = ownerId && ownerId===st.myId;
    const cls = 'cw-hchip' + (mine?' mine':'') + (ownerId?'':' free');
    const nm = (typeof SHORT!=='undefined'&&SHORT[id]) || id;
    const who = mine ? '' : `<span style="opacity:.65;font-weight:600">· ${ownerId?escH(memberName(ownerId)):'미지정'}</span>`;
    return `<button class="${cls}" data-cw="claim" data-idx="${idx}" type="button">
      <span class="av">${typeof portrait==='function'?portrait(id):''}</span>${escH(nm)}${who}</button>`;
  }

  function viewIdle(){
    const nick = readNick();
    const party = st.pick.length?st.pick:['edmark','drolf','bren','inara'];
    const heroes = (typeof HEROES!=='undefined'?HEROES:[]).map(h=>{
      const on = party.indexOf(h.id)>=0;
      return `<button class="${on?'on':''}" data-cw="pick" data-hero="${h.id}" type="button">
        <span class="av">${typeof portrait==='function'?portrait(h.id):''}</span>${escH(SHORT[h.id]||h.name)}</button>`;
    }).join('');
    const createTab = `
      <label class="cw-field"><span>내 닉네임</span>
        <input id="cw-nick" type="text" maxlength="12" placeholder="예: 효신" value="${escH(nick)}" autocomplete="nickname">
        <small>친구 화면에 이 이름으로 보입니다.</small></label>
      <div class="cw-sec">함께 할 영웅 (최대 4명)</div>
      <div class="cw-party">${heroes}</div>
      <div class="cw-actions"><button class="btn" data-cw="create" type="button">방 만들기</button></div>
      <p class="cw-note">방을 만들면 <b>초대 링크</b>와 <b>6자리 코드</b>가 나옵니다. 링크를 받은 친구는 브라우저에서 바로 접속하고, APK에서는 코드로 들어옵니다.</p>`;
    const joinTab = `
      <label class="cw-field"><span>방 코드 또는 초대 링크</span>
        <input id="cw-code" class="code" type="text" maxlength="60" placeholder="DW-XXXXXX" value="${escH(st.pendingCode||'')}" autocomplete="off" spellcheck="false">
        <small>친구가 보낸 링크를 통째로 붙여넣어도 됩니다.</small></label>
      <label class="cw-field"><span>내 닉네임</span>
        <input id="cw-nick" type="text" maxlength="12" placeholder="예: 효신" value="${escH(nick)}" autocomplete="nickname"></label>
      <div class="cw-actions"><button class="btn" data-cw="join" type="button">참가하기</button></div>
      <p class="cw-note">호스트와 같은 방에 들어가면 <b>영웅을 나눠서</b> 함께 플레이합니다. 내 차례가 아니면 조작이 잠깁니다.</p>`;
    return `
      <div class="cw-head"><div><div class="k">Co-op · ${escH(VERSION)}</div><h3>친구와 함께하기</h3></div>
        <button class="x" data-cw="close" type="button">✕</button></div>
      <p class="cw-sub">초대 링크 하나로 웹과 APK가 같은 전장을 봅니다. 최대 4명, 영웅은 나눠서.</p>
      <div class="cw-tabs">
        <button class="${st.tab==='create'?'on':''}" data-cw="tab" data-tab="create" type="button">방 만들기</button>
        <button class="${st.tab==='join'?'on':''}" data-cw="tab" data-tab="join" type="button">코드로 참가</button>
      </div>
      ${st.tab==='create'?createTab:joinTab}
      ${st.err?`<p class="cw-err">${escH(st.err)}</p>`:''}`;
  }

  function viewBusy(){
    return `
      <div class="cw-head"><div><div class="k">Co-op</div><h3>연결 중</h3></div>
        <button class="x" data-cw="close" type="button">✕</button></div>
      <div class="cw-busy"><i class="spin"></i><span>${escH(st.busyMsg)}</span></div>
      ${st.err?`<p class="cw-err">${escH(st.err)}</p>`:''}
      <div class="cw-foot"><button class="btn ghost" data-cw="close" type="button">취소</button></div>`;
  }

  function memberName(id){
    const m = st.members.find(x=>x.id===id);
    if(m) return m.name;
    return id===st.hostId ? '호스트' : (id===st.myId ? st.myName : '친구');
  }
  function ownerOf(idx){
    if(!inRoom()) return null;
    return st.claims[idx] || st.hostId || null;
  }
  function ownerName(idx){
    const id = ownerOf(idx);
    if(!id) return '';
    return id===st.myId ? '나' : memberName(id);
  }
  function myHeroIdxs(){
    return st.party.map((_,i)=>i).filter(i=>ownerOf(i)===st.myId);
  }
  function ownsTurn(){ return !!(S && inRoom() && ownerOf(S.turnIdx)===st.myId); }

  function viewLobby(){
    const url = inviteUrl(st.code);
    const members = st.members.length?st.members:[{id:st.myId,name:st.myName,heroes:myHeroIdxs()}];
    const rows = members.map(m=>{
      const hs = st.party.map((_,i)=>i).filter(i=>ownerOf(i)===m.id);
      const tags = [
        m.id===st.hostId?'<span class="tag">호스트</span>':'',
        m.id===st.myId?'<span class="tag me">나</span>':'',
        m.offline?'<span class="tag off">오프라인</span>':''
      ].join('');
      const chips = hs.length
        ? hs.map(i=>`<span class="cw-hchip ${m.id===st.myId?'mine':''}"><span class="av">${portrait(st.party[i])}</span>${escH(SHORT[st.party[i]]||st.party[i])}</span>`).join('')
        : '<span class="cw-hchip free">영웅 없음</span>';
      return `<div class="cw-mrow">
        <div class="who"><b>${escH(m.name)}</b><small>영웅 ${hs.length}명 담당</small></div>
        <div class="tags">${tags}</div>
        <div class="hs">${chips}</div></div>`;
    }).join('');
    const chips = st.party.map((id,i)=>heroChipHtml(id,i,ownerOf(i))).join('');
    const connected = st.connected;
    return `
      <div class="cw-head"><div><div class="k">Co-op · ${st.started?'진행 중':'대기 중'}</div><h3>같이 하는 중</h3></div>
        <button class="x" data-cw="close" type="button">✕</button></div>
      <div class="cw-room">
        <div><div class="lbl">방 코드</div><div class="code">${escH(st.code)}</div></div>
        <div class="st ${connected?'':'off'}"><i></i>${connected?'연결됨':'끊김'}</div>
      </div>
      <div class="cw-invite">
        <span class="url" title="${escH(url)}">${escH(url)}</span>
        <button data-cw="copy" type="button">복사</button>
        <button data-cw="share" type="button">공유</button>
      </div>
      <div class="cw-sec">참가자 ${members.length}명</div>
      <div class="cw-members">${rows}</div>
      <div class="cw-sec">영웅 분담 — 내가 맡을 영웅을 탭</div>
      <div class="cw-party">${chips}</div>
      <p class="cw-note">${st.role==='guest'
        ? '영웅을 고르면 호스트 화면에 바로 반영됩니다. 호스트가 여정을 시작하면 자동으로 따라갑니다.'
        : '아무도 고르지 않은 영웅은 호스트가 맡습니다. 내 차례가 아니면 조작이 잠깁니다.'}</p>
      <div class="cw-foot">
        ${st.role==='host'
          ? `<button class="btn" data-cw="start" type="button">${st.started?'전장으로':'여정 시작'}</button>`
          : `<button class="btn ghost" data-cw="wait" type="button" disabled>호스트 대기 중…</button>`}
        <button class="btn link" data-cw="leave" type="button">나가기</button>
      </div>
      ${st.err?`<p class="cw-err">${escH(st.err)}</p>`:''}`;
  }

  async function onModalClick(ev){
    const t = ev.target.closest('[data-cw]');
    if(!t){ if(ev.target===modal) closeModal(); return; }
    const a = t.dataset.cw;
    if(a==='close'){ closeModal(); return; }
    if(a==='tab'){ st.tab=t.dataset.tab; st.err=''; renderModal(); return; }
    if(a==='pick'){
      const id=t.dataset.hero, i=st.pick.indexOf(id);
      if(i>=0) st.pick.splice(i,1);
      else if(st.pick.length<4) st.pick.push(id);
      else { toast('최대 4명까지'); return; }
      st.pick = (typeof HEROES!=='undefined'?HEROES.map(h=>h.id):[]).filter(x=>st.pick.indexOf(x)>=0);
      renderModal(); return;
    }
    const q1 = sel => box.querySelector(sel);
    if(a==='create'){
      const nickEl = q1('#cw-nick');
      const nick = clamp(nickEl&&nickEl.value, 12);
      if(!nick){ toast('닉네임을 입력하세요'); if(nickEl) nickEl.focus(); return; }
      if(!st.pick.length){ toast('영웅을 한 명 이상 고르세요'); return; }
      st.myName = nick; saveNick(nick);
      await hostRoom();
      return;
    }
    if(a==='join'){
      const codeEl = q1('#cw-code'), nickEl2 = q1('#cw-nick');
      const raw = (codeEl&&codeEl.value)||'';
      const code = normalizeCode(raw);
      const nick = clamp(nickEl2&&nickEl2.value, 12);
      if(!code){ st.err='코드가 올바르지 않습니다 (예: DW-8F3K2Q)'; renderModal(); return; }
      if(!nick){ toast('닉네임을 입력하세요'); return; }
      st.myName = nick; saveNick(nick);
      st.pendingCode = code;
      await joinRoom(code);
      return;
    }
    if(a==='copy'){ copyText(inviteUrl(st.code)); return; }
    if(a==='share'){ shareRoom(); return; }
    if(a==='claim'){ claimHero(+t.dataset.idx); return; }
    if(a==='start'){
      if(st.started){ closeModal(); if(typeof S!=='undefined'&&S) showScreen('scr-battle'); refresh(); return; }
      startCampaign(); return;
    }
    if(a==='leave'){ leaveRoom(true); return; }
  }

  /* ---------- clipboard / share ---------- */
  async function copyText(text){
    try{
      if(navigator.clipboard && navigator.clipboard.writeText){ await navigator.clipboard.writeText(text); toast('초대 링크를 복사했습니다'); return; }
    }catch(e){}
    try{
      const ta=document.createElement('textarea'); ta.value=text; ta.style.position='fixed'; ta.style.opacity='0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      toast('초대 링크를 복사했습니다');
    }catch(e){ toast('복사하지 못했습니다 — 길게 눌러 복사하세요'); }
  }
  async function shareRoom(){
    const url = inviteUrl(st.code);
    const data = { title:'워해머 퀘스트: 다크워터', text:`같이 다크워터 해요! 방 코드 ${st.code}`, url };
    try{
      if(navigator.share){ await navigator.share(data); return; }
    }catch(e){ if(e && e.name==='AbortError') return; }
    copyText(url);
  }

  /* ---------- MQTT ---------- */
  const topicRoom = () => `${TOPIC_ROOT}/${st.code}/room`;
  const topicHost = () => `${TOPIC_ROOT}/${st.code}/host`;

  function connect(onOk, onFail){
    const lib = window.mqtt;
    if(!lib){ onFail('MQTT 라이브러리를 불러오지 못했습니다'); return; }
    const list = brokerList();
    let i = 0;
    st.connecting = true;
    const tryNext = ()=>{
      if(i>=list.length){ st.connecting=false; onFail('브로커에 연결하지 못했습니다'); return; }
      const url = list[i++];
      let done = false;
      let c;
      const give_up = (why)=>{
        if(done) return; done = true;
        clearTimeout(timer);
        try{ if(c) c.end(true); }catch(e){}
        tryNext();
      };
      let timer = setTimeout(()=>give_up('timeout'), 9000);
      try{
        c = lib.connect(url, {
          clientId: 'dw_'+st.myId,
          clean: true, connectTimeout: 8000, reconnectPeriod: 0, keepalive: 30,
          protocolVersion: 4, resubscribe: false
        });
      }catch(e){ give_up('connect-throw'); return; }
      c.on('connect', ()=>{
        if(done) return; done=true; clearTimeout(timer);
        st.connecting=false; st.client=c; st.broker=url; st.connected=true; st.reconnect=0;
        try{ localStorage.setItem(LS.broker, url); }catch(e){}
        wireClient(c);
        onOk(c, url);
      });
      c.on('error', ()=>{ give_up('error'); });
      c.on('close', ()=>{ if(!done){ give_up('close'); } });
    };
    tryNext();
  }

  function wireClient(c){
    c.on('message', (topic, payload)=>{
      let m=null;
      try{ m = JSON.parse(payload.toString()); }catch(e){ return; }
      if(!m || typeof m!=='object') return;
      onMessage(m, topic);
    });
    c.on('close', ()=>{ if(st.client!==c) return; st.connected=false; syncPill(); scheduleReconnect(); });
    c.on('offline', ()=>{ if(st.client!==c) return; st.connected=false; syncPill(); });
    c.on('error', ()=>{});
  }

  function subscribe(){
    const c = st.client; if(!c) return;
    const list = isHost() ? [topicRoom(), topicHost()] : [topicRoom()];
    for(const t of list){
      try{ c.subscribe(t, {qos:0}, ()=>{ if(isHost()) publishLobby(); }); }catch(e){}
    }
  }

  function publish(msg, opts){
    const c = st.client;
    if(!c || !st.connected) return false;
    const topic = opts && opts.toHost ? topicHost() : topicRoom();
    const body = typeof msg==='string' ? msg : JSON.stringify(msg);
    try{ c.publish(topic, body, {qos:0, retain: !!(opts&&opts.retain)}); return true; }
    catch(e){ return false; }
  }

  function scheduleReconnect(){
    if(!inRoom() || st.reconnect>=8) return;
    st.reconnect++;
    setTimeout(()=>{
      if(!inRoom() || st.connected) return;
      connect(
        (c)=>{ subscribe(); if(isHost()) publishLobby(); else publish({t:'hello',from:st.myId,name:st.myName,v:VERSION}, {toHost:true}); syncPill(); },
        ()=>{ syncPill(); scheduleReconnect(); }
      );
    }, 1200 + st.reconnect*900);
  }

  /* ---------- room lifecycle ---------- */
  async function hostRoom(){
    buildDom();
    st.role='host'; st.myId=rndId(); st.hostId=st.myId;
    st.code = newCode();
    st.party = st.pick.slice(0,4);
    st.claims = {}; st.party.forEach((_,i)=>{ st.claims[i]=st.myId; });
    st.members = [{id:st.myId,name:st.myName,heroes:[],online:true,last:now()}];
    st.started=false; st.enabled=true; st.seq=0; st.lastJson='';
    busy('방을 여는 중…');
    connect(
      ()=>{ subscribe(); publishLobby(true); st.view='lobby'; renderModal(); syncPill(); startHeartbeat(); toast('방이 열렸습니다 — 친구를 초대하세요'); },
      (err)=>{ st.enabled=false; st.role=null; st.err=err+'. 잠시 후 다시 시도하세요.'; st.view='idle'; renderModal(); syncPill(); }
    );
  }

  async function joinRoom(code){
    buildDom();
    st.role='guest'; st.myId=rndId(); st.code=code; st.hostId=null;
    st.party=[]; st.members=[]; st.claims={}; st.started=false;
    st.enabled=true; st.view='busy'; st.err='';
    busy('방에 들어가는 중…');
    st.lastLobbyAt = 0;
    connect(
      ()=>{
        subscribe();
        publish({t:'hello',from:st.myId,name:st.myName,v:VERSION}, {toHost:true});
        st.busyMsg='호스트를 찾는 중…';
        renderModal(); syncPill();
        // 6.5초 안에 lobby가 안 오면 실패 안내
        setTimeout(()=>{
          if(!inRoom() || isHost()) return;
          if(st.lastLobbyAt>0) return;
          if(st.view!=='busy') return;
          st.err='방을 찾지 못했습니다. 코드를 확인하거나 호스트가 방을 열어 두었는지 보세요.';
          st.view='idle'; st.tab='join'; renderModal();
        }, 6500);
      },
      (err)=>{ st.enabled=false; st.role=null; st.code=null; st.err=err+'. 잠시 후 다시 시도하세요.'; st.view='idle'; st.tab='join'; renderModal(); syncPill(); }
    );
  }

  function leaveRoom(closeAfter){
    if(inRoom()){
      if(isHost()){
        publish({t:'bye',from:st.myId,host:true});
        publish('', {retain:true});   // 예약(retain)된 로비 지우기
      } else {
        publish({t:'bye',from:st.myId},{toHost:true});
      }
    }
    const client = st.client;
    setTimeout(()=>{ try{ if(client) client.end(true); }catch(e){} }, 220);
    stopHeartbeat();
    st.enabled=false; st.role=null; st.client=null; st.connected=false; st.reconnect=0;
    st.code=null; st.members=[]; st.claims={}; st.party=[]; st.hostId=null;
    st.started=false; st.lastJson=''; st.latest=null;
    document.body.classList.remove('cw-locked');
    if(turnbar) turnbar.classList.remove('on');
    syncPill();
    if(closeAfter){ closeModal(); toast('멀티플레이에서 나왔습니다 — 혼자 계속 플레이할 수 있습니다'); }
  }

  function startHeartbeat(){
    stopHeartbeat();
    st.heartbeat = setInterval(()=>{
      if(!inRoom()) return;
      if(isGuest()) publish({t:'ping',from:st.myId},{toHost:true});
      else {
        let changed=false;
        st.members.forEach(m=>{ if(m.id!==st.myId && m.online && now()-(m.last||0)>26000){ m.online=false; changed=true; dropMemberHeroes(m.id); } });
        if(changed){ publishLobby(true); }
      }
    }, 9000);
  }
  function stopHeartbeat(){ if(st.heartbeat){ clearInterval(st.heartbeat); st.heartbeat=null; } }

  function dropMemberHeroes(id, name){
    let changed=false;
    for(const k in st.claims){ if(st.claims[k]===id){ st.claims[k]=st.myId; changed=true; } }
    if(changed) toast((name||'친구')+' 님이 떠나 영웅을 호스트가 맡습니다');
  }

  /* ---------- lobby ---------- */
  function lobbyPayload(){
    return {
      t:'lobby', code:st.code, hostId:st.hostId, v:VERSION,
      party:st.party.slice(), started:st.started,
      claims:st.claims,
      members:st.members.map(m=>({id:m.id,name:m.name,online:m.online!==false,heroes:myListOf(m.id)}))
    };
  }
  function myListOf(id){ return st.party.map((_,i)=>i).filter(i=>ownerOf(i)===id); }
  function publishLobby(retain){
    if(!isHost()) return;
    publish(lobbyPayload(), {retain: !!retain});
  }

  function claimHero(idx){
    if(!(idx>=0 && idx<st.party.length)) return;
    if(isHost()){
      const cur = st.claims[idx];
      if(cur===st.myId){
        // 아무도 없게 두지 않고, 호스트로 되돌리지도 않는다: 해제는 '미지정' = 호스트 담당
        return;
      }
      st.claims[idx]=st.myId; publishLobby(); renderModal(); syncLock();
      return;
    }
    const mine = ownerOf(idx)===st.myId;
    publish({t:'claim', from:st.myId, idx, on:!mine}, {toHost:true});
    // 낙관적 표시
    if(!mine){ st.claims[idx]=st.myId; } else { delete st.claims[idx]; }
    renderModal();
  }

  /* ---------- messaging ---------- */
  function onMessage(m, topic){
    if(m.from===st.myId) return;
    if(m.t==='lobby'){
      if(isGuest()){
        if(m.code && m.code!==st.code) return;
        st.lastLobbyAt = now();
        st.hostId = m.hostId;
        st.party = m.party||[];
        st.started = !!m.started;
        st.claims = m.claims||{};
        st.members = (m.members||[]).map(x=>({id:x.id,name:x.name,online:x.online!==false,last:now()}));
        if(typeof UI!=='undefined' && st.party.length) UI.party = st.party.slice();
        if(st.view==='busy'){ st.view='lobby'; }
        if(modal.classList.contains('on')) renderModal();
        syncPill(); syncLock();
      }
      return;
    }
    if(m.t==='hello' && isHost()){
      const id=m.from;
      let mem=st.members.find(x=>x.id===id);
      if(!mem){ mem={id,name:clamp(m.name||'친구',12),online:true,last:now()}; st.members.push(mem); toast(mem.name+' 님이 들어왔습니다'); }
      mem.online=true; mem.last=now(); mem.name = clamp(m.name||mem.name,12);
      publishLobby(true);
      flushState(true);
      if(modal && modal.classList.contains('on')) renderModal();
      return;
    }
    if(m.t==='ping' && isHost()){
      const mem=st.members.find(x=>x.id===m.from);
      if(mem){ mem.last=now(); if(mem.online===false){ mem.online=true; publishLobby(); } }
      return;
    }
    if(m.t==='bye'){
      if(isHost()){
        const mem=st.members.find(x=>x.id===m.from);
        if(mem){ const nm=mem.name; st.members = st.members.filter(x=>x.id!==mem.id); dropMemberHeroes(mem.id, nm); publishLobby(true); if(modal && modal.classList.contains('on')) renderModal(); toast(nm+' 님이 나갔습니다'); }
      } else if(m.host){
        leaveRoom(false);
        toast('호스트가 방을 닫았습니다 — 혼자 계속 플레이합니다');
      }
      return;
    }
    if(m.t==='claim' && isHost()){
      const ok = st.members.some(x=>x.id===m.from) && m.idx>=0 && m.idx<st.party.length;
      if(!ok) return;
      if(m.on) st.claims[m.idx]=m.from; else if(st.claims[m.idx]===m.from) delete st.claims[m.idx];
      publishLobby(true); syncLock();
      if(modal && modal.classList.contains('on')) renderModal();
      return;
    }
    if(m.t==='state' && isGuest()){
      st.latest = m;
      if(!st.stateQueued){
        st.stateQueued = true;
        enqueue(()=>{ const mm=st.latest; st.stateQueued=false; st.latest=null; if(mm) applyState(mm); });
      }
      return;
    }
    if(m.t==='fx' && isGuest()){
      enqueue(()=>replayFx(m));
      return;
    }
    if(m.t==='screen' && isGuest()){
      applyScreen(m.id);
      return;
    }
    if(m.t==='action' && isHost()){
      handleAction(m);
      return;
    }
    if(m.t==='denied' && isGuest()){
      toast(m.why==='noturn' ? '내 영웅의 턴이 아닙니다' : '지금은 할 수 없습니다');
      return;
    }
  }

  function enqueue(fn){
    st.chain = st.chain.then(fn).catch(()=>{});
    return st.chain;
  }

  /* ---------- state ---------- */
  function pendingSnap(p){
    if(!p) return null;
    const q={type:p.type};
    if(p.type==='move'){ q.steps=p.steps; q.reach=p.reach; }
    if(p.type==='aid' && p.allies) q.allies=p.allies.map(a=>S.heroes.indexOf(a));
    if(p.type==='hornMove' && p.ally) q.ally=S.heroes.indexOf(p.ally);
    if(p.type==='hinder' && p.targets) q.targets=p.targets.map(e=>e.uid);
    if(p.type==='flask'||p.type==='burst') q.ridx=p.ridx;
    return q;
  }
  function snap(){
    if(typeof S==='undefined' || !S) return null;
    const heroes = S.heroes.map(h=>{
      const o={};
      for(const k in h){ if(k==='def') continue; o[k]=h[k]; }
      return o;
    });
    return {
      view:S.view, enc:S.enc, round:S.round, turnIdx:S.turnIdx, phase:S.phase,
      busy:!!S.busy, over:S.over||null, completed:S.completed||[], objectives:S.objectives||{},
      map:S.map, turnCount:S.turnCount, log:(S.log||[]).slice(-36),
      heroes, enemies:(S.enemies||[]).map(e=>({...e})), objects:(S.objects||[]).map(o=>({...o})),
      barriers:(S.barriers||[]).map(b=>({...b})), pending:pendingSnap(S.pending)
    };
  }
  function markDirty(){ if(!isHost()||!inRoom()) return; st.dirty=true; if(st.timer) return; st.timer=setTimeout(()=>{ st.timer=null; flushState(); }, 120); }
  function flushState(force){
    if(!isHost() || !inRoom()) return;
    if(st.timer){ clearTimeout(st.timer); st.timer=null; }
    if(!st.dirty && !force) return;
    st.dirty=false;
    const s = snap(); if(!s) return;
    const body = JSON.stringify({t:'state', from:st.myId, n:++st.seq, s});
    if(!force && body===st.lastJson) return;
    if(publish(body)) st.lastJson = body;
  }

  function applyState(m){
    const s = m.s; if(!s) return;
    const heroes = (s.heroes||[]).map(h=>({ ...h, def: HEROES.find(x=>x.id===h.id)||h.def }));
    const enemies = (s.enemies||[]).map(e=>({...e}));
    const objects = (s.objects||[]).map(o=>({...o}));
    let p = s.pending ? {...s.pending} : null;
    if(p){
      if(p.type==='aid' && p.allies) p.allies = p.allies.map(i=>heroes[i]).filter(Boolean);
      if(p.type==='hornMove' && typeof p.ally==='number') p.ally = heroes[p.ally]||null;
      if(p.type==='hinder' && p.targets) p.targets = p.targets.map(u=>enemies.find(e=>e.uid===u)).filter(Boolean);
    }
    S = {
      view:s.view||'battle', enc:s.enc||0, round:s.round||1, turnIdx:s.turnIdx||0, phase:s.phase||'hero',
      busy:!!s.busy, over:s.over||null, completed:s.completed||[], objectives:s.objectives||{},
      map:s.map||[], turnCount:s.turnCount||0, log:s.log||[],
      heroes, enemies, objects, barriers:s.barriers||[], floats:[], pending:p, anim:false
    };
    paintLog();
    refresh();
    syncLock();
  }
  function paintLog(){
    if(typeof S==='undefined' || !S) return;
    const side=document.getElementById('log');
    if(side) side.innerHTML=(S.log||[]).slice(-50).map(m=>`<p>${m}</p>`).join('');
    const ll=document.getElementById('logline');
    if(ll && S.log && S.log.length) ll.innerHTML=`<span class="ic">◆</span><span>${S.log[S.log.length-1]}</span>`;
  }
  function refresh(){
    if(typeof S==='undefined' || !S) return;
    const on=document.querySelector('.screen.on');
    if(!on) return;
    if(on.id==='scr-battle') render();
    else if(on.id==='scr-campaign') renderCampaign();
  }

  /* ---------- guest screen follow ---------- */
  function applyScreen(id){
    if(!id) return;
    if(id==='scr-reward') id='scr-battle';
    if(id==='scr-battle' || id==='scr-campaign'){
      if(modal && modal.classList.contains('on')) closeModal();
    }
    if(document.getElementById(id) && !document.getElementById(id).classList.contains('on')){
      showScreen(id);
      if(id==='scr-campaign') renderCampaign();
      if(id==='scr-battle') refresh();
    }
    syncLock();
  }

  /* ---------- actions ---------- */
  function send(obj, toHost){ if(!inRoom()) return; publish({...obj, from:st.myId}, toHost===undefined?{toHost:true}:{toHost:true}); }

  function deny(id, why){ if(id) publish({t:'denied', to:id, why}); }

  function handleAction(m){
    if(!inRoom() || !isHost()) return;
    if(!S){ deny(m.from,'nostate'); return; }
    if(!st.members.some(x=>x.id===m.from)) return;
    const idx = S.turnIdx;
    if(ownerOf(idx)!==m.from){ deny(m.from,'noturn'); return; }
    if(S.busy || S.over || S.phase!=='hero'){
      if(m.a!=='cancel') deny(m.from,'busy');
      return;
    }
    execAction(m);
  }

  function runAct(a){
    switch(a){
      case 'move': return actMove(false);
      case 'sprint': return actMove(true);
      case 'attack': return actAttack();
      case 'aid': return actAid();
      case 'equip': return actEquip();
      case 'special': return actSpecial();
      case 'struggle': return struggleFree();
      case 'end': return endTurn();
      case 'rewards': openRewards(); return;
      case 'rerollcat': {
        const h=activeHero();
        if(h){ h.reroll = h.reroll==='attack'?'save':h.reroll==='save'?'move':'attack'; render(); }
        return;
      }
      default: return;
    }
  }

  async function execAction(m){
    st.remoteAction = true;
    try{
      if(m.a==='act'){ await runAct(m.act); }
      else if(m.a==='expend'){ expendCard(m.which); }
      else if(m.a==='hex'){ await onHexTap(m.c, m.r); }
      else if(m.a==='token'){ await onToken(m.tok); }
      else if(m.a==='cancel'){ S.pending=null; render(); }
      else if(m.a==='reward'){
        const h=activeHero(); const r=h&&h.rewards[m.i];
        if(r){ if(r.kind==='healAlly'||r.kind==='burst'){ S.pending={type:r.kind==='healAlly'?'flask':'burst', ridx:m.i}; render(); } else useReward(m.i); }
      }
    }catch(err){ console.error('coop action', err); }
    finally{
      st.remoteAction = false;
      scheduleState(true);
    }
  }
  function scheduleState(force){
    if(!isHost()) return;
    if(force){ flushState(true); return; }
    markDirty();
  }

  /* ---------- FX / dice bridge ---------- */
  function sendFx(kind, payload){
    if(!isHost() || !inRoom()) return;
    flushState();                      // 순서 보장: 상태 먼저, 그 다음 연출
    publish({t:'fx', from:st.myId, ...kind, ...payload});
  }

  function wrapFx(){
    if(typeof FX==='undefined') return;
    ['moveTok','hit','burst','projectile','lunge','slash','text','recoil','dust','cutin'].forEach(name=>{
      const orig = FX[name];
      if(typeof orig!=='function') return;
      FX[name] = function(...args){
        if(isHost() && inRoom()){
          try{ sendFx({f:name}, {args: JSON.parse(JSON.stringify(args))}); }catch(e){}
        }
        return orig.apply(FX, args);
      };
    });
  }

  function replayFx(m){
    try{
      if(m.f==='dice') return replayDice(m.o);
      const fn = FX[m.f];
      if(typeof fn==='function') return Promise.resolve(fn.apply(FX, m.args||[]));
    }catch(e){}
    return null;
  }
  function replayDice(o){
    if(!o) return null;
    return Promise.resolve(Dice3D.open({
      kicker:o.kicker||'주사위', title:o.title||'', sub:o.sub||'',
      values:(o.values&&o.values.length?o.values:[1]),
      math:()=>o.mathHtml||'',
      note:'', auto:true, autoMs:520
    })).catch(()=>{});
  }

  function wrapDice(){
    if(typeof Dice3D==='undefined') return;
    const orig = Dice3D.open;
    Dice3D.open = function(o){
      const opts = Object.assign({}, o);
      if(isHost() && inRoom() && st.remoteAction){ opts.auto = true; opts.autoMs = Math.min(opts.autoMs||700, 800); }
      const p = orig(opts);
      if(isHost() && inRoom()){
        const info = { kicker:o.kicker, title:o.title, sub:o.sub, note:o.note||'' };
        Promise.resolve(p).then(r=>{
          const dice = (r && r.dice) ? r.dice : (o.values||[]);
          let html='';
          try{ html = (o.math && dice) ? o.math(dice) : ''; }catch(e){ html=''; }
          sendFx({f:'dice'}, {o: Object.assign(info, {values:dice, mathHtml:html})});
        }).catch(()=>{});
      }
      return p;
    };
  }

  /* ---------- engine wrappers ---------- */
  function wrapEngine(){
    const has = n => typeof window[n]==='function';

    if(has('canAct')){
      const orig = window.canAct;
      window.canAct = function(h){
        const ok = orig(h);
        if(!ok) return ok;
        if(!inRoom()) return ok;
        if(st.remoteAction) return ok;
        if(isGuest()) return false;
        return ownsTurn();
      };
    }
    if(typeof window.render==='function'){
      const orig = window.render;
      window.render = function(){
        const r = orig.apply(this, arguments);
        if(isHost() && inRoom()){ markDirty(); }
        syncLock();
        return r;
      };
    }
    if(typeof window.showScreen==='function'){
      const orig = window.showScreen;
      window.showScreen = function(id){
        const r = orig.apply(this, arguments);
        if(isHost() && inRoom()){
          publish({t:'screen', from:st.myId, id: id==='scr-reward' ? 'scr-battle' : id});
        }
        syncLock();
        return r;
      };
    }
    if(typeof window.openMenu==='function'){
      const orig = window.openMenu;
      window.openMenu = function(){
        const r = orig.apply(this, arguments);
        try{
          const foot = document.querySelector('#modal .mfoot');
          if(foot && !foot.querySelector('[data-cw-menu]')){
            const b=document.createElement('button');
            b.className='btn ghost'; b.dataset.cwMenu='1';
            b.textContent = inRoom() ? '🤝 친구 초대 · 영웅 분담' : '🤝 친구와 함께하기';
            b.onclick=()=>{ closeModal(); if(inRoom()) openLobby(); else openIdle(); };
            foot.appendChild(b);
          }
        }catch(e){}
        return r;
      };
    }
  }

  /* ---------- guest input routing ---------- */
  function guardClick(ev){
    if(!inRoom()) return;
    const el = ev.target;
    if(!el || !el.closest) return;
    if(el.closest('#cw-modal') || el.closest('#cw-pill') || el.closest('#cw-turnbar')) return;
    if(el.closest('#modal')){
      if(isGuest()){
        const mut = el.closest('[data-restart],[data-quit],[data-retry],[data-camp],[data-again],[data-start],[data-node]');
        if(mut){ ev.preventDefault(); ev.stopPropagation(); toast('진행은 호스트 화면에서 바뀝니다'); }
      }
      return;
    }
    if(isGuest() && el.closest('#btn-begin, #btn-new, #btn-recommend')){
      ev.preventDefault(); ev.stopPropagation(); toast('여정은 호스트가 시작합니다'); return;
    }

    const actBtn = el.closest('#actbar button');
    const cancel = el.closest('#pendhint [data-pend-cancel]');
    const tok = el.closest('#map [data-tok]');
    const hex = el.closest('#map [data-hex]');
    const rew = el.closest('[data-reward]');
    const pick = el.closest('[data-pick]');
    const owner = el.closest('[data-owner]');
    const next = el.closest('#btn-next');
    if(!actBtn && !cancel && !tok && !hex && !rew && !pick && !owner && !next) return;

    if(isGuest()){
      const mine = ownsTurn();
      if(actBtn || cancel || hex || tok || rew){
        ev.preventDefault(); ev.stopPropagation();
        if(!mine){ toast(ownerName(S?S.turnIdx:-1)+' 님의 턴입니다'); return; }
        if(actBtn){
          if(actBtn.dataset.expend){ send({t:'action', a:'expend', which:actBtn.dataset.expend}); return; }
          const a=actBtn.dataset.act;
          if(a) send({t:'action', a:'act', act:a});
          return;
        }
        if(cancel){ send({t:'action', a:'cancel'}); return; }
        if(rew){ send({t:'action', a:'reward', i:+rew.dataset.reward}); return; }
        if(tok){ send({t:'action', a:'token', tok:tok.dataset.tok}); return; }
        if(hex){ const [c,r]=hex.dataset.hex.split(',').map(Number); send({t:'action', a:'hex', c, r}); return; }
      }
      if(pick||owner||next){ ev.preventDefault(); ev.stopPropagation(); toast('보상 선택은 호스트가 진행합니다'); return; }
      return;
    }

    // 호스트: 내 영웅 차례가 아니면 조작 잠금
    if((actBtn||cancel||hex||tok||rew) && !ownsTurn() && S && !S.over){
      ev.preventDefault(); ev.stopPropagation();
      toast(ownerName(S.turnIdx)+' 님의 턴입니다');
      return;
    }
  }

  /* ---------- pill / turn bar / lock ---------- */
  function syncPill(){
    if(!pill) return;
    if(!inRoom()){ pill.classList.remove('on'); return; }
    pill.classList.add('on');
    pill.classList.toggle('off', !st.connected);
    const n = Math.max(1, st.members.length);
    pill.innerHTML = `<span class="dot"></span><b>${escH(st.code||'')}</b><span class="n">· ${n}명${st.role==='host'?' · 호스트':''}</span>`;
  }

  function syncLock(){
    if(!turnbar) return;
    const on = document.querySelector('.screen.on');
    const battle = on && on.id==='scr-battle';
    if(!inRoom() || !battle || typeof S==='undefined' || !S){
      turnbar.classList.remove('on','mine');
      document.body.classList.remove('cw-locked');
      return;
    }
    turnbar.classList.add('on');
    const mine = ownsTurn();
    const enemyTurn = S.busy || S.phase==='enemy';
    if(S.over){
      turnbar.classList.remove('mine');
      turnbar.innerHTML = `<span>${S.over==='win'?'조우 완료 — 보상 선택 중':'파티 전멸 — 호스트 화면 대기'}</span>`;
      document.body.classList.remove('cw-locked');
      return;
    }
    if(enemyTurn){
      turnbar.classList.remove('mine');
      turnbar.innerHTML = `<span><i class="spin"></i>적 활성화 중…</span>`;
      document.body.classList.add('cw-locked');
      return;
    }
    if(mine){
      turnbar.classList.add('mine');
      turnbar.innerHTML = `<span>내 차례 — ${escH(S.heroes[S.turnIdx]?S.heroes[S.turnIdx].name:'')}</span>`;
      document.body.classList.remove('cw-locked');
    }else{
      turnbar.classList.remove('mine');
      turnbar.innerHTML = `<span><i class="spin"></i>${escH(ownerName(S.turnIdx))} 님의 턴 진행 중…</span>`;
      document.body.classList.add('cw-locked');
    }
  }

  /* ---------- campaign start (host) ---------- */
  function startCampaign(){
    const party = (st.party.length?st.party:st.pick).slice(0,4);
    if(!party.length){ toast('영웅을 먼저 고르세요'); return; }
    st.started = true;
    publishLobby(true);
    closeModal();
    if(typeof UI!=='undefined') UI.party = party.slice();
    try{
      newCampaign(party);
      showScreen('scr-campaign');
      renderCampaign();
    }catch(e){ console.error(e); }
    flushState(true);
    toast('여정을 시작합니다 — 친구 화면도 함께 움직입니다');
  }

  /* ---------- title / menu entry points ---------- */
  function injectTitleButton(){
    const host = document.querySelector('#scr-title .t-btns');
    if(!host || document.getElementById('btn-coop')) return;
    const row=document.createElement('div');
    row.className='row';
    row.innerHTML='<button class="btn ghost" id="btn-coop" type="button">🤝 친구와 함께하기 (멀티플레이)</button>';
    host.insertBefore(row, host.querySelector('.row'));
    row.querySelector('button').addEventListener('click', ()=>{
      if(typeof sfx==='function') sfx('ui');
      if(inRoom()) openLobby(); else openIdle();
    });
  }

  /* ---------- invite link ---------- */
  function checkInvite(){
    const q = new URLSearchParams(location.search);
    const code = normalizeCode(q.get('room')||'');
    if(!code) return;
    st.pendingCode = code;
    st.enabled = false;
    buildDom();
    const nick = readNick();
    const tryAuto = q.get('auto')!=='0' && !!nick;
    if(tryAuto){
      st.role='guest'; st.myName=nick; st.code=code; st.myId=rndId();
      st.view='busy'; st.busyMsg='초대 링크로 접속 중…'; openModal();
      joinRoom(code).catch(()=>{});
    }else{
      st.tab='join'; st.view='idle'; st.err=''; openModal();
      setTimeout(()=>{ const el=box.querySelector('#cw-code'); if(el){ el.value=code; box.querySelector('#cw-nick')?.focus(); } },60);
    }
  }

  /* ---------- init ---------- */
  function init(){
    buildDom();
    injectTitleButton();
    wrapEngine();
    wrapFx();
    wrapDice();
    document.addEventListener('click', guardClick, true);
    window.addEventListener('pagehide', ()=>{ if(inRoom()){ try{ publish({t:'bye',from:st.myId,host:isHost()},{toHost:!isHost()}); }catch(e){} } });
    checkInvite();
    syncPill();
  }

  return {
    init, version: VERSION,
    open: ()=> inRoom()?openLobby():openIdle(),
    leave: ()=> leaveRoom(true),
    state: ()=>({ enabled:st.enabled, role:st.role, code:st.code, connected:st.connected, broker:st.broker,
                  members:st.members.map(m=>({id:m.id,name:m.name,online:m.online})), claims:{...st.claims},
                  party:st.party.slice(), myId:st.myId, hostId:st.hostId, started:st.started }),
    invite: (code)=> inviteUrl(code||st.code),
    lastError: ()=> st.err
  };
})();

if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded', ()=>Coop.init());
}else{
  Coop.init();
}
