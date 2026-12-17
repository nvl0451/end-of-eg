'use strict';
const { U, D } = require('./_util.js');

module.exports = [
  D('it_healing_potion', 'Healing Potion', 'potion', 'A red draught that tastes of iron and mint and closes wounds.', true, [
    U('Drink it', 'Warmth floods the belly and the edges of the wound draw together.', { actorHp: 20, conditionRemove: 'bleeding' }),
    U('Pour it on a wound', 'Better than a bandage when the blood will not stop.', { actorHp: 10, conditionAdd: 'bandaged' }),
    U('Give it to a wounded ally', 'Hold the flask to a friend\'s lips.', { targetHp: 20, affect: { trust: 0.2 } }, { target: 'other' }),
    U('Dilute it in a drink', 'Half a dose in ale stretches the healing and hides the taste.', { actorHp: 10, affect: { trust: 0.1 } }, { target: 'other' }),
    U('Splash it on a bruise', 'The swelling goes down before the argument does.', { actorHp: 6, conditionAdd: 'soothed' }),
    U('Bribe a guard with it', 'A guard who aches is a guard who listens.', { affect: { trust: 0.2, suspicion: -0.05 } }, { target: 'other' }),
    U('Trade it for a favour', 'Medicine is worth more than coin when someone is hurt.', { targetHp: 5, affect: { trust: 0.3 } }, { target: 'other' }),
    U('Pour it into a basin', 'Let a room see you tend the wounded — a reputation worth having.', { actorHp: 5, playerPublicity: 0.15 }),
    U('Test its colour', 'A dab on a cloth tells you whether it is still potent.', { hintClue: 1, journal: 'The old stain on the cloth matches the colour in the bottle.' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Sell a sip', 'Two mouthfuls left, and a queue forming.', { playerSuspicion: -0.03, flag: 'healing_potion_sold' })
  ]),
  D('it_greater_healing', 'Greater Healing Potion', 'potion', 'A glowing crimson flask; the kind of mercy that costs a month of wages.', true, [
    U('Drink it all', 'Bones knit and breath returns.', { actorHp: 40, conditionRemove: ['bleeding', 'winded', 'dazed'] }),
    U('Share it with a dying ally', 'A friend at death\'s door comes back to argue about the bill.', { targetHp: 40, affect: { trust: 0.35 } }, { target: 'other' }),
    U('Use half and keep half', 'Perhaps there will be another wound before the night is out.', { actorHp: 20, conditionAdd: 'prepared' }),
    U('Pour it over a poison wound', 'If anything can outlast nightshade, it is this.', { actorHp: 25, conditionRemove: 'poisoned' }),
    U('Offer it as a gift', 'A life held in glass, handed over freely.', { affect: { trust: 0.4, desire: 0.1 } }, { target: 'other' }),
    U('Trade it for a secret', 'The healer\'s hands are needed; the healer\'s mouth opens.', { hintClue: 1, affect: { trust: 0.1 } }, { target: 'other' }),
    U('Relieve a fever', 'The flush dies down; the patient sleeps easy.', { targetHp: 20, targetConditionRemove: 'fevered' }, { target: 'other' }),
    U('Hide it on your person', 'The most valuable thing you carry is also the most tempting to steal.', { hide: true, flag: 'greater_healing_hidden' }),
    U('Let it catch the firelight', 'People believe what glows.', { playerPublicity: 0.25, light: 0.1 }),
    U('Empty the vial into a well', 'A discreet way to sweeten the water and the rumours about you.', { playerSuspicion: -0.05, affect: { trust: 0.05 }, flag: 'well_sweetened' }, { target: 'other' })
  ]),
  D('it_mana_potion', 'Mana Potion', 'potion', 'A blue effervescent draught that wakes the tired mind.', true, [
    U('Drink it', 'Your thoughts clear and the world sharpens.', { actorHp: 8, conditionAdd: 'clear-headed' }),
    U('Take it before a test of nerve', 'Fear loses its grip for a moment.', { conditionAdd: 'steady', actorHp: 5 }, { check: { skill: 'charm', difficulty: 'easy' } }),
    U('Share it with a storyteller', 'The tale grows grander, and so do the teller\'s thanks.', { affect: { trust: 0.2 }, conditionAdd: 'inspired' }, { target: 'other' }),
    U('Use it to steady a shaking hand', 'The lockpick stops rattling.', { conditionAdd: 'steady', hide: true }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Offer it to a weary guard', 'Long shifts are shorter with a little blue fire.', { affect: { trust: 0.2, suspicion: -0.05 } }, { target: 'other' }),
    U('Mix it with ink', 'The letters glow faintly — not magic, but a careful scribe\'s trick.', { flag: 'glowing_ink', playerPublicity: 0.1 }),
    U('Splash it in your face', 'A cold shock and the fog lifts.', { actorHp: 5, conditionRemove: 'dazed' }),
    U('Add it to a truth serum?', 'No: just a sharpener of attention. Watch who reacts.', { hintClue: 1, journal: 'With a clear head you notice a detail everyone else overlooked.' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Pour a drop on a stubborn lock', 'A fizz, a hiss and a bit of rust gives way.', { prop: { prop: 'lock', mode: 'loosened' }, sound: 'fizz' }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Toast with a scholar', 'The old book gets a second look from someone sober enough to read it.', { affect: { trust: 0.15 }, hintClue: 1 }, { target: 'other' })
  ]),
  D('it_greater_mana', 'Greater Mana Potion', 'potion', 'A caged storm in a bottle; the glass hums.', true, [
    U('Drink deep', 'The humming settles behind your eyes and every thought clicks into place.', { actorHp: 12, conditionAdd: 'clear-headed' }),
    U('Share with an ally', 'Two clear heads are better than one.', { targetHp: 8, affect: { trust: 0.25 } }, { target: 'other' }),
    U('Use it to break a trance', 'Wake someone from a spell — or a nightmare.', { targetConditionRemove: 'dazed', affect: { trust: 0.2 } }, { target: 'other' }),
    U('Pour it on old writing', 'Faded ink darkens again for a few heartbeats.', { hintClue: 1, journal: 'The faded words return: a name, a place, a warning.' }),
    U('Steady a surgeon\'s hands', 'The potion does the work of strong wine without the clumsiness.', { actorHp: 6, conditionAdd: 'steady' }),
    U('Scare a superstitious villager', 'The glowing flask is enough; the stories do the rest.', { affect: { fear: 0.2 }, playerPublicity: 0.15 }, { target: 'other' }),
    U('Offer it to the herbalist', 'A peace offering in her own craft.', { affect: { trust: 0.3, suspicion: -0.1 } }, { target: 'other' }),
    U('Drink it before a long watch', 'The night becomes shorter and your eyes stay open.', { conditionAdd: 'watchful', actorHp: 5 }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Use it to focus on a weary puzzle', 'The pieces of the day arrange themselves.', { hintClue: 2 }),
    U('Hide the glow in a pocket', 'A glowing bottle asks to be stolen; a wrapped one does not.', { hide: true, flag: 'mana_bottle_wrapped' })
  ]),
  D('it_antidote', 'Antidote', 'potion', 'A bitter green liquid for when the wine tasted wrong.', true, [
    U('Drink it', 'The numbness recedes and the stomach settles.', { actorHp: 8, conditionRemove: ['poisoned', 'nauseous'] }),
    U('Force it down an ally', 'No time for manners; they will thank you later.', { targetHp: 8, targetConditionRemove: 'poisoned', affect: { trust: 0.25 } }, { target: 'other' }),
    U('Test a cup for poison', 'A drop of antidote curdles against the wrong herb.', { hintClue: 1, journal: 'The antidote darkens in the cup — there was nightshade in the wine.' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Give it to a guard', 'A guard with a queasy stomach is easier to talk past.', { affect: { trust: 0.15, suspicion: -0.1 } }, { target: 'other' }),
    U('Sell it to a frightened merchant', 'Fear of poison is its own market.', { playerSuspicion: -0.03, flag: 'antidote_sold' }),
    U('Pour it on a blade cut', 'It burns, but the black lines stop spreading.', { actorHp: 5, conditionRemove: 'poisoned' }),
    U('Lace your own drink', 'The next cup of wine may be safer than the last.', { conditionAdd: 'antidote taken' }),
    U('Trade it for a secret', 'The herbalist knows who has been buying poisons.', { hintClue: 1, affect: { trust: 0.2 } }, { target: 'other' }),
    U('Keep it hidden on your person', 'A small bottle, a small mercy.', { hide: true, flag: 'antidote_hidden' }),
    U('Empty it over the herbs', 'Neutralize the stock before anyone else can use it.', { flag: 'herbs_neutralized', sound: 'hiss' })
  ]),
  D('it_poison_vial', 'Poison Vial', 'potion', 'A small black vial with a wax stopper and no label.', true, [
    U('Drink it yourself? No.', 'A moment of madness passes; you put the vial away — and spill a drop.', { actorHp: -4, conditionAdd: 'shaking', journal: 'You nearly taste the poison. Nearly.' }),
    U('Lace a drink', 'Two drops in a cup and the night goes quiet.', { targetHp: -12, targetConditionAdd: 'poisoned' }, { target: 'other', check: { skill: 'stealth', difficulty: 'standard' }, fail: { playerSuspicion: 0.15 } }),
    U('Coat a blade', 'A thin sheen on steel turns a scratch serious.', { targetHp: -6, targetConditionAdd: 'poisoned', flag: 'blade_poisoned' }, { target: 'other', check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Threaten to use it', 'The vial is more useful seen than tasted.', { affect: { fear: 0.4 }, playerSuspicion: 0.05 }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Pour it into a well', 'A terrible idea; even holding the vial over the water feels wrong.', { playerSuspicion: 0.1, flag: 'well_tainted', fog: 0.2 }),
    U('Plant it on a suspect', 'A vial in a pocket can be a confession waiting to be found.', { playerSuspicion: 0.08, targetConditionAdd: 'suspected', journal: 'The vial finds a new pocket.' }, { target: 'other', check: { skill: 'stealth', difficulty: 'hard' } }),
    U('Trade it to the herbalist', 'Elyra might know who has been buying this sort of thing.', { hintClue: 1, affect: { trust: 0.15 } }, { target: 'other' }),
    U('Test it on a rat', 'The rat chooses its corner and sleeps.', { hintClue: 1, sound: 'tiny squeak', journal: 'The poison is swift and quiet. That is worth knowing.' }),
    U('Seal it with wax', 'Make sure the stopper holds before it travels.', { conditionAdd: 'prepared', hide: true }),
    U('Leave it as a message', 'A black vial on a pillow needs no signature.', { affect: { fear: 0.45 }, playerSuspicion: 0.05 }, { target: 'other' })
  ]),
  D('it_elixir_strength', 'Elixir of Strength', 'potion', 'A copper-coloured brew that makes the hands feel too small for the arms.', true, [
    U('Drink it', 'Muscles tighten; the world gets lighter.', { conditionAdd: 'strengthened', actorHp: 6 }),
    U('Force a door', 'Pull the iron ring until it squeals.', { prop: { prop: 'door', mode: 'opened' }, sound: 'groan' }, { check: { skill: 'combat', difficulty: 'easy' } }),
    U('Lift a cart off a trapped man', 'Wheels and timber are nothing for a moment.', { affect: { trust: 0.3 }, playerPublicity: 0.15 }, { target: 'other' }),
    U('Bend a bar', 'The window is no longer a cage.', { escape: true, sound: 'metal bending' }, { check: { skill: 'combat', difficulty: 'standard' } }),
    U('Grip an angry drunk', 'Hold him at arm\'s length until he tires.', { affect: { fear: 0.2, anger: -0.1 }, targetConditionAdd: 'held' }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Take a blow without flinching', 'Plant the feet and let the other hand hurt itself.', { actorHp: -1, conditionAdd: 'guarding' }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Carry two barrels at once', 'The Ram\'s cellar gets stocked in half the time.', { affect: { trust: 0.15 }, journal: 'You haul two barrels up from the cellar without stopping.' }, { target: 'other' }),
    U('Split a stubborn log', 'A single clean blow with a borrowed axe.', { sound: 'crack', light: 0.05 }),
    U('Lift the grate of a drain', 'Something glints below.', { hintClue: 1, sound: 'metal scrape' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Squeeze a gem', 'A test of strength becomes a test of a gem\'s honesty.', { hintClue: 1, sound: 'tiny crack' }, { check: { skill: 'observation', difficulty: 'easy' } })
  ]),
  D('it_elixir_speed', 'Elixir of Speed', 'potion', 'A sharp-scented draught that makes the heart rattle like a drummer.', true, [
    U('Drink it', 'The room seems to slow down.', { conditionAdd: 'fast', actorHp: 4 }),
    U('Sprint from a window', 'A running jump and the ground is already behind you.', { escape: true, sound: 'whoosh' }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Snatch a letter from a table', 'Quick hands, empty pockets, no questions.', { playerSuspicion: 0.05, hintClue: 1, flag: 'letter_snatched' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Dodge a thrown bottle', 'Lean, and it misses by a hand.', { actorHp: -1, conditionAdd: 'dodging' }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Catch a falling cup', 'Reflexes like a cat and the room applauds.', { playerPublicity: 0.1, sound: 'catch' }),
    U('Run an errand across the village', 'One breathless message, delivered before the dust settles.', { affect: { trust: 0.2 }, journal: 'You cross the village in a blur and deliver the message.' }, { target: 'other' }),
    U('Dance to a fast reel', 'Your feet know the tune before you do.', { playerPublicity: 0.15, affect: { desire: 0.15 } }, { target: 'other' }),
    U('Spread the word quickly', 'A quick round of whispers reaches the right ears before the wrong ones.', { flag: 'word_spread', playerSuspicion: -0.03 }, { check: { skill: 'charm', difficulty: 'easy' } }),
    U('Outrun a guard', 'A startled shout behind you and nothing else.', { escape: true, sound: 'pattering feet' }),
    U('Steady a trembling hand', 'The speed fades to a useful humming focus.', { conditionAdd: 'steady', hide: true }, { check: { skill: 'stealth', difficulty: 'standard' } })
  ]),
  D('it_invisibility_draught', 'Invisibility Draught', 'potion', 'A clear glassy liquid that makes the light forget you for a little while.', true, [
    U('Drink it and vanish', 'The edges of your hands blur into the background.', { hide: true, conditionAdd: 'faded', playerSuspicion: -0.1 }),
    U('Slip past a guard', 'Walk close enough to smell his sweat and not be seen.', { hide: true, playerSuspicion: -0.05 }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Overhear a quiet talk', 'Stand in the corner and become a draught of air.', { hintClue: 1, hide: true }),
    U('Take a thing from a table', 'It looks as if it simply rose and left.', { playerSuspicion: 0.03, flag: 'ghost_touched' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Leave a mark that appears to move', 'Frighten someone with a floating cup.', { affect: { fear: 0.35 }, sound: 'clink' }, { target: 'other' }),
    U('Slip out of a locked room', 'The door was never locked for you.', { escape: true, hide: true, sound: 'soft click' }),
    U('Watch a suspect unobserved', 'People do the strangest things when they think they are alone.', { hintClue: 1, focus: 'self' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Whisper from an empty corner', 'A voice with no body makes a witness helpful.', { affect: { fear: 0.3 }, hintClue: 1 }, { target: 'other' }),
    U('Stand still and breathe', 'Invisibility is thin as smoke; do not sneeze.', { hide: true, conditionAdd: 'hidden' }, { check: { skill: 'stealth', difficulty: 'hard' } }),
    U('Share the draught?', 'Half a dose each; both of you are a rumour.', { hide: true, affect: { trust: 0.2 } }, { target: 'other' })
  ]),
  D('it_fire_bomb', 'Fire Bomb', 'potion', 'A clay flask of sticky fire with a rag for a tail.', true, [
    U('Throw it at a foe', 'The flask bursts into hungry flame.', { targetHp: -14, targetConditionAdd: 'burned', light: 0.25, smoke: 0.35 }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Burn a barricade', 'Wood and rope go up in a moment.', { prop: { prop: 'barricade', mode: 'burning' }, light: 0.3, smoke: 0.45, sound: 'whoomp' }),
    U('Create a wall of fire', 'No one crosses the doorway while it burns.', { light: 0.2, smoke: 0.4, flag: 'fire_wall', playerPublicity: 0.15 }),
    U('Light a signal fire', 'A flame on the hill is seen from the castle.', { light: 0.3, smoke: 0.4, flag: 'signal_fire', focus: 'wide' }),
    U('Frighten a crowd', 'The roar and heat do more than the flames.', { affect: { fear: 0.4 }, playerPublicity: 0.2 }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Smoke out a cellar', 'Hold your breath and wait for the rats to run.', { smoke: 0.5, fog: 0.2, hintClue: 1 }),
    U('Scorch a field', 'A black patch that will be remembered.', { dust: 0.3, smoke: 0.3, playerSuspicion: 0.1, flag: 'field_scorched' }),
    U('Melt a lock', 'No key needed; the metal runs like wax.', { prop: { prop: 'lock', mode: 'melted' }, light: 0.15, smoke: 0.2 }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Warm a cold room', 'A dangerous way to be cosy.', { light: 0.2, conditionAdd: 'warmed', smoke: 0.15 }),
    U('Set it aside carefully', 'A bomb held close is a very loud secret.', { hide: true, flag: 'fire_bomb_hidden' })
  ]),
  D('it_smoke_bomb', 'Smoke Bomb', 'potion', 'A paper twist that turns a room into a grey argument.', true, [
    U('Drop it at your feet', 'A cloud blooms and you are somewhere else when it clears.', { escape: true, hide: true, smoke: 0.55, sound: 'fizz' }),
    U('Blind a pursuer', 'Throw it behind you and run.', { escape: true, smoke: 0.5 }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Cover a quiet conversation', 'In the cough and the grey nobody can read lips.', { affect: { trust: 0.15 }, hintClue: 1 }, { target: 'other' }),
    U('Smoke out a room', 'Choking haze makes the taproom empty fast.', { smoke: 0.6, affect: { fear: 0.15 }, playerPublicity: 0.1 }, { target: 'other' }),
    U('Spoil a shot', 'A grey wall between an archer and a target.', { smoke: 0.5, affect: { fear: 0.1 } }, { target: 'other' }),
    U('Signal from a rooftop', 'A column of grey against the sky.', { smoke: 0.45, focus: 'roof' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Mask a smell', 'Sometimes the kindest thing a bomb can do is hide a stench.', { smoke: 0.25, journal: 'The cellar smells of saltpetre now, which is an improvement.' }),
    U('Slip through a crowd', 'A cough, a stumble, and nobody remembers your face.', { hide: true, playerSuspicion: -0.06 }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Startle the horses', 'A bang and a hiss; hooves clatter away.', { sound: 'hiss bang', shake: 0.15, escape: true }),
    U('Cover a theft', 'In the haze, a purse is lighter and no one knows whose hands were near.', { playerSuspicion: -0.05, flag: 'smoke_theft' }, { check: { skill: 'stealth', difficulty: 'standard' } })
  ]),
  D('it_sleeping_draught', 'Sleeping Draught', 'potion', 'A milky liquid that tastes of honey and ends conversations early.', true, [
    U('Lace a drink', 'A few drops and the yawns begin.', { targetConditionAdd: 'drowsy', affect: { trust: 0.05 } }, { target: 'other', check: { skill: 'stealth', difficulty: 'standard' }, fail: { playerSuspicion: 0.12 } }),
    U('Put a guard to sleep', 'Make sure the guard is sitting down first.', { targetHp: -2, targetConditionAdd: 'asleep', flag: 'guard_asleep' }, { target: 'other', check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Take it yourself', 'A deep, dreamless night — and a missed morning.', { actorHp: 5, conditionAdd: 'asleep' }),
    U('Soothe a witness', 'A frightened witness who sleeps will speak more calmly tomorrow.', { targetConditionAdd: 'rested', targetConditionRemove: 'frightened', affect: { trust: 0.15 } }, { target: 'other' }),
    U('Stop a coughing fit', 'A tiny dose, not to sleep but to stop the racket.', { targetHp: 2, targetConditionRemove: 'coughing' }, { target: 'other' }),
    U('Steal a uniform', 'Sleep first; the clothes will fit well enough.', { playerSuspicion: 0.04, flag: 'uniform_stolen' }, { target: 'other', check: { skill: 'stealth', difficulty: 'hard' } }),
    U('Offer a nightcap', 'No one refuses a nightcap from a friendly stranger.', { targetConditionAdd: 'drowsy', affect: { trust: 0.1 } }, { target: 'other' }),
    U('Spill it on a fire', 'The flame gutters blue and dies.', { setLight: 0.35, smoke: 0.15, sound: 'pffft' }),
    U('Calm a restless animal', 'The horses settle for the night.', { sound: 'soft whinny', conditionAdd: 'calm' }),
    U('Leave the bottle by a pillow', 'A message more polite than poison.', { affect: { fear: 0.2, trust: 0.05 } }, { target: 'other' })
  ]),
  D('it_panacea', 'Panacea', 'potion', 'A pearl-coloured liquid said to cure anything that ails a body.', true, [
    U('Drink it', 'Every ache and old cough fades.', { actorHp: 30, conditionRemove: ['poisoned', 'bleeding', 'dazed', 'fevered', 'winded', 'wounded'] }),
    U('Give it to the dying', 'A life pulled back from the edge.', { targetHp: 30, targetConditionRemove: ['poisoned', 'bleeding', 'dazed', 'fevered', 'winded'], affect: { trust: 0.4 } }, { target: 'other' }),
    U('Cure a strange fever', 'The patient sleeps easy for the first time in days.', { targetHp: 15, targetConditionRemove: 'fevered', affect: { trust: 0.3 } }, { target: 'other' }),
    U('Trade it for a great favour', 'There is nothing quite like a cure for making friends.', { affect: { trust: 0.45 }, targetHp: 10 }, { target: 'other' }),
    U('Dab it on a curse-mark', 'The dark lines under the skin fade a little.', { actorHp: 10, conditionRemove: 'cursed', light: 0.05 }),
    U('Offer it to the herbalist', 'Even Elyra respects a true panacea.', { affect: { trust: 0.35, suspicion: -0.15 } }, { target: 'other' }),
    U('Test a drop on a wound', 'It knits before your eyes; the village will hear of it.', { actorHp: 8, playerPublicity: 0.2 }),
    U('Hide it from thieves', 'The most valuable draught in Elderglen goes under your shirt.', { hide: true, flag: 'panacea_hidden' }),
    U('Use it to sober up a witness', 'A clear head, whether he wanted one or not.', { targetConditionRemove: 'drunk', targetHp: 5, affect: { trust: -0.05 } }, { target: 'other' }),
    U('Pour it into a wounded man\'s cup', 'No one refuses a drink from a stranger in a dark hour.', { targetHp: 10, affect: { trust: 0.1 } }, { target: 'other' })
  ]),
  D('it_alchemists_acid', "Alchemist's Acid", 'potion', 'A screaming green liquid in a wax-sealed flask.', true, [
    U('Splash a foe', 'The green liquid eats cloth and skin.', { targetHp: -12, targetConditionAdd: 'burned', smoke: 0.2, sound: 'hiss' }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Eat through a lock', 'A padlock hisses into nothing.', { prop: { prop: 'lock', mode: 'dissolved' }, smoke: 0.2, sound: 'sizzle' }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Burn a hole in a floor', 'The boards under a chest give way.', { prop: { prop: 'floorboards', mode: 'burned' }, smoke: 0.3, dust: 0.2 }),
    U('Etch a warning', 'Letters smoked into a wooden door last a long time.', { flag: 'acid_warning', playerPublicity: 0.15, sound: 'hiss' }),
    U('Melt a chain', 'A lock of iron becomes green drips.', { prop: { prop: 'chain', mode: 'dissolved' }, sound: 'sizzle' }),
    U('Throw at a gate hinge', 'The gate will not stand long without its iron.', { prop: { prop: 'gate', mode: 'loosened' }, sound: 'creak' }, { check: { skill: 'combat', difficulty: 'standard' } }),
    U('Frighten with a drop', 'A little acid on a coin is a big promise.', { affect: { fear: 0.35 }, sound: 'hiss' }, { target: 'other' }),
    U('Test a fake gem', 'If it bubbles, it was never a sapphire.', { hintClue: 1, journal: 'The acid bubbles green on the stone — false, then.' }),
    U('Clean rust from old iron', 'The careful dab of acid saves the blade and the lock.', { prop: { prop: 'lock', mode: 'cleaned' }, conditionAdd: 'honed' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Destroy a letter', 'Words vanish into a green hiss.', { clearFlag: 'letter_evidence', smoke: 0.15, playerSuspicion: -0.08 })
  ])
];
