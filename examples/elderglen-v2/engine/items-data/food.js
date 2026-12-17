'use strict';
const { U, D } = require('./_util.js');

module.exports = [
  D('it_loaf_bread', 'Loaf of Bread', 'food', 'A round brown loaf, still warm from the Ram\'s oven.', true, [
    U('Eat it', 'Tear off a hunk; simple and filling.', { actorHp: 5, conditionAdd: 'fed' }),
    U('Share it with a hungry stranger', 'Half a loaf makes a friend faster than a speech.', { targetHp: 4, affect: { trust: 0.2 } }, { target: 'other' }),
    U('Break bread with an informant', 'People talk more freely over food.', { hintClue: 1, affect: { trust: 0.15 } }, { target: 'other' }),
    U('Use it as a cushion', 'A fresh loaf makes a hard bench bearable.', { conditionAdd: 'rested', actorHp: 2 }),
    U('Crumb it for a trail', 'A line of crumbs behind you, a hungry bird ahead.', { hide: true, dust: 0.1 }),
    U('Leave it as an offering', 'Bread on the doorstep of the wronged.', { playerPublicity: 0.05, journal: 'You leave the loaf on the doorstep for the dead.' }),
    U('Soak it in ale', 'A tavern supper that sticks to the ribs.', { actorHp: 8, conditionAdd: 'warmed' }),
    U('Bribe a dog with it', 'A dog that likes you is a dog that warns you.', { affect: { trust: 0.15, fear: -0.1 } }, { target: 'other' }),
    U('Toast it on the fire', 'A little char, a lot of comfort.', { actorHp: 6, sound: 'soft sizzle' }),
    U('Hollow it out for a hiding spot', 'A small message baked inside.', { hide: true, flag: 'message_in_bread' })
  ]),
  D('it_cheese_wheel', 'Cheese Wheel', 'food', 'A golden wheel of cheese wrapped in cloth; it has weight.', true, [
    U('Cut a slice', 'Sharp and rich; enough to keep walking.', { actorHp: 7, conditionAdd: 'fed' }),
    U('Share with the table', 'A generous wheel makes a generous host.', { affect: { trust: 0.2 }, playerPublicity: 0.1 }, { target: 'other' }),
    U('Roll it down a hill', 'A cheese with a grudge is a hazard on a slope.', { escape: true, sound: 'rumbling cheese' }, { check: { skill: 'charm', difficulty: 'easy' } }),
    U('Bribe a kitchen hand', 'Cheese buys better gossip than copper.', { hintClue: 1, affect: { trust: 0.15 } }, { target: 'other' }),
    U('Use it as a stool', 'A wheel of cheese, wrapped, is comfortably round.', { conditionAdd: 'rested', actorHp: 2 }),
    U('Plug a hole', 'A wedge of cheese against a draft.', { prop: { prop: 'wall', mode: 'patched' }, conditionAdd: 'warmed' }),
    U('Pair it with wine', 'The Ram\'s best and a sharp cheese: a peace offering.', { affect: { trust: 0.25, desire: 0.05 } }, { target: 'other' }),
    U('Bait a mousetrap', 'Not the intended use; the mice are not complaining.', { hintClue: 1, journal: 'The cheese draws a mouse out of the same hole someone hid letters in.' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Trade it for a night in a barn', 'A fair bargain for a traveller.', { conditionAdd: 'rested', playerSuspicion: -0.03 }),
    U('Leave it in a guardroom', 'A gift that makes a guard look the other way.', { affect: { trust: 0.15, suspicion: -0.1 } }, { target: 'other' })
  ]),
  D('it_red_apple', 'Red Apple', 'food', 'A crisp red apple with one bruised side and a bright shine.', true, [
    U('Eat it', 'A crisp snap and a little sweetness.', { actorHp: 3 }),
    U('Offer it to a horse', 'Horses remember apples and the hands that bring them.', { affect: { trust: 0.2 } }, { target: 'other' }),
    U('Give it to a child', 'A red apple is the best part of many days.', { affect: { trust: 0.15 }, playerPublicity: 0.05 }, { target: 'other' }),
    U('Roll it across a table', 'A small red distraction rolling toward an edge.', { hide: true, sound: 'soft roll' }),
    U('Compare it to the broken one', 'The half-eaten apple by the cellar door matches the same batch.', { hintClue: 1, journal: 'The torn bite in the apple by the cellar matches the ones in the Ram\'s kitchen.' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Use it as a target', 'Practice for knives and stones.', { conditionAdd: 'sharpened aim', sound: 'thud' }, { check: { skill: 'combat', difficulty: 'easy' } }),
    U('Slice it for a wound', 'A cool apple slice against a bruise.', { actorHp: 1, conditionAdd: 'soothed' }),
    U('Leave it on a grave', 'A small red thing in a grey place.', { playerPublicity: 0.03, journal: 'You leave the apple by the place where the body lay.' }),
    U('Toss it to a beggar', 'A small kindness, loudly seen.', { playerPublicity: 0.05, affect: { trust: 0.1 } }, { target: 'other' }),
    U('Plant the seeds', 'An apple tree takes years; the village has time.', { flag: 'apple_seeds_planted', journal: 'You press the seeds into the mud near the square.' })
  ]),
  D('it_dried_meat', 'Dried Meat', 'food', 'A strip of salted meat wrapped in waxed cloth; it will keep for a long road.', true, [
    U('Chew a strip', 'Salty and slow; the road feels shorter.', { actorHp: 6, conditionAdd: 'fed' }),
    U('Share it on the road', 'Dried meat is friendship measured in miles.', { targetHp: 3, affect: { trust: 0.15 } }, { target: 'other' }),
    U('Give it to a dog', 'A guard dog with a full mouth is a quiet dog.', { affect: { trust: 0.2, fear: -0.1 } }, { target: 'other' }),
    U('Use it as trail bait', 'A scrap of meat leads a wary animal where you want it.', { hintClue: 1, journal: 'You bait a trail with meat and find a marker half-eaten by some beast.' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Trade for a night\'s shelter', 'A traveller\'s supper buys a warm corner.', { conditionAdd: 'rested', playerSuspicion: -0.03 }),
    U('Hide a note in the wrapping', 'Wrapped tight, it looks like nothing but lunch.', { hide: true, flag: 'note_in_meat_wrap' }),
    U('Toss it into a dark doorway', 'Let the stray dogs find it first.', { sound: 'low growl', hide: true }),
    U('Chew it while watching a house', 'Long watches are easier with something to eat.', { hintClue: 1, conditionAdd: 'watchful' }),
    U('Soak it in water', 'A thin broth for a sickbed.', { actorHp: 4, conditionAdd: 'warmed' }),
    U('Offer it to a guard dog\'s handler', 'The dog\'s master takes it with a nod.', { affect: { trust: 0.2, suspicion: -0.05 } }, { target: 'other' })
  ]),
  D('it_waterskin', 'Waterskin', 'food', 'A stitched leather waterskin, cool to the touch even in the sun.', true, [
    U('Drink deep', 'Clean water and a clear head.', { actorHp: 4, conditionRemove: 'thirsty', conditionAdd: 'refreshed' }),
    U('Offer water to a wounded man', 'Wet lips, steadier breath.', { targetHp: 5, targetConditionRemove: 'thirsty', affect: { trust: 0.15 } }, { target: 'other' }),
    U('Douse a small fire', 'Steam, smoke and a safe hearth.', { setLight: 0.35, smoke: 0.15, sound: 'hiss' }),
    U('Fill it from the well', 'A full skin is a kind of freedom.', { conditionAdd: 'prepared', journal: 'You fill the waterskin from the well.' }),
    U('Clean a wound', 'Clean water is better than any prayer.', { actorHp: 3, conditionRemove: 'bleeding' }),
    U('Share it with a horse', 'A thirsty horse is a loyal horse.', { affect: { trust: 0.15 } }, { target: 'other' }),
    U('Splash it on your face', 'Wake up and remember what you came for.', { actorHp: 2, conditionRemove: 'drowsy' }),
    U('Soak a cloth for a fever', 'A small mercy against the heat.', { targetHp: 4, targetConditionRemove: 'fevered', affect: { trust: 0.15 } }, { target: 'other' }),
    U('Hide a water-smoothed stone in it', 'A stone from the lake stays cool and hidden.', { hide: true, flag: 'lake_stone_kept' }),
    U('Pour it on the ground as a sign', 'A wet mark on stone says the water is safe.', { hintClue: 1, dust: 0.1, journal: 'You pour a little water on the ground; it runs toward an old hidden drain.' })
  ]),
  D('it_tankard_ale', 'Tankard of Ale', 'food', 'A tin tankard beaded with foam from the Gilded Ram\'s cellar.', true, [
    U('Drink it', 'A long swallow and the world is a little warmer.', { actorHp: 4, conditionAdd: 'relaxed' }),
    U('Buy a round for the taproom', 'The whole Ram drinks to your name.', { affect: { trust: 0.2 }, playerPublicity: 0.15 }, { target: 'other' }),
    U('Toast a nervous witness', 'A foaming tankard makes bad nerves better.', { targetConditionRemove: 'frightened', affect: { trust: 0.15 } }, { target: 'other' }),
    U('Slop a man\'s tunic', 'A clumsy accident and a convenient distraction.', { hide: true, playerSuspicion: 0.02 }, { target: 'other', check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Float a message on foam', 'A word written in spilled ale fades before most notice.', { flag: 'ale_message', hide: true }),
    U('Bribe a guard with a drink', 'A guard with a tankard is a guard with both hands full.', { affect: { trust: 0.15, suspicion: -0.1 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Drown a fire', 'A splash of ale beats a bucket of water.', { setLight: 0.4, smoke: 0.1, sound: 'pffft' }),
    U('Offer it to Bram', 'Show the tavern keeper you are a paying customer.', { affect: { trust: 0.2 }, playerSuspicion: -0.03 }, { target: 'other' }),
    U('Set it down without drinking', 'Let someone think you are staying, then leave.', { hide: true, sound: 'tankard clink' }),
    U('Pour it into a flowerpot', 'The herbs get stronger; the story gets quieter.', { flag: 'ale_for_herbs', conditionAdd: 'calm' })
  ]),
  D('it_bottle_wine', 'Bottle of Wine', 'food', 'A dark glass bottle with no label; the wax around the cork is pressed with a castle mark.', true, [
    U('Drink with a companion', 'Two glasses and the room grows softer.', { actorHp: 3, affect: { trust: 0.2, desire: 0.1 } }, { target: 'other' }),
    U('Offer it to Lady Harmon', 'The wine is not the only thing she examines.', { affect: { trust: 0.25, desire: 0.1 } }, { target: 'other' }),
    U('Bring it to a supper', 'A bottle smooths the sharp edges of a hard conversation.', { actorHp: 2, affect: { trust: 0.15 } }, { target: 'other' }),
    U('Sniff the cork', 'Elderflower and something bitter under it.', { hintClue: 1, journal: 'The cork smells of elderflower and something bitter — this is the wine from the sign.' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Test a drop on a cloth', 'A dark stain, and a faint oily sheen.', { hintClue: 1 }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Bribe a servant with it', 'A bottle is a week\'s wages in a glass.', { affect: { trust: 0.2 }, hintClue: 1 }, { target: 'other' }),
    U('Smash it as a distraction', 'Glass, red wine and a sudden silence.', { escape: true, sound: 'glass smash', dust: 0.15 }),
    U('Pour it down a drain', 'Let it go and see what the dregs leave behind.', { hintClue: 1, journal: 'The dregs leave a greasy stain on the grate.' }),
    U('Toast the dead', 'A cup for Sister Maude, poured out on the square.', { playerPublicity: 0.1, journal: 'You pour a glass for the dead and nobody laughs.' }),
    U('Carry it to the castle', 'A gift for the Lord — or a question for his cellar.', { affect: { trust: 0.15 }, hintClue: 1 }, { target: 'other' })
  ]),
  D('it_healing_herbs', 'Healing Herbs', 'food', 'A bound bunch of dried leaves that smell of summer and sharp medicine.', true, [
    U('Chew a leaf', 'Bitter, but the ache fades.', { actorHp: 6, conditionAdd: 'soothed' }),
    U('Brew a tea', 'A cup of tea and a steadier breath.', { actorHp: 8, conditionAdd: 'warmed' }),
    U('Pack a wound', 'Old field medicine: leaves and pressure.', { actorHp: 6, conditionRemove: 'bleeding' }),
    U('Give them to a coughing villager', 'A small kindness that loosens the chest and the tongue.', { targetHp: 8, targetConditionRemove: 'coughing', affect: { trust: 0.2 } }, { target: 'other' }),
    U('Trade them to Elyra', 'The herbalist will know if the herbs came from her garden.', { hintClue: 1, affect: { trust: 0.15 } }, { target: 'other' }),
    U('Burn them as incense', 'The smoke clears the head and the room.', { smoke: 0.15, conditionAdd: 'clear-headed', sound: 'soft crackle' }),
    U('Steep them in wine', 'A bitter tonic with a kick.', { actorHp: 4, conditionAdd: 'relaxed' }),
    U('Crush them to stain a page', 'Green juice marks a page and draws the eye.', { hintClue: 1, journal: 'Green juice from the herb stains a name on the torn page.' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Offer them to a horse', 'A poultice for a lame leg — the horse snorts and then approves.', { targetHp: 5, affect: { trust: 0.15 } }, { target: 'other' }),
    U('Hide them on your person', 'The smell of herbs covers other smells.', { hide: true, flag: 'herbs_hidden' })
  ])
];
