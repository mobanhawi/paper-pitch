package main

import (
	"math"
	"strings"
)

// ManagerDef defines a legendary or current football coach selectable in Tactics.
type ManagerDef struct {
	ID             string   `json:"id"`
	Name           string   `json:"name"`
	NameAr         string   `json:"nameAr"`
	SignatureStyle string   `json:"signatureStyle"`
	Category       string   `json:"category"` // "egypt", "premier_league", "la_liga", "serie_a", "ucl_wc"
	Tags           []string `json:"tags"`
	Clubs          []string `json:"clubs"`
	Nations        []string `json:"nations"`
	Era            string   `json:"era"`
}

// curatedManagers holds the 38 legendary & current coaches across Egypt, PL, La Liga, Serie A, UCL & World Cup.
var curatedManagers = []ManagerDef{
	// --- Egypt / Al Ahly / Zamalek / Egyptian League / Egypt NT (12) ---
	{
		ID: "hassan_shehata", Name: "Hassan Shehata", NameAr: "حسن شحاتة (المعلم)",
		SignatureStyle: TacticCounter, Category: "egypt",
		Tags: []string{"Egypt NT", "3x AFCON"}, Clubs: []string{"Zamalek", "Al Mokawloon"}, Nations: []string{"Egypt"}, Era: "2000s",
	},
	{
		ID: "mahmoud_el_gohary", Name: "Mahmoud El-Gohary", NameAr: "الجنرال الجوهري",
		SignatureStyle: TacticParkTheBus, Category: "egypt",
		Tags: []string{"Egypt NT", "Legend"}, Clubs: []string{"Al Ahly", "Zamalek"}, Nations: []string{"Egypt"}, Era: "90s",
	},
	{
		ID: "manuel_jose", Name: "Manuel José", NameAr: "مانويل جوزيه",
		SignatureStyle: TacticAllOutAttack, Category: "egypt",
		Tags: []string{"Al Ahly", "Legend"}, Clubs: []string{"Al Ahly"}, Nations: []string{"Portugal"}, Era: "2000s",
	},
	{
		ID: "hossam_hassan", Name: "Hossam Hassan", NameAr: "حسام حسن",
		SignatureStyle: TacticHighPress, Category: "egypt",
		Tags: []string{"Egypt NT", "Current"}, Clubs: []string{"Al Ahly", "Zamalek", "Al Masry"}, Nations: []string{"Egypt"}, Era: "modern",
	},
	{
		ID: "marcel_koller", Name: "Marcel Koller", NameAr: "مارسيل كولر",
		SignatureStyle: TacticHighPress, Category: "egypt",
		Tags: []string{"Al Ahly", "Current"}, Clubs: []string{"Al Ahly"}, Nations: []string{"Switzerland"}, Era: "modern",
	},
	{
		ID: "pitso_mosimane", Name: "Pitso Mosimane", NameAr: "بيتسو موسيماني",
		SignatureStyle: TacticCounter, Category: "egypt",
		Tags: []string{"Al Ahly", "CAF CL"}, Clubs: []string{"Al Ahly"}, Nations: []string{"South Africa"}, Era: "modern",
	},
	{
		ID: "jesualdo_ferreira", Name: "Jesualdo Ferreira", NameAr: "جيسفالدو فيريرا",
		SignatureStyle: TacticBalanced, Category: "egypt",
		Tags: []string{"Zamalek", "Legend"}, Clubs: []string{"Zamalek", "FC Porto"}, Nations: []string{"Portugal"}, Era: "2010s",
	},
	{
		ID: "jose_gomes", Name: "José Gomes", NameAr: "جوزيه جوميز",
		SignatureStyle: TacticHighPress, Category: "egypt",
		Tags: []string{"Zamalek", "Current"}, Clubs: []string{"Zamalek"}, Nations: []string{"Portugal"}, Era: "modern",
	},
	{
		ID: "christian_gross", Name: "Christian Gross", NameAr: "كريستيان جروس",
		SignatureStyle: TacticBalanced, Category: "egypt",
		Tags: []string{"Zamalek", "EPL"}, Clubs: []string{"Zamalek"}, Nations: []string{"Switzerland"}, Era: "2010s",
	},
	{
		ID: "krunoslav_jurcic", Name: "Krunoslav Jurčić", NameAr: "كرونوسلاف يورتشيتش",
		SignatureStyle: TacticHighPress, Category: "egypt",
		Tags: []string{"Pyramids", "Current"}, Clubs: []string{"Pyramids FC"}, Nations: []string{"Croatia"}, Era: "modern",
	},
	{
		ID: "ehab_galal", Name: "Ehab Galal", NameAr: "إيهاب جلال",
		SignatureStyle: TacticHighPress, Category: "egypt",
		Tags: []string{"Ismaily", "EPL"}, Clubs: []string{"Ismaily", "Pyramids FC"}, Nations: []string{"Egypt"}, Era: "modern",
	},
	{
		ID: "hector_cuper", Name: "Héctor Cúper", NameAr: "هيكتور كوبر",
		SignatureStyle: TacticParkTheBus, Category: "egypt",
		Tags: []string{"Egypt NT", "WC 2018"}, Clubs: []string{"Inter Milan", "Valencia"}, Nations: []string{"Egypt", "Argentina"}, Era: "2010s",
	},

	// --- Premier League (8) ---
	{
		ID: "pep_guardiola", Name: "Pep Guardiola", NameAr: "بيب جوارديولا",
		SignatureStyle: TacticHighPress, Category: "premier_league",
		Tags: []string{"Man City", "Tiki-Taka"}, Clubs: []string{"Manchester City", "Barcelona", "Bayern Munich"}, Nations: []string{"Spain"}, Era: "modern",
	},
	{
		ID: "alex_ferguson", Name: "Sir Alex Ferguson", NameAr: "سير أليكس فيرجسون",
		SignatureStyle: TacticAllOutAttack, Category: "premier_league",
		Tags: []string{"Man Utd", "Legend"}, Clubs: []string{"Manchester United"}, Nations: []string{"Scotland"}, Era: "2000s",
	},
	{
		ID: "arsene_wenger", Name: "Arsène Wenger", NameAr: "أرسين فينجر",
		SignatureStyle: TacticAllOutAttack, Category: "premier_league",
		Tags: []string{"Arsenal", "Invincibles"}, Clubs: []string{"Arsenal"}, Nations: []string{"France"}, Era: "2000s",
	},
	{
		ID: "jurgen_klopp", Name: "Jürgen Klopp", NameAr: "يورجن كلوب",
		SignatureStyle: TacticHighPress, Category: "premier_league",
		Tags: []string{"Liverpool", "Gegenpress"}, Clubs: []string{"Liverpool", "Borussia Dortmund"}, Nations: []string{"Germany"}, Era: "modern",
	},
	{
		ID: "arne_slot", Name: "Arne Slot", NameAr: "آرني سلوت",
		SignatureStyle: TacticHighPress, Category: "premier_league",
		Tags: []string{"Liverpool", "Current"}, Clubs: []string{"Liverpool"}, Nations: []string{"Netherlands"}, Era: "modern",
	},
	{
		ID: "mikel_arteta", Name: "Mikel Arteta", NameAr: "ميكيل أرتيتا",
		SignatureStyle: TacticHighPress, Category: "premier_league",
		Tags: []string{"Arsenal", "Current"}, Clubs: []string{"Arsenal"}, Nations: []string{"Spain"}, Era: "modern",
	},
	{
		ID: "unai_emery", Name: "Unai Emery", NameAr: "أوناي إيمري",
		SignatureStyle: TacticCounter, Category: "premier_league",
		Tags: []string{"Aston Villa", "Current"}, Clubs: []string{"Aston Villa", "Sevilla", "Arsenal", "Villarreal", "PSG"}, Nations: []string{"Spain"}, Era: "modern",
	},
	{
		ID: "claudio_ranieri", Name: "Claudio Ranieri", NameAr: "كلاوديو رانييري",
		SignatureStyle: TacticCounter, Category: "premier_league",
		Tags: []string{"Leicester", "Miracle"}, Clubs: []string{"Leicester City", "Chelsea", "AS Roma", "Juventus"}, Nations: []string{"Italy"}, Era: "2010s",
	},

	// --- La Liga (6) ---
	{
		ID: "carlo_ancelotti", Name: "Carlo Ancelotti", NameAr: "كارلو أنشيلوتي",
		SignatureStyle: TacticBalanced, Category: "la_liga",
		Tags: []string{"Real Madrid", "5x UCL"}, Clubs: []string{"Real Madrid", "AC Milan", "Chelsea", "Bayern Munich"}, Nations: []string{"Italy"}, Era: "modern",
	},
	{
		ID: "zinedine_zidane", Name: "Zinedine Zidane", NameAr: "زين الدين زيدان",
		SignatureStyle: TacticAllOutAttack, Category: "la_liga",
		Tags: []string{"Real Madrid", "3x UCL"}, Clubs: []string{"Real Madrid", "Juventus"}, Nations: []string{"France"}, Era: "2010s",
	},
	{
		ID: "diego_simeone", Name: "Diego Simeone", NameAr: "دييجو سيميوني",
		SignatureStyle: TacticParkTheBus, Category: "la_liga",
		Tags: []string{"Atlético", "Cholismo"}, Clubs: []string{"Atlético Madrid"}, Nations: []string{"Argentina"}, Era: "modern",
	},
	{
		ID: "johan_cruyff", Name: "Johan Cruyff", NameAr: "يوهان كرويف",
		SignatureStyle: TacticAllOutAttack, Category: "la_liga",
		Tags: []string{"Barça", "Total Football"}, Clubs: []string{"Barcelona", "Ajax"}, Nations: []string{"Netherlands"}, Era: "classic",
	},
	{
		ID: "hansi_flick", Name: "Hansi Flick", NameAr: "هانسي فليك",
		SignatureStyle: TacticHighPress, Category: "la_liga",
		Tags: []string{"Barça", "Current"}, Clubs: []string{"Barcelona", "Bayern Munich"}, Nations: []string{"Germany"}, Era: "modern",
	},
	{
		ID: "xabi_alonso", Name: "Xabi Alonso", NameAr: "تشابي ألونسو",
		SignatureStyle: TacticHighPress, Category: "la_liga",
		Tags: []string{"Madrid", "Current"}, Clubs: []string{"Bayer Leverkusen", "Real Madrid", "Liverpool"}, Nations: []string{"Spain"}, Era: "modern",
	},

	// --- Serie A (6) ---
	{
		ID: "jose_mourinho", Name: "José Mourinho", NameAr: "جوزيه مورينيو",
		SignatureStyle: TacticParkTheBus, Category: "serie_a",
		Tags: []string{"Special One", "Treble"}, Clubs: []string{"Inter Milan", "Chelsea", "Real Madrid", "AS Roma", "FC Porto"}, Nations: []string{"Portugal"}, Era: "2000s",
	},
	{
		ID: "arrigo_sacchi", Name: "Arrigo Sacchi", NameAr: "أريجو ساكي",
		SignatureStyle: TacticHighPress, Category: "serie_a",
		Tags: []string{"AC Milan", "Legend"}, Clubs: []string{"AC Milan"}, Nations: []string{"Italy"}, Era: "90s",
	},
	{
		ID: "fabio_capello", Name: "Fabio Capello", NameAr: "فابيو كابيلو",
		SignatureStyle: TacticParkTheBus, Category: "serie_a",
		Tags: []string{"Milan / Juve", "Legend"}, Clubs: []string{"AC Milan", "Juventus", "Real Madrid", "AS Roma"}, Nations: []string{"Italy"}, Era: "90s",
	},
	{
		ID: "antonio_conte", Name: "Antonio Conte", NameAr: "أنطونيو كونتي",
		SignatureStyle: TacticCounter, Category: "serie_a",
		Tags: []string{"Napoli / Inter", "Current"}, Clubs: []string{"Napoli", "Inter Milan", "Juventus", "Chelsea"}, Nations: []string{"Italy"}, Era: "modern",
	},
	{
		ID: "simone_inzaghi", Name: "Simone Inzaghi", NameAr: "سيموني إنزاجي",
		SignatureStyle: TacticBalanced, Category: "serie_a",
		Tags: []string{"Inter", "Current"}, Clubs: []string{"Inter Milan"}, Nations: []string{"Italy"}, Era: "modern",
	},
	{
		ID: "massimiliano_allegri", Name: "Massimiliano Allegri", NameAr: "ماسيميليانو أليجري",
		SignatureStyle: TacticParkTheBus, Category: "serie_a",
		Tags: []string{"Juventus", "Legend"}, Clubs: []string{"Juventus", "AC Milan"}, Nations: []string{"Italy"}, Era: "2010s",
	},

	// --- World Cup & Champions League (6) ---
	{
		ID: "lionel_scaloni", Name: "Lionel Scaloni", NameAr: "ليونيل سكالوني",
		SignatureStyle: TacticBalanced, Category: "ucl_wc",
		Tags: []string{"World Cup", "Argentina"}, Clubs: []string{}, Nations: []string{"Argentina"}, Era: "modern",
	},
	{
		ID: "didier_deschamps", Name: "Didier Deschamps", NameAr: "ديدييه ديشامب",
		SignatureStyle: TacticCounter, Category: "ucl_wc",
		Tags: []string{"World Cup", "France"}, Clubs: []string{"Juventus"}, Nations: []string{"France"}, Era: "modern",
	},
	{
		ID: "vicente_del_bosque", Name: "Vicente del Bosque", NameAr: "فيسنتي ديل بوسكي",
		SignatureStyle: TacticBalanced, Category: "ucl_wc",
		Tags: []string{"World Cup", "UCL"}, Clubs: []string{"Real Madrid"}, Nations: []string{"Spain"}, Era: "2010s",
	},
	{
		ID: "luis_enrique", Name: "Luis Enrique", NameAr: "لويس إنريكي",
		SignatureStyle: TacticHighPress, Category: "ucl_wc",
		Tags: []string{"PSG / Barça", "UCL"}, Clubs: []string{"PSG", "Barcelona"}, Nations: []string{"Spain"}, Era: "modern",
	},
	{
		ID: "jupp_heynckes", Name: "Jupp Heynckes", NameAr: "يوب هاينكس",
		SignatureStyle: TacticAllOutAttack, Category: "ucl_wc",
		Tags: []string{"Bayern", "Treble"}, Clubs: []string{"Bayern Munich", "Real Madrid"}, Nations: []string{"Germany"}, Era: "2010s",
	},
	{
		ID: "mario_zagallo", Name: "Mário Zagallo", NameAr: "ماريو زاجالو",
		SignatureStyle: TacticAllOutAttack, Category: "ucl_wc",
		Tags: []string{"World Cup", "Brazil"}, Clubs: []string{}, Nations: []string{"Brazil"}, Era: "classic",
	},
}

