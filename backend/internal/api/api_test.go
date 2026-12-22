package api

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"jobplanner/internal/backup"
	"jobplanner/internal/db"
	"jobplanner/internal/store"
	"jobplanner/internal/web"
)

// Routes that got at least one successful answer, for TestMain.
var (
	servedMu sync.Mutex
	served   = map[string]bool{}
)

// TestMain fails a full run when a route in Register was never called with success.
func TestMain(m *testing.M) {
	code := m.Run()
	if code == 0 && flag.Lookup("test.run").Value.String() == "" && flag.Lookup("test.list").Value.String() == "" {
		src, err := os.ReadFile("api.go")
		if err != nil {
			panic(err)
		}
		for _, r := range regexp.MustCompile(`HandleFunc\("([A-Z]+ /[^"]+)"`).FindAllStringSubmatch(string(src), -1) {
			if !served[r[1]] {
				fmt.Printf("route without a test: %s\n", r[1])
				code = 1
			}
		}
	}
	os.Exit(code)
}

type server struct {
	t   *testing.T
	url string
	dir string
}

// newServer runs the API behind the same guard as the app, on an empty database.
func newServer(t *testing.T) *server {
	t.Helper()
	dir := t.TempDir()
	conn, err := db.Open(filepath.Join(dir, "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { conn.Close() })
	b, err := backup.New(conn, filepath.Join(dir, "backups"), 14)
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	New(store.New(conn), b).Register(mux)
	srv := httptest.NewServer(web.Guard(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		mux.ServeHTTP(rec, r)
		if rec.status < 300 {
			servedMu.Lock()
			served[r.Pattern] = true
			servedMu.Unlock()
		}
	})))
	t.Cleanup(srv.Close)
	return &server{t, srv.URL, dir}
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(status int) {
	r.status = status
	r.ResponseWriter.WriteHeader(status)
}

// raw sends a request, checks the status and returns the answer.
func (s *server) raw(method, path, body string, status int) (http.Header, []byte) {
	s.t.Helper()
	req, err := http.NewRequest(method, s.url+path, strings.NewReader(body))
	if err != nil {
		s.t.Fatal(err)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		s.t.Fatal(err)
	}
	defer res.Body.Close()
	b, err := io.ReadAll(res.Body)
	if err != nil {
		s.t.Fatal(err)
	}
	if res.StatusCode != status {
		s.t.Fatalf("%s %s %s: %d, want %d: %s", method, path, body, res.StatusCode, status, b)
	}
	return res.Header, b
}

// call is raw with the JSON answer read into a T.
func call[T any](s *server, method, path, body string, status int) T {
	s.t.Helper()
	h, b := s.raw(method, path, body, status)
	if ct := h.Get("Content-Type"); ct != "application/json" {
		s.t.Fatalf("%s %s: content type %q", method, path, ct)
	}
	var v T
	if err := json.Unmarshal(b, &v); err != nil {
		s.t.Fatalf("%s %s: %v: %s", method, path, err, b)
	}
	return v
}

// fails checks that a request is refused with a message.
func (s *server) fails(method, path, body string, status int) {
	s.t.Helper()
	if e := call[map[string]string](s, method, path, body, status); e["error"] == "" {
		s.t.Fatalf("%s %s: no error message", method, path)
	}
}

// ok sends a request that answers without a body.
func (s *server) ok(method, path, body string) {
	s.t.Helper()
	if _, b := s.raw(method, path, body, http.StatusNoContent); len(b) != 0 {
		s.t.Fatalf("%s %s: unexpected body %s", method, path, b)
	}
}

type object = map[string]any

func (s *server) task(body string) store.Task {
	s.t.Helper()
	return call[store.Task](s, "POST", "/api/tasks", body, 201)
}

func (s *server) project(name string) store.Project {
	s.t.Helper()
	return call[store.Project](s, "POST", "/api/projects", `{"name":"`+name+`"}`, 201)
}

func (s *server) titles(query string) []string {
	s.t.Helper()
	out := []string{}
	for _, t := range call[[]store.Task](s, "GET", "/api/tasks?"+query, "", 200) {
		out = append(out, t.Title)
	}
	return out
}

func (s *server) expect(what string, got, want any) {
	s.t.Helper()
	g, _ := json.Marshal(got)
	w, _ := json.Marshal(want)
	if !bytes.Equal(g, w) {
		s.t.Fatalf("%s: %s, want %s", what, g, w)
	}
}

func TestErrors(t *testing.T) {
	s := newServer(t)
	s.expect("health", call[object](s, "GET", "/api/health", "", 200), object{"status": "ok"})
	s.fails("GET", "/api/yok", "", 404)
	for _, p := range []string{"/api/tasks/abc", "/api/tasks/0", "/api/tasks/-1", "/api/projects/x"} {
		s.fails("GET", p, "", 400)
	}
	for _, r := range []string{
		"GET /api/tasks/99", "PATCH /api/tasks/99", "DELETE /api/tasks/99", "GET /api/tasks/99/subtasks",
		"PUT /api/tasks/99/repeat", "GET /api/tasks/99/series", "POST /api/tasks/99/series", "POST /api/tasks/99/template",
		"PATCH /api/subtasks/99", "DELETE /api/subtasks/99",
		"GET /api/projects/99", "PATCH /api/projects/99", "DELETE /api/projects/99",
		"DELETE /api/memos/99", "DELETE /api/topics/99",
		"DELETE /api/templates/99", "POST /api/templates/99/apply",
		"POST /api/trash/99/restore", "DELETE /api/trash/99",
	} {
		method, path, _ := strings.Cut(r, " ")
		s.fails(method, path, "{}", 404)
	}
	for _, p := range []string{"tasks", "projects", "templates", "memos", "topics", "tags"} {
		s.fails("POST", "/api/"+p, "{", 400)
		s.fails("POST", "/api/"+p, "{}", 400) // a title, name or text is required
	}
	s.fails("POST", "/api/tasks", `{"title":"`+strings.Repeat("x", 1<<20)+`"}`, 400) // over the size limit
}

func TestOtherSitesAreRefused(t *testing.T) {
	s := newServer(t)
	send := func(set func(*http.Request)) int {
		req, _ := http.NewRequest("POST", s.url+"/api/tasks", strings.NewReader(`{"title":"x"}`))
		set(req)
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		return res.StatusCode
	}
	s.expect("another origin", send(func(r *http.Request) { r.Header.Set("Origin", "https://example.com") }), 403)
	s.expect("another host", send(func(r *http.Request) { r.Host = "example.com" }), 403)
	s.expect("the app itself", send(func(r *http.Request) { r.Header.Set("Origin", s.url) }), 201)
}

func TestTasks(t *testing.T) {
	s := newServer(t)
	p := s.project("Site")
	made := s.task(`{"title":" Rapor ","plan_date":"2026-12-22","project_id":1,"priority":2,"plan_time":"14:00",
		"estimate_minutes":30,"tags":["@İş"],"description":"d"}`)
	if made.Title != "Rapor" || made.Status != "draft" || *made.ProjectID != p.ID || made.Priority != 2 ||
		*made.PlanTime != "14:00" || *made.Estimate != 30 || !slices.Equal(made.Tags, []string{"iş"}) {
		t.Fatalf("created: %+v", made)
	}
	s.expect("read back", call[store.Task](s, "GET", "/api/tasks/1", "", 200), made)
	for _, body := range []string{
		`{"title":"x","status":"yok"}`, `{"title":"x","priority":4}`, `{"title":"x","plan_date":"22.12.2026"}`,
		`{"title":"x","plan_date":"2026-02-30"}`, `{"title":"x","plan_time":"25:00"}`,
		`{"title":"x","estimate_minutes":1441}`, `{"title":"x","project_id":9}`, `{"title":5}`,
	} {
		s.fails("POST", "/api/tasks", body, 400)
	}

	// PATCH changes what is given; null clears.
	patch := func(body string) store.Task {
		t.Helper()
		return call[store.Task](s, "PATCH", "/api/tasks/1", body, 200)
	}
	got := patch(`{"title":"Yeni"}`)
	if got.Title != "Yeni" || got.Description != "d" || got.PlanTime == nil || got.ProjectID == nil {
		t.Fatalf("one field: %+v", got)
	}
	got = patch(`{"project_id":null,"plan_time":null,"estimate_minutes":null,"tags":[],"description":"","priority":0}`)
	if got.ProjectID != nil || got.PlanTime != nil || got.Estimate != nil || len(got.Tags) != 0 || got.Description != "" ||
		got.Priority != 0 || got.PlanDate == nil {
		t.Fatalf("cleared: %+v", got)
	}
	if got = patch(`{"status":"done"}`); got.CompletedAt == nil || got.ApprovedAt == nil {
		t.Fatalf("done: %+v", got)
	}
	if got = patch(`{"status":"approved"}`); got.CompletedAt != nil {
		t.Fatalf("open again: %+v", got)
	}
	if got = patch(`{"plan_date":"2026-12-23"}`); got.PostponeCount != 1 {
		t.Fatalf("put off: %+v", got)
	}
	if got = patch(`{"plan_date":"2026-12-22","postpone_count":0}`); got.PostponeCount != 0 {
		t.Fatalf("undone: %+v", got)
	}
	for _, body := range []string{`{"yok":1}`, `{"title":5}`, `{"title":" "}`, `{"plan_date":"x"}`, `{"project_id":9}`, `[]`} {
		s.fails("PATCH", "/api/tasks/1", body, 400)
	}

	// Lists and their filters.
	s.task(`{"title":"İkinci","plan_date":"2026-12-22","tags":["ev"]}`)
	s.task(`{"title":"Eski","plan_date":"2026-12-01","project_id":1}`)
	s.task(`{"title":"Sonra"}`)
	for query, want := range map[string][]string{
		"date=2026-12-22":               {"İkinci", "Yeni"},
		"from=2026-12-01&to=2026-12-31": {"Eski", "İkinci", "Yeni"},
		"overdue=2026-12-22":            {"Eski"},
		"undated=1":                     {"Sonra"},
		"project_id=1":                  {"Eski"},
		"status=approved":               {"Yeni"},
		"tag=ev":                        {"İkinci"},
		"date=2027-01-01":               {},
		"date=2026-12-22&status=draft":  {"İkinci"},
	} {
		s.expect(query, s.titles(query), want)
	}
	for _, q := range []string{"", "?from=2026-12-01", "?project_id=x", "?date=x"} {
		s.fails("GET", "/api/tasks"+q, "", 400)
	}

	s.ok("PUT", "/api/tasks/order", `{"date":"2026-12-22","ids":[1,2]}`)
	s.expect("order", s.titles("date=2026-12-22"), []string{"Yeni", "İkinci"})
	s.fails("PUT", "/api/tasks/order", `{"date":"2026-12-22","ids":[1,3]}`, 400)

	days := call[[]object](s, "GET", "/api/calendar?from=2026-12-01&to=2026-12-31", "", 200)
	if len(days) != 2 || days[1]["date"] != "2026-12-22" || days[1]["total"] != 2.0 || days[1]["done"] != 0.0 {
		t.Fatalf("calendar: %v", days)
	}
	s.fails("GET", "/api/calendar?from=x&to=y", "", 400)
}

func TestSubtasks(t *testing.T) {
	s := newServer(t)
	s.task(`{"title":"Rapor"}`)
	st := call[store.Subtask](s, "POST", "/api/tasks/1/subtasks", `{"title":"adım"}`, 201)
	s.fails("POST", "/api/tasks/1/subtasks", `{"title":""}`, 400)
	path := fmt.Sprintf("/api/subtasks/%d", st.ID)
	if st = call[store.Subtask](s, "PATCH", path, `{"done":true}`, 200); !st.Done || st.Title != "adım" {
		t.Fatalf("checked: %+v", st)
	}
	if st = call[store.Subtask](s, "PATCH", path, `{"title":"yeni"}`, 200); !st.Done || st.Title != "yeni" {
		t.Fatalf("renamed: %+v", st)
	}
	if got := call[store.Task](s, "GET", "/api/tasks/1", "", 200); got.SubtasksDone != 1 || got.SubtasksTotal != 1 {
		t.Fatalf("counts: %+v", got)
	}
	s.ok("DELETE", path, "")
	s.expect("left", call[[]store.Subtask](s, "GET", "/api/tasks/1/subtasks", "", 200), []any{})
}

func TestRepeat(t *testing.T) {
	s := newServer(t)
	day := func(n int) string { return time.Now().AddDate(0, 0, n).Format(store.DateLayout) }
	s.task(`{"title":"Günlük","plan_date":"` + day(0) + `"}`)
	s.task(`{"title":"tarihsiz"}`)
	s.fails("PUT", "/api/tasks/2/repeat", `{"repeat":"daily"}`, 400)
	s.fails("PUT", "/api/tasks/1/repeat", `{"repeat":"hourly"}`, 400)
	s.fails("PUT", "/api/tasks/1/repeat", `{"repeat":"daily","interval":100}`, 400)
	s.fails("GET", "/api/tasks/1/series", "", 400)

	got := call[store.Task](s, "PUT", "/api/tasks/1/repeat", `{"repeat":"daily","interval":2}`, 200)
	if *got.Repeat != "daily" || *got.RepeatInterval != 2 {
		t.Fatalf("rule: %+v", got)
	}
	// Reading further ahead creates the occurrences up to there.
	s.expect("tomorrow", len(s.titles("date="+day(1))), 0)
	s.expect("in 2 days", len(s.titles("date="+day(2))), 1)
	s.expect("in 60 days", len(s.titles("date="+day(60))), 1)

	call[store.Task](s, "PATCH", "/api/tasks/1", `{"title":"Yeni ad"}`, 200)
	state := call[store.SeriesState](s, "GET", "/api/tasks/1/series", "", 200)
	s.expect("state", state, store.SeriesState{Changed: []string{"title"}, Upcoming: 30})
	s.expect("applied", call[object](s, "POST", "/api/tasks/1/series", "", 200), object{"updated": 30})
	s.expect("later one", s.titles("date="+day(2)), []string{"Yeni ad"})

	if got = call[store.Task](s, "PUT", "/api/tasks/1/repeat", `{"repeat":null}`, 200); got.Repeat != nil {
		t.Fatalf("ended: %+v", got)
	}
	s.expect("after the end", len(s.titles("date="+day(2))), 0)
}

func TestProjectsAndTrash(t *testing.T) {
	s := newServer(t)
	s.project("Site")
	s.fails("POST", "/api/projects", `{"name":"x","color":"red"}`, 400)
	s.task(`{"title":"Rapor","project_id":1}`)
	s.task(`{"title":"Silinecek"}`)

	p := call[store.Project](s, "PATCH", "/api/projects/1", `{"description":"d","due_date":"2027-01-15"}`, 200)
	if p.Name != "Site" || p.Description != "d" || *p.DueDate != "2027-01-15" || p.Stats.Total != 1 {
		t.Fatalf("patched: %+v", p)
	}
	if p = call[store.Project](s, "PATCH", "/api/projects/1", `{"due_date":null,"archived":true}`, 200); p.DueDate != nil || !p.Archived {
		t.Fatalf("cleared: %+v", p)
	}
	s.fails("PATCH", "/api/projects/1", `{"yok":1}`, 400)
	s.fails("PATCH", "/api/projects/1", `{"archived":"evet"}`, 400)
	s.expect("read back", call[store.Project](s, "GET", "/api/projects/1", "", 200), p)

	trashed := call[map[string]int64](s, "DELETE", "/api/projects/1", "", 200)
	s.expect("projects", call[[]store.Project](s, "GET", "/api/projects", "", 200), []any{})
	if got := call[store.Task](s, "GET", "/api/tasks/1", "", 200); got.ProjectID != nil {
		t.Fatal("task kept its deleted project")
	}
	s.ok("DELETE", "/api/tasks/2", "")

	type trash struct {
		Days  int               `json:"days"`
		Items []store.TrashItem `json:"items"`
	}
	list := call[trash](s, "GET", "/api/trash", "", 200)
	if list.Days != 30 || len(list.Items) != 2 || list.Items[0].Kind != "task" || list.Items[1].ID != trashed["trash_id"] {
		t.Fatalf("trash: %+v", list)
	}
	back := call[store.TrashItem](s, "POST", fmt.Sprintf("/api/trash/%d/restore", trashed["trash_id"]), "", 200)
	if back.Kind != "project" || back.Project.Name != "Site" {
		t.Fatalf("restored: %+v", back)
	}
	if got := call[store.Task](s, "GET", "/api/tasks/1", "", 200); got.ProjectID == nil {
		t.Fatal("task not back in its project")
	}
	s.ok("DELETE", fmt.Sprintf("/api/trash/%d", list.Items[0].ID), "")
	s.ok("DELETE", "/api/tasks/1", "")
	s.expect("emptied", call[object](s, "DELETE", "/api/trash", "", 200), object{"deleted": 1})
}

func TestNotes(t *testing.T) {
	s := newServer(t)
	s.project("Site")
	s.expect("no note", call[store.DayNote](s, "GET", "/api/notes/2026-12-22", "", 200), store.DayNote{Date: "2026-12-22"})
	s.fails("GET", "/api/notes/bugun", "", 400)
	n := call[store.DayNote](s, "PUT", "/api/notes/2026-12-22", `{"body":"günün notu"}`, 200)
	s.expect("notes", call[[]store.DayNote](s, "GET", "/api/notes", "", 200), []store.DayNote{n})
	call[store.DayNote](s, "PUT", "/api/notes/2026-12-22", `{"body":""}`, 200)
	s.expect("emptied", call[[]store.DayNote](s, "GET", "/api/notes", "", 200), []any{})

	topic := call[store.Topic](s, "POST", "/api/topics", `{"project_id":1,"name":"Toplantı"}`, 201)
	same := call[store.Topic](s, "POST", "/api/topics", `{"project_id":1,"name":"TOPLANTI"}`, 201)
	s.expect("same name", same.ID, topic.ID)
	topic = call[store.Topic](s, "PATCH", "/api/topics/1", `{"name":"Kararlar"}`, 200)
	s.expect("topics", call[[]store.Topic](s, "GET", "/api/topics", "", 200), []store.Topic{topic})

	m := call[store.Memo](s, "POST", "/api/memos", `{"date":"2026-12-22","project_id":1,"topic_id":1,"body":"not"}`, 201)
	s.fails("POST", "/api/memos", `{"date":"2026-12-22","topic_id":1,"body":"projesiz başlık"}`, 400)
	m = call[store.Memo](s, "PUT", "/api/memos/1", `{"project_id":1,"topic_id":1,"body":"yeni"}`, 200)
	if m.Body != "yeni" || m.Date != "2026-12-22" {
		t.Fatalf("memo: %+v", m)
	}
	s.ok("DELETE", "/api/topics/1", "")
	if list := call[[]store.Memo](s, "GET", "/api/memos", "", 200); len(list) != 1 || list[0].TopicID != nil || list[0].ProjectID == nil {
		t.Fatalf("memo without its topic: %+v", list)
	}
	if id := call[map[string]int64](s, "DELETE", "/api/memos/1", "", 200)["trash_id"]; id == 0 {
		t.Fatal("no trash id")
	}
}

func TestTemplates(t *testing.T) {
	s := newServer(t)
	s.project("Site")
	call[store.Template](s, "POST", "/api/templates", `{"title":"Fatura kes","project_id":1,"plan_time":"09:00",
		"subtasks":["a","b"],"tags":["mali"]}`, 201)
	tpl := call[store.Template](s, "PUT", "/api/templates/1", `{"name":"Fatura","title":"Fatura kes","project_id":1,
		"plan_time":"09:00","subtasks":["a","b"],"tags":["mali"]}`, 200)
	s.expect("templates", call[[]store.Template](s, "GET", "/api/templates", "", 200), []store.Template{tpl})

	apply := func(body string) store.Task {
		t.Helper()
		return call[store.Task](s, "POST", "/api/templates/1/apply", body, 201)
	}
	got := apply(`{"plan_date":"2026-12-22","tags":["acele"]}`)
	if got.Title != "Fatura kes" || got.ProjectID == nil || *got.PlanTime != "09:00" || got.SubtasksTotal != 2 ||
		!slices.Equal(got.Tags, []string{"acele", "mali"}) {
		t.Fatalf("applied: %+v", got)
	}
	// Left out: the template's project; null: none. Undated tasks have no time.
	if got = apply(`{"plan_date":null,"project_id":null,"title":"Başka"}`); got.ProjectID != nil || got.PlanTime != nil || got.Title != "Başka" {
		t.Fatalf("overridden: %+v", got)
	}
	s.fails("POST", "/api/templates/1/apply", `{"project_id":"x"}`, 400)

	from := call[store.Template](s, "POST", "/api/tasks/1/template", `{"name":"Görevden"}`, 201)
	if from.Name != "Görevden" || !slices.Equal(from.Subtasks, []string{"a", "b"}) {
		t.Fatalf("from a task: %+v", from)
	}
	if id := call[map[string]int64](s, "DELETE", "/api/templates/1", "", 200)["trash_id"]; id == 0 {
		t.Fatal("no trash id")
	}
}

func TestTags(t *testing.T) {
	s := newServer(t)
	s.task(`{"title":"a","tags":["ev"]}`)
	call[object](s, "POST", "/api/tags", `{"name":"İş Yeri"}`, 201)
	s.expect("tags", call[[]object](s, "GET", "/api/tags", "", 200),
		[]object{{"tag": "ev", "total": 1, "open": 1}, {"tag": "iş-yeri", "total": 0, "open": 0}})
	s.expect("renamed", call[object](s, "PATCH", "/api/tags/ev", `{"name":"ofis"}`, 200), object{"changed": 1})
	s.fails("PATCH", "/api/tags/ofis", `{}`, 400)
	s.expect("found", s.titles("tag=ofis"), []string{"a"})
	s.expect("removed", call[object](s, "DELETE", "/api/tags/ofis", "", 200), object{"changed": 1})
	s.raw("DELETE", "/api/tags/i%C5%9F-yeri", "", 200)
	s.expect("none left", call[[]object](s, "GET", "/api/tags", "", 200), []any{})
}

func TestSearchStatsReview(t *testing.T) {
	s := newServer(t)
	today := time.Now().Format(store.DateLayout)
	s.project("Müşteri")
	s.task(`{"title":"Müşteriyi ara","plan_date":"` + today + `","project_id":1,"estimate_minutes":30}`)
	s.task(`{"title":"Eski","plan_date":"2020-01-01"}`)
	call[store.Task](s, "PATCH", "/api/tasks/1", `{"status":"done"}`, 200)

	res := call[store.SearchResult](s, "GET", "/api/search?q=MUSTERI", "", 200)
	s.expect("found", []int{len(res.Tasks), len(res.Projects), len(res.Notes), len(res.Memos)}, []int{1, 1, 0, 0})
	// Empty lists are [], which the pages count on, never null.
	s.expect("blank", call[object](s, "GET", "/api/search?q=", "", 200),
		object{"tasks": []any{}, "projects": []any{}, "notes": []any{}, "memos": []any{}})

	st := call[store.Stats](s, "GET", "/api/stats?days=7&today="+today, "", 200)
	if st.ByStatus["done"] != 1 || st.Overdue != 1 || len(st.CompletedByDay) != 7 || st.CompletedByDay[6].Count != 1 {
		t.Fatalf("stats: %+v", st)
	}
	for _, q := range []string{"", "?today=x", "?today=" + today + "&days=x", "?today=" + today + "&days=367"} {
		s.fails("GET", "/api/stats"+q, "", 400)
	}

	rv := call[store.Review](s, "GET", "/api/review?from="+today+"&to="+today, "", 200)
	if len(rv.Completed) != 1 || rv.PlannedCount != 1 || rv.PlannedDone != 1 || rv.DoneMinutes != 30 {
		t.Fatalf("review: %+v", rv)
	}
	s.fails("GET", "/api/review", "", 400)
}

func TestBackups(t *testing.T) {
	s := newServer(t)
	s.task(`{"title":"önce"}`)
	made := call[struct {
		Name        string `json:"name"`
		Kind        string `json:"kind"`
		MirrorError string `json:"mirror_error"`
	}](s, "POST", "/api/backups", "", 201)
	if made.Kind != "manual" || made.MirrorError != "" {
		t.Fatalf("made: %+v", made)
	}
	h, b := s.raw("GET", "/api/backups/"+made.Name, "", 200)
	if !bytes.HasPrefix(b, []byte("SQLite format 3")) || !strings.Contains(h.Get("Content-Disposition"), made.Name) {
		t.Fatalf("download: %v", h)
	}
	// Only backup files can be read, whatever the path says.
	for _, name := range []string{"yok.db", "..%2Ftest.db", "settings.json", "jobplanner-2020-01-01-000000.db"} {
		s.fails("GET", "/api/backups/"+name, "", 404)
		s.fails("POST", "/api/backups/"+name+"/restore", "", 404)
	}

	s.task(`{"title":"sonra"}`)
	type restored struct{ Safety backup.Info }
	r := call[restored](s, "POST", "/api/backups/"+made.Name+"/restore", "", 200)
	s.expect("restored", s.titles("undated=1"), []string{"önce"})
	call[restored](s, "POST", "/api/backups/"+r.Safety.Name+"/restore", "", 200)
	s.expect("undone", len(s.titles("undated=1")), 2)

	second := filepath.Join(s.dir, "ikinci")
	mirror := call[map[string]string](s, "PUT", "/api/backups/mirror", `{"dir":"`+second+`"}`, 200)
	s.expect("mirror", []string{mirror["dir"], mirror["error"]}, []string{second, ""})
	if _, err := os.Stat(filepath.Join(second, made.Name)); err != nil {
		t.Fatal(err)
	}
	s.fails("PUT", "/api/backups/mirror", `{"dir":"`+s.dir+`/yok/yok"}`, 400)
	list := call[struct {
		Keep    int
		Mirror  map[string]string
		Backups []backup.Info
	}](s, "GET", "/api/backups", "", 200)
	if list.Keep != 14 || list.Mirror["dir"] != second || len(list.Backups) < 2 {
		t.Fatalf("list: %+v", list)
	}
}

func TestExport(t *testing.T) {
	s := newServer(t)
	s.project("Site; A")
	s.task(`{"title":"\"Tırnak\"; noktalı\nsatır","plan_date":"2026-12-21","project_id":1,"priority":3,"tags":["a","b"]}`)
	call[store.Task](s, "PUT", "/api/tasks/1/repeat", `{"repeat":"weekly","interval":2,"weekdays":[1,4]}`, 200)

	h, _ := s.raw("GET", "/api/export", "", 200)
	if !strings.HasPrefix(h.Get("Content-Disposition"), "attachment") {
		t.Fatalf("headers: %v", h)
	}
	data := call[object](s, "GET", "/api/export", "", 200)
	for _, k := range []string{"projects", "tasks", "recurrences"} {
		if list, _ := data[k].([]any); len(list) == 0 {
			t.Fatalf("export has no %s", k)
		}
	}

	_, b := s.raw("GET", "/api/export.csv", "", 200)
	text, bom := strings.CutPrefix(string(b), "\uFEFF")
	if !bom {
		t.Fatal("no BOM: Excel would misread Turkish letters")
	}
	cr := csv.NewReader(strings.NewReader(text))
	cr.Comma = ';'
	rows, err := cr.ReadAll()
	if err != nil {
		t.Fatal(err)
	}
	i := slices.IndexFunc(rows, func(r []string) bool { return r[0] == "1" })
	s.expect("row", rows[i][1:10], []string{"\"Tırnak\"; noktalı\nsatır", "Taslak", "Yüksek", "2026-12-21", "", "",
		"Site; A", "a, b", "2 haftada bir (Pzt, Per)"})
}
