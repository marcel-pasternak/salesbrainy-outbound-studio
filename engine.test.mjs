import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { forecast, solve } from './engine.ts';

const baseParams = {
  reps: 4,
  calls: 50,
  days: 20,
  connect: 10,
  book: 25,
  show: 80,
  qualify: 50,
  win: 20,
  deal: 10000,
  hires: 0,
  ramp: 0,
  lag: 0,
  cost: 8000,
  target: 1000000,
};

const EXPECTED_KEYS = [
  'month',
  'headcount',
  'productive',
  'dials',
  'connections',
  'booked',
  'held',
  'opportunities',
  'pipeline',
  'revenue',
  'spend',
];

describe('forecast - normal behavior', () => {
  it('returns 12 non-cumulative monthly objects with exact keys and values', () => {
    const rows = forecast(baseParams);

    assert.strictEqual(rows.length, 12);
    for (let i = 0; i < 12; i += 1) {
      assert.deepStrictEqual(Object.keys(rows[i]), EXPECTED_KEYS);
      assert.deepStrictEqual(rows[i], {
        month: i + 1,
        headcount: 4,
        productive: 4,
        dials: 4000,
        connections: 400,
        booked: 100,
        held: 80,
        opportunities: 40,
        pipeline: 400000,
        revenue: 80000,
        spend: 32000,
      });
    }
  });

  it('models monthly hires, linear ramp, lagged revenue, and full headcount spend', () => {
    const rows = forecast({
      reps: 2,
      calls: 10,
      days: 10,
      connect: 50,
      book: 40,
      show: 50,
      qualify: 50,
      win: 25,
      deal: 4000,
      hires: 1,
      ramp: 4,
      lag: 2,
      cost: 5000,
      target: 500000,
    });

    assert.strictEqual(rows.length, 12);
    assert.deepStrictEqual(
      rows.map((r) => r.headcount),
      [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    );
    assert.deepStrictEqual(
      rows.map((r) => r.productive),
      [2.25, 2.75, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5, 9.5, 10.5, 11.5, 12.5],
    );
    assert.deepStrictEqual(
      rows.map((r) => r.pipeline),
      [
        45000, 55000, 70000, 90000, 110000, 130000, 150000, 170000, 190000,
        210000, 230000, 250000,
      ],
    );
    assert.deepStrictEqual(
      rows.map((r) => r.revenue),
      [
        0, 0, 11250, 13750, 17500, 22500, 27500, 32500, 37500, 42500, 47500,
        52500,
      ],
    );
    assert.deepStrictEqual(
      rows.map((r) => r.spend),
      [
        15000, 20000, 25000, 30000, 35000, 40000, 45000, 50000, 55000, 60000,
        65000, 70000,
      ],
    );
  });

  it('treats ramp=0 and ramp=1 as instant full productivity', () => {
    const instant = forecast({ ...baseParams, hires: 2, ramp: 0 });
    const oneMonth = forecast({ ...baseParams, hires: 2, ramp: 1 });

    assert.deepStrictEqual(instant, oneMonth);
    assert.deepStrictEqual(
      instant.map((r) => r.productive),
      [6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28],
    );
  });

  it('preserves unrounded fractional productivity for ramp=3', () => {
    const rows = forecast({
      ...baseParams,
      reps: 0,
      hires: 1,
      ramp: 3,
    });

    assert.strictEqual(rows[0].productive, 1 / 3);
    assert.strictEqual(rows[1].productive, 1);
    assert.strictEqual(rows[2].productive, 2);
    assert.strictEqual(rows[3].productive, 3);
  });

  it('handles lag=11 (only month 1 pipeline closes in month 12) and lag>=12', () => {
    const lag11 = forecast({ ...baseParams, lag: 11 });
    for (let i = 0; i < 11; i += 1) {
      assert.strictEqual(lag11[i].revenue, 0);
    }
    assert.strictEqual(lag11[11].revenue, 80000);

    const lag12 = forecast({ ...baseParams, lag: 12 });
    const lag18 = forecast({ ...baseParams, lag: 18 });
    for (let i = 0; i < 12; i += 1) {
      assert.strictEqual(lag12[i].pipeline, 400000);
      assert.strictEqual(lag12[i].revenue, 0);
      assert.strictEqual(lag18[i].revenue, 0);
    }
  });

  it('is pure and does not mutate input parameters', () => {
    const frozen = Object.freeze({ ...baseParams });
    const first = forecast(frozen);
    const second = forecast(frozen);

    assert.deepStrictEqual(first, second);
    assert.notStrictEqual(first, second);
  });
});

describe('solve - normal and edge cases', () => {
  it('computes requiredReps, signed gap, and unrounded attainment', () => {
    assert.deepStrictEqual(solve(baseParams), {
      requiredReps: 5,
      gap: 40000,
      attainment: 96,
    });

    const unrounded = solve({ ...baseParams, target: 700000 });
    assert.strictEqual(unrounded.requiredReps, 3);
    assert.strictEqual(unrounded.gap, -260000);
    assert.strictEqual(unrounded.attainment, (960000 * 100) / 700000);
  });

  it('keeps future hires fixed when solving for minimum TOTAL starting reps', () => {
    const params = {
      reps: 2,
      calls: 10,
      days: 10,
      connect: 50,
      book: 40,
      show: 50,
      qualify: 50,
      win: 25,
      deal: 4000,
      hires: 1,
      ramp: 4,
      lag: 2,
      cost: 5000,
      target: 500000,
    };

    const result = solve(params);
    assert.deepStrictEqual(result, {
      requiredReps: 6,
      gap: 195000,
      attainment: 61,
    });

    const atRequired = forecast({ ...params, reps: 6 }).reduce(
      (s, r) => s + r.revenue,
      0,
    );
    const belowRequired = forecast({ ...params, reps: 5 }).reduce(
      (s, r) => s + r.revenue,
      0,
    );
    assert.ok(atRequired >= params.target);
    assert.ok(belowRequired < params.target);
  });

  it('returns requiredReps=0 when fixed hires alone meet or exceed target', () => {
    const result = solve({
      reps: 2,
      calls: 10,
      days: 10,
      connect: 50,
      book: 40,
      show: 50,
      qualify: 50,
      win: 25,
      deal: 4000,
      hires: 1,
      ramp: 4,
      lag: 2,
      cost: 5000,
      target: 200000,
    });

    assert.deepStrictEqual(result, {
      requiredReps: 0,
      gap: -105000,
      attainment: 152.5,
    });
  });

  it('handles surplus and exact hit with signed gap', () => {
    assert.deepStrictEqual(solve({ ...baseParams, target: 480000 }), {
      requiredReps: 2,
      gap: -480000,
      attainment: 200,
    });

    assert.deepStrictEqual(solve({ ...baseParams, target: 960000 }), {
      requiredReps: 4,
      gap: 0,
      attainment: 100,
    });
  });

  it('handles zero target (attainment=null, requiredReps=0)', () => {
    const withRevenue = solve({ ...baseParams, target: 0 });
    assert.deepStrictEqual(withRevenue, {
      requiredReps: 0,
      gap: -960000,
      attainment: null,
    });

    const zeroAll = solve({
      reps: 0,
      calls: 0,
      days: 0,
      connect: 0,
      book: 0,
      show: 0,
      qualify: 0,
      win: 0,
      deal: 0,
      hires: 0,
      ramp: 0,
      lag: 12,
      cost: 0,
      target: 0,
    });
    assert.deepStrictEqual(zeroAll, {
      requiredReps: 0,
      gap: 0,
      attainment: null,
    });
    assert.strictEqual(Object.is(zeroAll.gap, 0), true);
  });

  it('returns requiredReps=null when hitting a positive target is impossible', () => {
    const impossibleOverrides = [
      { lag: 12 },
      { lag: 24 },
      { calls: 0 },
      { days: 0 },
      { connect: 0 },
      { book: 0 },
      { show: 0 },
      { qualify: 0 },
      { win: 0 },
      { deal: 0 },
    ];

    for (const override of impossibleOverrides) {
      assert.deepStrictEqual(solve({ ...baseParams, ...override }), {
        requiredReps: null,
        gap: 1000000,
        attainment: 0,
      });
    }
  });

  it('handles lag=11 boundary in solve', () => {
    assert.deepStrictEqual(solve({ ...baseParams, lag: 11, target: 100000 }), {
      requiredReps: 5,
      gap: 20000,
      attainment: 80,
    });
  });

  it('normalizes -0 inputs cleanly', () => {
    const negZeroParams = {
      reps: -0,
      calls: -0,
      days: -0,
      connect: -0,
      book: -0,
      show: -0,
      qualify: -0,
      win: -0,
      deal: -0,
      hires: -0,
      ramp: -0,
      lag: -0,
      cost: -0,
      target: -0,
    };

    const rows = forecast(negZeroParams);
    for (const row of rows) {
      for (const value of Object.values(row)) {
        assert.strictEqual(Object.is(value, -0), false);
      }
    }

    const solved = solve(negZeroParams);
    assert.strictEqual(Object.is(solved.gap, 0), true);
    assert.strictEqual(solved.requiredReps, 0);
    assert.strictEqual(solved.attainment, null);
  });
});

describe('input validation', () => {
  it('rejects non-object inputs in forecast and solve', () => {
    for (const bad of [null, undefined, 123, 'x', true, []]) {
      assert.throws(() => forecast(bad), TypeError);
      assert.throws(() => solve(bad), TypeError);
    }
  });

  it('rejects missing fields and non-numeric values', () => {
    for (const field of Object.keys(baseParams)) {
      const partial = { ...baseParams };
      delete partial[field];
      assert.throws(() => forecast(partial), TypeError);
      assert.throws(() => solve(partial), TypeError);

      assert.throws(() => forecast({ ...baseParams, [field]: '10' }), TypeError);
      assert.throws(() => solve({ ...baseParams, [field]: null }), TypeError);
    }
  });

  it('rejects non-finite and negative values for all fields', () => {
    for (const field of Object.keys(baseParams)) {
      for (const bad of [NaN, Infinity, -Infinity, -1, -0.01]) {
        assert.throws(() => forecast({ ...baseParams, [field]: bad }), RangeError);
        assert.throws(() => solve({ ...baseParams, [field]: bad }), RangeError);
      }
    }
  });

  it('rejects non-integer values for integer count/month fields', () => {
    for (const field of ['reps', 'calls', 'days', 'hires', 'ramp', 'lag']) {
      assert.throws(() => forecast({ ...baseParams, [field]: 1.5 }), RangeError);
      assert.throws(() => solve({ ...baseParams, [field]: 0.5 }), RangeError);
    }
  });

  it('rejects percentage rates above 100', () => {
    for (const field of ['connect', 'book', 'show', 'qualify', 'win']) {
      assert.throws(
        () => forecast({ ...baseParams, [field]: 100.01 }),
        RangeError,
      );
      assert.throws(() => solve({ ...baseParams, [field]: 150 }), RangeError);
    }
  });
});
