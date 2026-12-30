---
title: Durability and recovery
description: How TritanDB keeps data safe when the process or the machine stops.
---

Suppose the inference service crashes just after `writer.commit()` returns in the [quickstart](/docs/quickstart/). With the default sync mode, reopening `data/` recovers all 60 samples. The minute still totals 720 requests received and 600 completed.

## The rules

TritanDB follows these rules on every write:

- A commit is reported as durable only after the log is synced to disk, as the `sync` option sets.
- Data files do not change after they are written.
- A new manifest is written to a temporary name and synced. Then it is renamed into place, and the directory is synced.
- Every record, block, index and manifest has a CRC32C checksum.

## When a write fails

If a disk write or sync fails, the database is poisoned. All later calls return `Error::Poisoned`.

TritanDB does not try the sync again. After a failed sync, the operating system can drop the unwritten data and still report the next sync as successful. Thus a second try can hide data loss.

To continue, open the database again. Recovery then finds the true state on disk.

## Recovery

When you open a database, TritanDB does these steps:

1. It reads the `MANIFEST` and loads the files that it lists.
2. It deletes files that the manifest does not list. A crash during a checkpoint can leave such files.
3. It reads the log after the last checkpoint. It stops at the first record that is incomplete or has a bad checksum.
4. It applies these records again to the memory buffers.

All data that was committed and synced before the crash is then available.

## Damaged data

A block with a bad checksum gives an error. TritanDB does not return its data. A scan of the segment skips the damaged block and continues with the next one. TritanDB can rebuild a segment index from the segment.

## Testing

TritanDB is tested with deterministic simulation. A simulated disk gives only what POSIX promises about durability:

- Data that is not synced can be lost or partly written in a crash.
- New and renamed files can be lost until their directory is synced.
- A sync can fail.

The tests run many thousands of random workloads, crashes and disk faults. After each crash, they compare the recovered database with a model. Each test run has a seed, so a failure can be run again exactly.
