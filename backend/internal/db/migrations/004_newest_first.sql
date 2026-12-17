-- Days now list their newest task first: new tasks get a sort_order below the day's
-- lowest. Flip the existing order so tasks added so far follow the same rule.
UPDATE tasks SET sort_order = -sort_order;
