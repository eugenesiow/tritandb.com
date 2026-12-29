---
title: Data model
description: Databases, tables, fields, tags, series and points in TritanDB.
---

## Database

A database is one directory. Open it with `Db::open`. If the directory is empty, TritanDB creates a new database.

The timestamp precision of a database is set when you create it. It can be seconds, milliseconds, microseconds or nanoseconds. The default is milliseconds. You cannot change the precision later.

A `Db` handle is cheap to clone. You can share it between threads.

## Table

A table has a name and an ordered list of fields. Each field has one of these types:

| Type | Values |
|---|---|
| `ColumnType::F64` | 64-bit floating-point numbers |
| `ColumnType::I64` | 64-bit signed integers |
| `ColumnType::Bool` | `true` or `false` |
| `ColumnType::Str` | UTF-8 strings |

```rust
db.create_table("weather", &[("temp", ColumnType::F64), ("wind", ColumnType::F64)])?;
```

To add fields to a table, use `add_fields`. Points written before the change show the new fields as null.

## Series

A series is a table plus a set of tags. A tag is a key and a value. Both are strings. For example, `station=KLAS` identifies one weather station.

TritanDB creates a series the first time you write to it. Tags are indexed. Queries use them to find series.

Use tags for values that identify a source, such as a device or a location. Use fields for measured values.

## Point

A point is one timestamp and one value for each field of the table. A value can be null.

If you write a point with the same series and timestamp as an existing point, TritanDB merges the two. For each field, the last non-null value wins. A null value does not delete an existing value.
