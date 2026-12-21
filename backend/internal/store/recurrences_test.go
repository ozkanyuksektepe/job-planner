package store

import (
	"context"
	"testing"
)

// datesOf returns the plan dates of a series' tasks, in order.
func datesOf(t *testing.T, s *Store, from, to string, rid int64) []string {
	t.Helper()
	ts, err := s.ListTasks(context.Background(), TaskFilter{From: &from, To: &to})
	if err != nil {
		t.Fatal(err)
	}
	var out []string
	for _, x := range ts {
		if x.RecurrenceID != nil && *x.RecurrenceID == rid {
			out = append(out, *x.PlanDate)
		}
	}
	return out
}

func repeating(t *testing.T, s *Store, day, freq string) Task {
	t.Helper()
	ctx := context.Background()
	src, err := s.CreateTask(ctx, NewTask{Title: "Rapor", PlanDate: &day, Priority: 2})
	if err != nil {
		t.Fatal(err)
	}
	src, err = s.SetRepeat(ctx, src.ID, freq)
	if err != nil {
		t.Fatal(err)
	}
	if src.Repeat == nil || *src.Repeat != freq || src.RecurrenceID == nil {
		t.Fatalf("repeat not set: %+v", src)
	}
	return src
}

func TestRepeatFrequencies(t *testing.T) {
	ctx := context.Background()
	cases := []struct {
		freq, start, through string
		want                 []string
	}{
		// 2026-12-14 is a Monday.
		{RepeatDaily, "2026-12-14", "2026-12-17", []string{"2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"}},
		{RepeatWeekdays, "2026-12-18", "2026-12-22", []string{"2026-12-18", "2026-12-21", "2026-12-22"}},
		{RepeatWeekly, "2026-12-14", "2027-01-05", []string{"2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04"}},
		// The 31st falls back to the last day of shorter months.
		{RepeatMonthly, "2027-01-31", "2027-04-30", []string{"2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"}},
	}
	for _, c := range cases {
		t.Run(c.freq, func(t *testing.T) {
			s := newTestStore(t)
			src := repeating(t, s, c.start, c.freq)
			if err := s.GenerateRecurring(ctx, c.start, c.through); err != nil {
				t.Fatal(err)
			}
			got := datesOf(t, s, c.start, "2027-12-31", *src.RecurrenceID)
			if !equal(got, c.want) {
				t.Fatalf("got %v, want %v", got, c.want)
			}
			// Running again creates nothing new.
			if err := s.GenerateRecurring(ctx, c.start, c.through); err != nil {
				t.Fatal(err)
			}
			if again := datesOf(t, s, c.start, "2027-12-31", *src.RecurrenceID); !equal(again, c.want) {
				t.Fatalf("second run: %v", again)
			}
		})
	}
}

