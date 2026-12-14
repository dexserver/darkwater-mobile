/* ================= DATA ================= */
const HEROES = [
  {
    id:'edmark', name:'에드마크 발로란', title:'만티코어 기사', role:'전사 · 탱커',
    move:{dice:1}, def:3, hp:8,
    weapons:[{name:'만티코어 도끼', range:1, dice:2, hit:3, tag:'근접'}],
    passive:{name:'타오르는 성미', desc:'방어에 성공할 때마다 D6을 굴려 5+이면 공격자에게 피해 1.'},
    equip:{name:'만티코어의 방패', desc:'소모: 방어 굴림 전에 피해 1을 자동으로 막는다.'},
    special:null,
    color:'#c9a75e', bg:'rgba(201,167,94,.22)',
    lore:'함메르할 아크샤에서 가장 뛰어난 전사라고 스스로 말하는 남자. 성난 성미와 커다란 모자만큼이나 확실한 방패를 가졌다.'
  },
  {
    id:'drolf', name:'드롤프 아이언헤드', title:'노련한 탐험가', role:'원거리 · 정찰',
    move:{fixed:3}, def:4, hp:7,
    weapons:[
      {name:'석궁', range:4, dice:2, hit:3, tag:'원거리'},
      {name:'손도끼', range:1, dice:2, hit:4, tag:'근접'}
    ],
    passive:{name:'질주 돌파', desc:'질주할 때 치명 헥스와 함정(속박) 헥스의 효과를 무시한다.'},
    equip:{name:'레인저 키트', desc:'소모: 이번 이동에서 막힌 헥스 1개를 통과할 수 있다.'},
    special:null,
    color:'#d98d4a', bg:'rgba(217,141,74,.2)',
    lore:'산맥보다 습지와 숲이 편한 드워프. 고집스럽게 길을 뚫고, 보물을 먼저 차지해 동료들의 원성을 산다.'
  },
  {
    id:'bren', name:'브렌 틸리스', title:'배교자 성녀', role:'근접 · 지원',
    move:{dice:1}, def:4, hp:7,
    weapons:[{name:'성검', range:1, dice:2, hit:3, tag:'근접'}],
    passive:{name:'성녀의 인도', desc:'턴마다 이동·공격·방어 중 한 종류를 골라, 그 종류의 주사위를 턴당 1회 재굴림.'},
    equip:{name:'과거의 유물', desc:'보상 카드를 버릴 때 D6 5+이면 버리지 않고 보존한다.'},
    special:null,
    color:'#e7d7a8', bg:'rgba(231,215,168,.2)',
    lore:'성인 욘다라의 후계자이자 용병. 먼지 쌓인 유물의 힘으로 불운한 주사위를 되돌린다.'
  },
  {
    id:'inara', name:'이나라 사이온', title:'정화의 칼날', role:'원거리 · 제어',
    move:{dice:1}, def:5, hp:6,
    weapons:[{name:'수류 삼지창', range:3, dice:2, hit:3, tag:'원거리'}],
    passive:{name:'흐르는 물의 검', desc:'물의 장벽에 인접해 있으면 이동력 +1.'},
    equip:{name:'물의 장벽', desc:'1 에너지: 3헥스 안의 빈 헥스에 적을 막는 물의 장벽을 세운다. (재사용)'},
    special:'barrier',
    color:'#5fd6b8', bg:'rgba(95,214,184,.2)',
    lore:'영원샘의 물을 지닌 노련한 전사. 성수를 응축해 적의 길을 끊는 장벽을 세운다.'
  },
  {
    id:'drasher', name:'드래셔 본', title:'아락 클로르 족장', role:'근접 · 광전사',
    move:{dice:1}, def:4, hp:8,
    weapons:[{name:'야수 도끼', range:1, dice:3, hit:3, tag:'근접'}],
    passive:{name:'분노 축적', desc:'피해를 받거나 적을 처치할 때마다 분노 +1. 분노 3을 터뜨려 공격 주사위 +2.'},
    equip:{name:'흑단 발톱', desc:'소모: 스스로 피해 1을 받고 분노 +2.'},
    special:'claw',
    color:'#c2513f', bg:'rgba(194,81,63,.22)',
    lore:'야수의 힘을 주는 유물 흑단 발톱의 족장. 싸우면 싸울수록 광기 어린 분노가 쌓인다.'
  },
  {
    id:'kelthannor', name:'켈타노르', title:'숲의 왕자', role:'원거리 · 기동',
    move:{fixed:5}, def:4, hp:7,
    weapons:[{name:'사냥 활', range:5, dice:2, hit:3, tag:'원거리'}],
    passive:{name:'질풍 도약', desc:'하급 적이 차지한 헥스를 통과해 이동할 수 있다.'},
    equip:{name:'사냥 뿔피리', desc:'소모: 아군 1명을 1헥스 이동시킨다.'},
    special:'horn',
    color:'#8fce7a', bg:'rgba(143,206,122,.2)',
    lore:'켄타우로스의 몸으로 활을 쏘며 달리는 쿠르노시. 상처의 왕자의 목을 벨 때까지 멈추지 않는다.'
  },
  {
    id:'jacobus', name:'자코부스 바인', title:'비취 마법사', role:'마법 · 소환',
    move:{dice:1}, def:5, hp:6,
    weapons:[{name:'덩굴뿌리 지팡이', range:3, dice:2, hit:4, tag:'마법'}],
    passive:{name:'위스퍼', desc:'위스퍼를 소환해 그 자리에서 공격하거나, 위스퍼와 위치를 바꿀 수 있다.'},
    equip:{name:'위스퍼 소환', desc:'1 에너지: 인접 빈 헥스에 정령 위스퍼를 소환한다. 다시 쓰면 위치를 교환한다.'},
    special:'wisper',
    color:'#8fb3e8', bg:'rgba(143,179,232,.2)',
    lore:'생명의 영역에 조율된 비취 마법사. 정령 위스퍼를 통해 시야를 얻고, 덩굴로 적을 묶는다.'
  }
];

