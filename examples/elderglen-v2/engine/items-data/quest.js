'use strict';
const { U, D } = require('./_util.js');

module.exports = [
  D('it_bloody_cloth', 'Bloody Cloth', 'quest', 'A torn strip of linen stiff with someone else\'s blood.', false, [
    U('Examine the blood', 'The stain is dark and still tacky at the edge.', { hintClue: 1, journal: 'The blood on the cloth is dark and tacky: it was shed not long before the body was found.' }, { check: { skill: 'observation', difficulty: 'easy' } }),
    U('Check the weave and hem', 'The hem is stitched in the Ram\'s style, not a noble\'s.', { hintClue: 1, journal: 'The hem carries the Gilded Ram\'s rough stitch.' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Show it to Bram', 'The tavern keeper looks at the cloth a moment too long.', { affect: { trust: 0.1, suspicion: 0.15 }, hintClue: 1 }, { target: 'other' }),
    U('Show it to Elyra', 'The herbalist sniffs the stain and frowns.', { affect: { suspicion: 0.1 }, hintClue: 1 }, { target: 'other' }),
    U('Show it to the guard', 'A guard with a bloody cloth in his hand starts asking better questions.', { affect: { trust: 0.15 }, hintClue: 1 }, { target: 'other' }),
    U('Use it to apply pressure', 'Clean linen would be better, but it stops the bleeding.', { actorHp: 3, conditionRemove: 'bleeding' }),
    U('Compare it with a torn shirt', 'If the tear matches, you have found the rest of the story.', { hintClue: 1 }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Plant it in someone\'s room', 'Suspicion can be sewn into a pocket.', { playerSuspicion: 0.06, flag: 'bloody_cloth_planted' }, { target: 'other', check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Hide it before a search', 'A strip of cloth is easy to tuck away.', { hide: true, flag: 'bloody_cloth_hidden' }),
    U('Burn it', 'Evidence goes up fast when it is dry and thin.', { clearFlag: 'bloody_cloth_evidence', playerSuspicion: -0.06, smoke: 0.1, sound: 'smoke hiss' })
  ]),
  D('it_wax_seal', 'Wax Seal', 'quest', 'A broken wax seal, red as a drop of blood, still carrying part of a tower crest.', false, [
    U('Inspect the crest', 'Part of a tower and a line of waves.', { hintClue: 1, journal: 'The wax seal shows a tower above waves: the old church crest, not the castle\'s.' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Press it into soft wax', 'The seal can still be copied if the wax is warm.', { flag: 'seal_copied', hintClue: 1 }, { check: { skill: 'stealth', difficulty: 'standard' } }),
    U('Show it to the Lord', 'The Lord turns the wax over and his jaw tightens.', { affect: { trust: 0.1, suspicion: 0.15 }, hintClue: 1 }, { target: 'other' }),
    U('Show it to the herbalist', 'Elyra recognizes the crest at once.', { affect: { trust: 0.15 }, hintClue: 1 }, { target: 'other' }),
    U('Use it to forge a letter', 'A convincing seal makes a convincing lie.', { flag: 'forged_seal_letter', playerSuspicion: 0.05 }, { target: 'other', check: { skill: 'stealth', difficulty: 'hard' } }),
    U('Attach it to a writ', 'The right wax in the right place opens doors.', { hintClue: 1, playerSuspicion: -0.03 }, { check: { skill: 'charm', difficulty: 'standard' } }),
    U('Melt it down', 'A seal destroyed is a signature nobody can check.', { clearFlag: 'wax_seal_evidence', playerSuspicion: -0.05, sound: 'wax sizzle' }),
    U('Hide it in a lining', 'A small red disk hides easily in a hem.', { hide: true, flag: 'wax_seal_hidden' }),
    U('Compare it with the church door', 'Is there a matching mark on the old church door by the lake?', { hintClue: 1, journal: 'The broken seal matches the old church mark by the forest lake.' }, { check: { skill: 'observation', difficulty: 'standard' } }),
    U('Threaten to reveal it', 'A seal like this in the wrong hands is a scandal.', { affect: { fear: 0.25 }, playerSuspicion: 0.03 }, { target: 'other', check: { skill: 'charm', difficulty: 'standard' } })
  ])
];
