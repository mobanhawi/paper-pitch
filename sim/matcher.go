package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"hash/fnv"
	"math"
	"sort"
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

// InferPositionFromDepth infers a reasonable position if pos is blank.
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

func isArabicRune(r rune) bool {
	return (r >= 0x0600 && r <= 0x06FF) || (r >= 0x0750 && r <= 0x077F) || (r >= 0x08A0 && r <= 0x08FF)
}

func isArabicTashkeel(r rune) bool {
	return (r >= 0x064B && r <= 0x065F) || r == 0x0670 || r == 0x0640
}

func hasArabic(s string) bool {
	for _, r := range s {
		if isArabicRune(r) {
			return true
		}
	}
	return false
}

// NormalizeArabic strips Arabic tashkeel/tatweel, folds أ/إ/آ/ٱ->ا, ة->ه, ى/ئ->ي, ؤ->و,
// and drops the definite article prefix "ال" on tokens of length >= 4.
func NormalizeArabic(s string) string {
	var b strings.Builder
	prevSpace := false
	for _, r := range strings.TrimSpace(s) {
		if isArabicTashkeel(r) {
			continue
		}
		switch r {
		case 'أ', 'إ', 'آ', 'ٱ':
			r = 'ا'
		case 'ة':
			r = 'ه'
		case 'ى', 'ئ':
			r = 'ي'
		case 'ؤ':
			r = 'و'
		}
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(unicode.ToLower(r))
			prevSpace = false
		} else if !prevSpace && b.Len() > 0 {
			b.WriteByte(' ')
			prevSpace = true
		}
	}
	tokens := strings.Fields(b.String())
	for i, tok := range tokens {
		runes := []rune(tok)
		if len(runes) >= 4 && runes[0] == 'ا' && runes[1] == 'ل' {
			tokens[i] = string(runes[2:])
		}
	}
	return strings.Join(tokens, " ")
}

// NormalizeFranco converts Franco-Arabic digit substitutions (3->a, 7->h, 2->a, 5->kh, 6->t, 8->gh, 9->q)
// when digits appear inside or adjacent to Latin words (e.g. "3ashour" -> "ashour", "7adary" -> "hadary").
func NormalizeFranco(s string) string {
	tokens := strings.Fields(s)
	out := make([]string, 0, len(tokens))
	for _, tok := range tokens {
		hasLetter := false
		for _, r := range tok {
			if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') {
				hasLetter = true
				break
			}
		}
		if !hasLetter {
			out = append(out, tok)
			continue
		}
		// Keep well-known jersey tags like cr7, lm10, r9 intact alongside folded version
		var b strings.Builder
		for _, r := range tok {
			switch r {
			case '3':
				b.WriteByte('a')
			case '7':
				b.WriteByte('h')
			case '2':
				b.WriteByte('a')
			case '5':
				b.WriteString("kh")
			case '6':
				b.WriteByte('t')
			case '8':
				b.WriteString("gh")
			case '9':
				b.WriteByte('q')
			default:
				b.WriteRune(r)
			}
		}
		out = append(out, b.String())
	}
	return strings.Join(out, " ")
}

