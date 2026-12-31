// Illustrative counts per minute, not database benchmarks. The service catches
// up during the second half of the trace. Both series total the same number.
const counts = [
  [310, 310], [365, 365], [320, 320], [415, 415], [400, 400],
  [505, 505], [720, 600], [880, 620], [840, 610], [1080, 630],
  [940, 620], [820, 630], [705, 615], [620, 620], [450, 610],
  [350, 620], [390, 630], [280, 610], [300, 620], [270, 610],
  [340, 340],
];

const start = Date.parse('2026-01-01T14:00:00Z');
const atMinute = (i: number) => new Date(start + i * 60_000).toISOString().replace('.000Z', 'Z');

export const inferencePython = `q = (tritan.Query("inference")
     .where(model="llama")
     .time(start, end)
     .bucket("1m",
             tritan.sum("received"),
             tritan.sum("completed")))
df = db.query(q).to_pandas()`;

export const pythonExample = `from pathlib import Path
import tritan

start = "${atMinute(0)}"
end = "${atMinute(counts.length)}"

with tritan.connect("python-data/") as db:
    samples = Path("inference.txt").read_text()
    db.write_lp(samples, precision="s")
    ${inferencePython.replaceAll('\n', '\n    ')}

print(df.iloc[6])`;

export const inferenceNode = `const q = Query.table("inference")
  .where({ model: "llama" })
  .time(start, end)
  .bucket("1m", sum("received"), sum("completed"));
const result = await db.query(q);
const rows = result.getRows();`;

export const nodeExample = `import { readFile } from "node:fs/promises";
import { open, Query, sum } from "tritandb";

const start = "${atMinute(0)}";
const end = "${atMinute(counts.length)}";
const db = await open("node-data/");

try {
  const samples = await readFile("inference.txt", "utf8");
  await db.writeLp(samples, { precision: "s" });
  ${inferenceNode.replaceAll('\n', '\n  ')}
  console.log(rows[6]);
} finally {
  await db.close();
}`;

export const inferenceSQL = `SELECT time_bucket('1m', time) AS minute,
       sum(received), sum(completed)
FROM inference
WHERE model = 'llama'
  AND time >= '${atMinute(0)}'
  AND time <  '${atMinute(counts.length)}'
GROUP BY minute`;

// Distribute each total over 60 integer observations. The line protocol uses
// counts for each second, not cumulative counters. Only the download needs them.
export function lineProtocol() {
  const share = (total: number, s: number) =>
    Math.floor(total * (s + 1) / 60) - Math.floor(total * s / 60);

  return counts.flatMap(([received, completed], i) =>
    Array.from({ length: 60 }, (_, s) => {
      const ts = start / 1000 + i * 60 + s;
      return `inference,model=llama received=${share(received, s)}i,completed=${share(completed, s)}i ${ts}`;
    })
  ).join('\n') + '\n';
}
