---
title: Data model
description: Databases, tables, fields, tags, series and points in TritanDB.
---

## Database

A database is one directory. Open it with `Db::open`. If the directory is empty, TritanDB creates a new database.

The timestamp precision of a database is set when you create it. It can be seconds, milliseconds, microseconds or nanoseconds. The default is milliseconds. You cannot change the precision later.

The [quickstart](/docs/quickstart/) opens `data/` and uses milliseconds. Clone the `Db` handle to share it between threads. Opening the same directory again can return `Error::Locked`. See [directory locking](/docs/concepts/storage/#directory-locking).

## Table

The `inference` table has two integer fields. Each row records how many requests arrived and how many finished during one second. The counts start over each second.

```rust
db.create_table("inference", &[
    ("received", ColumnType::I64),
    ("completed", ColumnType::I64),
])?;
```

A table has a name and an ordered list of fields. Each field has one of the following types.

| Type | Values |
|---|---|
| `ColumnType::F64` | 64-bit floating-point numbers |
| `ColumnType::I64` | 64-bit signed integers |
| `ColumnType::Bool` | `true` or `false` |
| `ColumnType::Str` | UTF-8 strings |
| `ColumnType::Histogram` | Native exponential histograms (since 0.3.0) |

To add fields to a table, use `add_fields`. Points written before the change show the new fields as null.

### Native histograms

`ColumnType::Histogram` holds an entire native exponential histogram: scale, count, sum, min/max, zero bucket, and positive and negative bucket counts. [OTLP exponential histograms and Prometheus native histograms](/docs/guides/otlp/#histograms-and-summaries) use this type. Explicit-bucket OTLP histograms use numeric fields in a wide row instead.

Use [histogram aggregates](/docs/guides/query/#native-histogram-aggregates) to query recorded observations. HTTP SQL JSON returns a histogram as an object; Python, Node, CSV and Arrow results represent raw histogram values as JSON text.

Since 0.3.1, [Python](/docs/python/#write-native-histograms) and [Node](/docs/node/#write-native-histograms) writers accept histogram dictionaries/objects or that JSON text. Pre-create the field with type `"histogram"`. Columnar and Arrow writes also accept histogram JSON in string columns, allowing raw query results to be written back without changing their representation.

## Series

A series is a table plus a set of tags. Each tag pairs a string key with a string value. The quickstart uses one series in `inference`, tagged `model=llama`.

TritanDB creates a series the first time you write to it. Tags are indexed. Queries use them to find series.

If two workers report counts for the same model independently, add a `worker` tag to distinguish them. Otherwise their samples for the same second share a series and timestamp and will merge.

## Point

A point has a timestamp and one value per field. A value can be null. At 14:06:00 UTC on 1 January 2026, the first point in the quickstart has these values.

| Timestamp (ms) | Model tag | Received | Completed |
|---|---|---:|---:|
| `1767276360000` | `llama` | 12 | 10 |

If you write a point with the same series and timestamp as an existing point, TritanDB merges the two. For each field, the last non-null value wins. A null value does not delete an existing value.
