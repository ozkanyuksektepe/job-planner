-- Optional delivery date of a project (local YYYY-MM-DD), NULL when it has none.
ALTER TABLE projects ADD COLUMN due_date TEXT;
