use std::time::Duration;
use tritan::{Agg, ColumnType, Db, Options, Query, Value};

fn main() -> tritan::Result<()> {
    let db = Db::open("data/", Options::default())?;
    if db.table("inference")?.is_none() {
        db.create_table("inference", &[
            ("received", ColumnType::I64),
            ("completed", ColumnType::I64),
        ])?;
    }

    let start = 1_767_276_360_000; // 2026-01-01 14:06 UTC, in milliseconds
    let end = start + 60_000;
    let tags = [("model", "llama")];
    let mut writer = db.writer();
    for ts in (start..end).step_by(1_000) {
        let counts = [Value::I64(12), Value::I64(10)];
        writer.append("inference", &tags, ts, &counts)?;
    }
    writer.commit()?;

    let minute = Duration::from_secs(60);
    let q = Query::table("inference")
        .filter_tag("model", "llama")
        .time(start..end)
        .bucket(minute, [
            Agg::sum("received"),
            Agg::sum("completed"),
        ]);
    let mut rows = db.query(&q)?;
    while let Some(batch) = rows.next_batch()? {
        for (name, column) in batch.names.iter().zip(&batch.columns) {
            if let Some(Value::I64(total)) = column.get(0) {
                println!("{name} = {total}");
            }
        }
    }
    db.close()
}
