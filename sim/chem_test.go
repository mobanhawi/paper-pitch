package main

import "testing"

func TestMixedSquadChemistryCalibrationNoSaturation(t *testing.T) {
	// Realistic mixed XI on standard 4-3-3 pitch coords (yBlue 8..42, ~60-69 overall chem):
	// scattered era links + one small club+country triangle in attack, isolated defenders.
	team := makeUniformXI("MixedXI", 84, 80, 80, 80, 80, 80, 80, 84)
	coords := [][2]float64{
		{50, 8},  // 0 GK
		{14, 19}, // 1 LB
		{38, 18}, // 2 CB
		{62, 18}, // 3 CB
		{86, 19}, // 4 RB
		{50, 31}, // 5 CDM
		{25, 31}, // 6 CM
		{75, 31}, // 7 CAM
		{16, 42}, // 8 LW
		{84, 42}, // 9 RW
		{50, 42}, // 10 ST
	}
	clubs := []string{
		"Bayern Munich", "AC Milan", "Arsenal", "PSG", "Inter Milan",
		"Manchester City", "Liverpool", "Al Ahly", "Liverpool", "Al Ahly", "Al Ahly",
	}
	nations := []string{
		"Germany", "France", "England", "Morocco", "Italy",
		"Spain", "Egypt", "Egypt", "Colombia", "Egypt", "Egypt",
	}
	eras := []string{
		"modern", "modern", "modern", "modern", "2010s",
		"modern", "modern", "modern", "modern", "modern", "modern",
	}
	for i := range team.Players {
		team.Players[i].X = coords[i][0]
		team.Players[i].Y = coords[i][1]
		team.Players[i].Club = clubs[i]
		team.Players[i].Nation = nations[i]
		team.Players[i].Era = eras[i]
	}

	recalc := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{team}})
	r := recalc.Teams[0].Ratings
	t.Logf("MixedXI chem: overall=%d (pos=%d country=%d club=%d golden=%v/%s) ATT=%d DEF=%d links=%d",
		r.Chemistry, r.ChemPosition, r.ChemCountry, r.ChemClub, r.GoldenGenBonus, r.GoldenGenEra,
		r.AttChem, r.DefChem, len(recalc.Teams[0].ChemLinks))

	if r.Chemistry < 58 || r.Chemistry > 75 {
		t.Errorf("expected mixed squad overall chem in [58..75], got %d", r.Chemistry)
	}
	if r.AttChem == 100 && r.DefChem == 100 {
		t.Errorf("mixed squad must not saturate both ATT_CHEM and DEF_CHEM at 100 (got ATT=%d DEF=%d)", r.AttChem, r.DefChem)
	}
	if r.AttChem >= 100 {
		t.Errorf("expected mixed squad ATT_CHEM < 100, got %d", r.AttChem)
	}
	if r.DefChem >= 95 {
		t.Errorf("expected mixed squad DEF_CHEM < 95, got %d", r.DefChem)
	}
	if r.AttChem <= r.DefChem+8 {
		t.Errorf("expected Al Ahly/Egypt attacking cluster ATT_CHEM (%d) to beat mixed DEF_CHEM (%d) by >8", r.AttChem, r.DefChem)
	}

	// Verify ChemistryLink.Unit is always populated with att|def|mid
	if len(recalc.Teams[0].ChemLinks) == 0 {
		t.Fatalf("expected non-empty ChemLinks on MixedXI")
	}
	for idx, lk := range recalc.Teams[0].ChemLinks {
		switch lk.Unit {
		case "att", "def", "mid":
		default:
			t.Errorf("ChemLinks[%d] has invalid Unit=%q (kind=%s label=%s)", idx, lk.Unit, lk.Kind, lk.Label)
		}
	}

	// Also verify a completely scattered era-heavy XI (~60s chem) does NOT saturate ATT/DEF
	scattered := makeUniformXI("EraScattered", 84, 80, 80, 80, 80, 80, 80, 84)
	dClubs := []string{"Ajax", "Porto", "Napoli", "Lyon", "Sevilla", "Roma", "Inter", "Benfica", "Dortmund", "Atletico", "Monaco"}
	dNations := []string{"Netherlands", "Portugal", "Italy", "France", "Spain", "Spain", "Argentina", "Brazil", "Germany", "Brazil", "France"}
	for i := range scattered.Players {
		scattered.Players[i].X = coords[i][0]
		scattered.Players[i].Y = coords[i][1]
		scattered.Players[i].Club = dClubs[i]
		scattered.Players[i].Nation = dNations[i]
		scattered.Players[i].Era = "modern"
	}
	sr := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{scattered}}).Teams[0].Ratings
	t.Logf("EraScattered chem: overall=%d ATT=%d DEF=%d golden=%v", sr.Chemistry, sr.AttChem, sr.DefChem, sr.GoldenGenBonus)
	if sr.AttChem >= 85 || sr.DefChem >= 85 {
		t.Errorf("expected era-scattered mixed XI to stay below 85 unit chem, got ATT=%d DEF=%d", sr.AttChem, sr.DefChem)
	}
}

