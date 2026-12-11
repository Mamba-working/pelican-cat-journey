// The story as data: scenes (painting, collision, camera set-ups), the hours
// of the day, the cat's ages, the film memories, and five acts of beats.
// Positions are Atlas world units of each scene (Y up), measured on the
// collision mesh by picking points of the painting (verify/pick.cjs).

// Speeds (scene units a second) follow the filmed gaits, so the legs keep
// their own rhythm with the paws planted: a grown cat's walk (walkx) covers
// 0.67 of its standing height a step cycle, about once a second at this pace;
// its trot (trotx) 0.47, about three times a second running; the kitten's
// walk (kwalkx) 0.66 about once a second, its crouched scurry (kcrawlx) 0.43
// under three times a second running.
export const STAGES = {
  kitten: { size: 0.6, maxUp: 0.3, walk: 0.11, run: 0.17, voice: 'kitten', tooHigh: '还太小了，跳不上去。' },
  young: { size: 0.8, maxUp: 0.62, walk: 0.13, run: 0.3, voice: 'kitten', tooHigh: '再长大一点，就能跳上去了。' },
  adult: { size: 1, maxUp: 0.98, walk: 0.15, run: 0.36, voice: 'adult', tooHigh: '太高了。' }
};

// filter: on the painting; mul / soft: colour washes (multiply, soft-light);
// hemi / sun: the light on the 3D cat; lantern: [colour, strength, pool?] a
// warm light held at the painter's shoulder (Octopath's night lamp), so the
// cat reads in the dark, and how strongly it lights the floor round it; line:
// the weight of the cat's outline; tint: the standees.
export const GRADES = {
  morning: { filter: 'saturate(1.02) brightness(1.02)', mul: 'rgba(255,255,255,0)', soft: 'rgba(255,236,210,0.18)', vignette: 0.25, hemi: [0xfff0dc, 1.05], sun: [0xffe2b8, 1.5], tint: 0xfff6ec },
  winter: { filter: 'saturate(0.55) brightness(1.04) contrast(0.92)', mul: 'rgba(196,212,255,0.5)', soft: 'rgba(225,235,255,0.35)', vignette: 0.3, hemi: [0xe8eeff, 1.0], sun: [0xf2f0ff, 1.2], tint: 0xeef2ff },
  spring: { filter: 'saturate(1.12) brightness(1.04)', mul: 'rgba(255,255,255,0)', soft: 'rgba(214,255,190,0.2)', vignette: 0.22, hemi: [0xf4ffe8, 1.05], sun: [0xfff3c8, 1.6], tint: 0xffffff },
  day: { filter: 'saturate(1) brightness(1)', mul: 'rgba(255,255,255,0)', soft: 'rgba(255,255,255,0)', vignette: 0.22, hemi: [0xffeccf, 1.05], sun: [0xffd29a, 1.6], tint: 0xffffff },
  evening: { filter: 'saturate(0.95) brightness(0.86)', mul: 'rgba(255,170,105,0.42)', soft: 'rgba(255,150,90,0.18)', vignette: 0.45, hemi: [0xffd2a8, 0.95], sun: [0xff9c5a, 1.3], tint: 0xffd9b8 },
  night: { filter: 'brightness(0.8) saturate(0.68) contrast(1.04)', mul: 'rgba(78,102,178,0.5)', soft: 'rgba(60,82,150,0.22)', vignette: 0.5, hemi: [0xb4c4f0, 0.85], sun: [0x9fb4ff, 0.6], fill: 0.5, lantern: [0xffa860, 1.0, 0.7], line: 1.2, tint: 0xa6b2d8, shadow: 0.6 },
  dawn: { filter: 'brightness(0.92) saturate(0.88)', mul: 'rgba(255,196,206,0.3)', soft: 'rgba(255,210,170,0.25)', vignette: 0.35, hemi: [0xffe0e4, 0.95], sun: [0xffc2a0, 1.3], tint: 0xffe6e0 },
  sunset: { filter: 'saturate(1.04) brightness(1)', mul: 'rgba(255,255,255,0)', soft: 'rgba(255,190,140,0.12)', vignette: 0.3, hemi: [0xffd6b8, 1.0], sun: [0xffa860, 1.7], tint: 0xffe2c8 },
  // A snowstorm at night on the same road. The painting loses some colour
  // here; the night itself (blue dark, snow on the ground, the lit road, the
  // cat's pool, the window at the end) is the act's night (blizzard.js NightLight).
  blizzard: { filter: 'saturate(0.75) contrast(1.04)', mul: 'rgba(255,255,255,0)', soft: 'rgba(225,235,255,0)', vignette: 0.45, hemi: [0xa8b8e8, 0.9], sun: [0xdce6ff, 1.5], fill: 0.85, lantern: [0xffa860, 1.0], line: 1.5, tint: 0x7c88b0, shadow: 1.2 },
  // The cat's dream: the same sunset, softer at the edges, lit from within.
  dream: { filter: 'saturate(1.1) brightness(1.07) contrast(0.93)', mul: 'rgba(255,255,255,0)', soft: 'rgba(255,214,168,0.3)', vignette: 0.32, hemi: [0xffe2c8, 1.1], sun: [0xffb070, 1.6], tint: 0xfff0e0, dream: true }
};

// ---------------------------------------------------------------- the album
// The script's album 我们要一起做的事 (from the 2D game, album.js): pages in
// the order the memories appear in the film; the first meeting first, its
// photo taped shut until the end; 以后 blank until then. Notes follow the
// user's own account (cat-journey/wind/回忆依据.md); ✎ marks what is imagined.

// The line on the back of the first photo. The user writes it; change only this.
export const FIRST_BACK = '（这一行留给你来写）';

const R = 'album/', CLIP = (id) => `assets/memories/${id}.mp4`;
export const PAGES = [
  { id: 'cover', kind: 'cover' },
  { id: 'meet', kind: 'memory', title: '第一次见面', photo: R + 'hand-1.webp', pop: R + 'pop-meet.webp', frame: [0.255, 0.297, 0.451, 0.512], clip: CLIP('meet'), item: null,
    note: '妹妹扒着笼门，哥哥躲在后面。两个人蹲在笼子前看了很久，选中了胆小的哥哥。✎ 碰两下，是这本相册给它们编的暗号。' },
  { id: 'pretend', kind: 'memory', reveal: 'poke', title: '谁先笑', photo: R + 'knead-1.webp', pop: R + 'pop-pretend.webp', frame: [0.281, 0.234, 0.419, 0.453], clip: CLIP('pretend'), item: 'quilt', tilt: 2,
    note: '谁先到家，谁就先躺下装睡。另一个人戳一戳，或者盯着等对方先笑。两个人都装过。',
    back: '谁先笑，谁就输了。' },
  { id: 'computer', kind: 'memory', reveal: 'pull', title: '电脑城', photo: R + 'cart-2.webp', pop: R + 'pop-computer.webp', frame: [0.3, 0.44, 0.4, 0.34], clip: CLIP('computer'), item: 'strap', tilt: -1.5,
    note: '她陪他和朋友去电脑城，支持他买下了当时配置最好的那台。两个人一起把它拉回了家。',
    back: '是你让我买下的。' },
  { id: 'winter', kind: 'memory', title: '冬天的晚上', photo: R + 'sleeve-1.webp', pop: R + 'pop-winter.webp', frame: [0.302, 0.387, 0.378, 0.402], clip: CLIP('quilt'), item: 'yarn', tilt: 1.5,
    note: '林林把它带回家。冬天的晚上，总把它抱在怀里。那时候它才这么小。',
    back: '它那时候才这么小。' },
  { id: 'friday', kind: 'memory', reveal: 'curtain', title: '周五', photo: R + 'green-1.webp', pop: R + 'pop-friday.webp', frame: [0.3, 0.1, 0.27, 0.56], clip: CLIP('skirt'), item: 'sequin', tilt: -2.5,
    note: '他特意请了周五的假，陪她去逛奥特莱斯。那天她穿了一条好看的裙子，整个下午都很开心。',
    back: '那条裙子很好看。' },
  { id: 'hotel', kind: 'memory', title: '说买榴莲的那次', photo: R + 'hotel-1.webp', pop: R + 'pop-hotel.webp', frame: [0.318, 0.312, 0.344, 0.355], clip: CLIP('suitcase'), item: 'tag', tilt: 2,
    note: '有一回，她生气拎着行李去了酒店。他追了过去，说给她买榴莲，她就不气了。',
    back: '说好的榴莲。' },
  { id: 'tianai', kind: 'memory', reveal: 'shutter', title: '甜爱路', photo: R + 'gold-1.webp', pop: R + 'pop-tianai.webp', frame: [0.3, 0.16, 0.4, 0.58], stills: [R + 'gold-1.webp', R + 'gold-2.webp'], item: 'booklet', tilt: -1,
    note: '在上海虹口甜爱路领证。她拍照的时候很开心。他看起来有点拘谨，其实心里也一样高兴。',
    back: '其实那天我也很高兴。' },
  // (No clip: the ride home was drawn from the account, never filmed. The metro reunion is the station's memory.)
  { id: 'commute', kind: 'memory', title: '下班', photo: R + 'wheels-1.webp', pop: R + 'pop-commute.webp', frame: [0.3, 0.22, 0.36, 0.44], stills: [R + 'wheels-1.webp'], item: 'bell', tilt: 1,
    note: '下班的路上，她骑哈啰，他骑美团。她先跑，他在后面拼命蹬，很快追平，一起到家。',
    back: '追上你，一起回家。' },
  { id: 'station', kind: 'memory', title: '出站口', photo: R + 'platform-2.webp', pop: R + 'pop-station.webp', frame: [0.33, 0.33, 0.34, 0.38], flip: true, item: 'ticket', tilt: -2,
    note: '以前去接飞机，去接动车。她一看见他，就开开心心地冲过来抱住他。',
    back: '每次都是你先跑过来。' },
  { id: 'later', kind: 'later', title: '以后', photo: R + 'three.webp', note: '画的，现在的样子。', back: '' }
];

