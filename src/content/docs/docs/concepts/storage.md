---
title: Storage
description: How TritanDB writes, stores and reads data.
---

## Files

The quickstart creates a database directory with files like these.

```text
data/
  LOCK                     the file used to lock the database directory
  MANIFEST                 the list of live files and the last checkpoint
  catalog-00000003.cat     tables and series
  wal/                     the write-ahead log
  2026-01-01/              one directory for each UTC day
    seg-00000007.tsb       blocks of data
    seg-00000007.tix       the index of the blocks in the segment
```

Data files do not change after they are written. To publish new files, TritanDB writes a new `MANIFEST` and renames it into place. A crash cannot leave a half-written manifest.

TritanDB checks stored blocks and indexes with CRC32C. It can rebuild an index from its segment.

## Directory locking

A Rust `Db` holds an operating system lock on `LOCK` while the database is open. A second `Db::open` on that directory returns `Error::Locked`, even within the same process. Share the existing handle across threads or use the [server](/docs/server/) for multiple processes.

On filesystems that do not support file locking, TritanDB runs without that protection. Ensure only one process opens the directory.

## Write path

1. A commit adds one record to the write-ahead log (WAL).
2. TritanDB syncs the log, as the `sync` option sets.
3. The points go to memory buffers. There is one buffer for each series and hour.
4. Every 1024 rows, a buffer compresses its rows into a chunk. Memory use stays near the size of the stored data.
5. When an hour is complete or a buffer is full, TritanDB sorts the buffer. It stores the rows as a block in the segment of their day.
6. A checkpoint stores all buffers, publishes the new files in the manifest and deletes the log.

## Compaction

Newly written blocks stay within one UTC hour. Late writes and frequent checkpoints can leave several small blocks covering the same time range. Reading them requires merging duplicate timestamps.

Once the reorder window has passed the end of a UTC day, TritanDB can compact that day. It merges overlapping samples and writes a new segment with blocks aligned to UTC hour boundaries. A compacted block can span several hours, depending on the sample rate and `block_rows`.

The new segment replaces the old ones when TritanDB publishes the manifest. Queries then have fewer blocks to read and fewer overlaps to resolve. See [compaction settings](/docs/guides/configure/#schedule-compaction).

## Blocks

A block holds the rows of one series for a time range. The default limit is 8,192 rows. The size on disk depends on the fields and how well they compress.

In the `inference` table, the `received` and `completed` fields share one timestamp column. Each field has its own column of values. A bitmap shows which rows have a value. Null values use no space.

Each block stores a summary for each field.

- the count of values
- the sum, minimum and maximum
- the first and last values
- the timestamps of the minimum, maximum, first and last values
- the time integral, for time-weighted averages

The index file of the segment keeps the headers and summaries of all its blocks.

## Read path

Suppose a worker reports once per second for four hours, with one block per hour and no late writes. To total completions from 12:30 to 15:30 UTC, TritanDB reads the relevant counts from the first and last blocks. The two middle blocks fit entirely inside the range, so the query can use their stored sums.

The [homepage query](/#inference) groups by minute. A whole hour’s sum cannot answer that query because it spans 60 buckets.

1. The tag index gives the series that match the filters.
2. The block index gives the blocks of each series in the time range.
3. For an aggregate without field filters, TritanDB can use the summary of a block that fits inside the requested range and one bucket, provided no other data for that series overlaps the block.
4. For partial or overlapping blocks, TritanDB reads the columns it needs and merges any duplicate timestamps.
5. The results are merged with the points that are still in memory.

Decoded blocks stay in a cache with a fixed total budget. Since 0.2.5, larger caches divide that budget among shards with separate locks, so parallel reads do not all wait on one lock. Eviction removes the least recently used blocks within a shard. A block larger than its shard's budget is read without being retained in the cache.

## Storage format compatibility

Version 0.3.0 writes **block format 2**, adding reset-adjusted increases to numeric block summaries for the `increase` and `rate` aggregates. It can still read format 1 blocks written by 0.2.5 and earlier; counter aggregates decode those older blocks because they have no stored increase summary. [Native histograms](/docs/guides/otlp/#histograms-and-summaries) also introduce a new column type.

This is a one-way compatibility change: **0.2.x cannot open a database containing format 2 blocks**. Before upgrading an existing database, stop the writer and take a backup of its directory or volume. Restoring that pre-upgrade backup is required to return to 0.2.x after new-format blocks have been written. Use a separate directory or volume when trying 0.3.0 alongside an older server.
