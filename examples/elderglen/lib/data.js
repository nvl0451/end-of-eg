// Shared Elderglen game data: locations, the six core characters and the extra-character pool.
// Loads as a browser global (window.EGData) and as a Node module.
(function (root, factory) {
  const data = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.EGData = data;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const LOCATIONS = [
    { id: 'tavern', name: 'The Tavern', short: 'Tavern', scene: 'tavern', emoji: '',
      aliases: ['tavern', 'the tavern', 'gilded ram', 'inn', 'alehouse', 'bar'] },
    { id: 'stables', name: 'The Stables', short: 'Stables', scene: 'stables',
      aliases: ['stables', 'stable', 'barn', 'paddock'] },
    { id: 'herbalist_shack', name: "Herbalist's Shack", short: 'Herbalist', scene: 'herbalist_shack',
      aliases: ['herbalist', 'herbalist shack', "herbalist's shack", 'herbalist shack', 'shack', 'witch'] },
    { id: 'lord_castle', name: "Lord's Castle", short: 'Castle', scene: 'lord_castle',
      aliases: ['castle', "lord's castle", 'lords castle', 'keep', 'lord'] },
    { id: 'village_square', name: 'Village Square', short: 'Square', scene: 'village_square',
      aliases: ['square', 'village square', 'market', 'market square', 'plaza', 'well'] },
    { id: 'forest', name: 'The Forest', short: 'Forest', scene: 'forest',
      aliases: ['forest', 'the forest', 'woods', 'wood', 'hungry dark', 'trees'] }
  ];
  const LOCATION_IDS = LOCATIONS.map(l => l.id);
  const locationName = id => (LOCATIONS.find(l => l.id === id) || { name: id }).name;

  // The six core characters ("Cast of Shadows"): public front + shadow + hunger + web of spite.
  const CORE = [
    {
      id: 'lord_harmon', name: 'Lord Harmon', role: 'core', portrait: 'assets/portraits/lord_harmon.png',
      location: 'lord_castle', station: 'Lord of Elderglen', faction: 'harmon', level: 4, age: 46, race: 'Human',
      front: 'A cold, pragmatic ruler straight out of Machiavelli. He will do anything to protect the realm, even if it means cruelty.',
      shadow: 'the serpent tyrant', hunger: 'crush rebellion and keep the village under his thumb',
      true_personality: 'cold, rational, authoritarian; loves control more than the village he claims to protect',
      voice: 'measured, clipped, fond of commands phrased as quiet questions',
      relations: { lady_harmon: 'wife (a cold treaty)', elyra: 'tolerated outsider he watches closely', igan: 'useful servant', bram: 'low-priority subject and landlord leverage', mira: 'barely notices her' },
      possibleRoles: { murdererCandidate: true, tavernOwnershipInterest: false, loveInterest: false, villageControlInterest: true }
    },
    {
      id: 'lady_harmon', name: 'Lady Harmon', role: 'core', portrait: 'assets/portraits/lady_harmon.png',
      location: 'lord_castle', station: 'Lady of Elderglen', faction: 'harmon', level: 3, age: 30, race: 'Human',
      front: 'The most beautiful woman in the region. Graceful, mysterious, and quiet.',
      shadow: 'the silk spy', hunger: 'slip the leash and eclipse her husband',
      true_personality: 'enigmatic, elegant, observant; patient and hungry for power of her own',
      voice: 'soft, precise, says less than she knows',
      relations: { lord_harmon: 'husband; wedlock turned cold war', elyra: 'curious distrust', igan: 'possible pawn', bram: 'a useful tavern keeper', mira: 'curious fascination' },
      possibleRoles: { murdererCandidate: true, tavernOwnershipInterest: false, loveInterest: true, villageControlInterest: true }
    },
    {
      id: 'elyra', name: 'Elyra', role: 'core', portrait: 'assets/portraits/elyra.png',
      location: 'herbalist_shack', station: 'Herbalist and the village\'s only elf', faction: 'elyra', level: 4, age: 117, race: 'Elf',
      front: 'The village\'s only elf and herbalist. Suspected of hiding sorcerous power and anti-human sentiment.',
      shadow: 'the moon-touched', hunger: 'be left in peace — or make them all pay',
      true_personality: 'stoic, wise, disdainful; wounded by years of suspicion and slow to forgive',
      voice: 'cool, old-fashioned phrasing, dry wit, speaks to no one as an equal',
      relations: { lord_harmon: 'tense respect', lady_harmon: 'curious distrust', igan: 'scorn', bram: 'tolerated trade', mira: 'slightly protective' },
      possibleRoles: { murdererCandidate: true, tavernOwnershipInterest: false, loveInterest: true, villageControlInterest: false }
    },
    {
      id: 'igan', name: 'Igan', role: 'core', portrait: 'assets/portraits/igan.png',
      location: 'stables', station: 'Stablemaster', faction: 'igan', level: 2, age: 33, race: 'Human',
      front: 'The stablemaster. Writes terrible love poetry for Mira and watches her from afar.',
      shadow: 'the debt-weaver', hunger: 'bind the village to him through favours and debts',
      true_personality: 'awkward, jealous, emotional; keeps meticulous ledgers of who owes what',
      voice: 'earnest, a little too intense, quotes his own clumsy verse when flustered',
      relations: { mira: 'unrequited love that curdles into obsession', bram: 'awkward respect and quiet leverage', elyra: 'resentful suspicion', lord_harmon: 'servant with a hidden grudge', lady_harmon: 'nervous awe' },
      possibleRoles: { murdererCandidate: true, tavernOwnershipInterest: true, loveInterest: false, villageControlInterest: false }
    },
    {
      id: 'bram', name: 'Bram', role: 'core', portrait: 'assets/portraits/bram.png',
      location: 'tavern', station: 'Tavern owner, Mira\'s father', faction: 'bram', level: 1, age: 58, race: 'Human',
      front: 'The aging tavern owner and Mira\'s father. Tired and practical, struggling to keep the tavern afloat.',
      shadow: 'the hollow man', hunger: 'keep the tavern out of debt and himself out of a noose',
      true_personality: 'worried, cynical, loyal to his daughter and his ale; hides an old mistake',
      voice: 'gruff, weary, talks about money and weather when he is scared',
      relations: { mira: 'daughter he loves and leans on', lady_harmon: 'distant noble customer', lord_harmon: 'landlord and silent threat', elyra: 'casual trade', igan: 'a nuisance with a ledger' },
      possibleRoles: { murdererCandidate: true, tavernOwnershipInterest: true, loveInterest: false, villageControlInterest: false }
    },
    {
      id: 'mira', name: 'Mira', role: 'core', portrait: 'assets/portraits/mira.png',
      location: 'tavern', station: 'Barmaid, Bram\'s daughter', faction: 'mira', level: 3, age: 21, race: 'Human',
      front: 'Bram\'s beautiful daughter and barmaid. Seems innocent, but sharpened by years of serving nobles and drunks.',
      shadow: 'the caged bird', hunger: 'buy her way out of this tomb of a village',
      true_personality: 'clever, charming, calculating; hears everything and forgets nothing',
      voice: 'warm and teasing on the surface, razor-sharp underneath',
      relations: { bram: 'her father; she loves him and resents the weight of him', lady_harmon: 'a fascinating customer with secrets', igan: 'an annoying admirer she manages carefully', elyra: 'mild, real trust', lord_harmon: 'a boot she means to escape' },
      possibleRoles: { murdererCandidate: true, tavernOwnershipInterest: true, loveInterest: true, villageControlInterest: false }
    }
  ];

  // Extra cast drawn from the archetype pool (portraits from the eg-vectors edition).
  const EXTRAS = [
    { id: 'guard_adder', name: 'Adder', role: 'extra', archetype: 'Serpent\'s Eye guard', level: 1, faction: 'harmon', location: 'village_square', portrait: 'assets/portraits/serpents_eye/adder.png',
      desc: 'A young gate guard with sharp eyes, a nervous laugh, and a habit of saluting twice.', voice: 'eager, jumpy, wants to be taken seriously', agenda: 'Get noticed by the Lord and earn a promotion.', secret: 'Fell asleep on watch last week and is hiding it.' },
    { id: 'guard_viper', name: 'Viper', role: 'extra', archetype: 'Serpent\'s Eye guard', level: 2, faction: 'harmon', location: 'lord_castle', portrait: 'assets/portraits/serpents_eye/viper.png',
      desc: 'A castle guard who detains first and asks questions later.', voice: 'flat, bored, quietly threatening', agenda: 'Detain someone important enough to impress Lord Harmon.', secret: 'Takes coin to look the other way at the north gate.' },
    { id: 'guard_cobra', name: 'King Cobra', role: 'extra', archetype: 'Serpent\'s Eye captain', level: 3, faction: 'harmon', location: 'village_square', portrait: 'assets/portraits/serpents_eye/cobra.png',
      desc: 'Captain of the guard. Leads patrols, counts favours, and decides who is guilty by sundown.', voice: 'loud, theatrical, loves an audience', agenda: 'Find a culprit quickly — preferably one who is convenient.', secret: 'Owes Igan a large gambling debt.' },
    { id: 'guard_mamba', name: 'Black Mamba', role: 'extra', archetype: 'Serpent\'s Eye executioner', level: 4, faction: 'harmon', location: 'lord_castle', portrait: 'assets/portraits/serpents_eye/mamba.png',
      desc: 'The Lord\'s quiet executioner. Speaks rarely, and people listen when he does.', voice: 'very short sentences; unnervingly calm', agenda: 'Carry out the Lord\'s justice without hesitation.', secret: 'Keeps a tally of every person he has been ordered to bury.' },
    { id: 'spy_red', name: 'Redback', role: 'extra', archetype: 'Serpent\'s Eye spy', level: 1, faction: 'harmon', location: 'tavern', portrait: 'assets/portraits/spy/red.png',
      desc: 'A gossip who trades in public relations for the castle and drinks on other people\'s tab.', voice: 'bright, chatty, asks innocent questions that are not', agenda: 'Spread the version of events the castle prefers.', secret: 'Is paid in tavern tabs and loose coin from Lady Harmon.' },
    { id: 'spy_black', name: 'Black Widow', role: 'extra', archetype: 'Serpent\'s Eye spy', level: 2, faction: 'harmon', location: 'village_square', portrait: 'assets/portraits/spy/black.png',
      desc: 'A subtle operative who plants rumours, stolen letters and convenient evidence.', voice: 'silky, careful, never says a name aloud', agenda: 'Plant evidence that points away from the castle.', secret: 'Carries a ring of copied keys.' },
    { id: 'spy_ghost', name: 'Ghost Widow', role: 'extra', archetype: 'Serpent\'s Eye agent', level: 3, faction: 'harmon', location: 'lord_castle', portrait: 'assets/portraits/spy/ghost.png',
      desc: 'The one nobody sees. Doors are unlocked and reputations are ruined after she passes.', voice: 'almost a whisper; answers questions with questions', agenda: 'Sabotage anyone who grows too bold.', secret: 'Was once a servant in the tavern and knows its crawlspaces.' },
    { id: 'hand_haystack', name: 'Haystack Hustler', role: 'extra', archetype: 'Igan\'s stablehand', level: 1, faction: 'igan', location: 'stables', portrait: 'assets/portraits/stablehand/haystack.png',
      desc: 'A jumpy stablehand who means well, mostly, and understands very little.', voice: 'rambling, apologetic, accidentally funny', agenda: 'Keep Igan from shouting at him.', secret: 'Saw someone crossing the yard the night of the murder and is terrified to say so.' },
    { id: 'hand_stablehand', name: 'Burly Stablehand', role: 'extra', archetype: 'Igan\'s strong-arm', level: 2, faction: 'igan', location: 'stables', portrait: 'assets/portraits/stablehand/stablehand.png',
      desc: 'A broad, silent man who moves hay bales and people with equal ease.', voice: 'few words, delivered slowly', agenda: 'Do whatever Igan asks and get paid.', secret: 'Keeps a cudgel hidden in the hayloft.' },
    { id: 'hand_foreman', name: 'Igan\'s Foreman', role: 'extra', archetype: 'Igan\'s right hand', level: 3, faction: 'igan', location: 'stables', portrait: 'assets/portraits/stablehand/foreman.png',
      desc: 'Igan\'s right hand. Collects debts, delivers warnings, and remembers faces.', voice: 'clipped, businesslike, mildly amused', agenda: 'Collect Bram\'s overdue debt — one way or another.', secret: 'Skims a little off every debt he collects.' },
    { id: 'local_heckler', name: 'Tavern Heckler', role: 'extra', archetype: 'Tavern loudmouth', level: 1, faction: 'neutral', location: 'tavern', portrait: 'assets/portraits/tavern/heckler.png',
      desc: 'A loudmouth with an opinion on everything and facts on nothing.', voice: 'loud, interjecting, loves a captive audience', agenda: 'Be the center of attention and spread the juiciest rumour.', secret: 'Heard a real secret in the tavern once and has been repeating a garbled version ever since.' },
    { id: 'local_comedian', name: 'The Comedian', role: 'extra', archetype: 'Tavern storyteller', level: 2, faction: 'neutral', location: 'tavern', portrait: 'assets/portraits/tavern/comedian.png',
      desc: 'A sharp-tongued storyteller whose jokes move crowds and plant ideas.', voice: 'wry, timing-driven, turns every answer into a bit', agenda: 'Turn the village\'s fear into a story worth retelling.', secret: 'Is quietly gathering dirt on everyone for a ballad.' },
    { id: 'rebel_rogue', name: 'Rebel Scout', role: 'extra', archetype: 'Rebel', level: 1, faction: 'rebel', location: 'forest', portrait: 'assets/portraits/rebel/rogue.png',
      desc: 'A twitchy rebel scout who is braver than he looks and clumsier than he hopes.', voice: 'whispering fast, dramatic, a little clumsy', agenda: 'Watch the roads and report to the Boss.', secret: 'Lost the rebels\' only map in the forest.' },
    { id: 'rebel_guerilla', name: 'Guerilla', role: 'extra', archetype: 'Rebel saboteur', level: 2, faction: 'rebel', location: 'forest', portrait: 'assets/portraits/rebel/guerilla.png',
      desc: 'A saboteur who knows which beams to cut and which guards take bribes.', voice: 'grim, practical, trusts no lord', agenda: 'Sabotage the Lord\'s grip on the village.', secret: 'Has been slipping bread to rebels from the tavern cellar.' },
    { id: 'rebel_boss', name: 'The Boss', role: 'extra', archetype: 'Rebel leader', level: 3, faction: 'rebel', location: 'forest', portrait: 'assets/portraits/rebel/boss.png',
      desc: 'A weathered soldier who leads the discontented in the forest.', voice: 'calm, commanding, weighs every word', agenda: 'Decide whether the village is ready to rise.', secret: 'Once served under Lord Harmon and knows his old crimes.' },
    { id: 'spirit_influence', name: 'Spirit of Influence', role: 'extra', archetype: 'Spirit of the forest', level: 1, faction: 'elyra', location: 'forest', portrait: 'assets/portraits/spirit/influence.png',
      desc: 'A presence in the trees that whispers what a listener most wants to hear.', voice: 'echoing, half-heard, eerie', agenda: 'Nudge the fearful toward choices that serve Elyra.', secret: 'Is bound to the standing stones near Elyra\'s shrine.' },
    { id: 'spirit_madness', name: 'Spirit of Madness', role: 'extra', archetype: 'Spirit of the forest', level: 2, faction: 'elyra', location: 'forest', portrait: 'assets/portraits/spirit/madness.png',
      desc: 'A cold voice in the dark that frays patience and certainty.', voice: 'fragmentary, mocking, sudden', agenda: 'Unsettle anyone who lingers in the forest too long.', secret: 'Grows stronger whenever a secret is kept in fear.' },
    { id: 'spirit_serpent', name: 'Spirit of the Serpent', role: 'extra', archetype: 'Old power of the forest', level: 3, faction: 'elyra', location: 'forest', portrait: 'assets/portraits/spirit/serpent.png',
      desc: 'An old, coiled power beneath the village. It only stirs when Elyra wills it, or the stones are troubled.', voice: 'slow, ancient, patient; speaks in images as much as words', agenda: 'Rouse only if Elyra is gravely threatened.', secret: 'The stone serpent on the castle and this spirit are echoes of the same old bargain.' }
  ];

  const CORE_IDS = CORE.map(c => c.id);
  const EXTRA_BY_ID = Object.fromEntries(EXTRAS.map(c => [c.id, c]));
  const CORE_BY_ID = Object.fromEntries(CORE.map(c => [c.id, c]));
  // the first extras added as maxChars grows from 6 to 15
  const DEFAULT_EXTRA_ORDER = ['guard_adder', 'spy_red', 'local_heckler', 'hand_stablehand', 'spy_black', 'rebel_rogue', 'guard_viper', 'spirit_influence', 'rebel_boss'];

  const SKILLS = ['observation', 'charm', 'stealth', 'combat'];
  const DIFFICULTY_BASE = { easy: 0.85, standard: 0.65, hard: 0.45, extreme: 0.25 };
  const CHECK_SKILLS = { easy: 0.85, standard: 0.65, hard: 0.45, extreme: 0.25 };

  const MODEL = {
    id: 'deepseek-v4.1-flash',
    name: 'DeepSeek V4.1 Flash 1214',
    provider: 'OpenCode Go',
    rates: { input: 0.15, cacheRead: 0.003, output: 0.6 }, // USD per 1M tokens
    peakMultiplier: 2,
    goMonthlyAllowanceUSD: 100
  };

  // Friendly names for clue categories
  const CATEGORY_LABEL = { suspect: 'Suspect', weapon: 'Weapon', location: 'Place', false: 'False lead', side: 'Side matter' };

  const MAX_STRIKES = 10;
  const ENRAGED_STRIKES = Math.ceil(MAX_STRIKES / 2);
  const CLUE_MAX_PER_LOCATION = 2;

  // Deterministic clue placement: the engine owns where the nine clues lie (max 2 per location, all six
  // locations used) so the DM cannot cluster three clues in one place or move them around.
  function clueLayout(seed) {
    const order = LOCATION_IDS.slice();
    let a = ((Number(seed) || 0) >>> 0) ^ 0x9e3779b9;
    const next = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    // Slots: c1..c3 at three distinct places, c4..c6 at the other three, c7..c9 back at the first three.
    // Every location gets 1 or 2 clues, never more than CLUE_MAX_PER_LOCATION.
    const slots = [...order.slice(0, 3), ...order.slice(3, 6), ...order.slice(0, 3)];
    return Object.fromEntries(slots.map((loc, i) => ['c' + (i + 1), loc]));
  }

  return {
    LOCATIONS, LOCATION_IDS, locationName, CORE, EXTRAS, CORE_IDS, CORE_BY_ID, EXTRA_BY_ID, DEFAULT_EXTRA_ORDER,
    SKILLS, DIFFICULTY_BASE, CHECK_SKILLS, MODEL, CATEGORY_LABEL,
    MAX_STRIKES, ENRAGED_STRIKES, CLUE_MAX_PER_LOCATION, clueLayout,
    MAX_CHARS: 15, MIN_CHARS: 6, MAX_TURNS: 50, TURNS_PER_CHAPTER: 10
  };
});