// The things the cat brings back; each opens its own page. `what`: the line
// that says what it is and whose day it belongs to, shown when the cat finds
// it and kept beside the photo it brings out (each from the page's own note).
export const ITEMS = {
  strap: { src: R + 'items/strap.webp', name: '箱带', what: '捆电脑箱子的带子。那天，两个人一起把它拉回了家。' },
  quilt: { src: R + 'items/quilt.webp', name: '被角', what: '床上翘起的一角被子。谁先到家，谁就先躺下装睡。' },
  yarn: { src: R + 'items/yarn.webp', name: '毛线', what: '她袖口上掉下来的一根毛线。冬天的晚上，它总靠在那只袖子里。' },
  sequin: { src: R + 'items/sequin.webp', name: '亮片', what: '一颗蓝色的亮片。那个周五，她穿了一条好看的裙子。' },
  tag: { src: R + 'items/tag.webp', name: '行李牌', what: '行李箱上的牌子。那一回，她生气拎着行李去了酒店。' },
  booklet: { src: R + 'items/booklet.webp', name: '结婚证', what: '红本本。他们在上海虹口的甜爱路领的证。' },
  bell: { src: R + 'items/bell.webp', name: '车铃', what: '自行车上的车铃。下班路上，她骑在前面，他在后面追。' },
  ticket: { src: R + 'items/ticket.webp', name: '车票', what: '一张动车票。出站口，她一看见他就跑过来。' },
  suitcase: { src: R + 'items/suitcase.webp', name: '行李箱' },
  durian: { src: R + 'items/durian.webp', name: '榴莲' }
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
  // Chapter 1: inside the kittens' cage at the cat shop, seen through its door
  // (sets.js buildCage: the 2D game's painting laid on rough shapes of the
  // mat, the bars, the little house, the bowls and the yarn; the front bars
  // and their door are real). Drawn live; the painting is 3:1.
  cage: {
    set: 'cage',
    live: true,
    aspect: 3,
    unit: 1,
    navCell: 0.04,
    navMaxY: 0.5,
    navStage: 'kitten',
    floorY: 0,
    wallHeight: 1.0,
    background: 0x2a1d13,
    safe: [0, 0, -1.7],
    polygon: [[-2.2, -2.85], [2.2, -2.85], [2.2, -1.21], [-2.2, -1.21]],
    shots: { painting: { position: [0, 0.47, 0], look: [0, 0.412, -1], fov: 37.7 } }
  },
  // Chapter 5 (✎): the album's pages stood side by side on its kraft paper
  // (sets.js buildPages), run along from left to right; the camera rides alongside.
  pages: {
    set: 'pages',
    live: true,
    unit: 1,
    navCell: 0.08,
    navMaxY: 0.4,
    navStage: 'adult',
    floorY: 0,
    wallHeight: 1.6,
    background: 0x1c1712,
    safe: [-1, 0, -0.45],
    polygon: [[-2.2, -0.95], [27.5, -0.95], [27.5, 0.2], [-2.2, 0.2]],
    shots: { run: { position: [0, 0.78, 2.9], look: [0, 0.66, -1.25], fov: 38, track: 0.6 } }
  },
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
    },
    living: {
      masks: ['painting'],
      regions: [
        { kind: 'sway', at: [0.149, 4.351, -5.976], size: [1.601, 0.975], anchor: [0.083, 5.117, -5.968], amp: 13, speed: 1, shots: ['painting'] }, // vine over the arch
        { kind: 'sway', at: [2.584, 3.991, -5.981], size: [1.044, 1.462], anchor: [2.729, 5.105, -5.968], amp: 12, speed: 0.9, shots: ['painting'] }, // vine by the door
        { kind: 'sway', at: [-0.563, 2.471, -4.417], size: [0.564, 1.026], anchor: [-0.609, 3.548, -4.405], amp: 6.5, speed: 1.1, shots: ['painting'] }, // nasturtium down the post
        { kind: 'sway', at: [-1.158, 2.919, -3.995], size: [0.418, 0.557], anchor: [-1.244, 2.432, -4], amp: 5, speed: 1.2, shots: ['painting'] }, // flowers in the jug
        { kind: 'flutter', at: [-1.365, 2.745, -3.266], size: [0.228, 0.456], anchor: [-1.37, 3.162, -3.262], amp: 4, speed: 0.8, shots: ['painting'] }, // towel on the trellis
        { kind: 'sway', at: [0.067, 1.776, -6.006], size: [1.044, 0.487], anchor: [0.064, 1.219, -6.012], amp: 5, speed: 1.3, shots: ['painting'] }, // daisies on the sill
        { kind: 'sway', at: [1.007, 1.735, -1.679], size: [0.272, 0.194], anchor: [1.006, 1.541, -1.681], amp: 5.5, speed: 1, shots: ['painting'] }, // clover
        { kind: 'drift', at: [10.271, 15.206, -39.854], size: [15.317, 6.498], dir: [1, 0, 0], amp: 10, speed: 1, shots: ['painting'] }, // sky
        { kind: 'drift', at: [6.974, 5.012, -29.97], size: [11.488, 3.481], dir: [1, 0, 0], amp: 9, speed: 0.7, shots: ['painting'] }, // mist in the valley
        { kind: 'shimmer', at: [0.296, 1.853, -2.145], size: [1.44, 0.199], amp: 3.5, speed: 1, stops: 0.4, shots: ['painting'] } // sun on the bench
      ],
      beams: [{ from: [1.0, 3.3, -3.75], to: [0.3, 1.95, -2.4], r: 0.5 }]
    }
  },
  road: {
    // Only the ending stands here now, the cat curled in the snow: no shots to close.
    noStage: true,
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
    },
    living: {
      masks: ['painting'],
      // The storm's wind (BLIZZARD below), for the willow to lean with.
      wind: [-0.93, 0.37],
      regions: [
        { kind: 'sway', at: [-14.76, 12.866, -30.043], size: [5.003, 6.543], anchor: [-15.301, 19.431, -30.081], amp: 9, speed: 0.8, shots: ['painting'] }, // willow, inner branches
        { kind: 'sway', at: [-9.254, 16.14, -30.062], size: [3.464, 4.234], anchor: [-9.106, 20.371, -30.087], amp: 9, speed: 0.85, shots: ['painting'] }, // willow, middle strands
        { kind: 'sway', at: [-4.938, 12.908, -30.043], size: [1.732, 3.464], anchor: [-5.009, 16.377, -30.063], amp: 9, speed: 0.9, shots: ['painting'] }, // willow, long strand
        { kind: 'sway', at: [-1.136, 17.012, -30.067], size: [2.694, 3.464], anchor: [-1.029, 20.089, -30.085], amp: 9, speed: 0.8, shots: ['painting'] }, // willow, outer strands
        { kind: 'drift', at: [30.64, 29.733, -80.142], size: [39.001, 14.369], dir: [1, 0, 0], amp: 10, speed: 1, shots: ['painting'] }, // clouds
        { kind: 'sway', at: [-3.5, 5.149, -5.219], size: [0.804, 0.536], anchor: [-3.588, 4.549, -5.216], amp: 5, speed: 1, shots: ['painting'] }, // poppies
        { kind: 'sway', at: [3.733, 3.526, -6.161], size: [1.584, 1.109], anchor: [3.694, 2.418, -6.154], amp: 5.5, speed: 1, shots: ['painting'] }, // grass on the bank
        { kind: 'sway', at: [-4.605, 5.465, -9.192], size: [0.708, 0.649], anchor: [-4.63, 4.757, -9.188], amp: 3, speed: 1.1, shots: ['painting'] }, // wild flowers by the rocks
        { kind: 'shimmer', at: [-2.082, 3.811, -5.068], size: [2.476, 0.586], amp: 4, speed: 0.9, stops: 0.4, shots: ['painting'] }, // willow shade on the road
        { kind: 'sway', at: [-2.629, 3.929, -4.08], size: [0.944, 0.315], anchor: [-2.642, 3.562, -4.078], amp: 4, speed: 0.9, shots: ['painting'] } // leaves in front
      ],
      // The low sun between the willow strands, down onto the road, clear of the trunk.
      beams: [{ from: [-1.7, 9.3, -12.0], to: [-0.5, 3.9, -8.0], r: 1.1 }]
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
    },
    living: {
      masks: ['painting', 'door', 'window'],
      regions: [
        { kind: 'flutter', at: [1.782, 2.066, -5.664], size: [1.162, 0.856], anchor: [2.214, 2.858, -5.673], amp: 11, speed: 0.9, shots: ['painting'] }, // curtain at the window
        { kind: 'sway', at: [0.67, 2.209, -5.831], size: [0.692, 0.692], anchor: [0.674, 2.933, -5.839], amp: 9.5, speed: 1, shots: ['painting'] }, // pothos on the wall
        { kind: 'sway', at: [2.152, 1.963, -4.016], size: [0.325, 0.238], anchor: [2.154, 2.201, -4.019], amp: 6.5, speed: 1.1, shots: ['painting'] }, // leaves over the window
        { kind: 'sway', at: [-1.592, 1.464, -4.347], size: [0.282, 0.658], anchor: [-1.588, 2.122, -4.355], amp: 5, speed: 0.9, shots: ['painting'] }, // vine down the shelf
        { kind: 'sway', at: [-1.054, 1.888, -5.614], size: [0.788, 1.031], anchor: [-1.048, 2.858, -5.626], amp: 4, speed: 0.8, shots: ['painting'] }, // vines on the arched window
        { kind: 'sway', at: [-1.261, 1.233, -5.44], size: [0.353, 0.294], anchor: [-1.245, 0.957, -5.437], amp: 4, speed: 1.2, shots: ['painting'] }, // flowers on the table
        { kind: 'drift', at: [20.001, 13.234, -40.155], size: [6.065, 3.032], dir: [1, 0, 0], amp: 10, speed: 1, shots: ['painting'] }, // sky in the window
        { kind: 'shimmer', at: [-0.676, 0.064, -2.479], size: [0.969, 0.229], amp: 3.5, speed: 1, stops: 0.4, shots: ['painting'] }, // sun on the rug
        { kind: 'shimmer', at: [0.158, 1.436, -5.675], size: [0.491, 0.859], amp: 3, speed: 0.9, stops: 0.35, shots: ['painting'] }, // sun on the wall
        { kind: 'sway', at: [-0.44, 0.357, -0.823], size: [0.179, 0.107], anchor: [-0.485, 0.25, -0.822], amp: 5, speed: 0.9, shots: ['painting'] }, // hydrangea, left
        { kind: 'sway', at: [0.49, 0.375, -0.87], size: [0.161, 0.142], anchor: [0.546, 0.224, -0.868], amp: 5, speed: 0.8, shots: ['painting'] }, // hydrangea, right
        { kind: 'shimmer', at: [-0.037, 0.059, -1.544], size: [0.638, 0.084], amp: 3, speed: 1, stops: 0.35, shots: ['painting'] }, // sun on the floor
        { kind: 'flutter', at: [1.121, 1.53, -1.247], size: [0.542, 0.578], anchor: [1.41, 2.108, -1.235], amp: 10.5, speed: 0.9, shots: ['door'] }, // curtain by the door
        { kind: 'sway', at: [0.65, 1.978, -0.576], size: [0.52, 0.433], anchor: [0.693, 2.367, -0.568], amp: 9.5, speed: 1, shots: ['door'] }, // pothos from the beam
        { kind: 'sway', at: [-3.183, 1.7, 0.714], size: [0.43, 0.631], anchor: [-3.211, 2.244, 0.725], amp: 5, speed: 0.9, shots: ['door'] }, // ivy on the shelf
        { kind: 'sway', at: [0.615, 0.351, -0.942], size: [0.278, 0.139], anchor: [0.655, 0.172, -0.946], amp: 4, speed: 1.2, shots: ['door'] }, // pot of flowers, left
        { kind: 'sway', at: [-0.492, 0.336, -0.978], size: [0.216, 0.138], anchor: [-0.472, 0.178, -0.981], amp: 4, speed: 1.1, shots: ['door'] }, // pot of flowers, right
        { kind: 'sway', at: [-2.206, 2.261, 1.25], size: [0.284, 0.284], anchor: [-2.238, 2.009, 1.245], amp: 2.5, speed: 1, shots: ['door'] }, // roses on the shelf
        { kind: 'shimmer', at: [-0.924, 0.07, -2.427], size: [0.663, 0.213], amp: 4, speed: 1, stops: 0.45, shots: ['door'] }, // sun on the rug
        { kind: 'shimmer', at: [0.554, 0.062, -1.415], size: [0.624, 0.121], amp: 3, speed: 1, stops: 0.4, shots: ['door'] }, // sun on the floor
        { kind: 'drift', at: [15.453, 14.084, -39.969], size: [9.301, 2.831], dir: [1, 0, 0], amp: 10, speed: 1, shots: ['window'] }, // sky over the hills
        { kind: 'sway', at: [2.948, 1.181, -3.796], size: [0.159, 0.381], anchor: [2.905, 0.784, -3.816], amp: 5, speed: 0.9, shots: ['window'] } // vine by the window
      ],
      // The arched window's sun on the rug, seen from the room and from the door.
      beams: [
        { from: [-1.0, 1.95, -5.5], to: [-0.7, 0.1, -2.5], r: 0.5, shots: ['painting'] },
        { from: [0.9, 1.8, -5.2], to: [-0.3, 0.2, -2.9], r: 0.45, shots: ['painting'] },
        { from: [-1.0, 1.5, -4.3], to: [-0.9, 0.1, -2.4], r: 0.45, shots: ['door'] }
      ]
    }
  }
};

