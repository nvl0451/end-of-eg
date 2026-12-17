'use strict';
const { U, D } = require('./_util.js');

module.exports = [
  D('it_travelers_cloak', "Traveler's Cloak", 'gear', 'A weather-stained cloak with too many pockets and a familiar smell of woodsmoke.', false, [
    U('Wrap it around yourself', 'A cloak against the wind, and a little anonymity.', { conditionAdd: 'warmed', hide: true }),
    U('Bundle up for the road', 'A long walk is shorter with a good cloak.', { escape: true, conditionAdd: 'road-ready' }),
    U('Hide your face on the square', 'The hood and a lowered chin make a stranger of you.', { hide: true, playerSuspicion: -0.05 }),
    U('Spread it as a picnic cloth', 'Bread, cheese and a cloak make a feast anywhere.', { actorHp: 3, affect: { trust: 0.15 } }, { target: 'other' }),
    U('Use it to smother a small fire', 'Smoke, but no blaze.', { setLight: 0.45, smoke: 0.2, sound: 'smothering thump' }),
    U('Tuck a stolen thing inside the lining', 'A good cloak hides a great deal.', { hide: true, flag: 'item_in_cloak' }),
    U('Offer it to a cold stranger', 'Warmth given freely is rarely forgotten.', { affect: { trust: 0.25 } }, { target: 'other' }),
    U('Snag a letter in the clasp', 'A glint of white on dark wool.', { hintClue: 1, journal: 'A corner of a letter is caught in the cloak clasp.' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Muffle your boots with it', 'Tear two strips to deaden footsteps.', { hide: true, playerSuspicion: -0.03 }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Sleep beneath it', 'A blanket, a roof and a little comfort in the wild.', { actorHp: 3, conditionAdd: 'rested' })
  ]),
  D('it_hooded_cloak', 'Hooded Cloak', 'gear', 'A deep charcoal cloak whose hood casts a shadow over the whole face.', false, [
    U('Pull up the hood', 'The face disappears; the stranger becomes a shape.', { hide: true, playerSuspicion: -0.08 }),
    U('Pass as a pilgrim', 'A bowed hood and folded hands look harmless.', { playerSuspicion: -0.05, conditionAdd: 'disguised' }),
    U('Slip through a crowd', 'Shoulders and hood, and nobody remembers you passed.', { hide: true, escape: true }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Cover a glowing object', 'Smuggle a lantern or a shining vial under wool.', { hide: true, flag: 'glow_covered' }),
    U('Mask your voice', 'Speak softly into the collar; let them guess who you are.', { affect: { suspicion: 0.1 }, hide: true }, { target: 'other' }),
    U('Leave it on a bench', 'A hooded cloak on a bench is someone watching the room.', { hide: true, flag: 'cloak_decoy' }),
    U('Wrap a wound', 'Not clean, but it stops the bleeding.', { actorHp: 3, conditionRemove: 'bleeding' }),
    U('Hide a letter in the sleeve', 'A hooded cloak has deep sleeves.', { hide: true, flag: 'letter_in_sleeve' }),
    U('Cool a fevered head', 'Dampen the hood and lay it over a sweating brow.', { targetConditionRemove: 'fevered', targetHp: 3, affect: { trust: 0.15 } }, { target: 'other' }),
    U('Gift it to a spy', 'A spy without a good hood is only half a spy.', { affect: { trust: 0.2 } }, { target: 'other' })
  ]),
  D('it_leather_belt', 'Leather Belt', 'gear', 'A thick leather belt with a heavy buckle; it has held more than trousers.', false, [
    U('Tighten it', 'A good belt makes a traveller feel ready for anything.', { conditionAdd: 'prepared' }),
    U('Strap on a weapon', 'A sword hangs better from a proper belt.', { conditionAdd: 'armed', sound: 'leather creak' }),
    U('Buckle it as a tourniquet', 'A belt and a knot can save a limb.', { actorHp: 2, conditionRemove: 'bleeding' }),
    U('Use it as a strap for a bundle', 'Bind up what needs carrying.', { affect: { trust: 0.1 } }, { target: 'other' }),
    U('Loosen it after a meal', 'A small comfort and an even smaller sigh.', { actorHp: 2, conditionAdd: 'fed' }),
    U('Slap it against a table', 'A sharp leather crack gets a tavern\'s attention.', { sound: 'leather crack', affect: { fear: 0.1 } }, { target: 'other' }),
    U('Fasten a shield to your arm', 'A second strap makes a shield steadier.', { conditionAdd: 'guarded' }),
    U('Hide a coin in the buckle', 'A hollow buckle hides what a pocket cannot.', { hide: true, flag: 'coin_in_buckle' }),
    U('Use it to hold a door open', 'A wedged belt keeps a latch from catching.', { prop: { prop: 'door', mode: 'propped' } }),
    U('Lend it to a prisoner', 'A belt is a small dignity, or a rope.', { affect: { trust: 0.2 } }, { target: 'other' })
  ]),
  D('it_belt_pouch', 'Belt Pouch', 'gear', 'A soft leather pouch with a drawstring and a suspiciously round shape.', false, [
    U('Slip a gem inside', 'A pouch hides small fortunes.', { hide: true, flag: 'gem_in_pouch' }),
    U('Keep your coin close', 'A purse on a belt is harder to lift than a pocket.', { playerSuspicion: -0.03, conditionAdd: 'prepared' }),
    U('Carry a sample of herbs', 'A pouch keeps the smell in — mostly.', { hide: true, flag: 'herbs_in_pouch' }),
    U('Show it empty to a guard', 'A dramatic shake and nothing falls out.', { affect: { trust: 0.1, suspicion: -0.1 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Hide a letter in the lining', 'A folded page sits flat against the bottom.', { hide: true, flag: 'letter_in_pouch' }),
    U('Use it as a coin purse for a wager', 'Put your stake where everyone can see it.', { affect: { trust: 0.1 }, playerPublicity: 0.05 }, { target: 'other' }),
    U('Keep a spare key in it', 'Keys rattle less in leather than in a pocket.', { hide: true, conditionAdd: 'prepared' }),
    U('Offer it to a child as a gift', 'A small pouch for small treasures.', { affect: { trust: 0.15 }, playerPublicity: 0.05 }, { target: 'other' }),
    U('Check what is inside', 'A note you did not put there, or a small object that is not yours.', { hintClue: 1, journal: 'Something new is in the pouch: a small token you have never seen.' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Fill it with ashes', 'Mark whoever touches it.', { hide: true, dust: 0.15, flag: 'ash_pouch' })
  ]),
  D('it_gloves', 'Leather Gloves', 'gear', 'A pair of soft leather gloves, supple and slightly too fine for farm work.', false, [
    U('Put them on', 'No fingerprints, no splinters, no fuss.', { hide: true, playerSuspicion: -0.04 }),
    U('Handle a blade safely', 'A glove and a whetstone keep fingers where they belong.', { conditionAdd: 'steady' }),
    U('Climb a rough wall', 'Leather grips stone better than skin.', { escape: true, sound: 'leather scrape' }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Carry a hot pot', 'Carry supper from the fire without a yelp.', { actorHp: 2, affect: { trust: 0.1 } }, { target: 'other' }),
    U('Hide a stolen coin in the palm', 'A closed glove hides what an open hand cannot.', { hide: true, playerSuspicion: -0.03 }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Search a dirty place', 'One\'s hands stay cleaner in gloves.', { hintClue: 1 }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Slap a face with a glove', 'A challenge, formal and stinging.', { affect: { anger: 0.3, fear: 0.1 }, playerPublicity: 0.1 }, { target: 'other' }),
    U('Give them to a servant', 'Soft gloves are a luxury in a cold house.', { affect: { trust: 0.2 } }, { target: 'other' }),
    U('Use them to lift a hot letter', 'Warm paper lifts cleanly from a table.', { hintClue: 1, journal: 'A letter warms under the gloves; its contents are what you suspected.' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Wipe the leather clean', 'A clean glove is a careful disguise.', { playerSuspicion: -0.03, hide: true })
  ]),
  D('it_bandage_roll', 'Bandage Roll', 'gear', 'A roll of clean linen held by a copper pin.', true, [
    U('Bind your own wound', 'Clean cloth and pressure.', { actorHp: 6, conditionAdd: 'bandaged', conditionRemove: 'bleeding' }),
    U('Bandage an ally', 'A steady hand and a clean strip.', { targetHp: 8, targetConditionAdd: 'bandaged', affect: { trust: 0.2 } }, { target: 'other' }),
    U('Make a sling', 'A bandage and a knot for a hurt arm.', { targetConditionAdd: 'sling', affect: { trust: 0.15 } }, { target: 'other' }),
    U('Use it as a blindfold', 'A strip of linen and no more distractions.', { targetConditionAdd: 'blindfolded' }, { target: 'other', check: { skill: 'combat', difficulty: 'easy' } }),
    U('Cushion a blister', 'A little cloth makes a long walk bearable.', { actorHp: 3, conditionAdd: 'soothed' }),
    U('Mark a trail', 'Tie a strip to a branch.', { hintClue: 1, flag: 'bandage_marker', journal: 'A strip of linen marks the path someone took into the trees.' }),
    U('Stifle a cough', 'Hold it to your mouth and the fit passes.', { actorHp: 2, hide: true }),
    U('Stamp it in wax', 'A clean ribbon of linen can seal an urgent message.', { flag: 'linen_seal', sound: 'wax sigh' }),
    U('Bind a prisoner\'s hands', 'Not chains, but enough.', { targetConditionAdd: 'bound', affect: { trust: -0.1 } }, { target: 'other', check: { skill: 'combat', difficulty: 'easy' } }),
    U('Leave it with a note', "Linen and a few words: 'Keep this dry, keep it close.'", { affect: { trust: 0.15 } }, { target: 'other' })
  ]),
  D('it_bedroll', 'Bedroll', 'gear', 'A roll of wool and canvas, warm as a hearth when unrolled.', false, [
    U('Unroll it for the night', 'A better sleep than the ground gives.', { actorHp: 5, conditionAdd: 'rested' }),
    U('Share it with an ally', 'A warm bedroll is a strong argument for friendship.', { actorHp: 3, targetConditionAdd: 'rested', affect: { trust: 0.2 } }, { target: 'other' }),
    U('Wrap it around a fevered child', 'Wool against the shaking.', { targetHp: 4, targetConditionRemove: 'fevered', affect: { trust: 0.25 } }, { target: 'other' }),
    U('Roll it as a cushion behind a door', 'A quiet way to muffled footsteps.', { hide: true, sound: 'soft thump' }),
    U('Roll it as a club', 'A bedroll is not a weapon, but it can be persuasive.', { targetHp: -3, affect: { anger: 0.1 } }, { target: 'other', check: { skill: 'combat', difficulty: 'easy' } }),
    U('Use it as a cape', 'A bedroll worn as a cloak looks like a very poor cloak.', { playerSuspicion: -0.03, hide: true }),
    U('Hide something inside', 'The middle of a rolled bedroll is a fine hiding place.', { hide: true, flag: 'item_in_bedroll' }),
    U('Smother a smoldering fire', 'A few heavy wool turns and the smoke dies.', { setLight: 0.35, smoke: 0.15, sound: 'soft thump' }),
    U('Use it to carry kindling', 'Warmth and shelter go well together.', { conditionAdd: 'warmed', light: 0.05 }),
    U('Trade it for a bed at the inn', 'Bram takes the bedroll and laughs.', { affect: { trust: 0.15 }, playerSuspicion: -0.03 }, { target: 'other' })
  ]),
  D('it_tinderbox', 'Tinderbox', 'gear', 'A little tin of dry tinder and a flint, wrapped in oilskin.', false, [
    U('Strike a spark', 'Flint, steel, and a small bright flame.', { light: 0.15, sound: 'flint strike' }),
    U('Light a hearth', 'The Ram\'s fire catches and the room warms.', { light: 0.2, conditionAdd: 'warmed', affect: { trust: 0.1 } }, { target: 'other' }),
    U('Burn a letter', 'Paper curls and the words are gone.', { clearFlag: 'letter_evidence', smoke: 0.15, sound: 'paper crackle' }),
    U('Heat a blade for sealing', 'Warm iron, wax, and a rudimentary seal.', { flag: 'wax_sealed', sound: 'soft hiss' }),
    U('Smoke out a cellar', 'Too much flame and the smoke does the work.', { smoke: 0.45, light: 0.05, hintClue: 1 }),
    U('Signal with a flame', 'A series of short flashes across the dark.', { flag: 'fire_signal', focus: 'wide' }),
    U('Light a candle for the dead', 'A small light in a big dark.', { light: 0.08, playerPublicity: 0.05, journal: 'You light a small flame for Sister Maude.' }),
    U('Keep it dry on a wet night', 'Oilskin makes fire possible when everything is soaked.', { conditionAdd: 'prepared', hide: true }),
    U('Start a fire in the rain', 'A sheltered spark is a small victory.', { light: 0.12, conditionAdd: 'warmed', smoke: 0.1 }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Use the flint as a tool', 'A sharp flint will score glass or soft iron.', { prop: { prop: 'window', mode: 'scored' }, sound: 'grit scrape' }, { check: { skill: 'stealth', difficulty: 'easy' } })
  ])
];
