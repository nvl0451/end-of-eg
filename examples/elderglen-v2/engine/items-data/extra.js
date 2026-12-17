'use strict';
const { U, D } = require('./_util.js');

// Bonus item: the icon sheet (100 items) has no fishing rod, but the user asked to check for one.
// It is marked extra so the 100-icon catalogue stays intact; it still has 10 fully playable uses.
module.exports = [
  D('it_fishing_rod', 'Fishing Rod', 'tool', 'A supple hazel rod with a waxed line and a bent hook. The lake remembers every cast.', false, [
    U('Fish the lake for supper', 'A patient cast, a sharp tug, and a silver trout for the fire.', { actorHp: 4, conditionAdd: 'fed', affect: { trust: 0.15 } }, { target: 'other', check: { skill: 'observation', difficulty: 'easy' } }),
    U('Fish the well', 'Strange things fall into a village well. Sometimes they can be caught.', { hintClue: 1, sound: 'line whirring', journal: 'Something rises on the line from the well: a torn scrap with a castle mark.' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Fish for clues in the lake', 'Drag the hook through the reeds where something glints.', { hintClue: 1, fog: 0.1, journal: 'The line snags on something heavy near the reeds; a shape under the water.' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Use the rod as a lever', 'A long hazel pole pries a latch or a lid.', { prop: { prop: 'trapdoor', mode: 'levered' }, sound: 'wood creak' }, { check: { skill: 'combat', difficulty: 'easy' } }),
    U('Trip a pursuer', 'A rod laid low across a dark alley.', { escape: true, sound: 'thump and yelp' }, { check: { skill: 'stealth', difficulty: 'easy' } }),
    U('Snag a purse from a sill', 'The hook lifts what fingers cannot reach.', { playerSuspicion: -0.03, flag: 'purse_snagged' }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Dangle bait in front of a gossip', 'A little temptation and the story bites.', { hintClue: 1, affect: { trust: 0.1 } }, { target: 'other', check: { skill: 'charm', difficulty: 'easy' } }),
    U('Teach a child to fish', 'Patience, a steady hand, and a memory they will keep.', { playerPublicity: 0.15, affect: { trust: 0.2 } }, { target: 'other' }),
    U('Cast toward the mist', 'Near the submerged stones the line goes taut — and the lake pulls back.', { fog: 0.15, sound: 'distant bell under water', hintClue: 1, flag: 'lake_pulled_back' }, { check: { skill: 'observation', difficulty: 'hard' } }),
    U('Leave it planted as a marker', 'A rod planted by the shore marks where someone went into the mist.', { flag: 'rod_marker', sound: 'line humming' })
  ], { extra: true, keywords: ['fishing rod', 'fishing pole', 'fishing', 'rod', 'удочка', 'удилище', 'рыбалка'] })
];
