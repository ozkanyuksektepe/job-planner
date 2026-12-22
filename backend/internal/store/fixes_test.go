package store

import (
	"context"
	"sync"
	"testing"
)

func ref[T any](v T) *T { return &v }

// Two changes to different fields arriving together must both survive.
func TestConcurrentUpdatesKeepBoth(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	together := func(fns ...func() error) {
		t.Helper()
		var wg sync.WaitGroup
		errs := make([]error, len(fns))
		for i, fn := range fns {
			wg.Add(1)
			go func() { defer wg.Done(); errs[i] = fn() }()
		}
		wg.Wait()
		for _, err := range errs {
			if err != nil {
				t.Fatal(err)
			}
		}
	}
	for range 50 {
		task, err := s.CreateTask(ctx, NewTask{Title: "eski"})
		if err != nil {
			t.Fatal(err)
		}
		sub, err := s.CreateSubtask(ctx, task.ID, "eski")
		if err != nil {
			t.Fatal(err)
		}
		p, err := s.CreateProject(ctx, "eski", "", "", nil)
		if err != nil {
			t.Fatal(err)
		}
		together(
			func() error { _, err := s.UpdateTask(ctx, task.ID, TaskPatch{Title: ref("yeni")}); return err },
			func() error { _, err := s.UpdateTask(ctx, task.ID, TaskPatch{Status: ref(StatusDone)}); return err },
			func() error { _, err := s.UpdateSubtask(ctx, sub.ID, SubtaskPatch{Title: ref("yeni")}); return err },
			func() error { _, err := s.UpdateSubtask(ctx, sub.ID, SubtaskPatch{Done: ref(true)}); return err },
			func() error { _, err := s.UpdateProject(ctx, p.ID, ProjectPatch{Name: ref("yeni")}); return err },
			func() error { _, err := s.UpdateProject(ctx, p.ID, ProjectPatch{Archived: ref(true)}); return err },
		)
		if got, _ := s.GetTask(ctx, task.ID); got.Title != "yeni" || got.Status != StatusDone {
			t.Fatalf("task lost a change: %q %s", got.Title, got.Status)
		}
		if got, _ := s.ListSubtasks(ctx, task.ID); got[0].Title != "yeni" || !got[0].Done {
			t.Fatalf("subtask lost a change: %+v", got[0])
		}
		if got, _ := s.GetProject(ctx, p.ID); got.Name != "yeni" || !got.Archived {
			t.Fatalf("project lost a change: %+v", got)
		}
	}
}

func TestRuleChangeKeepsStartedAndTrashesEdited(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	src := repeating(t, s, "2026-12-14", RepeatDaily)
	if err := s.GenerateRecurring(ctx, "2026-12-14", "2026-12-18"); err != nil {
		t.Fatal(err)
	}
	on := func(day string) Task {
		t.Helper()
		l, err := s.ListTasks(ctx, TaskFilter{Date: &day})
		if err != nil || len(l) != 1 {
			t.Fatalf("%s: %d tasks, %v", day, len(l), err)
		}
		return l[0]
	}
	started, noted, listed := on("2026-12-15"), on("2026-12-16"), on("2026-12-17")
	if _, err := s.UpdateTask(ctx, started.ID, TaskPatch{Status: ref(StatusInProgress)}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.UpdateTask(ctx, noted.ID, TaskPatch{Description: ref("önemli")}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateSubtask(ctx, listed.ID, "adım"); err != nil {
		t.Fatal(err)
	}

	if _, err := s.SetRepeat(ctx, src.ID, RepeatWeekdays); err != nil {
		t.Fatal(err)
	}
	if err := s.GenerateRecurring(ctx, "2026-12-14", "2026-12-18"); err != nil {
		t.Fatal(err)
	}
	if got := on("2026-12-15"); got.ID != started.ID { // on() also checks there is only one
		t.Fatalf("started occurrence replaced: %+v", got)
	}
	trash, err := s.ListTrash(ctx)
	if err != nil {
		t.Fatal(err)
	}
	ids := map[int64]int64{}
	for _, it := range trash {
		ids[it.Task.ID] = it.ID
	}
	// The untouched one of the 18th is not worth keeping.
	if len(ids) != 2 || ids[noted.ID] == 0 || ids[listed.ID] == 0 {
		t.Fatalf("trash: %+v", trash)
	}
	if got, err := s.RestoreTrash(ctx, ids[noted.ID]); err != nil || got.Task.Description != "önemli" {
		t.Fatalf("restore: %+v %v", got, err)
	}
}

func TestReviewCountsTasksPutOff(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	mon, sun, next := "2026-12-14", "2026-12-20", "2026-12-21"
	var ids []int64
	for range 4 {
		task, err := s.CreateTask(ctx, NewTask{Title: "iş", PlanDate: &mon, Estimate: ref(30)})
		if err != nil {
			t.Fatal(err)
		}
		ids = append(ids, task.ID)
	}
	check := func(what string, planned, done int) {
		t.Helper()
		r, err := s.WeeklyReview(ctx, mon, sun)
		if err != nil {
			t.Fatal(err)
		}
		if r.PlannedCount != planned || r.PlannedDone != done || r.PlannedMinutes != 30*planned || r.DoneMinutes != 30*done {
			t.Fatalf("%s: %d/%d, %d/%d min", what, r.PlannedDone, r.PlannedCount, r.DoneMinutes, r.PlannedMinutes)
		}
	}
	update := func(id int64, p TaskPatch) {
		t.Helper()
		if _, err := s.UpdateTask(ctx, id, p); err != nil {
			t.Fatal(err)
		}
	}
	// Moves and completions are stamped now; put them on a chosen day.
	stamp := func(id int64, at string) {
		t.Helper()
		if _, err := s.db.Exec(`UPDATE postponements SET moved_at = ? WHERE task_id = ?`, at, id); err != nil {
			t.Fatal(err)
		}
		if _, err := s.db.Exec(`UPDATE tasks SET completed_at = ? WHERE id = ? AND status = 'done'`, at, id); err != nil {
			t.Fatal(err)
		}
	}
	update(ids[0], TaskPatch{Status: ref(StatusDone)})
	stamp(ids[0], "2026-12-15T12:00:00Z")
	check("before", 4, 1)

	update(ids[1], TaskPatch{SetPlanDate: true, PlanDate: &next})
	stamp(ids[1], "2026-12-21T12:00:00Z")
	update(ids[2], TaskPatch{SetPlanDate: true}) // to "later"
	stamp(ids[2], "2026-12-16T12:00:00Z")
	check("put off", 4, 1)

	// Done after the week: still not done as planned. Done within it after all: done.
	update(ids[1], TaskPatch{Status: ref(StatusDone)})
	stamp(ids[1], "2026-12-22T12:00:00Z")
	check("done late", 4, 1)
	update(ids[2], TaskPatch{Status: ref(StatusDone)})
	stamp(ids[2], "2026-12-17T12:00:00Z")
	check("done in the week", 4, 2)

	// Rearranged before the week began: never part of its plan.
	update(ids[3], TaskPatch{SetPlanDate: true, PlanDate: &next})
	stamp(ids[3], "2026-12-10T12:00:00Z")
	check("moved before the week", 3, 2)

	// An undone move leaves nothing behind.
	update(ids[3], TaskPatch{SetPlanDate: true, PlanDate: &mon, PostponeCount: ref(0)})
	var n int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM postponements WHERE task_id = ?`, ids[3]).Scan(&n); err != nil || n != 0 {
		t.Fatalf("undone move kept: %d %v", n, err)
	}
	check("undone", 4, 2)
}
