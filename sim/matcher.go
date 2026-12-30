package main

import (
	"fmt"
	"hash/fnv"
	"math"
	"strings"
	"unicode"
)

// NormalizePosition maps raw position labels (or empty strings) to canonical short position + broad Role.
func NormalizePosition(raw string) (string, Role) {
	p := strings.ToUpper(strings.TrimSpace(raw))
	p = strings.ReplaceAll(p, "-", "")
	p = strings.ReplaceAll(p, " ", "")

	switch p {
	case "GK", "GOALKEEPER", "KEEPER", "G":
		return "GK", RoleGK
	case "CB", "LCB", "RCB", "SW", "DEF", "DEFENDER", "DF", "D":
		if p == "DEF" || p == "DEFENDER" || p == "DF" || p == "D" {
			return "CB", RoleDEF
		}
		return p, RoleDEF
	case "LB", "RB", "LWB", "RWB", "FB", "FULLBACK":
		if p == "FB" || p == "FULLBACK" {
			return "RB", RoleDEF
		}
		return p, RoleDEF
	case "CDM", "DM", "CM", "LCM", "RCM", "CAM", "AM", "LM", "RM", "MID", "MIDFIELDER", "MF", "M":
		if p == "MID" || p == "MIDFIELDER" || p == "MF" || p == "M" {
			return "CM", RoleMID
		}
		if p == "DM" {
			return "CDM", RoleMID
		}
		if p == "AM" {
			return "CAM", RoleMID
		}
		return p, RoleMID
	case "ST", "CF", "LW", "RW", "LF", "RF", "SS", "FWD", "FORWARD", "STRIKER", "FW", "F", "ATT":
		if p == "FWD" || p == "FORWARD" || p == "STRIKER" || p == "FW" || p == "F" || p == "ATT" {
			return "ST", RoleFWD
		}
		return p, RoleFWD
	default:
		return "CM", RoleMID
	}
}

// InferRoleFromCoords infers a reasonable position if the OCR left pos blank.
// Assumes Team 0 defends top (y near 0) and attacks toward bottom (y near 100),
// and Team 1 defends bottom (y near 100) and attacks toward top (y near 0) —
// or if each team is drawn independently on its own half, callers should pass team-relative y (0=own goal, 100=attack).
func InferPositionFromDepth(depth float64, x float64) (string, Role) {
	switch {
	case depth < 14:
		return "GK", RoleGK
	case depth < 38:
		if x < 28 {
			return "LB", RoleDEF
		}
		if x > 72 {
			return "RB", RoleDEF
		}
		return "CB", RoleDEF
	case depth < 70:
		if x < 25 {
			return "LM", RoleMID
		}
		if x > 75 {
			return "RM", RoleMID
		}
		if depth < 50 {
			return "CDM", RoleMID
		}
		if depth > 60 {
			return "CAM", RoleMID
		}
		return "CM", RoleMID
	default:
		if x < 30 {
			return "LW", RoleFWD
		}
		if x > 70 {
			return "RW", RoleFWD
		}
		return "ST", RoleFWD
	}
}

// normalizeText strips accents/punctuation and lowercases a string for fuzzy matching.
func normalizeText(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	// Common Latin diacritics fold (keeps zero external deps)
	replacer := strings.NewReplacer(
		"á", "a", "à", "a", "ä", "a", "â", "a", "ã", "a", "å", "a",
		"é", "e", "è", "e", "ë", "e", "ê", "e",
		"í", "i", "ì", "i", "ï", "i", "î", "i",
		"ó", "o", "ò", "o", "ö", "o", "ô", "o", "õ", "o", "ø", "o",
		"ú", "u", "ù", "u", "ü", "u", "û", "u",
		"ñ", "n", "ç", "c", "ć", "c", "č", "c",
		"š", "s", "ś", "s", "ž", "z", "ź", "z", "ł", "l", "đ", "d", "ß", "ss",
	)
	s = replacer.Replace(s)

	var b strings.Builder
	prevSpace := false
	for _, r := range s {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
			prevSpace = false
		} else if !prevSpace && b.Len() > 0 {
			b.WriteByte(' ')
			prevSpace = true
		}
	}
	return strings.TrimSpace(b.String())
}

// levenshtein computes edit distance between two ASCII-normalized strings.
func levenshtein(a, b string) int {
	ra, rb := []rune(a), []rune(b)
	la, lb := len(ra), len(rb)
	if la == 0 {
		return lb
	}
	if lb == 0 {
		return la
	}
	prev := make([]int, lb+1)
	curr := make([]int, lb+1)
	for j := 0; j <= lb; j++ {
		prev[j] = j
	}
	for i := 1; i <= la; i++ {
		curr[0] = i
		for j := 1; j <= lb; j++ {
			cost := 1
			if ra[i-1] == rb[j-1] {
				cost = 0
			}
			del := prev[j] + 1
			ins := curr[j-1] + 1
			sub := prev[j-1] + cost
			m := del
			if ins < m {
				m = ins
			}
			if sub < m {
				m = sub
			}
			curr[j] = m
		}
		prev, curr = curr, prev
	}
	return prev[lb]
}

func collapseRepeats(s string) string {
	var b strings.Builder
	var prev rune
	for i, r := range s {
		if i == 0 || r != prev {
			b.WriteRune(r)
			prev = r
		}
	}
	return b.String()
}