func TestTightPitchAdjacencyAndNoGKToSTLink(t *testing.T) {
	gk := ResolvedPlayer{AssignedPos: "GK", AssignedRole: RoleGK, X: 50, Y: 8}
	cb := ResolvedPlayer{AssignedPos: "CB", AssignedRole: RoleDEF, X: 38, Y: 18}
	lb := ResolvedPlayer{AssignedPos: "LB", AssignedRole: RoleDEF, X: 14, Y: 19}
	rb := ResolvedPlayer{AssignedPos: "RB", AssignedRole: RoleDEF, X: 86, Y: 19}
	st := ResolvedPlayer{AssignedPos: "ST", AssignedRole: RoleFWD, X: 50, Y: 42}

	if !areAdjacentOnPitch(gk, cb) {
		t.Errorf("expected GK (50,8) and CB (38,18) to be adjacent (dist ~15.6)")
	}
	if !areAdjacentOnPitch(lb, cb) {
		t.Errorf("expected LB (14,19) and CB (38,18) to be adjacent (dist ~24.0)")
	}
	if areAdjacentOnPitch(gk, st) {
		t.Errorf("expected GK (50,8) and ST (50,42) NOT to be adjacent (dist 34 > 32)")
	}
	if areAdjacentOnPitch(lb, rb) {
		t.Errorf("expected LB (14,19) and RB (86,19) NOT to be adjacent (dist 72 > 32)")
	}

	// Ensure era-only link across >32 distance is omitted from visual ChemLinks
	team := ResolvedTeam{
		Name: "EraGap",
		Players: []ResolvedPlayer{
			{ID: "gk", Name: "Keeper", AssignedPos: "GK", AssignedRole: RoleGK, NaturalPos: "GK", NaturalRole: RoleGK, Club: "ClubA", Nation: "NatA", Era: "2000s", X: 50, Y: 8, OVR: 85, PositionFit: 1.0},
			{ID: "st", Name: "Striker", AssignedPos: "ST", AssignedRole: RoleFWD, NaturalPos: "ST", NaturalRole: RoleFWD, Club: "ClubB", Nation: "NatB", Era: "2000s", X: 50, Y: 42, OVR: 85, PositionFit: 1.0},
		},
	}
	res := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{team}}).Teams[0]
	if len(res.ChemLinks) != 0 {
		t.Errorf("expected no cross-half era-only link between GK and ST, got %+v", res.ChemLinks)
	}
	if res.Players[0].ChemPips != 0 || res.Players[1].ChemPips != 0 {
		t.Errorf("expected isolated GK & ST to have 0 ChemPips, got %d and %d", res.Players[0].ChemPips, res.Players[1].ChemPips)
	}
}

