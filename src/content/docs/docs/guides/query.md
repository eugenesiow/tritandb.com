---
title: Query data
description: Select series by tag, read points in a time range, and calculate aggregates.
---

## Build a query

A query starts with a table. Then you select series with tag filters and set a time range.

```rust
let q = Query::table("weather")
    .filter_tag("station", "KLAS")
    .time(t0..t1);
let mut rows = db.query(&q)?;
```

Without filters, the query uses all series of the table. All filters must match.

| Filter | Selects series where |
|---|---|
| `filter_tag(key, value)` | the tag `key` has the value |
| `filter(TagFilter::In(key, values))` | the tag `key` has one of the values |
| `filter(TagFilter::Ne(key, value))` | the tag `key` has a different value or is missing |

`time` takes a Rust range. `t0..t1` does not include `t1`. `t0..=t1` includes it.

## Read points

Without aggregates, a query returns the points of each series. To return only some fields, use `fields`.

You can add a moving average as a new column:

| Window | Column | Calculation |
|---|---|---|
| `Window::Sma { field, window }` | `sma(field)` | time-weighted mean over the preceding `window` |
| `Window::Ema { field, tau }` | `ema(field)` | exponential moving average with time constant `tau` |

Both windows use the time between points, so they work with irregular intervals.

## Calculate aggregates

Use `aggregate` for one result over the full range. Use `bucket` for one result per time bucket. Buckets start at multiples of the width from the Unix epoch.

```rust
let q = Query::table("weather")
    .time(t0..t1)
    .bucket(Duration::from_secs(3600), [Agg::avg("temp"), Agg::max("wind")]);
```

| Aggregate | Result |
|---|---|
| `Agg::count` | number of non-null values |
| `Agg::sum`, `Agg::avg` | sum and mean |
| `Agg::min`, `Agg::max` | smallest and largest value |
| `Agg::first`, `Agg::last` | first and last value in time |
| `Agg::time_weighted_avg` | mean weighted by how long each value applies |
| `Agg::m4` | first, last, minimum and maximum, with their timestamps (8 columns) |

`count` includes NaN values. `sum`, `avg`, `min` and `max` ignore them. An aggregate with no values is null.

The column of an aggregate has the name `function(field)`, for example `avg(temp)`.

### Group results

By default, each series gives its own results. To change this, call `group_by` after `aggregate` or `bucket`.

| Grouping | Result |
|---|---|
| `GroupBy::Series` (default) | one group for each series |
| `GroupBy::Tags(keys)` | one group for each combination of the values of these tags |
| `GroupBy::All` | one group for all series |

`time_weighted_avg` is available only with `GroupBy::Series`.

### Fill empty buckets

By default, buckets with no data are not returned. To change this, call `fill` after `bucket`.

| Fill | Empty buckets |
|---|---|
| `Fill::None` (default) | are not returned |
| `Fill::Null` | are returned with null values |
| `Fill::Locf` | repeat the values of the previous bucket |
| `Fill::Linear` | interpolate float fields between the nearest buckets with values |

## Get the latest values

`Query::latest(table, fields)` returns the last value of each field for each series. It usually reads only block summaries.

## Read the results

`db.query` returns `Rows`. Call `next_batch` to get each `RecordBatch`. There is one batch for each group.

| `RecordBatch` field | Contents |
|---|---|
| `tags` | the tags of the group |
| `ts` | one timestamp for each row |
| `names` | one name for each column |
| `columns` | typed arrays with one value for each row |

Use `batch.column("avg(temp)")` to get a column by name. Each column maps directly to an Apache Arrow array.

## Concurrency

Many queries can run at the same time. Each query sees a consistent state of the database. A commit waits for running queries to finish.
