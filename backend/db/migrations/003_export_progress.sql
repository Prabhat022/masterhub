-- Export progress: row_count is set when the job starts, rows_written grows while it runs.
ALTER TABLE export_jobs
  ADD COLUMN rows_written INT NOT NULL DEFAULT 0 AFTER row_count;
