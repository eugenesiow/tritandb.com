---
title: Configure
description: The options of a TritanDB database and their default values.
---

Set options when you open a database. For a service that keeps 30 days of request counts, set `retention_days` and leave the other options at their defaults.

```rust
let opts = Options {
    retention_days: Some(30),
    ..Options::default()
};
let db = Db::open("live-traffic/", opts)?;
```

Retention removes entire UTC days based on the current date. This example uses a separate directory so it leaves the [quickstart’s historical samples](/docs/quickstart/) intact.

Only `precision` is stored in the database. You set the other options each time you open it.

| Option | Default | Description |
|---|---|---|
| `precision` | `Millis` | Timestamp unit: `Seconds`, `Millis`, `Micros` or `Nanos`. Set when the database is created. |
| `sync` | `Always` | When a commit is synced to disk. See [Choose durability](/docs/guides/write/#choose-durability). |
| `block_rows` | 8192 | Rows in each stored block. The default gives blocks of approximately 64 KB. |
| `head_chunk_rows` | 1024 | Rows kept uncompressed in memory for each series before they are compressed. Smaller values use less memory and write more slowly. |
| `reorder_window` | 60 s | How long TritanDB waits for late points before it stores an hour. |
| `checkpoint_bytes` | 64 MiB | Log size that starts a checkpoint. Smaller values give faster recovery. |
| `cache_bytes` | 64 MiB | Memory for decoded blocks. |
| `retention_days` | none | Number of whole UTC days to keep. `None` keeps all data. |
