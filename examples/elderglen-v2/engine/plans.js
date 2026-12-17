// NPC personal storylines / plans: deterministic 10×10×10 pools (1000 combinations per character/archetype)
// that the LLM adapts to the world and player. The kernel — never the LLM — marks beats done and grants progress.
// This module must not require world.js/rules.js (world.js requires it; commit.js wires rewards/events).
'use strict';
const { rngFor } = require('./rng.js');

const PLAN_ACTIONS = [
  'work', 'move', 'search', 'found_clue', 'say', 'offer', 'seduce', 'help', 'threaten',
  'steal', 'attack', 'report', 'detain', 'accuse', 'confess', 'follow', 'hide', 'wait',
  'rumor', 'lie', 'interact'
];
const PLAN_ACTION_SET = new Set(PLAN_ACTIONS);
const LOC_IDS = ['tavern', 'village_square', 'stables', 'herbalist_shack', 'lord_castle', 'forest'];
const LOC_ALIASES = {
  tavern: ['tavern', 'ram', 'gilded ram', 'inn', 'bar'],
  village_square: ['square', 'village square', 'market', 'plaza'],
  stables: ['stables', 'stable', 'barn', 'stalls'],
  herbalist_shack: ['herbalist', 'herbalist shack', 'shack', 'hut', 'witch'],
  lord_castle: ['castle', "lord's castle", 'lords castle', 'keep'],
  forest: ['forest', 'woods', 'trees']
};

const str = (v, n = 200) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
function clampInt(v, min, max, fallback) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}
function normalizeLoc(v) {
  const s = String(v || '').toLowerCase().trim();
  if (!s) return null;
  if (LOC_IDS.includes(s)) return s;
  for (const loc of LOC_IDS) if (LOC_ALIASES[loc].some(a => s === a || s.includes(a))) return loc;
  return null;
}
function normalizeAdvanceOn(raw) {
  const list = Array.isArray(raw) ? raw : (typeof raw === 'string' ? raw.split(/[,|/]+/) : []);
  const out = [];
  for (const x of list) {
    const tag = String(x || '').trim().toLowerCase().replace(/\s+/g, '_');
    if (PLAN_ACTION_SET.has(tag) && !out.includes(tag)) out.push(tag);
  }
  return out;
}
function isKnownCharacterId(state, id) {
  if (!id || typeof id !== 'string') return false;
  if (id === 'player') return true;
  return !!(state.characters && state.characters[id]) || !!(state.offscreen && state.offscreen[id]);
}

function beat(intent, advanceOn, opts = {}) {
  const tags = normalizeAdvanceOn(advanceOn);
  // Talk-to-the-player beats need two real moments (not one line) unless the author says otherwise.
  const defaultNeed = opts.target === 'player' && tags.includes('say') ? 2 : 1;
  return {
    id: 'b0', intent, advanceOn: tags,
    target: opts.target || null, location: opts.location || null,
    need: clampInt(opts.need, 1, 3, defaultNeed), count: 0,
    reward: clampInt(opts.reward, 8, 24, 12),
    status: 'pending', adapted: false, adaptReason: '', adaptedTurn: null, blockedReason: null,
    availableTurn: 0
  };
}
function makePlan(title, beatList) {
  const beats = beatList.map((b, i) => ({ ...b, id: 'b' + (i + 1), status: i === 0 ? 'active' : 'pending' }));
  return {
    title: str(title, 90) || 'A private design',
    beats, activeBeatId: beats[0] ? beats[0].id : null,
    completed: false, completedTurn: null, adapted: false, lastAdaptedTurn: null
  };
}

