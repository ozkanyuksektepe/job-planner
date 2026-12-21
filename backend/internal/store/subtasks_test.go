package store

import (
	"context"
	"testing"
)

func TestSubtasks(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	day := "2026-12-21"
	task, err := s.CreateTask(ctx, NewTask{Title: "Sunum", PlanDate: &day})
	if err != nil {
		t.Fatal(err)
	}

	var ids []int64
	for _, title := range []string{"Slaytlar", "  Prova ", "Gönder"} {
		st, err := s.CreateSubtask(ctx, task.ID, title)
		if err != nil {
			t.Fatal(err)
		}
		ids = append(ids, st.ID)
	}
	if _, err := s.CreateSubtask(ctx, task.ID, "   "); err == nil {
		t.Fatal("empty title accepted")
	}
	if _, err := s.CreateSubtask(ctx, 999, "X"); err != ErrNotFound {
		t.Fatalf("missing task: %v", err)
	}

	done := true
	if _, err := s.UpdateSubtask(ctx, ids[0], SubtaskPatch{Done: &done}); err != nil {
		t.Fatal(err)
	}
	renamed := "Prova yap"
	if st, err := s.UpdateSubtask(ctx, ids[1], SubtaskPatch{Title: &renamed}); err != nil || st.Title != renamed || st.Done {
		t.Fatalf("rename: %+v %v", st, err)
	}

	list, err := s.ListSubtasks(ctx, task.ID)
	if err != nil {
		t.Fatal(err)
	}
	var got []string
	for _, st := range list {
		got = append(got, st.Title)
	}
	if !equal(got, []string{"Slaytlar", "Prova yap", "Gönder"}) || !list[0].Done {
		t.Fatalf("list: %+v", list)
	}

	// The task carries its checklist progress.
	task, _ = s.GetTask(ctx, task.ID)
	if task.SubtasksDone != 1 || task.SubtasksTotal != 3 {
		t.Fatalf("progress: %d/%d", task.SubtasksDone, task.SubtasksTotal)
	}

	if err := s.DeleteSubtask(ctx, ids[2]); err != nil {
		t.Fatal(err)
	}
	if err := s.DeleteSubtask(ctx, ids[2]); err != ErrNotFound {
		t.Fatalf("second delete: %v", err)
	}

	// Deleting the task takes its checklist with it.
	if err := s.DeleteTask(ctx, task.ID); err != nil {
		t.Fatal(err)
	}
	if all, _ := s.AllSubtasks(ctx); len(all) != 0 {
		t.Fatalf("left behind: %+v", all)
	}
}
