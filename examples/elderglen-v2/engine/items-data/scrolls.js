'use strict';
const { U, D } = require('./_util.js');

module.exports = [
  D('it_scroll_fireball', 'Scroll of Fireball', 'scroll', 'A scorched scroll that smells of sulfur and bad decisions.', true, [
    U('Read it at a foe', 'The words catch, and a ball of flame leaps from your hand.', { targetHp: -16, targetConditionAdd: 'burned', light: 0.3, smoke: 0.4, sound: 'roar of flame' }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Burn a barricade', 'The scroll turns timber and rope into a beacon.', { prop: { prop: 'barricade', mode: 'burning' }, light: 0.35, smoke: 0.5, sound: 'whoomp' }),
    U('Light a signal fire', 'A pillar of fire on the hill will be seen for miles.', { light: 0.35, smoke: 0.45, flag: 'signal_fire', focus: 'wide' }),
    U('Clear a cellar of rats', 'Heat, smoke and a great many small feet running.', { smoke: 0.55, hintClue: 1, sound: 'scurrying' }),
    U('Forge a warning', 'Scorch a mark into a door that no one can mistake.', { flag: 'burned_warning', playerPublicity: 0.15, smoke: 0.25, sound: 'searing hiss' }),
    U('Blast a lock off', 'The iron glows and gives.', { prop: { prop: 'lock', mode: 'melted' }, light: 0.2, smoke: 0.25 }, { check: { skill: 'combat', difficulty: 'easy' } }),
    U('Scare a crowd', 'A gout of flame over their heads and the square empties.', { affect: { fear: 0.45 }, playerPublicity: 0.25 }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Create a wall of fire', 'No one crosses the doorway while it burns.', { light: 0.3, smoke: 0.45, flag: 'fire_wall', playerPublicity: 0.15 }),
    U('Warm a frozen room', 'A dangerous hearth, but a hearth.', { light: 0.25, conditionAdd: 'warmed', smoke: 0.2 }),
    U('Burn the scroll in your hand', 'Better than letting someone else read it.', { clearFlag: 'scroll_fireball_evidence', playerSuspicion: -0.08, smoke: 0.15, sound: 'paper crackle' })
  ]),
  D('it_scroll_healing', 'Scroll of Healing', 'scroll', 'A clean white scroll with letters that look like closed wounds.', true, [
    U('Read it over yourself', 'Light gathers around your hurts.', { actorHp: 25, conditionRemove: ['bleeding', 'winded', 'dazed'] }),
    U('Read it over an ally', 'Hold the scroll open above a friend.', { targetHp: 25, targetConditionRemove: 'bleeding', affect: { trust: 0.3 } }, { target: 'other' }),
    U('Mend a broken bone', 'The words are slow and the mending slower.', { targetHp: 15, targetConditionRemove: 'broken bone', affect: { trust: 0.35 } }, { target: 'other' }),
    U('Burn a fever out', 'The parchment flares and the sweat breaks.', { targetHp: 12, targetConditionRemove: 'fevered' }, { target: 'other' }),
    U('Heal a horse', 'The mare stops favoring her leg.', { targetHp: 15, affect: { trust: 0.2 } }, { target: 'other' }),
    U('Soothe a cough', 'A small mercy for a long night.', { targetHp: 8, targetConditionRemove: 'coughing', affect: { trust: 0.15 } }, { target: 'other' }),
    U('Trade it to the herbalist', 'Elyra pays in knowledge what the scroll costs in light.', { hintClue: 1, affect: { trust: 0.25 } }, { target: 'other' }),
    U('Read it in the square', 'Let the village see a healer at work.', { playerPublicity: 0.25, actorHp: 8 }),
    U('Keep it dry', 'A healing scroll ruined by rain is just wet paper.', { hide: true, flag: 'healing_scroll_kept' }),
    U('Copy its opening lines', 'The first words are simple enough to remember and hum.', { conditionAdd: 'inspired', journal: 'You memorize the opening of the healing scroll.' })
  ]),
  D('it_scroll_warding', 'Scroll of Warding', 'scroll', 'A grey scroll sealed with silver thread; the air feels quieter near it.', true, [
    U('Read it over yourself', 'A shimmer settles on your skin like cool water.', { conditionAdd: 'warded', actorHp: 5 }),
    U('Shield an ally', 'Draw the ward around someone else.', { targetConditionAdd: 'warded', affect: { trust: 0.25 } }, { target: 'other' }),
    U('Ward a doorway', 'Nothing hostile crosses the threshold for a while.', { prop: { prop: 'door', mode: 'warded' }, light: 0.1, sound: 'soft chime' }),
    U('Ward a chest', 'Even if the key is stolen, the box stays shut.', { prop: { prop: 'chest', mode: 'warded' }, light: 0.05 }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Quiet a haunted room', 'The cold spot in the corner thins and fades.', { fog: 0.1, conditionAdd: 'calm', sound: 'whisper fading' }),
    U('Turn a blade', 'The ward catches the first strike like a hand on a wrist.', { actorHp: -2, conditionAdd: 'guarded' }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Seal a letter', 'No one opens the wax while the ward holds.', { flag: 'letter_warded', sound: 'chime' }),
    U('Ward the taproom door', 'The Ram sleeps safer for one night.', { affect: { trust: 0.2 }, playerPublicity: 0.1 }, { target: 'other' }),
    U('Calm a panicking witness', 'The shimmer slows their breathing.', { targetConditionRemove: 'frightened', affect: { trust: 0.2 } }, { target: 'other' }),
    U('Tear it into charms', 'Small scraps for small protections.', { conditionAdd: 'warded', flag: 'ward_scraps' })
  ]),
  D('it_torn_letter', 'Torn Letter', 'scroll', 'A half-letter, the rest torn away; the missing words itch more than the ones that remain.', false, [
    U('Read it carefully', 'The tearing hides a name, but not the seal.', { hintClue: 1, journal: 'The torn letter mentions a debt and a meeting after dark.' }),
    U('Piece it with another scrap', 'Two halves of a story almost make a whole.', { flag: 'letter_mended', hintClue: 1 }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Show it to Bram', 'Let the tavern keeper read the words and watch his face.', { affect: { trust: 0.15, suspicion: 0.1 }, hintClue: 1 }, { target: 'other' }),
    U('Show it to Elyra', 'The herbalist reads the half-page and her mouth tightens.', { affect: { suspicion: 0.15 }, hintClue: 1 }, { target: 'other' }),
    U('Show it to the Lord', 'His eyes linger on the missing corner a moment too long.', { affect: { suspicion: 0.1 }, hintClue: 1 }, { target: 'other' }),
    U('Hold it to the light', 'A watermark appears: the castle\'s tower.', { flag: 'letter_watermark', journal: 'A tower watermark shows through the paper.' }),
    U('Offer it for sale', 'A secret is worth whatever someone fears it says.', { playerSuspicion: -0.03, affect: { suspicion: 0.15 } }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Burn the torn half', 'Destroy what remains so no one else can use it.', { clearFlag: 'torn_letter_evidence', playerSuspicion: -0.05, smoke: 0.1 }),
    U('Fold it into a hiding place', 'Sewn into a lining, it travels quietly.', { hide: true, flag: 'letter_hidden' }),
    U('Frame someone with it', 'Plant the letter where the wrong person will be blamed.', { playerSuspicion: 0.06, flag: 'letter_planted', affect: { suspicion: 0.2 } }, { target: 'other', check: { skill: 'stealth', difficulty: 'standard' } })
  ]),
  D('it_sealed_letter', 'Sealed Letter', 'scroll', 'A crisp letter with a pressed wax seal. Opening it makes a sound like a held breath.', false, [
    U('Open it', 'Warm wax breaks; the words inside are sharper than a knife.', { hintClue: 1, journal: 'The letter names a payment due and a place by the forest.' }),
    U('Break the seal carefully', 'Steam, a thin blade and a steady hand leave the wax whole.', { flag: 'seal_intact', hintClue: 1, playerSuspicion: -0.03 }, { check: { skill: 'stealth', difficulty: 'hard' } }),
    U('Show it to the recipient', 'Watch whether they read too quickly or not at all.', { affect: { trust: 0.1, suspicion: 0.15 }, hintClue: 1 }, { target: 'other' }),
    U('Deliver it unopened', 'A sealed letter is a favour owed by whoever sent it.', { affect: { trust: 0.25 }, playerSuspicion: -0.05 }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Copy its words', 'The original keeps its seal; the copy keeps its secret.', { hintClue: 1, journal: 'You copy the letter by candlelight.' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Forge a different letter', 'A similar hand, a different promise.', { flag: 'forged_letter', playerSuspicion: 0.04 }, { target: 'other', check: { skill: 'stealth', difficulty: 'hard' } }),
    U('Threaten to open it', 'Some people prefer an unopened letter to a read one.', { affect: { fear: 0.25, anger: 0.1 } }, { target: 'other' }),
    U('Burn the letter', 'Let the seal melt and the words go up.', { clearFlag: 'sealed_letter_evidence', playerSuspicion: -0.06, smoke: 0.12 }),
    U('Tuck it inside a book', 'Hidden between pages, a letter waits for a careful reader.', { hide: true, flag: 'letter_in_book' }),
    U('Send it to the castle', 'The right eyes in the right tower.', { affect: { trust: 0.15 }, flag: 'letter_sent_to_castle' }, { target: 'other' })
  ]),
  D('it_weathered_notebook', 'Weathered Notebook', 'scroll', 'A detective\'s notebook, its cover soft with use and its first page signed in faded ink.', false, [
    U('Review your notes', 'Read the old observations and look for the gap.', { hintClue: 1, journal: 'You reread your notes and notice a detail you had skipped over.' }),
    U('Write down what the village said', 'Put every whisper in order and see which direction it points.', { hintClue: 1, playerSuspicion: -0.02 }),
    U('Compare two testimonies', 'Set one account beside another; the contradiction is the clue.', { hintClue: 1, journal: 'The two stories cannot both be true.' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Sketch the dead man\'s square', 'Draw the square from memory and mark where everyone stood.', { hintClue: 1, journal: 'The sketch shows who stood where — and who claimed not to be there.' }),
    U('Press a flower in the pages', 'The notebook keeps fragile evidence safe.', { flag: 'pressed_flower', conditionAdd: 'calm' }),
    U('Show your notes to an ally', 'Let someone else look at your reasoning.', { affect: { trust: 0.2 } }, { target: 'other' }),
    U('Write a warning to yourself', 'A note in the margin for tomorrow.', { conditionAdd: 'prepared', journal: 'A warning to yourself: trust the ones who check the locks.' }),
    U('Tear out a page', 'Some notes are more useful as a loose message.', { flag: 'loose_page', journal: 'You tear out one page and fold it away.' }),
    U('Test the binding', 'Loose pages fall open where the truth was pressed flat.', { hintClue: 1 }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Read the cover inscription', 'A name you have seen before: a previous detective.', { journal: 'The previous owner wrote: "In Elderglen, the quietest door hides the loudest debt."', focus: 'self' })
  ]),
  D('it_grimoire', 'Grimoire', 'scroll', 'A black-bound book whose pages turn to one another when the air moves.', false, [
    U('Read the index', 'Names of things that should sleep; one page is marked by a ribbon.', { hintClue: 1, journal: 'The grimoire\'s ribbon stops at a page about the lake and what was sunk beneath it.' }),
    U('Read a ritual aloud', 'The room grows colder and the candles bend toward the book.', { setLight: 0.35, sound: 'whispering pages', affect: { fear: 0.2 } }, { target: 'other' }),
    U('Use it to question a spirit', 'Ask a question the dead can hear.', { hintClue: 1, fog: 0.25, sound: 'hollow knock' }, { check: { skill: 'charm', difficulty: 'hard' } }),
    U('Show it to the herbalist', 'Elyra goes very still; she recognizes the binding.', { affect: { trust: 0.15, suspicion: 0.15 }, hintClue: 1 }, { target: 'other' }),
    U('Burn a page', 'The ink screams before it curls.', { smoke: 0.25, clearFlag: 'grimoire_page_evidence', playerSuspicion: -0.04 }),
    U('Ward a room by reading', 'The words settle over a doorway like frost.', { conditionAdd: 'warded', light: 0.05 }),
    U('Use it as a hiding place', 'A hollow cut in the pages holds a small object.', { hide: true, flag: 'hollow_book' }),
    U('Read the marginalia', 'Previous readers argued with the author in the margins.', { hintClue: 2 }),
    U('Check the lock on the cover', 'The clasp is not locked — but something is caught in it: a strand of hair.', { hintClue: 1 }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Leave it where it will be found', 'A book like this changes the room it waits in.', { affect: { fear: 0.3 }, flag: 'grimoire_left', sound: 'page flutter' }, { target: 'other' })
  ]),
  D('it_spell_tome', 'Spell Tome', 'scroll', 'A heavy blue-bound volume with a locked clasp and diagrams that hurt to look at.', false, [
    U('Study the first chapter', 'The theory is dense; a little sticks.', { hintClue: 1, journal: 'The tome explains how to anchor a small ward.' }),
    U('Learn a working', 'You practice the gestures until the candle flickers in time.', { conditionAdd: 'trained', light: -0.05, sound: 'turning pages' }),
    U('Look up a counter-spell', 'Just in case the dark does something unusual.', { conditionAdd: 'warded', hintClue: 1 }),
    U('Use it as a doorstop', 'A tome this heavy has practical uses.', { prop: { prop: 'door', mode: 'propped' }, affect: { trust: 0.05 } }, { target: 'other' }),
    U('Show the diagrams to a scholar', 'Point at the circle that keeps repeating.', { hintClue: 1, affect: { trust: 0.15 } }, { target: 'other' }),
    U('Trade it to the herbalist', 'Elyra wants the chapter on herbs that walk.', { affect: { trust: 0.3 }, hintClue: 1 }, { target: 'other' }),
    U('Recite from it to a crowd', 'A few words and the room leans in.', { playerPublicity: 0.2, affect: { fear: 0.15 } }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Tear out a diagram', 'A circle on parchment, useful to someone who knows how to read it.', { flag: 'stolen_diagram', hintClue: 1 }),
    U('Break the clasp', 'The book was not meant to be read by just anyone.', { sound: 'clasp snaps', light: 0.05 }),
    U('Use it to settle a bet', 'A tome dropped on a table ends an argument about weight.', { affect: { trust: 0.1 }, sound: 'heavy thud' }, { target: 'other' })
  ]),
  D('it_worn_map', 'Worn Map', 'scroll', 'A creased map of Elderglen with several corners rubbed thin from folding.', false, [
    U('Study the map', 'Mark where the landmarks should be and where they are.', { hintClue: 1, journal: 'The map shows a hidden path behind the stables.' }),
    U('Compare it with the square', 'One building is missing; another has moved.', { hintClue: 1 }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Show it to a local', 'Let someone who has lived here point out what has changed.', { hintClue: 1, affect: { trust: 0.15 } }, { target: 'other' }),
    U('Mark a safe route', 'Draw a way around the Lord\'s patrols.', { escape: true, sound: 'pencil scratch' }),
    U('Fold it into a signal', 'The map becomes a small flag on a stick.', { flag: 'map_signal', focus: 'wide' }),
    U('Use it to hide a page', 'A folded map makes a sleeve for a letter.', { hide: true, flag: 'map_hides_page' }),
    U('Trace the old walls', 'Old boundaries can matter more than new ones.', { hintClue: 1, journal: 'The map marks the old boundary stones around the square.' }),
    U('Sell a copy', 'The village\'s geography is worth a few coins to a stranger.', { playerSuspicion: -0.02, affect: { trust: 0.1 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Check the scale', 'The distances are wrong — deliberately?', { hintClue: 1 }, { check: { skill: 'observation', difficulty: 'hard' } }),
    U('Use it to start a fire', 'Paper burns as well as kindling when it must.', { light: 0.12, conditionAdd: 'warmed', smoke: 0.1 })
  ]),
  D('it_treasure_map', 'Treasure Map', 'scroll', 'A yellowed map with an X in red ink and a path that starts at the tavern.', false, [
    U('Study the route', 'Trace the dotted path from the Ram to the X.', { hintClue: 1, journal: 'The treasure map\'s path starts at the Ram and ends near the forest.' }),
    U('Show it to Bram', 'The tavern keeper squints at the Ram on the map.', { affect: { trust: 0.1, suspicion: 0.1 }, hintClue: 1 }, { target: 'other' }),
    U('Check the X', 'The mark is near a place you have already searched — or thought you had.', { hintClue: 1 }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Hold it to the fire', 'Heat brings faint ink up from under the surface.', { hintClue: 1, light: 0.1, sound: 'paper crackle' }),
    U('Follow the trail on foot', 'Walk the route and see what the map leaves out.', { escape: true, hintClue: 1 }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Bury a fake X', 'Let someone else dig for a while.', { playerSuspicion: -0.03, flag: 'false_treasure_planted' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Trade it for a night\'s lodging', 'Every tavern keeper loves a treasure map.', { affect: { trust: 0.2 }, playerSuspicion: -0.03 }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Guard it jealously', 'A treasure map makes a man check his pockets often.', { hide: true, flag: 'treasure_map_hidden' }),
    U('Compare it with the worn map', 'Two maps, two versions of the same village.', { hintClue: 2 }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Fold it into a boat', 'A child\'s game with a map that promised so much.', { affect: { trust: 0.1 }, journal: 'You fold the map into a little paper boat and set it on the well.' }, { target: 'other' })
  ]),
  D('it_deed_ownership', 'Deed of Ownership', 'scroll', 'A heavy parchment with a wax seal naming the Gilded Ram and its forfeiture clause.', false, [
    U('Read the deed closely', 'The fine print has a condition the Lord would rather nobody read.', { hintClue: 1, journal: 'The deed contains a clause: forfeiture is void if the debt is paid in full.' }),
    U('Show it to Bram', 'The deed for his own tavern in your hands changes the conversation.', { affect: { trust: 0.15, fear: 0.2 } }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Offer it to Mira', 'A deed and a promise might be enough to open a door.', { affect: { trust: 0.25, desire: 0.1 } }, { target: 'other' }),
    U('Present it to the Lord', 'Lay the parchment before the Lord and point at the clause.', { playerPublicity: 0.2, affect: { anger: 0.15, suspicion: 0.1 } }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Use it to claim a stake', 'The parchment says the Ram can be held by whoever clears its debt.', { tavernStep: 1, playerPublicity: 0.1 }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Have a scribe copy it', 'A fair copy for the village, the original stays with you.', { hintClue: 1, playerPublicity: 0.1 }),
    U('Brandish it in the taproom', 'Let the drinkers see whose name might be over the door.', { affect: { trust: 0.1, fear: 0.1 }, playerPublicity: 0.15 }, { target: 'other' }),
    U('Hide it in the cellar', 'The safest place for a deed is under the bar.', { hide: true, flag: 'deed_hidden_in_cellar' }),
    U('Threaten to burn it', 'A deed in flames is a future in ashes — for someone.', { affect: { fear: 0.35 }, sound: 'candle hiss' }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Check the seal', 'The wax bears the Lord\'s mark; someone will swear it is a forgery.', { hintClue: 1 }, { check: { skill: 'observation', difficulty: 'standard' } })
  ]),
  D('it_contract_debt', 'Contract of Debt', 'scroll', 'A crisp contract with the Ram\'s debt written large and the Lord\'s name at the bottom.', false, [
    U('Read the terms', 'The interest is cruel and the deadline is soon.', { hintClue: 1, journal: 'The debt falls due at the end of the month; the Lord may seize the Ram on default.' }),
    U('Show it to Bram', 'Watch him read the number at the bottom.', { affect: { trust: 0.1, fear: 0.1 } }, { target: 'other' }),
    U('Offer to buy the debt', 'Own the debt and you own a piece of the Ram.', { tavernStep: 1, affect: { trust: 0.1 } }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } }),
    U('Show it to Igan', 'The stable master reads the Ram\'s debt with great interest.', { affect: { trust: 0.15, suspicion: 0.1 } }, { target: 'other' }),
    U('Use it as leverage', 'A contract is a leash with a signature on it.', { affect: { fear: 0.2 }, playerSuspicion: 0.03 }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Tear up a copy', 'A copy destroyed is still a copy; a signature is what matters.', { clearFlag: 'debt_copy', playerSuspicion: -0.03, sound: 'paper tearing' }),
    U('Hide it in your coat', 'Paper thin, but it weighs on whoever carries it.', { hide: true, flag: 'contract_hidden' }),
    U('Compare signatures', 'The Lord\'s signature has a tremor in the last stroke.', { hintClue: 1 }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Sell the contract to a third party', 'Let someone else hold the Ram\'s leash.', { affect: { trust: 0.15 }, playerSuspicion: -0.02 }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Burn the debt', 'A debt destroyed in public makes a fine story.', { playerPublicity: 0.25, tavernStep: 1, smoke: 0.15, sound: 'paper crackle' }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } })
  ])
];