// ---------------------------------------------------------------------------
// Deterministic 10×10×10 storyline pools: 10 first-stage, 10 second-stage, 10 third-stage intents.
// A seed picks one index 0..9 per stage → 1000 combinations before any LLM is involved.
// Stages are ordered: early (feel out / prepare), middle (act / pressure), late (resolve / claim).
// ---------------------------------------------------------------------------
const b = beat;
const POOLS = {
  bram: {
    title: 'Keep the Gilded Ram afloat',
    first: [
      b('Size up the stranger at the bar — a mug, a deal or a hard word', ['say', 'offer', 'help', 'threaten'], { target: 'player' }),
      b('Count what the Ram owes before the debt collectors come knocking', ['work'], { need: 2 }),
      b('Keep an ear on the taproom for trouble heading for the Ram', ['work', 'search']),
      b('Walk the cellar and the shutters — make sure the Ram is tight against trouble', ['search', 'interact']),
      b('Pour a drink and let a quiet customer talk about the murder', ['say', 'offer', 'help'], { target: 'player' }),
      b('Keep Mira close and out of the worst of the talk', ['help', 'say'], { target: 'mira' }),
      b("Pocket the day's takings and keep a little back from the Lord's tax", ['work'], { need: 1 }),
      b('Meet the morning crowd and remember who looks worried', ['say', 'work', 'search']),
      b('Find out what the stranger wants with the Ram', ['say', 'offer', 'help'], { target: 'player' }),
      b('Take a hard look at the locked box under the bar', ['search', 'interact'])
    ],
    second: [
      b("Keep Mira out of the Lord's reach", ['help', 'offer', 'say'], { target: 'mira' }),
      b('Find out who is whispering about the Ram and why', ['search', 'offer', 'help']),
      b('Warn the stranger off before he becomes a problem', ['threaten', 'offer'], { target: 'player' }),
      b("Make a deal with whoever can clear the Ram's debt", ['offer', 'help'], { target: 'player' }),
      b('Keep the taproom calm while the village panics', ['work', 'say']),
      b('Tell the loudmouths to keep their poison out of my taproom', ['say', 'threaten'], { need: 1 }),
      b("Guard the Ram's door and watch who comes in asking questions", ['search', 'work']),
      b('Help Mira with her plan, even if it means letting her go', ['help', 'offer'], { target: 'mira' }),
      b("Make sure the Lord's men get nothing free from me", ['offer', 'threaten', 'say']),
      b("Decide what matters more — the Ram or Mira's happiness", ['help', 'say'], { target: 'mira' })
    ],
    third: [
      b('See off anyone who tries to take the Ram — including the stranger', ['threaten', 'offer', 'attack'], { target: null }),
      b('Stand before the whole taproom and dare anyone to take the Ram', ['say', 'threaten'], { need: 2 }),
      b("Give Mira her freedom and trust she'll come back", ['help', 'offer'], { target: 'mira' }),
      b('Hand the Ram to the one person who will keep it standing', ['offer', 'help'], { target: 'player' }),
      b('Show the Lord that the Ram is not his to take', ['threaten', 'say', 'report']),
      b('Make peace with the stranger — or make him regret the day he walked in', ['offer', 'threaten', 'help', 'attack'], { target: 'player' }),
      b('Empty the debt ledger for good', ['work', 'offer'], { need: 2 }),
      b("Put the Ram's future before my own pride and say so aloud", ['say', 'help'], { need: 1 }),
      b("Gather the villagers behind the Ram's door", ['help', 'offer', 'say'], { need: 2 }),
      b('Close the Ram for the night knowing it is still ours', ['work', 'say'], { need: 2 })
    ]
  },
  mira: {
    title: 'Buy my freedom from Elderglen',
    first: [
      b('Earn or save enough coin to buy my freedom', ['work', 'offer', 'help'], { need: 2 }),
      b('Listen to the travellers in the taproom for word of the south road', ['work', 'say', 'search']),
      b("Count the Ram's takings and keep track of what I'm owed", ['work', 'search']),
      b("Ask the stranger where he came from and whether he's leaving soon", ['say', 'offer', 'help'], { target: 'player' }),
      b('Keep Bram calm while I make my own plans', ['help', 'say'], { target: 'bram' }),
      b('Hide a few coins away for the day I leave', ['work', 'hide']),
      b('Learn the road out of Elderglen from the stable hands', ['say', 'search', 'offer']),
      b('Keep my head down and serve the morning crowd', ['work'], { need: 2 }),
      b("Watch the stranger's purse and manners — he might be my way out", ['say', 'offer', 'help'], { target: 'player' }),
      b("Make sure the Ram's guests remember my name kindly", ['say', 'help', 'work'])
    ],
    second: [
      b('Offer the stranger a way out — ask him to take me with him', ['offer', 'help', 'say'], { target: 'player' }),
      b('Put by enough coin that I could vanish before dawn', ['work', 'hide'], { need: 2 }),
      b('Send a message to the stable hands about a horse and a road', ['say', 'offer', 'help']),
      b("Keep Bram from guessing what I'm planning", ['say', 'help'], { target: 'bram' }),
      b("Make the stranger owe me a favour he can't refuse", ['help', 'offer', 'say'], { target: 'player' }),
      b('Trade a secret for a place on a cart heading south', ['offer', 'lie', 'say']),
      b('Pack a bundle of my things where nobody will find it', ['hide', 'work']),
      b("Sell a little of the Ram's best vintage to fill my purse", ['work']),
      b('Ask the stranger plainly what freedom costs', ['say', 'offer', 'help'], { target: 'player' }),
      b('Test whether the stranger would truly take me away', ['say', 'offer', 'help'], { target: 'player' })
    ],
    third: [
      b('Step onto the south road and leave the Ram behind', ['move'], { location: 'forest' }),
      b("Tell Bram I'm leaving and thank him for what he gave me", ['say', 'help'], { target: 'bram' }),
      b("Take the stranger's arm and walk out of Elderglen before doubt catches up", ['offer', 'help', 'follow', 'say'], { target: 'player' }),
      b('Leave a letter for Bram and vanish before morning', ['hide', 'work']),
      b('Slip out through the square and make for the south road', ['move'], { location: 'village_square' }),
      b("Choose freedom over the Ram — and say it to Bram's face", ['say', 'help'], { target: 'bram' }),
      b('Make sure the stranger knows I mean to come with him', ['offer', 'help', 'say'], { target: 'player' }),
      b("Sell my last favour at the Ram and buy my own road", ['work', 'offer'], { need: 2 }),
      b('Leave the Gilded Ram for good, by the south road', ['move'], { location: 'forest' }),
      b('Stand at the edge of the forest and leave the old life behind', ['move'], { location: 'forest' })
    ]
  },
  lord_harmon: {
    title: 'Keep the village under my thumb',
    first: [
      b("Go through the castle's writs for a name to hang the murder on", ['search']),
      b('Hold court and let the village feel the weight of my rule', ['work'], { need: 2 }),
      b('Send word to the guard captain to bring me a suspect', ['report'], { target: 'guard_cobra' }),
      b('Study the old charter for a lawful way to seize the Ram', ['search', 'work']),
      b('Have the castle gates watched and every visitor noted', ['report'], { target: 'guard_cobra' }),
      b('Let the village stew in uncertainty while I keep my own counsel', ['work', 'search']),
      b('Question Lady Harmon about who whispers in the castle', ['say', 'interact', 'threaten'], { target: 'lady_harmon', reward: 12 }),
      b('Walk the castle hall and take the measure of everyone in it', ['search', 'work']),
      b("Set a price on the culprit's name without leaving my chair", ['search', 'work']),
      b('Meet the stranger if he dares to come before me', ['say', 'offer', 'threaten'], { target: 'player' })
    ],
    second: [
      b('Have the guard bring in whoever looks most guilty', ['report'], { target: 'guard_cobra' }),
      b('Let the stranger know the castle is watching him', ['threaten', 'offer'], { target: 'player' }),
      b('Use the murder to tighten my grip on the square', ['work', 'report', 'search']),
      b('Offer a reward for evidence that points where I need it to', ['report'], { target: 'guard_cobra' }),
      b('Question the old charter again for the power to seize the Ram', ['search'], { need: 2 }),
      b("Have a guard report on the Ram's debts and loyalty", ['report', 'search'], { target: 'guard_cobra' }),
      b('Make an example of a villager who speaks too boldly', ['threaten', 'detain']),
      b('Keep the village guessing whether I will hang someone', ['work', 'search']),
      b("Test the stranger's nerve if he comes before me", ['threaten', 'offer', 'say'], { target: 'player' }),
      b('Let the guard captain know I want a culprit by dusk', ['report'], { target: 'guard_cobra' })
    ],
    third: [
      b('Crush any rival claim to the village — including the stranger', ['threaten', 'attack', 'detain', 'offer'], { target: 'player' }),
      b('Have the guard captain arrest a culprit in front of the whole square', ['report'], { target: 'guard_cobra' }),
      b('Seize the Gilded Ram by writ and make the village watch', ['search', 'work'], { need: 2 }),
      b('Declare my rule absolute and let anyone object at their peril', ['work'], { need: 2 }),
      b("Break the stranger's hold on the village for good", ['threaten', 'detain', 'attack', 'offer'], { target: 'player' }),
      b('Make the village understand that mercy comes only from me', ['work', 'search'], { need: 2 }),
      b('Reward the guard captain and bind him to my house', ['report'], { target: 'guard_cobra' }),
      b("Take the Ram's deed and settle the murder in the same breath", ['search', 'work', 'report']),
      b('Make the old families kneel — or find out how they like the cells', ['threaten', 'detain', 'report']),
      b('Finish the business in the square and let the village remember who rules', ['work', 'search', 'report'])
    ]
  },
  lady_harmon: {
    title: 'Win a power of my own',
    first: [
      b("Read the castle's letters and note who owes what to whom", ['search']),
      b('Keep my own counsel in the solar and watch the household', ['work'], { need: 2 }),
      b("Slip down to the square and take the village's measure", ['move'], { location: 'village_square' }),
      b("Send a quiet note to the castle's spy asking what the village whispers", ['report'], { target: 'spy_black' }),
      b('Let the stranger see a lady who listens more than she speaks', ['say', 'offer', 'help'], { target: 'player' }),
      b('Walk the market and remember the faces that look unhappy', ['move', 'search'], { location: 'village_square' }),
      b("Take tea with the village's gossips and say little", ['move', 'search'], { location: 'village_square' }),
      b('Probe my husband about who in the castle is afraid', ['say', 'interact', 'offer'], { target: 'lord_harmon', reward: 12 }),
      b('Find out what the village fears more — the Lord or the murderer', ['search', 'report'], { target: 'spy_black' }),
      b('Make myself pleasant to the stranger before anyone else does', ['offer', 'say', 'help'], { target: 'player' })
    ],
    second: [
      b('Quietly win the stranger to my side with a promise and a smile', ['offer', 'help', 'seduce', 'say'], { target: 'player' }),
      b('Offer the stranger a place in my plans before my husband can use him', ['offer', 'help'], { target: 'player' }),
      b('Buy the loyalty of a servant with kindness and a coin', ['work', 'search']),
      b('Ask the spy to watch the stranger for me', ['report'], { target: 'spy_black' }),
      b('Visit the herbalist and find out what she wants', ['offer', 'help', 'say'], { target: 'elyra' }),
      b("Find out what the stable master would trade for a noble's favour", ['offer', 'help', 'say'], { target: 'igan' }),
      b('Make sure the stranger knows I am more reasonable than my husband', ['offer', 'help', 'say'], { target: 'player' }),
      b('Gather names for a quiet following of my own', ['search', 'report', 'work'], { target: 'spy_black' }),
      b('Trade a secret with the spy for something I can use', ['report', 'offer'], { target: 'spy_black' }),
      b('Walk the square and let the villagers see a lady who might be their friend', ['move'], { location: 'village_square' })
    ],
    third: [
      b("Make the castle's men answer to me", ['report', 'help'], { target: 'spy_black' }),
      b("Win the stranger's open support in front of the village", ['offer', 'help', 'say'], { target: 'player' }),
      b("Turn the castle's own spy to my service", ['report', 'offer', 'help'], { target: 'spy_black' }),
      b('Offer the stranger a better bargain than my husband ever could', ['offer', 'help', 'seduce'], { target: 'player' }),
      b('Step into the light and let the village choose me', ['move', 'say', 'help'], { location: 'village_square' }),
      b('Outmaneuver my husband in front of his own men', ['report', 'help'], { target: 'guard_cobra' }),
      b('Make the stranger an offer he cannot refuse', ['offer', 'help', 'seduce'], { target: 'player' }),
      b('Take the reins of the household while my husband looks the other way', ['search', 'work'], { need: 2 }),
      b('Let the village crown me in all but name', ['move', 'help', 'say'], { location: 'village_square' }),
      b('Choose between the castle and the village — and claim the one I can rule', ['work', 'search', 'offer', 'help'], { target: 'player' })
    ]
  },
  elyra: {
    title: 'Be left in peace — or make them pay',
    first: [
      b('Search the village for signs of who has been turning it against me', ['search', 'found_clue', 'follow']),
      b('Grind herbs and let the village come to my door if it dares', ['work'], { need: 2 }),
      b('Go into the forest and gather what only grows in the dark', ['move'], { location: 'forest' }),
      b('Brew a remedy for the coughs and the cowards', ['work'], { need: 2 }),
      b('Listen to what the villagers say when they think I cannot hear', ['search', 'follow', 'work']),
      b('Ask the stranger why he came to Elderglen', ['say', 'offer', 'help'], { target: 'player' }),
      b('Warn the stranger not to believe every story about the herbalist', ['say', 'offer', 'help'], { target: 'player' }),
      b('Tend the nightshade and hemlock with my own hands', ['work'], { need: 2 }),
      b('Watch the road to the square for who comes and goes', ['search', 'follow']),
      b('Make the stranger an offer he might not expect from a herbalist', ['offer', 'help', 'say'], { target: 'player' })
    ],
    second: [
      b('Brew something that could silence my enemies', ['work'], { need: 2 }),
      b('Visit the square and see which faces turn away from me', ['move'], { location: 'village_square' }),
      b('Find out who is buying herbs to poison someone', ['search', 'found_clue', 'follow']),
      b('Offer the stranger a truth nobody else in the village will tell him', ['offer', 'help', 'say'], { target: 'player' }),
      b('Gather mushrooms and roots with a darker purpose', ['move', 'work'], { location: 'forest' }),
      b('Let the village know that a herbalist remembers who was unkind', ['say', 'threaten', 'lie']),
      b('Make the stranger doubt every witness in Elderglen', ['lie', 'say', 'offer'], { target: 'player' }),
      b('Follow the stranger from a distance and see where he goes', ['follow', 'hide'], { target: 'player' }),
      b('Brew a second draught — this one to make someone sleep forever', ['work'], { need: 2 }),
      b('Send the stranger away with a warning he will not forget', ['threaten', 'offer', 'say'], { target: 'player' })
    ],
    third: [
      b('Teach the village to fear the herbalist', ['threaten', 'attack', 'offer', 'lie']),
      b('Give the stranger a choice: leave Elderglen or taste my remedy', ['threaten', 'offer'], { target: 'player' }),
      b('Walk into the square with a bottle and let them wonder', ['move'], { location: 'village_square' }),
      b('Call to the old things in the forest from the edge of the trees', ['work', 'search']),
      b('Make the village pay for every suspicious look', ['threaten', 'attack', 'detain', 'offer']),
      b('Quietly settle scores with whoever has been leading the whispers', ['attack', 'threaten', 'work']),
      b('Offer the stranger a last chance to stand with me', ['offer', 'help', 'say'], { target: 'player' }),
      b('Burn the old suspicions to the ground with a single act of fear', ['threaten', 'attack', 'work']),
      b('Leave the village alive with the knowledge that I was right', ['work', 'search', 'say']),
      b('Close my door on Elderglen — or open it to whatever answers my call', ['work', 'search', 'move'], { location: 'forest' })
    ]
  },
  igan: {
    title: "Win Mira's hand",
    first: [
      b("Catch Mira's eye — speak to her, help her or offer her something at the Ram", ['say', 'help', 'offer', 'seduce'], { target: 'mira' }),
      b('Find a gift worth giving Mira — something finer than the Ram\'s cups', ['search', 'work']),
      b('Count the keys and the debts while I think of a way to impress her', ['work'], { need: 2 }),
      b('Watch Mira from across the square and work up the nerve to speak', ['follow', 'search'], { target: 'mira' }),
      b('Polish the old saddle until it shines and decide to show it to Mira', ['work', 'say', 'help'], { target: 'mira' }),
      b('Ask the stranger what women like Mira want from a man', ['say', 'offer', 'help'], { target: 'player' }),
      b('Inspect the horses and pick the one that would carry Mira away', ['work', 'search']),
      b("Bring Mira a kindness from the stables — something she didn't ask for", ['help', 'offer', 'say'], { target: 'mira' }),
      b('Keep the stables in order and wait for the evening at the Ram', ['work'], { need: 2 }),
      b('Find out whether Mira ever looks at me the way I look at her', ['follow', 'say', 'help'], { target: 'mira' })
    ],
    second: [
      b("Win Bram's tolerance before asking for Mira's hand", ['help', 'offer', 'say'], { target: 'bram' }),
      b('Do something useful for the Ram so Bram cannot call me a fool', ['help', 'offer'], { target: 'bram' }),
      b('Tell Mira plainly how I feel, even if I stammer', ['say', 'help', 'offer'], { target: 'mira' }),
      b('Ask Bram what he would want for his daughter', ['say', 'offer', 'help'], { target: 'bram' }),
      b('Offer Mira a gift she cannot refuse', ['offer', 'help', 'seduce'], { target: 'mira' }),
      b('Stay late at the Ram and watch over Mira from the corner', ['move', 'work'], { location: 'tavern' }),
      b('Make peace with Bram over a cup and a promise', ['offer', 'help', 'say'], { target: 'bram' }),
      b('Find out what the stranger wants with Mira and warn him off if needed', ['threaten', 'offer', 'say'], { target: 'player' }),
      b('Keep my temper when Bram laughs at my suit', ['say', 'help'], { target: 'bram' }),
      b('Ask Mira whether she could ever see a future at the stables', ['say', 'offer', 'help'], { target: 'mira' })
    ],
    third: [
      b('Ask Mira to leave Elderglen with me', ['seduce', 'offer', 'help'], { target: 'mira' }),
      b("Ask Bram for Mira's hand in front of the whole taproom", ['say', 'offer', 'help'], { target: 'bram' }),
      b('Give Mira the reins and a road out of this village', ['offer', 'help', 'seduce'], { target: 'mira' }),
      b('Settle my debts and stand ready to leave with Mira', ['work'], { need: 2 }),
      b('Stand up to anyone who tries to keep Mira here against her will', ['threaten', 'offer', 'help']),
      b('Make Mira an offer that includes a horse, a road and a new life', ['offer', 'help', 'seduce'], { target: 'mira' }),
      b('Let Bram see that I am the man his daughter would be safe with', ['say', 'help', 'offer'], { target: 'bram' }),
      b('Wait for Mira at the edge of the forest with a saddled horse', ['move'], { location: 'forest' }),
      b("Take Mira's hand and walk out of the Ram together", ['help', 'offer', 'seduce'], { target: 'mira' }),
      b('Choose Mira over the stables, whatever it costs', ['say', 'help', 'offer', 'seduce'], { target: 'mira' })
    ]
  },
  guards: {
    title: "Earn the Lord's favour",
    first: [
      b('Find a suspect the Lord will accept', ['search', 'found_clue', 'follow', 'detain']),
      b('Walk the square and remember new faces', ['search', 'work']),
      b('Question the stranger about where he was last night', ['say', 'offer', 'threaten'], { target: 'player' }),
      b('Keep the crime scene clear of gossips and drunks', ['search', 'work', 'threaten']),
      b('Report what the village is saying to the Lord', ['report'], { target: 'lord_harmon' }),
      b('Check the alleys and the square for anything the killer dropped', ['search', 'found_clue']),
      b('Ask around the Ram what passed between Mira and the dead man', ['search', 'work', 'say']),
      b('Keep my eyes open for anyone who looks too calm', ['search', 'follow']),
      b('Let the stranger know a guard is watching him', ['say', 'threaten', 'offer'], { target: 'player' }),
      b('Take a statement from whoever found the body', ['say', 'offer', 'help'], { target: 'player' })
    ],
    second: [
      b('Make the suspect talk — or bring them before the Lord', ['detain', 'report', 'threaten', 'accuse']),
      b('Bring the stranger before the Lord for questioning', ['detain', 'report', 'threaten'], { target: 'player' }),
      b("Report the stranger's movements to the Lord", ['report'], { target: 'lord_harmon' }),
      b('Rough up a witness who is holding back', ['threaten', 'detain']),
      b('Search the tavern rooms for the missing ledger', ['search', 'found_clue']),
      b("Keep the Lord's peace in the square while the village panics", ['work', 'search']),
      b('Ask the stranger what he knows about the dead man\'s enemies', ['say', 'offer'], { target: 'player' }),
      b('Have a drink at the Ram and listen to what slips', ['work', 'search']),
      b('Put the fear of the Lord into anyone loitering near the square', ['threaten', 'detain', 'say']),
      b('Ask the guard captain what kind of culprit the Lord wants', ['report'], { target: 'guard_cobra' })
    ],
    third: [
      b("Earn a place in the Lord's favour", ['report', 'offer', 'help'], { target: 'lord_harmon' }),
      b('Deliver a culprit to the Lord and claim the credit', ['report', 'detain', 'offer'], { target: 'lord_harmon' }),
      b("Arrest the stranger in the Lord's name", ['detain', 'report', 'threaten'], { target: 'player' }),
      b('Make the Lord see that I am the one who keeps his village quiet', ['report', 'work', 'search'], { target: 'lord_harmon' }),
      b('Stand before the Lord with a confession in hand', ['report'], { target: 'lord_harmon' }),
      b("Serve the Lord's justice on whoever the village fears most", ['detain', 'attack', 'threaten']),
      b('Bring order to the square with a hard hand and a clear report', ['work', 'report'], { target: 'lord_harmon' }),
      b('Take the credit for solving the murder — or for ending the panic', ['report', 'offer', 'detain'], { target: 'lord_harmon' }),
      b('Ask the Lord for a reward and a place at court', ['offer', 'report', 'say'], { target: 'lord_harmon' }),
      b('Show the whole village what loyalty to the Lord looks like', ['report', 'work', 'say'], { target: 'lord_harmon' })
    ]
  },
  spies: {
    title: "Serve the castle's version of events",
    first: [
      b('Listen for the juiciest rumour in the village', ['work', 'search', 'follow']),
      b('Sit in the Ram and let the drinks loosen tongues', ['work', 'say']),
      b('Follow anyone who leaves the square in a hurry', ['follow', 'search']),
      b('Check the square for what people leave behind when they whisper', ['search']),
      b('Ask the stranger harmless questions about where he came from', ['say', 'offer', 'help'], { target: 'player' }),
      b('Keep a friendly face at the Ram and remember every name', ['work', 'say', 'help']),
      b('Find out what the villagers think of the Lord', ['search', 'work', 'say']),
      b('Send a first quiet report to the castle', ['report'], { target: 'lord_harmon' }),
      b('Let the stranger think I am on his side', ['say', 'offer', 'help'], { target: 'player' }),
      b("Watch the herbalist's shack and see who knocks after dark", ['search', 'follow', 'hide'])
    ],
    second: [
      b('Turn the stranger\'s questions into a story that suits the castle', ['lie', 'say', 'offer'], { target: 'player' }),
      b("Buy the herbalist's silence with a kind word and a coin", ['offer', 'help', 'say'], { target: 'elyra' }),
      b('Drop a word in the Ram that the murderer is a stranger', ['say', 'lie', 'rumor']),
      b('Make the stable master distrust the stranger', ['say', 'offer', 'help'], { target: 'igan' }),
      b('Find out what Mira knows and who she would tell', ['say', 'offer', 'help'], { target: 'mira' }),
      b("Shadow the stranger and learn where he goes", ['follow', 'search'], { target: 'player' }),
      b('Plant a small doubt about the stranger in the right ear', ['lie', 'say', 'offer']),
      b('Make sure the Lord hears the village is calm and grateful', ['report'], { target: 'lord_harmon' }),
      b('Watch who the stranger speaks to and remember it', ['follow', 'say', 'search'], { target: 'player' }),
      b('Trade a favour for the latest gossip from the Ram', ['offer', 'help', 'say'])
    ],
    third: [
      b("Carry the village's mood back to the castle", ['report'], { target: 'lord_harmon' }),
      b("Report the stranger's every move to the Lord", ['report'], { target: 'lord_harmon' }),
      b("Make sure the castle's version is the one the village remembers", ['lie', 'say', 'rumor']),
      b('Deliver a name to the Lord — any name that fits', ['report', 'lie', 'offer'], { target: 'lord_harmon' }),
      b('Turn the village against the stranger with a smile and a whisper', ['lie', 'say', 'offer'], { target: 'player' }),
      b('Tell the Lord exactly what he wants to hear', ['report'], { target: 'lord_harmon' }),
      b("Finish the stranger's reputation in Elderglen", ['lie', 'rumor', 'threaten', 'say'], { target: 'player' }),
      b('Hand the Lord a culprit wrapped in a bow', ['report', 'detain', 'lie'], { target: 'lord_harmon' }),
      b('Be the one the castle trusts with the truth', ['report', 'offer', 'help'], { target: 'lord_harmon' }),
      b('Let the village believe it chose its own truth', ['lie', 'say', 'work'], { need: 2 })
    ]
  },
  rebels: {
    title: "Weaken the Lord's grip on the village",
    first: [
      b('Watch the roads and learn who comes and goes', ['search', 'follow', 'hide', 'work']),
      b('Hide by the square and listen to what the villagers fear', ['hide', 'search']),
      b("Test the stranger — is he the Lord's man or nobody's?", ['say', 'offer', 'help'], { target: 'player' }),
      b("Gather what we can from the forest before the Lord's men find it", ['move', 'search'], { location: 'forest' }),
      b('Ask the villagers what they would risk for a different Lord', ['search', 'say', 'offer']),
      b('Keep watch on the castle road and count the guards', ['search', 'follow', 'work']),
      b('Tell the stranger the village has a long memory', ['say', 'offer', 'help'], { target: 'player' }),
      b('Share a meal with the poor and listen to their troubles', ['help', 'offer', 'say']),
      b("Scout the Lord's stables for a way in", ['search', 'hide']),
      b('Send a first report to the Boss — if a way can be found', ['report'], { target: 'rebel_boss' })
    ],
    second: [
      b("Report what I've seen to the Boss", ['report'], { target: 'rebel_boss' }),
      b("Carry the stranger's words back to the camp", ['report', 'say'], { target: 'rebel_boss' }),
      b("Win the stranger as a friend of the village's poor", ['offer', 'help', 'say'], { target: 'player' }),
      b("Steal a little of the Lord's grain for the hungry", ['steal', 'work']),
      b("Make sure the Lord's guards learn nothing from the villagers", ['threaten', 'lie', 'say']),
      b('Find out who would stand with us if the square rose', ['search', 'say', 'help']),
      b('Leave a sign for the poor that someone is watching over them', ['hide', 'lie', 'say', 'work']),
      b("Report the guards' patrol times to the Boss", ['report'], { target: 'rebel_boss' }),
      b('Ask the stranger what he would do if the village rose', ['say', 'offer', 'help'], { target: 'player' }),
      b("Test the tavern's doors and windows for a quiet meeting", ['search', 'hide', 'work'])
    ],
    third: [
      b("Strike a blow for the village's freedom", ['attack', 'threaten', 'steal', 'lie']),
      b("Deliver the Lord's weakness to the Boss", ['report'], { target: 'rebel_boss' }),
      b('Stand with the villagers when the square fills', ['help', 'say', 'offer'], { need: 2 }),
      b('Make the stranger choose: the Lord or the village', ['offer', 'threaten', 'say'], { target: 'player' }),
      b("Sabotage the Lord's grip on the square", ['attack', 'threaten', 'steal', 'work']),
      b('Bring the Boss word that the village is ready', ['report'], { target: 'rebel_boss' }),
      b('Show the poor that the rebels keep their promises', ['help', 'offer', 'say']),
      b("Send the Lord's men chasing shadows", ['lie', 'hide', 'rumor', 'say']),
      b('Stand in the square and say aloud what everyone whispers', ['say', 'threaten', 'help'], { need: 2 }),
      b('Give the signal for the village to rise', ['attack', 'threaten', 'say'])
    ]
  },
  rebel_boss: {
    title: 'Decide whether Elderglen rises',
    first: [
      b("Take the village's pulse from the edge of the forest", ['search', 'follow', 'hide']),
      b('Ask the stranger what he thinks of the Lord', ['say', 'offer', 'help'], { target: 'player' }),
      b('Send a scout to watch the roads', ['report'], { target: 'rebel_rogue' }),
      b('Weigh whether the village is ready to rise', ['work', 'search'], { need: 2 }),
      b("Test the stranger's courage with a careful question", ['say', 'offer', 'help'], { target: 'player' }),
      b('Let the poor know the forest listens', ['say', 'offer', 'help']),
      b('Count what we have hidden away for a hard winter', ['work', 'search']),
      b('Watch who the Lord sends to the square', ['search', 'follow']),
      b('Ask the stranger if he would join a village that fought back', ['say', 'offer', 'help'], { target: 'player' }),
      b("Hear the villagers' fears before deciding anything", ['search', 'say', 'help'])
    ],
    second: [
      b('Win the tavern and the poor to my side', ['offer', 'help', 'say'], { need: 2 }),
      b('Send word to the Ram that the rebels remember their friends', ['report'], { target: 'rebel_rogue' }),
      b('Offer the stranger a place in whatever comes next', ['offer', 'help', 'say'], { target: 'player' }),
      b("Have the rebels watch the Lord's guard captain", ['report', 'search'], { target: 'rebel_rogue' }),
      b('Make sure the villagers know they are not alone', ['help', 'say', 'offer']),
      b('Ask the stranger to carry a message where we cannot go', ['offer', 'help', 'say'], { target: 'player' }),
      b("Test the Lord's grip by a small act of defiance", ['attack', 'threaten', 'steal', 'say']),
      b('Hide the camp deeper in the forest', ['hide', 'work']),
      b('Gather the poor and the bold for a quiet word', ['help', 'say', 'offer']),
      b('Make the stranger choose a side before the night ends', ['offer', 'threaten', 'say'], { target: 'player' })
    ],
    third: [
      b('Give the word and watch the Lord\'s grip break', ['attack', 'threaten', 'report', 'say']),
      b('Lead the village into the square', ['move', 'say', 'help'], { location: 'village_square' }),
      b('Tell the stranger it is time to stand or leave', ['offer', 'say', 'threaten'], { target: 'player' }),
      b('Have the rebels cut the castle road', ['report'], { target: 'rebel_rogue' }),
      b('Make the Lord answer to the village', ['attack', 'threaten', 'say', 'follow']),
      b('Stand before the villagers and let them decide', ['say', 'help', 'offer'], { need: 2 }),
      b('Reward those who stood with us when it mattered', ['help', 'offer', 'say']),
      b('Send the stranger into the square as our voice', ['offer', 'help', 'say'], { target: 'player' }),
      b('Burn the old writs and declare the village free', ['attack', 'threaten', 'work', 'say']),
      b('Win or lose, make sure Elderglen remembers the day it rose', ['say', 'help', 'attack', 'threaten'], { need: 2 })
    ]
  },
  hands: {
    title: "Keep in the master's good graces",
    first: [
      b("Keep working and stay in the master's good graces", ['work', 'help']),
      b('Do whatever Igan asks before he shouts', ['help', 'offer', 'say'], { target: 'igan' }),
      b('Muck the stalls and count the feed before anyone notices', ['work'], { need: 2 }),
      b("Listen to the stable gossip about the master's debts", ['work', 'search']),
      b("Keep out of the stranger's way and keep working", ['work'], { need: 2 }),
      b('Run an errand into the village for the stable', ['move', 'search'], { location: 'village_square' }),
      b('Check the horses and the saddles before the master rides out', ['search', 'work']),
      b('Ask Igan if there is anything he needs done', ['say', 'offer', 'help'], { target: 'igan' }),
      b("Watch the master's ledger without touching it", ['search', 'work']),
      b('Keep my head down and let the day pass quietly', ['work'], { need: 2 })
    ],
    second: [
      b('Do whatever Igan asks before he shouts', ['help', 'offer', 'say'], { target: 'igan' }),
      b('Lean on Bram about the debt the way the master wants', ['threaten', 'offer', 'say'], { target: 'bram' }),
      b('Stay near Igan and look useful', ['help', 'follow', 'work'], { target: 'igan' }),
      b("Carry the stable's message to the Ram", ['move', 'offer', 'help'], { location: 'tavern' }),
      b('Make sure nothing goes missing from the stables today', ['work', 'search']),
      b("Take the master's side when someone laughs at him", ['say', 'threaten', 'help'], { target: 'igan' }),
      b('Help the stable hands finish before dark', ['help', 'work', 'say']),
      b('Ask the stranger what business he has with Igan', ['say', 'offer', 'help'], { target: 'player' }),
      b("Polish the master's boots and keep my opinions to myself", ['work'], { need: 2 }),
      b('Make sure the horses are ready if the master leaves in a hurry', ['work', 'search'])
    ],
    third: [
      b('Get paid and keep my head down', ['work', 'say'], { need: 2 }),
      b('Stand by Igan when the village turns on him', ['help', 'say', 'threaten'], { target: 'igan' }),
      b('Make sure the master knows who stayed loyal', ['say', 'help', 'work'], { target: 'igan' }),
      b("Collect what I'm owed and leave the rest to the master", ['work', 'offer', 'say'], { target: 'igan' }),
      b('Show the stranger the stables are not to be trifled with', ['threaten', 'say', 'attack'], { target: 'player' }),
      b('Do the job so well nobody can say a word against me', ['work'], { need: 2 }),
      b("Leave the master's service with a full purse and a straight back", ['work', 'say'], { target: 'igan' }),
      b('Be the one the master trusts when the dust settles', ['help', 'say', 'work'], { target: 'igan' }),
      b("Finish the night's work and keep the doors bolted", ['work', 'search'], { need: 2 }),
      b('Make the stables ready for whatever the master does next', ['work', 'help', 'say'], { target: 'igan' })
    ]
  },
  locals: {
    title: 'Be the voice everyone listens to',
    first: [
      b('Work the room for a story worth retelling', ['say', 'work', 'help']),
      b('Listen for the juiciest thing said at the bar', ['work', 'search']),
      b("Ask the stranger what news he brings from the city", ['say', 'offer', 'help'], { target: 'player' }),
      b("Polish a joke about the Lord's tax collectors", ['work', 'say']),
      b('Find out who in the Ram is hiding a good story', ['search', 'say', 'help']),
      b('Warm up the crowd with a tale of the old days', ['say', 'work'], { need: 2 }),
      b('Buy a round and let the tongues wag', ['offer', 'help', 'say'], { target: 'player' }),
      b('Watch the room and pick the moment to speak', ['work', 'search']),
      b('Ask Bram for the gossip he is too careful to repeat', ['say', 'offer', 'help'], { target: 'bram' }),
      b('Turn the murder into a story with a hook and a laugh', ['work', 'say'])
    ],
    second: [
      b("Turn the village's fear into the rumour of the day", ['rumor', 'lie', 'say']),
      b("Tell the stranger's story before the stranger can", ['say', 'lie', 'offer'], { target: 'player' }),
      b("Make the whole taproom laugh at the Lord's men", ['say', 'lie', 'work'], { need: 2 }),
      b('Find out what Mira is hiding and make a tale of it', ['say', 'offer', 'help'], { target: 'mira' }),
      b('Test a new story on the stranger', ['say', 'offer', 'help'], { target: 'player' }),
      b("Make the square ring with last night's gossip", ['move', 'say'], { location: 'village_square' }),
      b('Give the crowd a villain they can hiss at', ['lie', 'say', 'rumor']),
      b("Trade a joke for a secret with the castle's spy", ['say', 'lie', 'work']),
      b("Keep the stranger's glass full so the stories keep coming", ['offer', 'help', 'say'], { target: 'player' }),
      b('Make the taproom hang on every word', ['say', 'work'], { need: 2 })
    ],
    third: [
      b('Make sure everyone in the Ram knows my name', ['say', 'offer', 'help'], { need: 2 }),
      b("Turn the whole village's fear into one story they all repeat", ['say', 'rumor', 'lie'], { need: 2 }),
      b("Put the stranger at the center of the best tale Elderglen has heard", ['say', 'lie', 'offer', 'help'], { target: 'player' }),
      b("Make the Lord's men a laughingstock in the square", ['move', 'say'], { location: 'village_square', need: 2 }),
      b('Be the one who decides what the village believes tonight', ['say', 'lie', 'work'], { need: 2 }),
      b('Have the last word on the murder before the night is out', ['say', 'offer', 'help'], { need: 2 }),
      b('Stand on a bench and tell the village what it already fears', ['say', 'work'], { need: 2 }),
      b("Let the stranger buy the next round in exchange for a legend", ['offer', 'help', 'say'], { target: 'player' }),
      b('Keep the taproom laughing until the fear turns to courage', ['say', 'help', 'work'], { need: 2 }),
      b('Leave them wanting the next story — and knowing who tells it', ['say', 'work'], { need: 2 })
    ]
  },
  spirits: {
    title: 'Guard the old power of the forest',
    first: [
      b("Drift between the trees and listen to the village's fears", ['work', 'search', 'hide']),
      b('Watch the stranger from the edge of the forest', ['search', 'follow', 'hide'], { target: 'player' }),
      b('Let the mist gather where the old roots run deep', ['work', 'search'], { need: 1 }),
      b('Whisper to the herbalist that the old things remember her', ['say', 'offer', 'help'], { target: 'elyra' }),
      b("Test the stranger's dreams with a soft, cold touch", ['say', 'offer', 'lie'], { target: 'player' }),
      b('Tend the forgotten stones beneath the trees', ['work', 'search'], { need: 2 }),
      b('Follow the sound of running water under the roots', ['search', 'follow']),
      b('Make the birds go quiet when the stranger passes', ['hide', 'follow', 'lie'], { target: 'player' }),
      b('Count the seasons the village has forgotten', ['work'], { need: 2 }),
      b('Let Elyra feel that something old is listening', ['say', 'help', 'offer'], { target: 'elyra' })
    ],
    second: [
      b('Nudge the herbalist toward the power sleeping under the forest', ['say', 'offer', 'help'], { target: 'elyra' }),
      b('Unsettle the stranger with a voice he cannot place', ['lie', 'say', 'threaten'], { target: 'player' }),
      b('Rattle the shutters of the houses nearest the wood', ['work', 'threaten', 'lie']),
      b('Draw the mist deeper into the village streets', ['move', 'work'], { location: 'village_square' }),
      b('Make the villagers dream of the drowned bells under the lake', ['lie', 'work', 'say']),
      b('Offer the stranger a bargain he will hear in his sleep', ['offer', 'lie', 'say'], { target: 'player' }),
      b('Answer the herbalist when she calls upon the old powers', ['help', 'say', 'offer'], { target: 'elyra' }),
      b('Make the forest feel wrong to anyone who steps off the path', ['work', 'hide', 'search']),
      b('Send a shadow across the square at noon', ['move', 'hide', 'lie'], { location: 'village_square' }),
      b('Choose one villager and whisper until they cannot sleep', ['lie', 'say', 'threaten'])
    ],
    third: [
      b('Rouse the old power when the forest is threatened', ['attack', 'threaten', 'report']),
      b('Make the village remember what slept beneath the roots', ['lie', 'say', 'work'], { need: 2 }),
      b("Bring the stranger to the forest's edge and show him what waits", ['offer', 'threaten', 'say'], { target: 'player' }),
      b("Answer Elyra's call and let the old things rise", ['help', 'say', 'work'], { target: 'elyra', need: 2 }),
      b('Turn the square cold and silent with a single breath', ['move', 'hide', 'lie'], { location: 'village_square' }),
      b('Break the peace of every house that forgot the old ways', ['threaten', 'lie', 'attack', 'work']),
      b('Let the lake give back what it has been keeping', ['work', 'search', 'say']),
      b('Drive the stranger out of the forest with fear in his bones', ['threaten', 'attack', 'say'], { target: 'player' }),
      b('Leave the village changed by what it glimpsed in the dark', ['lie', 'say', 'work'], { need: 2 }),
      b('Wake the oldest thing under the forest when the time is right', ['work', 'search', 'say'], { need: 2 })
    ]
  },
  seeker: {
    title: 'Get to the bottom of it',
    first: [
      b('Look for clues where nobody thinks to look', ['search', 'found_clue', 'follow']),
      b('Ask a careful question and listen to the answer', ['say', 'offer', 'help'], { target: 'player' }),
      b('Watch the people who look too calm', ['follow', 'search']),
      b('Go over what I already know and find the gap', ['work', 'search']),
      b('Find out who benefits from the murder', ['search', 'say', 'offer']),
      b('Follow a hunch through the alleys and side doors', ['search', 'follow', 'hide']),
      b('Ask the stranger what he has seen since he arrived', ['say', 'offer', 'help'], { target: 'player' }),
      b('Listen for the name people avoid saying', ['search', 'work', 'say']),
      b('Check the places the guards forget to watch', ['search', 'hide']),
      b('Make a quiet list of everyone who had a reason', ['work', 'search'])
    ],
    second: [
      b('Question whoever knows more than they admit', ['offer', 'threaten', 'say']),
      b('Test a suspect with a question they are not ready for', ['say', 'offer', 'threaten'], { target: 'player' }),
      b('Get the witness alone and press for the truth', ['follow', 'offer', 'threaten']),
      b('Follow the trail everyone else calls a dead end', ['search', 'found_clue', 'follow']),
      b('Trade a favour for a secret', ['offer', 'help', 'say']),
      b('Make the guilty one nervous enough to slip', ['follow', 'say', 'threaten']),
      b('Ask the stranger to help me look where I cannot go alone', ['offer', 'help', 'say'], { target: 'player' }),
      b('Compare what the villagers say with what they do', ['search', 'say', 'follow']),
      b('Find the one person who was not where they claimed', ['search', 'follow']),
      b('Put the pieces together where no one can hear', ['work', 'search'])
    ],
    third: [
      b('Name the culprit and see them answer for it', ['accuse', 'detain', 'report']),
      b('Make them pay for what they did, one way or another', ['attack', 'threaten', 'detain', 'accuse']),
      b('Bring the stranger into the reckoning — or out of it', ['offer', 'threaten', 'say'], { target: 'player' }),
      b('Lay the whole truth before the village', ['say', 'report', 'accuse']),
      b('Settle the score and walk away clean', ['attack', 'threaten', 'offer', 'move']),
      b('See the case closed and the guilty punished', ['accuse', 'detain', 'report', 'attack']),
      b('Make sure nobody can bury the truth again', ['say', 'report', 'work']),
      b('Stand before the village with the answer', ['say', 'help', 'offer']),
      b('Choose mercy or revenge — and act on it', ['offer', 'help', 'attack', 'threaten']),
      b('Bring the whole business to an end, whatever it takes', ['accuse', 'attack', 'threaten', 'report', 'detain'])
    ]
  }
};

