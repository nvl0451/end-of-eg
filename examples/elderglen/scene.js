// CLI preview wrapper for the Elderglen scenes (used for headless stills and animation checks).
//   EG_SCENE=tavern node cli/ink-studio.js render examples/elderglen/scene.js --w 480 --h 300 --t 1.5 --out /tmp/t.png
//   EG_SCENE=tavern EG_ACTORS='[{"id":"bram"},{"id":"mira"},{"id":"igan","mood":"enraged"}]' node cli/ink-studio.js render ...
const elderglenScenes = require('./scenes.js');

module.exports = kit => {
  const scenes = elderglenScenes(kit);
  const id = process.env.EG_SCENE || 'tavern';
  if (!scenes[id]) throw new Error('Unknown Elderglen scene: ' + id);
  const scene = scenes[id];
  const actors = process.env.EG_ACTORS ? JSON.parse(process.env.EG_ACTORS) : null;
  return { id: scene.id, name: scene.name, seed: scene.seed, build: seed => scene.build(seed || scene.seed, actors ? { actors } : {}) };
};
