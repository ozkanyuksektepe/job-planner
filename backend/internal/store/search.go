package store

import (
	"context"
	"sort"
	"strings"
	"unicode"
)

const maxSearchTasks = 100

type SearchResult struct {
	Tasks    []Task    `json:"tasks"`
	Projects []Project `json:"projects"`
	Notes    []DayNote `json:"notes"`
	Memos    []Memo    `json:"memos"`
}

// foldReplacer drops Turkish diacritics after lowercasing, so "musteri" finds "Müşteri"
// and "istanbul" finds "İSTANBUL".
var foldReplacer = strings.NewReplacer("ı", "i", "ş", "s", "ç", "c", "ğ", "g", "ö", "o", "ü", "u", "â", "a", "î", "i", "û", "u")

// Fold normalizes text for searching: Turkish-aware lowercase without diacritics.
func Fold(s string) string {
	return foldReplacer.Replace(strings.ToLowerSpecial(unicode.TurkishCase, s))
}

func matchesAll(text string, terms []string) bool {
	for _, t := range terms {
		if !strings.Contains(text, t) {
			return false
		}
	}
	return true
}

func matchesAny(text string, terms []string) bool {
	for _, t := range terms {
		if strings.Contains(text, t) {
			return true
		}
	}
	return false
}

// Search finds tasks (with their checklists), projects and notes containing every word of q.
// The data of a single-user planner is small, so it is matched in Go
// (SQLite's LIKE cannot fold Turkish letters).
func (s *Store) Search(ctx context.Context, q string) (SearchResult, error) {
	res := SearchResult{Tasks: []Task{}, Projects: []Project{}, Notes: []DayNote{}, Memos: []Memo{}}
	terms := strings.Fields(Fold(q))
	if len(terms) == 0 {
		return res, nil
	}

	subs, err := s.AllSubtasks(ctx)
	if err != nil {
		return res, err
	}
	steps := map[int64][]string{}
	for _, st := range subs {
		steps[st.TaskID] = append(steps[st.TaskID], st.Title)
	}

	// Tasks: title matches rank first, then description and tags, then checklist steps; each
	// newest first.
	rows, err := s.db.QueryContext(ctx, `SELECT `+taskColumns+` FROM tasks ORDER BY id DESC`)
	if err != nil {
		return res, err
	}
	var titleHits, descHits, stepHits []Task
	for rows.Next() {
		t, err := scanTask(rows)
		if err != nil {
			rows.Close()
			return res, err
		}
		title := Fold(t.Title)
		text := title + "\n" + Fold(t.Description) + tagText(t.Tags)
		switch {
		case matchesAll(title, terms):
			titleHits = append(titleHits, t)
		case matchesAll(text, terms):
			descHits = append(descHits, t)
		case matchesAll(text+"\n"+Fold(strings.Join(steps[t.ID], "\n")), terms):
			for _, st := range steps[t.ID] {
				if matchesAny(Fold(st), terms) {
					t.MatchedSteps = append(t.MatchedSteps, st)
				}
			}
			stepHits = append(stepHits, t)
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return res, err
	}
	res.Tasks = append(append(res.Tasks, titleHits...), descHits...)
	res.Tasks = append(res.Tasks, stepHits...)
	if len(res.Tasks) > maxSearchTasks {
		res.Tasks = res.Tasks[:maxSearchTasks]
	}

	projects, err := s.ListProjects(ctx)
	if err != nil {
		return res, err
	}
	for _, p := range projects {
		if matchesAll(Fold(p.Name+"\n"+p.Description), terms) {
			res.Projects = append(res.Projects, p)
		}
	}

	notes, err := s.ListDayNotes(ctx)
	if err != nil {
		return res, err
	}
	for _, n := range notes {
		if matchesAll(Fold(n.Body), terms) {
			res.Notes = append(res.Notes, n)
		}
	}
	sort.SliceStable(res.Notes, func(i, j int) bool { return res.Notes[i].Date > res.Notes[j].Date })

	memos, err := s.ListMemos(ctx)
	if err != nil {
		return res, err
	}
	topics, err := s.ListTopics(ctx)
	if err != nil {
		return res, err
	}
	topicNames := map[int64]string{}
	for _, t := range topics {
		topicNames[t.ID] = t.Name
	}
	for _, m := range memos {
		text := m.Body
		if m.TopicID != nil {
			text += "\n" + topicNames[*m.TopicID]
		}
		if matchesAll(Fold(text), terms) {
			res.Memos = append(res.Memos, m)
		}
	}
	return res, nil
}

// tagText is a task's tags as searchable text: "@telefon @bekliyor", so "@tel" finds them.
func tagText(tags []string) string {
	if len(tags) == 0 {
		return ""
	}
	return "\n@" + Fold(strings.Join(tags, " @"))
}