function resolvePoolKey(id, base = {}, profileType = 'standing') {
  if (POOLS[id]) return id;
  if (/^guard_/.test(id)) return 'guards';
  if (/^spy_/.test(id)) return 'spies';
  if (/^rebel_/.test(id)) return 'rebels';
  if (/^hand_/.test(id)) return 'hands';
  if (/^(local_|.*heckler|.*comedian)/.test(id)) return 'locals';
  if (/^spirit_/.test(id)) return 'spirits';
  switch (profileType) {
    case 'favor': return 'guards';
    case 'protect_tavern': return 'bram';
    case 'wealth': return 'mira';
    case 'woo': return 'igan';
    case 'standing': return 'locals';
    case 'investigate': case 'vengeance': return 'seeker';
    default: return 'locals';
  }
}
function poolStats(key) {
  const p = POOLS[key];
  if (!p) return null;
  return { first: p.first.length, second: p.second.length, third: p.third.length, combinations: p.first.length * p.second.length * p.third.length };
}
// Deterministic pick: seed + character id → one of 1000 combinations (10 first × 10 second × 10 third).
function pickPlanFor(id, base = {}, profileType = 'standing', seed = 0) {
  const key = resolvePoolKey(id, base, profileType);
  const pool = POOLS[key];
  const rng = rngFor(Number.isFinite(Number(seed)) ? Number(seed) : 0, 'planpool', key + ':' + id);
  const first = Math.min(pool.first.length - 1, Math.floor(rng() * pool.first.length));
  const second = Math.min(pool.second.length - 1, Math.floor(rng() * pool.second.length));
  const third = Math.min(pool.third.length - 1, Math.floor(rng() * pool.third.length));
  const chosen = [pool.first[first], pool.second[second], pool.third[third]].map(x => ({ ...x, advanceOn: [...x.advanceOn], availableTurn: 0 }));
  const plan = makePlan(pool.title, chosen);
  plan.source = 'pool';
  plan.pool = key;
  plan.variant = { first, second, third };
  plan.variants = { first: pool.first.length, second: pool.second.length, third: pool.third.length };
  return plan;
}

