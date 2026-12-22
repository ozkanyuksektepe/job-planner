package store

import (
	"context"
	"errors"
	"reflect"
	"strings"
	"testing"
)

func TestTrashProject(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	day := "2026-12-21"
	p, err := s.CreateProject(ctx, "Site", "açıklama", "#ff0000", ref("2027-01-15"))
	must(err)
	other, err := s.CreateProject(ctx, "Diğer", "", "", nil)
	must(err)
	topic, err := s.CreateTopic(ctx, p.ID, "Toplantılar")
	must(err)
	kept, err := s.CreateTask(ctx, NewTask{Title: "kalan", PlanDate: &day, ProjectID: &p.ID})
	must(err)
	kept, err = s.SetRepeat(ctx, kept.ID, RepeatWeekly)
	must(err)
	moved, err := s.CreateTask(ctx, NewTask{Title: "taşınan", ProjectID: &p.ID})
	must(err)
	gone, err := s.CreateTask(ctx, NewTask{Title: "silinen", ProjectID: &p.ID})
	must(err)
	memo, err := s.CreateMemo(ctx, day, &p.ID, &topic.ID, "not")
	must(err)
	tpl, err := s.CreateTemplate(ctx, TemplateInput{Title: "şablon", ProjectID: &p.ID})
	must(err)

	trashID, err := s.DeleteProject(ctx, p.ID)
	must(err)
	if _, err := s.DeleteProject(ctx, p.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("second delete: %v", err)
	}
	// Meanwhile one task gets another project and one is deleted for good.
	_, err = s.UpdateTask(ctx, moved.ID, TaskPatch{SetProjectID: true, ProjectID: &other.ID})
	must(err)
	must(s.DeleteTask(ctx, gone.ID))

	it, err := s.RestoreTrash(ctx, trashID)
	must(err)
	if it.Kind != TrashProject || it.Project.ID != p.ID || it.Project.Stats.Total != 1 {
		t.Fatalf("restored: %+v", it.Project)
	}
	back, err := s.GetProject(ctx, p.ID)
	must(err)
	if back.Name != p.Name || back.Description != p.Description || back.Color != p.Color || *back.DueDate != *p.DueDate {
		t.Fatalf("project: %+v", back)
	}
	if got, _ := s.GetTask(ctx, kept.ID); got.ProjectID == nil || *got.ProjectID != p.ID {
		t.Fatal("task not joined to its project again")
	}
	if got, _ := s.GetTask(ctx, moved.ID); *got.ProjectID != other.ID {
		t.Fatal("task taken from the project it was moved to")
	}
	if got, _ := getMemo(ctx, s.db, memo.ID); got.ProjectID == nil || got.TopicID == nil || *got.TopicID != topic.ID {
		t.Fatalf("note: %+v", got)
	}
	if got, _ := s.GetTemplate(ctx, tpl.ID); got.ProjectID == nil {
		t.Fatal("template not joined again")
	}
	if rs, _ := s.ListRecurrences(ctx); len(rs) != 1 || rs[0].ProjectID == nil {
		t.Fatalf("series: %+v", rs)
	}
	// The deleted task still knows its project.
	items, err := s.ListTrash(ctx)
	must(err)
	if len(items) != 1 {
		t.Fatalf("trash: %+v", items)
	}
	if got, err := s.RestoreTrash(ctx, items[0].ID); err != nil || got.Task.ProjectID == nil {
		t.Fatalf("task: %+v %v", got, err)
	}
}

