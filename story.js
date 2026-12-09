// The story as data: scenes (painting, collision, camera set-ups), the hours
// of the day, the cat's ages, the film memories, and five acts of beats.
// Positions are Atlas world units of each scene (Y up), measured on the
// collision mesh by picking points of the painting (verify/pick.cjs).

export const STAGES = {
  kitten: { size: 0.6, maxUp: 0.3, walk: 0.2, run: 0.4, voice: 'kitten', tooHigh: '还太小了，跳不上去。' },
  young: { size: 0.8, maxUp: 0.62, walk: 0.26, run: 0.52, voice: 'kitten', tooHigh: '再长大一点，就能跳上去了。' },
  adult: { size: 1, maxUp: 0.98, walk: 0.3, run: 0.62, voice: 'adult', tooHigh: '太高了。' }
};

// filter: on the painting; mul / soft: colour washes (multiply, soft-light);
// hemi / sun: the light on the 3D cat; tint: the standees.
export const GRADES = {
  morning: { filter: 'saturate(1.02) brightness(1.02)', mul: 'rgba(255,255,255,0)', soft: 'rgba(255,236,210,0.18)', vignette: 0.25, hemi: [0xfff0dc, 1.05], sun: [0xffe2b8, 1.5], tint: 0xfff6ec },
  winter: { filter: 'saturate(0.55) brightness(1.04) contrast(0.92)', mul: 'rgba(196,212,255,0.5)', soft: 'rgba(225,235,255,0.35)', vignette: 0.3, hemi: [0xe8eeff, 1.0], sun: [0xf2f0ff, 1.2], tint: 0xeef2ff },
  spring: { filter: 'saturate(1.12) brightness(1.04)', mul: 'rgba(255,255,255,0)', soft: 'rgba(214,255,190,0.2)', vignette: 0.22, hemi: [0xf4ffe8, 1.05], sun: [0xfff3c8, 1.6], tint: 0xffffff },
  day: { filter: 'saturate(1) brightness(1)', mul: 'rgba(255,255,255,0)', soft: 'rgba(255,255,255,0)', vignette: 0.22, hemi: [0xffeccf, 1.05], sun: [0xffd29a, 1.6], tint: 0xffffff },
  evening: { filter: 'saturate(0.95) brightness(0.86)', mul: 'rgba(255,170,105,0.42)', soft: 'rgba(255,150,90,0.18)', vignette: 0.45, hemi: [0xffd2a8, 0.95], sun: [0xff9c5a, 1.3], tint: 0xffd9b8 },
  night: { filter: 'brightness(0.8) saturate(0.68) contrast(1.04)', mul: 'rgba(78,102,178,0.5)', soft: 'rgba(60,82,150,0.22)', vignette: 0.5, hemi: [0xb4c4f0, 0.85], sun: [0x9fb4ff, 0.6], fill: 0.5, tint: 0xa6b2d8, shadow: 0.6 },
  dawn: { filter: 'brightness(0.92) saturate(0.88)', mul: 'rgba(255,196,206,0.3)', soft: 'rgba(255,210,170,0.25)', vignette: 0.35, hemi: [0xffe0e4, 0.95], sun: [0xffc2a0, 1.3], tint: 0xffe6e0 },
  sunset: { filter: 'saturate(1.04) brightness(1)', mul: 'rgba(255,255,255,0)', soft: 'rgba(255,190,140,0.12)', vignette: 0.3, hemi: [0xffd6b8, 1.0], sun: [0xffa860, 1.7], tint: 0xffe2c8 },
  // A snowstorm at night on the same road: dark, blue, the painting half lost in snow.
  blizzard: { filter: 'brightness(0.72) saturate(0.42) contrast(1.06)', mul: 'rgba(92,112,170,0.55)', soft: 'rgba(225,235,255,0.3)', vignette: 0.6, hemi: [0xdce4f8, 1.15], sun: [0xc8d4ff, 0.7], fill: 0.9, tint: 0xe2e8f6, shadow: 0.5 },
  // The cat's dream: the same sunset, softer at the edges, lit from within.
  dream: { filter: 'saturate(1.1) brightness(1.07) contrast(0.93)', mul: 'rgba(255,255,255,0)', soft: 'rgba(255,214,168,0.3)', vignette: 0.32, hemi: [0xffe2c8, 1.1], sun: [0xffb070, 1.6], tint: 0xfff0e0, dream: true }
};

