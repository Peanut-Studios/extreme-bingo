// All tuning numbers and content. Pure data, no logic.

export const LETTERS = ['B', 'I', 'N', 'G', 'O'];
export const PER_COL = 7; // numbers per letter: B 1-7, I 8-14, N 15-21, G 22-28, O 29-35
export const SIZE = 5; // the floor is a 5x5 bingo card

export const RULES = {
  people: 5, // on every card: you and four rivals. 5 floors of 5 = 3125 people went in
  koWindow: 2, // turns after your shove in which a fall is still your KO
  tools: 3, // choices after each floor
};

// You wake up on the deepest floor and climb: one card per floor, the last one standing goes up.
// rivals = who stands on the card. skill 0..1 = how well they plan. drops = numbers called per turn, the last one repeats.
// pillars = concrete columns nobody can pass. soap = whoever is shoved slides until something stops them.
export const LEVELS = [
  { id: 'cells', floor: -5, name: 'THE CELLS', left: 3125, rivals: ['con', 'con', 'con', 'con'], skill: 0.4, drops: [2, 3, 3, 3], pillars: 0, light: '#e8a33a', wall: '#4a463f', rule: 'Last one standing goes up.' },
  { id: 'morgue', floor: -4, name: 'THE MORGUE', left: 625, rivals: ['con', 'bruiser', 'con', 'con'], skill: 0.6, drops: [3, 3, 3, 4], pillars: 2, light: '#8fc3cf', wall: '#3b4347', rule: 'Pillars block the way. Bruisers shove you two tiles.' },
  { id: 'boiler', floor: -3, name: 'THE BOILER ROOM', left: 125, rivals: ['slab', 'con', 'bruiser', 'con'], skill: 0.75, drops: [3, 3, 3, 4], pillars: 1, light: '#f0642c', wall: '#46382f', rule: 'Slabs cannot be shoved. Take the floor from under them.' },
  { id: 'laundry', floor: -2, name: 'THE LAUNDRY', left: 25, rivals: ['runner', 'con', 'con', 'bruiser'], skill: 0.9, drops: [3, 3, 3, 4], pillars: 1, soap: true, light: '#c9d46a', wall: '#42453d', rule: 'Soap on the floor: anyone who is shoved keeps sliding.' },
  { id: 'carpark', floor: -1, name: 'THE CAR PARK', left: 5, rivals: ['warden', 'runner', 'bruiser', 'con'], skill: 1, drops: [3, 3, 3, 4], pillars: 2, light: '#e6e0d2', wall: '#45433e', rule: 'You can hear traffic. The Warden cannot be shoved, and shoves two tiles.' },
];

// After you get out, they bring you back for longer: every sentence up to this one makes the rivals sharper, and from the third on one more number is called.
export const SENTENCES = 5;

// Kinds of rivals. force = tiles a shove sends you, steps = moves per turn, heavy = cannot be shoved.
export const KINDS = {
  con: { name: 'INMATE', force: 1, steps: 1, text: 'One step or one shove a turn.' },
  bruiser: { name: 'BRUISER', force: 2, steps: 1, text: 'Shoves send people two tiles.' },
  slab: { name: 'SLAB', force: 1, steps: 1, heavy: true, text: 'Cannot be shoved. A shove still costs them their move.' },
  runner: { name: 'RUNNER', force: 1, steps: 2, text: 'Moves twice a turn.' },
  warden: { name: 'BOSS', force: 2, steps: 1, heavy: true, text: 'Cannot be shoved, and shoves people two tiles.' },
};

