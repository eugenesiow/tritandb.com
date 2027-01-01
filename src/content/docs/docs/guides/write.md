---
title: Write data
description: Write points in atomic batches, choose durability, and remove old data.
---

## Write a batch

The [quickstart](/docs/quickstart/) commits 60 samples together. Here are the first two seconds of that batch. The timestamp advances by 1,000 milliseconds between samples.

```rust
let start = 1_767_276_360_000;
let tags = [("model", "llama")];
let counts = [Value::I64(12), Value::I64(10)];
let mut writer = db.writer();
writer.append("inference", &tags, start, &counts)?;
writer.append("inference", &tags, start + 1_000, &counts)?;
writer.commit()?;
```

A commit is atomic. All points of the batch are written, or none are. If `commit` returns an error, the points stay in the writer. You can try again or call `rollback`.

Pass values in [table order](/docs/guides/data-model/#table). Here, 12 requests arrived and 10 finished in each second. Use `None` for a null value. Missing values at the end are null.

For many points to the same series, get the series id once with `Writer::series`. Then use `append_to`.

## Write columns

If a worker already collects timestamps and counts in arrays, pass them to `append_columns` in one call. This writes the same minute as the [quickstart](/docs/quickstart/) to the existing `inference` table.

```rust
use tritan::{ColumnSlice, FieldColumn};

let start = 1_767_276_360_000;
let timestamps: Vec<i64> = (0..60).map(|s| start + s * 1_000).collect();
let models = ["llama"; 60];
let received = [12; 60];
let completed = [10; 60];

let mut writer = db.writer();
writer.append_columns(
    "inference",
    &[("model", &models)],
    &timestamps,
    &[
        FieldColumn::new("received", ColumnSlice::I64(&received)),
        FieldColumn::new("completed", ColumnSlice::I64(&completed)),
    ],
)?;
writer.commit()?;
```

Every tag and field column must have one entry per timestamp. For missing values, use `FieldColumn::with_validity` with a boolean mask. A `false` entry marks a null. Call `commit` once you've added all the columns and batches you want to write together.

### Histogram columns

Since 0.3.1, `append_columns` accepts native histograms through `ColumnSlice::Histogram(&histograms)`, where `histograms` is a slice of `tritan::Histogram`. Pre-create the field with `ColumnType::Histogram`, then pass the column using `FieldColumn::new` or `FieldColumn::with_validity` for nulls. Histogram values are validated when the batch is written.

`ColumnSlice` is now `#[non_exhaustive]`. If your Rust code matches its variants, include a wildcard arm. Code that only constructs column values is unaffected.

The [Python](/docs/python/#write-native-histograms) and [Node.js](/docs/node/#write-native-histograms) guides show direct, columnar and Arrow histogram writes. Rust integrations using `tritan-sql` can parse the same representation with `tritan_sql::histogram_from_json`. Its JSON reader now lives in `tritan_sql::json`; the existing `tritan_server::json` path remains available.

## Choose durability

The `sync` option controls when a commit is safe on disk.

| `SyncMode` | A commit returns | After a crash |
|---|---|---|
| `Always` (default) | after the log is synced to disk | no committed data is lost |
| `Interval(d)` | at once; the log syncs when the last sync is older than `d` | data from the last `d` can be lost |
| `Never` | at once; the log syncs only on `sync`, checkpoint and `close` | data since the last sync can be lost |

Call `db.sync()` to make all committed data durable at once.

## Write data out of order

A GPU worker might report its count for 14:06:03 before 14:06:02. Write each sample with the time it was measured. TritanDB sorts the samples by timestamp before storing the block.

Points for each series are kept in memory by the hour. When the newest point of a series is more than `reorder_window` past an hour, that hour is stored. The default window is 60 seconds.

Points that arrive later than the window are not rejected. They go to a separate buffer, which is stored when it is full or at the next checkpoint.

## Checkpoints

A checkpoint stores all points that are in memory and clears the log. TritanDB starts a checkpoint when the log is larger than `checkpoint_bytes` (64 MiB by default). `db.close()` also does a checkpoint.

You can start one yourself with `db.checkpoint()`. By default, a checkpoint also checks closed days for [compaction](/docs/concepts/storage/#compaction).

## Remove old data

Data is stored in one partition for each UTC day. To keep only recent data, set `retention_days`. TritanDB then deletes whole days that are older than the limit.

To delete old days yourself, call `db.drop_before(ts)`. After you remove data, writes to the removed days are refused.

## Errors

If a disk write or sync fails, the database stops all work and returns `Error::Poisoned`. This prevents silent data loss. Drop the handle and open the database again. TritanDB then recovers from its log.
