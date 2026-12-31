import { addCrate, containerImage, installHomebrew, installNode, installPython, pullContainer } from '../../site.config.mjs';
import { inferenceNode, inferencePython } from './inference';

// The embedded examples assume an open database and a [start, end) range.
export const clients = [
  {
    id: 'rust',
    label: 'Rust',
    lang: 'rust',
    install: addCrate,
    guide: null,
    guideLabel: null,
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
    guide: '/docs/python/',
    guideLabel: 'Python guide',
    code: inferencePython,
  },
  {
    id: 'node',
    label: 'Node.js',
    lang: 'js',
    install: installNode,
    guide: '/docs/node/',
    guideLabel: 'Node.js guide',
    code: inferenceNode,
  },
  {
    id: 'container',
    label: 'Container',
    lang: 'sh',
    install: pullContainer,
    code: `docker run -d --name tritandb \\
  -p 127.0.0.1:8086:8086 \\
  -v tritandb:/data \\
  ${containerImage}

curl -fsS http://127.0.0.1:8086/health`,
    guide: '/docs/container/',
    guideLabel: 'Container guide',
  },
  {
    id: 'homebrew',
    label: 'Homebrew',
    lang: 'sh',
    install: installHomebrew,
    code: `brew services start tritandb

curl -fsS http://127.0.0.1:8086/health`,
    guide: '/docs/server/#homebrew',
    guideLabel: 'Homebrew and server guide',
  },
] as const;
