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
// lines the cat walks on; links are where it jumps between them, by age.
export const SCENES = {
  cattery: {
    img: 'assets/bg/cattery.webp', w: 2172, h: 724, view: 330,
    levels: [
      { id: 'floor', y: 652, x0: 20, x1: 2150 },
      { id: 'mid', y: 437, x0: 240, x1: 1795 },
      { id: 'top', y: 248, x0: 258, x1: 1785 }
    ],
    links: [{ a: 'top', b: 'mid', ax: 1170, bx: 1215 }, { a: 'mid', b: 'floor', ax: 1785, bx: 1830 }],
    grade: { mul: 'rgb(255,240,222)', vignette: 0.45 },
    glows: [{ x: 1970, y: 160, r: 260, color: 'rgba(255,200,130,A)', a: 0.8 }, { x: 90, y: 240, r: 220, color: 'rgba(255,210,150,A)', a: 0.5 }]
  },
  room: {
    img: 'assets/bg/room.webp', w: 2172, h: 724, view: 400,
    levels: [
      { id: 'floor', y: 642, x0: 40, x1: 2150 },
      { id: 'stool', y: 487, x0: 568, x1: 660 },
      { id: 'chair', y: 470, x0: 832, x1: 990 },
      { id: 'desk', y: 381, x0: 690, x1: 1190 },
      { id: 'tower', y: 423, x0: 1082, x1: 1164 },
      { id: 'bed', y: 418, x0: 1268, x1: 1846 },
      { id: 'sill', y: 399, x0: 1948, x1: 2046 }
    ],
    links: [
      { a: 'floor', b: 'stool', ax: 640, bx: 616, min: 'young' },
      { a: 'stool', b: 'chair', ax: 652, bx: 846, min: 'young' },
      { a: 'chair', b: 'desk', ax: 930, bx: 950, min: 'adult' },
      { a: 'floor', b: 'tower', ax: 1050, bx: 1110, min: 'adult' },
      { a: 'tower', b: 'desk', ax: 1120, bx: 1170, min: 'adult' },
      { a: 'floor', b: 'bed', ax: 1890, bx: 1820, min: 'adult' },
      { a: 'bed', b: 'sill', ax: 1840, bx: 1960, min: 'adult' }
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
    { x: 1005, y: 372, r: 120, color: 'rgba(190,215,255,A)', a: 0.9, hole: true, on: false, id: 'phone' }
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

// The film ends on black. Two soft taps come first; then the light finds a kitten.
async function prologue(G) {
  G.quiet(true);
  G.black(true, 0);
  await G.wait(1.6);
  G.sound.tap(false, 0.5);
  await G.wait(0.42);
  G.sound.tap(false, 0.5);
  await G.wait(1.8);
}

async function chapter1(G) {
  G.scene('cattery');
  G.music('bach');
  G.cat.age = 'kitten';
  G.place('mid', 1180, 1);
  G.cat.rest = 'idle';
  const sister = G.sister('mid', 1480);
  G.quiet(true);
  G.black(false, 3.2);
  await G.card('第一章', '笼门后', '方笼一格一格地叠着。妹妹扒着笼门，哥哥躲在后面。');
  G.quiet(false);
  G.chapter('第一章 · 笼门后');
  G.hint('妹妹在右边亮光那里，点一下那儿走过去');
  G.mark(1480, 380);
  await G.reach('mid', 1480, 90);
  G.mark(null);
  G.cat.dir = 1;
  G.hint('轻轻碰两下');
  await G.tapTwice({ near: sister, kitten: true });
  sister.answer();
  await G.wait(1.2);
  G.say('这是它们的暗号。', 3);
  await G.wait(3);
  G.sound.step(false, 0.3); await G.wait(0.4); G.sound.step(false, 0.3); await G.wait(0.5); G.sound.step(false, 0.3);
  G.say('有两个人在笼子前蹲下，看了很久。', 3.6);
  await G.wait(2.4);
  const hand = G.hand('mid', 1700);
  sister.stepBack();
  G.hint('压低身子，慢慢靠过去');
  G.cat.crawl = true;
  G.mark(1660, 405);
  await G.reach('mid', 1640, 30);
  G.mark(null);
  G.cat.crawl = false;
  G.hint('');
  await hand.scoop(G.cat);
  await hand.lift(G.cat);
  G.fade(true, 1.4, true);
  await G.wait(1.6);
  sister.remove();
  await G.whiteCard('', '那天，他们选了胆小的哥哥。');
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
  // Kitten: only the floor. A strand of yarn from her sleeve.
  G.prop('yarn', 'yarn', 'floor', 560, 22);
  G.hint('地上有一根毛线');
  await G.fetch('yarn');
  await G.put('winter');
  // Spring: chairs.
  await G.card('', '春天', '它长大了一点，能跳上凳子和椅子了。');
  G.light('spring');
  G.cat.age = 'young';
  G.view(350);
  G.place('floor', 520, 1);
  G.prop('strap', 'strap', 'chair', 930, 26);
  G.hint('椅子上搭着一根箱带');
  await G.fetch('strap');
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
  for (let i = 0; i < 3; i++) { G.glowOn(i); G.sound.tap(true, 0.12); await G.wait(0.9); }
  G.suitcase();
  await G.wait(1.2);
  G.shadow('lin', 1150, 642, 400, 0.24);
  G.shadow('wu', 980, 642, 430, 0.24);
  G.say('她来了。', 2.4);
  await G.wait(2);
  // Five things, in the film's order; any order is fine.
  const things = [
    ['sequin', 'sequin', 'floor', 1470, 16, 'friday', '床边有一片亮晶晶的东西'],
    ['tag', 'tag', 'floor', 330, 26, 'hotel', '行李箱上挂着一张牌子'],
    ['booklet', 'booklet', 'desk', 1120, 22, 'tianai', '书桌上有一个红本'],
    ['bell', 'bell', 'sill', 2010, 20, 'commute', '窗台上放着一个车铃'],
    ['ticket', 'ticket', 'floor', 180, 16, 'station', '门口落了一张车票']
  ];
  for (const [id, item, lvl, x, h] of things) G.prop(id, item, lvl, x, h);
  const left = new Set(things.map((t) => t[0]));
  while (left.size) {
    const next = things.find((t) => left.has(t[0]));
    G.hint(next[6]);
    const got = await G.fetchAny([...left]);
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
  G.cat.age = 'adult';
  G.place('floor', 700, 1);
  G.clock(true);
  G.black(false, 2.4);
  await G.card('第四章', '一千二百公里', '');
  G.chapter('第四章 · 一千二百公里');
  G.hint('去她那半边床');
  G.mark(1760, 380);
  await G.reach('bed', 1760, 50);
  G.mark(null);
  G.hint('');
  G.cat.rest = 'curl';
  await G.wait(5.5);
  G.night(0.76);
  await G.wait(2);
  G.cat.rest = 'idle';
  G.hint('去门口');
  G.mark(250, 560);
  await G.reach('floor', 250, 40);
  G.mark(null);
  G.cat.dir = -1;
  G.hint('');
  await G.tapTwice({ door: true });
  // Nobody answers. Nothing is said.
  await G.wait(4.5);
  await G.film('assets/clips/homecoming.mp4', '后来，每天他下班回家，它都在门口等。');
  G.phone(true);
  G.hint('手机亮了');
  await G.reach('desk', 980, 60);
  G.hint('');
  G.say('北京。', 2.6);
  await G.wait(3);
  G.phone(false);
  G.hint('去窗边');
  await G.reach('sill', 1995, 30);
  G.cat.dir = 1;
  G.hint('');
  G.cat.rest = 'lookup';
  await G.wait(3);
  await G.leaf();
  G.say('前面都填满了。“以后”那几页，还空着。', 3.6);
  await G.wait(4);
  G.say('它要去找她。', 3);
  await G.wait(2.6);
  G.clock(false);
  G.fade(true, 2, true);
  await G.wait(2.4);
}

async function chapter5(G) {
  G.strip();
  G.music('swan');
  G.cat.age = 'adult';
  G.place('floor', 120, 1);
  G.fade(false, 1.6);
  await G.card('第五章', '去找她', '✎ 以下是一段想象。它走进了相册，一页跑进下一页。');
  G.chapter('第五章 · 去找她');
  G.hint('一直往前走');
  await G.runPages();
}

// The true ending: two taps, answered for the first time.
async function ending(G) {
  G.quiet(true);
  G.whiteField();
  G.cat.age = 'adult';
  G.place('floor', 900, 1);
  G.cat.rest = 'snowcurl';
  G.cat.snowCover = 0;
  G.sound.wind(0.7);
  G.fade(false, 2.4, true);
  await G.wait(3.6);
  G.beam(true);
  await G.wait(1.6);
  const hand = G.hand('floor', 985, true);
  await G.wait(1.4);
  G.quiet(false, true);
  await G.tapTwice({ patient: true });
  await G.wait(0.6);
  await hand.answer();
  await G.wait(1.2);
  await hand.scoop(G.cat);
  await hand.lift(G.cat);
  await G.wait(1.0);
  G.sound.wind(0.3);
  await G.pullBack();
  G.sound.wind(0);
  G.quiet(true);
  await G.albumEnding();
  await G.askHome();
  G.sound.bell(2);
  G.black(true, 1.4);
  await G.wait(2.8);
  await G.windowLight();
  await G.card('', '要幸福地生活在一起。', '');
  await G.wait(2);
}
