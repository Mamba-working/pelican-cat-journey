// The story. Facts come from v6/cat-journey/wind/回忆依据.md and the film; what is
// imagined is marked ✎ where the player reads it. Album pages follow the order the
// memories appear in the film (v6 shot bible, v02 then v05); the first meeting
// stands first because the whole album opens on it.

// The line on the back of the first photo. The user writes it; change only this.
export const FIRST_BACK = '（这一行留给你来写）';

const R = 'assets/album/';
export const PAGES = [
  { id: 'cover', kind: 'cover' },
  { id: 'meet', kind: 'memory', title: '第一次见面', photo: R + 'hand-1.webp', pop: R + 'pop-meet.webp', frame: [0.255, 0.297, 0.451, 0.512], clip: 'assets/clips/meet.mp4', item: null,
    note: '妹妹扒着笼门，哥哥躲在后面。两个人蹲在笼子前看了很久，选中了胆小的哥哥。✎ 碰两下，是这本相册给它们编的暗号。' },
  { id: 'pretend', kind: 'memory', title: '谁先笑', photo: R + 'knead-1.webp', pop: R + 'pop-pretend.webp', frame: [0.281, 0.234, 0.419, 0.453], clip: 'assets/clips/pretend.mp4', item: 'quilt', tilt: 2,
    note: '谁先到家，谁就先躺下装睡。另一个人戳一戳，或者盯着等对方先笑。两个人都装过。',
    back: '谁先笑，谁就输了。' },
  { id: 'computer', kind: 'memory', title: '电脑城', photo: R + 'cart-2.webp', pop: R + 'pop-computer.webp', frame: [0.3, 0.44, 0.4, 0.34], clip: 'assets/clips/computer.mp4', item: 'strap', tilt: -1.5,
    note: '她陪他和朋友去电脑城，支持他买下了当时配置最好的那台。两个人一起把它拉回了家。',
    back: '是你让我买下的。' },
  { id: 'winter', kind: 'memory', title: '冬天的晚上', photo: R + 'sleeve-1.webp', pop: R + 'pop-winter.webp', frame: [0.302, 0.387, 0.378, 0.402], clip: 'assets/clips/quilt.mp4', item: 'yarn', tilt: 1.5,
    note: '林林把它带回家。冬天的晚上，总把它抱在怀里。那时候它才这么小。',
    back: '它那时候才这么小。' },
  { id: 'friday', kind: 'memory', title: '周五', photo: R + 'green-1.webp', pop: R + 'pop-friday.webp', frame: [0.3, 0.1, 0.27, 0.56], clip: 'assets/clips/skirt.mp4', item: 'sequin', tilt: -2.5,
    note: '他特意请了周五的假，陪她去逛奥特莱斯。那天她穿了一条好看的裙子，整个下午都很开心。',
    back: '那条裙子很好看。' },
  { id: 'hotel', kind: 'memory', title: '说买榴莲的那次', photo: R + 'hotel-1.webp', pop: R + 'pop-hotel.webp', frame: [0.318, 0.312, 0.344, 0.355], clip: 'assets/clips/suitcase.mp4', item: 'tag', tilt: 2,
    note: '有一回，她生气拎着行李去了酒店。他追了过去，说给她买榴莲，她就不气了。',
    back: '说好的榴莲。' },
  { id: 'tianai', kind: 'memory', title: '甜爱路', photo: R + 'gold-1.webp', pop: R + 'pop-tianai.webp', frame: [0.3, 0.16, 0.4, 0.58], stills: [R + 'gold-1.webp', R + 'gold-2.webp'], item: 'booklet', tilt: -1,
    note: '在上海虹口甜爱路领证。她拍照的时候很开心。他看起来有点拘谨，其实心里也一样高兴。',
    back: '其实那天我也很高兴。' },
  { id: 'commute', kind: 'memory', title: '下班', photo: R + 'wheels-1.webp', pop: R + 'pop-commute.webp', frame: [0.3, 0.22, 0.36, 0.44], clip: 'assets/clips/reunion.mp4', item: 'bell', tilt: 1,
    note: '下班的路上，她骑哈啰，他骑美团。她先跑，他在后面拼命蹬，很快追平，一起到家。',
    back: '追上你，一起回家。' },
  { id: 'station', kind: 'memory', title: '出站口', photo: R + 'platform-2.webp', pop: R + 'pop-station.webp', frame: [0.33, 0.33, 0.34, 0.38], flip: true, item: 'ticket', tilt: -2,
    note: '以前去接飞机，去接动车。她一看见他，就开开心心地冲过来抱住他。',
    back: '每次都是你先跑过来。' },
  { id: 'later', kind: 'later', title: '以后', photo: R + 'three.webp', note: '画的，现在的样子。', back: '' }
];

