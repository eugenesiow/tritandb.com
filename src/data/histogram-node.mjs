import { open, Query, histogramCount, histogramAvg } from "tritandb";

const histogram = (n) => ({
  count: 4 * n, sum: 10 * n, scale: 0,
  positive: { offset: 0, counts: [n, 2 * n, n] },
});

const db = await open("node-histogram-data/");
try {
  await db.createTable("rpc", { value: "histogram" });
  await db.transaction((writer) => {
    writer.append("rpc", { job: "inference" }, "2026-01-01T14:06:10Z",
      { value: histogram(1) });
    writer.append("rpc", { job: "inference" }, "2026-01-01T14:06:20Z",
      { value: JSON.stringify(histogram(2)) });
  });
  await db.write("rpc", {
    time: [1_767_276_390_000], job: ["inference"], value: [histogram(3)],
  }, { tags: ["job"] });
  const q = Query.table("rpc").aggregate(histogramCount("value"), histogramAvg("value"));
  console.log((await db.query(q)).getRows());

  await db.createTable("rpc_copy", { value: "histogram" });
  const ipc = (await db.query(Query.table("rpc").fields("value"))).toArrowIPC();
  await db.write("rpc_copy", ipc, { tags: ["job"] });
  console.log((await db.sql("SELECT histogram_count(value) FROM rpc_copy")).getRows());
} finally {
  await db.close();
}
