// All tuning numbers and content. Pure data, no logic.

export const LETTERS = ['B', 'I', 'N', 'G', 'O'];
export const PER_COL = 7; // numbers per letter: B 1-7, I 8-14, N 15-21, G 22-28, O 29-35
export const NUMBERS = PER_COL * 5;
export const CENTER = 12;

export const RULES = {
  seats: 100,
  belt: 5, // a ball is live until this many newer balls have been called
  power: [0, 3, 8, 14, 21, 29, 38, 48], // slabs poured by a bingo of N lines
  cap: 4, // most slabs one card takes from one bingo; the rest goes to the next target
  head: 4, // cells already marked when the match starts
  load: 3, // most slabs that land at once
  rest: 2.2, // seconds between two loads landing on one card
  fuse: 5, // seconds slabs wait in the inbox
  jam: 0.8, // seconds a wrong mark locks your marker
  streakStep: 8, streakMax: 4, // +1 slab per 8 marks in a row, up to +4
  missCost: 5,
  koStep: 2, koMax: 4, // +1 slab per 2 KOs, up to +4
  charge: 6, // hammer charge for one swing: a mark gives 1, a quick mark 2
  hammers: 3, // most hammers you can hold; a KO gives one
  koWindow: 30, // seconds a hit counts for the KO
  goldChance: 0.05,
  bombChance: 0.06,
  hold: 1.5, // seconds of silence when a round starts
  breakTime: 12, // seconds to pick contraband
};

// A round runs until `until` cards are left. every = seconds between calls.
// ceil = [first drop, seconds between drops, slabs, seconds until a drop gets one slab bigger]
export const ROUNDS = [
  { name: 'INTAKE', until: 50, every: 1.25, ceil: [20, 9, 1, 14] },
  { name: 'LOCKDOWN', until: 25, every: 1.05, ceil: [8, 7, 2, 14] },
  { name: 'CRUSH', until: 10, every: 0.92, ceil: [7, 7, 2, 10] },
  { name: 'THE PIT', until: 1, every: 0.82, ceil: [7, 6, 2, 8] },
];
export const DUEL_EVERY = 0.7; // the last two cards

// You wake up on the deepest level and climb. Higher levels: better rivals, less help.
// skill = [low, high] of the crowd, pros = how many rivals play near perfectly. bolts = bolts to cut before its door opens.
// heavy = the ceiling grows this much sooner.
// hint = seconds before a number you missed starts to glow (0 = never).
export const LEVELS = [
  { id: 'cells', floor: -5, name: 'THE CELLS', bolts: 0, skill: [0.0, 0.45], pros: 4, hint: 1.6, boss: 'Ethel Unleaded', light: '#e8a33a', wall: '#4a463f', blurb: 'You woke up here. So did they.' },
  { id: 'morgue', floor: -4, name: 'THE MORGUE', bolts: 60, skill: [0.1, 0.55], pros: 5, hint: 2.6, heavy: 0.9, boss: 'Cold Harold', light: '#8fc3cf', wall: '#3b4347', blurb: 'Quiet crowd. Cold chairs.' },
  { id: 'boiler', floor: -3, name: 'THE BOILER ROOM', bolts: 160, skill: [0.2, 0.68], pros: 9, hint: 0, heavy: 0.8, boss: 'Hot Flash Hilda', light: '#f0642c', wall: '#46382f', blurb: 'Twice the bombs. Do not touch the pipes.', bombs: 2 },
  { id: 'laundry', floor: -2, name: 'THE LAUNDRY', bolts: 320, skill: [0.32, 0.8], pros: 14, hint: 0, heavy: 0.65, boss: 'The Matriarch', light: '#c9d46a', wall: '#42453d', blurb: 'They have done this for years.' },
  { id: 'carpark', floor: -1, name: 'THE CAR PARK', bolts: 550, skill: [0.45, 0.92], pros: 22, hint: 0, heavy: 0.6, boss: 'The Warden', light: '#e6e0d2', wall: '#45433e', blurb: 'You can hear traffic. Win here and you are out.' },
];

// Bolts cut for a finish: [best place that counts, bolts]. Every KO cuts one more.
export const BOLTS = [[1, 60], [3, 35], [10, 22], [25, 12], [50, 6], [100, 2]];

// How far the side walls have moved in, per round, in stage pixels.
export const WALLS_IN = [0, 26, 54, 88];

