// All tuning numbers and content. Pure data, no logic.

export const LETTERS = ['B', 'I', 'N', 'G', 'O'];
export const PER_COL = 7; // numbers per letter: B 1-7, I 8-14, N 15-21, G 22-28, O 29-35
export const NUMBERS = PER_COL * 5;
export const CENTER = 12;

export const RULES = {
  seats: 100,
  table: 7, // cards at one table: you see and hit only these, and an empty chair is filled from the other tables
  rack: 5, // balls in front of you
  plays: 3, // balls you may play per turn
  respins: 2, // re-spins at the start; one more every round
  power: [0, 4, 11, 20, 32, 46, 62], // slabs poured by a bingo of N lines
  shield: 2, // slabs one point of a bingo blocks when you cover
  koWindow: 2, // turns a hit still counts for the KO
  koMax: 6, // every KO adds a slab to your bingos, up to this many
  head: 4, // cells already marked when the match starts
  medic: 4, // slabs chipped off every card between rounds
};
// What is in everyone's cage besides one ball of every number.
export const CAGE = { gold: 1, bomb: 1 };

// A round runs until `until` cards are left. cap = [most slabs over one card at a time, one more every N turns]
// ceil = [turns between drops, slabs in the first drop, one more slab every N drops]
export const ROUNDS = [
  { name: 'INTAKE', until: 50, cap: [5, 0], ceil: [2, 4, 1] },
  { name: 'LOCKDOWN', until: 25, cap: [7, 0], ceil: [2, 5, 1] },
  { name: 'CRUSH', until: 10, cap: [9, 0], ceil: [2, 6, 1] },
  { name: 'THE PIT', until: 1, cap: [11, 1], ceil: [1, 6, 1] },
];

// You wake up on the deepest level and climb. Higher levels: better rivals, less help.
// skill = [low, high] of the crowd, pros = how many rivals play near perfectly. bolts = bolts to cut before its door opens.
// heavy = more slabs in every ceiling drop.
export const LEVELS = [
  { id: 'cells', floor: -5, name: 'THE CELLS', bolts: 0, skill: [0.0, 0.35], pros: 2, boss: 'Ethel Unleaded', light: '#e8a33a', wall: '#4a463f', blurb: 'You woke up here. So did they.' },
  { id: 'morgue', floor: -4, name: 'THE MORGUE', bolts: 60, skill: [0.1, 0.55], pros: 5, heavy: 0, boss: 'Cold Harold', light: '#8fc3cf', wall: '#3b4347', blurb: 'Quiet crowd. Cold chairs.' },
  { id: 'boiler', floor: -3, name: 'THE BOILER ROOM', bolts: 160, skill: [0.2, 0.68], pros: 9, heavy: 1, boss: 'Hot Flash Hilda', light: '#f0642c', wall: '#46382f', blurb: 'Do not touch the pipes.' },
  { id: 'laundry', floor: -2, name: 'THE LAUNDRY', bolts: 320, skill: [0.32, 0.8], pros: 14, heavy: 1, boss: 'The Matriarch', light: '#c9d46a', wall: '#42453d', blurb: 'They have done this for years.' },
  { id: 'carpark', floor: -1, name: 'THE CAR PARK', bolts: 550, skill: [0.42, 0.85], pros: 16, heavy: 1, boss: 'The Warden', light: '#e6e0d2', wall: '#45433e', blurb: 'You can hear traffic. Win here and you are out.' },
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
  jackhammer: { name: 'JACKHAMMER', icon: 'drill', text: 'A ball that breaks a slab also breaks the slabs next to it.' },
  scaffold: { name: 'SCAFFOLDING', icon: 'i-beam', text: 'Slabs hang over your card for 1 more turn before they drop.' },
  rebar: { name: 'REBAR', icon: 'barbed-wire', text: 'When a rival’s slabs land on you, 2 go back.' },
  robber: { name: 'GRAVE ROBBER', icon: 'graveyard', text: 'Every KO also smashes 5 slabs on your card.' },
  sevens: { name: 'LUCKY SEVENS', icon: 'card-7-spades', text: 'Balls ending in 7 can go in any column.' },
  inside: { name: 'INSIDE MAN', icon: 'spy', text: 'You get a re-spin every 3rd turn.' },
  dip: { name: 'DOUBLE DIP', icon: 'ink-swirl', text: 'Every 4th ball you play also marks a random open cell.' },
  belt: { name: 'DEEP POCKETS', icon: 'gears', text: 'Your rack holds 1 more ball.' },
  salts: { name: 'SMELLING SALTS', icon: 'bottle-vapors', text: 'Every 3rd turn you may play 1 more ball.' },
  allin: { name: 'ALL IN', icon: 'poker-hand', text: 'Triples and bigger pour 50% more slabs.' },
  rites: { name: 'LAST RITES', icon: 'tombstone', text: 'The first time you would be entombed, every slab on your card breaks instead.' },
  bombsquad: { name: 'BOMB SQUAD', icon: 'dynamite', text: '3 more bombs go in your cage.' },
  shrapnel: { name: 'SHRAPNEL', icon: 'cluster-bomb', text: 'Every bingo also drops 1 slab on everyone else at the table.' },
  hardhat: { name: 'HARD HAT', icon: 'mining-helmet', text: 'Blocks 1 slab of every hit that lands on you.' },
  tooth: { name: 'GOLD TOOTH', icon: 'tooth', text: '3 more gold balls go in your cage.' },
};