// Each note follows the user's own account (cat-journey/wind/回忆依据.md)
// or describes only what the clip shows.
export const MEMORIES = {
  meet: { title: '第一次见面', note: '两个人蹲在笼子前看了很久，选中了胆小的哥哥。' },
  carried: { title: '那时候', note: '冬天的晚上，林林总把它捧在手心里。' },
  quilt: { title: '被角', note: '她睡着了，小猫蜷在她身边的被子上。' },
  reunion: { title: '见面', note: '以前每次去接她，她一看见他，就开心地冲过来抱住他。' },
  computer: { title: '电脑城', note: '她陪他和朋友去电脑城，支持他买下了那台电脑。两个人一起把它拉回了家。' },
  listen: { title: '回头', note: '他在打游戏，她抱着猫坐在后面。他回过头来听她说话。' },
  skirt: { title: '周五', note: '他特意请了周五的假，陪她去逛奥特莱斯。那天她穿了一条好看的裙子，整个下午都很开心。' },
  pretend: { title: '谁先笑', note: '谁先回家谁装睡。另一个人戳一戳，或者盯着等对方先笑。两个人都装过。' },
  unanswered: { title: '没有回头', note: '她站在他身后。他一直在打游戏，没有回头。' },
  suitcase: { title: '行李箱', note: '她拉着行李箱，出了门。' },
  homecoming: { title: '等门', note: '后来，每天他下班回家，它都在门口等他。' }
};

// Camera set-ups are the painter's own: the pose Atlas recovered for each
// painting, or a view Atlas generated from it.
export const SCENES = {
  cattery: {
    splat: 'assets/scenes/cattery.spz',
    collider: 'assets/scenes/cattery-collision.glb',
    unit: 1,
    navCell: 0.06,
    navMaxY: 2.6,
    navStage: 'kitten',
    floorY: 0,
    wallHeight: 3.2,
    background: 0x2b2117,
    sunFrom: [3, 6, -6],
    safe: [0, 1.9, -2.4],
    // The bench, the nest and the baskets behind it: what the painting shows.
    polygon: [[-2.0, -4.3], [-0.3, -4.3], [-0.3, -3.0], [1.85, -3.0], [1.85, -1.62], [-2.0, -1.62]],
    minY: 1.7,
    noLanding: [],
    shots: {
      painting: { position: [0, 2.2639822959899902, 0], quaternion: [0.005744567815119303, 1.3750822874925899e-05, -0.0023936626139012293, 0.9999806348779077], fov: 45.345 }
    }
  },
  road: {
    splat: 'assets/scenes/road.spz',
    collider: 'assets/scenes/road-collision.glb',
    unit: 1.25,
    navCell: 0.1,
    navMaxY: 6.5,
    navStage: 'adult',
    floorY: 0,
    wallHeight: 8,
    background: 0x3a2a2a,
    sunFrom: [-6, 3, -30],
    safe: [-0.7, 4.0, -6.2],
    // The ground inside the frame, from the willow to the first bend.
    polygon: [[-4.3, -5.2], [-1.8, -3.7], [0, -4.1], [2.0, -4.5], [3.7, -4.6], [6.9, -8.3], [7.9, -12.2], [8.4, -13.6], [5.6, -13.2], [1.9, -10.2], [-0.5, -9.3], [-2.4, -8.4], [-3.6, -7.6], [-4.6, -6.6]],
    minY: 3.0,
    noLanding: [],
    shots: {
      painting: { position: [0, 5.593621253967285, 0], quaternion: [-0.0029097885101324735, -5.071398700482379e-05, -0.01742603435903719, 0.9998439197621974], fov: 49.58 }
    }
  },
  room: {
    splat: 'assets/scenes/room.spz',
    collider: 'assets/scenes/room-collision.glb',
    unit: 1,
    navCell: 0.07,
    navMaxY: 1.25,
    navStage: 'adult',
    floorY: 0,
    wallHeight: 2.6,
    background: 0x2a211a,
    sunFrom: [3.2, 3.5, -5.6],
    safe: [-0.25, 0.06, -2.55],
    polygon: [[-3.3, -6.35], [3.6, -6.35], [3.6, 3.35], [-3.3, 3.35]],
    noLanding: [{ min: [-1.4, 0.95, -5.35], max: [-0.7, 1.45, -4.65] }],
    shots: {
      painting: { position: [0, 0.6152, 0], quaternion: [-0.006011519, -0.000016832, -0.0027999044, 0.999978], fov: 42.6 },
      door: { position: [0, 0.8, -4.6], quaternion: [0, 0.9999519542599846, 0.009802508435994613, 0], fov: 42.6 },
      window: { position: [1.6, 1.05, -2.6], look: [2.9, 1.1, -6.4], fov: 40 }
    }
  }
};