// ---------------------------------------------------------------------------
// Runtime: active beat, LLM-authored plan (Start Agent), adaptation, deterministic progress
// ---------------------------------------------------------------------------
function activeBeat(plan) {
  if (!plan || plan.completed || !plan.activeBeatId) return null;
  return plan.beats.find(b => b.id === plan.activeBeatId) || null;
}
function pendingBeats(plan) {
  return plan ? plan.beats.filter(b => b.status === 'pending') : [];
}

function buildLlmPlan(state, args = {}, ch = null) {
  const title = str(args.title || 'A private design', 90);
  const rows = Array.isArray(args.beats) ? args.beats.slice(0, 4) : [];
  if (rows.length < 2) throw new Error('SET_NPC_PLAN needs 2-4 beats');
  const list = [];
  for (const row of rows) {
    const intent = str(row && row.intent, 160);
    if (intent.length < 6) throw new Error('plan beat intent too short');
    const advanceOn = normalizeAdvanceOn(row && row.advanceOn);
    if (!advanceOn.length) throw new Error('plan beat needs valid advanceOn (e.g. ["offer","help"])');
    let target = null;
    if (row.target !== undefined && row.target !== null && row.target !== '') {
      if (!isKnownCharacterId(state, row.target)) throw new Error('unknown plan target ' + row.target);
      target = row.target;
    }
    let location = null;
    if (row.location !== undefined && row.location !== null && row.location !== '') {
      location = normalizeLoc(row.location);
      if (!location) throw new Error('unknown plan location ' + row.location);
    }
    list.push(beat(intent, advanceOn, { target, location, need: row.need, reward: row.reward }));
  }
  const plan = makePlan(title, list);
  plan.source = 'llm';
  return plan;
}