func TestPerPlayerChemPipsAndStrongVsWeakUnit(t *testing.T) {
	team := ResolvedTeam{
		Name: "PipsCheck",
		Players: []ResolvedPlayer{
			// 0, 1, 2: tight Al Ahly + Egypt + 2000s attacking triangle (fit=1.0, each has 2*(3+2+1)=12 adj pts -> 3 gold pips)
			{ID: "st", Name: "Moteab", AssignedPos: "ST", AssignedRole: RoleFWD, NaturalPos: "ST", NaturalRole: RoleFWD, Club: "Al Ahly", Nation: "Egypt", Era: "2000s", X: 50, Y: 42, OVR: 84, PositionFit: 1.0},
			{ID: "cam", Name: "Aboutrika", AssignedPos: "CAM", AssignedRole: RoleMID, NaturalPos: "CAM", NaturalRole: RoleMID, Club: "Al Ahly", Nation: "Egypt", Era: "2000s", X: 62, Y: 31, OVR: 88, PositionFit: 1.0},
			{ID: "cm", Name: "Barakat", AssignedPos: "CM", AssignedRole: RoleMID, NaturalPos: "CM", NaturalRole: RoleMID, Club: "Al Ahly", Nation: "Egypt", Era: "2000s", X: 38, Y: 31, OVR: 85, PositionFit: 1.0},
			// 3, 4: emerald club+era pair (pts = 4 -> 2 emerald pips)
			{ID: "cb1", Name: "Def A", AssignedPos: "CB", AssignedRole: RoleDEF, NaturalPos: "CB", NaturalRole: RoleDEF, Club: "Arsenal", Nation: "France", Era: "modern", X: 38, Y: 18, OVR: 84, PositionFit: 1.0},
			{ID: "cb2", Name: "Def B", AssignedPos: "CB", AssignedRole: RoleDEF, NaturalPos: "CB", NaturalRole: RoleDEF, Club: "Arsenal", Nation: "Brazil", Era: "modern", X: 62, Y: 18, OVR: 84, PositionFit: 1.0},
			// 5, 6: amber era-only adjacent pair (pts = 1 -> 1 amber pip)
			{ID: "lb", Name: "LB A", AssignedPos: "LB", AssignedRole: RoleDEF, NaturalPos: "LB", NaturalRole: RoleDEF, Club: "Porto", Nation: "Mexico", Era: "90s", X: 14, Y: 19, OVR: 80, PositionFit: 1.0},
			{ID: "lw", Name: "LW A", AssignedPos: "LW", AssignedRole: RoleFWD, NaturalPos: "LW", NaturalRole: RoleFWD, Club: "Ajax", Nation: "Poland", Era: "90s", X: 14, Y: 42, OVR: 80, PositionFit: 1.0},
			// 7: isolated defender (0 links -> 0 red pips)
			{ID: "rb", Name: "Isolated RB", AssignedPos: "RB", AssignedRole: RoleDEF, NaturalPos: "RB", NaturalRole: RoleDEF, Club: "Celtic", Nation: "Scotland", Era: "classic", X: 86, Y: 19, OVR: 80, PositionFit: 1.0},
			// 8: severe OOP GK placed as striker right beside the Al Ahly triangle (fit=0.45 -> 0 red pips)
			{ID: "oopgk", Name: "OOP Keeper", AssignedPos: "ST", AssignedRole: RoleFWD, NaturalPos: "GK", NaturalRole: RoleGK, Club: "Al Ahly", Nation: "Egypt", Era: "2000s", X: 54, Y: 42, OVR: 84, PositionFit: 0.45},
		},
	}

	res := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{team}}).Teams[0]
	byID := make(map[string]ResolvedPlayer)
	for _, p := range res.Players {
		byID[p.ID] = p
	}

	if byID["st"].ChemPips != 3 || byID["cam"].ChemPips != 3 || byID["cm"].ChemPips != 3 {
		t.Errorf("expected Al Ahly/Egypt triangle to have 3 ChemPips, got st=%d cam=%d cm=%d",
			byID["st"].ChemPips, byID["cam"].ChemPips, byID["cm"].ChemPips)
	}
	if byID["cb1"].ChemPips != 2 || byID["cb2"].ChemPips != 2 {
		t.Errorf("expected Arsenal club+era CB pair to have 2 ChemPips, got cb1=%d cb2=%d",
			byID["cb1"].ChemPips, byID["cb2"].ChemPips)
	}
	if byID["lb"].ChemPips != 1 || byID["lw"].ChemPips != 1 {
		t.Errorf("expected era-only pair to have 1 ChemPip, got lb=%d lw=%d",
			byID["lb"].ChemPips, byID["lw"].ChemPips)
	}
	if byID["rb"].ChemPips != 0 {
		t.Errorf("expected isolated RB to have 0 ChemPips, got %d", byID["rb"].ChemPips)
	}
	if byID["oopgk"].ChemPips != 0 {
		t.Errorf("expected severe OOP GK-at-ST to have 0 ChemPips, got %d", byID["oopgk"].ChemPips)
	}
	if byID["st"].ChemScore <= byID["rb"].ChemScore+30 {
		t.Errorf("expected 3-pip ST ChemScore (%d) >> isolated RB ChemScore (%d)",
			byID["st"].ChemScore, byID["rb"].ChemScore)
	}
	if byID["oopgk"].ChemScore >= byID["st"].ChemScore-25 {
		t.Errorf("expected OOP GK ChemScore (%d) << natural ST ChemScore (%d)",
			byID["oopgk"].ChemScore, byID["st"].ChemScore)
	}

	// Verify strong club+country full XI hits 100 total and 90+ ATT/DEF
	full := makeUniformXI("FullAhly", 85, 80, 80, 80, 80, 80, 80, 85)
	for i := range full.Players {
		full.Players[i].Club = "Al Ahly"
		full.Players[i].Nation = "Egypt"
		full.Players[i].Era = "2000s"
		full.Players[i].X = float64(15 + (i%4)*22)
		full.Players[i].Y = float64(10 + (i/4)*11)
	}
	fr := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{full}}).Teams[0]
	if fr.Ratings.Chemistry != 100 || fr.Ratings.AttChem < 90 || fr.Ratings.DefChem < 90 {
		t.Errorf("expected full Al Ahly/Egypt/2000s XI to hit 100 total and 90+ units, got total=%d att=%d def=%d",
			fr.Ratings.Chemistry, fr.Ratings.AttChem, fr.Ratings.DefChem)
	}
}