const ENEMIES = {
  kelpie:{ id:'kelpie', name:'늪 켈피', role:'하급 · 군집', group:3, def:0, hp:2, move:5, dice:2, hit:4, range:1,
    special:'retch', specialName:'구토',
    specialDesc:'3헥스 안의 영웅 1명을 오염(Splattered) 상태로 만든다.',
    deathDesc:'치명타로 처치되면 터져 인접 영웅을 오염시킨다.',
    color:'#8fb8a0', bg:'rgba(143,184,160,.18)' },
  wretch:{ id:'wretch', name:'역병노예', role:'하급 · 군집', group:3, def:0, hp:2, move:5, dice:2, hit:5, range:1,
    special:'summon', specialName:'시체 소환',
    specialDesc:'죽은 역병노예 하나를 자신의 헥스에 다시 세운다.',
    color:'#a4bf43', bg:'rgba(164,191,67,.16)' },
  pestigor:{ id:'pestigor', name:'페스티고어', role:'중급 · 군집', group:2, def:1, hp:3, move:5, dice:3, hit:4, range:1,
    special:'frenzy', specialName:'광분의 울음',
    specialDesc:'3헥스 안의 페스티고어들이 1헥스씩 전진한다.',
    color:'#c7a24e', bg:'rgba(199,162,78,.16)' },
  templar:{ id:'templar', name:'역병 신전 기사', role:'중급 · 정예', group:1, def:1, hp:5, move:4, dice:3, hit:4, range:1,
    special:'rotaura', specialName:'부패의 오라',
    specialDesc:'인접 영웅의 핵심 카드 1장을 소모시킨다.',
    color:'#7f8b52', bg:'rgba(127,139,82,.18)' },
  cankerborn:{ id:'cankerborn', name:'타락귀', role:'중급 · 대형', group:1, def:2, hp:6, move:4, dice:3, hit:4, range:1,
    special:'stench', specialName:'악취',
    specialDesc:'2헥스 안의 모든 영웅에게 피해 1.',
    color:'#9db83a', bg:'rgba(157,184,58,.18)' },
  foulhoof:{ id:'foulhoof', name:'주술사 파울후프', role:'보스 · 주술', boss:true, group:1, def:2, hp:9, move:4, dice:3, hit:4, range:3,
    special:'rust', specialName:'부식의 주문',
    specialDesc:'영웅 1명의 장비와 보상 카드를 부식시킨다.',
    color:'#b9c96a', bg:'rgba(185,201,106,.2)' },
  mulgoth:{ id:'mulgoth', name:'도살자 멀고스', role:'보스 · 학살', boss:true, group:1, def:1, hp:12, move:4, dice:4, hit:4, range:1,
    special:'spine', specialName:'척추 꺾기',
    specialDesc:'인접 영웅을 붙잡아 방어 굴림 없이 피해 2를 준다.',
    color:'#c2513f', bg:'rgba(194,81,63,.2)' },
  belga:{ id:'belga', name:'낭종마녀 벨가', role:'보스 · 역병', boss:true, group:1, def:1, hp:10, move:4, dice:3, hit:4, range:3,
    special:'cauldron', specialName:'역병 가마솥',
    specialDesc:'3헥스 안의 모든 영웅에게 D3 피해.',
    color:'#a4bf43', bg:'rgba(164,191,67,.22)' },
  gelgus:{ id:'gelgus', name:'병마 대공 겔거스 퍼스트', role:'최종 보스 · 악마 왕자', boss:true, group:1, def:2, hp:16, move:4, dice:4, hit:4, range:1,
    special:'despair', specialName:'절망의 군림',
    specialDesc:'인접 영웅의 체력을 1로 만들고 공격 주사위를 늘린다.',
    color:'#b07ad9', bg:'rgba(176,122,217,.22)' }
};

