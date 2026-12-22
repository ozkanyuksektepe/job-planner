package store

import (
	"context"
	"testing"
)

func TestTopics(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()
	p, err := s.CreateProject(ctx, "Site", "", "", nil)
	if err != nil {
		t.Fatal(err)
	}
	other, err := s.CreateProject(ctx, "Panel", "", "", nil)
	if err != nil {
		t.Fatal(err)
	}
	a, err := s.CreateTopic(ctx, p.ID, " Toplantı  notları ")
	if err != nil || a.Name != "Toplantı notları" {
		t.Fatalf("create: %+v %v", a, err)
	}
	if again, err := s.CreateTopic(ctx, p.ID, "TOPLANTI NOTLARI"); err != nil || again.ID != a.ID {
		t.Fatalf("same name: %+v %v", again, err)
	}
	if _, err := s.CreateTopic(ctx, p.ID, " "); err == nil {
		t.Fatal("blank name accepted")
	}
	b, err := s.CreateTopic(ctx, p.ID, "Fikirler")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.RenameTopic(ctx, b.ID, "toplantı notları"); err == nil {
		t.Fatal("duplicate rename accepted")
	}

	if _, err := s.CreateMemo(ctx, "2026-03-05", &other.ID, &a.ID, "x"); err == nil {
		t.Fatal("topic of another project accepted")
	}
	if _, err := s.CreateMemo(ctx, "2026-03-05", nil, &a.ID, "x"); err == nil {
		t.Fatal("topic without project accepted")
	}
	m, err := s.CreateMemo(ctx, "2026-03-05", &p.ID, &a.ID, "bir")
	if err != nil || m.TopicID == nil || *m.TopicID != a.ID {
		t.Fatalf("memo: %+v %v", m, err)
	}
	if res, err := s.Search(ctx, "toplanti"); err != nil || len(res.Memos) != 1 {
		t.Fatalf("search by topic: %+v %v", res.Memos, err)
	}

	// The notes outlive their topic, and a project's topics go with it.
	if err := s.DeleteTopic(ctx, a.ID); err != nil {
		t.Fatal(err)
	}
	if m, err = getMemo(ctx, s.db, m.ID); err != nil || m.TopicID != nil || m.ProjectID == nil {
		t.Fatalf("after topic delete: %+v %v", m, err)
	}
	if m, err = s.UpdateMemo(ctx, m.ID, &p.ID, &b.ID, "bir"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.DeleteProject(ctx, p.ID); err != nil {
		t.Fatal(err)
	}
	if m, err = getMemo(ctx, s.db, m.ID); err != nil || m.TopicID != nil || m.ProjectID != nil {
		t.Fatalf("after project delete: %+v %v", m, err)
	}
}