// Contraband. Every id is a rule in logic.js.
export const PERKS = {
  corners: { name: 'CORNER MEN', icon: 'corner-explosion', text: 'The four corners count as a line.' },
  stamp: { name: 'POSTAGE STAMP', icon: 'post-stamp', text: 'The 2x2 block in any corner counts as a line.' },
  loophole: { name: 'LOOPHOLE', icon: 'hole', text: 'You get a second free space. Slabs can never land on it.' },
  knuckles: { name: 'BRASS KNUCKLES', icon: 'brass-knuckles', text: 'Every bingo pours 2 more slabs.' },
  marker: { name: 'PERMANENT MARKER', icon: 'quill-ink', text: '2 cells stay marked after every bingo.' },
  jackhammer: { name: 'JACKHAMMER', icon: 'drill', text: 'Your hammer also breaks the slabs next to the one you hit.' },
  scaffold: { name: 'SCAFFOLDING', icon: 'i-beam', text: 'Slabs wait 4 more seconds in your inbox.' },
  rebar: { name: 'REBAR', icon: 'barbed-wire', text: 'When a rival’s slabs land on you, 2 go back.' },
  robber: { name: 'GRAVE ROBBER', icon: 'graveyard', text: 'Every KO also smashes 5 slabs on your card.' },
  sevens: { name: 'LUCKY SEVENS', icon: 'card-7-spades', text: 'Balls ending in 7 can mark any open cell.' },
  inside: { name: 'INSIDE MAN', icon: 'spy', text: 'Half of the balls you miss get marked anyway.' },
  dip: { name: 'DOUBLE DIP', icon: 'ink-swirl', text: 'Every 5th mark also marks a random open cell.' },
  belt: { name: 'LONG BELT', icon: 'gears', text: 'Balls stay on your belt for 2 more calls.' },
  salts: { name: 'SMELLING SALTS', icon: 'bottle-vapors', text: 'Marks count double for your streak.' },
  allin: { name: 'ALL IN', icon: 'poker-hand', text: 'Triples and bigger pour 50% more slabs.' },
  rites: { name: 'LAST RITES', icon: 'tombstone', text: 'The first time you would be entombed, every slab on your card breaks instead.' },
  bombsquad: { name: 'BOMB SQUAD', icon: 'dynamite', text: 'Bombs you click pour 3 slabs on a rival.' },
  shrapnel: { name: 'SHRAPNEL', icon: 'cluster-bomb', text: 'Every bingo also hits 3 random rivals with 1 slab.' },
  hardhat: { name: 'HARD HAT', icon: 'mining-helmet', text: 'Blocks 1 slab of every load that lands on you.' },
  tooth: { name: 'GOLD TOOTH', icon: 'tooth', text: 'Gold balls can mark 3 cells.' },
};

export const AIMS = {
  random: { name: 'RANDOM', text: 'Anyone still breathing.' },
  weakest: { name: 'WEAKEST', text: 'The cards with the fewest lines left. Best for KOs.' },
  payback: { name: 'PAYBACK', text: 'Whoever is pouring slabs on you.' },
  leader: { name: 'TOP KILLER', text: 'The rivals with the most KOs.' },
};

// Markers: the ink you mark with. need = [stat, amount] to unlock; see save.js for the stats.
export const MARKERS = [
  { id: 'oxblood', name: 'OXBLOOD', shape: 'blot', ink: '#8e1f1a' },
  { id: 'hazard', name: 'HAZARD', shape: 'x', ink: '#c99400', need: ['games', 3], how: 'Play 3 games' },
  { id: 'biro', name: 'STOLEN BIRO', shape: 'scribble', ink: '#23407e', need: ['bingos', 40], how: 'Call 40 bingos' },
  { id: 'boot', name: 'BOOT PRINT', shape: 'boot-prints', ink: '#3a332b', need: ['kos', 15], how: 'Entomb 15 rivals' },
  { id: 'mint', name: 'DENTURE MINT', shape: 'ring', ink: '#2d7a5c', need: ['top10', 1], how: 'Reach the final 10' },
  { id: 'lipstick', name: 'LAST KISS', shape: 'lips', ink: '#b0264f', need: ['triples', 5], how: 'Call 5 triples or bigger' },
  { id: 'cat', name: 'CAT', shape: 'paw-print', ink: '#5b3f8c', need: ['bestStreak', 40], how: 'Mark 40 in a row' },
  { id: 'key', name: 'THE KEY', shape: 'key', ink: '#9a6a00', need: ['escapes', 1], how: 'Get out' },
];

export const FIRST = ['Agnes', 'Albert', 'Arthur', 'Barb', 'Beryl', 'Bernard', 'Bettie', 'Blanche', 'Brenda', 'Cecil', 'Clive', 'Constance', 'Cyril', 'Dennis', 'Dolores', 'Doreen', 'Doris', 'Dot', 'Edith', 'Edna', 'Elsie', 'Ernie', 'Eunice', 'Fern', 'Flo', 'Frank', 'Gene', 'George', 'Gertie', 'Gladys', 'Gloria', 'Gus', 'Hank', 'Hazel', 'Herb', 'Ida', 'Irene', 'Irma', 'Iris', 'Ivan', 'Jean', 'Joyce', 'Judith', 'June', 'Ken', 'Lenny', 'Lou', 'Mabel', 'Marge', 'Marv', 'Maude', 'Maureen', 'Mavis', 'Merle', 'Mildred', 'Mitzi', 'Mort', 'Muriel', 'Myrtle', 'Nora', 'Olga', 'Opal', 'Otto', 'Pam', 'Patsy', 'Pearl', 'Peg', 'Phyllis', 'Ralph', 'Reg', 'Rita', 'Ron', 'Rosemary', 'Roy', 'Ruth', 'Shirl', 'Sid', 'Stan', 'Sylvia', 'Ted', 'Thelma', 'Trudy', 'Vera', 'Vern', 'Vince', 'Viv', 'Wally', 'Wanda', 'Wilma', 'Winnie', 'Yvonne', 'Zelda'];
export const NICK = ['Bad Hip', 'Bone Saw', 'Brick', 'Bunion', 'Cement', 'Chain Smoke', 'Cold Tea', 'Crowbar', 'Dead Eye', 'Denture', 'Dirty', 'Fast Hands', 'Fingers', 'Gravel', 'Grudge', 'Hammer', 'Hacksaw', 'Iron Lung', 'Knuckles', 'Last Call', 'Loose Cannon', 'Mad Dog', 'Mean', 'No Mercy', 'No Refunds', 'One Eye', 'Parole', 'Pickaxe', 'Prune', 'Rat Trap', 'Razor', 'Rusty', 'Sawdust', 'Shanks', 'Six Fingers', 'Slab', 'Sour', 'Tax Fraud', 'The Vice', 'Tombstone', 'Two Canes', 'Warden'];

// Icons the interface uses besides the contraband (tools/import_icons.mjs reads names from the code).
export const UI_ICONS = ['flat-hammer', 'rolling-bomb', 'cog'];