func TestEqualClubOrNationAndStrongerWhenBothMatch(t *testing.T) {
	makePair := func(clubA, natA, clubB, natB string) ResolvedTeam {
		return ResolvedTeam{
			Name: "PairTest",
			Players: []ResolvedPlayer{
				{ID: "p1", Name: "Player One", AssignedPos: "CB", AssignedRole: RoleDEF, NaturalPos: "CB", NaturalRole: RoleDEF, Club: clubA, Nation: natA, Era: "modern", X: 38, Y: 18, OVR: 84, PositionFit: 1.0},
				{ID: "p2", Name: "Player Two", AssignedPos: "CB", AssignedRole: RoleDEF, NaturalPos: "CB", NaturalRole: RoleDEF, Club: clubB, Nation: natB, Era: "modern", X: 62, Y: 18, OVR: 84, PositionFit: 1.0},
			},
		}
	}

	clubOnly := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{makePair("Arsenal", "France", "Arsenal", "Brazil")}}).Teams[0]
	nationOnly := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{makePair("Arsenal", "France", "Liverpool", "France")}}).Teams[0]
	both := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{makePair("Arsenal", "France", "Arsenal", "France")}}).Teams[0]

	if clubOnly.Ratings.Chemistry != nationOnly.Ratings.Chemistry {
		t.Errorf("expected Club-only chem (%d) == Nation-only chem (%d)", clubOnly.Ratings.Chemistry, nationOnly.Ratings.Chemistry)
	}
	if clubOnly.ChemLinks[0].Weight != nationOnly.ChemLinks[0].Weight || clubOnly.ChemLinks[0].Weight != 4 {
		t.Errorf("expected Club-only and Nation-only (+era) link weights both == 4, got club=%d nation=%d",
			clubOnly.ChemLinks[0].Weight, nationOnly.ChemLinks[0].Weight)
	}
	if both.Ratings.Chemistry <= clubOnly.Ratings.Chemistry || both.ChemLinks[0].Weight != 8 {
		t.Errorf("expected Club+Nation (+era) chem (%d, w=%d) > Club-only (%d, w=%d)",
			both.Ratings.Chemistry, both.ChemLinks[0].Weight, clubOnly.Ratings.Chemistry, clubOnly.ChemLinks[0].Weight)
	}
	if both.ChemLinks[0].Kind != "perfect" {
		t.Errorf("expected perfect kind for same Club+Nation, got %q", both.ChemLinks[0].Kind)
	}
}