/* map legend
   .  바닥     #  막힌 헥스(잔해·기둥)     ~  속박(진흙)
   ^  치명(산성)  W  깊은 물(통행 불가)   E  탈출구
*/
const ENCOUNTERS = [
  {
    id:0, act:'ACT I', name:'수도원 외곽 늪지', goal:'nests',
    objective:'산란 구덩이 2개를 파괴하고 탈출구로 나가라',
    enemyGoal:'둥지에서 켈피가 계속 태어난다',
    brief:'비취 수도원의 바깥 늪. 켈피의 산란 구덩이가 길목을 막고 있다. 영웅들은 여기서 첫 발을 딛는다.',
    rule:'산란: 파괴되지 않은 둥지 옆에 라운드마다 늪 켈피 1마리가 태어난다.',
    map:[
      '#EE###EE#',
      '#.......#',
      '#..~..~.#',
      '....~....',
      '#..#.#..#',
      '#..N.N..#',
      '#.......#',
      '#..~....#',
      '#..#.#..#',
      '.........'
    ],
    deploy:[[3,9],[4,9],[5,9],[6,9]],
    spawns:[
      {type:'kelpie', at:[[2,3],[5,3],[7,3]]},
      {type:'wretch', at:[[1,2],[7,2],[4,4]]}
    ],
    objects:[
      {kind:'nest', at:[3,5], hp:4},
      {kind:'nest', at:[5,5], hp:4}
    ],
    exit:[[1,0],[2,0],[6,0],[7,0]],
    rewardTier:1
  },
  {
    id:1, act:'ACT I', name:'부패한 회랑', goal:'treasure',
    objective:'보물 2개를 확보하고 탈출구로 나가라 (파울후프 처치 시에도 열린다)',
    enemyGoal:'주술사가 회랑을 진흙으로 채운다',
    brief:'무너진 회랑의 기둥 사이로 보물이 반짝인다. 그 중심에 주술사 파울후프가 서 있다.',
    rule:'진흙 늪: 라운드가 끝날 때마다 빈 헥스 하나가 진흙(속박)으로 변한다.',
    map:[
      '#########',
      '#..E....#',
      '#.#...#.#',
      '....~....',
      '#.#.~.#.#',
      '#..T.T..#',
      '#.#.#.#.#',
      '#...~...#',
      '#.#...#.#',
      '#.......#'
    ],
    deploy:[[2,9],[3,9],[4,9],[5,9]],
    spawns:[
      {type:'foulhoof', at:[[4,2]]},
      {type:'pestigor', at:[[2,3],[6,3]]},
      {type:'wretch', at:[[2,5],[6,5]]},
      {type:'kelpie', at:[[1,4],[7,4]]}
    ],
    objects:[
      {kind:'treasure', at:[3,5]},
      {kind:'treasure', at:[5,5]}
    ],
    exit:[[3,1]],
    rewardTier:1
  },
  {
    id:2, act:'ACT II', name:'비취 성소 입구', goal:'boss',
    objective:'도살자 멀고스를 처치하라',
    enemyGoal:'신전 기사가 보스를 지킨다',
    brief:'비취 성소의 봉인된 문 앞. 멀고스와 그의 역병 신전 기사들이 길을 막아선다.',
    rule:'부패의 성소: 역병 신전 기사가 살아 있는 동안 멀고스가 받는 피해가 1 줄어든다.',
    map:[
      '#########',
      '#.......#',
      '#.##.##.#',
      '#.......#',
      '#.##.##.#',
      '#.......#',
      '#..~.~..#',
      '#.......#',
      '#.##.##.#',
      '#.......#'
    ],
    deploy:[[2,9],[3,9],[4,9],[5,9]],
    spawns:[
      {type:'mulgoth', at:[[4,3]]},
      {type:'templar', at:[[1,2],[7,2]]},
      {type:'pestigor', at:[[2,5],[6,5]]}
    ],
    objects:[],
    exit:null,
    rewardTier:2
  },
  {
    id:3, act:'ACT II', name:'오염된 약초원', goal:'growths',
    objective:'부패 덩굴 3개를 파괴한 뒤 낭종마녀 벨가를 처치하라',
    enemyGoal:'덩굴이 살아 있는 동안 벨가는 상처를 받지 않는다',
    brief:'영원샘을 오염시키는 약초원. 땅에서 살아 움직이는 부패가 솟아오르고, 낭종마녀가 그 중심에 있다.',
    rule:'살아 움직이는 부패: 덩굴이 하나라도 살아 있으면 벨가는 피해를 받지 않는다.',
    map:[
      '#########',
      '#.G...G.#',
      '#.......#',
      '#.~~.~~.#',
      '#.......#',
      '#.G..~..#',
      '#.......#',
      '#..~.~..#',
      '#.......#',
      '#.......#'
    ],
    deploy:[[2,9],[3,9],[4,9],[5,9]],
    spawns:[
      {type:'belga', at:[[4,4]]},
      {type:'kelpie', at:[[1,3],[7,3]]},
      {type:'pestigor', at:[[3,2],[5,2]]}
    ],
    objects:[
      {kind:'growth', at:[2,1], hp:3},
      {kind:'growth', at:[6,1], hp:3},
      {kind:'growth', at:[2,5], hp:3}
    ],
    exit:null,
    rewardTier:2
  },
  {
    id:4, act:'ACT III', name:'영원샘의 심장', goal:'final',
    objective:'병마 대공 겔거스 퍼스트를 처치하라',
    enemyGoal:'겔거스는 라운드마다 강해진다',
    brief:'영원샘의 심장부. 겔거스 퍼스트가 부패의 왕좌에 앉아 있다. 여기서 끝내야 한다.',
    rule:'절망의 군주: 라운드가 바뀔 때마다 겔거스의 공격 주사위가 1개 늘어난다.',
    map:[
      '#########',
      '#.......#',
      '#..W.W..#',
      '#.W...W.#',
      '#.......#',
      '#.W...W.#',
      '#..W.W..#',
      '#.......#',
      '#.......#',
      '#.......#'
    ],
    deploy:[[2,9],[3,9],[4,9],[5,9]],
    spawns:[
      {type:'gelgus', at:[[4,4]]},
      {type:'templar', at:[[2,4],[6,4]]},
      {type:'cankerborn', at:[[4,6]]},
      {type:'wretch', at:[[1,7],[7,7]]}
    ],
    objects:[],
    exit:null,
    rewardTier:3
  }
];