// The road home, measured on the painting: the near road on the collision
// mesh, the bends up the hill from the posed depth (tools/unproject.py).
// The riders keep to the far side of the road so they stay part of the view.
const LIN_IN = [[-4.168, 4.104, -5.527], [-2.952, 3.848, -6.627], [-0.871, 3.593, -7.86], [0.584, 3.506, -8.418], [1.998, 3.495, -8.918], [3.569, 3.463, -9.753], [4.844, 3.447, -10.613]];
const WU_IN = [[-4.6, 4.05, -5.0], [-3.4, 3.88, -6.1], [-1.4, 3.64, -7.5], [0.584, 3.506, -8.418], [1.998, 3.495, -8.918]];
const FAR = [[4.964, 3.45, -10.871], [7.948, 3.497, -12.988], [10.262, 3.659, -15.934], [11.212, 3.856, -19.053], [11.067, 4.313, -23.993], [11.844, 5.003, -27.45], [15.495, 5.632, -30.126], [17.092, 6.043, -30.191], [20.675, 6.418, -30.896], [20.906, 7.352, -35.261], [20.183, 8.248, -39.079]];
// Lin's basket on the rider picture, in rider heights from the ground point:
// over the front wheel in the side view, up and right in the back view.
const BASKET = [0.21, 0.267, 0.05];
const BASKET_REAR = [0.169, 0.333, 0.02];

// The road to Beijing in the snow: from the willow to the bend, three places
// out of the wind on the downwind side of a stone, a rock and the wall.
const BLIZZARD = {
  path: [[-3.3, 3.95, -7.4], [-0.871, 3.593, -7.86], [1.998, 3.495, -8.918], [3.569, 3.463, -9.753], [4.844, 3.447, -10.613]],
  wind: [-0.93, 0.37],
  shelters: [{ at: [-2.0, 3.7, -8.4], r: 0.5 }, { at: [1.45, 3.63, -6.2], r: 0.55 }, { at: [3.2, 3.6, -7.3], r: 0.55 }, { at: [4.55, 3.45, -9.25], r: 0.55 }],
  firstGust: 6,
  gustEvery: [7, 9],
  clumpEvery: [1.9, 2.8]
};
// Wu's head on the pillow, for what he says in bed.
const WU_HEAD = [1.95, 0.98, -3.78];

const rest = (seconds) => async (d) => { d.pose('rest'); d.purr(true); await d.wait(seconds); };

