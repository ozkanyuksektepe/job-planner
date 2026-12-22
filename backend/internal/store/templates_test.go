package store

import (
	"context"
	"testing"
)

func TestTemplates(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	p, _ := s.CreateProject(ctx, "Muhasebe", "", "#6366f1", nil)
	est := 30

	tpl, err := s.CreateTemplate(ctx, TemplateInput{Name: "Fatura", Title: "Fatura kes", ProjectID: &p.ID,
		Priority: 2, Estimate: &est, Subtasks: []string{"Tutarı kontrol et", " ", "PDF gönder"}})
	if err != nil {
		t.Fatal(err)
	}
	if len(tpl.Subtasks) != 2 {
		t.Fatalf("blank subtask kept: %v", tpl.Subtasks)
	}
	if _, err := s.CreateTemplate(ctx, TemplateInput{Title: ""}); err == nil {
		t.Fatal("template without title accepted")
	}

	// Applied: the template's fields, the given day, overrides, and the checklist.
	day, at, title := "2026-12-22", "10:00", "Fatura kes: ACME"
	task, err := s.ApplyTemplate(ctx, tpl.ID, ApplyInput{PlanDate: &day, Title: &title, PlanTime: &at})
	if err != nil {
		t.Fatal(err)
	}
	if task.Title != title || *task.PlanDate != day || *task.ProjectID != p.ID || task.Priority != 2 ||
		*task.Estimate != 30 || *task.PlanTime != at || task.SubtasksTotal != 2 || task.Status != StatusDraft {
		t.Fatalf("applied: %+v", task)
	}
	// Undated: no time.
	undated, err := s.ApplyTemplate(ctx, tpl.ID, ApplyInput{PlanTime: &at})
	if err != nil || undated.PlanDate != nil || undated.PlanTime != nil {
		t.Fatalf("undated: %+v %v", undated, err)
	}

	// From a task, then edited, listed and deleted.
	from, err := s.TemplateFromTask(ctx, task.ID, "")
	if err != nil || from.Name != title || len(from.Subtasks) != 2 {
		t.Fatalf("from task: %+v %v", from, err)
	}
	upd, err := s.UpdateTemplate(ctx, from.ID, TemplateInput{Name: "ACME", Title: "ACME faturası"})
	if err != nil || upd.Name != "ACME" || len(upd.Subtasks) != 0 || upd.ProjectID != nil {
		t.Fatalf("update: %+v %v", upd, err)
	}
	list, _ := s.ListTemplates(ctx)
	if len(list) != 2 || list[0].Name != "ACME" {
		t.Fatalf("list: %+v", list)
	}
	if _, err := s.DeleteTemplate(ctx, upd.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.ApplyTemplate(ctx, upd.ID, ApplyInput{}); err != ErrNotFound {
		t.Fatalf("apply deleted: %v", err)
	}
	// A deleted project leaves the template without one.
	if _, err := s.DeleteProject(ctx, p.ID); err != nil {
		t.Fatal(err)
	}
	if got, _ := s.GetTemplate(ctx, tpl.ID); got.ProjectID != nil {
		t.Fatalf("project kept: %v", *got.ProjectID)
	}
}