// Our home, made from the tidied photos of the living room and the bedroom
// (World Labs Atlas: the back of the living room painted, 16 more views
// generated from it through the bedroom door, splats and a collider made from
// them, home/). The generated house leaned 5.3 degrees, its floor rising 0.9 m
// from the living room to the bedroom; it is turned upright as it loads
// (level). Places are measured from the first painting's camera: d metres
// along its view, r to its right.
const HD = (d, r, y = 0) => [Math.round((-0.6 * d + 0.8 * r) * 1000) / 1000, y, Math.round((-0.8 * d - 0.6 * r) * 1000) / 1000];
SCENES.house = {
  splat: 'home/home.spz',
  collider: 'home/home-collision.glb',
  nav: 'home/nav.json',
  level: { quaternion: [-0.035605, 0, 0.02965, 0.998926], position: [0, 0.303, 0] },
  unit: 1,
  navCell: 0.07,
  navMaxY: 1.25,
  navStage: 'adult',
  floorY: 0,
  wallHeight: 2.6,
  background: 0x2a211a,
  // The room's darkest tone, which the drawings' blacks are lifted to.
  lift: [0.12, 0.085, 0.055],
  sunFrom: [3.2, 3.5, -5.6],
  safe: HD(3.7, -0.1),
  polygon: [HD(0.3, -2.9), HD(0.3, 1.9), HD(11.8, 1.9), HD(11.8, -2.9)].map(([x, , z]) => [x, z]),
  // The rooms lie one after another along the first painting's view: the
  // shot follows the cat from room to room (ranges of d, overlapping so a cat
  // on the line does not flip the shot back and forth).
  axis: [-0.6, -0.8],
  zones: [{ shot: 'living', to: 6.9 }, { shot: 'door', from: 6.5, to: 9.6 }, { shot: 'bedroom', from: 9.2 }],
  // The generated views' own cameras, levelled.
  shots: {
    living: { position: [-0.0603, 1.3168, -0.0724], quaternion: [-0.0543903, 0.3156127, 0.0194337, 0.9471286], fov: 40 },
    door: { position: [-3.1619, 0.953, -3.7324], quaternion: [-0.0926921, 0.3145776, 0.0333782, 0.9441054], fov: 38 },
    bedroom: { position: [-4.9557, 0.6758, -6.1185], quaternion: [-0.0926921, 0.3145776, 0.0333782, 0.9441054], fov: 38 },
    bedback: { position: [-5.6724, 0.5648, -7.0745], quaternion: [-0.0003137, 0.948622, 0.0065012, -0.3163448], fov: 38 },
    back: { position: [-3.0514, 0.936, -4.0618], quaternion: [-0.0003137, 0.948622, 0.0065012, -0.3163448], fov: 38 }
  }
};

