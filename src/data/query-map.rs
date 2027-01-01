let q = Query::table("inference")
    .filter_tag("model", "llama")
    .time(start..end)
    .fields(["completed"]);
let lengths: Vec<usize> = db.query_map(
    &q,
    &|| false,
    &|batch| batch.ts.len(),
)?;
assert_eq!(lengths.iter().sum::<usize>(), 60);
