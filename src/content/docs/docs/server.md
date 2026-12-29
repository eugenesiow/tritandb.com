---
title: Server
description: Run TritanDB as a server and use it over HTTP with standard protocols.
---

:::note[Not yet released]
The server is part of release v0.2. Until then, use TritanDB as a library.
:::

The server runs the same engine as the library. It adds an HTTP API for data ingestion and queries. It is one static binary.

## Write data

| Protocol | Use it with |
|---|---|
| InfluxDB line protocol | Telegraf, InfluxDB clients and agents |
| Prometheus remote write 1.0 and 2.0 | Prometheus, Grafana Agent and other Prometheus-compatible collectors |

When the ingestion queue is full, the server returns HTTP 429. Clients then wait and send again.

## Query data

| Endpoint | Query language | Formats |
|---|---|---|
| `/api/v1/query`, `/api/v1/query_range` | PromQL | Prometheus JSON |
| `/api/v1/series`, `/api/v1/labels` | series and label lookup | Prometheus JSON |
| `/api/v1/sql` | SQL for time series | JSON, JSON Lines, CSV, Apache Arrow |

Grafana can use the server as a Prometheus data source.

The SQL endpoint supports `SELECT`, `WHERE` on time and tags, `GROUP BY time_bucket`, aggregates and fill.

Results stream in batches of approximately 1 MB. If the client disconnects, the server stops the query.

## Monitor

The server shows its own metrics at `/metrics`, in Prometheus format.
