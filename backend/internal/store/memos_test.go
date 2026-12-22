package store

import (
	"context"
	"testing"
)

func TestMemos(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()
	p, err := s.CreateProject(ctx, "Site", "", "", nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateMemo(ctx, "2026-03-05", nil, nil, "  "); err == nil {
		t.Fatal("blank memo accepted")
	}
	missing := p.ID + 100
	if _, err := s.CreateMemo(ctx, "2026-03-05", &missing, nil, "x"); err == nil {
		t.Fatal("unknown project accepted")
	}
	m, err := s.CreateMemo(ctx, "2026-03-05", &p.ID, nil, "| Ürün | Fiyat |\n| --- | --- |\n| Çay | 5 |")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateMemo(ctx, "2026-03-05", nil, nil, "ikinci"); err != nil {
		t.Fatal(err)
	}

	days, err := s.CalendarSummary(ctx, "2026-03-01", "2026-03-31")
	if err != nil || len(days) != 1 || !days[0].HasNote {
		t.Fatalf("calendar: %+v %v", days, err)
	}
	res, err := s.Search(ctx, "urun cay")
	if err != nil || len(res.Memos) != 1 || res.Memos[0].ID != m.ID {
		t.Fatalf("search: %+v %v", res.Memos, err)
	}

	if _, err := s.DeleteProject(ctx, p.ID); err != nil {
		t.Fatal(err)
	}
	m, err = s.UpdateMemo(ctx, m.ID, nil, nil, "yeni")
	if err != nil || m.Body != "yeni" || m.ProjectID != nil || m.Date != "2026-03-05" {
		t.Fatalf("update: %+v %v", m, err)
	}
	if _, err := s.DeleteMemo(ctx, m.ID); err != nil {
		t.Fatal(err)
	}
	if list, err := s.ListMemos(ctx); err != nil || len(list) != 1 {
		t.Fatalf("list: %+v %v", list, err)
	}
}
