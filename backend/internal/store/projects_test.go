package store

import (
	"context"
	"testing"
)

func TestProjectDueDate(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)

	p, err := s.CreateProject(ctx, "Site", "", "", nil)
	if err != nil {
		t.Fatal(err)
	}
	if p.DueDate != nil {
		t.Fatalf("new project has due date %q", *p.DueDate)
	}

	due := "2027-01-20"
	p, err = s.UpdateProject(ctx, p.ID, ProjectPatch{SetDueDate: true, DueDate: &due})
	if err != nil {
		t.Fatal(err)
	}
	if p.DueDate == nil || *p.DueDate != due {
		t.Fatalf("due date = %v, want %s", p.DueDate, due)
	}

	// Other changes keep it; a bad date is refused.
	name := "Web sitesi"
	if p, err = s.UpdateProject(ctx, p.ID, ProjectPatch{Name: &name}); err != nil || p.DueDate == nil {
		t.Fatalf("rename lost due date: %v %v", p.DueDate, err)
	}
	bad := "20.01.2027"
	if _, err := s.UpdateProject(ctx, p.ID, ProjectPatch{SetDueDate: true, DueDate: &bad}); err == nil {
		t.Fatal("bad date accepted")
	}

	// null (and "") clear it.
	if p, err = s.UpdateProject(ctx, p.ID, ProjectPatch{SetDueDate: true}); err != nil || p.DueDate != nil {
		t.Fatalf("clear: %v %v", p.DueDate, err)
	}
	empty := ""
	q, err := s.CreateProject(ctx, "Boş", "", "", &empty)
	if err != nil || q.DueDate != nil {
		t.Fatalf("empty due date: %v %v", q.DueDate, err)
	}
	if _, err := s.CreateProject(ctx, "Kötü", "", "", &bad); err == nil {
		t.Fatal("bad date accepted on create")
	}
}
