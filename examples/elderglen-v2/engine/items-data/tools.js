'use strict';
const { U, D } = require('./_util.js');

module.exports = [
  D('it_rusty_key', 'Rusty Key', 'tool', 'A small key furred with orange rust; it looks like it fits something old.', false, [
    U('Try it on a door', 'Rust grinds, then something gives.', { prop: { prop: 'door', mode: 'unlocked' }, sound: 'rusty click' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Open a cellar lock', 'The Ram\'s cellar has not been opened this way in years.', { prop: { prop: 'cellar', mode: 'unlocked' }, sound: 'creak' }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Oil away the rust', 'A little grease and the teeth are sharp again.', { conditionAdd: 'prepared', sound: 'soft scrape' }),
    U('Identify it by its bow', 'The bow has a tiny mark: a ram\'s horn.', { hintClue: 1, journal: 'The rusty key\'s bow is stamped with a ram\'s horn.' }),
    U('Leave it in a lock', 'Half-turned, a key jams a mechanism.', { prop: { prop: 'door', mode: 'jammed' }, sound: 'click' }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Offer it to Bram', 'Ask the tavern keeper if he recognizes his own key.', { affect: { trust: 0.1, suspicion: 0.1 }, hintClue: 1 }, { target: 'other' }),
    U('Use it to scrape wax', 'The key\'s teeth lift a seal without breaking it.', { flag: 'seal_lifted', sound: 'wax scrape' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Tap it against a tankard', 'A signal only a fellow conspirator would know.', { affect: { trust: 0.15 }, sound: 'clink clink clink' }, { target: 'other' }),
    U('Hang it on a nail', 'A key left in plain sight is one nobody searches for.', { hide: true, flag: 'key_left_visible' }),
    U('Try it on a chest', 'Wrong lock; the key bends slightly.', { sound: 'creak', playerSuspicion: 0.03 }, { check: { skill: 'stealth', difficulty: 'hard' } })
  ]),
  D('it_iron_key', 'Iron Key', 'tool', 'A heavy iron key with a square bow; it belongs to something serious.', false, [
    U('Unlock the iron gate', 'The key turns with a deep, satisfying clunk.', { prop: { prop: 'gate', mode: 'unlocked' }, sound: 'deep clunk' }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Open the Ram\'s strongbox', 'A square key for a square lock.', { prop: { prop: 'strongbox', mode: 'unlocked' }, sound: 'click' }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Lock a door behind you', 'Make sure nobody follows.', { prop: { prop: 'door', mode: 'locked' }, sound: 'heavy lock' }),
    U('Show it to a guard', 'A guard\'s key is a guard\'s authority.', { affect: { trust: 0.15, fear: 0.05 }, playerSuspicion: -0.04 }, { target: 'other' }),
    U('Weigh it in your palm', 'Heavy enough to be a club in a pinch.', { targetHp: -3 }, { target: 'other', check: { skill: 'combat', difficulty: 'easy' } }),
    U('Use it to break a seal', 'Heavy iron, cracked wax, opened letter.', { flag: 'seal_broken', hintClue: 1 }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Trace its twin', 'The key has a number scratched into the bow: a cell number.', { hintClue: 1, journal: 'A number is scratched into the iron: the castle cells.' }),
    U('Hide it under a stone', 'A heavy key dropped in a pocket makes a telltale clink.', { hide: true, flag: 'iron_key_hidden' }),
    U('Toss it to a prisoner', 'Mercy or mischief, depending on who catches it.', { affect: { trust: 0.3 }, escape: false }, { target: 'other' }),
    U('Return it to the castle', 'A small, calculated act of honesty.', { affect: { trust: 0.2 }, playerSuspicion: -0.08 }, { target: 'other' })
  ]),
  D('it_skeleton_key', 'Skeleton Key', 'tool', 'A long, notched key that seems to fit everything and nothing.', false, [
    U('Open any simple lock', 'The notches find the tumblers surprisingly well.', { prop: { prop: 'lock', mode: 'unlocked' }, sound: 'soft click' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Pick a tavern room', 'A quick look while the guests are drinking downstairs.', { hintClue: 1, playerSuspicion: 0.04, sound: 'tiny click' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Open a chest in the square', 'Nobody watches the notice board closely.', { prop: { prop: 'notice chest', mode: 'unlocked' }, playerSuspicion: 0.03 }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Unlock a cell', 'The castle cells have old locks.', { prop: { prop: 'cell', mode: 'unlocked' }, sound: 'metal groan' }, { check: { skill: 'stealth', difficulty: 'hard' } }),
    U('Leave a lock untouched', 'A skeleton key is a secret; the empty keyhole looks normal.', { playerSuspicion: -0.03, hide: true }),
    U('Show it to a lockpick', 'Trade tips with someone who knows locks.', { affect: { trust: 0.15 }, hintClue: 1 }, { target: 'other' }),
    U('Jam a lock from inside', 'Turn it halfway and snap the bow — almost a lock.', { prop: { prop: 'door', mode: 'jammed' }, sound: 'snap' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Open the strongbox quietly', 'Even better than the iron key: no one hears it turn.', { prop: { prop: 'strongbox', mode: 'unlocked' }, hide: true }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Try it on a cupboard', 'The herbalist keeps a plain lock on the wrong door.', { hintClue: 1, sound: 'click' }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Pass it off as a curiosity', 'A key with a dozen uses is also a fine misdirection.', { affect: { trust: 0.1 }, playerPublicity: 0.05 }, { target: 'other' })
  ]),
  D('it_lockpick_set', 'Lockpick Set', 'tool', 'A roll of thin steel tools, each one a tiny argument against privacy.', false, [
    U('Pick a simple lock', 'Feel for the pins; one by one they give.', { prop: { prop: 'lock', mode: 'unlocked' }, sound: 'tick tick click' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Pick a chest', 'A strongbox is only as stubborn as its maker.', { prop: { prop: 'strongbox', mode: 'unlocked' }, playerSuspicion: 0.03 }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Crack a window latch', 'Reach through and lift the bar.', { escape: true, sound: 'soft metallic tick' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Open a cellar at night', 'Work by feel, not by light.', { prop: { prop: 'cellar', mode: 'unlocked' }, hide: true, light: -0.05 }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Practice on a broken lock', 'Keep your fingers nimble for the real thing.', { conditionAdd: 'steady' }),
    U('Show them to a guard', 'A guard who sees your picks will want to know why.', { affect: { suspicion: 0.2, fear: 0.1 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' }, fail: { playerSuspicion: 0.15 } }),
    U('Pick a desk drawer', 'Letters and ledgers love drawers.', { hintClue: 1, sound: 'click' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Strip rust from a lock', 'A working pick clears a pin before the real attempt.', { conditionAdd: 'prepared', hide: true }),
    U('Use a fishhook pick as a tool', 'Nothing here is only for locks.', { prop: { prop: 'crate', mode: 'opened' }, sound: 'creak' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Drop the set in a pocket of a suspect', 'A set of picks is a suspicious thing to carry.', { playerSuspicion: 0.04, flag: 'picks_planted' }, { target: 'other', check: { skill: 'stealth', difficulty: 'standard' } })
  ]),
  D('it_rope_coil', 'Rope Coil', 'tool', 'Coiled hemp, waxed and trustworthy, with a knotted end.', false, [
    U('Climb down a wall', 'Anchor and lean; the rope holds.', { escape: true, sound: 'rope creak' }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Tie a door shut', 'A few tight turns and the handle will not move.', { prop: { prop: 'door', mode: 'tied' }, sound: 'tight creak' }),
    U('Snare a startled guard', 'A loop, a pull, and down he goes.', { targetConditionAdd: 'bound', affect: { fear: 0.25 } }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Throw a line across a gap', 'A rope makes a bridge of a gap.', { escape: true, sound: 'rope whirr' }, { check: { skill: 'combat', difficulty: 'standard' } }),
    U('Tie a witness to a chair', 'A quiet witness is easier to keep.', { targetConditionAdd: 'bound', affect: { trust: -0.1 } }, { target: 'other', check: { skill: 'combat', difficulty: 'easy' } }),
    U('Lower a bundle through a window', 'A secret leaves by rope, not by door.', { hide: true, flag: 'bundle_lowered' }),
    U('Tie a rope trip-line', 'A small fall can save a chase.', { flag: 'trip_line_set', sound: 'fiber tightening' }),
    U('Keep a horse from wandering', 'A knot around a post and the mare stays put.', { affect: { trust: 0.15 }, sound: 'rope stretching' }, { target: 'other' }),
    U('Fix the well bucket', 'A new rope, a working well.', { affect: { trust: 0.2 }, playerPublicity: 0.1 }, { target: 'other' }),
    U('Unwind it for a plan', 'Lay the rope out as a map of where everyone stands.', { hintClue: 1, journal: 'You lay out the rope in a circle and see the shape of the night.' })
  ]),
  D('it_grappling_hook', 'Grappling Hook', 'tool', 'Three iron claws on a ring; they have climbed more walls than their owner.', false, [
    U('Hook a wall and climb', 'A throw, a bite of iron and the wall is a road.', { escape: true, sound: 'scrape thunk' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Hook a window sill', 'Swing across the alley and through the shutters.', { escape: true, hide: true }, { check: { skill: 'stealth', difficulty: 'hard' } }),
    U('Catch a ledge', 'Stop a fall before it becomes one.', { actorHp: -2, conditionAdd: 'steady', sound: 'clank grab' }),
    U('Pull down a hanging sign', 'The Ram\'s sign rattles onto the cobbles.', { prop: { prop: 'sign', mode: 'fallen' }, sound: 'crash', playerPublicity: 0.1 }),
    U('Drag a plank across a gap', 'A hook turns a loose board into a bridge.', { escape: true, sound: 'wood scrape' }),
    U('Snag a package from a ledge', 'The claws bring down what fingers cannot reach.', { hintClue: 1, sound: 'claw click' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Claw at a foe from range', 'A thrown hook leaves a nasty message.', { targetHp: -5, targetConditionAdd: 'scratched' }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Tear a hole in a canvas roof', 'An unplanned skylight.', { prop: { prop: 'roof', mode: 'torn' }, dust: 0.2, sound: 'cloth tearing' }, { check: { skill: 'combat', difficulty: 'easy' } }),
    U('Unhook a bell', 'Quiet the alarm before it rings.', { flag: 'bell_unhooked', sound: 'clink' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Set it as a trap', 'A hook on a rope is a nasty welcome for a pursuer.', { flag: 'hook_trap', sound: 'rope creak' })
  ]),
  D('it_torch', 'Torch', 'tool', 'A pitch-soaked brand; light, heat and a way to make an entrance.', false, [
    U('Light it', 'The flame catches and the dark leans back.', { light: 0.25, sound: 'torch whoosh' }),
    U('Ward off wolves', 'Fire at arm\'s length keeps teeth at a distance.', { affect: { fear: 0.25 }, light: 0.15 }, { target: 'other' }),
    U('Burn a mark into a door', 'A scorched sign no one can pretend is an accident.', { flag: 'burn_mark', playerPublicity: 0.15, smoke: 0.15, sound: 'searing' }),
    U('Set fire to a barricade', 'Timber and rope do not argue with fire.', { prop: { prop: 'barricade', mode: 'burning' }, light: 0.3, smoke: 0.4, sound: 'crackle' }),
    U('Throw into a cellar', 'Make the dark cellar into a bright, smoky trap.', { smoke: 0.45, light: 0.1, hintClue: 1, sound: 'crackle' }),
    U('Smoke out a room', 'Smoke does what questions cannot.', { smoke: 0.5, fog: 0.2, playerPublicity: 0.1 }),
    U('Melt a wax seal', 'Hold the flame close and lift the seal clean.', { flag: 'seal_melted', sound: 'wax sizzle' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Signal a friend', 'Wave the flame in a slow arc.', { flag: 'torch_signal', focus: 'wide' }),
    U('Set aside as a decoy', 'Stick it in a bracket at the far end of the corridor.', { hide: true, light: 0.1, flag: 'torch_decoy' }),
    U('See the path ahead', 'A bright flame shows what the dark was hiding.', { hintClue: 1, light: 0.15 }, { check: { skill: 'observation', difficulty: 'easy' } })
  ]),
  D('it_lantern', 'Lantern', 'tool', 'A brass lantern with a well-kept pane; it makes a warm circle of safe night.', false, [
    U('Open the shutter', 'Warm light spills over the floor.', { light: 0.2, sound: 'brass hinge' }),
    U('Shine it in someone\'s eyes', 'A bright beam makes a liar blink.', { targetConditionAdd: 'dazzled', affect: { suspicion: 0.1 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Set it on the table', 'A lantern in the middle of the table means everyone can see everyone.', { light: 0.15, affect: { trust: 0.1 } }, { target: 'other' }),
    U('Hood the light', 'Cup a hand over the glass and become harder to notice.', { hide: true, light: -0.05 }),
    U('Swing it as a signal', 'Two circles of brass light: the agreed sign.', { flag: 'lantern_signal', focus: 'wide' }),
    U('Inspect the darkness', 'Hold the lantern past the doorway and look.', { hintClue: 1, light: 0.1 }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Check a seal by lamplight', 'Little details show up in a steady glow.', { hintClue: 1, light: 0.05 }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Heat a kettle', 'A lantern\'s flame is enough to warm water for tea.', { actorHp: 2, conditionAdd: 'warmed', affect: { trust: 0.1 } }, { target: 'other' }),
    U('Set a decoy by a window', 'A light in a room where nobody is standing.', { hide: true, flag: 'lantern_decoy' }),
    U('Confront a shadow', 'Raise the lantern and make whoever is there decide.', { affect: { fear: 0.2 }, targetConditionAdd: 'exposed' }, { target: 'other' })
  ]),
  D('it_wax_candle', 'Wax Candle', 'tool', 'A stub of pale candle that smells faintly of old churches.', false, [
    U('Light it', 'A small flame pushes the dark a few feet away.', { light: 0.1, sound: 'wick catches' }),
    U('Let wax pool to seal a letter', 'A drop of pale wax and a thumb-pressed mark.', { flag: 'letter_sealed', sound: 'drip' }),
    U('Set it before a shrine', 'A little light for someone who is no longer here.', { affect: { trust: 0.1 }, playerPublicity: 0.05 }, { target: 'other' }),
    U('Test a draft', 'The flame leans toward a hidden gap in the boards.', { hintClue: 1, light: 0.05 }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Drip wax on a lock', 'A small sabotage for a lock that should not turn.', { prop: { prop: 'lock', mode: 'jammed' }, sound: 'drip hiss' }),
    U('Time a conversation', 'As the candle shortens, so does patience.', { affect: { fear: 0.1, suspicion: 0.1 } }, { target: 'other' }),
    U('Hold it under a sealed letter', 'Warmth softens the wax without cracking it.', { flag: 'seal_softened', hintClue: 1 }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Carry it to a hidden nook', 'A candle is enough to read by when nothing else is allowed.', { hide: true, light: 0.05, hintClue: 1 }),
    U('Leave it burning in a window', 'A small promise that someone is awake.', { flag: 'candle_in_window', affect: { trust: 0.15 } }, { target: 'other' }),
    U('Snub it out', 'Smoke curls up from the wick and the dark returns.', { setLight: 0.5, smoke: 0.05 })
  ]),
  D('it_shovel', 'Shovel', 'tool', 'A sturdy iron spade with a worn handle.', false, [
    U('Dig at the old mound', 'Earth gives way to something harder.', { hintClue: 1, dust: 0.25, sound: 'digging' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Bury something', 'Out of sight is not always out of mind.', { hide: true, flag: 'item_buried', dust: 0.2 }),
    U('Clear a path through snow', 'Move what blocks the road.', { escape: true, sound: 'shovel scraping' }),
    U('Open a grave', 'A grim task, but the dead keep secrets.', { hintClue: 1, dust: 0.3, fog: 0.15, sound: 'earth thud' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Bury a body?', 'No: cover a shallow pit to trap a pursuer.', { flag: 'pit_trap', dust: 0.3 }),
    U('Chop roots for the fire', 'A warm hearth for the whole taproom.', { light: 0.1, conditionAdd: 'warmed', affect: { trust: 0.1 } }, { target: 'other' }),
    U('Bang it like a gong', 'A shovel hitting a bucket gets attention.', { sound: 'clang clang', playerPublicity: 0.1 }),
    U('Levee a drain', 'Divert the water and see what it was hiding.', { hintClue: 1, fog: 0.1, dust: 0.1 }),
    U('Fend off a dog', 'The flat of the spade is a shield and a swat.', { targetConditionAdd: 'cowed', affect: { fear: 0.15 } }, { target: 'other', check: { skill: 'combat', difficulty: 'easy' } }),
    U('Hide it in the earth', 'The shovel buried with what it buried.', { hide: true, dust: 0.2, flag: 'shovel_hidden' })
  ]),
  D('it_pickaxe', 'Pickaxe', 'tool', 'A miner\'s pick with a hickory handle; it finds seams in stone and skulls alike.', false, [
    U('Break up a stone', 'Stone splits along a seam you did not know was there.', { prop: { prop: 'stone', mode: 'broken' }, dust: 0.3, sound: 'crack' }, { check: { skill: 'combat', difficulty: 'standard' } }),
    U('Break a floor', 'Boards and a shallow foundation under the cellar.', { prop: { prop: 'floorboards', mode: 'broken' }, dust: 0.3, sound: 'crash' }),
    U('Pry a chest open', 'The pick\'s point makes a fair crowbar.', { prop: { prop: 'chest', mode: 'opened' }, sound: 'splinter' }, { check: { skill: 'combat', difficulty: 'standard' } }),
    U('Chip a wall of bricks', 'Find the loose brick.', { hintClue: 1, dust: 0.25, sound: 'chink chink' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Strike a foe', 'A swing with a pick ends most arguments.', { targetHp: -10, targetConditionAdd: 'punctured' }, { target: 'other', check: { skill: 'combat', difficulty: 'standard' } }),
    U('Crack ice on the lake', 'A hole for water, or for something to come up.', { smoke: 0.1, dust: 0.15, sound: 'ice boom', hintClue: 1 }),
    U('Quarry a stone for a marker', 'Heavy work and a square-cut stone.', { flag: 'stone_marker', sound: 'chisel ring' }),
    U('Hook a beam', 'The pick\'s point catches a beam and pulls it down.', { prop: { prop: 'beam', mode: 'fallen' }, dust: 0.3, shake: 0.2 }, { check: { skill: 'combat', difficulty: 'standard' } }),
    U('Toll the alarm?', 'No: hang it on a hook and let it look like work.', { hide: true, flag: 'pickaxe_disguise' }),
    U('Set it in the corner of a tunnel', 'A miner\'s pick left behind means someone expected to return.', { hintClue: 1, journal: 'The pickaxe leans beside a freshly cut tunnel no one mentioned.' })
  ]),
  D('it_compass', 'Compass', 'tool', 'A palm-sized brass compass whose needle has a slight, stubborn tremor.', false, [
    U('Take a bearing', 'The needle settles north; the road starts to make sense.', { hintClue: 1, journal: 'The compass points to a path you had not noticed.' }),
    U('Check it near the lake', 'The needle swings oddly over the water, as if something below pulls it.', { hintClue: 1, fog: 0.1, journal: 'Near the lake the needle shivers and will not settle.' }),
    U('Navigate the forest', 'Find your way out without walking in circles.', { escape: true, sound: 'brass click' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Offer it to a traveller', 'A lost traveller with a compass remembers the kindness.', { affect: { trust: 0.25 } }, { target: 'other' }),
    U('Let a nervous ally hold it', 'Something steady in the hand calms the mind.', { targetConditionRemove: 'frightened', affect: { trust: 0.15 } }, { target: 'other' }),
    U('Find true north in a dark cellar', 'Even underground, the needle knows.', { hintClue: 1, light: 0.05 }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Scratch a message on the brass', 'Small words fit on the back of a compass.', { flag: 'compass_message', journal: 'You scratch a message on the brass back.' }),
    U('Use the glass to start a fire', 'A focused point of sunlight and a little tinder.', { light: 0.1, smoke: 0.1, conditionAdd: 'warmed', sound: 'paper catches' }),
    U('Check a map against the needle', 'The map is drawn wrong — or something has moved.', { hintClue: 1 }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Let the needle lead you', 'Follow the tremor instead of north.', { hintClue: 1, focus: 'compass', flag: 'followed_needle' }, { check: { skill: 'observation', difficulty: 'hard' } })
  ])
];
