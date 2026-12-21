-- A task's time of day (local HH:MM) and estimated duration in minutes, both optional.
-- Repeating series keep them in their template, so occurrences get them too.
ALTER TABLE tasks ADD COLUMN plan_time TEXT;
ALTER TABLE tasks ADD COLUMN estimate_minutes INTEGER;
ALTER TABLE recurrences ADD COLUMN plan_time TEXT;
ALTER TABLE recurrences ADD COLUMN estimate_minutes INTEGER;
