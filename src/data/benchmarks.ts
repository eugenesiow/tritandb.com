// Benchmark figures for the home page.
//
// PLACEHOLDER: these numbers are invented to lay out the section. They are not measurements.
// While `placeholder` is true the page labels every figure as sample data and the build warns.
// Before launch, replace them with results from the engine's benchmark harness (TSBS-style
// workloads at equal durability), name the real systems, and set `placeholder` to false.

export interface Comparison {
  title: string;
  unit: string;
  better: 'higher' | 'lower';
  format: (value: number) => string;
  results: { system: string; value: number }[];
}

const compact = (value: number) =>
  new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

export const benchmarks = {
  placeholder: true,
  setup: 'Single node · ARM64 and x86-64 · equal durability (fsync every second)',
  headline: [
    { label: 'Durable ingest', value: '4.1M', unit: 'points/s' },
    { label: 'Storage', value: '0.9', unit: 'bytes/value' },
    { label: 'Cold 1-hour query', value: '0.3', unit: 'ms p50' },
    { label: 'Idle memory', value: '5', unit: 'MB' },
  ],
  comparisons: [
    {
      title: 'Ingest throughput',
      unit: 'points/s',
      better: 'higher',
      format: compact,
      results: [
        { system: 'TritanDB', value: 4_100_000 },
        { system: 'Database A', value: 2_600_000 },
        { system: 'Database B', value: 1_800_000 },
        { system: 'Database C', value: 900_000 },
      ],
    },
    {
      title: 'Storage size',
      unit: 'bytes/value',
      better: 'lower',
      format: v => v.toFixed(1),
      results: [
        { system: 'TritanDB', value: 0.9 },
        { system: 'Database A', value: 1.4 },
        { system: 'Database B', value: 2.1 },
        { system: 'Database C', value: 3.6 },
      ],
    },
    {
      title: 'Cold 1-hour query',
      unit: 'ms, p50',
      better: 'lower',
      format: v => v.toFixed(1),
      results: [
        { system: 'TritanDB', value: 0.3 },
        { system: 'Database A', value: 1.2 },
        { system: 'Database B', value: 2.5 },
        { system: 'Database C', value: 4.0 },
      ],
    },
  ] satisfies Comparison[],
};