var managerByID = func() map[string]ManagerDef {
	m := make(map[string]ManagerDef, len(curatedManagers))
	for _, mgr := range curatedManagers {
		m[mgr.ID] = mgr
	}
	return m
}()

// GetAllManagers returns a copy of all 38 curated coaches.
func GetAllManagers() []ManagerDef {
	out := make([]ManagerDef, len(curatedManagers))
	copy(out, curatedManagers)
	return out
}

// GetManagerByID returns the ManagerDef for a normalized manager slug.
func GetManagerByID(id string) (ManagerDef, bool) {
	key := strings.ToLower(strings.TrimSpace(id))
	if key == "" {
		return ManagerDef{}, false
	}
	m, ok := managerByID[key]
	return m, ok
}

// normalizeManagerID returns a canonical manager ID or "" if unrecognized.
func normalizeManagerID(id string) string {
	key := strings.ToLower(strings.TrimSpace(id))
	if key == "" || key == "secret" {
		return key
	}
	if _, ok := managerByID[key]; ok {
		return key
	}
	return ""
}

// computeManagerBonus calculates the Squad Chemistry bonus (+0..+8), tactical mastery edge,
// stamina drain multiplier, and balanced-ceiling offset for a team's selected manager.
func computeManagerBonus(team ResolvedTeam, activeTactic string) (chemBoost int, styleEdge float64, drainMult float64, balOffset float64) {
	drainMult = 1.0
	mgr, ok := GetManagerByID(team.Manager)
	if !ok || len(team.Players) == 0 {
		return 0, 0.0, 1.0, 0.0
	}

	mgrClubs := make(map[string]bool, len(mgr.Clubs))
	for _, c := range mgr.Clubs {
		ck := normalizeClubKey(c, "")
		if ck != "" {
			mgrClubs[ck] = true
		}
	}
	mgrNations := make(map[string]bool, len(mgr.Nations))
	for _, nat := range mgr.Nations {
		nk := normalizeNationKey(nat)
		if nk != "" {
			mgrNations[nk] = true
		}
	}
	mgrEra := normalizeEraKey(mgr.Era)

	rawPts := 0
	for _, p := range team.Players {
		pClub := normalizeClubKey(p.Club, p.Nation)
		pNat := normalizeNationKey(p.Nation)
		pEra := normalizeEraKey(p.Era)
		if pClub != "" && mgrClubs[pClub] {
			rawPts += 2
		}
		if pNat != "" && mgrNations[pNat] {
			rawPts += 1
		}
		if mgrEra != "" && pEra != "" && pEra == mgrEra {
			rawPts += 1
		}
	}
	// Scale so 3–4 matching players already feel great, capping cleanly at +8.
	chemBoost = int(math.Min(8.0, math.Round(float64(rawPts)*0.65)))
	if chemBoost < 0 {
		chemBoost = 0
	}

	if activeTactic == mgr.SignatureStyle {
		styleEdge = 1.35
		drainMult = 0.96
		// Balanced master coaches (Ancelotti, Scaloni, Ferreira, Del Bosque, Inzaghi)
		// recover half of balanced's ceiling penalty when squad chemistry resonates.
		if activeTactic == TacticBalanced && chemBoost >= 4 {
			balOffset = 0.5
		}
	} else if activeTactic == TacticBalanced {
		styleEdge = 0.25
	}

	return chemBoost, styleEdge, drainMult, balOffset
}
