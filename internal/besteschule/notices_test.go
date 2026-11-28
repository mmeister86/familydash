package besteschule

import (
	"reflect"
	"testing"
	"time"
)

func TestNoticesForClass(t *testing.T) {
	six := schoolClass{6, "s"}
	cases := []struct {
		note string
		keep bool
	}{
		{"Balladenprojekt Kl. 7b", false},
		{"Balladenprojekt Kl. 7s", false},
		{"Besuch Jugendoffizier Bundeswehr Kl. 12", false},
		{"Wandertag Kl. 6s", true},
		{"Wandertag Kl.6", true},
		{"Projekttag Klasse 6 S", true},
		{"Theater Klassen 5-7", true},
		{"Theater Klassen 7 bis 9", false},
		{"Exkursion Kl. 5 und 6", true},
		{"Exkursion Kl. 6a, 6b", false},
		{"Exkursion Kl. 6a/6s", true},
		{"Heute Kurzstunden wegen Hitze", true},
		{"Klassenfahrt Fotos abgeben", true},
	}
	for _, c := range cases {
		got := noticesFor([]string{c.note}, six, true)
		if (len(got) == 1) != c.keep {
			t.Errorf("%q: keep=%v, got %v (refs %+v)", c.note, c.keep, got, classRefs(c.note))
		}
	}
	// unknown class: everything stays
	if got := noticesFor([]string{"Balladenprojekt Kl. 7b"}, schoolClass{}, false); len(got) != 1 {
		t.Fatalf("unknown class dropped %v", got)
	}
}

func TestBuildFiltersOtherClassNotices(t *testing.T) {
	raw := &Raw{
		Students: map[string]any{"data": []any{map[string]any{
			"id": 1, "forename": "Lukas",
			"meta_groups": []any{map[string]any{"id": 9, "local_id": "6s", "name": "6s", "meta": 1}},
		}}},
		Timetable: map[string]any{"data": map[string]any{"lessons": []any{
			map[string]any{"day": "Montag", "nr": 1, "subject": map[string]any{"name": "Englisch"}},
		}}},
		Substitutions: map[string]any{"data": []any{
			map[string]any{"date": "2026-11-30", "notes": []any{"Balladenprojekt Kl. 7b", "Elternabend Kl. 6s"}},
		}},
	}
	loc, _ := time.LoadLocation("Europe/Berlin")
	now := time.Date(2026, 11, 28, 18, 0, 0, 0, loc)
	s := Build(raw, now, loc, nil).Students[0]
	if s.Day.Date != "2026-11-30" || !reflect.DeepEqual(s.Day.Notices, []string{"Elternabend Kl. 6s"}) {
		t.Fatalf("day %s notices %v", s.Day.Date, s.Day.Notices)
	}
	week := BuildDays(raw, now, 3, loc, nil)["Lukas"]
	if !reflect.DeepEqual(week[2].Notices, []string{"Elternabend Kl. 6s"}) {
		t.Fatalf("week notices %v", week[2].Notices)
	}
}
