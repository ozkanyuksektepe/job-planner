package store

import (
	"context"
	"testing"
)

func TestWeeklyReview(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	mon, wed, next := "2026-12-14", "2026-12-16", "2026-12-22"
	est := 60
	p, _ := s.CreateProject(ctx, "P", "", "#6366f1", nil)
	done, _ := s.CreateTask(ctx, NewTask{Title: "bitti", PlanDate: &mon, Estimate: &est, ProjectID: &p.ID})
	open, _ := s.CreateTask(ctx, NewTask{Title: "kaldı", PlanDate: &wed, Estimate: &est})
	_, _ = s.CreateTask(ctx, NewTask{Title: "sonraki hafta", PlanDate: &next})
	cancelled := StatusCancelled
	c, _ := s.CreateTask(ctx, NewTask{Title: "iptal", PlanDate: &wed, Estimate: &est})
	if _, err := s.UpdateTask(ctx, c.ID, TaskPatch{Status: &cancelled}); err != nil {
		t.Fatal(err)
	}
	st := StatusDone
	if _, err := s.UpdateTask(ctx, done.ID, TaskPatch{Status: &st}); err != nil {
		t.Fatal(err)
	}
	// Completion is stamped now; put it inside the reviewed week.
	if _, err := s.db.Exec(`UPDATE tasks SET completed_at = '2026-12-15T12:00:00Z' WHERE id = ?`, done.ID); err != nil {
		t.Fatal(err)
	}
	// Postpone the open one twice (and bring it back).
	for _, d := range []string{"2026-12-17", "2026-12-18", wed} {
		d := d
		if _, err := s.UpdateTask(ctx, open.ID, TaskPatch{SetPlanDate: true, PlanDate: &d}); err != nil {
			t.Fatal(err)
		}
	}

	r, err := s.WeeklyReview(ctx, mon, "2026-12-20")
	if err != nil {
		t.Fatal(err)
	}
	if len(r.Completed) != 1 || r.Completed[0].ID != done.ID {
		t.Fatalf("completed: %+v", r.Completed)
	}
	if len(r.Open) != 1 || r.Open[0].ID != open.ID {
		t.Fatalf("open: %+v", r.Open)
	}
	if len(r.Postponed) != 1 || r.Postponed[0].PostponeCount != 2 {
		t.Fatalf("postponed: %+v", r.Postponed)
	}
	if r.PlannedCount != 2 || r.PlannedDone != 1 || r.PlannedMinutes != 120 || r.DoneMinutes != 60 {
		t.Fatalf("planned: %d %d %d %d", r.PlannedCount, r.PlannedDone, r.PlannedMinutes, r.DoneMinutes)
	}
	if len(r.Projects) != 1 || r.Projects[0].ProjectID != p.ID || r.Projects[0].Done != 1 {
		t.Fatalf("projects: %+v", r.Projects)
	}
	if _, err := s.WeeklyReview(ctx, "2026-12-20", mon); err == nil {
		t.Fatal("reversed range accepted")
	}
}
