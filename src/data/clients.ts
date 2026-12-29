// The install and usage examples on the home page, one tab per client.
//
// The site describes the released product. Only the Rust library exists today: the Python and
// Node.js bindings and the server are designed here to mirror the Rust API, and are not built
// yet. While a client has `available: false`, the build warns. Update its snippet to the real
// API and set `available: true` when it ships.
//
// All four snippets do the same thing: open a database, create the table `weather`, write one
// point for station KLAS, then ask for hourly averages and maxima.
//
// The home page replaces the Rust code with the engine's own quickstart (synced from
// crates/tritan/src/lib.rs and compiled by `cargo test`). The code here is the fallback.

export interface Client {
  id: string;
  label: string;
  file: string;
  install: string;
  lang: 'python' | 'js' | 'sh' | 'rust';
  code: string;
  available: boolean;
}

export const clients: Client[] = [
  {
    id: 'python',
    label: 'Python',
    file: 'main.py',
    install: 'pip install tritandb',
    lang: 'python',
    available: false,
    code: `import tritandb
from tritandb import agg

db = tritandb.open("data/")
db.create_table("weather", temp="f64", wind="f64")

with db.writer() as w:  # commits when the block ends
    w.append("weather", {"station": "KLAS"}, ts, temp=23.4, wind=5.1)

df = (
    db.query("weather")
    .filter_tag("station", "KLAS")
    .time(t0, t1)
    .bucket("1h", agg.avg("temp"), agg.max("wind"))
    .to_pandas()  # or .to_arrow(), .to_polars()
)`,
  },
  {
    id: 'node',
    label: 'Node.js',
    file: 'index.mjs',
    install: 'npm install tritandb',
    lang: 'js',
    available: false,
    code: `import { open, agg } from 'tritandb';

const db = await open('data/');
await db.createTable('weather', { temp: 'f64', wind: 'f64' });

const w = db.writer();
w.append('weather', { station: 'KLAS' }, ts, { temp: 23.4, wind: 5.1 });
await w.commit();

const rows = await db
  .query('weather')
  .filterTag('station', 'KLAS')
  .time(t0, t1)
  .bucket('1h', agg.avg('temp'), agg.max('wind'))
  .toArray();`,
  },
  {
    id: 'server',
    label: 'Server',
    file: 'terminal',
    install: 'cargo install tritan-server',
    lang: 'sh',
    available: false,
    code: `tritan-server --data data/ --listen 127.0.0.1:8686

# Write with InfluxDB line protocol
curl 127.0.0.1:8686/api/v2/write \\
  --data-binary 'weather,station=KLAS temp=23.4,wind=5.1'

# Query with SQL (PromQL works too, at /api/v1/query_range)
curl 127.0.0.1:8686/api/v1/sql --data-urlencode "q=
  SELECT time_bucket('1h', time) AS hour, avg(temp), max(wind)
  FROM weather WHERE station = 'KLAS' GROUP BY hour"`,
  },
  {
    id: 'rust',
    label: 'Rust',
    file: 'main.rs',
    install: 'cargo add tritan',
    lang: 'rust',
    available: true,
    code: `use std::time::Duration;
use tritan::{Agg, ColumnType, Db, Options, Query, Value};

let db = Db::open("data/", Options::default())?;
db.create_table("weather", &[("temp", ColumnType::F64), ("wind", ColumnType::F64)])?;

let mut w = db.writer();
w.append("weather", &[("station", "KLAS")], ts, &[Value::F64(23.4), Value::F64(5.1)])?;
w.commit()?;

let q = Query::table("weather")
    .filter_tag("station", "KLAS")
    .time(t0..t1)
    .bucket(Duration::from_secs(3600), [Agg::avg("temp"), Agg::max("wind")]);
let rows = db.query(&q)?;`,
  },
];