// Where the cat eats, drinks and digs in the house, and which way it faces
// there: across the living room's view, so it is seen from the side as the
// drawings are. Each drawing brings its own bowl or tray, this far ahead of
// the cat's spot and this tall (cat standing heights of 0.252 m; tools/lineup.py
// --props measures them on the drawings as their cards size and place them).
const ACROSS = Math.atan2(-0.8, 0.6);
// The tray is just inside the bedroom, off the way in, seen through the door.
// (TRAY_AT is where the cat stands beside the tray: the clip walks it in and out again.)
const BOWL_AT = HD(3.4, 0.55), WATER_AT = HD(4.0, 0.55), TRAY_AT = HD(8.9, -0.55);
// A spot `k` metres on along that line, and `deep` metres further from the living room's camera.
const ahead = ([x, y, z], k, deep = 0) => [x + 0.8 * k - 0.6 * deep, y, z - 0.6 * k - 0.8 * deep];
const SOFA = { cols: 6, rows: 4, n: 24, fps: 8 };
// Using a bowl or the tray (the tap takes the cat to the spot behind it). The things take up floor (block), so the cat
// walks round them, never through: it comes to a spot just behind, turns to
// face across the view, and only then goes the last steps straight up to
// the bowl, or hops over the tray's rim into it. The standing prop goes while
// the drawing with its own plays, and comes back; the cat steps (or hops)
// back out before the thing takes its floor again.
const useProp = (prop, at, kind, seconds, { hop = false, back = 0.2 } = {}) => async (d) => {
  const drawn = d.needAtlas([kind]);
  const from = ahead(at, -back);
  await d.walk(from, { radius: 0.03 });
  d.face(ACROSS);
  await d.wait(0.35);
  d.unblock(prop, true);
  if (hop) await d.leap(at);
  else await d.walk(at, { radius: 0.02 });
  d.face(ACROSS);
  await d.wait(0.2);
  // The filmed action is in by now (it loads as the cat sets off).
  await drawn;
  d.hide(prop, 0);
  d.pose(kind);
  await d.wait(seconds);
  d.pose(null);
  d.show(prop, 0);
  if (hop) await d.leap(from);
  else await d.walk(from, { radius: 0.03 });
  d.unblock(prop, false);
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
// At the head of the bed, the window: it sits and looks out (the filmed look up).
const lookOut = async (d) => {
  const drawn = d.needAtlas(['extra']);
  d.face(HD(12.4, -0.3, 1.2));
  await drawn;
  d.pose('lookup');
  await d.wait(4.4);
};
// Wu's head on the pillow, for what he says in bed.
const WU_HEAD = [1.95, 0.98, -3.78];

// (LIE: about what it takes to lie down, so `seconds` is the time it spends curled up.)
const LIE = 1.5;
const rest = (seconds) => async (d) => { d.pose('rest'); d.purr(true); await d.wait(seconds + LIE); };

// The cat's own small doings (LITTLE below), beside the story's beats.
// Beside someone: it sits down facing them and looks up (the filmed sit and
// look); they give a small nod. It gets up the way it sat down.
// (`who`: null beside a shadow, which gives no nod.)
const sitBy = (who, at) => async (d) => {
  const drawn = d.needAtlas(['rest', 'extra']);
  d.face(at);
  await d.wait(0.3);
  await drawn;
  d.pose('scrub', { act: 'sitdown', from: 'standing', to: 'seated' });
  await d.wait(2.3);
  d.pose('lookup');
  await d.wait(1.3);
  if (who) d.nod(who);
  d.heart();
  d.purr(true);
  await d.wait(3.4);
  d.purr(false);
  d.pose('scrub', { act: 'sitdown', from: 'seated', to: 'standing', rate: 1.4 });
  await d.wait(1.6);
};
// On the sofa beside him: it kneads, then settles.
const sofaTime = async (d) => {
  d.face(WU_AT);
  d.nod('wu');
  d.pose('knead');
  await d.wait(3.5);
  d.pose('rest');
  d.purr(true);
  await d.wait(4 + LIE);
  d.purr(false);
};

// The cage (sets.js CAGE, metres from the painter's eye): where the kittens,
// the hand and the eyes in the little house are, from the 2D game's places.
const CAGE = {
  inHouse: [-1.15, 0, -2.36],
  doorway: [-1.15, 0, -1.98],
  peek: [-1.15, 0.085, -2.07],
  sisDoor: [-0.13, 0, -1.25],
  sisMat: [0.08, 0, -1.6],
  broMat: [-0.13, 0, -1.6],
  touch: [-0.025, 0.04, -1.6],
  pair: [-0.025, 0, -1.6],
  hand: [0.52, 0, -1.52],
  handFrom: [0.95, 0.06, -0.95],
  halfway: [-0.45, 0, -1.72],
  sisDown: [-0.02, 0, -1.55],
  sisNose: [-0.23, 0, -1.72],
  sisBack: [0.02, 0, -1.6],
  byPalm: [0.3, 0, -1.56],
  lifted: [0.9, 0.42, -0.85]
};

// The road at night (the ending): where the cat lies in the snow, the palm
// held out to it and where the arm waits before it comes down, Lin crouched
// with it in her arms and Wu behind her with the torch (road scene units,
// measured like the old journey). inArms: the cat on Lin's picture, in her
// heights from her feet.
const ENDING = {
  cat: [1.998, 3.495, -8.918],
  hand: [2.4, 3.5, -8.92],
  handFrom: [2.85, 3.86, -8.9],
  lin: [2.3, 3.49, -8.98],
  inArms: [0.16, 0.42, 0.05],
  // Wu first stops a little way off, out of the close view of the cat and the hand; then beside her.
  wuFar: [4.6, 3.45, -9.9],
  wu: [3.6, 3.47, -9.55],
  // The torch in his hand, on his picture (in his heights from his feet).
  torch: [-0.216, 0.49, 0.03],
  beam: [2.0, 3.6, -8.9]
};
// The road home from the two of them up to the house, for the torch's light
// that comes down it and goes back up: a point `lift` over the road at `k`
// (0 beside the cat, 1 at the door).
const HOME_ROAD = [[2.9, 3.47, -9.4], ...BLIZZARD.path.slice(3), ...FAR.slice(1)];
function roadHome(k, lift = 1.3) {
  const P = HOME_ROAD, seg = P.slice(1).map((p, i) => Math.hypot(p[0] - P[i][0], p[1] - P[i][1], p[2] - P[i][2]));
  let left = Math.min(1, Math.max(0, k)) * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] || i === seg.length - 1) {
      const t = seg[i] ? Math.min(1, left / seg[i]) : 0;
      return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t + lift, P[i][2] + (P[i + 1][2] - P[i][2]) * t];
    }
    left -= seg[i];
  }
  return P[0];
}

// The house (their home in Shanghai, story.js SCENES.house): where the things
// of chapters 3 and 4 lie, measured on its painting (verify/probeshots).
const DOOR_AT = HD(3.68, 1.5), DOOR_KNOCK = HD(3.86, 1.86, 0.2);
const SUITCASE_AT = HD(3.15, 1.42);
const BED_HER = HD(10.15, -0.28, 0.64), BED_HEAD = HD(10.6, -0.05, 0.66), PHONE_AT = HD(10.58, 0.08, 0.67), BY_PHONE = HD(10.4, -0.2, 0.65);
// lamp: how far (scene units) its light reaches the figures and the cat,
// as a rim on their edges turned toward it (game.js lampLight).
const LAMPS = [
  { id: 'lamp', at: [-5.55, 1.45, -3.55], color: 'rgba(255,196,120,0.95)', size: 0.34, strength: 0.75, lamp: 2.2 },
  { id: 'candle', at: [-2.97, 0.52, -2.84], color: 'rgba(255,206,130,0.95)', size: 0.12, strength: 0.9, flicker: 0.25, lamp: 0.9 },
  { id: 'bedroom', at: [-7.08, 2.27, -8.29], color: 'rgba(255,214,160,0.85)', size: 0.22, strength: 0.6, lamp: 2.0 }
];
// Beside Lin on the rug (she sits at HD(4.6, 0.05)), clear of the bowls. On the sofa, by Wu (he sits at
// HD(4.3, -1.8), legs crossed): the free cushion on the camera's side of him, far enough that the cat is
// seen on the seat and not over his lap (every seat spot near him lies in front of him in this view).
const LIN_AT = HD(4.6, 0.05), LIN_SIDE = HD(4.6, 0.5), WU_AT = HD(4.3, -1.8, 0.46), SOFA_AT = HD(3.85, -1.68, 0.46);
const SEATED = [
  { id: 'wu', src: 'people/wu-sofa.webp', frames: SOFA, at: WU_AT, height: 0.78, anchor: [0.5168, 0.967], shadow: 0.45 },
  { id: 'lin', src: 'people/lin-sofa.webp', frames: SOFA, at: HD(4.6, 0.05), height: 0.78, anchor: [0.5321, 0.9662], shadow: 0.5, block: { r: 0.22, h: 0.8 } }
];
// The cat's own things in the house, as the clips draw them (their first frames).
const HOUSE_PROPS = [
  { id: 'bowl', src: 'people/prop-bowl-v.webp', at: ahead(BOWL_AT, 0.18, 0.045), height: 0.0698, anchor: [0.5, 0.995], shadow: 0.18, block: { r: 0.07, h: 0.1 } },
  { id: 'water', src: 'people/prop-water-v.webp', at: ahead(WATER_AT, 0.1913), height: 0.0955, anchor: [0.5, 0.995], shadow: 0.18, block: { r: 0.093, h: 0.1 } },
  { id: 'tray', src: 'people/prop-tray-v.webp', at: ahead(TRAY_AT, 0.3034), height: 0.1304, anchor: [0.5, 0.995], shadow: 0.42, block: { r: 0.192, h: 0.15 } }
];
// Two taps with a paw on a target. The filmed action (tap2v, ktap2v) lifts
// the paw while the target waits; each of the player's taps brings it down
// on the spot, the note sounding as it touches (frames 42 and 64 of the grown
// cat's, 43 and 67 of the kitten's, 24 a second).
const TOUCH = { adult: [[37, 58, 42], [58, 101, 64]], kitten: [[37, 57, 43], [57, 101, 67]] };
const twoTaps = (d, t, at, notes = 'call') => {
  const T = TOUCH[d.cat.age === 'kitten' ? 'kitten' : 'adult'];
  d.pose('scrub', { act: 'tap', from: 0, to: 36 });
  return d.touchTwice(t, async (n) => {
    const [from, to, hit] = T[n - 1];
    d.pose('scrub', { act: 'tap', from, to });
    await d.wait((hit - from) / 24);
    d[notes](n);
    d.ripple(at);
    await d.wait(n === 1 ? 0.3 : 1.2);
  });
};
const knock = (d, t, at) => twoTaps(d, t, at);