var nicknameAliasMap = map[string]string{
	"trika":      "mohamed aboutrika",
	"treka":      "mohamed aboutrika",
	"abotrika":   "mohamed aboutrika",
	"abotreka":   "mohamed aboutrika",
	"abo trika":  "mohamed aboutrika",
	"abo treka":  "mohamed aboutrika",
	"تريكه":      "mohamed aboutrika",
	"ابوتريكه":   "mohamed aboutrika",
	"ابو تريكه":  "mohamed aboutrika",
	"zizo":       "ahmed sayed zizo",
	"زيزو":       "ahmed sayed zizo",
	"kahraba":    "mahmoud kahraba",
	"كهربا":      "mahmoud kahraba",
	"shika":      "shikabala",
	"شيكا":       "shikabala",
	"شيكابالا":   "shikabala",
	"bibo":       "mahmoud el khatib",
	"بيبو":       "mahmoud el khatib",
	"خطيب":       "mahmoud el khatib",
	"حضري":       "essam el hadary",
	"hadary":     "essam el hadary",
	"elhadary":   "essam el hadary",
	"عميد":       "ahmed hassan",
	"ameed":      "ahmed hassan",
	"صلاح":       "mohamed salah",
	"مو صلاح":    "mohamed salah",
	"mo salah":   "mohamed salah",
	"مرموش":      "omar marmoush",
	"معلول":      "ali maaloul",
	"عاشور":      "emam ashour",
	"امام عاشور": "emam ashour",
	"حازم امام":  "hazem emam",
	"الشناوي":    "el shenawy",
	"شناوي":      "el shenawy",
	"جمعه":       "wael gomaa",
	"وائل جمعه":  "wael gomaa",
	"حسام حسن":   "hossam hassan",
	"بركات":      "mohamed barakat",
	"شحات":       "hussein el shahat",
	"افشه":       "afsha",
	"afsha":      "mohamed magdy afsha",
	"تريزيجيه":   "trezeguet",
	"ميسي":       "lionel messi",
	"رونالدو":    "cristiano ronaldo",
	"مبابي":      "kylian mbappe",
	"هالاند":     "erling haaland",
	"زيدان":      "zinedine zidane",
	"بوفون":      "gianluigi buffon",
	"اليسون":     "alisson becker",
	"فان دايك":   "virgil van dijk",
}

// clubAliasTokens maps common English/Arabic club tokens to canonical substrings matched against CatalogPlayer.Club.
var clubAliasTokens = map[string]string{
	"ahly":      "ahly",
	"alahly":    "ahly",
	"اهلي":      "ahly",
	"zamalek":   "zamalek",
	"زمالك":     "zamalek",
	"pyramids":  "pyramids",
	"بيراميدز":  "pyramids",
	"ismaily":   "ismaily",
	"اسماعيلي":  "ismaily",
	"masry":     "masry",
	"مصري":      "masry",
	"liverpool": "liverpool",
	"ليفربول":   "liverpool",
	"madrid":    "real madrid",
	"ريال":      "real madrid",
	"barca":     "barcelona",
	"barcelona": "barcelona",
	"برشلونه":   "barcelona",
	"city":      "manchester city",
	"سيتي":      "manchester city",
	"arsenal":   "arsenal",
	"ارسنال":    "arsenal",
	"chelsea":   "chelsea",
	"تشيلسي":    "chelsea",
	"milan":     "milan",
	"ميلان":     "milan",
	"inter":     "inter",
	"bayern":    "bayern",
	"بايرن":     "bayern",
	"psg":       "paris",
	"باريس":     "paris",
	"juventus":  "juventus",
	"juve":      "juventus",
	"nantes":    "nantes",
	"nice":      "nice",
	"frankfurt": "frankfurt",
	"egypt":     "egypt",
	"مصر":       "egypt",
}

// arabicToLatinSkeleton maps Arabic consonants into a compact Latin phonetic skeleton
// so Arabic queries can fuzzy-match Latin player names even without explicit Arabic aliases.
func arabicToLatinSkeleton(ar string) string {
	norm := NormalizeArabic(ar)
	var b strings.Builder
	for _, r := range norm {
		switch r {
		case ' ':
			b.WriteByte(' ')
		case 'ب':
			b.WriteByte('b')
		case 'ت', 'ط':
			b.WriteByte('t')
		case 'ث', 'س', 'ص':
			b.WriteByte('s')
		case 'ج':
			b.WriteByte('g')
		case 'ح', 'ه':
			b.WriteByte('h')
		case 'خ':
			b.WriteString("kh")
		case 'د', 'ض':
			b.WriteByte('d')
		case 'ذ', 'ز', 'ظ':
			b.WriteByte('z')
		case 'ر':
			b.WriteByte('r')
		case 'ش':
			b.WriteString("sh")
		case 'ع':
			b.WriteByte('a')
		case 'غ':
			b.WriteByte('g')
		case 'ف':
			b.WriteByte('f')
		case 'ق', 'ك':
			b.WriteByte('k')
		case 'ل':
			b.WriteByte('l')
		case 'م':
			b.WriteByte('m')
		case 'ن':
			b.WriteByte('n')
		case 'و':
			b.WriteByte('w')
		case 'ي':
			b.WriteByte('y')
		case 'ا':
			// vowels omitted in consonant skeleton unless leading
		}
	}
	return strings.TrimSpace(b.String())
}

