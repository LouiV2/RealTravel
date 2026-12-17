// Work in local meters over the small downloaded neighborhood.
function walkingRoute(roads, start, end, center) {
  const scale = 111195;
  const east = scale * Math.cos(center[0] * Math.PI / 180);
  const xy = ([lat, lon]) => [(lon - center[1]) * east, (lat - center[0]) * scale];
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const nodes = new Map();
  function vertex(position, layer) {
    const [x, y] = xy(position);
    const key = [layer, x.toFixed(2), y.toFixed(2)].join('/');
    if (!nodes.has(key)) nodes.set(key, { x, y, position, edges: [], cost: Infinity });
    return nodes.get(key);
  }
  function connect(a, b, name) {
    const length = distance(a, b);
    if (!length) return;
    a.edges.push({ to: b, name, length });
    b.edges.push({ to: a, name, length });
  }

  // Join only shared vertices on the same level. Never infer a junction at a crossing.
  const stops = [start, end].map(position => ({ point: xy(position), candidates: [] }));
  for (const road of roads) {
    if (!road.walkable) continue;
    let a;
    for (const position of road.points) {
      const b = vertex(position, road.layer);
      if (a && a !== b && Math.hypot(a.x, a.y) <= 1000 && Math.hypot(b.x, b.y) <= 1000) {
        connect(a, b, road.name);
        const dx = b.x - a.x, dy = b.y - a.y;
        for (const stop of stops) {
          const [x, y] = stop.point;
          const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
          const gap = Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
          if (gap <= 60) stop.candidates.push({ gap, a, b, t, name: road.name });
        }
      }
      a = b;
    }
  }
  // The closest path may be isolated. Pick the closest pair on one network.
  function nearestByNetwork(stop) {
    const nearest = new Map();
    for (const candidate of stop.candidates) {
      const root = candidate.a;
      if (!root.network) {
        const stack = [root];
        root.network = root;
        while (stack.length) {
          for (const { to } of stack.pop().edges) {
            if (to.network) continue;
            to.network = root;
            stack.push(to);
          }
        }
      }
      const previous = nearest.get(root.network);
      if (!previous || candidate.gap < previous.gap) nearest.set(root.network, candidate);
    }
    return nearest;
  }
  const [starts, ends] = stops.map(nearestByNetwork);
  let from, to;
  for (const [network, a] of starts) {
    const b = ends.get(network);
    if (b && (!from || a.gap + b.gap < from.gap + to.gap)) {
      from = a;
      to = b;
    }
  }
  if (!from) return null;
  for (const stop of [from, to]) {
    const { a, b, t, name } = stop;
    if (t === 0 || t === 1) stop.node = t === 0 ? a : b;
    else {
      const x = a.x + t * (b.x - a.x), y = a.y + t * (b.y - a.y);
      stop.node = { x, y, position: [center[0] + y / scale, center[1] + x / east], edges: [], cost: Infinity };
      connect(stop.node, a, name);
      connect(stop.node, b, name);
    }
  }
  if (from.a === to.a && from.b === to.b) connect(from.node, to.node, from.name);

  // Dijkstra's algorithm, with the lowest cost at the end of the queue.
  const queue = [from.node];
  from.node.cost = 0;
  while (queue.length) {
    const node = queue.pop();
    if (node === to.node) break;
    for (const edge of node.edges) {
      const next = edge.to;
      const cost = node.cost + edge.length;
      if (cost >= next.cost) continue;
      if (Number.isFinite(next.cost)) queue.splice(queue.indexOf(next), 1);
      next.cost = cost;
      next.previous = node;
      next.street = edge.name;
      let i = queue.length;
      while (i && queue[i - 1].cost < cost) i--;
      queue.splice(i, 0, next);
    }
  }
  if (!Number.isFinite(to.node.cost) || to.node.cost < 1) return null;
  const path = [];
  for (let n = to.node; n; n = n.previous) path.push(n);
  path.reverse();
  const steps = [];
  const compass = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const bearing = Math.atan2(b.x - a.x, b.y - a.y) * 180 / Math.PI;
    const last = steps.at(-1);
    const turn = last ? (bearing - last.bearing + 540) % 360 - 180 : 0;
    if (last && Math.abs(turn) < 40 && b.street === last.street) last.length += distance(a, b);
    else {
      const direction = compass[(Math.round(bearing / 45) + 8) % 8];
      const action = Math.abs(turn) < 40 ? 'Head ' : turn > 0 ? 'Turn right toward ' : 'Turn left toward ';
      steps.push({ bearing, street: b.street, length: distance(a, b),
        text: action + direction + (b.street ? ' on ' + b.street : '') });
    }
  }
  return { points: path.map(n => n.position), steps, meters: Math.round(to.node.cost),
    startGap: Math.round(from.gap), endGap: Math.round(to.gap) };
}

if (typeof module !== 'undefined') module.exports = walkingRoute;
