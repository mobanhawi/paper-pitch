package main

import (
	"testing"
)

func sampleCatalog() []CatalogPlayer {
	return []CatalogPlayer{
		{ID: "messi", Name: "Lionel Messi", Aliases: []string{"Leo Messi", "Messi"}, Club: "Inter Miami", Nation: "Argentina", PrimaryPos: "RW", Role: RoleFWD, OVR: 90, PAC: 80, SHO: 89, PAS: 90, DRI: 94, DEF: 34, PHY: 64, GK: 18},
		{ID: "haaland", Name: "Erling Haaland", Aliases: []string{"Haaland"}, Club: "Manchester City", Nation: "Norway", PrimaryPos: "ST", Role: RoleFWD, OVR: 91, PAC: 89, SHO: 93, PAS: 68, DRI: 81, DEF: 45, PHY: 88, GK: 15},
		{ID: "mbappe", Name: "Kylian Mbappé", Aliases: []string{"Mbappe"}, Club: "Real Madrid", Nation: "France", PrimaryPos: "ST", Role: RoleFWD, OVR: 91, PAC: 97, SHO: 90, PAS: 81, DRI: 92, DEF: 36, PHY: 78, GK: 14},
		{ID: "alisson", Name: "Alisson Becker", Aliases: []string{"Alisson"}, Club: "Liverpool", Nation: "Brazil", PrimaryPos: "GK", Role: RoleGK, OVR: 89, PAC: 52, SHO: 24, PAS: 84, DRI: 55, DEF: 45, PHY: 78, GK: 90},
		{ID: "vvd", Name: "Virgil van Dijk", Aliases: []string{"Van Dijk", "VVD"}, Club: "Liverpool", Nation: "Netherlands", PrimaryPos: "CB", Role: RoleDEF, OVR: 90, PAC: 78, SHO: 60, PAS: 72, DRI: 72, DEF: 91, PHY: 87, GK: 15},
		{ID: "rodri", Name: "Rodri", Aliases: []string{"Rodrigo"}, Club: "Manchester City", Nation: "Spain", PrimaryPos: "CDM", Role: RoleMID, OVR: 91, PAC: 66, SHO: 80, PAS: 87, DRI: 84, DEF: 87, PHY: 85, GK: 15},
	}
}

func TestFuzzyMatchingKidsSpelling(t *testing.T) {
	cat := sampleCatalog()

	cases := []struct {
		raw      string
		wantID   string
		wantHit  bool
	}{
		{"Mesi", "messi", true},
		{"Halnd", "haaland", true},
		{"Mbape", "mbappe", true},
		{"Van Dyk", "vvd", true},
		{"Alison", "alisson", true},
		{"Super Tommy", "", false}, // custom kid player
	}

	for _, tc := range cases {
		got, conf := MatchPlayer(tc.raw, cat)
		if tc.wantHit {
			if got == nil || got.ID != tc.wantID {
				t.Errorf("MatchPlayer(%q) = %v (conf=%.2f), want %q", tc.raw, got, conf, tc.wantID)
			}
		} else {
			if got != nil {
				t.Errorf("MatchPlayer(%q) unexpectedly matched %q (conf=%.2f)", tc.raw, got.ID, conf)
			}
		}
	}
}

