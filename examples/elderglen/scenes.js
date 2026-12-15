// Elderglen scene collection for Ink Studio. Each scene lives in its own module and shares the cast palette (cast.js).
(function (root) {
  function elderglenScenes(kit) {
    const node = typeof module !== 'undefined' && module.exports;
    const G = node ? require('./cast.js') : root.EGCast;
    const scenes = {};
    const add = scene => { if (scene) scenes[scene.id] = scene; };
    const makeTavern = node ? require('./tavern.js') : root.EGMakeTavern;
    add(makeTavern(kit, G));
    try {
      const makeSquare = node ? require('./square.js') : root.EGMakeSquare;
      if (makeSquare) add(makeSquare(kit, G));
    } catch (e) { if (!(e && e.code === 'MODULE_NOT_FOUND')) throw e; }
    if (!node && root.EGMakeCharTest) add(root.EGMakeCharTest(kit, G));
    return scenes;
  }
  if (typeof module !== 'undefined') module.exports = elderglenScenes;
  else root.elderglenScenes = elderglenScenes;
})(typeof globalThis !== 'undefined' ? globalThis : this);