// Markers: the ink you mark with. need = [stat, amount] to unlock; see save.js for the stats.
export const MARKERS = [
  { id: 'oxblood', name: 'OXBLOOD', shape: 'blot', ink: '#8e1f1a' },
  { id: 'hazard', name: 'HAZARD', shape: 'x', ink: '#c99400', need: ['games', 3], how: 'Play 3 games' },
  { id: 'biro', name: 'STOLEN BIRO', shape: 'scribble', ink: '#23407e', need: ['bingos', 40], how: 'Call 40 bingos' },
  { id: 'boot', name: 'BOOT PRINT', shape: 'boot-prints', ink: '#3a332b', need: ['kos', 15], how: 'Entomb 15 rivals' },
  { id: 'mint', name: 'DENTURE MINT', shape: 'ring', ink: '#2d7a5c', need: ['top10', 1], how: 'Reach the final 10' },
  { id: 'lipstick', name: 'LAST KISS', shape: 'lips', ink: '#b0264f', need: ['triples', 5], how: 'Call 5 triples or bigger' },
  { id: 'cat', name: 'CAT', shape: 'paw-print', ink: '#5b3f8c', need: ['exact', 60], how: 'Land 60 balls dead on' },
  { id: 'key', name: 'THE KEY', shape: 'key', ink: '#9a6a00', need: ['escapes', 1], how: 'Get out' },
];

export const FIRST = ['Agnes', 'Albert', 'Arthur', 'Barb', 'Beryl', 'Bernard', 'Bettie', 'Blanche', 'Brenda', 'Cecil', 'Clive', 'Constance', 'Cyril', 'Dennis', 'Dolores', 'Doreen', 'Doris', 'Dot', 'Edith', 'Edna', 'Elsie', 'Ernie', 'Eunice', 'Fern', 'Flo', 'Frank', 'Gene', 'George', 'Gertie', 'Gladys', 'Gloria', 'Gus', 'Hank', 'Hazel', 'Herb', 'Ida', 'Irene', 'Irma', 'Iris', 'Ivan', 'Jean', 'Joyce', 'Judith', 'June', 'Ken', 'Lenny', 'Lou', 'Mabel', 'Marge', 'Marv', 'Maude', 'Maureen', 'Mavis', 'Merle', 'Mildred', 'Mitzi', 'Mort', 'Muriel', 'Myrtle', 'Nora', 'Olga', 'Opal', 'Otto', 'Pam', 'Patsy', 'Pearl', 'Peg', 'Phyllis', 'Ralph', 'Reg', 'Rita', 'Ron', 'Rosemary', 'Roy', 'Ruth', 'Shirl', 'Sid', 'Stan', 'Sylvia', 'Ted', 'Thelma', 'Trudy', 'Vera', 'Vern', 'Vince', 'Viv', 'Wally', 'Wanda', 'Wilma', 'Winnie', 'Yvonne', 'Zelda'];
export const NICK = ['Bad Hip', 'Bone Saw', 'Brick', 'Bunion', 'Cement', 'Chain Smoke', 'Cold Tea', 'Crowbar', 'Dead Eye', 'Denture', 'Dirty', 'Fast Hands', 'Fingers', 'Gravel', 'Grudge', 'Hammer', 'Hacksaw', 'Iron Lung', 'Knuckles', 'Last Call', 'Loose Cannon', 'Mad Dog', 'Mean', 'No Mercy', 'No Refunds', 'One Eye', 'Parole', 'Pickaxe', 'Prune', 'Rat Trap', 'Razor', 'Rusty', 'Sawdust', 'Shanks', 'Six Fingers', 'Slab', 'Sour', 'Tax Fraud', 'The Vice', 'Tombstone', 'Two Canes', 'Warden'];

// Icons the interface uses besides the contraband (tools/import_icons.mjs reads names from the code).
export const UI_ICONS = ['rolling-bomb', 'cog', 'clockwise-rotation', 'anticlockwise-rotation', 'eye-target'];
