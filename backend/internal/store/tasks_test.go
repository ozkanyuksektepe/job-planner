package store

import (
	"context"
	"path/filepath"
	"testing"

	"jobplanner/internal/db"
)

func newTestStore(t *testing.T) *Store {
	t.Helper()
	conn, err := db.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { conn.Close() })
	return New(conn)
}

func titles(ts []Task) []string {
	out := make([]string, len(ts))
	for i, t := range ts {
		out[i] = t.Title
	}
	return out
}

func TestDayListsNewestFirst(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	day, other := "2026-12-16", "2026-12-17"

	for _, title := range []string{"A", "B", "C"} {
		if _, err := s.CreateTask(ctx, NewTask{Title: title, PlanDate: &day}); err != nil {
			t.Fatal(err)
		}
	}
	moved, err := s.CreateTask(ctx, NewTask{Title: "M", PlanDate: &other})
	if err != nil {
		t.Fatal(err)
	}

	list, err := s.ListTasks(ctx, TaskFilter{Date: &day})
	if err != nil {
		t.Fatal(err)
	}
	if got, want := titles(list), []string{"C", "B", "A"}; !equal(got, want) {
		t.Fatalf("new tasks: got %v, want %v", got, want)
	}

	// A task moved to the day also goes to the top.
	if _, err := s.UpdateTask(ctx, moved.ID, TaskPatch{SetPlanDate: true, PlanDate: &day}); err != nil {
		t.Fatal(err)
	}
	list, _ = s.ListTasks(ctx, TaskFilter{Date: &day})
	if got, want := titles(list), []string{"M", "C", "B", "A"}; !equal(got, want) {
		t.Fatalf("after move: got %v, want %v", got, want)
	}

	// A manual order is kept, and a later task still lands on top of it.
	ids := []int64{list[3].ID, list[2].ID, list[1].ID, list[0].ID} // A B C M
	if err := s.ReorderTasks(ctx, day, ids); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateTask(ctx, NewTask{Title: "N", PlanDate: &day}); err != nil {
		t.Fatal(err)
	}
	list, _ = s.ListTasks(ctx, TaskFilter{Date: &day})
	if got, want := titles(list), []string{"N", "A", "B", "C", "M"}; !equal(got, want) {
		t.Fatalf("after reorder: got %v, want %v", got, want)
	}
}

func equal(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func TestListTasksDateRange(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	for _, d := range []string{"2026-11-30", "2026-12-01", "2026-12-31", "2027-01-01"} {
		d := d
		if _, err := s.CreateTask(ctx, NewTask{Title: d, PlanDate: &d}); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := s.CreateTask(ctx, NewTask{Title: "undated"}); err != nil {
		t.Fatal(err)
	}

	from, to := "2026-12-01", "2026-12-31"
	list, err := s.ListTasks(ctx, TaskFilter{From: &from, To: &to})
	if err != nil {
		t.Fatal(err)
	}
	if got, want := titles(list), []string{"2026-12-01", "2026-12-31"}; !equal(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}

	if _, err := s.ListTasks(ctx, TaskFilter{From: &from}); err == nil {
		t.Fatal("from without to: want error")
	}
	if _, err := s.ListTasks(ctx, TaskFilter{From: &to, To: &from}); err == nil {
		t.Fatal("to before from: want error")
	}
}

func TestListTasksOverdue(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	mk := func(title, date, status string) {
		t.Helper()
		if _, err := s.CreateTask(ctx, NewTask{Title: title, PlanDate: &date, Status: status}); err != nil {
			t.Fatal(err)
		}
	}
	mk("old open", "2026-12-10", "approved")
	mk("old draft", "2026-12-11", "")
	mk("old done", "2026-12-12", "done")
	mk("old cancelled", "2026-12-12", "cancelled")
	mk("today", "2026-12-17", "approved")

	today := "2026-12-17"
	list, err := s.ListTasks(ctx, TaskFilter{OverdueOn: &today})
	if err != nil {
		t.Fatal(err)
	}
	if got, want := titles(list), []string{"old open", "old draft"}; !equal(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}
