---
title: Configure
description: The options of a TritanDB database and their default values.
---

Give options when you open a database. Start from the defaults and change only what you need.

```rust
let opts = Options {
    sync: SyncMode::Interval(Duration::from_secs(1)),
    retention_days: Some(30),
    ..Options::default()
};
let db = Db::open("data/", opts)?;
```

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
