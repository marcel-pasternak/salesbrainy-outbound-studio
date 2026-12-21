export interface ForecastParams {
  reps: number;
  calls: number;
  days: number;
  connect: number;
  book: number;
  show: number;
  qualify: number;
  win: number;
  deal: number;
  hires: number;
  ramp: number;
  lag: number;
  cost: number;
  target: number;
}

export interface MonthlyForecast {
  month: number;
  headcount: number;
  productive: number;
  dials: number;
  connections: number;
  booked: number;
  held: number;
  opportunities: number;
  pipeline: number;
  revenue: number;
  spend: number;
}

export interface SolveResult {
  requiredReps: number | null;
  gap: number;
  attainment: number | null;
}

const MONTHS = 12;

const INTEGER_FIELDS = new Set<keyof ForecastParams>([
  'reps',
  'calls',
  'days',
  'hires',
  'ramp',
  'lag',
]);

const RATE_FIELDS = new Set<keyof ForecastParams>([
  'connect',
  'book',
  'show',
  'qualify',
  'win',
]);

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

function readField(
  record: Record<string, unknown>,
  field: keyof ForecastParams,
): number {
  if (!(field in record)) {
    throw new TypeError(`Missing required field "${field}"`);
  }

  const value = record[field];
  if (typeof value !== 'number') {
    throw new TypeError(`Field "${field}" must be a number`);
  }

  if (!Number.isFinite(value)) {
    throw new RangeError(`Field "${field}" must be a finite number`);
  }

  if (value < 0) {
    throw new RangeError(`Field "${field}" must be nonnegative`);
  }

  if (INTEGER_FIELDS.has(field) && !Number.isInteger(value)) {
    throw new RangeError(`Field "${field}" must be an integer`);
  }

  if (RATE_FIELDS.has(field) && value > 100) {
    throw new RangeError(`Field "${field}" must be between 0 and 100`);
  }

  return normalizeZero(value);
}

function validateParams(p: ForecastParams): ForecastParams {
  if (p === null || typeof p !== 'object' || Array.isArray(p)) {
    throw new TypeError('Input must be a non-null object');
  }

  const record = p as unknown as Record<string, unknown>;

  return {
    reps: readField(record, 'reps'),
    calls: readField(record, 'calls'),
    days: readField(record, 'days'),
    connect: readField(record, 'connect'),
    book: readField(record, 'book'),
    show: readField(record, 'show'),
    qualify: readField(record, 'qualify'),
    win: readField(record, 'win'),
    deal: readField(record, 'deal'),
    hires: readField(record, 'hires'),
    ramp: readField(record, 'ramp'),
    lag: readField(record, 'lag'),
    cost: readField(record, 'cost'),
    target: readField(record, 'target'),
  };
}

function hiredProductive(month: number, hires: number, ramp: number): number {
  if (hires === 0) {
    return 0;
  }

  if (ramp === 0) {
    return month * hires;
  }

  const fullCount = Math.max(0, month - ramp + 1);
  const rampingCount = Math.min(month, ramp - 1);
  const rampingAgeSum = (rampingCount * (rampingCount + 1)) / 2;

  return hires * fullCount + (hires * rampingAgeSum) / ramp;
}

function runForecast(p: ForecastParams): MonthlyForecast[] {
  const rows: MonthlyForecast[] = [];
  const pipelines: number[] = [];

  for (let i = 0; i < MONTHS; i += 1) {
    const month = i + 1;
    const headcount = p.reps + month * p.hires;
    const productive = p.reps + hiredProductive(month, p.hires, p.ramp);
    const dials = productive * p.calls * p.days;
    const connections = (dials * p.connect) / 100;
    const booked = (connections * p.book) / 100;
    const held = (booked * p.show) / 100;
    const opportunities = (held * p.qualify) / 100;
    const pipeline = opportunities * p.deal;
    pipelines.push(pipeline);

    const sourceIndex = i - p.lag;
    const revenue =
      sourceIndex >= 0 ? (pipelines[sourceIndex] * p.win) / 100 : 0;
    const spend = headcount * p.cost;

    rows.push({
      month,
      headcount,
      productive,
      dials,
      connections,
      booked,
      held,
      opportunities,
      pipeline,
      revenue,
      spend,
    });
  }

  return rows;
}

function sumRevenue(rows: MonthlyForecast[]): number {
  let total = 0;
  for (const row of rows) {
    total += row.revenue;
  }
  return normalizeZero(total);
}

export function forecast(p: ForecastParams): MonthlyForecast[] {
  const validated = validateParams(p);
  return runForecast(validated);
}

export function solve(p: ForecastParams): SolveResult {
  const validated = validateParams(p);
  const actualRevenue = sumRevenue(runForecast(validated));
  const gap = normalizeZero(validated.target - actualRevenue);
  const attainment =
    validated.target === 0
      ? null
      : normalizeZero((actualRevenue * 100) / validated.target);

  if (validated.target === 0) {
    return { requiredReps: 0, gap, attainment };
  }

  const revenueAtReps = (reps: number): number =>
    sumRevenue(runForecast({ ...validated, reps }));

  const hiresOnlyRevenue = revenueAtReps(0);
  if (hiresOnlyRevenue >= validated.target) {
    return { requiredReps: 0, gap, attainment };
  }

  const closingMonths = Math.max(0, MONTHS - validated.lag);
  if (closingMonths === 0) {
    return { requiredReps: null, gap, attainment };
  }

  const singleDials = validated.calls * validated.days;
  const singleConnections = (singleDials * validated.connect) / 100;
  const singleBooked = (singleConnections * validated.book) / 100;
  const singleHeld = (singleBooked * validated.show) / 100;
  const singleOpps = (singleHeld * validated.qualify) / 100;
  const singlePipeline = singleOpps * validated.deal;
  const annualRevenuePerRep = ((singlePipeline * validated.win) / 100) * closingMonths;

  if (annualRevenuePerRep <= 0 || !Number.isFinite(annualRevenuePerRep)) {
    return { requiredReps: null, gap, attainment };
  }

  const rawRequired = (validated.target - hiresOnlyRevenue) / annualRevenuePerRep;
  if (!Number.isFinite(rawRequired)) {
    return { requiredReps: null, gap, attainment };
  }

  let requiredReps = Math.max(0, Math.ceil(rawRequired));
  if (!Number.isSafeInteger(requiredReps)) {
    return { requiredReps: null, gap, attainment };
  }

  while (requiredReps > 0 && revenueAtReps(requiredReps - 1) >= validated.target) {
    requiredReps -= 1;
  }

  while (revenueAtReps(requiredReps) < validated.target) {
    if (requiredReps >= Number.MAX_SAFE_INTEGER) {
      return { requiredReps: null, gap, attainment };
    }
    requiredReps += 1;
  }

  return { requiredReps, gap, attainment };
}