// The things the cat brings back; each opens its own page.
export const ITEMS = {
  strap: { src: 'assets/items/strap.webp', name: '箱带' },
  quilt: { src: 'assets/items/quilt.webp', name: '被角' },
  yarn: { src: 'assets/items/yarn.webp', name: '毛线' },
  sequin: { src: 'assets/items/sequin.webp', name: '亮片' },
  tag: { src: 'assets/items/tag.webp', name: '行李牌' },
  booklet: { src: 'assets/items/booklet.webp', name: '红本' },
  bell: { src: 'assets/items/bell.webp', name: '车铃' },
  ticket: { src: 'assets/items/ticket.webp', name: '车票' }
};

// Scenes, in pixels of the painting as generated (2172 x 724). Levels are the
// lines the cat walks on, each set on a top surface the painting really shows,
// with nothing painted in front of it; links are where it jumps, by age.
export const SCENES = {
  // Inside the kittens' cage, seen through its door. Kittens are drawn at
  // twice the usual size here: the painting is a close view.
  cage: {
    img: 'assets/bg/cage.webp', w: 2172, h: 724, view: 560, catScale: 2, surface: 'rug', catAt: 0.72,
    levels: [
      { id: 'mat', y: 612, x0: 260, x1: 1800 },
      { id: 'house', y: 516, x0: 480, x1: 580 },
      { id: 'front', y: 668, x0: 300, x1: 1800 }
    ],
    links: [{ a: 'house', b: 'mat', ax: 575, bx: 650 }],
    grade: { mul: 'rgb(255,240,224)', vignette: 0.42 },
    glows: [{ x: 1650, y: 140, r: 320, color: 'rgba(255,205,140,A)', a: 0.5 }]
  },
  room: {
    img: 'assets/bg/room.webp', w: 2172, h: 724, view: 400,
    levels: [
      { id: 'floor', y: 642, x0: 40, x1: 2150 },
      { id: 'stool', y: 487, x0: 585, x1: 645 },
      { id: 'bed', y: 418, x0: 1290, x1: 1840 },
      { id: 'sill', y: 399, x0: 1968, x1: 2012 }
    ],
    links: [
      { a: 'floor', b: 'stool', ax: 672, bx: 640, min: 'young' },
      { a: 'floor', b: 'bed', ax: 1895, bx: 1815, min: 'adult' },
      { a: 'bed', b: 'sill', ax: 1830, bx: 1972, min: 'adult' }
    ]
  },
  far: { img: 'assets/bg/endfar.webp', w: 2172, h: 724, view: 724, levels: [{ id: 'floor', y: 600, x0: 0, x1: 2172 }], links: [] }
};

// Light for each time of day (multiply wash, glows, darkness).
export const LIGHT = {
  winter: { grade: { mul: 'rgb(226,232,246)', vignette: 0.38 }, glows: [{ x: 790, y: 262, r: 230, color: 'rgba(255,205,140,A)', a: 0.85 }, { x: 2088, y: 345, r: 160, color: 'rgba(255,210,150,A)', a: 0.7 }] },
  spring: { grade: { mul: 'rgb(255,247,232)', vignette: 0.28 }, glows: [{ x: 2010, y: 250, r: 420, color: 'rgba(255,236,190,A)', a: 0.5 }] },
  evening: { grade: { mul: 'rgb(246,214,178)', vignette: 0.42 }, glows: [
    { x: 790, y: 262, r: 240, color: 'rgba(255,196,120,A)', a: 0.95, on: false },
    { x: 2088, y: 345, r: 190, color: 'rgba(255,200,130,A)', a: 0.9, on: false },
    { x: 1080, y: 80, r: 560, color: 'rgba(255,190,120,A)', a: 0.45, on: false }
  ] },
  night: { grade: { mul: 'rgb(150,162,205)', vignette: 0.55 }, dark: 0.64, catLight: 0.85, glows: [
    { x: 2040, y: 220, r: 300, color: 'rgba(150,175,255,A)', a: 0.6, hole: true },
    { x: 1420, y: 400, r: 120, color: 'rgba(190,215,255,A)', a: 0.9, hole: true, on: false, id: 'phone' }
  ] }
};

