// M6 backlog #24: trial mini-scene in the tavern.
// When a player accusation succeeds in the tavern with a crowd (4+ participants: player + accused + 2 witnesses),
// the kernel opens a 'trial' active scene and lets present NPCs react with one deterministic kernel SAY line each.
// The Director sees the open scene in its context/digest and can add accents with DIRECT_BEAT / CLOSE_SCENE.
'use strict';

function trialLineFor(ch, state) {
  const id = ch.id || '';
  if (/lord/i.test(id)) return 'The village has its answer, then. See that it holds.';
  if (/lady/i.test(id)) return 'A bold accusation. I hope the evidence is as heavy as your voice.';
  if (/guard|adder|viper|cobra|mamba/i.test(id + ' ' + (ch.archetype || ''))) return 'Then the cells will have a guest tonight.';
  if (id === 'bram') return 'Not under my roof without proof. Let the stranger lay it out.';
  if (id === 'mira') return 'Everyone in the Ram is listening now. Say it plain.';
  if (id === 'elyra') return 'Careful who you name before the whole taproom, stranger.';
  if (id === 'igan') return 'A trial in a tavern. Well, go on then.';
  const role = String(ch.role || ch.archetype || 'villager');
  return 'The whole room turns to watch the ' + role + ' hear the charge.';
}

function maybeOpenTrial(state, actorId, targetId, emit) {
  if (actorId !== 'player' || !targetId) return null;
  const loc = state.player && state.player.location;
  const venue = (state.scene && state.scene.venue) || 'tavern';
  if (venue !== 'tavern') return null;
  const target = state.characters && state.characters[targetId];
  if (!target) return null;
  const present = (state.roster || []).map(id => state.characters[id]).filter(c => c && c.status === 'alive' && !c.hidden && c.location === loc && c.id !== targetId);
  const participants = ['player', targetId].concat(present.map(c => c.id)).slice(0, 9);
  if (participants.length < 4) return null;
  // close any previous open trial so there is only one active scene
  for (const sc of state.scenes || []) if (sc.open && sc.sceneId === 'trial') { sc.open = false; sc.phase = 'closed'; sc.closedTurn = state.meta.turn; }
  const roles = { player: 'accuser' };
  roles[targetId] = 'accused';
  for (const c of present) roles[c.id] = 'witness';
  const params = { reason: 'accusation', accused: targetId, accuser: 'player' };
  const scene = { sceneId: 'trial', location: loc, participants, roles, params, venue, startedTurn: state.meta.turn, open: true, phase: 'open', beats: [] };
  state.scenes.push(scene);
  state.scene = state.scene || {};
  state.scene.activeScene = { sceneId: 'trial', location: loc, participants: participants.slice(), roles, phase: 'open', openedTurn: state.meta.turn, params, beats: [] };
  emit({ type: 'SCENE_OPEN', actor: 'system', location: loc, payload: scene, visualCue: { type: 'SCENE_FRAME', sceneId: 'trial', open: true, location: loc, participants: participants.slice(), roles, params } });
  const lines = [];
  // the accused speaks first, then up to 3 witnesses
  lines.push({ id: targetId, name: target.name, text: 'This is madness. I did not do this!' });
  for (const c of present.slice(0, 3)) lines.push({ id: c.id, name: c.name, text: trialLineFor(c, state) });
  for (const ln of lines) {
    emit({
      type: 'SAY', actor: ln.id, targets: ['player'], location: loc,
      payload: { text: ln.text, target: 'player', volume: 'public', name: ln.name },
      visualCue: { type: 'SPEECH', actor: ln.id, name: ln.name, text: ln.text, target: 'player', volume: 'public' }
    });
  }
  if (Array.isArray(state.journal)) state.journal.push('A trial opens in the taproom over ' + target.name + '.');
  return { sceneId: 'trial', location: loc, participants, lines: lines.map(l => ({ id: l.id, text: l.text })) };
}

module.exports = { maybeOpenTrial, trialLineFor };
