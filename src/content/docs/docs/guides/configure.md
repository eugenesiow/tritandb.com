---
title: Configure
description: Configure retention, durability, memory and compaction in a TritanDB database.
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
| `cache_bytes` | 64 MiB | Total memory budget for decoded blocks, divided among cache shards. |
| `retention_days` | none | Number of whole UTC days to keep. `None` keeps all data. |
| `compaction` | `CompactionMode::Auto` | Check eligible days at checkpoints and on close. Use `CompactionMode::Manual` to schedule the work yourself. |
| `compaction_quiet` | 60 s | Wait this long after the last write to a closed day before compacting it at a checkpoint. Zero disables the wait. |

## Schedule compaction

Automatic [compaction](/docs/concepts/storage/#compaction) runs on the thread that performs the checkpoint. When importing historical traffic, the quiet period keeps TritanDB from rewriting a day while samples are still arriving. Closing the database in automatic mode skips that wait.

For control over when the work runs, set `compaction: CompactionMode::Manual`. Call `db.compact()?` to compact eligible days immediately or `db.compact_range(start, end)?` to target closed days in a time range. The [HTTP server](/docs/server/#compaction) schedules compaction on a background thread.