func TestRepeatOccurrences(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	src := repeating(t, s, "2026-12-01", RepeatDaily)
	rid := *src.RecurrenceID

	// Days before today are skipped, not created as overdue tasks.
	if err := s.GenerateRecurring(ctx, "2026-12-05", "2026-12-07"); err != nil {
		t.Fatal(err)
	}
	if got := datesOf(t, s, "2026-12-01", "2026-12-31", rid); !equal(got, []string{"2026-12-01", "2026-12-05", "2026-12-06", "2026-12-07"}) {
		t.Fatalf("got %v", got)
	}

	// Occurrences copy the template and are approved.
	day := "2026-12-06"
	ts, _ := s.ListTasks(ctx, TaskFilter{Date: &day})
	if len(ts) != 1 || ts[0].Title != "Rapor" || ts[0].Priority != 2 || ts[0].Status != StatusApproved || ts[0].ApprovedAt == nil {
		t.Fatalf("occurrence: %+v", ts)
	}

	// A deleted occurrence does not come back.
	if err := s.DeleteTask(ctx, ts[0].ID); err != nil {
		t.Fatal(err)
	}
	if err := s.GenerateRecurring(ctx, "2026-12-05", "2026-12-08"); err != nil {
		t.Fatal(err)
	}
	if got := datesOf(t, s, "2026-12-01", "2026-12-31", rid); !equal(got, []string{"2026-12-01", "2026-12-05", "2026-12-07", "2026-12-08"}) {
		t.Fatalf("after delete: %v", got)
	}

	// Changing the rule from an occurrence drops the later unstarted ones and restarts from it.
	day = "2026-12-07"
	ts, _ = s.ListTasks(ctx, TaskFilter{Date: &day})
	started := "2026-12-08"
	later, _ := s.ListTasks(ctx, TaskFilter{Date: &started})
	inProgress := StatusInProgress
	if _, err := s.UpdateTask(ctx, later[0].ID, TaskPatch{Status: &inProgress}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SetRepeat(ctx, ts[0].ID, RepeatWeekly); err != nil {
		t.Fatal(err)
	}
	if err := s.GenerateRecurring(ctx, "2026-12-07", "2026-12-21"); err != nil {
		t.Fatal(err)
	}
	// 12-08 was started, so it stays; weekly from Monday 12-07.
	if got := datesOf(t, s, "2026-12-01", "2026-12-31", rid); !equal(got, []string{"2026-12-01", "2026-12-05", "2026-12-07", "2026-12-08", "2026-12-14", "2026-12-21"}) {
		t.Fatalf("after change: %v", got)
	}

	// Ending the series keeps earlier tasks as plain ones and removes later unstarted ones.
	if _, err := s.SetRepeat(ctx, ts[0].ID, ""); err != nil {
		t.Fatal(err)
	}
	all, _ := s.ListTasks(ctx, TaskFilter{From: ptr("2026-12-01"), To: ptr("2026-12-31")})
	if got := titlesWithDates(all); !equal(got, []string{"2026-12-01", "2026-12-05", "2026-12-07", "2026-12-08"}) {
		t.Fatalf("after stop: %v", got)
	}
	for _, x := range all {
		if x.RecurrenceID != nil || x.Repeat != nil {
			t.Fatalf("still in a series: %+v", x)
		}
	}
	if rs, _ := s.ListRecurrences(ctx); len(rs) != 0 {
		t.Fatalf("rule left: %+v", rs)
	}
}

func TestRepeatValidation(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t)
	undated, err := s.CreateTask(ctx, NewTask{Title: "X"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.SetRepeat(ctx, undated.ID, RepeatDaily); err == nil {
		t.Fatal("undated task repeated")
	}
	day := "2026-12-14"
	dated, _ := s.CreateTask(ctx, NewTask{Title: "Y", PlanDate: &day})
	if _, err := s.SetRepeat(ctx, dated.ID, "yearly"); err == nil {
		t.Fatal("bad freq accepted")
	}
	if _, err := s.SetRepeat(ctx, 999, RepeatDaily); err != ErrNotFound {
		t.Fatalf("missing task: %v", err)
	}
	// The horizon is capped.
	src := repeating(t, s, day, RepeatDaily)
	if err := s.GenerateRecurring(ctx, day, "2030-01-01"); err != nil {
		t.Fatal(err)
	}
	if n := len(datesOf(t, s, day, "2030-12-31", *src.RecurrenceID)); n != MaxRepeatAhead+1 {
		t.Fatalf("created %d occurrences", n)
	}
}

func ptr(s string) *string { return &s }

func titlesWithDates(ts []Task) []string {
	out := []string{}
	for _, x := range ts {
		out = append(out, *x.PlanDate)
	}
	return out
}

func TestRepeatRules(t *testing.T) {
	ctx := context.Background()
	two, four, last, third := 2, 4, -1, 3
	cases := []struct {
		name  string
		start string
		rule  RepeatRule
		want  []string // occurrences in [start, start+~2 months] (first few)
	}{
		{"every 3 days", "2027-01-04", RepeatRule{Freq: RepeatDaily, Interval: 3},
			[]string{"2027-01-04", "2027-01-07", "2027-01-10", "2027-01-13"}},
		{"Mon and Thu", "2027-01-04", RepeatRule{Freq: RepeatWeekly, Weekdays: []int{4, 1}},
			[]string{"2027-01-04", "2027-01-07", "2027-01-11", "2027-01-14"}},
		{"every 2 weeks Mon, Fri", "2027-01-04", RepeatRule{Freq: RepeatWeekly, Interval: two, Weekdays: []int{1, 5}},
			[]string{"2027-01-04", "2027-01-08", "2027-01-18", "2027-01-22"}},
		{"last Friday", "2027-01-29", RepeatRule{Freq: RepeatMonthly, MonthWeek: &last},
			[]string{"2027-01-29", "2027-02-26", "2027-03-26", "2027-04-30"}},
		{"3rd Tuesday every 2 months", "2027-01-19", RepeatRule{Freq: RepeatMonthly, Interval: two, MonthWeek: &third},
			[]string{"2027-01-19", "2027-03-16", "2027-05-18"}},
		{"every 4 months on the 31st", "2027-01-31", RepeatRule{Freq: RepeatMonthly, Interval: four},
			[]string{"2027-01-31", "2027-05-31", "2027-09-30"}},
		{"yearly", "2027-02-15", RepeatRule{Freq: RepeatMonthly, Interval: 12},
			[]string{"2027-02-15", "2028-02-15"}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			s := newTestStore(t)
			task, err := s.CreateTask(ctx, NewTask{Title: c.name, PlanDate: &c.start})
			if err != nil {
				t.Fatal(err)
			}
			task, err = s.SetRepeatRule(ctx, task.ID, c.rule)
			if err != nil {
				t.Fatal(err)
			}
			end := parseDay(c.start).AddDate(1, 1, 0).Format(DateLayout)
			if err := s.GenerateRecurring(ctx, c.start, end); err != nil {
				t.Fatal(err)
			}
			got := datesOf(t, s, c.start, end, *task.RecurrenceID)
			if len(got) < len(c.want) {
				t.Fatalf("got %v, want prefix %v", got, c.want)
			}
			for i, w := range c.want {
				if got[i] != w {
					t.Fatalf("got %v, want prefix %v", got[:len(c.want)], c.want)
				}
			}
		})
	}

	// The rule comes back on the task; bad rules are refused.
	s := newTestStore(t)
	day := "2027-01-04"
	task, _ := s.CreateTask(ctx, NewTask{Title: "x", PlanDate: &day})
	task, err := s.SetRepeatRule(ctx, task.ID, RepeatRule{Freq: RepeatWeekly, Interval: 2, Weekdays: []int{5, 1, 5}})
	if err != nil {
		t.Fatal(err)
	}
	if *task.Repeat != RepeatWeekly || *task.RepeatInterval != 2 || len(task.RepeatWeekdays) != 2 || task.RepeatWeekdays[0] != 1 {
		t.Fatalf("rule on task: %v %v %v", *task.Repeat, *task.RepeatInterval, task.RepeatWeekdays)
	}
	five := 5
	for _, bad := range []RepeatRule{
		{Freq: RepeatDaily, Interval: 100},
		{Freq: RepeatWeekly, Weekdays: []int{8}},
		{Freq: RepeatMonthly, MonthWeek: &five},
	} {
		if _, err := s.SetRepeatRule(ctx, task.ID, bad); err == nil {
			t.Errorf("accepted %+v", bad)
		}
	}
}
