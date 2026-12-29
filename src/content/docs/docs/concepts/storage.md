---
title: Storage
description: How TritanDB writes, stores and reads data.
---

## Files

A database directory contains these files:

```text
data/
  MANIFEST                 the list of live files and the last checkpoint
  catalog-00000003.cat     tables and series
  wal/                     the write-ahead log
  2026-12-28/              one directory for each UTC day
    seg-00000007.tsb       blocks of data
    seg-00000007.tix       the index of the blocks in the segment
```

Data files do not change after they are written. To publish new files, TritanDB writes a new `MANIFEST` and renames it into place. A crash cannot leave a half-written manifest.

Each file starts with a magic number and a version, and ends with a CRC32C checksum. TritanDB can rebuild an index from its segment.

## Write path

1. A commit adds one record to the write-ahead log (WAL).
2. TritanDB syncs the log, as the `sync` option sets.
3. The points go to memory buffers. There is one buffer for each series and hour.
4. Every 1024 rows, a buffer compresses its rows into a chunk. Memory use stays near the size of the stored data.
5. When an hour is complete or a buffer is full, TritanDB sorts the buffer. It stores the rows as a block in the segment of their day.
6. A checkpoint stores all buffers, publishes the new files in the manifest and deletes the log.

A block never crosses an hour. Thus a query with hourly or daily buckets can use whole blocks.

## Blocks

A block holds the rows of one series for a time range. The default size is approximately 64 KB.

The data is in columns. All fields of the block use one shared timestamp column. Each field has its own column of values. A bitmap shows which rows have a value. Null values use no space.

Each field of each block has a summary:

- the count of values
- the sum, minimum and maximum
- the first and last values
- the timestamps of the minimum, maximum, first and last values
- the time integral, for time-weighted averages

The index file of the segment keeps the headers and summaries of all its blocks.

## Read path

1. The tag index gives the series that match the filters.
2. The block index gives the blocks of each series in the time range.
3. For an aggregate, a block that is fully inside one bucket gives its summary. TritanDB does not read or decode it.
4. Blocks at the edges of the range are read and decoded. Only the requested columns are decoded.
5. The results are merged with the points that are still in memory.

Decoded blocks stay in a cache of fixed size. The least recently used blocks leave first.