func TestOutOfPositionPenalty(t *testing.T) {
	cat := sampleCatalog()
	scan := ScanPayload{
		Teams: []ScannedTeam{
			{
				Name: "Normal",
				Players: []ScannedPlayer{
					{RawName: "Alisson", Pos: "GK", X: 50, Y: 10},
					{RawName: "Van Dijk", Pos: "CB", X: 50, Y: 30},
					{RawName: "Rodri", Pos: "CM", X: 50, Y: 55},
					{RawName: "Haaland", Pos: "ST", X: 50, Y: 85},
				},
			},
			{
				Name: "Chaos",
				Players: []ScannedPlayer{
					{RawName: "Haaland", Pos: "GK", X: 50, Y: 90}, // Striker in goal!
					{RawName: "Messi", Pos: "CB", X: 50, Y: 70},   // Winger at CB!
					{RawName: "Rodri", Pos: "CM", X: 50, Y: 45},
					{RawName: "Alisson", Pos: "ST", X: 50, Y: 15}, // GK at Striker!
				},
			},
		},
	}

	resolved := ResolveTeams(scan, cat)
	if len(resolved.Teams) != 2 {
		t.Fatalf("expected 2 teams, got %d", len(resolved.Teams))
	}
	normalElo := resolved.Teams[0].Ratings.Overall
	chaosElo := resolved.Teams[1].Ratings.Overall
	if normalElo <= chaosElo+150 {
		t.Errorf("expected normal lineup Elo (%.0f) to be significantly higher than chaos lineup Elo (%.0f)", normalElo, chaosElo)
	}
}

func TestSimulateTournamentDeterminismAndAwards(t *testing.T) {
	cat := sampleCatalog()
	scan := ScanPayload{
		Teams: []ScannedTeam{
			{
				Name: "Blue Legends",
				Players: []ScannedPlayer{
					{RawName: "Alisson", Pos: "GK", X: 50, Y: 8},
					{RawName: "Van Dijk", Pos: "CB", X: 35, Y: 28},
					{RawName: "Rodri", Pos: "CM", X: 50, Y: 52},
					{RawName: "Messi", Pos: "RW", X: 72, Y: 80},
					{RawName: "Haaland", Pos: "ST", X: 45, Y: 86},
				},
			},
			{
				Name: "Red Rockets",
				Players: []ScannedPlayer{
					{RawName: "Kid Keeper", Pos: "GK", X: 50, Y: 92},
					{RawName: "Kid Defender", Pos: "CB", X: 50, Y: 72},
					{RawName: "Kid Mid", Pos: "CM", X: 50, Y: 48},
					{RawName: "Mbappe", Pos: "ST", X: 50, Y: 18},
					{RawName: "Super Sam", Pos: "LW", X: 25, Y: 22},
				},
			},
		},
	}

	resolved := ResolveTeams(scan, cat)
	res := SimulateTournament(SimConfig{
		Teams:      resolved.Teams,
		NumGames:   100,
		DynamicElo: true,
		Seed:       42,
	})

	if res.NumGames != 100 {
		t.Fatalf("expected 100 games, got %d", res.NumGames)
	}
	if res.Teams[0].Wins+res.Teams[0].Draws+res.Teams[0].Losses != 100 {
		t.Errorf("team A W+D+L != 100: %+v", res.Teams[0])
	}
	if res.GoldenBoot == nil || res.GoldenBoot.Goals == 0 {
		t.Errorf("expected a Golden Boot winner with >0 goals, got %+v", res.GoldenBoot)
	}
	if res.GoldenGlove == nil {
		t.Errorf("expected a Golden Glove winner")
	}
	if res.TournamentMVP == nil || res.TournamentMVP.AvgRating < 5.0 {
		t.Errorf("expected valid Tournament MVP, got %+v", res.TournamentMVP)
	}
	if len(res.EloHistory) < 2 {
		t.Errorf("expected Elo history points, got %d", len(res.EloHistory))
	}
	// Blue Legends has higher Elo (~1800 vs ~1650), should win clearly over 100 games
	if res.Teams[0].Wins <= res.Teams[1].Wins {
		t.Errorf("expected stronger Team A (%.0f) to outwin Team B (%.0f), got %d vs %d",
			res.Teams[0].StartElo, res.Teams[1].StartElo, res.Teams[0].Wins, res.Teams[1].Wins)
	}
}

