-- Every time an open task was put off: the day it left and the day it went to (NULL = no date).
-- The weekly review counts such tasks in the plan of the week they were moved out of.
-- No foreign key: a task in the trash keeps its history and has it again when restored.
CREATE TABLE postponements (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id   INTEGER NOT NULL,
    from_date TEXT    NOT NULL,
    to_date   TEXT,
    moved_at  TEXT    NOT NULL
);
CREATE INDEX idx_postponements_task_id ON postponements(task_id);
CREATE INDEX idx_postponements_from_date ON postponements(from_date);