// ---------------------------------------------------------------- chapters
// Each chapter is an async function over the game's API (main.js `G`).
export const CHAPTERS = [
  { id: 'prologue', name: '序', run: prologue },
  { id: 'c1', name: '笼门后', run: chapter1, fills: ['meet'] },
  { id: 'c2', name: '慢慢长大', run: chapter2, fills: ['winter', 'computer', 'pretend'] },
  { id: 'c3', name: '她来的日子', run: chapter3, fills: ['friday', 'hotel', 'tianai', 'commute', 'station'] },
  { id: 'c4', name: '一千二百公里', run: chapter4 },
  { id: 'c5', name: '去找她', run: chapter5 },
  { id: 'end', name: '两下', run: ending }
];

const ease = (u) => u * u * (3 - 2 * u);

// The film ends on black. Two soft taps come first; then the light finds a kitten.
async function prologue(G) {
  G.quiet(true);
  G.black(true, 0);
  await G.wait(1.6);
  G.sound.call(1, 0.4);
  await G.wait(0.5);
  G.sound.call(2, 0.4);
  await G.wait(2);
}

// Inside the cage: the sister at the door, her brother hiding in the little
// house. He touches her paw twice and she answers; two people come; the door
// opens and a hand waits, palm up, until he dares to come.
async function chapter1(G) {
  G.scene('cage');
  G.music('bach');
  const C = G.cat;
  C.age = 'kitten';
  G.place('house', 528, 1);
  C.hidden = true;
  const sis = G.sister('front', 990, -1);
  sis.rest = 'cling';
  const door = G.cageFront();
  G.peek(true, 528, 450);
  G.frame(900, 420, 560);
  G.cut(true);
  G.quiet(true);
  G.black(false, 3);
  await G.card('第一章', '笼门后', '方笼一格一格地叠着。妹妹扒着笼门，哥哥躲在后面。');
  await G.wait(0.8);
  G.sound.voice('kitten', 0.35, 1.3);
  await G.wait(1.6);
  G.quiet(false);
  G.cut(false);
  G.chapter('第一章 · 笼门后');

  // Out of the little house, to her.
  const tSis = G.target({ at: () => [sis.x, sis.y - 90], ring: 46 });
  G.hint('哥哥躲在小木屋里。点一下妹妹，出去找她');
  await G.tapOn(tSis);
  G.untarget(tSis);
  G.hint('');
  G.peek(false);
  C.hidden = false;
  G.frame(null);
  sis.rest = 'sit';
  sis.hop(1140, 612, { level: 'mat', arc: 24 }).then(() => { sis.dir = -1; });
  G.sound.voice('kitten', 0.3, 1.35);
  await G.go('mat', 1004);
  C.dir = 1;

  // Paw to paw: he touches twice, she answers twice.
  sis.rest = 'reach';
  await G.wait(0.6);
  const touch = [1072, 588];
  const tPaw = G.target({ x: touch[0], y: touch[1], ring: 26 });
  G.hint('她伸出了爪子。碰碰她，碰两下');
  await G.touchTwice(tPaw, async (n) => {
    C.pose('tap', { once: true });
    await G.wait(0.3);
    G.sound.call(n);
    G.ripple(...touch);
    await G.wait(0.45);
  });
  G.untarget(tPaw);
  G.hint('');
  G.cut(true);
  await G.wait(0.5);
  for (const [pose, n] of [['lift', 0], ['reach', 1], ['back', 0], ['reach2', 2]]) {
    sis.rest = pose;
    if (n) { G.sound.answer(n); G.ripple(...touch, true); }
    await G.wait(n ? 0.42 : 0.2);
  }
  sis.rest = 'happy';
  G.sound.voice('kitten', 0.3, 1.4);
  await G.wait(1.2);

  // They curl up together.
  const pair = G.actor(G.sprite('kpair', 1072, 612, 92, 1));
  pair.alpha = 0;
  for (let i = 1; i <= 36; i++) { const u = ease(i / 36); pair.alpha = u; C.alpha = sis.alpha = 1 - u; await G.wait(1 / 30); }
  C.hidden = sis.hidden = true;
  C.alpha = sis.alpha = 1;
  G.sound.voice('purr', 0.35);
  await G.pan(1072, 540, 330, 2.6);
  G.say('碰两下。这是它们俩的暗号。', 3.6);
  await G.wait(4.2);

  // Footsteps. Two people stop in front of the cage.
  for (let i = 0; i < 4; i++) { G.sound.paw('thud', 0.42); await G.wait(0.5); }
  const come = G.visitors();
  await G.pan(1060, 420, 560, 2);
  G.say('有两个人在笼子前蹲下，看了很久。', 3.8);
  await come;
  // She is up at the door at once; he runs back into the little house.
  for (let i = 1; i <= 12; i++) { pair.alpha = 1 - i / 12; await G.wait(1 / 30); }
  G.drop(pair);
  Object.assign(C, { hidden: false, x: 1010, dir: -1, y: 612, level: 'mat' });
  Object.assign(sis, { hidden: false, x: 1110, dir: 1, y: 612, level: 'mat' });
  G.sound.voice('kitten', 0.42, 1.3);
  sis.rest = 'cling';
  sis.hop(990, 668, { level: 'front' }).then(() => { sis.dir = -1; });
  C.running = true;
  await G.go('house', 528);
  C.hidden = true;
  G.peek(true, 528, 450);
  await G.wait(1.4);

  // The cage door opens; light comes in, and a hand, palm up.
  G.sound.play('lock', 0.6);
  await G.wait(0.4);
  for (let i = 1; i <= 64; i++) { door.open = ease(i / 64); await G.wait(1 / 40); }
  G.visitorsLight(false);
  G.glow({ x: 1380, y: 200, r: 520, color: 'rgba(255,214,160,A)', a: 0.16 });
  G.grade({ mul: 'rgb(255,242,228)', vignette: 0.32 });
  const hand = G.hand('mat', 1430, { h: 150, rise: 6 });
  await G.wait(2.6);
  G.cut(false);

  // He creeps out, low.
  const tHand = G.target({ at: hand.palm, ring: 42 });
  G.hint('那只手在等它。点一下那只手');
  await G.tapOn(tHand);
  G.hint('');
  G.peek(false);
  C.hidden = false;
  C.crawl = true;
  await G.go('mat', 880);
  // Halfway, he stops and looks back at the little house.
  C.dir = -1;
  await G.wait(1.4);
  // She comes down to him, touches noses, and steps back toward the door.
  sis.rest = 'sit';
  await sis.hop(1060, 612, { level: 'mat', arc: 22 });
  await G.walk(sis, 'mat', 962);
  sis.dir = -1;
  C.dir = 1;
  G.sound.voice('kitten', 0.28, 1.42);
  await G.wait(1.3);
  G.walk(sis, 'mat', 1110).then(() => { sis.dir = -1; });
  G.hint('再靠近一点');
  await G.tapOn(tHand);
  G.hint('');
  await G.go('mat', hand.palm()[0] - 92);
  C.crawl = false;
  C.dir = 1;
  G.hint('踩上去');
  await G.tapOn(tHand);
  G.untarget(tHand);
  G.hint('');
  G.cut(true);
  await C.hop(hand.palm()[0], hand.palm()[1] + 3, { dur: 0.5, arc: 26 });
  await G.wait(0.7);

  // Up, and out through the door. He looks back down at her.
  sis.rest = 'cling';
  sis.hop(990, 668, { level: 'front' }).then(() => { sis.dir = 1; });
  G.pan(1240, 470, 600, 2.8);
  await hand.lift(C, 170, 0.22, 2.8);
  C.dir = -1;
  await G.wait(0.6);
  G.sound.voice('kitten', 0.45, 1.3);
  await G.wait(2.8);
  G.fade(true, 1.8, true);
  await G.wait(2);
  G.clearCage();
  G.frame(null);
  C.hidden = false;
  C.grow = 1;
  await G.whiteCard('', '那天，他们选了胆小的哥哥。');
  G.cut(false);
  G.black(true, 0);
  await G.albumFirst();
  await G.card('', '', '林林把它带回了家。冬天的晚上，总把它抱在怀里。');
}

