// Ember Coast Kart Grand Prix — static data: tracks, racers, items, relics, upgrades.
// Every name, colour and layout here is original to this game.

export const GAME_TITLE = 'Ember Coast Kart Grand Prix';
export const SEGMENT_LENGTH = 10; // metres per road segment
export const ROAD_HALF_WIDTH = 1; // lateral units; |x| > 1 is off-road
export const RACER_COUNT = 8;

// A track is a list of sections: [segments, curve, hill] where curve is the
// signed bend strength and hill the total rise in metres over the section.
// Shortcut sections are flagged in `shortcuts` by section index: a dirt cut
// on the inside of that bend where the off-road slowdown barely applies.
export const TRACKS = [
  {
    id: 'ember-coast', name: 'Ember Coast', tagline: 'Sunset surf road, palm slaloms',
    laps: 3, difficulty: 1, sprite: 'palm', shortcutSide: -1,
    sky: ['#2b1055', '#7597de', '#ff9a5a'], sun: '#ffd98a', far: '#5b3a7a', near: '#3c2a5e',
    groundA: '#e8b06a', groundB: '#dda257', roadA: '#4a4a55', roadB: '#454550',
    rumbleA: '#f4f1ea', rumbleB: '#d64541', lane: '#ffe9b0',
    sections: [[26,0,0],[30,2,6],[24,-3,10],[34,0,-8],[28,4,4],[22,-2,-6],[36,3,12],[24,0,-10],[30,-4,0],[26,2,-4],[20,0,0]],
    shortcuts: [4, 8],
  },
  {
    id: 'verdant-hollow', name: 'Verdant Hollow', tagline: 'Forest switchbacks and fern tunnels',
    laps: 3, difficulty: 2, sprite: 'pine', shortcutSide: 1,
    sky: ['#0d3b2e', '#2e7d5b', '#bfe8a8'], sun: '#fff3b0', far: '#1d5c43', near: '#123d2c',
    groundA: '#3f9e4d', groundB: '#379145', roadA: '#5a5148', roadB: '#544c43',
    rumbleA: '#f7f3e3', rumbleB: '#2e7d5b', lane: '#fff7cc',
    sections: [[22,0,4],[26,-4,8],[20,5,-6],[30,-2,12],[24,6,0],[28,-6,-10],[22,3,8],[34,-3,-4],[20,5,6],[26,0,-8],[18,0,0]],
    shortcuts: [4, 7],
  },
  {
    id: 'neon-harbor', name: 'Neon Harbor', tagline: 'Midnight docks under electric signs',
    laps: 3, difficulty: 3, sprite: 'lamp', shortcutSide: -1,
    sky: ['#050816', '#14224d', '#3a1c71'], sun: '#f4f6ff', far: '#101a3d', near: '#0a1128',
    groundA: '#1c2742', groundB: '#182238', roadA: '#2b3040', roadB: '#272c3a',
    rumbleA: '#37e0d4', rumbleB: '#ff4fa3', lane: '#9be8ff',
    sections: [[24,0,0],[30,3,2],[22,-5,0],[32,2,-2],[26,-4,4],[24,6,0],[30,-3,-4],[22,4,2],[34,-2,0],[20,0,0]],
    shortcuts: [3, 6],
  },
  {
    id: 'frostbite-pass', name: 'Frostbite Pass', tagline: 'Icy ledges, drifting is survival',
    laps: 3, difficulty: 3, sprite: 'snowpine', shortcutSide: 1,
    sky: ['#7fb2e0', '#cfe8ff', '#ffffff'], sun: '#ffffff', far: '#9db9d9', near: '#6f93bd',
    groundA: '#eef6ff', groundB: '#e2eefb', roadA: '#7d8aa0', roadB: '#76849a',
    rumbleA: '#ffffff', rumbleB: '#3a7bd5', lane: '#ffffff',
    sections: [[20,0,10],[28,4,14],[22,-5,-8],[30,2,16],[24,-6,-12],[26,5,6],[22,-3,-14],[32,3,8],[20,0,-6],[18,0,0]],
    shortcuts: [4, 7],
  },
  {
    id: 'canyon-mirage', name: 'Canyon Mirage', tagline: 'Red-rock chicanes and dust devils',
    laps: 3, difficulty: 4, sprite: 'cactus', shortcutSide: -1,
    sky: ['#3d1d5e', '#c94f4f', '#ffb35c'], sun: '#ffe3a3', far: '#8a3b3b', near: '#5e2a33',
    groundA: '#d98a4b', groundB: '#cf7f40', roadA: '#6b4a3a', roadB: '#634437',
    rumbleA: '#ffe8c9', rumbleB: '#b03a2e', lane: '#ffd98a',
    sections: [[22,0,-4],[24,6,8],[18,-7,0],[28,4,-10],[20,-6,12],[30,7,-6],[22,-4,4],[26,5,-12],[24,-3,6],[18,0,0]],
    shortcuts: [3, 6],
  },
  {
    id: 'magma-foundry', name: 'Magma Foundry', tagline: 'The boss circuit over cooling lava',
    laps: 3, difficulty: 5, sprite: 'foundry', shortcutSide: 1,
    sky: ['#12060a', '#4a0e14', '#a8321f'], sun: '#ffb35c', far: '#33101a', near: '#1d0a10',
    groundA: '#3a2320', groundB: '#33201d', roadA: '#3d3d46', roadB: '#383842',
    rumbleA: '#ffb35c', rumbleB: '#d64541', lane: '#ffd98a',
    sections: [[24,0,6],[26,-5,10],[20,7,-6],[30,-4,14],[22,6,-12],[28,-7,4],[24,5,10],[30,-5,-10],[22,3,0],[18,0,-2]],
    shortcuts: [4, 7],
  },
];

