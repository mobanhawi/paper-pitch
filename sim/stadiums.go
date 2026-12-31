package main

import (
	"math"
	"strings"
)

// StadiumDef defines an iconic home stadium selectable in Tactics with matching league categories.
type StadiumDef struct {
	ID       string   `json:"id"`
	Name     string   `json:"name"`
	NameAr   string   `json:"nameAr"`
	Category string   `json:"category"` // "egypt", "premier_league", "la_liga", "serie_a", "ucl_wc"
	Clubs    []string `json:"clubs"`
	Nations  []string `json:"nations"`
}

// curatedStadiums holds the 21 iconic home stadiums across Egypt, PL, La Liga, Serie A, UCL & World Cup.
// Note: intentionally avoids the legacy string "Cairo" in display names.
var curatedStadiums = []StadiumDef{
	// --- Egypt (4) ---
	{
		ID: "borg_el_arab", Name: "Borg El Arab Stadium", NameAr: "ستاد برج العرب",
		Category: "egypt", Clubs: []string{"Al Ahly", "Zamalek", "Al Ittihad Alexandria"}, Nations: []string{"Egypt"},
	},
	{
		ID: "al_salam", Name: "Al Salam Stadium", NameAr: "ستاد السلام",
		Category: "egypt", Clubs: []string{"Al Ahly"}, Nations: []string{"Egypt"},
	},
	{
		ID: "air_defense", Name: "30 June Stadium", NameAr: "ستاد الدفاع الجوي",
		Category: "egypt", Clubs: []string{"Pyramids FC", "Zamalek"}, Nations: []string{"Egypt"},
	},
	{
		ID: "ismailia_stadium", Name: "Ismailia Stadium", NameAr: "ستاد الإسماعيلية",
		Category: "egypt", Clubs: []string{"Ismaily"}, Nations: []string{"Egypt"},
	},

	// --- Premier League / England (6) ---
	{
		ID: "wembley", Name: "Wembley Stadium", NameAr: "ملعب ويمبلي",
		Category: "premier_league", Clubs: []string{}, Nations: []string{"England"},
	},
	{
		ID: "anfield", Name: "Anfield", NameAr: "أنفيلد",
		Category: "premier_league", Clubs: []string{"Liverpool"}, Nations: []string{"England"},
	},
	{
		ID: "old_trafford", Name: "Old Trafford", NameAr: "أولد ترافورد",
		Category: "premier_league", Clubs: []string{"Manchester United"}, Nations: []string{"England"},
	},
	{
		ID: "etihad", Name: "Etihad Stadium", NameAr: "ملعب الاتحاد",
		Category: "premier_league", Clubs: []string{"Manchester City"}, Nations: []string{"England"},
	},
	{
		ID: "emirates", Name: "Emirates Stadium", NameAr: "ملعب الإمارات",
		Category: "premier_league", Clubs: []string{"Arsenal"}, Nations: []string{"England"},
	},
	{
		ID: "stamford_bridge", Name: "Stamford Bridge", NameAr: "ستامفورد بريدج",
		Category: "premier_league", Clubs: []string{"Chelsea"}, Nations: []string{"England"},
	},

	// --- La Liga / Spain (3) ---
	{
		ID: "bernabeu", Name: "Santiago Bernabéu", NameAr: "سانتياجو برنابيو",
		Category: "la_liga", Clubs: []string{"Real Madrid"}, Nations: []string{"Spain"},
	},
	{
		ID: "camp_nou", Name: "Camp Nou", NameAr: "كامب نو",
		Category: "la_liga", Clubs: []string{"Barcelona"}, Nations: []string{"Spain"},
	},
	{
		ID: "metropolitano", Name: "Metropolitano", NameAr: "ميتروبوليتانو",
		Category: "la_liga", Clubs: []string{"Atlético Madrid"}, Nations: []string{"Spain"},
	},

	// --- Serie A / Italy (3) ---
	{
		ID: "san_siro", Name: "San Siro", NameAr: "سان سيرو",
		Category: "serie_a", Clubs: []string{"AC Milan", "Inter Milan"}, Nations: []string{"Italy"},
	},
	{
		ID: "allianz_turin", Name: "Allianz Stadium", NameAr: "ملعب أليانز تورينو",
		Category: "serie_a", Clubs: []string{"Juventus"}, Nations: []string{"Italy"},
	},
	{
		ID: "stadio_maradona", Name: "Stadio Maradona", NameAr: "ملعب مارادونا",
		Category: "serie_a", Clubs: []string{"Napoli"}, Nations: []string{"Italy", "Argentina"},
	},

	// --- UCL & World Cup (5) ---
	{
		ID: "allianz_arena", Name: "Allianz Arena", NameAr: "أليانز أرينا",
		Category: "ucl_wc", Clubs: []string{"Bayern Munich"}, Nations: []string{"Germany"},
	},
	{
		ID: "signal_iduna", Name: "Signal Iduna Park", NameAr: "سيجنال إيدونا بارك",
		Category: "ucl_wc", Clubs: []string{"Borussia Dortmund"}, Nations: []string{"Germany"},
	},
	{
		ID: "parc_des_princes", Name: "Parc des Princes", NameAr: "بارك دي برانس",
		Category: "ucl_wc", Clubs: []string{"PSG"}, Nations: []string{"France"},
	},
	{
		ID: "maracana", Name: "Maracanã", NameAr: "ماراكانا",
		Category: "ucl_wc", Clubs: []string{}, Nations: []string{"Brazil"},
	},
	{
		ID: "monumental", Name: "El Monumental", NameAr: "المونومينتال",
		Category: "ucl_wc", Clubs: []string{}, Nations: []string{"Argentina"},
	},
}