// The chapters of the script (the 2D game's story.js, word for word where it
// speaks). Each is one script over the director `d` (game.js D); `fills`
// are the album pages it fills, so a chapter chosen on the title finds the
// album as the story would have left it.
export const ACTS = [
  // ------------------------------------------------------------ 序
  // Black. The player taps twice, and nobody answers yet.
  {
    id: 'prologue',
    chapter: '序',
    title: '',
    scene: null,
    async script(d) {
      await d.wait(1.4);
      // The first thing the player does is the story's signal, in the dark; then the silence after it.
      const t = d.target({ screen: [0.5, 0.48] }, { ring: 36, over: true, word: '碰两下' });
      await d.touchTwice(t, async (n) => { d.call(n); await d.wait(n === 1 ? 0.25 : 0.5); });
      d.untarget(t);
      await d.wait(2.8);
    }
  },

  // ------------------------------------------------------------ 第一章
  // Inside the cage: the sister at the door, her brother hiding in the little
  // house. He touches her paw twice and she answers; two people come; the
  // door opens and a hand waits, palm up, until he dares to come.
  {
    id: 'cage',
    atlas: ['kitten'],
    chapter: '第一章',
    title: '笼门后',
    line: '方笼一格一格地叠着。妹妹扒着笼门，哥哥躲在后面。',
    scene: 'cage',
    shot: 'painting',
    catZoom: 1.6,
    zoomMin: 0.45,
    grade: 'morning',
    music: 'days',
    stage: 'kitten',
    spawn: { at: CAGE.inHouse, heading: Math.PI / 2 },
    fills: ['meet'],
    async script(d) {
      d.busy(true);
      d.catHidden(true);
      d.peek(CAGE.peek);
      await d.sis.setup(CAGE.sisDoor);
      d.sis.pose('cling');
      await d.wait(0.8);
      d.meow();
      await d.wait(1.6);
      // Out of the little house, to her.
      const tSis = d.target(() => d.sis.head(), { ring: 40 });
      d.hint('哥哥躲在小木屋里。点一下妹妹，出去找她');
      await d.tapOn(tSis);
      d.untarget(tSis);
      d.hint('');
      d.peek(null);
      d.place(CAGE.doorway, Math.PI / 2);
      d.catHidden(false);
      d.sis.hop(CAGE.sisMat).then(() => d.sis.face(-1));
      d.meow();
      await d.walk(CAGE.broMat);
      d.face(CAGE.sisMat);
      // Paw to paw: he touches twice, she answers twice.
      d.sis.pose('paw', { frame: 0 });
      await d.wait(0.6);
      const tPaw = d.target(CAGE.touch, { ring: 26 });
      d.hint('她伸出了爪子。碰碰她，碰两下');
      await twoTaps(d, tPaw, CAGE.touch);
      d.pose(null);
      d.untarget(tPaw);
      d.hint('');
      await d.wait(0.5);
      for (const [frame, n] of [[1, 0], [2, 1], [3, 0], [4, 2]]) {
        d.sis.pose('paw', { frame });
        if (n) { d.answer(n); d.ripple(CAGE.touch); }
        await d.wait(n ? 0.42 : 0.2);
      }
      d.sis.pose('paw', { frame: 5 });
      d.meow();
      await d.wait(1.2);
      // They curl up together.
      await d.pair(CAGE.pair);
      d.purr(true);
      await d.wait(1.4);
      d.say('碰两下。这是它们俩的暗号。', 3.6);
      await d.wait(4.2);
      d.purr(false);
      // Footsteps. Two people stop in front of the cage.
      await d.footsteps(4, 0.5);
      d.visitors('come');
      d.say('有两个人在笼子前蹲下，看了很久。', 3.8);
      await d.wait(2.6);
      d.visitors('crouch');
      await d.wait(1.4);
      // She is up at the door at once; he runs back into the little house.
      d.unpair();
      d.sis.hop(CAGE.sisDoor).then(() => d.sis.pose('cling'));
      d.meow();
      await d.walk(CAGE.doorway, { run: true });
      await d.walk(CAGE.inHouse, { run: true });
      d.catHidden(true);
      d.peek(CAGE.peek);
      await d.wait(1.4);
      // The cage door opens; light comes in, and a hand, palm up.
      d.sound('lock', 0.6);
      await d.wait(0.4);
      d.set.open(1);
      d.visitors('');
      await d.wait(1.2);
      d.grade('day', 2);
      d.set.light(1);
      await d.hand.come(CAGE.hand, CAGE.handFrom);
      await d.wait(1.6);
      // He creeps out, low.
      const tHand = d.target(() => d.hand.palm(), { ring: 40 });
      d.hint('哥哥又躲回小木屋里了。那只手在等它，点一下那只手');
      await d.tapOn(tHand);
      d.hint('');
      d.peek(null);
      d.place(CAGE.doorway, Math.PI / 2);
      d.catHidden(false);
      d.gait('crawl');
      await d.walk(CAGE.halfway);
      // Halfway, he stops and looks back at the little house.
      d.face(CAGE.inHouse);
      await d.wait(1.4);
      // She comes down to him, touches noses, and steps back toward the door.
      await d.sis.hop(CAGE.sisDown);
      await d.sis.walk(CAGE.sisNose);
      d.sis.face(-1);
      d.face(CAGE.sisNose);
      d.meow();
      await d.wait(1.3);
      d.sis.walk(CAGE.sisBack).then(() => d.sis.face(-1));
      d.hint('再靠近一点');
      await d.tapOn(tHand);
      d.hint('');
      await d.walk(CAGE.byPalm);
      d.gait(null);
      d.face(CAGE.hand);
      d.hint('踩上去');
      await d.tapOn(tHand);
      d.untarget(tHand);
      d.hint('');
      await d.leapTo(d.hand.palm());
      d.carry('hand', [0.08, 0.55, 0.04]);
      await d.wait(0.7);
      // Up, and out through the door. He looks back down at her.
      d.sis.hop(CAGE.sisDoor).then(() => d.sis.pose('cling'));
      await d.hand.lift(CAGE.lifted, 2.8);
      d.face(CAGE.sisDoor);
      await d.wait(0.6);
      d.meow();
      await d.wait(2.6);
      await d.card({ title: '那天，他们选了胆小的哥哥。' }, { seconds: 3.6, white: true });
      d.release();
      await d.albumFirst();
      await d.card({ line: '林林把它带回了家。冬天的晚上，总把它抱在怀里。' }, { seconds: 3.6 });
    }
  },

  // ------------------------------------------------------------ 第二章
  // The old flat (旧屋): winter, spring, another winter. Each age reaches a
  // little higher, and brings back a thing that opens a page.
  {
    id: 'grow',
    atlas: ['kitten', 'rest'],
    chapter: '第二章',
    title: '慢慢长大',
    line: '旧屋。冬天，春天，又一个冬天。',
    scene: 'room',
    shot: 'painting',
    grade: 'winter',
    music: 'days',
    stage: 'kitten',
    spawn: { at: [0.75, 0.063, -2.05], heading: 1.4 },
    fills: ['winter', 'computer', 'pretend'],
    async script(d) {
      // Only her shadow is ever in the old flat: on the wall by the bed.
      d.wallShadow('lin', 'assets/figures/lin-stand.png', [0.85, 0.03, -5.62], 1.55, 0.2);
      // Kitten: only the floor. A strand of yarn from her sleeve.
      await d.thing('yarn', { item: 'yarn', at: [-0.3, 0.065, -2.76], height: 0.07, stand: [-0.12, 0.065, -2.72] });
      await d.fetch(['yarn'], '地上有一根毛线，点一下它');
      await d.put('winter', 'yarn');
      // Spring: the stool.
      await d.card({ title: '春天', line: '它长大了一点，能跳上凳子了。' }, { seconds: 3.2, white: true });
      d.grade('spring');
      await d.grow('young', 0.01);
      d.place([0.55, 0.064, -2.3], 1.6);
      await d.uncard();
      // The sun on the rug: its own to lie in, from now on.
      d.extra({ id: 'sun', little: 'sun', again: true, verb: '晒太阳', at: [-0.68, 0.064, -2.48], radius: 0.25, run: async (dd) => { await rest(5.5)(dd); dd.purr(false); } });
      await d.thing('strap', { item: 'strap', at: [-0.62, 0.45, -4.6], height: 0.07, stand: [-0.44, 0.45, -4.53] });
      await d.fetch(['strap'], '凳子上搭着一根箱带');
      await d.put('computer', 'strap');
      // Another winter: the bed and the window.
      await d.card({ title: '又一个冬天', line: '它已经是一只大猫了。床和窗台，都够得着了。' }, { seconds: 3.2, white: true });
      d.grade('winter');
      await d.grow('adult', 0.01);
      d.place([0.3, 0.064, -2.2], 1.6);
      await d.uncard();
      // Her shadow on the wall by the bed, now that it can get up there: it sits at the bed's far edge, facing it.
      d.extra({ id: 'shadow', little: 'shadow', again: true, verb: '挨着她的影子坐一会儿', at: [1.36, 0.47, -4.3], label: [0.85, 0.95, -5.6], radius: 0.25, dy: 0.3, run: sitBy(null, [0.85, 0.5, -5.62]) });
      await d.thing('quilt', { item: 'quilt', at: [1.34, 0.51, -3.47], height: 0.1, stand: [1.12, 0.5, -3.56] });
      await d.fetch(['quilt'], '床上翘起一角被子');
      await d.put('pretend', 'quilt');
      d.say('相册里，慢慢有了东西。', 3.2);
      await d.wait(3.6);
    }
  },

  // ------------------------------------------------------------ 第三章
  // Their home in Shanghai, in the evening, in the days the two of them lived
  // there together. The lights come on one by one, they come in; five things
  // lie about, each a page.
  {
    id: 'visit',
    atlas: ['rest', 'extra'],
    chapter: '第三章',
    title: '在一起的日子',
    line: '往日，他们一直住在一起。天一黑，家里的灯就一盏一盏亮起来。',
    scene: 'house',
    shot: 'living',
    grade: 'night',
    music: 'days',
    stage: 'adult',
    spawn: { at: HD(2.6, 0.2), heading: 0.4 },
    figures: [...HOUSE_PROPS, { id: 'suitcase', src: 'album/items/suitcase.webp', at: SUITCASE_AT, height: 0.62, shadow: 0.5, block: { r: 0.16, h: 0.65 } }],
    fills: ['friday', 'hotel', 'tianai', 'commute', 'station'],
    async script(d) {
      d.busy(true);
      await d.wait(1.2);
      for (const lamp of LAMPS) {
        d.light(lamp);
        d.tap(true, 0.12);
        await d.wait(0.9);
      }
      d.grade('evening', 2.4);
      await d.wait(1.2);
      // The lock turns: the two of them are home (they lived here together;
      // her suitcase by the door is from the trips the album remembers).
      d.sound('lock', 0.5);
      await d.wait(0.6);
      for (const f of SEATED) await d.add(f.id, { ...f, hidden: true });
      d.show('lin', 1.2);
      d.show('wu', 1.2);
      d.say('他们回来了。', 2.4);
      await d.wait(2.2);
      // Five things, in the film's order; any order is fine.
      const things = [
        ['sequin', { item: 'sequin', at: HD(9.62, -1.02, 0.09), height: 0.06, stand: HD(9.36, -0.96, 0.09) }, 'friday', '床边有一颗亮片'],
        ['tag', { item: 'tag', at: HD(2.85, 1.05), height: 0.08, stand: HD(2.72, 0.86) }, 'hotel', '行李箱旁边掉了一张行李牌'],
        ['booklet', { item: 'booklet', at: HD(3.72, -0.6, 0.44), height: 0.08, stand: HD(3.55, -0.42, 0.44) }, 'tianai', '茶几上放着一本结婚证'],
        ['bell', { item: 'bell', at: HD(3.86, -1.33, 0.47), height: 0.07, stand: HD(3.68, -1.55, 0.46) }, 'commute', '沙发上放着一个车铃'],
        ['ticket', { item: 'ticket', at: HD(3.95, 1.38), height: 0.06, stand: HD(3.8, 1.2) }, 'station', '门口落了一张车票']
      ];
      for (const [id, spec] of things) await d.thing(id, spec);
      // The two of them, and the window, are the cat's to go to as well, as often as it likes.
      d.extra({ id: 'lin', little: 'lin', again: true, verb: '挨着她坐一会儿', at: LIN_SIDE, radius: 0.2, run: sitBy('lin', LIN_AT) });
      d.extra({ id: 'sofa', little: 'sofa', again: true, verb: '跳上沙发', at: SOFA_AT, radius: 0.3, dy: 0.25, run: sofaTime });
      d.extra({ id: 'window', little: 'window', again: true, verb: '看看窗外', at: BED_HEAD, radius: 0.3, dy: 0.3, run: lookOut });
      const left = new Set(things.map((t) => t[0]));
      while (left.size) {
        const n = left.size;
        const got = await d.fetch([...left], n === things.length ? '屋里有五样发光的东西，先点哪样都行' : n === 1 ? '还剩最后一样' : `还剩 ${n} 样`);
        left.delete(got);
        const t = things.find((x) => x[0] === got);
        await d.put(t[2], t[1].item);
        if (got === 'tag') {
          // The durian he promised: the cat sniffs it and backs away.
          await d.add('durian', { src: 'album/items/durian.webp', at: HD(2.55, 1.2), height: 0.13, shadow: 0.4, block: { r: 0.09, h: 0.15 } });
          d.extra({ id: 'durian', little: 'durian', verb: '闻一闻', at: HD(2.4, 0.95), label: HD(2.55, 1.2, 0.15), radius: 0.22, async run(dd) {
            dd.face(HD(2.55, 1.2));
            dd.pose('scrub', { act: 'sniff', from: 'reach', to: 'done' });
            await dd.wait(3.3);
            dd.pose(null);
            dd.say('……（猫闻了一下，嫌弃地退开了）', 3);
            await dd.walk(HD(2.2, 0.6));
            dd.hide('durian', 1.2);
          } });
        }
      }
      d.say('在一起的日子，总是过得很快。', 3.4);
      await d.wait(3.8);
    }
  },

  // ------------------------------------------------------------ 第四章
  // They had always lived together; then Lin took a job in Beijing. Two
  // cities. Then the home at night, the cat alone: her half of the bed,
  // two taps at the door that nobody answers, the phone, the window.
  {
    id: 'apart',
    atlas: ['rest', 'extra'],
    chapter: '第四章',
    title: '一千二百公里',
    line: '',
    scene: 'house',
    shot: 'living',
    grade: 'night',
    music: 'apart',
    stage: 'adult',
    spawn: { at: HD(3.3, 0.3), heading: 0.4 },
    figures: HOUSE_PROPS,
    async before(d) {
      d.music('apart');
      await d.film('platform', { line: '后来，林林去北京工作了。', meow: false });
      await d.film('beijing', { line: '北京。', meow: false });
      await d.film('alone', { line: '上海。', meow: false });
    },
    async script(d) {
      d.clock(true);
      await d.beat({ id: 'bed', hint: '去她那半边床', verb: '趴下', at: BED_HER, radius: 0.3, dy: 0.3 });
      d.busy(true);
      d.pose('rest');
      await d.wait(5.5 + LIE);
      d.grade('night', 2);
      await d.wait(2);
      d.pose(null);
      await d.beat({ id: 'door', hint: '去门口', verb: '等一等', at: DOOR_AT, radius: 0.3 });
      d.face(DOOR_KNOCK);
      const tDoor = d.target(DOOR_KNOCK, { ring: 28 });
      d.hint('碰两下');
      await knock(d, tDoor, DOOR_KNOCK);
      d.untarget(tDoor);
      d.hint('');
      // Nobody answers. Nothing is said.
      await d.wait(4.5);
      await d.film('homecoming', { line: '后来，每天他下班回家，它都在门口等。' });
      d.light({ id: 'phone', at: PHONE_AT, color: 'rgba(190,215,255,0.95)', size: 0.09, strength: 0.9, flicker: 0.1, lamp: 0.6 });
      await d.beat({ id: 'phone', hint: '床上的手机亮了', verb: '看一看', at: BY_PHONE, label: PHONE_AT, radius: 0.3, dy: 0.3 });
      d.face(PHONE_AT);
      d.say('北京。', 2.6);
      await d.wait(3);
      d.glow('phone', false);
      await d.beat({ id: 'window', hint: '去窗边', verb: '看看窗外', at: BED_HEAD, radius: 0.3, dy: 0.3 });
      d.busy(true);
      d.face(HD(12.4, -0.3, 1.2));
      d.pose('lookup');
      await d.wait(3.4);
      await d.leaf();
      d.say('前面都填满了。“以后”那几页，还空着。', 3.6);
      await d.wait(4);
      d.say('它要去找她。', 3);
      await d.wait(2.6);
      d.closeAlbum();
      d.clock(false);
      await d.card({}, { seconds: 1.2, white: true });
    }
  },

  // ------------------------------------------------------------ 第五章
  // ✎ Imagined: it walks into the album and runs from one page into the
  // next, back to the first; past it, the blank pages are the snow.
  {
    id: 'search',
    atlas: ['snow'],
    chapter: '第五章',
    title: '去找她',
    line: '✎ 以下是一段想象。它走进了相册，一页跑进下一页。',
    scene: 'pages',
    shot: 'run',
    grade: 'day',
    music: 'apart',
    stage: 'adult',
    // The long run through the pages: a little quicker than the house's.
    pace: 1.15,
    zoomMin: 1,
    spawn: { at: [-1.2, 0, -0.45], heading: Math.PI / 2 },
    snow: {
      mid: { box: [[19.5, 0, -1.6], [28.5, 2.6, 1.2]], count: [900, 1400], size: 0.012, fall: 0.9, wind: 1, opacity: 0.95, color: [0.96, 0.97, 1] },
      near: { box: [[19.5, 0.2, 0.2], [28.5, 1.6, 1.8]], count: [60, 90], size: 0.016, fall: 1.1, wind: 1.2, opacity: 0.6, color: [1, 1, 1] }
    },
    async script(d) {
      d.snowAmount(0);
      d.hint('按住屏幕不放，它就一直往前跑');
      d.pageNames(true);
      d.runHold(true);
      const set = d.set;
      let said = false;
      for (;;) {
        const x = d.cat.pos.x;
        const k = Math.min(1, Math.max(0, x / set.snowStart));
        d.wind(0.2 + 0.6 * k);
        d.whiteWash(Math.min(1, Math.max(0, (x - (set.snowStart - 6)) / 6)) * 0.8);
        // Once it is running the hint has done its work (the pages' names take the top of the picture).
        if (!said && x > 1.5) { said = true; d.hint(''); }
        if (x > set.snowStart - 0.6) {
          const into = x - set.snowStart;
          d.snowAmount(Math.min(1, Math.max(0, (into + 0.6) / 2)));
          d.gait('shiver');
          d.runSlow(Math.min(1, Math.max(0.22, 1 - into / 4)));
          d.snow(Math.min(0.8, Math.max(0, into / 3.4)), 0.3);
          d.shiver(0.4);
        }
        if (x >= set.end) break;
        await d.wait(0.1);
      }
      d.runHold(false);
      d.gait(null);
      d.busy(true);
      // The filmed collapse (collapsev): it stops, its legs give, it curls up, and stays so.
      d.pose('scrub', { act: 'collapse', from: 'standing', to: 'curled' });
      d.wind(0.85);
      await d.wait(4.6);
      await d.card({}, { seconds: 1.6, white: true });
    }
  },

  // ------------------------------------------------------------ 两下
  // The true ending, the player's to do step by step. The cat lies in the
  // snow, small in the whole valley. Its bell is the voice it has left: two
  // rings into the wind, and again, until a light far up the road blinks
  // twice and comes down to it. A hand comes into the torch's light, palm up;
  // it gets to its feet, sits, and taps twice, and for the first time the
  // two taps are answered (the tune comes in on the answer). Back from the
  // palm to the two of them: Lin crouched with it in her arms, Wu with the
  // torch. She asks; its bell answers, twice. The album gives up its taped
  // photo and 以后 its picture; then the player holds the screen and their
  // light goes up the road home, and the window lights.
  {
    id: 'twotaps',
    atlas: ['snow', 'close'],
    chapter: '',
    title: '两下',
    line: '',
    scene: 'road',
    shot: 'painting',
    grade: 'blizzard',
    music: null,
    stage: 'adult',
    spawn: { at: ENDING.cat, heading: -Math.PI / 2 },
    zoomMin: 0.16,
    catZoom: 1.5,
    catSize: 1.45,
    catSnow: 0.7,
    snow: {
      far: { box: [[-40, 2.5, -48], [46, 24, -16]], count: [5000, 7000], size: 0.035, fall: 0.8, wind: 0.7, opacity: 0.55, flutter: 0.2, color: [0.72, 0.78, 0.92] },
      mid: { box: [[-9, 3.2, -17], [13, 10, -2]], count: [2400, 3600], size: 0.028, opacity: 0.9 },
      near: { box: [[-4.5, 3.6, -5.4], [4.5, 7.6, -1.4]], count: [70, 100], size: 0.03, fall: 1.2, wind: 1.2, opacity: 0.55 }
    },
    night: {
      sky: [0.16, 0.2, 0.38], horizon: [0.3, 0.37, 0.6], ground: [0.19, 0.26, 0.5],
      skyline: [[-36, 30], [-31, 8.3], [-15, 8.2], [-8, 8.7], [0, 9.0], [5, 9.8], [13, 9.3], [14.8, 8.6], [17, 11.5], [24, 12.5], [27, 30]],
      haze: { color: [0.07, 0.09, 0.18], alpha: [0.74, 0.86] },
      fog: { color: [0.18, 0.22, 0.36], alpha: 0.6, depth: 5, hill: 0.12 },
      gust: { color: [0.62, 0.68, 0.8], alpha: 0.32, speed: 1.6 },
      cover: { color: [0.86, 0.9, 1], amount: [0.68, 0.9], near: 4.5 },
      route: [...BLIZZARD.path, ...FAR.slice(1)],
      width: [1.3, 0.7], widthOver: 12, road: [1.95, 1.75, 1.5], fade: [8, 22, 0.5], goalLift: 0.8,
      pool: { r: 1.5, color: [1.7, 1.45, 1.1], warm: [0.2, 0.12, 0.03] }
    },
    glows: [
      // Their window: the house at the end of the road, lit at the very end.
      { id: 'house', at: [24.0, 11.3, -39.7], color: 'rgba(255,214,150,0.95)', size: 0.1, strength: 0.9, flicker: 0.1, on: false },
      { id: 'halo', at: [24.0, 11.3, -39.7], color: 'rgba(255,186,120,0.6)', size: 0.3, strength: 0.45, flicker: 0.04, on: false },
      // The torch: as wide as it is in the scene (world), so far up the road it is a point of light.
      { id: 'torch', at: roadHome(1), color: 'rgba(255,226,170,0.95)', world: 0.42, on: false, strength: 0.95, rate: 0.6, lamp: 1.6, flicker: 0.06 },
      { id: 'beam', at: ENDING.beam, color: 'rgba(255,214,160,0.55)', world: 1.5, on: false, strength: 0.5, rate: 0.5 }
    ],
    async script(d) {
      d.busy(true);
      d.pose('scrub', { act: 'collapse', from: 'curled', to: 'curled' });
      d.wind(0.75);
      // The two of them, kept out of sight until the view comes back from the palm.
      // In the torch's light they keep their own colours, whatever the night does to the valley.
      await d.add('lin', { src: 'sprites/lin-hold.webp', frames: { cols: 3, rows: 1, n: 3, fps: 2 }, at: ENDING.lin, height: 1.4, shadow: 0.8, hidden: true, idle: 0, flip: true, soft: true, tint: [1, 0.93, 0.83] });
      await d.add('wu', { src: 'sprites/wu-light.webp', at: ENDING.wuFar, height: 2.35, shadow: 0.7, hidden: true, soft: true, tint: [0.82, 0.78, 0.76] });
      const torch = () => d.onFigure('wu', ENDING.torch);
      d.figure('lin').hold = 0;
      await d.wait(2.2);
      // The whole valley, and the cat small in it.
      d.holdCamera(true);
      await d.wait(3.6);
      d.say('雪把来时的路盖住了。', 3.4);
      await d.wait(4);
      // Its bell: two rings, the old signal, into the wind.
      const here = () => d.V(d.cat.pos.x, d.cat.pos.y + 0.2, d.cat.pos.z);
      const tCat = d.target(here, { ring: 30 });
      const ring = async () => {
        d.collar(1);
        d.shiver(0.5);
        d.ripple(here().toArray());
        await d.wait(0.4);
      };
      d.hint('点一下它，摇响铃铛。摇两下');
      await d.touchTwice(tCat, ring);
      d.hint('');
      await d.wait(1.8);
      d.say('风把铃声吹散了。', 3);
      await d.wait(3.4);
      d.hint('再摇两下');
      await d.touchTwice(tCat, ring);
      d.hint('');
      await d.wait(1.2);
      // Far up the road a light answers: it blinks twice.
      d.glowRate('torch', 9);
      for (let n = 0; n < 2; n++) {
        d.glow('torch', true);
        d.answer(n + 1, 0.25);
        await d.wait(0.34);
        d.glow('torch', false);
        await d.wait(0.3);
      }
      d.glowRate('torch', 1.2);
      d.glow('torch', true);
      await d.wait(0.6);
      d.say('山路上，有一点光闪了两下。', 3.6);
      await d.wait(3.8);
      d.hint('它在找你。再摇两下，告诉它你在这儿');
      await d.touchTwice(tCat, ring);
      d.untarget(tCat);
      d.hint('');
      // The light comes down the road to it.
      d.wind(0.55);
      await d.glide(8.5, (k) => d.glowAt('torch', roadHome(1 - k)));
      // Whoever carries it steps out of the dark: Wu, bent over it with the torch. In closer.
      d.holdCamera(false);
      d.frame(1.15);
      const seeWu = d.watch(() => d.V(...d.onFigure('wu', [0, 0.92, 0])));
      d.show('wu', 1.6);
      await d.glide(1.8, (k) => d.glowAt('torch', roadHome(0).map((v, i) => v + (torch()[i] - v) * k)));
      d.glow('beam', true);
      d.wind(0.4);
      await d.wait(1.6);
      // It opens its eyes, lifts its head, and gets to its feet.
      d.pose('scrub', { act: 'collapse', from: 'curled', to: 'lying', rate: 0.6 });
      await d.wait(4.8);
      d.pose('scrub', { act: 'collapse', from: 'lying', to: 'standing', rate: 0.7 });
      await d.wait(2.6);
      d.snow(0.25, 1.5);
      // It sits down, facing where they came from (the filmed sit).
      d.face(ENDING.hand);
      d.pose('scrub', { act: 'sitc', from: 'standing', to: 'seated' });
      await d.wait(2.5);
      // Right in on it: a hand comes down into the light, palm up, and waits.
      seeWu();
      d.pose('scrub', { act: 'tapc', from: 'seated', to: 'ready' });
      d.frame(3.1);
      await d.wait(2.6);
      await d.hand.come(ENDING.hand, ENDING.handFrom, 0.3, { seconds: 2.6, dark: true, tilt: 0.3 });
      await d.wait(0.8);
      d.say('这只袖子，它认得。', 3.4);
      await d.wait(3.2);
      const palm = () => d.hand.palm();
      const tHand = d.target(palm, { ring: 34 });
      d.hint('碰两下');
      await d.touchTwice(tHand, async (n) => {
        // The filmed tap: the paw lifts and comes down on the palm.
        d.pose('scrub', { act: 'tapc', from: 'lift', to: 'done' });
        await d.wait(0.54);
        d.call(n);
        d.ripple(palm().toArray());
        await d.wait(0.4);
      });
      d.untarget(tHand);
      d.hint('');
      await d.wait(1);
      // The fingers tap back, twice: the first time it is answered. The tune comes in on it.
      for (const n of [1, 2]) {
        d.hand.answer(n);
        d.answer(n);
        d.ripple(palm().toArray());
        await d.wait(0.42);
        d.hand.answer(0);
        await d.wait(0.24);
      }
      d.music('hope', 1);
      d.wind(0.3);
      await d.wait(1.4);
      // It looks up along the arm (the drawn look-up, every third drawing: eight a second).
      d.pose('scrub', { act: 'lookc', from: 'ahead', to: 'up', rate: 1 / 3 });
      d.say('两下。有人回答了。', 3.2);
      await d.wait(2.8);
      // Back from the palm to the two of them in the snow, as the tune rises.
      // (Out of the close view, Wu has come up beside her.)
      d.figure('wu').pos.set(...ENDING.wu);
      d.glowAt('torch', torch());
      d.frame(1.05);
      const seeThem = d.watch(() => d.V(...d.onFigure('wu', [0, 0.95, 0])));
      d.hand.leave();
      await d.wait(0.5);
      d.catHidden(true);
      d.show('lin', 0.9);
      d.show('wu', 1.3);
      d.snow(0, 0.1);
      await d.wait(5);
      d.wind(0.15);
      // She asks; the player has its bell answer her, twice.
      d.speak('明天也一起回家吗？', 'lin', 120, '林林');
      await d.wait(1.8);
      const inArms = () => d.V(...d.onFigure('lin', ENDING.inArms));
      const tAnswer = d.target(inArms, { ring: 32 });
      d.hint('摇两下铃铛，回答她');
      await d.touchTwice(tAnswer, async (n) => {
        d.collar(1);
        d.figure('lin').hold = n;
        d.ripple(inArms().toArray());
        await d.wait(0.5);
      });
      d.untarget(tAnswer);
      d.hint('');
      await d.wait(1.6);
      d.hush();
      d.say('铃响了两声。', 3);
      await d.wait(3.4);
      // The album: the tape has come loose from the first photo, and 以后 gets its picture.
      await d.unseal();
      await d.later();
      d.closeAlbum();
      await d.wait(1);
      // Home: the whole valley again; held down, their light goes up the road.
      seeThem();
      d.holdCamera(true);
      d.hide('lin', 1.8);
      d.hide('wu', 1.8);
      d.glow('beam', false);
      d.wind(0.1);
      await d.wait(2.6);
      d.hint('按住屏幕，一起回家');
      let step = 0;
      await d.holdFor(14, (k, down, dt) => {
        d.glowAt('torch', roadHome(k));
        // The pool of light on the snow goes with them (it lies where the cat is).
        d.place(roadHome(k, 0));
        if (k > 0.03) d.hint('');
        step -= down ? dt : 0;
        if (down && step <= 0) { step = 0.46; d.step('snow'); }
      });
      d.hint('');
      await d.wait(0.5);
      d.glow('torch', false);
      d.sound('lock', 0.45);
      await d.wait(0.9);
      // Their window lights up.
      d.glow('house', true);
      d.glow('halo', true);
      await d.wait(4.6);
      await d.card({ title: '要幸福地生活在一起。' }, { seconds: 4.8 });
    }
  },

  // ------------------------------------------------------------ 以后 · 家
  // After the story, straight on from it (and from the title): their home as
  // it is now, and a day of its own in it. A slip of paper lists the day's
  // five small things, to do in any order and as often as it likes; each
  // gets its paw print. When all five have one, the day goes to dusk and the
  // cat settles on the sofa beside them: good night.
  {
    id: 'house',
    atlas: ['rest'],
    chapter: '以后',
    title: '家',
    line: '现在的样子。陪他们过完这一天。',
    scene: 'house',
    shot: 'living',
    grade: 'day',
    music: 'home',
    stage: 'adult',
    last: true,
    spawn: { at: HD(3.7, -0.1), heading: 0.4 },
    figures: [...SEATED, ...HOUSE_PROPS],
    async script(d) {
      const things = [
        { id: 'h-bowl', text: '吃饭', hint: '', verb: '吃饭', at: ahead(BOWL_AT, -0.2), radius: 0.35, run: useProp('bowl', BOWL_AT, 'eat', 5.2) },
        { id: 'h-water', text: '喝水', hint: '', verb: '喝水', at: ahead(WATER_AT, -0.2), radius: 0.35, run: useProp('water', WATER_AT, 'drink', 5.2) },
        { id: 'h-tray', text: '刨猫砂', hint: '', verb: '刨猫砂', at: ahead(TRAY_AT, -0.2), radius: 0.35, run: useProp('tray', TRAY_AT, 'dig', 7.1) },
        { id: 'h-sofa', text: '上沙发，挨着他踩一踩', hint: '', verb: '跳上沙发', at: SOFA_AT, radius: 0.3, dy: 0.25, run: sofaTime },
        { id: 'h-bed', text: '去卧室的床上躺一会儿', hint: '', verb: '跳上床', at: HD(9.75, -0.15, 0.62), radius: 0.4, dy: 0.3, run: async (dd) => { await rest(5)(dd); dd.purr(false); } }
      ];
      d.today(things.map((t) => [t.id, t.text]));
      d.extra({ id: 'lin', little: 'lin', again: true, verb: '挨着她坐一会儿', at: LIN_SIDE, radius: 0.2, run: sitBy('lin', LIN_AT) });
      d.extra({ id: 'window', little: 'window', again: true, verb: '看看窗外', at: BED_HEAD, radius: 0.3, dy: 0.3, run: lookOut });
      const left = new Set(things.map((t) => t.id));
      // (No longer than this: on a phone the slip of a small doing comes down beside the hint.)
      let hint = '右上角是它今天想做的事，先做哪件都行';
      while (left.size) {
        // What is not done yet leads the way; what is done can be done again whenever it likes.
        const open = things.filter((t) => left.has(t.id)).map((t) => ({ ...t, hint }));
        const id = await d.anyBeat(open);
        left.delete(id);
        d.today(things.map((t) => [t.id, t.text]), things.filter((t) => !left.has(t.id)).map((t) => t.id));
        d.pose(null);
        d.extra({ ...things.find((t) => t.id === id), again: true });
        hint = `今天还有 ${left.size} 件事`;
      }
      // The day is done: dusk, and back to the two of them.
      d.busy(true);
      await d.wait(1.2);
      d.grade('evening', 3);
      d.say('天慢慢黑了。', 3.2);
      await d.wait(3.6);
      await d.beat({ id: 'h-night', hint: '回沙发，到他们身边去', verb: '跳上沙发', at: SOFA_AT, radius: 0.3, dy: 0.25 });
      d.busy(true);
      d.today(null);
      d.pose('knead');
      await d.wait(3);
      d.pose('rest');
      d.purr(true);
      await d.wait(5 + LIE);
      await d.card({ title: '晚安。', line: '明天也一起回家。' }, { seconds: 5.5 });
      d.purr(false);
    }
  }
];

