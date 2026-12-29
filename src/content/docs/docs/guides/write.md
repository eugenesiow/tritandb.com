---
title: Write data
description: Write points in atomic batches, choose durability, and remove old data.
---

## Write a batch

Get a `Writer` from the database. Add points with `append`, then call `commit`.

```rust
let mut w = db.writer();
w.append("weather", &[("station", "KLAS")], ts, &[Value::F64(23.4), Value::F64(5.1)])?;
w.append("weather", &[("station", "KPHX")], ts, &[Value::F64(31.0), Value::F64(2.2)])?;
w.commit()?;
```

A commit is atomic. All points of the batch are written, or none are. If `commit` returns an error, the points stay in the writer. You can try again or call `rollback`.

Give one value for each field, in field order. Use `None` for a null value. Missing values at the end are null.

For many points to the same series, get the series id once with `Writer::series`. Then use `append_to`.

## Choose durability

The `sync` option controls when a commit is safe on disk.

| `SyncMode` | A commit returns | After a crash |
|---|---|---|
| `Always` (default) | after the log is synced to disk | no committed data is lost |
| `Interval(d)` | at once; the log syncs when the last sync is older than `d` | data from the last `d` can be lost |
| `Never` | at once; the log syncs only on `sync`, checkpoint and `close` | data since the last sync can be lost |

Call `db.sync()` to make all committed data durable at once.

## Write data out of order

You can write points in any order. TritanDB sorts them before it stores them.

Points for each series are kept in memory by the hour. When the newest point of a series is more than `reorder_window` past an hour, that hour is stored. The default window is 60 seconds.

Points that arrive later than the window are not rejected. They go to a separate buffer, which is stored when it is full or at the next checkpoint.

## Checkpoints

A checkpoint stores all points that are in memory and clears the log. TritanDB starts a checkpoint when the log is larger than `checkpoint_bytes` (64 MiB by default). `db.close()` also does a checkpoint.

You can start one yourself with `db.checkpoint()`.

## Remove old data

Data is stored in one partition for each UTC day. To keep only recent data, set `retention_days`. TritanDB then deletes whole days that are older than the limit.

To delete old days yourself, call `db.drop_before(ts)`. After you remove data, writes to the removed days are refused.

## Errors

If a disk write or sync fails, the database stops all work and returns `Error::Poisoned`. This prevents silent data loss. Drop the handle and open the database again. TritanDB then recovers from its log.