var stadiumByID = func() map[string]StadiumDef {
	m := make(map[string]StadiumDef, len(curatedStadiums))
	for _, s := range curatedStadiums {
		m[s.ID] = s
	}
	return m
}()

// GetAllStadiums returns a copy of all 21 iconic home stadiums.
func GetAllStadiums() []StadiumDef {
	out := make([]StadiumDef, len(curatedStadiums))
	copy(out, curatedStadiums)
	return out
}

// GetStadiumByID returns the StadiumDef for a normalized stadium slug.
func GetStadiumByID(id string) (StadiumDef, bool) {
	key := strings.ToLower(strings.TrimSpace(id))
	if key == "" {
		return StadiumDef{}, false
	}
	s, ok := stadiumByID[key]
	return s, ok
}

// normalizeStadiumID returns a canonical stadium ID or "" if unrecognized.
func normalizeStadiumID(id string) string {
	key := strings.ToLower(strings.TrimSpace(id))
	if key == "" || key == "secret" {
		return key
	}
	if _, ok := stadiumByID[key]; ok {
		return key
	}
	return ""
}

// computeStadiumBonus calculates the home stadium squad chemistry boost (+0..+6)
// and crowd spark (+0.75 when chemBoost >= 4).
// National cathedrals (no club list, e.g. Wembley/Maracana/Monumental) grant +2 per matching-nation starter.
func computeStadiumBonus(team ResolvedTeam) (chemBoost int, crowdEdge float64) {
	st, ok := GetStadiumByID(team.Stadium)
	if !ok || len(team.Players) == 0 {
		return 0, 0.0
	}

	stClubs := make(map[string]bool, len(st.Clubs))
	for _, c := range st.Clubs {
		ck := normalizeClubKey(c, "")
		if ck != "" {
			stClubs[ck] = true
		}
	}
	stNations := make(map[string]bool, len(st.Nations))
	for _, nat := range st.Nations {
		nk := normalizeNationKey(nat)
		if nk != "" {
			stNations[nk] = true
		}
	}
	isNationalCathedral := len(stClubs) == 0

	rawPts := 0
	for _, p := range team.Players {
		pClub := normalizeClubKey(p.Club, p.Nation)
		pNat := normalizeNationKey(p.Nation)
		if !isNationalCathedral && pClub != "" && stClubs[pClub] {
			rawPts += 2
		}
		if pNat != "" && stNations[pNat] {
			if isNationalCathedral {
				rawPts += 2
			} else {
				rawPts += 1
			}
		}
	}

	chemBoost = int(math.Min(6.0, math.Round(float64(rawPts)*0.55)))
	if chemBoost < 0 {
		chemBoost = 0
	}
	if chemBoost >= 4 {
		crowdEdge = 0.75
	}
	return chemBoost, crowdEdge
}
