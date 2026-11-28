package besteschule

import (
	"regexp"
	"strconv"
	"strings"
)

// Day notes on the substitution plan are school-wide ("Balladenprojekt
// Kl. 7b", "Besuch Jugendoffizier Kl. 12"). A note that names classes is
// only shown to a student of one of those classes; notes without a class
// reference are kept for everyone.

type schoolClass struct {
	grade  int
	letter string // "" = whole grade
}

type classRef struct {
	lo, hi int
	letter string // "" = every class of the grade(s)
}

var (
	// "Kl. 7b", "Kl.12", "Klasse 5-7", "Klassen 5 und 6", "Klassenstufe 8"
	reClassRefs = regexp.MustCompile(`\b(?:kl\.?|klassen?(?:stufen?)?)\s*(\d{1,2}(?:\s?[a-zäöü]\b)?(?:\s*(?:,|/|\+|&|-|–|und|bis)\s*\d{1,2}(?:\s?[a-zäöü]\b)?)*)`)
	reClassTok  = regexp.MustCompile(`(\d{1,2})(?:\s?([a-zäöü])\b)?`)
)

// studentClass is the student's class from its (meta) groups, e.g. "6s".
func studentClass(st obj, groupsResp any) (schoolClass, bool) {
	var found []schoolClass
	collect := func(v any) {
		for _, g := range asList(v) {
			gm, ok := g.(obj)
			if !ok {
				continue
			}
			for _, val := range groupValues(gm) {
				if m := reClass.FindStringSubmatch(val); m != nil {
					n, _ := strconv.Atoi(m[1])
					found = append(found, schoolClass{n, m[2]})
				}
			}
		}
	}
	collect(st["meta_groups"])
	collect(st["groups"])
	collect(groupsResp)
	if len(found) == 0 {
		return schoolClass{}, false
	}
	return found[0], true
}

func classRefs(note string) []classRef {
	var out []classRef
	for _, m := range reClassRefs.FindAllStringSubmatch(strings.ToLower(note), -1) {
		list := m[1]
		toks := reClassTok.FindAllStringSubmatchIndex(list, -1)
		for i, t := range toks {
			n, _ := strconv.Atoi(list[t[2]:t[3]])
			letter := ""
			if t[4] >= 0 {
				letter = list[t[4]:t[5]]
			}
			ref := classRef{lo: n, hi: n, letter: letter}
			if i > 0 {
				sep := list[toks[i-1][1]:t[0]]
				if prev := &out[len(out)-1]; containsAny(sep, "-", "–", "bis") && prev.letter == "" && letter == "" && prev.lo <= n {
					prev.hi = n // "5-7" → grades 5 to 7
					continue
				}
			}
			out = append(out, ref)
		}
	}
	return out
}

func (r classRef) includes(c schoolClass) bool {
	return r.lo <= c.grade && c.grade <= r.hi && (r.letter == "" || r.letter == c.letter)
}

// noticesFor drops notes that name only other classes than c.
func noticesFor(notices []string, c schoolClass, known bool) []string {
	if !known || len(notices) == 0 {
		return notices
	}
	out := notices[:0:0]
	for _, n := range notices {
		refs := classRefs(n)
		keep := len(refs) == 0
		for _, r := range refs {
			if r.includes(c) {
				keep = true
				break
			}
		}
		if keep {
			out = append(out, n)
		}
	}
	if len(out) == 0 {
		return nil
	}
	return out
}
