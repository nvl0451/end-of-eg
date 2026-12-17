// SceneDigest (V2 §14.3): compact (≤ ~2 KB) summary of what actually happened in the diorama + kernel state,
// passed to the Director (and clients) so the global context knows about live minds, fire, active scenes and story.
'use strict';
const ST = require('./story.js');

function buildSceneDigest(state, opts = {}) {
  const live = state.live || {};
  const body = opts.body && typeof opts.body === 'object' ? opts.body : null;     // optional client digest (living body)
  const scene = state.scene || {};
  const loc = state.player.location;
  const actors = state.roster.map(id => {
    const c = state.characters[id];
    const b = body && body.actors ? body.actors.find(a => a && a.id === id) : null;
    return {
      id, name: c.name, present: c.status === 'alive' && c.location === loc && !c.hidden,
      location: c.location, status: c.status, mode: c.mode, activity: c.currentActivity || '',
      intent: c.plan && c.plan.active ? ((c.plan.active.intent || c.plan.active.beat && c.plan.active.beat.intent) || null) : (b && b.intent) || null,
      fear: b && b.fear != null ? +b.fear : +((c.affect && c.affect.fear) || 0).toFixed(2),
      zone: b && b.zone || null, body: b && b.body || null, state: b && b.state || (c.hidden ? 'hidden' : c.status === 'alive' ? 'ok' : c.status)
    };
  });
  const liveLog = (live.liveLog || []).slice(-12);
  const fire = state.scene && state.scene.fire && state.scene.fire.active ? {
    active: true, location: state.scene.fire.location, turn: state.scene.fire.turn,
    level: +((state.visual.atmosphere && state.visual.atmosphere.smoke) || 0.6).toFixed(2), smoke: +((state.visual.atmosphere && state.visual.atmosphere.smoke) || 0).toFixed(2),
    burning: (body && body.fire && body.fire.burning) || [], burnt: (body && body.fire && body.fire.burnt) || []
  } : { active: false, level: +((state.visual.atmosphere && state.visual.atmosphere.smoke) || 0).toFixed(2), smoke: +((state.visual.atmosphere && state.visual.atmosphere.smoke) || 0).toFixed(2), burning: (body && body.fire && body.fire.burning) || [], burnt: (body && body.fire && body.fire.burnt) || [] };
  const storyPub = ST.publicStory(state);
  const digest = {
    digestVersion: 1, turn: state.meta.turn, t: body && body.t != null ? +body.t : undefined,
    venue: (scene.venue || 'tavern'), owner: scene.owner || null,
    location: loc, timeOfDay: state.visual.timeOfDay, weather: state.visual.weather && state.visual.weather.type,
    fire,
    actors: actors.slice(0, 8),
    activeScene: scene.activeScene ? { sceneId: scene.activeScene.sceneId, location: scene.activeScene.location, phase: scene.activeScene.phase || 'open', participants: (scene.activeScene.participants || []).slice(0, 8), roles: scene.activeScene.roles || null } : null,
    liveBeats: liveLog.map(b => ({ beatId: b.beatId || null, actor: b.actorId || b.actor, tool: b.tool || null, summary: b.summary || b.text || '' })).slice(-8),
    liveEvents: (live.liveLog || []).filter(e => !e.consumedByTurn).slice(-10).map(e => ({ beatId: e.beatId || null, actor: e.actorId || e.actor, tool: e.tool, text: e.text || e.summary || '', cues: e.cues || [] })),
    notable: (body && Array.isArray(body.notable) ? body.notable.slice(-8) : []).concat(liveLog.slice(-4).map(b => ({ type: 'live.' + (b.tool || 'beat').toLowerCase(), actor: b.actorId || b.actor, summary: b.summary || b.text || '' }))).slice(-10),
    story: {
      venue: storyPub ? undefined : undefined, verdict: storyPub ? storyPub.verdict : null, reason: storyPub ? storyPub.reason : null,
      cluesFound: storyPub ? storyPub.clues.filter(c => c.found).map(c => c.id) : [],
      gatesOpen: storyPub ? Object.keys(storyPub.gates || {}).filter(g => storyPub.gates[g] && storyPub.gates[g].open) : [],
      witnessesBroken: storyPub ? storyPub.witnessesBroken : [], omenFound: storyPub && storyPub.omen ? !!storyPub.omen.found : false,
      heat: storyPub ? storyPub.heat : 0, coins: storyPub ? storyPub.coins : 0, magic: storyPub && storyPub.case ? !!storyPub.case.magic : false
    }
  };
  return digest;
}

module.exports = { buildSceneDigest };
