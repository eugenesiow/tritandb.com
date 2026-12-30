import { addCrate } from '../../site.config.mjs';
import { inferenceSQL } from './inference';

// The embedded examples assume an open database and a [start, end) range.
// Python and Node.js illustrate proposed APIs. Only Rust ships an install command.
export const clients = [
  {
    id: 'rust',
    label: 'Rust',
    lang: 'rust',
    install: addCrate,
    code: `let minute = Duration::from_secs(60);
let q = Query::table("inference")
    .filter_tag("model", "llama")
    .time(start..end)
    .bucket(minute, [
        Agg::sum("received"),
        Agg::sum("completed"),
    ]);
let rows = db.query(&q)?;`,
  },
  {
    id: 'python',
    label: 'Python',
    lang: 'python',
    status: 'Python bindings are planned',
    code: `df = (
    db.query("inference")
    .filter_tag("model", "llama")
    .time(start, end)
    .bucket("1m",
            agg.sum("received"),
            agg.sum("completed"))
    .to_pandas()
)`,
  },
  {
    id: 'node',
    label: 'Node.js',
    lang: 'js',
    status: 'Node.js bindings are planned',
    code: `const rows = await db
  .query('inference')
  .filterTag('model', 'llama')
  .time(start, end)
  .bucket('1m',
    agg.sum('received'),
    agg.sum('completed')
  )
  .toArray();`,
  },
  {
    id: 'server',
    label: 'Server',
    lang: 'sql',
    status: 'In development',
    code: inferenceSQL,
  },
] as const;
