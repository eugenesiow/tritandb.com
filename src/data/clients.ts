import { addCrate, installPython, installServer } from '../../site.config.mjs';
import { inferencePython, inferenceSQL } from './inference';

// The embedded examples assume an open database and a [start, end) range.
// Only Node.js illustrates a proposed API.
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
    install: installPython,
    code: inferencePython,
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
    install: installServer,
    code: inferenceSQL,
  },
] as const;