func latinConsonantSkeleton(lat string) string {
	s := normalizeText(lat)
	s = strings.ReplaceAll(s, "ph", "f")
	s = strings.ReplaceAll(s, "ck", "k")
	s = strings.ReplaceAll(s, "c", "k")
	s = strings.ReplaceAll(s, "j", "g")
	s = strings.ReplaceAll(s, "v", "f")
	s = strings.ReplaceAll(s, "p", "b")
	s = strings.ReplaceAll(s, "q", "k")
	var b strings.Builder
	for _, r := range s {
		if r == ' ' {
			b.WriteByte(' ')
			continue
		}
		if r == 'a' || r == 'e' || r == 'i' || r == 'o' || r == 'u' {
			continue
		}
		b.WriteRune(r)
	}
	return strings.TrimSpace(collapseRepeats(b.String()))
}

// normalizeText strips accents/punctuation, folds Arabic & Latin diacritics, and lowercases.
func normalizeText(s string) string {
	if hasArabic(s) {
		return NormalizeArabic(s)
	}
	s = strings.ToLower(strings.TrimSpace(s))
	replacer := strings.NewReplacer(
		"á", "a", "à", "a", "ä", "a", "â", "a", "ã", "a", "å", "a",
		"é", "e", "è", "e", "ë", "e", "ê", "e",
		"í", "i", "ì", "i", "ï", "i", "î", "i",
		"ó", "o", "ò", "o", "ö", "o", "ô", "o", "õ", "o", "ø", "o",
		"ú", "u", "ù", "u", "ü", "u", "û", "u",
		"ñ", "n", "ç", "c", "ć", "c", "č", "c",
		"š", "s", "ś", "s", "ž", "z", "ź", "z", "ł", "l", "đ", "d", "ß", "ss",
		"ğ", "g", "ş", "s", "ı", "i",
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

// expandQueryVariants produces normalized, Franco-folded, and nickname-expanded forms of a query,
// plus an extracted club hint if the user typed a club + name (e.g. "Ahly Shenawy" or "الزمالك زيزو").
func expandQueryVariants(raw string, explicitClubHint string) (variants []string, clubFilter string) {
	base := normalizeText(raw)
	if base == "" {
		return nil, strings.ToLower(strings.TrimSpace(explicitClubHint))
	}

	clubFilter = strings.ToLower(strings.TrimSpace(explicitClubHint))
	if mapped, ok := clubAliasTokens[normalizeText(clubFilter)]; ok {
		clubFilter = mapped
	}

	// Detect leading/trailing club token when query has >= 2 tokens
	tokens := strings.Fields(base)
	strippedName := base
	if len(tokens) >= 2 {
		rem := make([]string, 0, len(tokens))
		for _, tok := range tokens {
			if clubFilter == "" {
				if mapped, ok := clubAliasTokens[tok]; ok {
					clubFilter = mapped
					continue
				}
			}
			rem = append(rem, tok)
		}
		if len(rem) > 0 && len(rem) < len(tokens) {
			strippedName = strings.Join(rem, " ")
		}
	}

	seen := make(map[string]bool)
	add := func(v string) {
		v = strings.TrimSpace(v)
		if v != "" && !seen[v] {
			seen[v] = true
			variants = append(variants, v)
		}
	}

	add(strippedName)
	add(base)

	francoStripped := NormalizeFranco(strippedName)
	francoBase := NormalizeFranco(base)
	add(francoStripped)
	add(francoBase)

	// Strip Latin "el " / "al " article prefix as an additional variant
	for _, v := range []string{strippedName, francoStripped} {
		if strings.HasPrefix(v, "el ") || strings.HasPrefix(v, "al ") {
			add(v[3:])
		}
	}

	// Expand known Egyptian / football nicknames
	for _, v := range append([]string{}, variants...) {
		if mapped, ok := nicknameAliasMap[v]; ok {
			add(mapped)
		}
		// Check last token nickname too
		parts := strings.Fields(v)
		if len(parts) > 1 {
			if mapped, ok := nicknameAliasMap[parts[len(parts)-1]]; ok {
				add(mapped)
			}
		}
	}

	return variants, clubFilter
}

// levenshtein computes edit distance between two normalized strings.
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
	// Frequently dropped double letters ("Mesi", "Halnd", "Mbape", "Alison").
	collapsed := calc(collapseRepeats(a), collapseRepeats(b)) * 0.96
	if collapsed > raw {
		return collapsed
	}
	return raw
}

func clubMatchesFilter(club, nation, clubFilter string) bool {
	if clubFilter == "" {
		return false
	}
	cNorm := normalizeText(club)
	nNorm := normalizeText(nation)
	return strings.Contains(cNorm, clubFilter) || strings.Contains(nNorm, clubFilter)
}

func scoreCandidateAgainstPlayer(variants []string, rawArabicSkel string, clubFilter string, cp *CatalogPlayer) float64 {
	candidates := make([]string, 0, 5+len(cp.Aliases))
	full := normalizeText(cp.Name)
	candidates = append(candidates, full)
	if cp.NameAr != "" {
		candidates = append(candidates, NormalizeArabic(cp.NameAr))
	}

	parts := strings.Fields(full)
	if len(parts) > 1 {
		candidates = append(candidates, parts[len(parts)-1])
		if len(parts) >= 3 {
			candidates = append(candidates, parts[len(parts)-2]+" "+parts[len(parts)-1])
		}
	}
	for _, alias := range cp.Aliases {
		normA := normalizeText(alias)
		candidates = append(candidates, normA)
		if !hasArabic(alias) {
			francoA := NormalizeFranco(normA)
			if francoA != normA {
				candidates = append(candidates, francoA)
			}
		}
	}

	best := 0.0
	for _, q := range variants {
		qRunes := len([]rune(q))
		if qRunes < 2 {
			continue
		}
		for idx, cand := range candidates {
			if cand == "" {
				continue
			}
			sim := stringSimilarity(q, cand)
			if sim == 1.0 && idx == 0 {
				sim = 1.02
			} else if strings.HasPrefix(cand, q) && qRunes >= 3 {
				prefScore := 0.86 + 0.12*(float64(qRunes)/float64(len([]rune(cand))))
				if prefScore > sim {
					sim = prefScore
				}
			}
			if qRunes <= 4 && sim < 0.75 {
				continue
			}
			if sim > best {
				best = sim
			}
		}
	}

	// Cross-script Arabic -> Latin consonant skeleton fallback
	if rawArabicSkel != "" && len(rawArabicSkel) >= 3 {
		latFull := latinConsonantSkeleton(cp.Name)
		latParts := strings.Fields(latFull)
		skelTargets := []string{strings.ReplaceAll(latFull, " ", "")}
		if len(latParts) > 0 {
			skelTargets = append(skelTargets, latParts[len(latParts)-1])
		}
		for _, alias := range cp.Aliases {
			if !hasArabic(alias) {
				skelTargets = append(skelTargets, strings.ReplaceAll(latinConsonantSkeleton(alias), " ", ""))
			}
		}
		qCompact := strings.ReplaceAll(rawArabicSkel, " ", "")
		for _, tgt := range skelTargets {
			if tgt == "" {
				continue
			}
			sim := stringSimilarity(qCompact, tgt) * 0.94
			if sim > best {
				best = sim
			}
		}
	}

	// Club-first disambiguation boost when user specified a club token or clubHint
	if clubFilter != "" && best >= 0.65 && clubMatchesFilter(cp.Club, cp.Nation, clubFilter) {
		best += 0.35
	}

	return best
}

// MatchPlayer finds the best matching CatalogPlayer for a bilingual/fuzzy name.
// Returns (player, confidence). If confidence < 0.72, returns (nil, 0) so caller treats as custom.
func MatchPlayer(rawName string, catalog []CatalogPlayer) (*CatalogPlayer, float64) {
	variants, clubFilter := expandQueryVariants(rawName, "")
	if len(variants) == 0 {
		return nil, 0
	}
	arSkel := ""
	if hasArabic(rawName) {
		arSkel = arabicToLatinSkeleton(rawName)
	}

	var best *CatalogPlayer
	bestScore := 0.0

	for i := range catalog {
		cp := &catalog[i]
		score := scoreCandidateAgainstPlayer(variants, arSkel, clubFilter, cp)
		if score > bestScore || (score == bestScore && best != nil && cp.OVR > best.OVR) {
			bestScore = score
			best = cp
		}
	}

	if best == nil || bestScore < 0.72 {
		return nil, 0
	}
	conf := bestScore
	if conf > 1.0 {
		conf = 1.0
	}
	return best, math.Round(conf*100) / 100
}

// SearchPlayers returns ranked bilingual fuzzy matches with club-first disambiguation and optional position boost.
func SearchPlayers(q SearchQuery, catalog []CatalogPlayer) []SearchMatch {
	limit := q.Limit
	if limit <= 0 {
		limit = 20
	}
	if limit > 100 {
		limit = 100
	}

	raw := strings.TrimSpace(q.Query)
	if raw == "" {
		// Return top players sorted by position/role match then OVR
		matches := make([]SearchMatch, 0, len(catalog))
		for _, cp := range catalog {
			score := float64(cp.OVR) / 100.0
			if q.ClubHint != "" && clubMatchesFilter(cp.Club, cp.Nation, strings.ToLower(q.ClubHint)) {
				score += 0.35
			}
			if q.Pos != "" && strings.EqualFold(cp.PrimaryPos, q.Pos) {
				score += 0.30
			} else if q.Role != "" && strings.EqualFold(string(cp.Role), q.Role) {
				score += 0.16
			}
			matches = append(matches, SearchMatch{Player: cp, Score: math.Round(score*1000) / 1000})
		}
		sort.Slice(matches, func(i, j int) bool {
			if matches[i].Score != matches[j].Score {
				return matches[i].Score > matches[j].Score
			}
			return matches[i].Player.OVR > matches[j].Player.OVR
		})
		if len(matches) > limit {
			matches = matches[:limit]
		}
		return matches
	}

	variants, clubFilter := expandQueryVariants(raw, q.ClubHint)
	arSkel := ""
	if hasArabic(raw) {
		arSkel = arabicToLatinSkeleton(raw)
	}

	matches := make([]SearchMatch, 0, 24)
	for i := range catalog {
		cp := &catalog[i]
		score := scoreCandidateAgainstPlayer(variants, arSkel, clubFilter, cp)
		// Also allow direct club search when user types only a club name (e.g. "Al Ahly" or "الزمالك")
		if score < 0.62 {
			normClub := normalizeText(cp.Club)
			for _, v := range variants {
				if len([]rune(v)) >= 3 && strings.Contains(normClub, v) {
					score = 0.70
					break
				}
				if mapped, ok := clubAliasTokens[v]; ok && strings.Contains(normClub, mapped) {
					score = 0.72
					break
				}
			}
		}
		if score < 0.62 {
			continue
		}
		if q.Pos != "" && strings.EqualFold(cp.PrimaryPos, q.Pos) {
			score += 0.06
		} else if q.Role != "" && strings.EqualFold(string(cp.Role), q.Role) {
			score += 0.03
		}
		matches = append(matches, SearchMatch{Player: *cp, Score: math.Round(score*1000) / 1000})
	}

	sort.Slice(matches, func(i, j int) bool {
		if matches[i].Score != matches[j].Score {
			return matches[i].Score > matches[j].Score
		}
		return matches[i].Player.OVR > matches[j].Player.OVR
	})
	if len(matches) > limit {
		matches = matches[:limit]
	}
	return matches
}

// buildCustomPlayer creates fun, deterministic, balanced ratings for custom/friend names.
func buildCustomPlayer(rawName, assignedPos string, role Role, idx int) ResolvedPlayer {
	name := strings.TrimSpace(rawName)
	if name == "" {
		name = fmt.Sprintf("Player %d", idx+1)
	}
	h := fnv.New32a()
	_, _ = h.Write([]byte(strings.ToLower(name)))
	seed := int(h.Sum32())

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

type packedCatalogV2 struct {
	V    int                 `json:"v"`
	C    []string            `json:"c"`
	N    []string            `json:"n"`
	P    []string            `json:"p"`
	R    []string            `json:"r"`
	E    []string            `json:"e"`
	Sc   []string            `json:"sc"`
	St   []string            `json:"st"`
	Rows [][]json.RawMessage `json:"rows"`
}

func tableLookup(tbl []string, idx int, fallback string) string {
	if idx >= 0 && idx < len(tbl) {
		return tbl[idx]
	}
	return fallback
}

// ParsePlayerCatalogJSON decodes players.min.json in either legacy v1 array form
// or compact v2 dictionary-interned tuple form.
func ParsePlayerCatalogJSON(data []byte) ([]CatalogPlayer, error) {
	trimmed := bytes.TrimSpace(data)
	if len(trimmed) == 0 {
		return nil, fmt.Errorf("empty catalog payload")
	}
	if trimmed[0] == '[' {
		var loaded []CatalogPlayer
		if err := json.Unmarshal(trimmed, &loaded); err != nil {
			return nil, err
		}
		return loaded, nil
	}

	var packed packedCatalogV2
	if err := json.Unmarshal(trimmed, &packed); err != nil {
		return nil, err
	}
	if packed.V != 2 {
		return nil, fmt.Errorf("unsupported catalog version %d", packed.V)
	}

	out := make([]CatalogPlayer, 0, len(packed.Rows))
	for i, row := range packed.Rows {
		if len(row) < 22 {
			return nil, fmt.Errorf("packed catalog row %d too short (%d)", i, len(row))
		}
		var id, name, nameAr string
		if err := json.Unmarshal(row[0], &id); err != nil {
			return nil, err
		}
		if err := json.Unmarshal(row[1], &name); err != nil {
			return nil, err
		}
		if err := json.Unmarshal(row[2], &nameAr); err != nil {
			return nil, err
		}
		var ints [19]int
		for j := 0; j < 19; j++ {
			if err := json.Unmarshal(row[3+j], &ints[j]); err != nil {
				return nil, fmt.Errorf("row %d col %d: %w", i, 3+j, err)
			}
		}

		var wiki string
		if len(row) > 22 {
			_ = json.Unmarshal(row[22], &wiki)
		}
		var aliases []string
		if len(row) > 23 {
			_ = json.Unmarshal(row[23], &aliases)
		}
		var extStats []int
		if len(row) > 24 {
			_ = json.Unmarshal(row[24], &extStats)
		}
		var staVal, cmpVal, setVal, aerVal, visVal, wrkVal int
		if len(extStats) >= 6 {
			staVal = extStats[0]
			cmpVal = extStats[1]
			setVal = extStats[2]
			aerVal = extStats[3]
			visVal = extStats[4]
			wrkVal = extStats[5]
		}
		if nameAr != "" {
			hasAr := false
			for _, a := range aliases {
				if strings.EqualFold(a, nameAr) {
					hasAr = true
					break
				}
			}
			if !hasAr {
				aliases = append(aliases, nameAr)
			}
		}

		out = append(out, CatalogPlayer{
			ID:             id,
			Name:           name,
			NameAr:         nameAr,
			Aliases:        aliases,
			Club:           tableLookup(packed.C, ints[0], "World Football"),
			Nation:         tableLookup(packed.N, ints[1], "World"),
			PrimaryPos:     tableLookup(packed.P, ints[2], "CM"),
			Role:           Role(tableLookup(packed.R, ints[3], "MID")),
			OVR:            ints[4],
			ATT:            ints[5],
			PAC:            ints[6],
			SHO:            ints[7],
			PAS:            ints[8],
			DRI:            ints[9],
			DEF:            ints[10],
			PHY:            ints[11],
			GK:             ints[12],
			STA:            staVal,
			CMP:            cmpVal,
			SET:            setVal,
			AER:            aerVal,
			VIS:            visVal,
			WRK:            wrkVal,
			Era:            tableLookup(packed.E, ints[13], "modern"),
			Scope:          tableLookup(packed.Sc, ints[14], "2026/27 Modern"),
			PreferredStyle: tableLookup(packed.St, ints[15], "balanced"),
			Stats: &PlayerHeadlineStats{
				Goals:   ints[16],
				Assists: ints[17],
				Apps:    ints[18],
			},
			WikiTitle: wiki,
		})
	}
	return out, nil
}
