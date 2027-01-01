import { open, Query, histogramCount, histogramAvg, histogramQuantile } from "tritandb";

const db = await open("otlp-data/");
try {
  const q = Query.table("rpc_duration_seconds")
    .where({ job: "inference" })
    .time("2026-01-01T14:06:00Z", "2026-01-01T14:07:00Z")
    .aggregate(histogramCount("value"), histogramAvg("value"), histogramQuantile(0.5, "value"));
  console.log((await db.query(q)).getRows());
} finally {
  await db.close();
}