async function chapter2(G) {
  G.scene('room', 'winter');
  G.music('bach');
  G.cat.age = 'kitten';
  G.view(300);
  G.place('floor', 300, 1);
  G.shadow('lin', 1560, 642, 380, 0.22);
  G.black(false, 2);
  await G.card('第二章', '慢慢长大', '旧屋。冬天，春天，又一个冬天。');
  G.chapter('第二章 · 慢慢长大');
  G.free(true);
  // Kitten: only the floor. A strand of yarn from her sleeve.
  G.prop('yarn', 'yarn', 'floor', 560, 22);
  G.hint('地上有一根毛线，点一下它');
  await G.fetch('yarn');
  G.hint('');
  await G.put('winter');
  // Spring: the stool.
  await G.card('', '春天', '它长大了一点，能跳上凳子了。');
  G.light('spring');
  G.cat.age = 'young';
  G.view(350);
  G.place('floor', 420, 1);
  G.prop('strap', 'strap', 'stool', 615, 26);
  G.hint('凳子上搭着一根箱带');
  await G.fetch('strap');
  G.hint('');
  await G.put('computer');
  // Another winter: the bed and the window.
  await G.card('', '又一个冬天', '它已经是一只大猫了。床和窗台，都够得着了。');
  G.light('winter');
  G.cat.age = 'adult';
  G.view(400);
  G.place('floor', 1000, 1);
  G.prop('quilt', 'quilt', 'bed', 1600, 30);
  G.hint('床上翘起一角被子');
  await G.fetch('quilt');
  G.hint('');
  await G.put('pretend');
  G.say('相册里，慢慢有了东西。', 3.2);
  await G.wait(3.4);
}

