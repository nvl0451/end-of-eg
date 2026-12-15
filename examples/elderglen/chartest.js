// Dev-only character viewer: renders one ink character in isolation for model craft review.
(function (root) {
  function makeCharTest(kit, G) {
    const { KIT: K, makeBuilder, makeSculpt } = kit;
    function build(seed, opts = {}) {
      const id = opts.char || 'mira';
      const ENV = new Array(34).fill(0); for (let i = 1; i < 34; i++) ENV[i] = [0x0b1220, 0x1c2c40, 0x2d4560, 0x6c5d4b][i % 4];
      const pal = ENV.concat(G.CAST_PAL);
      const B = makeBuilder(seed || 3, pal), S = K.sculpt(makeSculpt(B));
      S.pixel = true; S.pixelSize(47);
      const mark = opts.pose === 'angry';
      const inkTags = G.sculptInkMark ? G.sculptInkMark(S, B, id, G.restFor(id), { mark }) : null;
      const tags = K.deform.tags(S); if (inkTags) Object.assign(tags, inkTags); S.bake();
      const actor = G.makeInkActor ? G.makeInkActor(K, id) : null;
      const cam = opts.cam || { target: [0, 1.02, 0], dist: opts.dist || 8.2, yaw: opts.yaw === undefined ? 0 : opts.yaw, pitch: 0.02, sway: 0, fov: 50 * Math.PI / 180 };
      const W = B.finish({
        cam, detail: 47, radius: 10.5, dither: opts.dither === undefined ? 0.34 : opts.dither, look: { pixel: true },
        ...(actor ? { meshes: [actor.mesh] } : {})
      });
      const pose = opts.pose || 'idle';
      G.attachCast(W, K, tags, {
        playerSpot: [0, 0], rigs: G.INK_RIGS, objects: [], inkActors: actor ? { [id]: actor } : {},
        choreo: (state, cid, info, t) => ({ x: 0, z: 0, y: 0, yaw: 0, mode: pose, walking: pose === 'walk' }),
        extraPose() {}
      });
      W.direct([{ id, mood: opts.mood || (pose === 'angry' ? 'enraged' : 'calm') }]);
      W.anim.update(0.016, opts.t === undefined ? 1.0 : opts.t);
      return W;
    }
    return { id: 'chartest', name: 'Character test', seed: 3, build };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = makeCharTest;
  else root.EGMakeCharTest = makeCharTest;
})(typeof globalThis !== 'undefined' ? globalThis : this);
