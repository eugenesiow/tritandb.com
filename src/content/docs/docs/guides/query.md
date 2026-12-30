---
title: Query data
description: Select series by tag, read points in a time range, and calculate aggregates.
---

## Build a query

Start with the database from the [Rust quickstart](/docs/quickstart/). Select the `llama` model and the minute starting at 14:06 UTC on 1 January 2026. The timestamps are in milliseconds.

```rust
let start = 1_767_276_360_000;
let end = start + 60_000;
let q = Query::table("inference")
    .filter_tag("model", "llama")
    .time(start..end);
let mut rows = db.query(&q)?;
```

Without filters, the query uses all series of the table. All filters must match.

| Filter | Selects series where |
|---|---|
| `filter_tag(key, value)` | the tag `key` has the value |
| `filter(TagFilter::In(key, values))` | the tag `key` has one of the values |
| `filter(TagFilter::Ne(key, value))` | the tag `key` has a different value or is missing |

The range `start..end` includes 14:06:00 and excludes 14:07:00. Use `start..=end` to include the endpoint.

## Read points

The query returns 60 points for this model. Use `.fields(["completed"])` to return just the completion counts. When reading a stored block, TritanDB only decodes the fields the query needs.

### Filter by field value

To see how many requests finished in each second when at least 12 arrived, filter on `received` and return `completed`. Use the same `start` and `end` as above.

```rust
use tritan::{CmpOp, Value};

let q = Query::table("inference")
    .filter_tag("model", "llama")
    .time(start..end)
    .filter_field("received", CmpOp::Ge, Value::I64(12))
    .fields(["completed"]);
let mut rows = db.query(&q)?;
```

The engine reads both fields here because it needs `received` to test the condition. All 60 samples in the quickstart qualify. Change the threshold to 13 and none qualify.

Field filters run after duplicate timestamps are merged and before aggregation. All conditions must match, and null values fail the comparison. An aggregate with a field filter reads individual values because a whole block’s sum includes rows the filter may exclude.

### Moving averages

You can add a moving average as a new column.

| Window | Column | Calculation |
|---|---|---|
| `Window::Sma { field, window }` | `sma(field)` | time-weighted mean over the preceding `window` |
| `Window::Ema { field, tau }` | `ema(field)` | exponential moving average with time constant `tau` |

Both windows use the time between points, so they work with irregular intervals.

## Calculate aggregates

Use `aggregate` for one result over the full range. Use `bucket` for one result per time bucket. Buckets start at multiples of the width from the Unix epoch.

```rust
let minute = Duration::from_secs(60);
let q = Query::table("inference")
    .filter_tag("model", "llama")
    .time(start..end)
    .bucket(minute, [
        Agg::sum("received"),
        Agg::sum("completed"),
    ]);
let mut rows = db.query(&q)?;
```

For 14:06, `sum(received)` returns 720 and `sum(completed)` returns 600. Using `count(received)` would give 60, the number of samples.

| Aggregate | Result |
|---|---|
| `Agg::count` | number of non-null values |
| `Agg::sum`, `Agg::avg` | sum and mean |
| `Agg::min`, `Agg::max` | smallest and largest value |
| `Agg::first`, `Agg::last` | first and last value in time |
| `Agg::time_weighted_avg` | mean weighted by how long each value applies |
| `Agg::m4` | first, last, minimum and maximum, with their timestamps (8 columns) |

`count` includes NaN values. `sum`, `avg`, `min` and `max` ignore them. An aggregate with no values is null.

The column of an aggregate has the name `function(field)`, for example `sum(received)`.

### Group results

If each worker has its own tag, the default query returns a batch per worker. To total all workers for the selected model, add `.group_by(GroupBy::All)` after `bucket`.

| Grouping | Result |
|---|---|
| `GroupBy::Series` (default) | one group for each series |
| `GroupBy::Tags(keys)` | one group for each combination of the values of these tags |
| `GroupBy::All` | one group for all series |

`time_weighted_avg` is available only with `GroupBy::Series`.

### Fill empty buckets

A missing minute can mean the worker stopped reporting. Use `.fill(Fill::Null)` after `bucket` to distinguish missing data from a reported count of zero.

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

Use `batch.column("sum(received)")` to get a column by name. Each column maps directly to an Apache Arrow array.

## Track the request backlog

The [server example](/docs/server/#inference-example) loads all 1,260 samples and runs the same two sums in SQL. The file uses Unix seconds. The Rust quickstart uses milliseconds.

Start with zero outstanding requests. For each minute, add the number of requests received and subtract the number completed. This assumes no requests are dropped or cancelled.

- At **14:06 UTC**, arrivals first exceed completions by 120 requests.
- At **14:13**, the service receives 620 requests and completes 620. The backlog holds steady at 1,660 requests.
- At **14:14**, the service finishes 610 requests while 450 arrive. The backlog shrinks by 160.
- By **14:20**, the service has caught up. Total arrivals and completions now match.

## Concurrency

Many queries can run at the same time. Each query sees a consistent state of the database. A commit waits for running queries to finish.
