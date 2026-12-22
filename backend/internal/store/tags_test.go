package store

import (
	"context"
	"testing"
)

func TestNormalizeTag(t *testing.T) {
	for in, want := range map[string]string{
		"@Telefon":     "telefon",
		"#İŞ":          "iş",
		" Ev  işleri ": "ev-işleri",
		"v1.2_beta":    "v1.2_beta",
		"a,b":          "",
		"":             "",
		"@":            "",
		"çok-uzun-bir-etiket-adı-otuz-iki-harfi-aşıyor": "",
	} {
		if got := NormalizeTag(in); got != want {
			t.Errorf("NormalizeTag(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestTags(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	day := "2027-01-04"

	a, err := s.CreateTask(ctx, NewTask{Title: "Ali'yi ara", PlanDate: &day, Tags: []string{"@Telefon", "bekliyor", "telefon"}})
	if err != nil {
		t.Fatal(err)
	}
	if len(a.Tags) != 2 || a.Tags[0] != "bekliyor" || a.Tags[1] != "telefon" {
		t.Fatalf("tags: %v", a.Tags)
	}
	if _, err := s.CreateTask(ctx, NewTask{Title: "x", Tags: []string{"bad,tag"}}); err == nil {
		t.Fatal("invalid tag accepted")
	}
	b, _ := s.CreateTask(ctx, NewTask{Title: "Fatura"})
	if b.Tags == nil || len(b.Tags) != 0 {
		t.Fatalf("untagged task: %v", b.Tags)
	}
	tags := []string{"telefon"}
	b, err = s.UpdateTask(ctx, b.ID, TaskPatch{Tags: &tags})
	if err != nil || len(b.Tags) != 1 {
		t.Fatalf("patch tags: %v %v", b.Tags, err)
	}
	// A patch without tags keeps them.
	title := "Fatura kes"
	if b, _ = s.UpdateTask(ctx, b.ID, TaskPatch{Title: &title}); len(b.Tags) != 1 {
		t.Fatalf("tags lost on patch: %v", b.Tags)
	}

	tag := "@Telefon"
	list, err := s.ListTasks(ctx, TaskFilter{Tag: &tag})
	if err != nil || len(list) != 2 {
		t.Fatalf("filter: %d %v", len(list), err)
	}
	counts, _ := s.ListTags(ctx)
	if len(counts) != 2 || counts[1].Tag != "telefon" || counts[1].Total != 2 || counts[1].Open != 2 {
		t.Fatalf("counts: %+v", counts)
	}
	res, _ := s.Search(ctx, "@tel")
	if len(res.Tasks) != 2 {
		t.Fatalf("search by tag: %d", len(res.Tasks))
	}

	// Trash keeps them.
	if err := s.DeleteTask(ctx, a.ID); err != nil {
		t.Fatal(err)
	}
	items, _ := s.ListTrash(ctx)
	back, err := s.RestoreTrash(ctx, items[0].ID)
	if err != nil || len(back.Task.Tags) != 2 {
		t.Fatalf("restored tags: %v %v", back.Task.Tags, err)
	}

	// Repeating series and templates carry them.
	a, err = s.SetRepeat(ctx, a.ID, RepeatDaily)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.GenerateRecurring(ctx, day, "2027-01-06"); err != nil {
		t.Fatal(err)
	}
	next := "2027-01-05"
	occ, _ := s.ListTasks(ctx, TaskFilter{Date: &next})
	if len(occ) != 1 || len(occ[0].Tags) != 2 {
		t.Fatalf("occurrence tags: %+v", occ)
	}
	tpl, err := s.TemplateFromTask(ctx, b.ID, "")
	if err != nil || len(tpl.Tags) != 1 {
		t.Fatalf("template tags: %v %v", tpl.Tags, err)
	}
	made, err := s.ApplyTemplate(ctx, tpl.ID, ApplyInput{Tags: []string{"acil"}})
	if err != nil || len(made.Tags) != 2 {
		t.Fatalf("applied tags: %v %v", made.Tags, err)
	}

	// Rename merges; removing takes it off everywhere.
	if _, err := s.RenameTag(ctx, "bekliyor", "Telefon"); err != nil {
		t.Fatal(err)
	}
	if got, _ := s.GetTask(ctx, a.ID); len(got.Tags) != 1 || got.Tags[0] != "telefon" {
		t.Fatalf("merged: %v", got.Tags)
	}
	rec, _ := s.ListRecurrences(ctx)
	if len(rec[0].Tags) != 1 || rec[0].Tags[0] != "telefon" {
		t.Fatalf("series after rename: %v", rec[0].Tags)
	}
	if _, err := s.RenameTag(ctx, "telefon", ""); err != nil {
		t.Fatal(err)
	}
	if counts, _ = s.ListTags(ctx); len(counts) != 1 || counts[0].Tag != "acil" {
		t.Fatalf("after remove: %+v", counts)
	}
	if tpl, _ = s.GetTemplate(ctx, tpl.ID); len(tpl.Tags) != 0 {
		t.Fatalf("template after remove: %v", tpl.Tags)
	}
	if _, err := s.RenameTag(ctx, "yok", "x"); err != ErrNotFound {
		t.Fatalf("unknown tag: %v", err)
	}
}

func TestCreatedTags(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	for range 2 { // the second time returns the same tag
		if c, err := s.CreateTag(ctx, "@Telefon"); err != nil || c != (TagCount{Tag: "telefon"}) {
			t.Fatalf("create: %+v %v", c, err)
		}
	}
	if _, err := s.CreateTag(ctx, "a,b"); err == nil {
		t.Fatal("invalid tag accepted")
	}
	// Stays listed after its only task is gone.
	task, err := s.CreateTask(ctx, NewTask{Title: "Ara", Tags: []string{"telefon"}})
	if err != nil {
		t.Fatal(err)
	}
	if l, _ := s.ListTags(ctx); len(l) != 1 || l[0].Total != 1 || l[0].Open != 1 {
		t.Fatalf("in use: %+v", l)
	}
	if err := s.DeleteTask(ctx, task.ID); err != nil {
		t.Fatal(err)
	}
	if l, err := s.ListTags(ctx); err != nil || len(l) != 1 || l[0].Total != 0 {
		t.Fatalf("unused: %+v %v", l, err)
	}
	if _, err := s.RenameTag(ctx, "telefon", "arama"); err != nil {
		t.Fatal(err)
	}
	if l, _ := s.ListTags(ctx); len(l) != 1 || l[0].Tag != "arama" {
		t.Fatalf("renamed: %+v", l)
	}
	if _, err := s.RenameTag(ctx, "arama", ""); err != nil {
		t.Fatal(err)
	}
	if l, _ := s.ListTags(ctx); len(l) != 0 {
		t.Fatalf("removed: %+v", l)
	}
}