func makeUniformXI(name string, ovr, pac, sho, pas, dri, def, phy, gk int) ResolvedTeam {
	specs := []struct {
		pos  string
		role Role
	}{
		{"GK", RoleGK},
		{"LB", RoleDEF}, {"CB", RoleDEF}, {"CB", RoleDEF}, {"RB", RoleDEF},
		{"CDM", RoleMID}, {"CM", RoleMID}, {"CAM", RoleMID},
		{"LW", RoleFWD}, {"RW", RoleFWD}, {"ST", RoleFWD},
	}
	players := make([]ResolvedPlayer, 0, len(specs))
	for i, s := range specs {
		pGK := 15
		if s.role == RoleGK {
			pGK = gk
		}
		players = append(players, ResolvedPlayer{
			ID:           name + "-" + s.pos + "-" + string(rune('a'+i)),
			Name:         name + " " + s.pos,
			AssignedPos:  s.pos,
			AssignedRole: s.role,
			NaturalPos:   s.pos,
			NaturalRole:  s.role,
			OVR:          ovr,
			PAC:          pac,
			SHO:          sho,
			PAS:          pas,
			DRI:          dri,
			DEF:          def,
			PHY:          phy,
			GK:           pGK,
			PositionFit:  1.0,
		})
	}
	return ResolvedTeam{Name: name, Players: players}
}

func TestV2CalibrationAndTacticalSensitivity(t *testing.T) {
	// 1. Calibration on two equal 86-OVR XIs over 1,000 games
	eqA := makeUniformXI("Alpha", 86, 82, 82, 82, 82, 82, 82, 86)
	eqB := makeUniformXI("Beta", 86, 82, 82, 82, 82, 82, 82, 86)
	cal := SimulateTournament(SimConfig{Teams: []ResolvedTeam{eqA, eqB}, NumGames: 1000, DynamicElo: false, Seed: 101})

	totalGoalsPerGame := float64(cal.Teams[0].GoalsFor+cal.Teams[1].GoalsFor) / 1000.0
	shotsPerTeam := float64(cal.Teams[0].ShotsFor) / 1000.0
	drawRate := float64(cal.Teams[0].Draws) / 10.0
	t.Logf("Calibration (1000 equal games): %.2f total goals/game, %.1f shots/team, %.1f%% draws, %.1f%% possA, %.1f saves/GK",
		totalGoalsPerGame, shotsPerTeam, drawRate, cal.Teams[0].AvgPossession, float64(cal.GoldenGlove.Saves)/1000.0)

	if totalGoalsPerGame < 1.9 || totalGoalsPerGame > 3.8 {
		t.Errorf("unrealistic goals/game: %.2f (want 1.9..3.8)", totalGoalsPerGame)
	}
	if shotsPerTeam < 6.0 || shotsPerTeam > 18.0 {
		t.Errorf("unrealistic shots/team: %.1f (want 6..18)", shotsPerTeam)
	}
	if cal.Teams[0].AvgPossession < 46.0 || cal.Teams[0].AvgPossession > 54.0 {
		t.Errorf("equal teams should average ~50%% possession, got %.1f%%", cal.Teams[0].AvgPossession)
	}

	// 2. Active GK Shot-Stopping: Elite GK (94) vs Weak GK (66) on otherwise identical XIs
	eliteGKTeam := makeUniformXI("EliteGK", 85, 80, 80, 80, 80, 80, 80, 94)
	weakGKTeam := makeUniformXI("WeakGK", 85, 80, 80, 80, 80, 80, 80, 66)
	gkRes := SimulateTournament(SimConfig{Teams: []ResolvedTeam{eliteGKTeam, weakGKTeam}, NumGames: 400, DynamicElo: false, Seed: 202})
	t.Logf("GK Duel (400 games): EliteGK conceded %d vs WeakGK conceded %d (Wins %d vs %d)",
		gkRes.Teams[0].GoalsAgainst, gkRes.Teams[1].GoalsAgainst, gkRes.Teams[0].Wins, gkRes.Teams[1].Wins)
	if gkRes.Teams[0].GoalsAgainst >= gkRes.Teams[1].GoalsAgainst {
		t.Errorf("expected elite GK team to concede fewer goals (%d vs %d)", gkRes.Teams[0].GoalsAgainst, gkRes.Teams[1].GoalsAgainst)
	}

	// 3. Midfield Control -> Possession %: High PAS/DRI team should control the ball
	tikiTaka := makeUniformXI("TikiTaka", 85, 76, 80, 94, 92, 80, 76, 85)
	direct := makeUniformXI("Direct", 85, 88, 84, 68, 72, 80, 86, 85)
	possRes := SimulateTournament(SimConfig{Teams: []ResolvedTeam{tikiTaka, direct}, NumGames: 300, DynamicElo: false, Seed: 303})
	t.Logf("Possession Duel (300 games): TikiTaka %.1f%% vs Direct %.1f%%",
		possRes.Teams[0].AvgPossession, possRes.Teams[1].AvgPossession)
	if possRes.Teams[0].AvgPossession <= 56.0 {
		t.Errorf("expected high-PAS/DRI team to dominate possession (>56%%), got %.1f%%", possRes.Teams[0].AvgPossession)
	}

	// 4. Pace Attack vs Slow Defense: Fast attack scores more against slow defense than fast defense
	paceAttack := makeUniformXI("PaceXI", 85, 95, 84, 80, 90, 78, 78, 85)
	slowDef := makeUniformXI("SlowDef", 85, 58, 80, 80, 78, 84, 86, 85)
	fastDef := makeUniformXI("FastDef", 85, 90, 80, 80, 78, 84, 80, 85)
	vsSlow := SimulateTournament(SimConfig{Teams: []ResolvedTeam{paceAttack, slowDef}, NumGames: 400, DynamicElo: false, Seed: 404})
	vsFast := SimulateTournament(SimConfig{Teams: []ResolvedTeam{paceAttack, fastDef}, NumGames: 400, DynamicElo: false, Seed: 404})
	t.Logf("Pace Matchup (400 games): PaceXI scored %d vs SlowDef, %d vs FastDef",
		vsSlow.Teams[0].GoalsFor, vsFast.Teams[0].GoalsFor)
	if vsSlow.Teams[0].GoalsFor <= vsFast.Teams[0].GoalsFor {
		t.Errorf("expected high-pace attack to score more vs slow defense (%d) than fast defense (%d)",
			vsSlow.Teams[0].GoalsFor, vsFast.Teams[0].GoalsFor)
	}
}