function adaptActiveBeat(state, ch, args = {}) {
  const plan = ch && ch.plan;
  const b = activeBeat(plan);
  if (!b) return { ok: false, reason: 'the plan is already complete' };
  const intent = str(args.intent, 160);
  if (intent.length < 6) return { ok: false, reason: 'intent must be a real sentence (>=6 chars)' };
  const tags = normalizeAdvanceOn(args.advanceOn);
  if (tags.length) b.advanceOn = tags; // invalid/omitted tags keep the current recognized deed(s)
  if (Object.prototype.hasOwnProperty.call(args, 'target')) {
    const raw = args.target;
    if (raw === null || raw === '' || raw === 'none' || raw === 'null') b.target = null;
    else if (raw === 'player' || isKnownCharacterId(state, raw)) b.target = raw;
    // unknown target: keep the previous one rather than fail the agent's whole turn
  }
  if (Object.prototype.hasOwnProperty.call(args, 'location')) {
    const raw = args.location;
    if (raw === null || raw === '' || raw === 'none' || raw === 'null') b.location = null;
    else { const loc = normalizeLoc(raw); if (loc) b.location = loc; }
  }
  if (args.need !== undefined) b.need = clampInt(args.need, 1, 3, b.need);
  b.intent = intent;
  b.count = 0;
  b.adapted = true;
  b.adaptReason = str(args.reason || '', 160);
  b.adaptedTurn = state.meta.turn;
  b.blockedReason = null;
  b.availableTurn = state.meta.turn; // an adapted intent may be acted on in the same turn (ADAPT_PLAN runs before actions)
  plan.adapted = true;
  plan.lastAdaptedTurn = state.meta.turn;
  return {
    ok: true, beat: b,
    event: {
      type: 'PLAN_ADAPTED', actor: ch.id, location: ch.location, visibility: 'private:' + ch.id,
      payload: { npc: ch.id, beatId: b.id, intent: b.intent, advanceOn: b.advanceOn, target: b.target, location: b.location, reason: b.adaptReason }
    }
  };
}

