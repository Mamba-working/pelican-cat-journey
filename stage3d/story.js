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
// the paws (cat standing heights of 0.252 m, measured on the drawings).
const ACROSS = Math.atan2(-0.8, 0.6);
// The tray is just inside the bedroom, off the way in, seen through the door.
// (TRAY_AT is where the cat stands beside the tray: the clip walks it in and out again.)
const BOWL_AT = HD(3.4, 0.55), WATER_AT = HD(4.0, 0.55), TRAY_AT = HD(8.9, -0.55);
const ahead = ([x, y, z], k) => [x + 0.8 * k, y, z - 0.6 * k];
const SOFA = { cols: 6, rows: 4, n: 24, fps: 8 };
// Using a bowl or the tray (the tap takes the cat to the spot behind it). The things take up floor (block), so the cat
// walks round them, never through: it comes to a spot just behind, turns to
// face across the view, and only then goes the last steps straight up to
// the bowl, or hops over the tray's rim into it. The standing prop goes while
// the drawing with its own plays, and comes back; the cat steps (or hops)
// back out before the thing takes its floor again.
const useProp = (prop, at, kind, seconds, { hop = false, back = 0.2 } = {}) => async (d) => {
  const from = ahead(at, -back);
  await d.walk(from, { radius: 0.03 });
  d.face(ACROSS);
  await d.wait(0.35);
  d.unblock(prop, true);
  if (hop) await d.leap(at);
  else await d.walk(at, { radius: 0.02 });
  d.face(ACROSS);
  await d.wait(0.2);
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
    // Three depths of snow: a fine dust over the valley, the flakes the cat
    // walks through, a few big soft ones close to the lens.
    snow: {
      far: { box: [[-40, 2.5, -48], [46, 24, -16]], count: [5000, 7000], size: 0.035, fall: 0.8, wind: 0.7, opacity: 0.55, flutter: 0.2, color: [0.72, 0.78, 0.92] },
      mid: { box: [[-9, 3.2, -17], [13, 10, -2]], count: [2400, 3600], size: 0.028, opacity: 0.9 },
      near: { box: [[-4.5, 3.6, -5.4], [4.5, 7.6, -1.4]], count: [70, 100], size: 0.03, fall: 1.2, wind: 1.2, opacity: 0.55 }
    },
    // Night on the road. sky / horizon / ground darken the painting; the
    // skyline is where the sky ends, [azimuth, elevation] in degrees from the
    // painter's place, measured on the painting (30: the willow and the
    // house, no sky). haze covers the sky, fog the distance along the
    // skyline, a gust drives sheets of snow; cover is the snow lying on the
    // ground (more of it toward Beijing). road and pool are light on all that
    // (up to 2x), and the pools add a little warmth of their own.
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
    prints: { count: 120, size: 0.065, life: 20 },
    // Wide enough to see the rings and the road ahead.
    zoomMin: 0.8,
    // A little larger than life, so it reads in the storm on a phone.
    catSize: 1.45,
    catSnow: 0.12,
    glows: [
      // On the window of the house at the end of the road.
      { id: 'house', at: [24.0, 11.3, -39.7], color: 'rgba(255,214,150,0.95)', size: 0.1, strength: 0.9, flicker: 0.1 },
      { id: 'halo', at: [24.0, 11.3, -39.7], color: 'rgba(255,186,120,0.6)', size: 0.3, strength: 0.45, flicker: 0.04 },
      { id: 'warm', follow: 'cat', color: 'rgba(255,214,160,0.6)', size: 0.24, strength: 0.28 },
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
  },
  // ------------------------------------------------------------ 家（小样）
  // The 3D home: free to wander from the living room into the bedroom; Wu on
  // the sofa, Lin on the rug; the bowl, the water and the tray to use as often as it likes.
  {
    id: 'house',
    chapter: '小样',
    title: '家',
    line: '客厅和卧室是连着的，到处走走看看。',
    scene: 'house',
    shot: 'living',
    grade: 'day',
    music: 'bach',
    stage: 'adult',
    spawn: { at: HD(3.7, -0.1), heading: 0.4 },
    figures: [
      { id: 'wu', src: 'people/wu-sofa.webp', frames: SOFA, at: HD(4.3, -1.8, 0.46), height: 0.78, anchor: [0.5168, 0.967], shadow: 0.45 },
      { id: 'lin', src: 'people/lin-sofa.webp', frames: SOFA, at: HD(4.6, 0.05), height: 0.78, anchor: [0.5321, 0.9662], shadow: 0.5, block: { r: 0.22, h: 0.8 } },
      // The bowl as the eating clip draws it (its first frame), where that clip puts it.
      { id: 'bowl', src: 'people/prop-bowl-v.webp', at: ahead(BOWL_AT, 0.216), height: 0.0913, anchor: [0.5, 0.995], shadow: 0.18, block: { r: 0.085, h: 0.1 } },
      // The water bowl as the drinking clip draws it (its first frame), where that clip puts it.
      { id: 'water', src: 'people/prop-water-v.webp', at: ahead(WATER_AT, 0.1858), height: 0.0955, anchor: [0.5, 0.995], shadow: 0.18, block: { r: 0.093, h: 0.1 } },
      // The tray as the litter clip draws it (its first frame), where that clip puts it.
      { id: 'tray', src: 'people/prop-tray-v.webp', at: ahead(TRAY_AT, 0.2434), height: 0.1304, anchor: [0.5, 0.995], shadow: 0.42, block: { r: 0.192, h: 0.15 } }
    ],
    enter(d) { d.hint('点猫碗、水碗、猫砂盆、沙发，或者走进卧室'); },
    beats: [],
    extras: [
      { id: 'h-bowl', again: true, hint: '猫碗里有猫粮', verb: '吃饭', at: ahead(BOWL_AT, -0.2), radius: 0.35, run: useProp('bowl', BOWL_AT, 'eat', 5.2) },
      { id: 'h-water', again: true, hint: '水碗里有水', verb: '喝水', at: ahead(WATER_AT, -0.2), radius: 0.35, run: useProp('water', WATER_AT, 'drink', 5.2) },
      { id: 'h-tray', again: true, hint: '猫砂盆', verb: '刨猫砂', at: ahead(TRAY_AT, -0.2), radius: 0.35, run: useProp('tray', TRAY_AT, 'dig', 7.1) },
      {
        id: 'h-sofa', again: true, hint: '他坐在沙发上', verb: '跳上沙发', at: HD(3.7, -1.62, 0.46), radius: 0.3, dy: 0.25,
        async run(d) {
          d.pose('knead');
          await d.wait(3.5);
          d.pose('rest');
          d.purr(true);
          await d.wait(5);
        }
      },
      { id: 'h-bed', again: true, hint: '卧室的床', verb: '跳上床', at: HD(9.75, -0.15, 0.62), radius: 0.4, dy: 0.3, run: rest(6) }
    ]
  }
];

// Who answers when the player has the cat call out (the meow button), by act:
// `sister` answers with a small meow and looks over; a `figure` gives a little
// nod and a word; `wind` tears the meow away; `ride` lets it call from the
// basket all the way home, though the story is playing. With nothing listed
// nobody answers; in the fourth act that is the point: after she has gone, he
// does not look up.
export const CALLS = {
  cattery: { sister: true },
  together: { figure: 'lin', word: '嗯？' },
  apart: {},
  journey: { wind: true },
  home: { ride: true }
};

// A person tapped stands for these beats and extras: tapping her takes the
// cat to whichever of them is open now. Things are found by where they are.
export const TAPS = {
  sister: ['paw', 'goodbye'],
  hand: ['hand'],
  lin: ['arrive', 'lin', 'unanswered', 'door', 'h-sofa'],
  wu: ['desk', 'bed', 'h-sofa'],
  box: ['computer'],
  bowl: ['h-bowl'],
  water: ['h-water'],
  tray: ['h-tray']
};

// What the paws walk on, for the sound of each step: boxes in the scene
// (first match wins), else the scene's ground. Measured like the beats.
export const SURFACES = {
  house: { ground: 'wood' },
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
