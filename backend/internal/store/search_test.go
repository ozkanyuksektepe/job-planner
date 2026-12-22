package store

import (
	"context"
	"slices"
	"testing"
)

func TestFold(t *testing.T) {
	cases := map[string]string{
		"Müşteri":    "musteri",
		"İSTANBUL":   "istanbul",
		"ISPARTA":    "isparta", // dotless ı from Turkish lowercasing is folded to i
		"Çağrı ÖZ":   "cagri oz",
		"Gözden Geç": "gozden gec",
	}
	for in, want := range cases {
		if got := Fold(in); got != want {
			t.Errorf("Fold(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestSearchSubtasks(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	add := func(title, desc string, steps ...string) Task {
		t.Helper()
		task, err := s.CreateTask(ctx, NewTask{Title: title, Description: desc})
		if err != nil {
			t.Fatal(err)
		}
		for _, st := range steps {
			if _, err := s.CreateSubtask(ctx, task.ID, st); err != nil {
				t.Fatal(err)
			}
		}
		return task
	}
	inTitle := add("Müşteri ara", "", "müşteri numarası")
	inDesc := add("Not", "müşteri burada")
	inSteps := add("Rapor", "", "Verileri topla", "Müşteriye gönder")

	res, err := s.Search(ctx, "musteri")
	if err != nil || len(res.Tasks) != 3 {
		t.Fatalf("%+v %v", res.Tasks, err)
	}
	for i, want := range []Task{inTitle, inDesc, inSteps} {
		if res.Tasks[i].ID != want.ID {
			t.Fatalf("order: %d is %q", i, res.Tasks[i].Title)
		}
	}
	if len(res.Tasks[0].MatchedSteps) != 0 || !slices.Equal(res.Tasks[2].MatchedSteps, []string{"Müşteriye gönder"}) {
		t.Fatalf("steps: %+v", res.Tasks)
	}
	// The words may be split between the title and the steps; each must be found.
	if res, _ := s.Search(ctx, "rapor gonder"); len(res.Tasks) != 1 {
		t.Fatalf("title + step: %+v", res.Tasks)
	}
	if res, _ := s.Search(ctx, "rapor yok"); len(res.Tasks) != 0 {
		t.Fatalf("unmatched word: %+v", res.Tasks)
	}
}