export const ACTS = [
  // ------------------------------------------------------------ 第一幕
  {
    id: 'cattery',
    chapter: '第一幕',
    title: '笼门后的兄妹',
    line: '冬天的早上，有两个人来猫舍看猫。',
    scene: 'cattery',
    shot: 'painting',
    grade: 'morning',
    music: 'bach',
    stage: 'kitten',
    spawn: { at: [0.35, 2.0, -2.35], heading: Math.PI / 2 },
    sister: { at: [-1.3, 2.13, -2.5], heading: -Math.PI / 2, size: 0.6 },
    glows: [{ id: 'sister', at: [-1.3, 2.25, -2.5], color: 'rgba(255,224,170,0.85)', size: 0.1, strength: 0.5 }],
    figures: [{ id: 'hand', src: 'lin-hand.webp', at: [2.9, 1.83, -2.2], height: 0.3, ground: false, hidden: true }],
    beats: [
      {
        id: 'paw',
        hint: '妹妹在软垫上等你',
        verb: '碰碰妹妹的爪',
        at: [-0.95, 1.9, -2.5],
        radius: 0.35,
        dy: 0.25,
        async run(d) {
          d.face([-1.4, 2.1, -2.62]);
          d.sister.face([-0.95, 1.9, -2.5]);
          await d.wait(0.5);
          d.sister.pose('paw');
          await d.wait(0.5);
          d.pose('paw');
          d.meow();
          await d.wait(1.4);
          d.say('妹妹更活泼，总扒着笼门。它胆子小，只敢伸出一只爪子碰一碰。', 4.5);
          await d.wait(3.8);
          d.pose(null);
          d.sister.pose('crouch');
          d.sound('lock', 0.6);
          await d.wait(1.2);
          d.say('门口有人蹲了下来。', 3);
          d.show('hand', 0.8);
          await d.travel('hand', [[1.3, 1.83, -2.2]], 0.6);
        }
      },
      {
        id: 'hand',
        hint: '一只手伸了进来',
        verb: '闻闻这只手',
        at: [0.95, 1.85, -2.35],
        radius: 0.35,
        dy: 0.2,
        async run(d) {
          d.face([1.3, 1.9, -2.2]);
          d.pose('reach');
          await d.wait(1.6);
          await d.memory('meet');
          d.say('那只手一直摊着，等它自己过去。', 3.5);
          await d.wait(2);
        }
      },
      {
        id: 'goodbye',
        hint: '回头再看一眼妹妹',
        verb: '最后碰一碰妹妹',
        at: [-0.95, 1.9, -2.5],
        radius: 0.35,
        dy: 0.25,
        async run(d) {
          d.face([-1.4, 2.1, -2.62]);
          d.sister.face([-0.95, 1.9, -2.5]);
          d.sister.pose('paw');
          await d.wait(0.6);
          d.pose('paw');
          await d.wait(2);
          d.say('它最后碰了一下妹妹的爪子。', 3.5);
          await d.wait(3);
          d.pose(null);
          d.sister.pose('look');
        }
      }
    ],
    extras: [
      {
        id: 'basket',
        verb: '扒一扒小篮子',
        at: [-0.85, 1.93, -2.0],
        label: [-1.229, 2.12, -1.865],
        radius: 0.35,
        dy: 0.25,
        async run(d) {
          d.face([-1.229, 2.06, -1.865]);
          d.pose('reach');
          await d.wait(1.4);
          d.say('篮子里是晒过太阳的稻草味。', 3.5);
          await d.wait(1.2);
        }
      },
      {
        id: 'view',
        verb: '看看窗外',
        at: [0.9, 1.85, -2.75],
        radius: 0.4,
        dy: 0.2,
        face: 0,
        async run(d) {
          d.pose('look');
          d.say('窗外的山上还有雾。', 3.5);
          await d.wait(3.5);
        }
      }
    ],
    async outro(d) {
      await d.travel('hand', [[-0.45, 1.83, -2.2]], 0.5);
      await d.card({ chapter: '', title: '', line: '林林把它带回了家。冬天的晚上，她总把它抱在怀里。' }, { seconds: 3.6, white: true });
    }
  },

  // ------------------------------------------------------------ 第二幕
  {
    id: 'grow',
    chapter: '第二幕',
    title: '慢慢长大',
    line: '曾经要捧在手心里，后来自己就能跳上窗沿了。',
    scene: 'room',
    shot: 'painting',
    grade: 'winter',
    music: 'bach',
    stage: 'kitten',
    spawn: { at: [0.75, 0.063, -2.05], heading: 1.4 },
    beats: [
      {
        id: 'sun',
        hint: '冬天的太阳照进来了，去晒一晒',
        verb: '趴在太阳里',
        at: [-0.55, 0.064, -2.5],
        radius: 0.4,
        async run(d) {
          d.pose('rest');
          d.purr(true);
          await d.wait(1.6);
          d.say('那时它还小，床和窗台都太高了。', 3.5);
          await d.wait(3);
          await d.memory('carried');
          d.purr(false);
          await d.card({ chapter: '', title: '春天', line: '' }, { seconds: 1.2, white: true });
          d.grade('spring', 0);
          d.pose(null);
          await d.grow('young', 0.01);
          await d.uncard();
          d.say('春天到了，它长大了一点。', 3.5);
        }
      },
      {
        id: 'chair',
        hint: '跳上扶手椅（点椅面，或对着椅子按空格）',
        verb: '窝进扶手椅',
        at: [-1.58, 0.5, -3.18],
        radius: 0.32,
        dy: 0.16,
        face: -1.2,
        async run(d) {
          await rest(1.4)(d);
          d.say('午后的太阳晒到扶手椅上，正好打个盹。', 4);
          await d.wait(3.6);
        }
      },
      {
        id: 'corner',
        hint: '床边垂下来一角被子',
        verb: '拽一拽被角',
        at: [0.3, 0.03, -3.86],
        label: [0.55, 0.2, -4.15],
        radius: 0.38,
        dy: 0.12,
        face: -0.785,
        async run(d) {
          d.pose('reach');
          d.meow();
          d.sound('quilt', 0.7);
          await d.wait(1.6);
          await d.memory('quilt');
          await d.card({ chapter: '', title: '又一个冬天', line: '' }, { seconds: 1.2, white: true });
          d.grade('day', 0);
          d.pose(null);
          await d.grow('adult', 0.01);
          await d.uncard();
          d.say('又一个冬天，它已经是一只大猫了。', 3.5);
        }
      },
      {
        id: 'bed',
        hint: '现在跳得上床了',
        verb: '踩一踩被子',
        at: [1.55, 0.53, -3.7],
        radius: 0.45,
        dy: 0.16,
        face: -Math.PI / 2,
        async run(d) {
          d.pose('knead');
          d.sound('quilt', 0.7);
          d.purr(true);
          await d.wait(2.4);
          d.say('被子晒得暖暖的，有她的味道。', 3.5);
          await d.wait(2.4);
        }
      },
      {
        id: 'sill',
        hint: '从床上跳上窗沿',
        verb: '在窗沿上坐一会儿',
        at: [2.6, 0.93, -5.55],
        radius: 0.6,
        dy: 0.18,
        face: 0.2,
        async run(d) {
          d.pose('look');
          await d.shot('window', 3);
          d.say('冬天还捧在手心里的小猫，现在已经能自己跳上窗沿了。', 5);
          await d.wait(4.5);
        }
      }
    ],
    extras: [
      {
        id: 'box',
        verb: '够一够发蓝光的小箱子',
        at: [-1.42, 0.02, -3.98],
        label: [-1.83, 1.02, -4.18],
        radius: 0.42,
        dy: 0.14,
        face: 1.13,
        async run(d) {
          d.pose('reach');
          d.meow();
          await d.wait(1.5);
          d.say('柜子上那个发蓝光的小箱子，一碰就亮。', 3.5);
          await d.wait(1.5);
        }
      },
      {
        id: 'arch',
        verb: '看看拱窗外面',
        at: [-0.85, 0.68, -5.0],
        radius: 0.42,
        dy: 0.16,
        face: 0,
        async run(d) {
          d.pose('look');
          d.say('拱窗外面，是一整片晒着太阳的屋顶。', 4);
          await d.wait(3.5);
        }
      }
    ]
  },

  // ------------------------------------------------------------ 第三幕
  {
    id: 'together',
    chapter: '第三幕',
    title: '她来的日子',
    line: '他在上海工作，她在北京。每次她来，家里就热闹起来。',
    scene: 'room',
    shot: 'door',
    grade: 'evening',
    music: 'bach',
    stage: 'adult',
    spawn: { at: [0.2, 0.063, -2.2], heading: Math.PI },
    figures: [
      { id: 'wu', src: 'wu-desk.png', at: [1.72, 0, 2.05], height: 0.62, lift: 0.62, block: { r: 0.3, h: 1.3 } },
      { id: 'lin', src: 'lin-wait.webp', at: [-0.75, 0, 2.3], height: 1.5, shadow: 0.6, block: { r: 0.25, h: 1.5 } },
      { id: 'box', src: 'computer-box.webp', at: [0.35, 0, 2.45], height: 0.55, shadow: 0.6, block: { r: 0.3, h: 0.6 } }
    ],
    glows: [{ id: 'screen', at: [2.2, 1.0, 2.75], color: 'rgba(120,170,255,0.9)', size: 0.13, strength: 0.65, flicker: 0.15 }],
    beats: [
      {
        id: 'arrive',
        hint: '门开了，她来了',
        verb: '跑去门口迎她',
        at: [-0.6, 0.2, 1.75],
        radius: 0.45,
        async run(d) {
          d.face([-0.75, 0, 2.3]);
          d.meow();
          d.pose('crouch');
          await d.wait(1.4);
          await d.memory('reunion');
          d.hide('lin', 0.6);
          await d.wait(0.7);
          await d.add('lin', { src: 'lin-stand.png', at: [-1.35, 0, 1.6], height: 1.45, shadow: 0.55, block: { r: 0.22, h: 1.5 }, hidden: true });
          d.show('lin', 0.8);
        }
      },
      {
        id: 'desk',
        hint: '他在打游戏',
        verb: '在他椅子边坐坐',
        at: [1.35, 0.14, 1.45],
        radius: 0.4,
        async run(d) {
          d.face([1.72, 0, 2.05]);
          d.pose('crouch');
          await d.wait(1.5);
          d.meow();
          await d.wait(1);
          await d.memory('listen');
        }
      },
      {
        id: 'lin',
        hint: '她在看你',
        verb: '蹭蹭她',
        at: [-1.1, 0.15, 1.2],
        radius: 0.4,
        async run(d) {
          d.face([-1.35, 0, 1.6]);
          d.pose('crouch');
          d.purr(true);
          await d.wait(1.8);
          await d.memory('skirt');
          d.purr(false);
          d.hide('lin', 1);
          await d.wait(1.2);
          d.say('她窝进了沙发里，闭上了眼睛。', 3.5);
        }
      },
      {
        id: 'pretend',
        hint: '有人在装睡',
        verb: '戳一戳装睡的人',
        at: [-2.45, 0.67, -0.15],
        radius: 0.6,
        dy: 0.42,
        async run(d) {
          d.pose('reach');
          await d.wait(1.3);
          await d.memory('pretend');
        }
      }
    ],
    extras: [
      {
        id: 'computer',
        verb: '闻闻门口的大纸箱',
        at: [0.35, 0.2, 1.95],
        label: [0.35, 0.65, 2.45],
        radius: 0.4,
        async run(d) {
          d.face([0.35, 0.2, 2.45]);
          d.pose('reach');
          await d.wait(1.3);
          await d.memory('computer');
        }
      },
      {
        id: 'flowers',
        verb: '闻闻花盆',
        at: [0.55, 0.08, -1.35],
        label: [0.655, 0.6, -0.943],
        radius: 0.35,
        async run(d) {
          d.face([0.655, 0.37, -0.943]);
          d.pose('reach');
          await d.wait(1.2);
          d.say('花开得正好。', 3);
          await d.wait(1.5);
        }
      }
    ],
    async outro(d) {
      d.pose('rest');
      d.purr(true);
      d.say('这样的日子，好像会一直过下去。', 4.5);
      await d.wait(4.5);
      d.purr(false);
    }
  },

  // ------------------------------------------------------------ 第四幕
  {
    id: 'apart',
    chapter: '第四幕',
    title: '一千二百公里',
    line: '后来，他们吵了一架。',
    scene: 'room',
    shot: 'door',
    grade: 'night',
    music: 'swan',
    stage: 'adult',
    spawn: { at: [0.2, 0.063, -2.2], heading: Math.PI },
    figures: [
      { id: 'wu', src: 'wu-desk.png', at: [1.72, 0, 2.05], height: 0.62, lift: 0.62, block: { r: 0.3, h: 1.3 } },
      { id: 'lin', src: 'lin-stand.png', at: [1.15, 0, 1.3], height: 1.45, shadow: 0.55, block: { r: 0.22, h: 1.5 } }
    ],
    glows: [
      { id: 'screen', at: [2.2, 1.0, 2.75], color: 'rgba(110,160,255,0.95)', size: 0.17, strength: 0.8, flicker: 0.2 },
      { id: 'moon', at: [2.9, 1.5, -6.2], color: 'rgba(150,180,255,0.6)', size: 0.6, strength: 0.5, on: false }
    ],
    extras: [
      {
        id: 'blanket',
        verb: '闻闻沙发上的毯子',
        at: [-2.45, 0.67, -0.15],
        radius: 0.6,
        dy: 0.42,
        async run(d) {
          d.pose('crouch');
          await d.wait(1.2);
          d.say('毯子上还是她的味道。', 3.5);
          await d.wait(2);
        }
      }
    ],
    beats: [
      {
        id: 'unanswered',
        hint: '她站在他身后',
        verb: '走到她脚边',
        at: [0.95, 0.12, 0.85],
        radius: 0.4,
        async run(d) {
          d.face([1.15, 0, 1.3]);
          d.pose('crouch');
          await d.wait(1.6);
          await d.memory('unanswered');
          d.hide('lin', 0.6);
          await d.wait(0.7);
          await d.add('lin', { src: 'lin-wait.webp', at: [-0.75, 0, 2.3], height: 1.5, shadow: 0.6, hidden: true });
          d.show('lin', 1);
        }
      },
      {
        id: 'door',
        hint: '她拉着箱子走到了门口',
        verb: '追到门口',
        at: [-0.6, 0.2, 1.75],
        radius: 0.45,
        async run(d) {
          d.face([-0.75, 0, 2.3]);
          d.meow();
          await d.wait(1);
          await d.memory('suitcase');
          d.hide('lin', 1.2);
          d.sound('lock', 0.8);
          await d.wait(1.6);
          d.say('她回北京去了。', 3.5);
          await d.wait(2.5);
        }
      },
      {
        id: 'wait',
        hint: '在门口等一等',
        verb: '趴在门口等',
        at: [-0.6, 0.2, 1.75],
        radius: 0.45,
        async run(d) {
          d.face([-0.75, 0, 2.3]);
          d.pose('rest');
          d.glow('screen', false);
          d.hide('wu', 1.5);
          await d.wait(2.5);
          await d.memory('homecoming');
          await d.add('wu', { src: 'wu-pillow.png', at: [1.85, 0.5, -3.78], height: 0.42, ground: false, flip: true });
          await d.shot('painting', 3);
          d.glow('moon', true);
        }
      },
      {
        id: 'bed',
        hint: '他一个人躺在床上',
        verb: '挨着他躺下',
        at: [1.55, 0.5, -3.3],
        radius: 0.45,
        dy: 0.2,
        face: -Math.PI / 2,
        async run(d) {
          d.pose('rest');
          d.purr(true);
          await d.wait(2.5);
          d.purr(false);
          await d.speak('妈妈不要我们了。', WU_HEAD, 3.6);
          await d.wait(0.5);
          d.pose('crouch');
          d.face([1.95, 0.8, -3.78]);
          await d.wait(0.8);
          d.meow();
          await d.speak('我去找妈妈回来。', 'cat', 3.4);
        }
      },
      {
        id: 'window',
        hint: '跳上窗沿',
        verb: '从窗口出发',
        at: [2.6, 0.93, -5.55],
        radius: 0.6,
        dy: 0.18,
        face: 0.2,
        async run(d) {
          d.pose('look');
          await d.shot('window', 2.5);
          d.say('外面下起了大雪。它从窗口跳了出去。', 4);
          await d.wait(4);
        }
      }
    ]
  },

  // ------------------------------------------------------------ 第五幕
  {
    id: 'journey',
    chapter: '第五幕',
    title: '去找妈妈',
    line: '从上海到北京，一千二百公里。外面下着大雪。',
    scene: 'road',
    shot: 'painting',
    grade: 'blizzard',
    music: null,
    stage: 'adult',
    spawn: { at: [-3.3, 4.4, -7.4], heading: -Math.PI / 2 },
    snow: [[-9, 3.2, -17], [13, 10, -2]],
    snowNear: [[-4.5, 3.4, -5.6], [4.5, 7.4, -2.2]],
    // Wide enough to see the rings and the road ahead.
    zoomMin: 0.8,
    // A little larger than life, so it reads in the storm on a phone.
    catSize: 1.45,
    catSnow: 0.12,
    glows: [
      { id: 'house', at: [25.1, 11.0, -39.7], color: 'rgba(255,214,150,0.95)', size: 0.11, strength: 0.75, flicker: 0.1 },
      { id: 'warm', follow: 'cat', color: 'rgba(255,214,160,0.6)', size: 0.24, strength: 0.6 },
      { id: 'torch', at: [7.6, 4.4, -12.8], color: 'rgba(255,226,170,0.95)', size: 0.14, on: false, strength: 0.9 }
    ],
    beats: [
      {
        id: 'journey',
        auto: true,
        async run(d) {
          d.face(-Math.PI / 2);
          d.say('北京在路的尽头，就是山坡上亮着灯的地方。', 4);
          await d.wait(3.8);
          d.say('地上出现影子的地方会掉下雪团。起风的时候，躲到发亮的圈里。', 5);
          d.free(true);
          await d.blizzard(BLIZZARD);
          d.free(false);
          d.journey(false);
          d.music('swan');
          d.say('北京的灯就在前面了。可是雪太大，它走不动了。', 4.5);
          d.pose('rest');
          d.snow(0.92, 7);
          d.shiver(10);
          await d.wait(5);
          d.say('它把自己团成一团，冷得一直发抖。', 4);
          await d.wait(4.5);
          d.glow('torch', true);
          await d.wait(1.5);
          const c = d.cat.pos.clone();
          await d.add('lin', { src: 'lin-stand.png', at: [c.x + 0.85, c.y, c.z - 0.45], height: 1.45, shadow: 0.5, hidden: true });
          await d.add('wu', { src: 'wu-stand.png', at: [c.x + 1.6, c.y, c.z - 0.85], height: 1.55, shadow: 0.5, hidden: true });
          d.glowAt('torch', [c.x + 2.05, c.y + 1.15, c.z - 0.75]);
          d.show('lin', 1.4);
          d.show('wu', 1.4);
          await d.wait(1.6);
          await d.speak('找到你了！', 'lin', 2.6);
          d.face([c.x + 0.85, c.y, c.z - 0.45]);
          d.pose('crouch');
          d.meow();
          await d.wait(1);
          await d.film('forever', { line: '要永远在一起呀。' });
        }
      }
    ]
  },

  // ------------------------------------------------------------ 第六幕
  {
    id: 'home',
    chapter: '第六幕',
    title: '一起回家',
    line: '雪停了。',
    scene: 'road',
    shot: 'painting',
    grade: 'sunset',
    music: 'swan',
    stage: 'adult',
    spawn: { at: [-3.3, 4.4, -7.4], heading: -Math.PI / 2 },
    figures: [
      { id: 'lin', rider: 'lin', at: [-5.9, 4.4, -4.0], height: 2.59, shadow: 1.5 },
      { id: 'wu', rider: 'wu', at: [-6.4, 4.4, -3.3], height: 2.59, shadow: 1.5 }
    ],
    carry: { id: 'lin', offset: BASKET, rear: BASKET_REAR },
    zoomMin: 0.65,
    beats: [
      {
        id: 'ride',
        auto: true,
        async run(d) {
          await d.wait(1.2);
          d.bell();
          d.travel('lin', [...LIN_IN, ...FAR], 1.9);
          await d.wait(1.5);
          d.say('她骑在前面，他在后面拼命地蹬，很快就追上了她。', 4.5);
          d.travel('wu', [...WU_IN, [3.6, 3.47, -9.6], ...FAR.map(([x, y, z]) => [x - 0.3, y, z + 0.5])], 2.15);
          await d.wait(6);
          d.meow();
          d.say('它坐在车篮里，跟他们一起回家。', 4.5);
          await d.wait(11);
        }
      }
    ]
  }
];