// Who answers when the player has the cat call out (the meow button), by act:
// `sister` answers with a small meow and looks over; a `figure` gives a little
// nod and a word; `wind` tears the meow away; `ride` lets it call from the
// basket all the way home, though the story is playing. With nothing listed
// nobody answers; in the fourth act that is the point: after she has gone, he
// does not look up.
export const CALLS = {
  cage: {},
  visit: { figure: 'lin', word: '嗯？' },
  apart: {},
  search: { wind: true },
  house: { figure: 'lin', word: '嗯？' }
};

// A person tapped stands for these beats and extras: tapping her takes the
// cat to whichever of them is open now. Things are found by where they are.
export const TAPS = {
  // (At the day's end either of them stands for the way back to the sofa; before it, Lin is her own to sit by.)
  lin: ['h-night', 'lin'],
  wu: ['sofa', 'h-sofa', 'h-night'],
  bowl: ['h-bowl'],
  water: ['h-water'],
  tray: ['h-tray']
};

// The cat's own small doings, beside the story: each is noted once, with a
// paw print, when it first happens (game.js foundLittle), and the menu keeps
// the list. `act`: the chapter it can first be done in.
export const LITTLE = [
  { id: 'purr', act: 'grow', text: '被摸得打起了呼噜' },
  { id: 'sun', act: 'grow', text: '在地毯的太阳里睡了一会儿' },
  { id: 'shadow', act: 'grow', text: '挨着墙上她的影子坐了一会儿' },
  { id: 'called', act: 'visit', text: '叫了一声，林林应了' },
  { id: 'lin', act: 'visit', text: '挨着林林坐了一会儿' },
  { id: 'sofa', act: 'visit', text: '跳上沙发，挨着他踩了踩' },
  { id: 'durian', act: 'visit', text: '闻了闻榴莲，不喜欢' },
  { id: 'window', act: 'visit', text: '在床头看了一会儿窗外' }
];

