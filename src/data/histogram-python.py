import json
import pyarrow as pa
import tritan


def histogram(n):
    return {"count": 4 * n, "sum": 10.0 * n, "scale": 0,
            "positive": {"offset": 0, "counts": [n, 2 * n, n]}}


with tritan.connect("python-histogram-data/") as db:
    db.create_table("rpc", {"value": "histogram"})
    with db.writer() as writer:
        writer.append("rpc", {"job": "inference"},
                      time="2026-01-01T14:06:10Z", fields={"value": histogram(1)})
        writer.append("rpc", {"job": "inference"},
                      time="2026-01-01T14:06:20Z",
                      fields={"value": json.dumps(histogram(2))})

    samples = pa.table({
        "time": pa.array([1_767_276_390_000], type=pa.int64()),
        "job": ["inference"],
        "value": [json.dumps(histogram(3))],
    })
    db.write("rpc", samples, tags=["job"])
    q = tritan.Query("rpc").aggregate(
        tritan.histogram_count("value"), tritan.histogram_avg("value"))
    print(db.query(q).fetchall())

    db.create_table("rpc_copy", {"value": "histogram"})
    table = db.query(tritan.Query("rpc").fields("value")).to_arrow()
    db.write("rpc_copy", table, tags=["job"])
    print(db.sql("SELECT histogram_count(value) FROM rpc_copy").fetchall())