func TestTrashMemoAndTemplate(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	p, err := s.CreateProject(ctx, "Site", "", "", nil)
	if err != nil {
		t.Fatal(err)
	}
	topic, err := s.CreateTopic(ctx, p.ID, "Fikirler")
	if err != nil {
		t.Fatal(err)
	}
	memo, err := s.CreateMemo(ctx, "2026-12-21", &p.ID, &topic.ID, "önemli not")
	if err != nil {
		t.Fatal(err)
	}
	tpl, err := s.CreateTemplate(ctx, TemplateInput{Name: "Fatura", Title: "Fatura kes", Description: "d", ProjectID: &p.ID,
		Priority: 2, PlanTime: ref("09:00"), Estimate: ref(30), Subtasks: []string{"a", "b"}, Tags: []string{"mali"}})
	if err != nil {
		t.Fatal(err)
	}

	id, err := s.DeleteMemo(ctx, memo.ID)
	if err != nil {
		t.Fatal(err)
	}
	if res, _ := s.Search(ctx, "önemli"); len(res.Memos) != 0 {
		t.Fatal("deleted note still found")
	}
	if it, err := s.RestoreTrash(ctx, id); err != nil || !reflect.DeepEqual(*it.Memo, memo) {
		t.Fatalf("note: %+v %v", it.Memo, err)
	}
	if id, err = s.DeleteTemplate(ctx, tpl.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.RestoreTrash(ctx, id); err != nil {
		t.Fatal(err)
	}
	if got, err := s.GetTemplate(ctx, tpl.ID); err != nil || !reflect.DeepEqual(got, tpl) {
		t.Fatalf("template: %+v %v", got, err)
	}

	// Topic gone: the note returns to the project without one.
	id, _ = s.DeleteMemo(ctx, memo.ID)
	if err := s.DeleteTopic(ctx, topic.ID); err != nil {
		t.Fatal(err)
	}
	if it, err := s.RestoreTrash(ctx, id); err != nil || it.Memo.TopicID != nil || it.Memo.ProjectID == nil {
		t.Fatalf("without topic: %+v %v", it.Memo, err)
	}
}

func TestTrashDayNote(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	day := "2026-12-21"
	put := func(body string) {
		t.Helper()
		if _, err := s.PutDayNote(ctx, day, body); err != nil {
			t.Fatal(err)
		}
	}
	trash := func(want int) []TrashItem {
		t.Helper()
		items, err := s.ListTrash(ctx)
		if err != nil || len(items) != want {
			t.Fatalf("trash: %+v %v, want %d", items, err, want)
		}
		return items
	}
	put("")
	trash(0) // nothing was there
	put("eski not")
	put("")
	if it := trash(1)[0]; it.Kind != TrashDayNote || it.DayNote.Body != "eski not" {
		t.Fatalf("%+v", it)
	}
	put("eski not") // undone in the text box
	trash(0)

	put(" ")
	if _, err := s.RestoreTrash(ctx, trash(1)[0].ID); err != nil {
		t.Fatal(err)
	}
	if n, _ := s.GetDayNote(ctx, day); n.Body != "eski not" {
		t.Fatalf("restored: %q", n.Body)
	}

	// The day has a new note by now: both are kept.
	put("")
	put("yeni not")
	if _, err := s.RestoreTrash(ctx, trash(1)[0].ID); err != nil {
		t.Fatal(err)
	}
	if n, _ := s.GetDayNote(ctx, day); n.Body != "yeni not\n\neski not" {
		t.Fatalf("merged: %q", n.Body)
	}

	// Too long together: refused, and still in the trash.
	put("")
	put(strings.Repeat("x", maxNoteLength))
	if _, err := s.RestoreTrash(ctx, trash(1)[0].ID); err == nil {
		t.Fatal("restored an oversized note")
	}
	trash(1)
}

// Items deleted before the trash had kinds are tasks.
func TestTrashOldItems(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	if _, err := s.db.Exec(`INSERT INTO trash (task_id, task, deleted_at)
		VALUES (7, '{"id":7,"title":"eski","status":"draft"}', ?)`, nowUTC()); err != nil {
		t.Fatal(err)
	}
	items, err := s.ListTrash(ctx)
	if err != nil || len(items) != 1 || items[0].Task == nil {
		t.Fatalf("%+v %v", items, err)
	}
	if it, err := s.RestoreTrash(ctx, items[0].ID); err != nil || it.Task.Title != "eski" {
		t.Fatalf("%+v %v", it, err)
	}
}