async function chapter3(G) {
  G.scene('room', 'evening');
  G.music('bach');
  G.cat.age = 'adult';
  G.place('floor', 760, -1);
  G.black(false, 2.2);
  await G.card('第三章', '她来的日子', '他在上海，她在北京。每次她要来，家里就一点一点亮起来。');
  G.chapter('第三章 · 她来的日子');
  G.cut(true);
  for (let i = 0; i < 3; i++) { G.glowOn(i); G.sound.tap(true, 0.12); await G.wait(0.9); }
  G.suitcase();
  await G.wait(1.2);
  G.shadow('lin', 1150, 642, 400, 0.24);
  G.shadow('wu', 980, 642, 430, 0.24);
  G.say('她来了。', 2.4);
  await G.wait(2);
  G.cut(false);
  G.free(true);
  // Five things, in the film's order; any order is fine.
  const things = [
    ['sequin', 'sequin', 'floor', 1470, 16, 'friday', '床边有一片亮晶晶的东西'],
    ['tag', 'tag', 'floor', 330, 26, 'hotel', '行李箱旁边掉了一张牌子'],
    ['booklet', 'booklet', 'stool', 615, 22, 'tianai', '凳子上放着一个红本'],
    ['bell', 'bell', 'sill', 1990, 20, 'commute', '窗台上放着一个车铃'],
    ['ticket', 'ticket', 'floor', 180, 16, 'station', '门口落了一张车票']
  ];
  for (const [id, item, lvl, x, h] of things) G.prop(id, item, lvl, x, h);
  const left = new Set(things.map((t) => t[0]));
  while (left.size) {
    const next = things.find((t) => left.has(t[0]));
    G.hint(`${next[6]}（发光的都可以点）`);
    const got = await G.fetchAny([...left]);
    G.hint('');
    left.delete(got);
    const t = things.find((x) => x[0] === got);
    await G.put(t[5]);
    if (got === 'tag') G.durian();
  }
  G.say('她来的日子，总是过得很快。', 3.4);
  await G.wait(3.6);
}

