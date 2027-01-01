import tritan

with tritan.connect("otlp-data/") as db:
    q = (tritan.Query("rpc_duration_seconds")
         .where(job="inference")
         .time("2026-01-01T14:06:00Z", "2026-01-01T14:07:00Z")
         .aggregate(tritan.histogram_count("value"),
                    tritan.histogram_avg("value"),
                    tritan.histogram_quantile(0.5, "value")))
    print(db.query(q).fetchall())