// A word of help the first time there is something new to try, shown once
// ever. `acts`: the chapters it may come up in; `who`: only while this person
// is in the room; `touch`: the wording for a finger; `nudge`: the id of a
// button that beats with it.
export const TIPS = [
  { id: 'pet', acts: ['grow', 'visit', 'house'], text: '按住鼠标，在小猫身上来回划：摸摸它', touch: '手指在小猫身上来回划：摸摸它' },
  { id: 'people', acts: ['visit', 'house'], who: 'lin', text: '林林和吴，也可以点' },
  { id: 'meow', acts: ['visit', 'house'], who: 'lin', text: '右下角的圆钮：叫他们一声', nudge: 'meow' }
];

// What the paws walk on, for the sound of each step: boxes in the scene
// (first match wins), else the scene's ground. Measured like the beats.
export const SURFACES = {
  house: {
    ground: 'wood',
    regions: [
      { kind: 'soft', hd: { d: [9.0, 11.8], r: [-1.6, 0.9], y: [0.5, 1.0] } }, // the bed
      { kind: 'soft', hd: { d: [2.6, 5.2], r: [-2.5, -1.3], y: [0.35, 0.9] } }, // the sofa
      { kind: 'rug', hd: { d: [3.9, 5.4], r: [-0.6, 0.75], y: [-0.1, 0.2] } } // the round rug
    ]
  },
  pages: { ground: 'cloth', regions: [{ kind: 'snow', min: [21, -1, -2], max: [40, 1, 2] }] },
  cage: { ground: 'rug' },
  cattery: {
    ground: 'bench',
    regions: [
      { kind: 'soft', min: [-2.0, 1.95, -3.1], max: [-1.0, 2.6, -2.2] }, // the sister's nest
      { kind: 'cloth', min: [-2.0, 1.7, -2.3], max: [0.6, 2.2, -1.55] } // the blanket over the bench
    ]
  },
  room: {
    ground: 'wood',
    regions: [
      { kind: 'soft', min: [0.6, 0.2, -4.6], max: [3.5, 1.0, -2.3] }, // the bed
      { kind: 'soft', min: [-2.4, 0.3, -3.7], max: [-1.1, 0.9, -2.5] }, // the armchair
      { kind: 'soft', min: [-0.7, 0.35, -4.75], max: [-0.05, 0.6, -4.15] }, // the footstool
      { kind: 'soft', min: [-3.4, 0.35, -1.1], max: [-1.9, 1.0, 0.7] }, // the sofa
      { kind: 'rug', min: [-2.25, -0.1, -3.8], max: [1.55, 0.2, -1.65] }, // the big rug
      { kind: 'rug', min: [1.2, -0.1, 1.1], max: [2.45, 0.3, 2.6] } // the round rug under his desk
    ]
  },
  road: { ground: 'snow' }
};
