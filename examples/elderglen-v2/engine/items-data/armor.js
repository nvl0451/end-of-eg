'use strict';
const { U, D } = require('./_util.js');

module.exports = [
  D('it_leather_armor', 'Leather Armor', 'armor', 'Boiled leather and stubborn stitching; light enough to run in.', false, [
    U('Buckle it on', 'Strap on the leather before stepping into trouble.', { conditionAdd: 'armored' }),
    U('Shrug off a blow', 'Leather spreads a shallow cut into a bruise.', { actorHp: -2, conditionAdd: 'guarding' }, { target: 'other', check: { skill: 'combat', difficulty: 'easy' } }),
    U('Quiet the creak', 'Oil the joints until the leather moves like shadow.', { hide: true, sound: 'soft creak' }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Pass as a huntsman', 'A leather jerkin is the uniform of everyone with no uniform.', { playerSuspicion: -0.05, playerPublicity: 0.05 }),
    U('Cushion a fall', 'A rolled jerkin under a head makes a hard floor bearable.', { actorHp: 2, conditionAdd: 'rested' }),
    U('Wet it for smoke', 'Damp leather turns ash and sparks.', { smoke: 0.2, conditionAdd: 'smoke-tested' }),
    U('Take a knife for an ally', 'Step between the blade and the one who cannot dodge.', { affect: { trust: 0.25 }, actorHp: -4 }, { target: 'other' }),
    U('Cut a strap for a sling', 'Leather straps have a hundred second lives.', { affect: { trust: 0.15 }, conditionAdd: 'bandaged' }, { target: 'other' }),
    U('Hide a coin in the seam', 'The lining of a jerkin is a small, safe pocket.', { playerSuspicion: -0.03, flag: 'coin_sewn_in' }),
    U('Patch it by the fire', 'Needle, thread and a little patience.', { conditionAdd: 'mended', sound: 'needle pull' })
  ]),
  D('it_studded_leather', 'Studded Leather', 'armor', 'Leather reinforced with iron studs; louder and meaner than plain hide.', false, [
    U('Shrug off a club', 'The studs turn a heavy blow aside.', { actorHp: -3, conditionAdd: 'armored' }, { target: 'other', check: { skill: 'combat', difficulty: 'easy' } }),
    U('Swing a studded elbow', 'Elbow strikes are a language of their own.', { targetHp: -4 }, { target: 'other', check: { skill: 'combat', difficulty: 'easy' } }),
    U('Clank like a guard', 'Walk like a patrol and the street looks away.', { playerSuspicion: -0.05, affect: { fear: 0.15 }, sound: 'studded clank' }, { target: 'other', check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Scare a cutpurse', 'Studs catch the light and make purses safer.', { playerPublicity: 0.1, conditionAdd: 'intimidating' }),
    U('Muffle it with wool', 'Bind the studs so they do not sing as you move.', { hide: true, playerSuspicion: -0.04 }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Lend it to a lookout', 'A noisy coat for the one who is meant to be seen.', { affect: { trust: 0.2 }, targetConditionAdd: 'armored' }, { target: 'other' }),
    U('Pour wine on the studs', 'Polish the ironwork and let the room see you preening.', { playerPublicity: 0.15 }),
    U('Pry a stud loose', 'One good iron stud is a coin-sized piece of trade.', { playerSuspicion: -0.03, sound: 'snap' }),
    U('Shield a child from a crowd', 'Your back makes a wall of studded hide.', { affect: { trust: 0.2 }, playerPublicity: 0.05 }, { target: 'other' }),
    U('Sit like a soldier', 'The posture of armored leather tells people to get to the point.', { conditionAdd: 'resolute', sound: 'creak' })
  ]),
  D('it_chainmail', 'Chainmail Shirt', 'armor', 'Rings of black iron that whisper when its wearer moves.', false, [
    U('Don the rings', 'Mail over a linen shirt will stop most edges.', { conditionAdd: 'armored' }),
    U('Turn a blade', 'A slash skitters off linked steel.', { actorHp: -1, conditionAdd: 'ringing' }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Be mistaken for a mercenary', 'Mail buys a certain wary politeness.', { affect: { fear: 0.15, trust: 0.05 } }, { target: 'other' }),
    U('Market the rings', 'Pull a fistful of rings loose for repairs.', { affect: { trust: 0.15 } }, { target: 'other' }),
    U('Scour it with sand', 'A patient hour rubbing the rust away.', { conditionAdd: 'honed', sound: 'rasp rasp' }),
    U('Hang it as a trophy', 'A mail shirt on a wall says the owner served.', { playerPublicity: 0.15, prop: { prop: 'wall', mode: 'trophy' } }),
    U('Drop it as a decoy', 'A chain shirt rattling on the cobbles makes heads turn.', { hide: true, sound: 'rattle clatter' }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Silence the rings', 'Wrap the mail in cloth so it moves like a secret.', { playerSuspicion: -0.05, hide: true }),
    U('Use it to strain water', 'Mail is a surprisingly useful sieve.', { conditionAdd: 'clear-headed', actorHp: 2 }),
    U('Give it to a nervous ally', 'Nothing calms a witness like a little iron.', { affect: { trust: 0.25 }, targetConditionAdd: 'armored' }, { target: 'other' })
  ]),
  D('it_iron_breastplate', 'Iron Breastplate', 'armor', 'A solid front of iron; the back is an act of faith.', false, [
    U('Strap it over the chest', 'A breastplate makes a statement before you speak.', { conditionAdd: 'armored', playerPublicity: 0.1 }),
    U('Take a spear on the plate', 'A solid blow that would have found ribs instead.', { actorHp: -3, conditionAdd: 'guarding' }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Deflect a knife', 'A blade slides off iron and leaves a white scratch.', { playerSuspicion: -0.05, conditionAdd: 'guarded' }),
    U('Bring a tankard to a stop', 'Iron is a fine place to set a drink.', { affect: { trust: 0.1 }, sound: 'tin clink' }, { target: 'other' }),
    U('Shine it as a signal', 'Polish the plate until it can flash at a friend across the square.', { flag: 'signal_flashed', focus: 'self' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Use it as a cook stone', 'A broad flat breastplate belongs over a campfire.', { conditionAdd: 'fed', actorHp: 3 }),
    U('Let an ally hide behind it', 'Step forward and make your chest their wall.', { affect: { trust: 0.2 }, targetConditionAdd: 'guarding' }, { target: 'other' }),
    U('Emboss a mark', 'Hammer a crude sign into the chest to send a message.', { playerPublicity: 0.1, sound: 'tink tink' }),
    U('Wear it into the Ram', 'Let the taproom wonder who you expect to fight.', { affect: { fear: 0.15 }, playerPublicity: 0.05 }, { target: 'other' }),
    U('Loosen a strap', 'Air in your lungs matters more than a perfect silhouette.', { conditionAdd: 'clear-headed', actorHp: 2 })
  ]),
  D('it_plate_armor', 'Plate Armor', 'armor', 'Full harness of polished steel; a fortress you wear.', false, [
    U('Armour yourself completely', 'Every buckle fastened, the visor down.', { conditionAdd: 'armored', playerPublicity: 0.15, sound: 'plate clank' }),
    U('Stand like a statue', 'Hold still and let the steel answer for you.', { affect: { fear: 0.25 }, conditionAdd: 'guarding' }, { target: 'other' }),
    U('Turn a sword with the vambrace', 'Plate is very good at saying no.', { actorHp: -1 }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Charge through a door', 'Weight and momentum, and the room is yours.', { prop: { prop: 'door', mode: 'broken' }, sound: 'crash', shake: 0.25 }, { check: { skill: 'combat', difficulty: 'standard' } }),
    U('Sit down carefully', 'The creaking ceremony of a steel-clad guest taking a chair.', { affect: { trust: 0.1 }, sound: 'plate creak' }, { target: 'other' }),
    U('Polish until it mirrors', 'A polished pauldron catches a watcher behind you.', { hintClue: 1 }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Use the visor as a mask', 'Behind steel, a blush or a smirk is nobody\'s business.', { hide: true, playerSuspicion: -0.05 }),
    U('Shield someone small', 'A steel wall is a life for a child.', { affect: { trust: 0.3 } }, { target: 'other' }),
    U('Swap a pauldron', 'A loose plate is a loud distraction on a stair.', { hide: true, sound: 'clatter-clatter' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Take it off at last', 'Set the pieces down and breathe like a person again.', { actorHp: 3, conditionRemove: 'armored', sound: 'settling steel' })
  ]),
  D('it_buckler', 'Buckler', 'armor', 'A small round shield strapped to the forearm; quick, not proud.', false, [
    U('Parry a blow', 'Snap the buckler into the path of a strike.', { conditionAdd: 'guarding', sound: 'tang' }, { target: 'other', check: { skill: 'combat', difficulty: 'easy' } }),
    U('Punch with the boss', 'The steel nub in the middle is the point.', { targetHp: -4, affect: { anger: 0.1 } }, { target: 'other', check: { skill: 'combat', difficulty: 'easy' } }),
    U('Deflect a knife', 'A buckler catches what a cloak cannot.', { playerSuspicion: -0.05, conditionAdd: 'guarded' }),
    U('Flash it in a duel', 'Turn the polished face to blind an opponent.', { targetConditionAdd: 'dazzled' }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Use it as a plate', 'A buckler makes a fine dish for bread and cheese.', { actorHp: 2, affect: { trust: 0.1 } }, { target: 'other' }),
    U('Bash a lock', 'The rim of a buckler is a blunt key.', { prop: { prop: 'chest', mode: 'broken' }, sound: 'clang' }, { check: { skill: 'combat', difficulty: 'standard' } }),
    U('Prop a shutter open', 'Wedged in place, the round shield keeps a window ajar.', { light: 0.1, prop: { prop: 'shutter', mode: 'propped' } }),
    U('Hang it on the wall', 'A buckler over the door suggests the owner is home.', { playerPublicity: 0.05, prop: { prop: 'wall', mode: 'decorated' } }),
    U('Hide a note behind it', 'A round shield covers a small secret well.', { hide: true, flag: 'note_behind_buckler' }),
    U('Give it to a witness', 'A little steel makes a frightened person braver.', { affect: { trust: 0.2 }, targetConditionAdd: 'guarded' }, { target: 'other' })
  ]),
  D('it_round_shield', 'Round Shield', 'armor', 'Painted wood with an iron rim; a wall you can carry.', false, [
    U('Raise a wall', 'A round shield covers you from shoulder to knee.', { conditionAdd: 'guarding', sound: 'thud' }, { target: 'other', check: { skill: 'combat', difficulty: 'easy' } }),
    U('Shield bash', 'The rim is as much weapon as the arm behind it.', { targetHp: -6, targetConditionAdd: 'staggered' }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Form a line', 'Brace beside an ally and make a shield-wall of two.', { affect: { trust: 0.2 }, conditionAdd: 'shield wall' }, { target: 'other' }),
    U('Carry on your back', 'A round shield on the back catches arrows meant for cowards.', { conditionAdd: 'armored', playerSuspicion: -0.03 }),
    U('Sled down a muddy slope', 'Dignity is a small price for speed.', { escape: true, sound: 'whoosh splat' }, { check: { skill: 'combat', difficulty: 'easy' } }),
    U('Cover the fire', 'A shield over embers keeps the wind from waking them.', { light: -0.1, smoke: 0.15 }),
    U('Paint a warning', 'A red hand on the shield needs no words.', { playerPublicity: 0.15, affect: { fear: 0.2 } }, { target: 'other' }),
    U('Use it as a table', 'Dice, cups and plans sit fine on painted oak.', { affect: { trust: 0.1 }, journal: 'You lay out a plan on the round shield.' }, { target: 'other' }),
    U('Trap light in a window', 'The painted face of a shield throws a signal.', { focus: 'window', flag: 'shield_signal' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Drum on it', 'The beat of a shield brings a crowd.', { sound: 'drumming', playerPublicity: 0.15 })
  ]),
  D('it_kite_shield', 'Kite Shield', 'armor', 'A tall shield that covers a rider from shoulder to ankle.', false, [
    U('Crouch behind it', 'A kite shield makes a doorway of your body.', { conditionAdd: 'guarding' }),
    U('Break a charge', 'Set the point and let the horse-meat decide.', { targetHp: -5, targetConditionAdd: 'staggered' }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Cover a retreat', 'Walk backward with the shield high and no one follows.', { escape: true, conditionAdd: 'guarding' }),
    U('Plant it before a witness', 'A tall shield between a witness and the door is a promise.', { affect: { trust: 0.25, fear: -0.15 } }, { target: 'other' }),
    U('Use it as a stretcher', 'Tie two poles to the rim and carry the hurt.', { affect: { trust: 0.25 }, conditionAdd: 'bandaged' }, { target: 'other' }),
    U('Slide it under a door', 'A shield blocks the gap — and the draft.', { prop: { prop: 'door', mode: 'barred' }, sound: 'scrape' }),
    U('Angle it against arrows', 'Tilt the curved face upward and trust the wood.', { conditionAdd: 'covered', playerSuspicion: -0.05 }),
    U('Carry secrets in the rim', 'The leather rim hides a slit for a folded note.', { hide: true, flag: 'note_in_shield' }),
    U('Let the heraldry speak', 'Even a borrowed crest opens certain doors.', { playerPublicity: 0.2, affect: { trust: 0.1 } }, { target: 'other' }),
    U('Set it as a marker', 'A kite shield on a grave tells the village who fell.', { journal: 'You set the shield as a marker for the fallen.' })
  ]),
  D('it_tower_shield', 'Tower Shield', 'armor', 'As tall as its bearer and about as nimble.', false, [
    U('Hide behind the tower', 'Arrows, stones and arguments all bounce off.', { conditionAdd: 'guarding' }),
    U('Shove a line back', 'Walk into a crowd behind a door-sized shield.', { targetHp: -5, targetConditionAdd: 'pushed back' }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Bar a doorway', 'The shield is almost a wall by itself.', { prop: { prop: 'door', mode: 'blocked' }, sound: 'heavy thunk' }),
    U('Build a barricade', 'Two stools and a tower shield make a siege of a taproom.', { conditionAdd: 'barricaded', playerPublicity: 0.1 }),
    U('Cover a healer', 'A healer kneeling over a wound needs a wall.', { affect: { trust: 0.3 }, targetConditionAdd: 'guarding' }, { target: 'other' }),
    U('Use it as a step', 'Stand on the rim to look over a wall.', { hintClue: 1, sound: 'scrape' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Make it a notice board', 'Nail a warning to the wood where the square can read it.', { playerPublicity: 0.15, flag: 'notice_nailed' }),
    U('Slow an angry crowd', 'The shield does not need to strike to be felt.', { affect: { fear: 0.15 }, conditionAdd: 'guarding' }, { target: 'other' }),
    U('Tilt it against the sun', 'A tall shadow makes a quiet square feel watched.', { affect: { suspicion: 0.1, fear: 0.1 }, light: -0.05 }, { target: 'other' }),
    U('Paint a warning on both sides', 'When the shield turns, the message changes.', { playerPublicity: 0.2, sound: 'brush on wood' })
  ]),
  D('it_iron_helmet', 'Iron Helmet', 'armor', 'A dented pot for the head that has saved more than one fool.', false, [
    U('Put it on', 'A dent is better than a hole in the skull.', { conditionAdd: 'helmeted', actorHp: 1 }),
    U('Headbutt', 'An iron brow beats a bare one.', { targetHp: -4 }, { target: 'other', check: { skill: 'combat', difficulty: 'easy' } }),
    U('Hide your face', 'A lowered visor makes a stranger of anyone.', { hide: true, playerSuspicion: -0.04 }),
    U('Use it as a bowl', 'A helmet holds stew, water or a very large drink.', { actorHp: 2, affect: { trust: 0.1 } }, { target: 'other' }),
    U('Clang it as an alarm', 'Iron on stone carries across a square.', { sound: 'clang clang', playerPublicity: 0.15 }),
    U('Cook an egg on the visor', 'A warm helmet and a foolish bet.', { conditionAdd: 'fed', sound: 'sizzle' }),
    U('Turn it upside down for coins', 'A beggar\'s bowl of iron.', { affect: { trust: 0.1 }, playerPublicity: 0.05 }, { target: 'other' }),
    U('Catch the light', 'A polished helm catches the eye of a friend across the crowd.', { flag: 'helmet_flash', focus: 'self' }),
    U('Sleep with it close', 'A helmet under the head keeps the rain off.', { conditionAdd: 'rested', actorHp: 2 }),
    U('Give it to a recruit', 'A dented helm is a heavy sort of kindness.', { affect: { trust: 0.2 }, targetConditionAdd: 'helmeted' }, { target: 'other' })
  ]),
  D('it_steel_gauntlets', 'Steel Gauntlets', 'armor', 'Articulated steel gloves for hands that need to touch dangerous things.', false, [
    U('Clench a fist', 'Steel knuckles end a brawl quickly.', { targetHp: -5, affect: { anger: 0.1 } }, { target: 'other', check: { skill: 'combat', difficulty: 'easy' } }),
    U('Grip a hot pan', 'Carry a pot off the fire without a blister.', { conditionAdd: 'steady hands', sound: 'clank' }),
    U('Break a lock', 'The steel hand does the work of a crowbar.', { prop: { prop: 'lockbox', mode: 'broken' }, sound: 'snap' }, { check: { skill: 'combat', difficulty: 'standard' } }),
    U('Reach into a trap', 'A spring-jawed snare snaps on steel instead of fingers.', { playerSuspicion: -0.03, sound: 'snap clang' }),
    U('Shatter a bottle', 'Threaten with a fist wrapped in steel.', { affect: { fear: 0.2 }, sound: 'glass smash' }, { target: 'other' }),
    U('Climb a rough wall', 'Gauntlets make handholds of broken stone.', { escape: true, sound: 'scrape scrape' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Scoop coals', 'Carry fire to another hearth without burning yourself.', { light: 0.15, smoke: 0.1 }),
    U('Take a blade barehanded', 'Catch the edge and make its owner reconsider.', { conditionAdd: 'guarded', targetConditionAdd: 'disarmed' }, { target: 'other', check: { skill: 'combat', difficulty: 'hard' } }),
    U('Polish the knuckles', 'Shine the steel and let them catch the firelight.', { playerPublicity: 0.1, affect: { fear: 0.1 } }, { target: 'other' }),
    U('Hide a small key', 'A gauntlet cuff is a discreet pocket.', { hide: true, flag: 'key_in_gauntlet' })
  ]),
  D('it_leather_boots', 'Leather Boots', 'armor', 'Soft soles and a good grip; the start of every escape story.', false, [
    U('Walk softly', 'Soft soles make quiet steps.', { hide: true, playerSuspicion: -0.04 }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Run for it', 'Good boots are half of any flight.', { escape: true, sound: 'pattering boots' }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Kick a door in', 'A solid heel and a bad lock.', { prop: { prop: 'door', mode: 'opened' }, sound: 'bang' }, { check: { skill: 'combat', difficulty: 'easy' } }),
    U('Tramp like a guard', 'Heavy boots make people assume authority.', { affect: { fear: 0.1 }, playerSuspicion: -0.03 }, { target: 'other' }),
    U('Muddy footprints', 'Track a mark through a clean hall and watch who notices.', { dust: 0.2, hintClue: 1 }),
    U('Use as a pillow', 'A rolled cloak and a boot make a roadside bed.', { conditionAdd: 'rested', actorHp: 2 }),
    U('Slap a table to get attention', 'A boot heel on oak is an effective gavel.', { sound: 'table thump', playerPublicity: 0.1 }),
    U('Hide a note in the sole', 'A folded paper under a leather insole travels far.', { hide: true, flag: 'note_in_boot' }),
    U('Tread on a fuse', 'Stamp out a burning cord before it reaches the powder.', { smoke: 0.15, sound: 'stomp' }),
    U('Gift a pair to a servant', 'Good boots are a kindness remembered.', { affect: { trust: 0.2 } }, { target: 'other' })
  ])
];