async function chapter4(G) {
  G.music('swan');
  await G.film('assets/clips/platform.mp4', '两地分开。她回北京去了。');
  await G.film('assets/clips/beijing.mp4', '北京。');
  await G.film('assets/clips/alone.mp4', '上海。');
  G.scene('room', 'night');
  const C = G.cat;
  C.age = 'adult';
  G.place('floor', 700, 1);
  G.clock(true);
  G.black(false, 2.4);
  await G.card('第四章', '一千二百公里', '');
  G.chapter('第四章 · 一千二百公里');
  G.free(true);
  G.hint('去她那半边床');
  await G.reach('bed', 1760, 50, G.target({ x: 1760, y: 380, ring: 32 }));
  G.hint('');
  G.cut(true);
  C.rest = 'curl';
  await G.wait(5.5);
  G.night(0.76);
  await G.wait(2);
  C.rest = 'idle';
  G.cut(false);
  G.hint('去门口');
  await G.reach('floor', 290, 40, G.target({ x: 240, y: 560, ring: 32 }));
  C.dir = -1;
  const knock = [252, 596];
  const tDoor = G.target({ x: knock[0], y: knock[1], ring: 28 });
  G.hint('碰两下');
  await G.touchTwice(tDoor, async (n) => {
    C.pose('tap', { once: true });
    await G.wait(0.3);
    G.sound.call(n);
    G.ripple(...knock);
    await G.wait(0.55);
  });
  G.untarget(tDoor);
  G.hint('');
  // Nobody answers. Nothing is said.
  G.cut(true);
  await G.wait(4.5);
  await G.film('assets/clips/homecoming.mp4', '后来，每天他下班回家，它都在门口等。');
  G.cut(false);
  G.phone(true);
  G.hint('床上的手机亮了');
  await G.reach('bed', 1450, 60, G.target({ x: 1420, y: 395, ring: 30 }));
  G.hint('');
  G.say('北京。', 2.6);
  await G.wait(3);
  G.phone(false);
  G.hint('去窗边');
  await G.reach('sill', 1990, 30, G.target({ x: 1990, y: 360, ring: 30 }));
  C.dir = 1;
  G.hint('');
  G.cut(true);
  C.rest = 'lookup';
  await G.wait(3);
  await G.leaf();
  G.say('前面都填满了。“以后”那几页，还空着。', 3.6);
  await G.wait(4);
  G.say('它要去找她。', 3);
  await G.wait(2.6);
  G.clock(false);
  G.fade(true, 2, true);
  await G.wait(2.4);
  G.cut(false);
}

async function chapter5(G) {
  G.strip();
  G.music('swan');
  G.cat.age = 'adult';
  G.place('floor', 120, 1);
  G.fade(false, 1.6);
  await G.card('第五章', '去找她', '✎ 以下是一段想象。它走进了相册，一页跑进下一页。');
  G.chapter('第五章 · 去找她');
  G.hint('按住屏幕不放，它就一直往前跑');
  await G.runPages();
}

// The true ending: two taps, answered for the first time.
async function ending(G) {
  G.quiet(true);
  G.whiteField();
  const C = G.cat;
  C.age = 'adult';
  G.place('floor', 900, 1);
  C.rest = 'snowcurl';
  C.snowCover = 0;
  G.sound.wind(0.7);
  G.fade(false, 2.4, true);
  await G.wait(3.6);
  G.beam();
  await G.wait(1.6);
  const hand = G.hand('floor', 985, { h: 92, rise: 8 });
  await G.wait(2.6);
  G.quiet(false);
  const tHand = G.target({ at: hand.palm, ring: 30 });
  G.hint('碰两下');
  await G.touchTwice(tHand, async (n) => { G.sound.call(n); G.ripple(...hand.palm()); await G.wait(0.45); });
  G.untarget(tHand);
  G.hint('');
  G.cut(true);
  await G.wait(0.8);
  await hand.answer();
  await G.wait(1.2);
  await hand.scoop(C);
  await hand.lift(C, 81, 0, 1.6);
  await G.wait(1.0);
  G.sound.wind(0.3);
  await G.pullBack();
  G.sound.wind(0);
  G.quiet(true);
  await G.albumEnding();
  G.quiet(false);
  G.cut(false);
  await G.askHome();
  G.cut(true);
  G.sound.bell(2);
  G.black(true, 1.4);
  await G.wait(2.8);
  await G.windowLight();
  await G.card('', '要幸福地生活在一起。', '');
  await G.wait(2);
  G.cut(false);
}