// Tools. active = used by hand before your move, `uses` times per floor, and never costs the move. Every id is a rule in logic.js.
export const TOOLS = {
  papers: { name: 'SWAPPED PAPERS', icon: 'card-exchange', active: 'rival', text: 'Swap places with any rival. They keep their plan.' },
  ball: { name: 'LOADED BALL', icon: 'rolling-bomb', active: 'solid', text: 'Pick any tile. It drops at the end of this turn.' },
  whiteout: { name: 'WHITE-OUT', icon: 'paint-brush', active: 'hot', text: 'Pick a tile that is about to drop. It stays.' },
  cement: { name: 'QUICK CEMENT', icon: 'cement-shoes', active: 'hole', text: 'Fill any hole with a fresh tile.' },
  hook: { name: 'MEAT HOOK', icon: 'meat-hook', active: 'line', text: 'Pull a rival in your row or column one tile towards you.' },
  springs: { name: 'BED SPRINGS', icon: 'spring', active: 'jump', text: 'Jump two tiles in a straight line, over anything.' },
  flash: { name: 'FLASHBULB', icon: 'flash-grenade', active: 'now', text: 'Every rival loses their move this turn.' },
  crowbar: { name: 'CROWBAR', icon: 'crowbar', text: 'Your shoves send people two tiles.' },
  boots: { name: 'STEEL TOES', icon: 'boots', text: 'Nobody can shove you in a turn where you stay put.' },
  rope: { name: 'BEDSHEET ROPE', icon: 'rope-coil', text: 'Climb out the first time you fall. Works once.' },
  horn: { name: 'MEGAPHONE', icon: 'megaphone', text: 'Your BINGO throws everyone two tiles.' },
  inside: { name: 'INSIDE MAN', icon: 'spy', text: 'You see the calls one turn earlier.' },
  pockets: { name: 'QUICK FINGERS', icon: 'robber-hand', text: 'Every KO gives one use back to each tool you spent.' },
};

// What you wear. need = [stat, amount] to unlock; see save.js for the stats.
export const SUITS = [
  { id: 'hazard', name: 'HAZARD', a: '#f0b400', b: '#f0b400' },
  { id: 'stripes', name: 'STRIPES', a: '#ece4d2', b: '#2b2925', need: ['games', 3], how: 'Play 3 days' },
  { id: 'blood', name: 'OXBLOOD', a: '#c2382c', b: '#c2382c', need: ['kos', 15], how: 'Drop 15 rivals' },
  { id: 'caution', name: 'CAUTION', a: '#f0b400', b: '#100e0c', need: ['bingos', 10], how: 'Call 10 bingos' },
  { id: 'mint', name: 'GOWN', a: '#8fc9b4', b: '#8fc9b4', need: ['deepest', 3], how: 'Reach the Boiler Room' },
  { id: 'guard', name: 'GUARD', a: '#3c4650', b: '#3c4650', need: ['escapes', 1], how: 'Get out' },
];

export const FIRST = ['Agnes', 'Albert', 'Arthur', 'Barb', 'Beryl', 'Bernard', 'Bettie', 'Blanche', 'Brenda', 'Cecil', 'Clive', 'Constance', 'Cyril', 'Dennis', 'Dolores', 'Doreen', 'Doris', 'Dot', 'Edith', 'Edna', 'Elsie', 'Ernie', 'Eunice', 'Fern', 'Flo', 'Frank', 'Gene', 'George', 'Gertie', 'Gladys', 'Gloria', 'Gus', 'Hank', 'Hazel', 'Herb', 'Ida', 'Irene', 'Irma', 'Iris', 'Ivan', 'Jean', 'Joyce', 'Judith', 'June', 'Ken', 'Lenny', 'Lou', 'Mabel', 'Marge', 'Marv', 'Maude', 'Maureen', 'Mavis', 'Merle', 'Mildred', 'Mitzi', 'Mort', 'Muriel', 'Myrtle', 'Nora', 'Olga', 'Opal', 'Otto', 'Pam', 'Patsy', 'Pearl', 'Peg', 'Phyllis', 'Ralph', 'Reg', 'Rita', 'Ron', 'Rosemary', 'Roy', 'Ruth', 'Shirl', 'Sid', 'Stan', 'Sylvia', 'Ted', 'Thelma', 'Trudy', 'Vera', 'Vern', 'Vince', 'Viv', 'Wally', 'Wanda', 'Wilma', 'Winnie', 'Yvonne', 'Zelda'];
export const NICK = ['Bad Hip', 'Bone Saw', 'Brick', 'Bunion', 'Cement', 'Chain Smoke', 'Cold Tea', 'Crowbar', 'Dead Eye', 'Denture', 'Dirty', 'Fast Hands', 'Fingers', 'Gravel', 'Grudge', 'Hammer', 'Hacksaw', 'Iron Lung', 'Knuckles', 'Last Call', 'Loose Cannon', 'Mad Dog', 'Mean', 'No Mercy', 'No Refunds', 'One Eye', 'Parole', 'Pickaxe', 'Prune', 'Rat Trap', 'Razor', 'Rusty', 'Sawdust', 'Shanks', 'Six Fingers', 'Slab', 'Sour', 'Tax Fraud', 'The Vice', 'Tombstone', 'Two Canes', 'Warden'];

// Icons the interface uses besides the tools (tools/import_icons.mjs reads names from the code).
export const UI_ICONS = ['cog', 'padlock', 'exit-door'];
