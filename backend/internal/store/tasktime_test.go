package store

import (
	"context"
	"testing"
)

func TestTaskTimeAndEstimate(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	day := "2026-12-21"
	at, est := "09:30", 45

	task, err := s.CreateTask(ctx, NewTask{Title: "Toplantı", PlanDate: &day, PlanTime: &at, Estimate: &est})
	if err != nil {
		t.Fatal(err)
	}
	if task.PlanTime == nil || *task.PlanTime != at || task.Estimate == nil || *task.Estimate != est {
		t.Fatalf("got time %v estimate %v", task.PlanTime, task.Estimate)
	}

	for _, bad := range []string{"24:00", "9:30", "09:60", "0930"} {
		v := bad
		if _, err := s.UpdateTask(ctx, task.ID, TaskPatch{SetPlanTime: true, PlanTime: &v}); err == nil {
			t.Errorf("time %q accepted", bad)
		}
	}
	for _, bad := range []int{-5, MaxEstimate + 1} {
		v := bad
		if _, err := s.UpdateTask(ctx, task.ID, TaskPatch{SetEstimate: true, Estimate: &v}); err == nil {
			t.Errorf("estimate %d accepted", bad)
		}
	}

	// Other changes keep them; null and "" / 0 clear them.
	title := "Ekip toplantısı"
	if task, err = s.UpdateTask(ctx, task.ID, TaskPatch{Title: &title}); err != nil || task.PlanTime == nil {
		t.Fatalf("rename lost time: %v %v", task.PlanTime, err)
	}
	empty, zero := "", 0
	task, err = s.UpdateTask(ctx, task.ID, TaskPatch{SetPlanTime: true, PlanTime: &empty, SetEstimate: true, Estimate: &zero})
	if err != nil || task.PlanTime != nil || task.Estimate != nil {
		t.Fatalf("clear: %v %v %v", task.PlanTime, task.Estimate, err)
	}
}

func TestUndatedFilter(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	day := "2026-12-21"
	if _, err := s.CreateTask(ctx, NewTask{Title: "Günlü", PlanDate: &day}); err != nil {
		t.Fatal(err)
	}
	for _, title := range []string{"Sonra 1", "Sonra 2"} {
		if _, err := s.CreateTask(ctx, NewTask{Title: title}); err != nil {
			t.Fatal(err)
		}
	}
	list, err := s.ListTasks(ctx, TaskFilter{Undated: true})
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 2 || list[0].Title != "Sonra 2" {
		t.Fatalf("undated = %v", titles(list))
	}
}

func TestRepeatKeepsTime(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	day, at, est := "2026-12-21", "08:00", 30
	task, err := s.CreateTask(ctx, NewTask{Title: "Spor", PlanDate: &day, PlanTime: &at, Estimate: &est})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.SetRepeat(ctx, task.ID, RepeatDaily); err != nil {
		t.Fatal(err)
	}
	if err := s.GenerateRecurring(ctx, day, "2026-12-23"); err != nil {
		t.Fatal(err)
	}
	next := "2026-12-22"
	list, err := s.ListTasks(ctx, TaskFilter{Date: &next})
	if err != nil || len(list) != 1 {
		t.Fatalf("occurrences on %s: %v %v", next, len(list), err)
	}
	if list[0].PlanTime == nil || *list[0].PlanTime != at || list[0].Estimate == nil || *list[0].Estimate != est {
		t.Fatalf("occurrence time %v estimate %v", list[0].PlanTime, list[0].Estimate)
	}
}
