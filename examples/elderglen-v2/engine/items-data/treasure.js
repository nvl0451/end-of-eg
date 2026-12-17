'use strict';
const { U, D } = require('./_util.js');

module.exports = [
  D('it_gold_coin', 'Gold Coin', 'treasure', 'A heavy gold coin with the old king\'s face worn nearly smooth.', true, [
    U('Pay for a round', 'Set the coin on the bar; Bram\'s eyebrows climb.', { affect: { trust: 0.2 } }, { target: 'other' }),
    U('Tip a servant', 'A gold coin buys better service than a smile.', { affect: { trust: 0.2, desire: 0.05 } }, { target: 'other' }),
    U('Buy a secret', 'Lay the coin flat and wait for the story.', { hintClue: 1, affect: { suspicion: 0.05 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Flip it for a choice', 'Heads we go in the front; tails the cellar.', { journal: 'The coin spins and lands on its edge. You choose the cellar.' }),
    U('Bribe a guard', 'The coin disappears into a gauntlet.', { affect: { trust: 0.15, suspicion: -0.15 }, playerWanted: -0.5 }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Toss it to a beggar', 'A gold coin changes a day, and word travels.', { playerPublicity: 0.15, affect: { trust: 0.25 } }, { target: 'other' }),
    U('Bite it', 'Soft gold, a toothmark — real enough.', { hintClue: 1, journal: 'The coin is soft enough to be real; the old king\'s mint.' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Use it as a candle-holder', 'A coin with wax on it makes a tiny steady light.', { light: 0.05, prop: { prop: 'table', mode: 'waxed' } }),
    U('Leave it on a pillow', 'No note needed: the coin is its own message.', { affect: { fear: 0.1, trust: 0.1 } }, { target: 'other' }),
    U('Stack it with others', 'Let them see you count.', { playerPublicity: 0.1, journal: 'You stack gold coins by the firelight.' })
  ]),
  D('it_silver_coin', 'Silver Coin', 'treasure', 'A bright silver coin; the kind that buys a night at the Ram or a silence at the right door.', true, [
    U('Buy a room for the night', 'A silver coin for a bed and a bolted door.', { conditionAdd: 'rested', affect: { trust: 0.1 } }, { target: 'other' }),
    U('Tip a stable boy', 'A silver coin loosens tongues and saddles.', { affect: { trust: 0.15 }, hintClue: 1 }, { target: 'other' }),
    U('Pay a ferryman', 'The lake crossing is arranged.', { escape: true, playerSuspicion: -0.05 }, { check: { skill: 'charm', difficulty: 'easy' } }),
    U('Float it across a counter', 'For the quiet question about the dead tax collector.', { hintClue: 1, affect: { trust: 0.05 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Leave it under a cup', 'A payment for information already given.', { affect: { trust: 0.15 } }, { target: 'other' }),
    U('Give it to a child', 'A silver coin and a wide smile.', { playerPublicity: 0.1, affect: { trust: 0.15 } }, { target: 'other' }),
    U('Bribe a clerk', 'A clerk with a silver coin remembers the right page.', { hintClue: 1, playerSuspicion: -0.03 }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Ring it on a table', 'Silence buys attention.', { affect: { fear: 0.05, suspicion: 0.05 }, playerPublicity: 0.05 }, { target: 'other' }),
    U('Toss it into the well', 'A wish, or a bribe for whatever lives at the bottom.', { sound: 'coin splash', fog: 0.05, journal: 'The silver coin sinks; the well goes very quiet.' }),
    U('Check the mint mark', 'The coin was struck in the old castle mint, not in the village.', { hintClue: 1 }, { check: { skill: 'observation', difficulty: 'easy' } })
  ]),
  D('it_copper_coin', 'Copper Coin', 'treasure', 'A copper coin, green at the rim, warm from a pocket.', true, [
    U('Buy a cup of ale', 'Copper buys the common drink and a place by the fire.', { actorHp: 3, affect: { trust: 0.05 } }, { target: 'other' }),
    U('Pay for bread', 'A small hunger answered cheaply.', { actorHp: 4, conditionAdd: 'fed' }),
    U('Flip it at a beggar', 'A copper coin still makes a sound worth hearing.', { playerPublicity: 0.05, affect: { trust: 0.1 } }, { target: 'other' }),
    U('Palm it while watching', 'A coin rolling over the knuckles keeps nervous hands busy.', { hide: true, conditionAdd: 'calm' }),
    U('Use it as a marker', 'A copper on the table marks a bet or a boundary.', { affect: { trust: 0.05 } }, { target: 'other' }),
    U('Toss it for a wager', 'Best of three; the loser talks first.', { affect: { trust: 0.1, suspicion: 0.05 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Drop it down a grate', 'Listen: how long before the splash?', { hintClue: 1, sound: 'coin falling plink' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Pay a ferry toll', 'Cheap passage for a short crossing.', { escape: true, playerSuspicion: -0.03 }, { check: { skill: 'charm', difficulty: 'easy' } }),
    U('Buy a candle', 'A copper coin and the evening gets a little longer.', { light: 0.05, conditionAdd: 'prepared' }),
    U('Stamp a coin with a blade', 'Alter the face and the coin becomes a tiny message.', { flag: 'coin_marked', playerPublicity: 0.05 })
  ]),
  D('it_ruby_gem', 'Ruby Gem', 'treasure', 'A deep red stone that holds fire in its heart.', false, [
    U('Show it to a jeweller', 'The jeweller\'s breath catches; the stone is real.', { hintClue: 1, playerPublicity: 0.1 }, { check: { skill: 'charm', difficulty: 'easy' } }),
    U('Buy silence with it', 'A ruby is worth more than most secrets.', { affect: { trust: 0.15, suspicion: -0.1 }, playerSuspicion: -0.05 }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Gift it to a lady', 'A ruby says what words cannot.', { affect: { trust: 0.15, desire: 0.3 }, playerPublicity: 0.1 }, { target: 'other' }),
    U('Hold it to the light', 'The flaws inside look like tiny flames.', { hintClue: 1, light: 0.05 }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Use it as a bribe', 'The right palm, and a door opens.', { affect: { trust: 0.2 } }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Hide it in a pouch', 'A stone like this is seen only when you choose.', { hide: true, flag: 'ruby_hidden' }),
    U('Have it set in a ring', 'A loose gem becomes a sign of status.', { playerPublicity: 0.2, conditionAdd: 'adorned' }),
    U('Throw it into a crowd', 'A flash of red and a sudden scramble.', { escape: true, sound: 'commotion' }),
    U('Pretend it is a trinket', 'Let someone underestimate what they see.', { affect: { suspicion: -0.05 }, flag: 'ruby_underestimated' }, { target: 'other' }),
    U('Use it to pay a debt', 'The debt is not yours — which is even more useful.', { affect: { trust: 0.25 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } })
  ]),
  D('it_sapphire_gem', 'Sapphire Gem', 'treasure', 'A blue stone, clear as cold water, said to bring calm to its keeper.', false, [
    U('Hold it to a candle', 'The blue light steadies the hands.', { conditionAdd: 'calm', light: 0.05 }),
    U('Offer it to the castle', 'A gem for the Lord\'s rings; a favour asked in return.', { affect: { trust: 0.25 }, hintClue: 1 }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Calm a frightened witness', 'Let them hold the cool stone while they speak.', { targetConditionRemove: 'frightened', affect: { trust: 0.2 }, hintClue: 1 }, { target: 'other' }),
    U('Bribe a steward', 'Blue stones open blue doors.', { affect: { trust: 0.2, suspicion: -0.1 } }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Trade it with Elyra', 'The herbalist knows its worth in more than coin.', { affect: { trust: 0.25 }, hintClue: 1 }, { target: 'other' }),
    U('Have it appraised', 'The cut is old, the setting long gone.', { hintClue: 1, journal: 'The cut is castle-work; it once sat in a noble ring.' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Keep it in your pocket', 'A cool stone against a nervous palm.', { hide: true, conditionAdd: 'calm' }),
    U('Wager it', 'The stakes at the tavern table just became serious.', { affect: { trust: 0.1 }, playerPublicity: 0.1 }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Use it to catch a thief', 'Leave it in plain sight and watch who cannot look away.', { hintClue: 1, flag: 'sapphire_bait' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Press it into wax', 'A blue seal on a letter that needs no signature.', { flag: 'sapphire_seal', playerPublicity: 0.1 })
  ]),
  D('it_emerald_gem', 'Emerald Gem', 'treasure', 'A green stone the colour of the forest after rain.', false, [
    U('Hold it up to the trees', 'In forest light the emerald seems to drink the green around it.', { hintClue: 1, journal: 'The emerald looks like a fragment of the old forest itself.' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Offer it to Elyra', 'The herbalist turns the green stone over and over.', { affect: { trust: 0.35, suspicion: -0.15 }, hintClue: 1 }, { target: 'other' }),
    U('Bribe a forester', 'Green buys a path through green.', { affect: { trust: 0.2 }, hintClue: 1 }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Set it in a branch', 'A small green lamp in the dark woods.', { light: 0.05, flag: 'emerald_in_branch' }),
    U('Use it as a stake', 'A gem on the table turns a friendly wager serious.', { affect: { trust: 0.1, desire: 0.1 } }, { target: 'other' }),
    U('Hide it in a bird nest', 'Who would look there but another thief?', { hide: true, flag: 'emerald_hidden' }),
    U('Sell a share', 'Half now, half when the buyer forgets to ask questions.', { playerSuspicion: -0.03, affect: { trust: 0.15 } }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Crush a flake for pigment', 'A tiny scrap makes the most vivid green ink.', { flag: 'green_ink', playerPublicity: 0.05 }),
    U('Trade it to the rebels', 'The forest folk value green things.', { affect: { trust: 0.25 }, flag: 'emerald_to_rebels' }, { target: 'other' }),
    U('Use it to test a tale', 'A stone like this turns up in stories; see who reacts to it.', { hintClue: 1 }, { check: { skill: 'charm', difficulty: 'standard' } })
  ]),
  D('it_diamond', 'Diamond', 'treasure', 'A hard white star; the hardest thing in Elderglen and the most tempting.', false, [
    U('Cut glass with it', 'A line across the pane and a quiet way in.', { prop: { prop: 'window', mode: 'cut' }, hide: true, sound: 'glass squeal' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Bribe a lord', 'Even a lord\'s eyebrows rise.', { affect: { trust: 0.3 }, playerPublicity: 0.15 }, { target: 'other', check: { skill: 'charm', difficulty: 'hard' } }),
    U('Use it to buy a secret', 'The price is high; the answer should be worth it.', { hintClue: 1, affect: { suspicion: 0.1 } }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Show it at the Ram', 'A diamond on a tavern table changes the conversation.', { playerPublicity: 0.25, affect: { desire: 0.15 } }, { target: 'other' }),
    U('Hide it in the lining', 'The smallest fortune in Elderglen is the easiest to hide.', { hide: true, flag: 'diamond_hidden' }),
    U('Test a glass copy', 'Tap it against a window; the sound tells.', { hintClue: 1, sound: 'bright tap' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Give it to Mira', 'A stone bright enough to be a way out.', { affect: { trust: 0.3, desire: 0.1 } }, { target: 'other' }),
    U('Use it as collateral', 'A diamond promises what a promise cannot.', { affect: { trust: 0.2 }, flag: 'diamond_pledged' }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Hide it in a candle', 'Melt wax over it and leave it on a shelf.', { hide: true, light: 0.05, flag: 'diamond_in_candle' }),
    U('Send it to the castle with a note', 'A gift with no name attached is a question.', { affect: { suspicion: -0.05 }, flag: 'diamond_sent', playerPublicity: 0.1 }, { target: 'other' })
  ]),
  D('it_silver_ring', 'Silver Ring', 'treasure', 'A plain silver band, a little scratched, warm as a hand.', false, [
    U('Offer it as a token', 'A simple ring given without ceremony says the most.', { affect: { trust: 0.2, desire: 0.15 } }, { target: 'other' }),
    U('Use it to barter', 'Silver is always silver.', { affect: { trust: 0.15 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Twist it in the light', 'A catch of silver draws an eye in a dim room.', { playerPublicity: 0.05, light: 0.03 }),
    U('Propose with it', 'Down on one knee, or just a ring on the table.', { affect: { trust: 0.3, desire: 0.25 }, playerPublicity: 0.15 }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Leave it as an apology', 'No note; the ring speaks for itself.', { affect: { anger: -0.2, trust: 0.1 } }, { target: 'other' }),
    U('Wear it as a disguise', 'A plain band makes a stranger look married and respectable.', { playerSuspicion: -0.05, hide: false }),
    U('Pawn it for a night', 'Coin now, memories later.', { playerSuspicion: -0.03, affect: { trust: 0.1 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Press it into a wax seal', 'A plain ring leaves a plain mark.', { flag: 'ring_seal', journal: 'You seal the note with a plain silver band.' }),
    U('Have it engraved', 'Words on the inside of a ring are read only by the wearer.', { flag: 'ring_engraved', playerPublicity: 0.05 }),
    U('Give it to a child as a keepsake', 'Small hands, bright eyes, a promise remembered.', { playerPublicity: 0.1, affect: { trust: 0.2 } }, { target: 'other' })
  ]),
  D('it_signet_ring', 'Signet Ring', 'treasure', 'A heavy ring with a seal cut into the face — it opens more than locks.', false, [
    U('Press it into wax', 'A sealed letter becomes an order from the castle.', { flag: 'signed_seal', playerPublicity: 0.1, hintClue: 1 }),
    U('Forge a pass', 'A note with this mark gets through the gate.', { escape: true, playerSuspicion: -0.08 }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Show it to a guard', 'A guard straightens up before he remembers to check your face.', { affect: { trust: 0.2, fear: 0.1 }, playerPublicity: 0.1 }, { target: 'other' }),
    U('Return it to the Lord', 'A signet ring returned is a favour to be named later.', { affect: { trust: 0.3 }, hintClue: 1 }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Threaten to melt it down', 'A sign of authority in a fire is a threat to the whole house.', { affect: { fear: 0.35, anger: 0.15 } }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Use the seal to open a chest', 'The ring\'s face fits a wax-locked strongbox.', { prop: { prop: 'strongbox', mode: 'unlocked' }, sound: 'click' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Wear it openly at the Ram', 'Let the taproom guess whose hand lent it.', { playerPublicity: 0.2, affect: { suspicion: 0.15 } }, { target: 'other' }),
    U('Hide it in your boot', 'A ring like this is a death sentence in the wrong hands.', { hide: true, flag: 'signet_hidden' }),
    U('Stamp a writ by candlelight', 'A forged order with the right seal and a noble signature.', { hintClue: 1, flag: 'forged_writ', playerSuspicion: 0.05 }, { check: { skill: 'stealth', difficulty: 'hard' } }),
    U('Use it as a bribe', 'The ring itself is worth more than most bribes.', { affect: { trust: 0.25 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } })
  ]),
  D('it_amulet', 'Amulet', 'treasure', 'An old bone amulet on a leather cord; it hums when the room turns cold.', false, [
    U('Wear it open-collar', 'Let the bone charm hang where all can see it.', { playerPublicity: 0.15, conditionAdd: 'warded' }),
    U('Clutch it when the cold comes', 'A steady weight to hold onto in a bad moment.', { actorHp: 4, conditionAdd: 'calm' }),
    U('Show it to Elyra', 'The herbalist will want to know where this came from.', { affect: { trust: 0.2, suspicion: 0.1 }, hintClue: 1 }, { target: 'other' }),
    U('Hold it near a spirit-touched place', 'The hum sharpens where the air is thin.', { hintClue: 1, fog: 0.1, sound: 'low hum' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Give it as a protective gift', 'A small charm against a dangerous night.', { affect: { trust: 0.2, fear: -0.1 }, targetConditionAdd: 'warded' }, { target: 'other' }),
    U('Ward a doorway', 'Hang it on a nail by the lintel.', { conditionAdd: 'warded', flag: 'amulet_on_door' }),
    U('Use it as a talisman in a bet', 'The superstitious at the Ram will believe anything.', { affect: { trust: 0.1 }, playerPublicity: 0.1 }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Hide it under your shirt', 'Some things are safer not seen.', { hide: true, flag: 'amulet_hidden' }),
    U('Press it to a wound', 'The bone is cool; the bleeding slows.', { actorHp: 5, conditionRemove: 'bleeding' }),
    U('Use it to calm a frightened horse or child', 'The hum steadies small hearts.', { targetConditionRemove: 'frightened', affect: { trust: 0.2 } }, { target: 'other' })
  ]),
  D('it_gold_chalice', 'Gold Chalice', 'treasure', 'A communion cup of beaten gold, too fine for any tavern in Elderglen.', false, [
    U('Raise it in a toast', 'The finest cup in the village makes any toast a ceremony.', { affect: { trust: 0.2 }, playerPublicity: 0.15 }, { target: 'other' }),
    U('Drink from it in the Ram', 'Let the taproom wonder who you are.', { playerPublicity: 0.25, affect: { desire: 0.1 } }, { target: 'other' }),
    U('Offer it to Lady Harmon', 'A golden cup, and a reason to be invited closer.', { affect: { trust: 0.25, desire: 0.15 }, playerPublicity: 0.1 }, { target: 'other' }),
    U('Try to pawn it', 'The pawnbroker asks where a stranger got the Lord\'s own cup.', { playerSuspicion: 0.1, hintClue: 1 }, { check: { skill: 'charm', difficulty: 'standard' } }),
    U('Use it to catch a poisoner', 'Leave the cup with a guest and watch who avoids drinking.', { hintClue: 1, flag: 'chalice_set' }, { target: 'other', check: { skill: 'observation', difficulty: 'standard' } }),
    U('Fill it with water for the dead', 'A small rite for whoever lay in the square.', { journal: 'You pour clean water into the chalice for the dead.' }),
    U('Hide it under your cloak', 'A gold cup is hard to hide and harder to explain.', { hide: true, flag: 'chalice_hidden' }),
    U('Melt it for a bribe', 'Gold is gold, even in pieces.', { playerSuspicion: -0.03, affect: { trust: 0.15 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Bang it on the table', 'A golden gavel gets instant silence.', { sound: 'golden ring', affect: { fear: 0.1, suspicion: 0.1 } }, { target: 'other' }),
    U('Give it as a wedding gift', 'A gift remembered by the whole wedding.', { playerPublicity: 0.2, affect: { trust: 0.25 } }, { target: 'other' })
  ]),
  D('it_pearl_necklace', 'Pearl Necklace', 'treasure', 'A string of small river pearls, each one holding a little moonlight.', false, [
    U('Fasten it around your neck', 'Pearls make even road dust look intentional.', { playerPublicity: 0.2, conditionAdd: 'adorned' }),
    U('Offer it to Mira', 'Something beautiful to take on the south road.', { affect: { trust: 0.25, desire: 0.15 } }, { target: 'other' }),
    U('Offer it to Lady Harmon', 'The Lady\'s fingers curl around the pearls before she smiles.', { affect: { trust: 0.3, desire: 0.1 } }, { target: 'other' }),
    U('Use it to buy silence', 'Pearls are worth a month of a servant\'s wages.', { affect: { trust: 0.1, suspicion: -0.1 } }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Break the string', 'Let the pearls scatter and watch who dives first.', { escape: true, playerPublicity: 0.15, sound: 'pearls bouncing' }),
    U('Use one pearl to check a drink', 'A pearl discolours in some poisons.', { hintClue: 1, journal: 'The pearl turns grey in the cup. Poison.' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Hide it inside a loaf', 'A strange filling, but the baker is not looking.', { hide: true, flag: 'pearls_in_bread' }),
    U('Wear it to the castle', 'A peasant in pearls is either rich or lying.', { playerPublicity: 0.25, playerSuspicion: 0.05 }),
    U('Give it as alms to a shrine', 'The church? The shrine is empty, but the gesture is seen.', { playerPublicity: 0.2, affect: { trust: 0.15 } }, { target: 'other' }),
    U('Count the pearls', 'One is missing — or was missing when you got it.', { hintClue: 1, journal: 'The necklace is one pearl short; the thread was cut and re-tied.' }, { check: { skill: 'observation', difficulty: 'easy' } })
  ]),
  D('it_cursed_idol', 'Cursed Idol', 'treasure', 'A squat black stone idol with too many angles and a smell of wet earth.', false, [
    U('Turn it upside down', 'The base is carved with a spiral that seems to keep turning.', { hintClue: 1, fog: 0.15, sound: 'faint whisper' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Set it on a shelf', 'A room feels smaller once the idol is watching.', { affect: { fear: 0.25 }, light: -0.05, focus: 'shelf' }, { target: 'other' }),
    U('Whisper to it', 'Tell it what you want. Nothing answers. Yet.', { fog: 0.2, sound: 'whispered echo', conditionAdd: 'marked' }),
    U('Show it to Elyra', 'Elyra takes a step back and makes a sign against evil.', { affect: { fear: 0.2, trust: 0.1 }, hintClue: 1 }, { target: 'other' }),
    U('Leave it on a doorstep', 'A curse is easiest to give away.', { affect: { fear: 0.35 }, playerPublicity: 0.1 }, { target: 'other' }),
    U('Use it as a paperweight', 'Nothing blows away with an idol holding it down.', { hide: true, conditionAdd: 'calm' }),
    U('Scratch a name into its base', 'A name and a grudge and a stone that seems to listen.', { flag: 'idol_named', sound: 'stone scratching', playerSuspicion: 0.05 }),
    U('Let it watch a negotiation', 'People agree faster with the idol staring at them.', { affect: { fear: 0.2, trust: 0.05 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Bury it at the crossroads', 'Some things should not be carried into town.', { hide: true, fog: 0.15, journal: 'You bury the idol at the crossroads under cold earth.' }),
    U('Hold it during a storm', 'The idol grows warmer as the thunder rolls.', { weather: { type: 'storm', intensity: 0.7, duration: 2 }, light: -0.1, sound: 'distant thunder' })
  ]),
  D('it_ancient_coin', 'Ancient Coin', 'treasure', 'A coin from no mint you recognize, stamped with a tower beneath a wave.', false, [
    U('Study the stamp', 'A tower under a wave — an old crest, older than the castle.', { hintClue: 1, journal: 'The ancient coin shows a tower beneath a wave: something built before Elderglen.' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Show it to the herbalist', 'Elyra recognizes the tower and goes pale.', { affect: { trust: 0.15, suspicion: 0.1 }, hintClue: 1 }, { target: 'other' }),
    U('Use it as a token', 'The old coin buys a hearing from those who remember the older village.', { affect: { trust: 0.2 }, hintClue: 1 }, { target: 'other' }),
    U('Leave it as a marker', 'An old coin on a ledge marks a place for someone who knows.', { hide: true, flag: 'ancient_coin_marked' }),
    U('Compare it with the well stones', 'The spiral on the well rim matches the coin.', { hintClue: 1, journal: 'The tower-and-wave stamp matches a carving on the old well.' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Toss it in the lake', 'For luck — or as a call to whatever lies below.', { fog: 0.1, sound: 'distant bell', flag: 'coin_given_to_lake' }),
    U('Wear it on a cord', 'People notice old things and wonder where they came from.', { playerPublicity: 0.1, conditionAdd: 'curious' }),
    U('Use it as a bribe', 'Only certain people value a coin they cannot spend.', { affect: { trust: 0.2 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Press it into clay', 'A clean impression of the tower and wave.', { flag: 'coin_impression', sound: 'clay squelch' }),
    U('Ask an old villager about it', 'The old stories come bubbling back.', { hintClue: 1, affect: { trust: 0.1 } }, { target: 'other' })
  ])
];
