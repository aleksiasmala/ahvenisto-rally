// Nothing solid may stand on the road, and no brook may run over it. args: track, seeds [...] of random tracks to go through
const track = args.track ?? 1,
  seeds = args.seeds || [undefined],
  g = await boot({ track, seed: seeds[0], quality: 0 });
for (const seed of seeds) {
  if (seed) await g.pickSeed(seed);
  const t = g.track,
    bad = [];
  let solids = 0,
    points = 0;
  for (const list of g.world.solid.values())
    for (const e of list) {
      solids++;
      const gap = t.distAt(e.x, e.z) - e.r;
      if (gap < 0.5) bad.push(`solid ${gap.toFixed(1)} m from the edge at ${Math.round(t.sAt(e.x, e.z))} m`);
    }
  g.world.root.traverse((o) => {
    if (!o.isMesh || !o.userData.water) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++, points++) {
      const x = p.getX(i),
        z = p.getZ(i),
        up = p.getY(i) - t.ground(x, z);
      if (t.distAt(x, z) < 1.2 && up > -0.05) bad.push(`water ${up.toFixed(2)} m above the road at ${Math.round(t.sAt(x, z))} m`);
    }
  });
  console.log(`${g.place}: checked ${solids} solid objects and ${points} brook points`);
  if (bad.length) await fail(`${g.place}: ` + bad.length + ' problems: ' + bad.slice(0, 10).join('; '));
}