func stringSimilarity(a, b string) float64 {
	if a == "" || b == "" {
		return 0
	}
	if a == b {
		return 1.0
	}
	calc := func(x, y string) float64 {
		maxLen := len([]rune(x))
		if ly := len([]rune(y)); ly > maxLen {
			maxLen = ly
		}
		dist := levenshtein(x, y)
		score := 1.0 - float64(dist)/float64(maxLen)
		if score < 0 {
			return 0
		}
		return score
	}
	raw := calc(a, b)
	// Kids frequently drop double letters ("Mesi", "Halnd", "Mbape", "Alison").
	collapsed := calc(collapseRepeats(a), collapseRepeats(b)) * 0.96
	if collapsed > raw {
		return collapsed
	}
	return raw
}

// MatchPlayer finds the best matching CatalogPlayer for a handwritten name.
// Returns (player, confidence). If confidence < 0.72, returns (nil, 0) so caller treats as custom.
func MatchPlayer(rawName string, catalog []CatalogPlayer) (*CatalogPlayer, float64) {
	query := normalizeText(rawName)
	if len(query) < 2 {
		return nil, 0
	}

	var best *CatalogPlayer
	bestScore := 0.0

	for i := range catalog {
		cp := &catalog[i]
		candidates := make([]string, 0, 3+len(cp.Aliases))
		full := normalizeText(cp.Name)
		candidates = append(candidates, full)

		parts := strings.Fields(full)
		if len(parts) > 1 {
			// Last name is how kids usually write players ("Messi", "Haaland", "Yamal")
			candidates = append(candidates, parts[len(parts)-1])
			// First + last initials or compound last name
			if len(parts) >= 3 {
				candidates = append(candidates, parts[len(parts)-2]+" "+parts[len(parts)-1])
			}
		}
		for _, alias := range cp.Aliases {
			candidates = append(candidates, normalizeText(alias))
		}

		for idx, cand := range candidates {
			if cand == "" {
				continue
			}
			sim := stringSimilarity(query, cand)
			// Slight bonus for exact full-name or alias match
			if sim == 1.0 && idx == 0 {
				sim = 1.01
			}
			// Guard short names (e.g. 3 letters) from loose fuzzy false positives
			if len([]rune(query)) <= 4 && sim < 0.75 {
				continue
			}
			if sim > bestScore {
				bestScore = sim
				best = cp
			}
		}
	}

	if best == nil || bestScore < 0.72 {
		return nil, 0
	}
	if bestScore > 1.0 {
		bestScore = 1.0
	}
	return best, math.Round(bestScore*100) / 100
}

// buildCustomPlayer creates fun, deterministic, balanced ratings for made-up/kid/friend names.
func buildCustomPlayer(rawName, assignedPos string, role Role, idx int) ResolvedPlayer {
	name := strings.TrimSpace(rawName)
	if name == "" {
		name = fmt.Sprintf("Player %d", idx+1)
	}
	h := fnv.New32a()
	_, _ = h.Write([]byte(strings.ToLower(name)))
	seed := int(h.Sum32())

	// Fun deterministic stats centered around a competitive ~78-85 OVR so kids & friends feel awesome!
	jitter := func(offset int) int {
		v := ((seed >> uint(offset%16)) + offset*7) % 13
		return v - 6 // -6..+6
	}
	clamp := func(v int) int {
		if v < 40 {
			return 40
		}
		if v > 95 {
			return 95
		}
		return v
	}

	ovr := clamp(81 + jitter(1))
	pac := clamp(78 + jitter(2))
	sho := clamp(72 + jitter(3))
	pas := clamp(75 + jitter(4))
	dri := clamp(76 + jitter(5))
	def := clamp(68 + jitter(6))
	phy := clamp(74 + jitter(7))
	gk := clamp(35 + jitter(8))

	switch role {
	case RoleGK:
		gk = clamp(82 + jitter(2))
		sho = clamp(42 + jitter(3))
		def = clamp(55 + jitter(4))
	case RoleDEF:
		def = clamp(82 + jitter(2))
		phy = clamp(81 + jitter(3))
		sho = clamp(58 + jitter(4))
	case RoleMID:
		pas = clamp(83 + jitter(2))
		dri = clamp(80 + jitter(3))
		sho = clamp(74 + jitter(4))
	case RoleFWD:
		sho = clamp(84 + jitter(2))
		pac = clamp(83 + jitter(3))
		dri = clamp(81 + jitter(4))
		def = clamp(46 + jitter(5))
	}

	baseElo := OVRToElo(ovr)
	return ResolvedPlayer{
		ID:           fmt.Sprintf("custom-%x-%d", h.Sum32(), idx),
		RawName:      rawName,
		Name:         name,
		Club:         "Custom Squad",
		Nation:       "World",
		AssignedPos:  assignedPos,
		AssignedRole: role,
		NaturalPos:   assignedPos,
		NaturalRole:  role,
		OVR:          ovr,
		PAC:          pac,
		SHO:          sho,
		PAS:          pas,
		DRI:          dri,
		DEF:          def,
		PHY:          phy,
		GK:           gk,
		BaseElo:      baseElo,
		PositionFit:  1.0,
		EffectiveElo: baseElo,
		IsCustom:     true,
		MatchScore:   0,
	}
}
