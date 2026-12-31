import { addCrate, installNode, installPython, installServer } from '../../site.config.mjs';
import { inferenceNode, inferencePython, inferenceSQL } from './inference';

// The embedded examples assume an open database and a [start, end) range.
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
    install: installNode,
    code: inferenceNode,
  },
  {
    id: 'server',
    label: 'Server',
    lang: 'sql',
    install: installServer,
    code: inferenceSQL,
  },
] as const;