// True when the character is already where the active beat can be pursued (with its target, or at its place).
// In that case the daily routine does not drag them away: an LLM-chosen position made for the storyline persists.
function isAtPlanOpportunity(state, ch) {
  const b = activeBeat(ch && ch.plan);
  if (!b) return false;
  if ((b.availableTurn || 0) > state.meta.turn) return false;
  if (b.location && ch.location === b.location) return true;
  if (b.target === 'player') return state.player.location === ch.location;
  if (b.target) {
    const t = state.characters[b.target]; // off-stage contacts cannot be met in a scene
    return !!(t && !t.offscreen && t.status === 'alive' && t.location === ch.location);
  }
  return false;
}

// Called at the start of each turn: surface targets that can no longer be pursued.
function planTargetFor(state, targetId) {
  if (targetId === 'player') return state.player;
  return (state.characters && state.characters[targetId]) || (state.offscreen && state.offscreen[targetId]) || null;
}
function refreshPlanForTurn(state, ch) {
  const p = ch && ch.plan; const b = activeBeat(p);
  if (!b) return;
  let reason = null;
  if (b.target && b.target !== 'player') {
    const t = planTargetFor(state, b.target);
    if (!t) reason = 'target is gone';
    else if (t.status && t.status !== 'alive') reason = t.name + ' is ' + t.status;
  }
  b.blockedReason = reason;
}