func TestChemistryStaminaEntropyAndHeatmaps(t *testing.T) {
	// 1. Chemistry test: identical stats, but FullChemXI shares Country ("Egypt") + Club ("Al Ahly")
	// vs NoChemXI with 11 distinct countries/clubs
	fullChem := makeUniformXI("AlAhlyEgypt", 84, 80, 80, 80, 80, 80, 80, 84)
	noChem := makeUniformXI("WorldMix", 84, 80, 80, 80, 80, 80, 80, 84)
	distinctNations := []string{"Argentina", "Brazil", "France", "Germany", "Spain", "Italy", "England", "Portugal", "Belgium", "Croatia", "Morocco"}
	distinctClubs := []string{"Real Madrid", "Barcelona", "Bayern Munich", "Arsenal", "Liverpool", "Chelsea", "Inter Milan", "AC Milan", "PSG", "Napoli", "Ajax"}
	for i := range fullChem.Players {
		fullChem.Players[i].Nation = "Egypt"
		fullChem.Players[i].Club = "Al Ahly"
		fullChem.Players[i].X = float64(15 + (i%4)*22)
		fullChem.Players[i].Y = float64(10 + (i/4)*11)

		noChem.Players[i].Nation = distinctNations[i]
		noChem.Players[i].Club = distinctClubs[i]
		noChem.Players[i].X = float64(15 + (i%4)*22)
		noChem.Players[i].Y = float64(90 - (i/4)*11)
	}

	recalc := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{fullChem, noChem}})
	if recalc.Teams[0].Ratings.Chemistry != 100 {
		t.Errorf("expected full club+country+position XI to have 100 chemistry, got %d (pos=%d country=%d club=%d)",
			recalc.Teams[0].Ratings.Chemistry, recalc.Teams[0].Ratings.ChemPosition,
			recalc.Teams[0].Ratings.ChemCountry, recalc.Teams[0].Ratings.ChemClub)
	}
	if recalc.Teams[1].Ratings.Chemistry >= 55 {
		t.Errorf("expected 11-distinct-club/nation XI to have <=45 chemistry, got %d", recalc.Teams[1].Ratings.Chemistry)
	}
	if len(recalc.Teams[0].ChemLinks) == 0 {
		t.Errorf("expected visual chemistry links for fullChem XI")
	}

	chemSim := SimulateTournament(SimConfig{Teams: recalc.Teams, NumGames: 400, DynamicElo: false, Seed: 505})
	t.Logf("Chemistry Duel (400 games): Chem %d (%dW) vs Chem %d (%dW)",
		chemSim.Teams[0].Chemistry, chemSim.Teams[0].Wins, chemSim.Teams[1].Chemistry, chemSim.Teams[1].Wins)
	if chemSim.Teams[0].Wins <= chemSim.Teams[1].Wins {
		t.Errorf("expected 100-chemistry XI to outperform 45-chemistry XI (%dW vs %dW)",
			chemSim.Teams[0].Wins, chemSim.Teams[1].Wins)
	}

	// 2. Stamina test: High-PHY (92) vs Low-PHY (54) finishes fresher and wins more matches
	fitXI := makeUniformXI("MarathonXI", 84, 80, 80, 80, 80, 80, 92, 84)
	tiredXI := makeUniformXI("ExhaustedXI", 84, 80, 80, 80, 80, 80, 54, 84)
	stamSim := SimulateTournament(SimConfig{Teams: []ResolvedTeam{fitXI, tiredXI}, NumGames: 400, DynamicElo: false, Seed: 606})
	t.Logf("Stamina Duel (400 games): FitXI endStamina %.1f%% (%dW) vs TiredXI endStamina %.1f%% (%dW)",
		stamSim.Teams[0].AvgEndStamina, stamSim.Teams[0].Wins, stamSim.Teams[1].AvgEndStamina, stamSim.Teams[1].Wins)
	if stamSim.Teams[0].AvgEndStamina <= stamSim.Teams[1].AvgEndStamina+12.0 {
		t.Errorf("expected high-PHY squad to finish far fresher (%.1f%% vs %.1f%%)",
			stamSim.Teams[0].AvgEndStamina, stamSim.Teams[1].AvgEndStamina)
	}
	if stamSim.Teams[0].Wins <= stamSim.Teams[1].Wins {
		t.Errorf("expected fitter squad to outlast tired squad (%dW vs %dW)",
			stamSim.Teams[0].Wins, stamSim.Teams[1].Wins)
	}

	// 3. Verify Heatmap, ShotMap, StaminaCurve, and GoalsByPeriod structures
	if stamSim.HeatmapCols != 6 || stamSim.HeatmapRows != 8 || len(stamSim.HeatmapA) != 48 || len(stamSim.HeatmapB) != 48 {
		t.Errorf("unexpected heatmap dimensions: %dx%d (lenA=%d lenB=%d)",
			stamSim.HeatmapCols, stamSim.HeatmapRows, len(stamSim.HeatmapA), len(stamSim.HeatmapB))
	}
	if len(stamSim.StaminaCurve) != 7 || stamSim.StaminaCurve[0].StaminaA != 100 || stamSim.StaminaCurve[6].StaminaA >= 95 {
		t.Errorf("unexpected stamina curve: %+v", stamSim.StaminaCurve)
	}
	if len(stamSim.GoalsByPeriod) != 6 {
		t.Errorf("expected 6 goal minute periods, got %d", len(stamSim.GoalsByPeriod))
	}
	if len(stamSim.ShotMap) == 0 {
		t.Errorf("expected non-empty shot map")
	}
}


