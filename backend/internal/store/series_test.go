package store

import (
	"context"
	"reflect"
	"slices"
	"testing"
	"time"
)

func dayTask(t *testing.T, s *Store, day string) Task {
	t.Helper()
	ts, err := s.ListTasks(context.Background(), TaskFilter{Date: &day})
	if err != nil || len(ts) != 1 {
		t.Fatalf("%s: %+v %v", day, ts, err)
	}
	return ts[0]
}

func titlesOf(t *testing.T, s *Store, id int64) []string {
	t.Helper()
	subs, err := s.ListSubtasks(context.Background(), id)
	if err != nil {
		t.Fatal(err)
	}
	return subtaskTitles(subs)
}

func TestApplyToSeries(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	patch := func(id int64, p TaskPatch) {
		t.Helper()
		_, err := s.UpdateTask(ctx, id, p)
		must(err)
	}
	first := "2026-12-01"
	src, err := s.CreateTask(ctx, NewTask{Title: "Rapor", PlanDate: &first, Tags: []string{"iş"}})
	must(err)
	_, err = s.CreateSubtask(ctx, src.ID, "topla")
	must(err)
	_, err = s.SetRepeat(ctx, src.ID, RepeatDaily)
	must(err)
	must(s.GenerateRecurring(ctx, first, "2026-12-07"))

	// The checklist is copied, unchecked.
	d2, d3, d4, d5, d6 := dayTask(t, s, "2026-12-02"), dayTask(t, s, "2026-12-03"), dayTask(t, s, "2026-12-04"),
		dayTask(t, s, "2026-12-05"), dayTask(t, s, "2026-12-06")
	if got := titlesOf(t, s, d3.ID); !slices.Equal(got, []string{"topla"}) || d3.SubtasksDone != 0 {
		t.Fatalf("checklist: %v", got)
	}
	if st, err := s.GetSeriesState(ctx, d3.ID); err != nil || len(st.Changed) != 0 || st.Upcoming != 4 {
		t.Fatalf("untouched: %+v %v", st, err)
	}

	// Later ones: one with its own title, one started, one with a checked step, one deleted.
	patch(d4.ID, TaskPatch{Title: ref("Özel rapor")})
	patch(d5.ID, TaskPatch{Status: ref(StatusInProgress)})
	subs, err := s.ListSubtasks(ctx, d6.ID)
	must(err)
	_, err = s.UpdateSubtask(ctx, subs[0].ID, SubtaskPatch{Done: ref(true)})
	must(err)
	must(s.DeleteTask(ctx, dayTask(t, s, "2026-12-07").ID))

	patch(d3.ID, TaskPatch{Title: ref("Günlük rapor"), SetPlanTime: true, PlanTime: ref("09:30"), Tags: &[]string{"ofis"}})
	_, err = s.CreateSubtask(ctx, d3.ID, "gönder")
	must(err)
	st, err := s.GetSeriesState(ctx, d3.ID)
	must(err)
	if !reflect.DeepEqual(st, SeriesState{[]string{"title", "subtasks", "tags", "plan_time"}, 2}) {
		t.Fatalf("state: %+v", st)
	}
	if got, _ := s.GetTask(ctx, d6.ID); got.Title != "Rapor" {
		t.Fatal("an edit alone reached later occurrences")
	}

	n, err := s.ApplyToSeries(ctx, d3.ID)
	must(err)
	if n != 2 {
		t.Fatalf("updated %d", n)
	}
	want := []string{"topla", "gönder"}
	check := func(id int64, title, clock string, done int, titles []string) {
		t.Helper()
		got, err := s.GetTask(ctx, id)
		must(err)
		c := ""
		if got.PlanTime != nil {
			c = *got.PlanTime
		}
		if got.Title != title || c != clock || got.SubtasksDone != done || !slices.Equal(titlesOf(t, s, id), titles) {
			t.Fatalf("%s: %+v %v", *got.PlanDate, got, titlesOf(t, s, id))
		}
	}
	check(d2.ID, "Rapor", "", 0, []string{"topla"}) // before
	check(d4.ID, "Özel rapor", "09:30", 0, want)    // own title stays
	check(d5.ID, "Rapor", "", 0, []string{"topla"}) // started
	check(d6.ID, "Günlük rapor", "09:30", 1, want)  // step stays checked
	must(s.GenerateRecurring(ctx, "2026-12-03", "2026-12-08"))
	d8 := dayTask(t, s, "2026-12-08")
	check(d8.ID, "Günlük rapor", "09:30", 0, want)
	if !slices.Equal(d8.Tags, []string{"ofis"}) {
		t.Fatalf("tags: %v", d8.Tags)
	}
	seven := "2026-12-07"
	if ts, _ := s.ListTasks(ctx, TaskFilter{Date: &seven}); len(ts) != 0 {
		t.Fatal("deleted occurrence came back")
	}
	if n, err := s.ApplyToSeries(ctx, d3.ID); n != 0 || err != nil {
		t.Fatalf("again: %d %v", n, err)
	}

	plain, err := s.CreateTask(ctx, NewTask{Title: "tek"})
	must(err)
	if _, err := s.ApplyToSeries(ctx, plain.ID); err == nil {
		t.Fatal("applied without a series")
	}
}

func TestArchivedProjectPausesSeries(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	day := func(n int) string { return time.Now().AddDate(0, 0, n).Format(DateLayout) }
	p, err := s.CreateProject(ctx, "Site", "", "", nil)
	must(err)
	first := day(0)
	src, err := s.CreateTask(ctx, NewTask{Title: "Günlük", PlanDate: &first, ProjectID: &p.ID})
	must(err)
	src, err = s.SetRepeat(ctx, src.ID, RepeatDaily)
	must(err)
	ahead := day(9)
	future, err := s.CreateTask(ctx, NewTask{Title: "İleride", PlanDate: &ahead, ProjectID: &p.ID})
	must(err)
	future, err = s.SetRepeat(ctx, future.ID, RepeatWeekly)
	must(err)
	gen := func() { t.Helper(); must(s.GenerateRecurring(ctx, day(0), day(5))) }
	dates := func() []string { return datesOf(t, s, day(0), day(30), *src.RecurrenceID) }
	gen()

	must(s.DeleteTask(ctx, dayTask(t, s, day(1)).ID))
	noted := dayTask(t, s, day(3))
	_, err = s.UpdateTask(ctx, noted.ID, TaskPatch{Description: ref("not")})
	must(err)
	before := dates()

	archive := func(v bool) {
		t.Helper()
		_, err := s.UpdateProject(ctx, p.ID, ProjectPatch{Archived: &v})
		must(err)
		gen()
	}
	// Twice: pausing a paused series that never went on must not forget the skipped days.
	for range 2 {
		archive(true)
		if got := dates(); !equal(got, []string{day(0), day(3)}) {
			t.Fatalf("archived: %v", got)
		}
		_, err = s.UpdateProject(ctx, p.ID, ProjectPatch{Archived: ref(false)})
		must(err)
	}
	gen()
	if got := dates(); !equal(got, before) {
		t.Fatalf("active again: %v, want %v", got, before)
	}
	if got, err := s.GetTask(ctx, future.ID); err != nil || got.RecurrenceID == nil {
		t.Fatalf("first occurrence ahead: %+v %v", got, err)
	}
	if got := datesOf(t, s, day(0), day(30), *future.RecurrenceID); !equal(got, []string{ahead}) {
		t.Fatalf("future series: %v", got)
	}
}