// Translate an executed character tool into plan-recognized action tags + target.
function describeAction(tool, args, res) {
  const r = (res && res.result) || {};
  const tags = [];
  let target = null;
  switch (tool) {
    case 'WORK': tags.push('work'); if (r.onRoutine) tags.push('work_routine'); break;
    case 'MOVE': if (r.from !== r.to) { tags.push('move'); target = r.to; } break;
    case 'SEARCH': if (r.success) { tags.push('search'); if (Array.isArray(r.found) && r.found.length) tags.push('found_clue'); } break;
    case 'SAY': tags.push('say'); break;
    case 'SHARE_RUMOR': tags.push('rumor'); break;
    case 'LIE': tags.push('lie'); break;
    case 'OFFER': if (r.success) { tags.push('offer'); target = r.target || null; } break;
    case 'SEDUCE': if (r.success) { tags.push('seduce'); target = r.target || null; } break;
    case 'HELP': tags.push('help'); target = r.target || null; break;
    case 'THREATEN': if (r.success) { tags.push('threaten'); target = r.target || null; } break;
    case 'STEAL': if (r.success) { tags.push('steal'); target = (args && args.target) || null; } break;
    case 'ATTACK': if (r.damage > 0 || r.hit) { tags.push('attack'); target = (args && args.target) || r.target || null; } break;
    case 'REPORT': tags.push('report'); target = r.to || null; break;
    case 'DETAIN': if (r.arrested) { tags.push('detain'); target = r.target || null; } break;
    case 'ACCUSE': if (r.arrested) { tags.push('accuse'); target = r.target || null; } break;
    case 'CONFESS': tags.push('confess'); break;
    case 'FOLLOW': tags.push('follow'); target = r.target || null; break;
    case 'HIDE': tags.push('hide'); break;
    case 'WAIT': tags.push('wait'); break;
    case 'INTERACT': tags.push('interact'); break;
  }
  return { tags, target };
}

