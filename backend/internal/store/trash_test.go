package store

import (
	"context"
	"testing"
)

func TestPostponeCount(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	d1, d2, d0 := "2026-12-21", "2026-12-22", "2026-12-20"
	task, err := s.CreateTask(ctx, NewTask{Title: "Rapor", PlanDate: &d1})
	if err != nil {
		t.Fatal(err)
	}
	move := func(to *string) Task {
		t.Helper()
		got, err := s.UpdateTask(ctx, task.ID, TaskPatch{SetPlanDate: true, PlanDate: to})
		if err != nil {
			t.Fatal(err)
		}
		return got
	}
	if got := move(&d2); got.PostponeCount != 1 { // later
		t.Fatalf("later: %d", got.PostponeCount)
	}
	if got := move(&d0); got.PostponeCount != 1 { // earlier does not count
		t.Fatalf("earlier: %d", got.PostponeCount)
	}
	if got := move(nil); got.PostponeCount != 2 { // out of its day
		t.Fatalf("undated: %d", got.PostponeCount)
	}
	if got := move(&d1); got.PostponeCount != 2 { // planning an undated task
		t.Fatalf("planned: %d", got.PostponeCount)
	}
	// Undo sets the count back alongside the date.
	n := 1
	got, err := s.UpdateTask(ctx, task.ID, TaskPatch{SetPlanDate: true, PlanDate: &d2, PostponeCount: &n})
	if err != nil || got.PostponeCount != 1 {
		t.Fatalf("explicit: %d %v", got.PostponeCount, err)
	}
	neg := -1
	if _, err := s.UpdateTask(ctx, task.ID, TaskPatch{PostponeCount: &neg}); err == nil {
		t.Fatal("negative count accepted")
	}
	// A finished task moved later is not postponed.
	done := StatusDone
	if _, err := s.UpdateTask(ctx, task.ID, TaskPatch{Status: &done}); err != nil {
		t.Fatal(err)
	}
	d3 := "2026-12-25"
	if got := move(&d3); got.PostponeCount != 1 {
		t.Fatalf("done task counted: %d", got.PostponeCount)
	}
}

func TestTrashRestore(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	day := "2026-12-21"
	p, err := s.CreateProject(ctx, "Proje", "", "#6366f1", nil)
	if err != nil {
		t.Fatal(err)
	}
	task, err := s.CreateTask(ctx, NewTask{Title: "Silinecek", PlanDate: &day, ProjectID: &p.ID})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateSubtask(ctx, task.ID, "Adım"); err != nil {
		t.Fatal(err)
	}

	if err := s.DeleteTask(ctx, task.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.GetTask(ctx, task.ID); err != ErrNotFound {
		t.Fatalf("deleted task still there: %v", err)
	}
	items, err := s.ListTrash(ctx)
	if err != nil || len(items) != 1 || items[0].Task.Title != "Silinecek" {
		t.Fatalf("trash: %+v %v", items, err)
	}

	got, err := s.RestoreTrash(ctx, items[0].ID)
	if err != nil {
		t.Fatal(err)
	}
	if got.Task.ID != task.ID || got.Task.ProjectID == nil || *got.Task.ProjectID != p.ID || got.Task.SubtasksTotal != 1 {
		t.Fatalf("restored: %+v", got)
	}
	if items, _ := s.ListTrash(ctx); len(items) != 0 {
		t.Fatalf("trash not emptied by restore: %d", len(items))
	}

	// The project is gone by the time the task is restored: it comes back without one.
	if err := s.DeleteTask(ctx, task.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.DeleteProject(ctx, p.ID); err != nil {
		t.Fatal(err)
	}
	items, _ = s.ListTrash(ctx)
	if got, err = s.RestoreTrash(ctx, items[1].ID); err != nil || got.Task.ProjectID != nil {
		t.Fatalf("restore without project: %+v %v", got, err)
	}

	// Permanent removal, emptying, and expiry.
	if err := s.DeleteTask(ctx, task.ID); err != nil {
		t.Fatal(err)
	}
	items, _ = s.ListTrash(ctx)
	if err := s.DeleteTrash(ctx, items[0].ID); err != nil {
		t.Fatal(err)
	}
	if err := s.DeleteTrash(ctx, items[0].ID); err != ErrNotFound {
		t.Fatalf("second delete: %v", err)
	}
	other, _ := s.CreateTask(ctx, NewTask{Title: "Eski", PlanDate: &day})
	if err := s.DeleteTask(ctx, other.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.db.Exec(`UPDATE trash SET deleted_at = '2000-01-01T00:00:00Z'`); err != nil {
		t.Fatal(err)
	}
	if items, _ := s.ListTrash(ctx); len(items) != 0 {
		t.Fatalf("expired item listed: %d", len(items))
	}
	another, _ := s.CreateTask(ctx, NewTask{Title: "Bir daha", PlanDate: &day})
	_ = s.DeleteTask(ctx, another.ID)
	if n, err := s.EmptyTrash(ctx); err != nil || n != 1 {
		t.Fatalf("empty: %d %v", n, err)
	}
}