const REWARDS = [
  {id:'sip',    name:'영원샘의 물약',   kind:'healSelf',  val:6, text:'이 영웅의 체력을 D6 회복. 취약 상태에서도 사용할 수 있다.'},
  {id:'flask',  name:'성수의 병',       kind:'healAlly',  val:3, text:'3헥스 안의 아군 1명 체력을 D3 회복.'},
  {id:'feather',name:'만티코어의 깃털', kind:'energy',    val:2, text:'즉시 에너지 +2. 행동 순서를 다시 짠다.'},
  {id:'incense',name:'순례자의 향',     kind:'cleanse',   val:0, text:'3헥스 안 아군의 오염·약화를 모두 정화.'},
  {id:'tablet', name:'고대의 서판',     kind:'atkBonus',  val:2, text:'다음 공격에 주사위 +2.'},
  {id:'seed',   name:'비취 씨앗',       kind:'healNear',  val:2, text:'인접한 모든 아군 체력 2 회복.'},
  {id:'ward',   name:'수호의 성표',     kind:'guard',     val:1, text:'다음 방어 굴림에서 피해 1을 자동으로 막는다.'},
  {id:'bomb',   name:'성수 폭탄',       kind:'burst',     val:2, text:'2헥스 안의 적 하나에게 피해 2 (방어 무시).'}
];