// Progress the active beat by one matching action. Returns event descriptors and goal progress to grant.
function onCharacterAction(state, ch, tool, args, res) {
  const plan = ch && ch.plan;
  const b = activeBeat(plan);
  if (!b) return null;
  if ((b.availableTurn || 0) > state.meta.turn) return null; // the next beat rests for one full turn before it can progress
  const act = describeAction(tool, args, res);
  if (!act.tags.length) return null;
  if (!act.tags.some(t => b.advanceOn.includes(t))) return null;
  if (b.target && act.target && act.target !== b.target) return null;
  if (tool === 'MOVE' && b.location && act.target !== b.location) return null;
  // SAY has no explicit target argument in practice: when a beat names a target, the speech only counts if that target is in the same scene.
  if (tool === 'SAY' && b.target) {
    if (b.target === 'player') { if (state.player.location !== ch.location) return null; }
    else { const t = state.characters[b.target]; if (!t || t.offscreen || t.status !== 'alive' || t.location !== ch.location) return null; }
  }
  if (tool === 'REPORT' && b.target && act.target !== b.target) return null;
  b.count = (b.count || 0) + 1;
  if (b.count < (b.need || 1)) return { events: [], progress: 0, progressed: true };
  b.status = 'done';
  b.count = b.need || 1;
  const events = [];
  let progress = b.reward || 12;
  const next = plan.beats.find(x => x.status === 'pending') || null;
  events.push({
    type: 'PLAN_BEAT', actor: ch.id, location: ch.location, visibility: 'private:' + ch.id,
    payload: { npc: ch.id, beatId: b.id, intent: b.intent, next: next ? next.intent : null }
  });
  if (next) {
    // Leave a full turn of ordinary life between beats: the next beat cannot be worked on until turn+2.
    next.status = 'active'; next.blockedReason = null; next.availableTurn = state.meta.turn + 2; plan.activeBeatId = next.id;
  } else {
    plan.completed = true; plan.completedTurn = state.meta.turn; plan.activeBeatId = null;
    progress += 10; // finishing the whole storyline is worth extra
    events.push({
      type: 'PLAN_COMPLETE', actor: ch.id, location: ch.location, visibility: 'private:' + ch.id,
      payload: { npc: ch.id, title: plan.title }
    });
  }
  return { events, progress, progressed: true, beatDone: b.id, planComplete: !!plan.completed };
}

// Lord and Lady Harmon may interrogate each other in their storylines — but only one direction per turn.
// Returns the spouse id if this action counts as an interrogation of the spouse, else null.
const SPOUSE_OF = { lord_harmon: 'lady_harmon', lady_harmon: 'lord_harmon' };
const SPOUSE_INTERROGATION_TOOLS = new Set(['SAY', 'INTERACT', 'THREATEN', 'OFFER', 'DETAIN', 'ACCUSE', 'ATTACK']);
function spouseInterrogation(state, actorId, tool, args = {}) {
  const spouse = SPOUSE_OF[actorId]; if (!spouse) return null;
  const me = state.characters && state.characters[actorId];
  const sp = state.characters && state.characters[spouse];
  if (!me || !sp || me.status !== 'alive' || sp.status !== 'alive') return null;
  if (args && args.target === spouse && SPOUSE_INTERROGATION_TOOLS.has(tool)) return spouse;
  if (tool === 'SAY' && me.location === sp.location) {
    const b = activeBeat(me.plan);
    if (b && b.target === spouse) return spouse;
  }
  return null;
}

// Compact plan view for observations / UI / history.
function planView(plan, turn = Infinity) {
  if (!plan) return null;
  const b = activeBeat(plan);
  return {
    title: plan.title,
    active: b ? {
      id: b.id, intent: b.intent, advanceOn: [...b.advanceOn], target: b.target, location: b.location,
      need: b.need, count: b.count, blocked: !!b.blockedReason, blockedReason: b.blockedReason || null,
      adapted: !!b.adapted, adaptReason: b.adaptReason || '',
      ready: turn >= (b.availableTurn || 0), availableTurn: b.availableTurn || 0
    } : null,
    upcoming: pendingBeats(plan).map(x => x.intent),
    completed: !!plan.completed,
    done: plan.beats.filter(x => x.status === 'done').length,
    total: plan.beats.length,
    adapted: !!plan.adapted,
    variant: plan.variant || null
  };
}
function planSummary(plan) {
  if (!plan) return null;
  const b = activeBeat(plan);
  return {
    title: plan.title, active: b ? b.intent : null, target: b ? b.target : null,
    done: plan.beats.filter(x => x.status === 'done').length, total: plan.beats.length,
    complete: !!plan.completed, adapted: !!plan.adapted, blocked: !!(b && b.blockedReason)
  };
}

module.exports = {
  PLAN_ACTIONS, PLAN_ACTION_SET, LOC_IDS, normalizeAdvanceOn, normalizeLoc, beat, makePlan,
  POOLS, resolvePoolKey, poolStats, pickPlanFor,
  activeBeat, pendingBeats, buildLlmPlan, adaptActiveBeat, isAtPlanOpportunity, refreshPlanForTurn,
  planTargetFor, isKnownCharacterId, describeAction, onCharacterAction, spouseInterrogation, SPOUSE_OF, planView, planSummary
};
