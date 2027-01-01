import { test } from 'node:test';
import assert from 'node:assert/strict';

const handlerModule = await import('./offers.js');
const handler = handlerModule.default;

function makeReq(query = {}) {
  return { query };
}

function makeRes() {
  const res = {
    statusCode: 200,
    body: null,
    json(data) {
      this.body = data;
      return this;
    }
  };
  return res;
}

function invoke(query) {
  const req = makeReq(query);
  const res = makeRes();
  handler(req, res);
  return res;
}

// --- Coordinate parsing ---

test('integer latitude and longitude within city range returns 200', () => {
  const res = invoke({ latitude: '51', longitude: '0' });
  assert.strictEqual(res.statusCode, 200);
  assert.ok(res.body.offersData);
});

test('positive decimal coordinates within city range return 200', () => {
  const res = invoke({ latitude: '51.5', longitude: '0.5' });
  assert.strictEqual(res.statusCode, 200);
});

test('negative decimal coordinates within city range return 200', () => {
  const res = invoke({ latitude: '-33.5', longitude: '151.5' });
  assert.strictEqual(res.statusCode, 200);
});

test('decimal values close to zero with no matching city return 404', () => {
  const res = invoke({ latitude: '0.1', longitude: '0.1' });
  assert.strictEqual(res.statusCode, 404);
  assert.strictEqual(res.body.cityName, '');
});

test('missing latitude returns 404', () => {
  const res = invoke({ longitude: '0' });
  assert.strictEqual(res.statusCode, 404);
});

test('missing longitude returns 404', () => {
  const res = invoke({ latitude: '51' });
  assert.strictEqual(res.statusCode, 404);
});

test('both coordinates missing returns 404', () => {
  const res = invoke({});
  assert.strictEqual(res.statusCode, 404);
});

test('empty coordinate strings return 404', () => {
  const res = invoke({ latitude: '', longitude: '' });
  assert.strictEqual(res.statusCode, 404);
});

test('non-numeric coordinate values return 404', () => {
  const res = invoke({ latitude: 'abc', longitude: 'def' });
  assert.strictEqual(res.statusCode, 404);
});

test('invalid numeric strings return 404', () => {
  const res = invoke({ latitude: 'not-a-number', longitude: '0' });
  assert.strictEqual(res.statusCode, 404);
});

test('out-of-range latitude and longitude return 404', () => {
  const res = invoke({ latitude: '999', longitude: '999' });
  assert.strictEqual(res.statusCode, 404);
});

// --- Regression: decimal boundary precision ---

test('London latitude 54.9 is rejected (decimal precision preserved)', () => {
  const res = invoke({ latitude: '54.9', longitude: '0' });
  assert.strictEqual(res.statusCode, 404);
});

test('London latitude 54.0 is accepted at exact upper boundary', () => {
  const res = invoke({ latitude: '54', longitude: '0' });
  assert.strictEqual(res.statusCode, 200);
});

test('London latitude 54.1 is rejected as outside upper boundary', () => {
  const res = invoke({ latitude: '54.1', longitude: '0' });
  assert.strictEqual(res.statusCode, 404);
});

test('London longitude 3.9 is rejected as outside upper boundary', () => {
  const res = invoke({ latitude: '51', longitude: '3.9' });
  assert.strictEqual(res.statusCode, 404);
});

test('London longitude 3.0 is accepted at exact upper boundary', () => {
  const res = invoke({ latitude: '51', longitude: '3' });
  assert.strictEqual(res.statusCode, 200);
});

// --- City boundary combinations ---

const cities = [
  { name: 'mumbai', lat: 19, lon: 72 },
  { name: 'london', lat: 51, lon: 0 },
  { name: 'san francisco', lat: 37, lon: -122 },
  { name: 'singapore', lat: 1, lon: 103 },
  { name: 'sydney', lat: -33, lon: 151 }
];

for (const city of cities) {
  test(`${city.name}: exact center coordinates return 200`, () => {
    const res = invoke({ latitude: String(city.lat), longitude: String(city.lon) });
    assert.strictEqual(res.statusCode, 200);
  });

  test(`${city.name}: exact lower latitude boundary returns 200`, () => {
    const res = invoke({ latitude: String(city.lat - 3), longitude: String(city.lon) });
    assert.strictEqual(res.statusCode, 200);
  });

  test(`${city.name}: exact upper latitude boundary returns 200`, () => {
    const res = invoke({ latitude: String(city.lat + 3), longitude: String(city.lon) });
    assert.strictEqual(res.statusCode, 200);
  });

  test(`${city.name}: exact lower longitude boundary returns 200`, () => {
    const res = invoke({ latitude: String(city.lat), longitude: String(city.lon - 3) });
    assert.strictEqual(res.statusCode, 200);
  });

  test(`${city.name}: exact upper longitude boundary returns 200`, () => {
    const res = invoke({ latitude: String(city.lat), longitude: String(city.lon + 3) });
    assert.strictEqual(res.statusCode, 200);
  });

  test(`${city.name}: value just inside latitude boundary returns 200`, () => {
    const res = invoke({ latitude: String(city.lat - 2.9), longitude: String(city.lon) });
    assert.strictEqual(res.statusCode, 200);
  });

  test(`${city.name}: value just outside latitude boundary returns 404`, () => {
    const res = invoke({ latitude: String(city.lat - 3.1), longitude: String(city.lon) });
    assert.strictEqual(res.statusCode, 404);
  });

  test(`${city.name}: value just inside longitude boundary returns 200`, () => {
    const res = invoke({ latitude: String(city.lat), longitude: String(city.lon - 2.9) });
    assert.strictEqual(res.statusCode, 200);
  });

  test(`${city.name}: value just outside longitude boundary returns 404`, () => {
    const res = invoke({ latitude: String(city.lat), longitude: String(city.lon + 3.1) });
    assert.strictEqual(res.statusCode, 404);
  });

  test(`${city.name}: decimal coordinates just inside upper latitude boundary return 200`, () => {
    const res = invoke({ latitude: String(city.lat + 2.99), longitude: String(city.lon) });
    assert.strictEqual(res.statusCode, 200);
  });

  test(`${city.name}: decimal coordinates just outside upper latitude boundary return 404`, () => {
    const res = invoke({ latitude: String(city.lat + 3.01), longitude: String(city.lon) });
    assert.strictEqual(res.statusCode, 404);
  });

  test(`${city.name}: coordinates outside both latitude and longitude boundaries return 404`, () => {
    const res = invoke({ latitude: String(city.lat + 10), longitude: String(city.lon + 10) });
    assert.strictEqual(res.statusCode, 404);
  });
}

// --- API behavior ---

test('supported coordinates return HTTP 200 with offers data', () => {
  const res = invoke({ latitude: '19', longitude: '72' });
  assert.strictEqual(res.statusCode, 200);
  assert.ok(res.body.offersData);
});

test('unsupported coordinates return HTTP 404 with empty cityName', () => {
  const res = invoke({ latitude: '999', longitude: '999' });
  assert.strictEqual(res.statusCode, 404);
  assert.strictEqual(res.body.cityName, '');
});

test('existing integer-coordinate behavior remains unchanged for all cities', () => {
  for (const city of cities) {
    const res = invoke({ latitude: String(city.lat), longitude: String(city.lon) });
    assert.strictEqual(res.statusCode, 200);
  }
});