// Grid order is shuffled per race; Vex is the boss rival of the cup final.
export const RACERS = [
  { name: 'You', color: '#ffcf3f', helmet: '#e23b3b', skill: 1.0, aggression: 0.5 },
  { name: 'Captain Vex', color: '#7a2fd0', helmet: '#1b1b26', skill: 1.045, aggression: 0.95, boss: true },
  { name: 'Mira Sol', color: '#ff6b9d', helmet: '#ffffff', skill: 0.995, aggression: 0.6 },
  { name: 'Bram Flint', color: '#3fa7d6', helmet: '#ffd23f', skill: 0.985, aggression: 0.7 },
  { name: 'Yuki Fern', color: '#59c135', helmet: '#ff8c42', skill: 0.975, aggression: 0.45 },
  { name: 'Odo Marlin', color: '#ff8c42', helmet: '#2b50aa', skill: 0.965, aggression: 0.55 },
  { name: 'Pia Quill', color: '#f4f1ea', helmet: '#7a2fd0', skill: 0.955, aggression: 0.4 },
  { name: 'Rex Harbor', color: '#2ec4b6', helmet: '#e23b3b', skill: 0.945, aggression: 0.65 },
];

// Item roulette weights by race position band: leaders get defence,
// the back of the field gets comebacks. `power` is for the HUD card.
export const ITEMS = [
  { id: 'boost', name: 'Ember Boost', icon: '🔥', color: '#ff7b2f', blurb: 'Instant turbo burst', front: 3, mid: 4, back: 3 },
  { id: 'shield', name: 'Tide Shield', icon: '🫧', color: '#37b6e0', blurb: 'Blocks one hit, keeps speed', front: 5, mid: 3, back: 1 },
  { id: 'comet', name: 'Comet Shell', icon: '☄️', color: '#ffd23f', blurb: 'Homes to the kart ahead: spin!', front: 1, mid: 4, back: 4 },
  { id: 'peel', name: 'Peel Trap', icon: '🍌', color: '#ffe14d', blurb: 'Drop a slippery trap behind', front: 4, mid: 3, back: 1 },
  { id: 'magnet', name: 'Coin Magnet', icon: '🧲', color: '#e23b3b', blurb: 'Pulls nearby coins to you', front: 2, mid: 3, back: 2 },
  { id: 'surge', name: 'Starlight Surge', icon: '⭐', color: '#fff3b0', blurb: 'Invincible + fast for 6 seconds', front: 0, mid: 1, back: 5 },
];

// Draft one relic between Grand Prix races; effects stack for the cup.
export const RELICS = [
  { id: 'drift-crown', name: 'Drift Crown', icon: '👑', blurb: 'Drift boost charges 60% faster' },
  { id: 'tide-charm', name: 'Tide Charm', icon: '🌊', blurb: 'Start every race shielded' },
  { id: 'coin-compass', name: 'Coin Compass', icon: '🧭', blurb: 'Coins fly to you from farther' },
  { id: 'ember-heart', name: 'Ember Heart', icon: '❤️‍🔥', blurb: 'All boosts last 50% longer' },
  { id: 'gravel-boots', name: 'Gravel Boots', icon: '🥾', blurb: 'Off-road and shortcuts barely slow you' },
  { id: 'lucky-gear', name: 'Lucky Gear', icon: '⚙️', blurb: 'Item roulette favours comebacks' },
  { id: 'rocket-soles', name: 'Rocket Soles', icon: '🚀', blurb: 'Launch boost window is twice as wide' },
  { id: 'anchor-grip', name: 'Anchor Grip', icon: '⚓', blurb: 'Bumps and spins cost half the speed' },
  { id: 'golden-wrench', name: 'Golden Wrench', icon: '🔧', blurb: 'Earn double coins from every race' },
];

export const UPGRADES = [
  { id: 'engine', name: 'Engine', icon: '🏎️', blurb: '+2.2% top speed per level', costs: [30, 60, 110, 180, 280] },
  { id: 'tires', name: 'Tires', icon: '🛞', blurb: '+7% steering & drift grip per level', costs: [25, 50, 95, 160, 250] },
  { id: 'luck', name: 'Item Luck', icon: '🍀', blurb: 'Better roulette odds per level', costs: [25, 55, 100, 170, 260] },
];

export const CUP_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
export const SAVE_KEY = 'ember-coast-kart-save-v1';

export function defaultSave() {
  return { coins: 40, upgrades: { engine: 0, tires: 0, luck: 0 }, cupsWon: 0, races: 0, bestLap: {}, endlessBest: 0 };
}
