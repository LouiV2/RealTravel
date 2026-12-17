const test = require('node:test');
const assert = require('node:assert/strict');
const walk = require('../public/map/walk');
const center = [0, 0];
const street = (points, name, layer = 0) => ({ points, name, layer, walkable: true });

test('walking directions project both stops onto a single segment', () => {
  const route = walk([street([center, [0, .006]])], [0, .001], [0, .003], center);
  assert.equal(route.meters, 222);
  assert.equal(route.steps[0].text, 'Head east');
});

test('walking directions use connected streets, skip restricted shortcuts and report gaps', () => {
  const end = [.003, .003];
  const roads = [street([center, [.003, 0]], 'Main'), street([[.003, 0], end], 'Oak'),
    { points: [center, end], walkable: false }];
  const route = walk(roads, [0, .0001], end, center);
  assert.equal(route.startGap, 11);
  assert.equal(route.meters, 667);
  assert.deepEqual(route.steps.map(s => s.text), ['Head north on Main', 'Turn right toward east on Oak']);
  roads[1].layer = 1;
  assert.equal(walk(roads, center, end, center), null);
});

test('unconnected crossings and distant destinations never get a direct route', () => {
  const roads = [street([center, [0, .006]]), street([[-.003, .003], [.003, .003]])];
  assert.equal(walk(roads, center, [.003, .003], center), null);
  assert.equal(walk(roads, center, [.02, .02], center), null);
});
