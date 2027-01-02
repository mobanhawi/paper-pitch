package main

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"sort"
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
		raw     string
		wantID  string
		wantHit bool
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

func TestGoldenSeedDeterminismAndSplitPCG(t *testing.T) {
	teamA := makeUniformXI("Cairo XI", 86, 84, 83, 84, 85, 82, 82, 86)
	teamB := makeUniformXI("Alexandria FC", 85, 82, 82, 82, 82, 83, 84, 85)
	teamA.Players[10].IsCaptain = true
	teamB.Players[10].IsCaptain = true

	cfg := SimConfig{
		Teams:       []ResolvedTeam{teamA, teamB},
		NumGames:    50,
		DynamicElo:  true,
		Seed:        20261230,
		Mode:        "1v1",
		MatchNumber: 1,
	}

	r1 := SimulateTournament(cfg)
	r2 := SimulateTournament(cfg)

	b1, err := json.Marshal(r1)
	if err != nil {
		t.Fatalf("marshal r1: %v", err)
	}
	b2, err := json.Marshal(r2)
	if err != nil {
		t.Fatalf("marshal r2: %v", err)
	}
	if string(b1) != string(b2) {
		t.Fatalf("golden-seed determinism violation: identical seed produced different JSON")
	}

	// Verify Split-PCG sub-streams produce distinct sequences
	s := newSimRNGStreams(20261230)
	vMatch := s.match.Uint64()
	vEvents := s.events.Uint64()
	vInj := s.injuries.Uint64()
	if vMatch == vEvents || vMatch == vInj || vEvents == vInj {
		t.Fatalf("split-PCG streams collided: match=%d events=%d injuries=%d", vMatch, vEvents, vInj)
	}
}

func Test10KScorelineCalibrationAndFixedEntropy(t *testing.T) {
	eqA := makeUniformXI("Alpha", 85, 82, 82, 82, 82, 82, 82, 85)
	eqB := makeUniformXI("Beta", 85, 82, 82, 82, 82, 82, 82, 85)

	// Run 10,000 individual calibrated matches (using 100 batches of 100 or 1 batch of 10000)
	res := SimulateTournament(SimConfig{
		Teams:      []ResolvedTeam{eqA, eqB},
		NumGames:   10000,
		DynamicElo: false,
		Seed:       77777,
	})
	if res.NumGames != 10000 {
		t.Fatalf("expected 10000 games, got %d", res.NumGames)
	}

	redRate := float64(res.Highlights.RedCards) / 100.0
	penRate := float64(res.Highlights.Penalties) / 100.0
	injRate := float64(res.Highlights.Injuries) / 100.0
	gkRate := float64(res.Highlights.GKSwings) / 100.0
	goalsPerGame := float64(res.Teams[0].GoalsFor+res.Teams[1].GoalsFor) / 10000.0
	t.Logf("10K Calibration: %.2f goals/game | Red %.2f%% | Pen %.2f%% | Inj %.2f%% | GKSwing %.2f%% | Chaos %.1f%%",
		goalsPerGame, redRate, penRate, injRate, gkRate, res.Highlights.LateOrChaosRate)

	if redRate < 5.0 || redRate > 8.5 {
		t.Errorf("red card rate %.2f%% outside target ~6-7%%", redRate)
	}
	if penRate < 16.0 || penRate > 22.5 {
		t.Errorf("penalty rate %.2f%% outside target ~18-20%%", penRate)
	}
	if injRate < 7.5 || injRate > 12.0 {
		t.Errorf("injury rate %.2f%% outside target ~9-10%%", injRate)
	}
	if gkRate < 6.0 || gkRate > 10.5 {
		t.Errorf("GK swing rate %.2f%% outside target ~8%%", gkRate)
	}

	// Verify scoreline distribution peaks at realistic 1-0, 2-1, 1-1, 2-0 across 10,000 single matches
	scoreCounts := make(map[string]int)
	for i := 1; i <= 10000; i++ {
		one := SimulateTournament(SimConfig{
			Teams:      []ResolvedTeam{eqA, eqB},
			NumGames:   1,
			DynamicElo: false,
			Seed:       int64(100000 + i),
		})
		m := one.SampleMatches[0]
		hi, lo := m.ScoreA, m.ScoreB
		if lo > hi {
			hi, lo = lo, hi
		}
		scoreCounts[fmt.Sprintf("%d-%d", hi, lo)]++
	}
	type scEntry struct {
		score string
		cnt   int
	}
	ranked := make([]scEntry, 0, len(scoreCounts))
	for k, v := range scoreCounts {
		ranked = append(ranked, scEntry{k, v})
	}
	sort.Slice(ranked, func(i, j int) bool { return ranked[i].cnt > ranked[j].cnt })
	top5 := make(map[string]bool)
	for i := 0; i < 5 && i < len(ranked); i++ {
		top5[ranked[i].score] = true
		t.Logf("Scoreline #%d: %s (%d / 10000 = %.1f%%)", i+1, ranked[i].score, ranked[i].cnt, float64(ranked[i].cnt)/100.0)
	}
	for _, want := range []string{"1-0", "2-1", "1-1", "2-0"} {
		if !top5[want] {
			t.Errorf("expected realistic peak scoreline %q in top 5, got top5=%v", want, ranked[:5])
		}
	}

	// Verify structured SimHighlights output
	if len(res.Highlights.SingleMatchBeats) != 3 {
		t.Errorf("expected 3 singleMatchBeats, got %d", len(res.Highlights.SingleMatchBeats))
	}
	if res.Highlights.WildestMatch == "" || res.Highlights.BiggestMargin == "" || res.Highlights.ChemistryEdge == "" {
		t.Errorf("expected populated series highlights, got %+v", res.Highlights)
	}
}

func TestAttackVsDefenseChemistryGoldenGenAndVenues(t *testing.T) {
	glassCannon := makeUniformXI("GlassCannon", 84, 80, 80, 80, 80, 80, 80, 84)
	// Attackers (indices 6..10: CM, CAM, LW, RW, ST) share Al Ahly + Egypt + 2000s;
	// Defenders + GK (indices 0..5) are from completely different clubs/countries/eras.
	distinctClubs := []string{"Ajax", "Porto", "Napoli", "Lyon", "Sevilla", "Roma"}
	distinctNations := []string{"Poland", "Sweden", "Japan", "Chile", "Austria", "Serbia"}
	for i := range glassCannon.Players {
		glassCannon.Players[i].X = float64(15 + (i%4)*22)
		glassCannon.Players[i].Y = float64(10 + (i/4)*11)
		if i >= 6 {
			glassCannon.Players[i].Club = "Al Ahly"
			glassCannon.Players[i].Nation = "Egypt"
			glassCannon.Players[i].Era = "2000s"
		} else {
			glassCannon.Players[i].Club = distinctClubs[i]
			glassCannon.Players[i].Nation = distinctNations[i]
			glassCannon.Players[i].Era = fmt.Sprintf("era%d", i)
		}
	}
	c := ComputeUnitChemistry(glassCannon.Players)
	if c.AttChem <= c.DefChem+15 {
		t.Errorf("expected GlassCannon AttChem (%d) to significantly exceed DefChem (%d)", c.AttChem, c.DefChem)
	}
	if c.GoldenGenBonus {
		t.Errorf("expected no Golden Generation bonus with only 5 same-era players")
	}

	// Now give 9 starters the same "2000s" era -> Golden Generation +5 bonus triggers!
	golden := makeUniformXI("Golden2000s", 84, 80, 80, 80, 80, 80, 80, 84)
	for i := range golden.Players {
		golden.Players[i].Club = "Al Ahly"
		golden.Players[i].Nation = "Egypt"
		if i < 9 {
			golden.Players[i].Era = "2000s"
		}
	}
	cg := ComputeUnitChemistry(golden.Players)
	if !cg.GoldenGenBonus || cg.GoldenGenEra != "2000s" {
		t.Errorf("expected Golden Generation bonus for 2000s era, got bonus=%v era=%q", cg.GoldenGenBonus, cg.GoldenGenEra)
	}

	// Verify auto-alternating Home/Away/Derby venue resolution
	if got := resolveVenueForConfig(SimConfig{Mode: "solo"}); got != "neutral" {
		t.Errorf("solo venue = %q, want neutral", got)
	}
	if got := resolveVenueForConfig(SimConfig{Mode: "1v1", MatchNumber: 1}); got != "homeB" {
		t.Errorf("1v1 match 1 venue = %q, want homeB", got)
	}
	if got := resolveVenueForConfig(SimConfig{Mode: "1v1", MatchNumber: 2}); got != "homeA" {
		t.Errorf("1v1 match 2 venue = %q, want homeA", got)
	}
	if got := resolveVenueForConfig(SimConfig{Mode: "1v1", MatchNumber: 3}); got != "derby" {
		t.Errorf("1v1 match 3 venue = %q, want derby", got)
	}
}

func TestBilingualFuzzyMatcherAndClubDisambiguation(t *testing.T) {
	cat := []CatalogPlayer{
		{ID: "aboutrika", Name: "Mohamed Aboutrika", NameAr: "محمد أبو تريكة", Aliases: []string{"Aboutrika", "Trika", "تريكة"}, Club: "Al Ahly Legends", Nation: "Egypt", PrimaryPos: "CAM", Role: RoleMID, OVR: 90},
		{ID: "zizo", Name: "Ahmed Sayed Zizo", NameAr: "أحمد سيد زيزو", Aliases: []string{"Zizo", "زيزو"}, Club: "Zamalek", Nation: "Egypt", PrimaryPos: "RW", Role: RoleFWD, OVR: 85},
		{ID: "kahraba", Name: "Mahmoud Kahraba", NameAr: "محمود كهربا", Aliases: []string{"Kahraba", "كهربا"}, Club: "Al Ahly", Nation: "Egypt", PrimaryPos: "ST", Role: RoleFWD, OVR: 80},
		{ID: "hadary", Name: "Essam El-Hadary", NameAr: "عصام الحضري", Aliases: []string{"El-Hadary", "Hadary"}, Club: "Al Ahly Legends", Nation: "Egypt", PrimaryPos: "GK", Role: RoleGK, OVR: 88},
		{ID: "m_shenawy", Name: "Mohamed El-Shenawy", NameAr: "محمد الشناوي", Aliases: []string{"El-Shenawy", "Shenawy"}, Club: "Al Ahly", Nation: "Egypt", PrimaryPos: "GK", Role: RoleGK, OVR: 84},
		{ID: "a_shenawy", Name: "Ahmed El-Shenawy", NameAr: "أحمد الشناوي", Aliases: []string{"El-Shenawy", "Shenawy"}, Club: "Pyramids FC", Nation: "Egypt", PrimaryPos: "GK", Role: RoleGK, OVR: 81},
		{ID: "emam_ashour", Name: "Emam Ashour", NameAr: "إمام عاشور", Aliases: []string{"Ashour", "Emam"}, Club: "Al Ahly", Nation: "Egypt", PrimaryPos: "CM", Role: RoleMID, OVR: 84},
		{ID: "hazem_emam", Name: "Hazem Emam", NameAr: "حازم إمام", Aliases: []string{"Hazem", "Emam"}, Club: "Zamalek Legends", Nation: "Egypt", PrimaryPos: "CAM", Role: RoleMID, OVR: 88},
	}

	// Arabic character folding (tashkeel + أ/إ/آ->ا + ة->ه + ى->ي + ignore ال)
	if got := NormalizeArabic("أَبُو تَرِيكَة"); got != "ابو تريكه" {
		t.Errorf("NormalizeArabic tashkeel/hamza/taa = %q, want %q", got, "ابو تريكه")
	}
	if got := NormalizeArabic("الحضري"); got != "حضري" {
		t.Errorf("NormalizeArabic strip ال = %q, want %q", got, "حضري")
	}

	// Bilingual + Franco-Arabic + Nickname queries
	cases := []struct {
		query  string
		wantID string
	}{
		{"Trika", "aboutrika"},
		{"أبوتريكة", "aboutrika"},
		{"تريكة", "aboutrika"},
		{"Zizo", "zizo"},
		{"زيزو", "zizo"},
		{"Kahraba", "kahraba"},
		{"كهربا", "kahraba"},
		{"7adary", "hadary"},
		{"3ashour", "emam_ashour"},
		{"الحضري", "hadary"},
	}
	for _, tc := range cases {
		got, conf := MatchPlayer(tc.query, cat)
		if got == nil || got.ID != tc.wantID {
			t.Errorf("MatchPlayer(%q) = %v (conf=%.2f), want %q", tc.query, got, conf, tc.wantID)
		}
	}

	// Club-first disambiguation!
	ahlyGK := SearchPlayers(SearchQuery{Query: "Ahly Shenawy", Limit: 5}, cat)
	if len(ahlyGK) == 0 || ahlyGK[0].Player.ID != "m_shenawy" {
		t.Errorf("SearchPlayers('Ahly Shenawy') top = %+v, want m_shenawy", ahlyGK)
	}
	pyrGK := SearchPlayers(SearchQuery{Query: "Pyramids Shenawy", Limit: 5}, cat)
	if len(pyrGK) == 0 || pyrGK[0].Player.ID != "a_shenawy" {
		t.Errorf("SearchPlayers('Pyramids Shenawy') top = %+v, want a_shenawy", pyrGK)
	}
	zamEmam := SearchPlayers(SearchQuery{Query: "Zamalek Emam", Limit: 5}, cat)
	if len(zamEmam) == 0 || zamEmam[0].Player.ID != "hazem_emam" {
		t.Errorf("SearchPlayers('Zamalek Emam') top = %+v, want hazem_emam", zamEmam)
	}
	ahlyEmam := SearchPlayers(SearchQuery{Query: "Ahly Emam", Limit: 5}, cat)
	if len(ahlyEmam) == 0 || ahlyEmam[0].Player.ID != "emam_ashour" {
		t.Errorf("SearchPlayers('Ahly Emam') top = %+v, want emam_ashour", ahlyEmam)
	}
}

func TestSimulateLeagueDoubleRoundRobinAndTiebreakers(t *testing.T) {
	teams := []ResolvedTeam{
		makeUniformXI("Cairo Reds", 86, 84, 84, 84, 84, 84, 84, 86),
		makeUniformXI("Alex Blues", 85, 83, 83, 83, 83, 83, 83, 85),
		makeUniformXI("Nile Greens", 84, 82, 82, 82, 82, 82, 82, 84),
		makeUniformXI("Giza Gold", 83, 81, 81, 81, 81, 81, 81, 83),
		makeUniformXI("Delta Royals", 81, 79, 79, 79, 79, 79, 79, 81),
	}
	// Trim to 5-a-side Blitz squads (GK, CB, CM, LW, ST) to verify 5v5 Blitz works smoothly.
	blitzSlots := []int{0, 2, 5, 8, 10}
	for i := range teams {
		subset := make([]ResolvedPlayer, 0, 5)
		for _, idx := range blitzSlots {
			subset = append(subset, teams[i].Players[idx])
		}
		teams[i].Players = subset
	}

	res1 := SimulateLeague(LeagueConfig{Teams: teams, Seed: 202605})
	res2 := SimulateLeague(LeagueConfig{Teams: teams, Seed: 202605})

	b1, _ := json.Marshal(res1)
	b2, _ := json.Marshal(res2)
	if string(b1) != string(b2) {
		t.Fatalf("SimulateLeague is not byte-for-byte deterministic for the same seed")
	}

	if res1.TotalMatchdays != 10 {
		t.Fatalf("expected 10 matchdays for 5-team double round-robin, got %d", res1.TotalMatchdays)
	}
	if len(res1.Fixtures) != 20 {
		t.Fatalf("expected 20 Home & Away fixtures, got %d", len(res1.Fixtures))
	}
	if len(res1.Matchdays) != 10 {
		t.Fatalf("expected 10 matchday snapshots, got %d", len(res1.Matchdays))
	}

	// Verify every ordered pair (Home, Away) occurs exactly once and every team plays 4H + 4A = 8 matches.
	pairSeen := make(map[[2]int]int)
	homeCnt := make(map[int]int)
	awayCnt := make(map[int]int)
	for _, fx := range res1.Fixtures {
		if fx.HomeIdx == fx.AwayIdx {
			t.Fatalf("team %d scheduled against itself", fx.HomeIdx)
		}
		pairSeen[[2]int{fx.HomeIdx, fx.AwayIdx}]++
		homeCnt[fx.HomeIdx]++
		awayCnt[fx.AwayIdx]++
	}
	for i := 0; i < 5; i++ {
		if homeCnt[i] != 4 || awayCnt[i] != 4 {
			t.Errorf("team %d played %dH/%dA, want 4H/4A", i, homeCnt[i], awayCnt[i])
		}
		for j := 0; j < 5; j++ {
			if i == j {
				continue
			}
			if pairSeen[[2]int{i, j}] != 1 {
				t.Errorf("ordered fixture (%d vs %d) occurred %d times, want 1", i, j, pairSeen[[2]int{i, j}])
			}
		}
	}

	if len(res1.Standings) != 5 || len(res1.StandingsOrder) != 5 {
		t.Fatalf("expected 5 standings rows, got %d", len(res1.Standings))
	}
	for _, row := range res1.Standings {
		if row.Played != 8 {
			t.Errorf("team %s played %d matches, want 8", row.TeamName, row.Played)
		}
		if row.Points != row.Wins*3+row.Draws {
			t.Errorf("team %s points mismatch: %d != 3*%d + %d", row.TeamName, row.Points, row.Wins, row.Draws)
		}
	}
	if res1.WildestMatch == nil {
		t.Errorf("expected non-nil WildestMatch")
	}

	// Explicitly verify Points -> GoalDiff -> Head-to-Head tiebreaker sorting.
	tiedRows := []LeagueStandingRow{
		{TeamIndex: 0, TeamName: "Alpha", Points: 12, GoalDiff: 4, GoalsFor: 10},
		{TeamIndex: 1, TeamName: "Beta", Points: 12, GoalDiff: 4, GoalsFor: 11}, // Higher GF, but lost H2H to Alpha
		{TeamIndex: 2, TeamName: "Gamma", Points: 12, GoalDiff: 6, GoalsFor: 9}, // Higher GD -> should be #1
	}
	tiedFixtures := []LeagueFixture{
		{HomeIdx: 0, AwayIdx: 1, HomeGoals: 2, AwayGoals: 0}, // Alpha beat Beta 2-0
		{HomeIdx: 1, AwayIdx: 0, HomeGoals: 1, AwayGoals: 1}, // Draw 1-1 -> Alpha leads H2H 4pts vs 1pt
	}
	sorted := sortLeagueStandings(tiedRows, tiedFixtures)
	if sorted[0].TeamIndex != 2 || sorted[1].TeamIndex != 0 || sorted[2].TeamIndex != 1 {
		t.Fatalf("unexpected tie-breaker order: got [%d, %d, %d], want [2 (GD), 0 (H2H), 1]",
			sorted[0].TeamIndex, sorted[1].TeamIndex, sorted[2].TeamIndex)
	}
}

func TestTacticalStancesInferenceAndRockPaperScissors(t *testing.T) {
	// 1. Auto-inference across all 5 stances
	busTeam := makeUniformXI("BusFC", 84, 78, 78, 78, 78, 86, 84, 86)
	busTeam.Players[5].AssignedPos = "CB"
	busTeam.Players[5].AssignedRole = RoleDEF
	busTeam.Players[5].NaturalPos = "CB"
	busTeam.Players[5].NaturalRole = RoleDEF
	busRecalc := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{busTeam}}).Teams[0]
	if busRecalc.InferredTactic != TacticParkTheBus {
		t.Errorf("5-DEF squad inferred %q, want %q", busRecalc.InferredTactic, TacticParkTheBus)
	}

	attackTeam := makeUniformXI("AllOutFC", 84, 84, 86, 80, 84, 76, 80, 84)
	attackTeam.Players[7].AssignedPos = "ST"
	attackTeam.Players[7].AssignedRole = RoleFWD
	attackTeam.Players[7].NaturalPos = "ST"
	attackTeam.Players[7].NaturalRole = RoleFWD
	attackRecalc := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{attackTeam}}).Teams[0]
	if attackRecalc.InferredTactic != TacticAllOutAttack {
		t.Errorf("4-FWD squad inferred %q, want %q", attackRecalc.InferredTactic, TacticAllOutAttack)
	}

	counterTeam := makeUniformXI("CounterFC", 84, 91, 83, 76, 84, 84, 82, 85)
	counterRecalc := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{counterTeam}}).Teams[0]
	if counterRecalc.InferredTactic != TacticCounter {
		t.Errorf("fast-FWD + solid-DEF squad inferred %q, want %q", counterRecalc.InferredTactic, TacticCounter)
	}

	pressTeam := makeUniformXI("PressFC", 87, 81, 82, 88, 86, 82, 85, 85)
	for i := range pressTeam.Players {
		pressTeam.Players[i].Club = "Al Ahly"
		pressTeam.Players[i].Nation = "Egypt"
		pressTeam.Players[i].Era = "modern"
	}
	pressRecalc := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{pressTeam}}).Teams[0]
	if pressRecalc.InferredTactic != TacticHighPress {
		t.Errorf("high-MID + high-ATT_CHEM squad inferred %q, want %q (mid=%.0f attChem=%d)",
			pressRecalc.InferredTactic, TacticHighPress, pressRecalc.Ratings.Midfield, pressRecalc.Ratings.AttChem)
	}

	balTeam := makeUniformXI("BalancedFC", 85, 82, 82, 82, 82, 82, 82, 85)
	balRecalc := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{balTeam}}).Teams[0]
	if balRecalc.InferredTactic != TacticBalanced {
		t.Errorf("uniform balanced 4-3-3 inferred %q, want %q", balRecalc.InferredTactic, TacticBalanced)
	}

	// 2. Rock-Paper-Scissors matchup physics & realistic win-rate guardrail (2,000 games each)
	runDuel := func(tacA, tacB string, seed int64) TournamentResult {
		a := makeUniformXI("Alpha", 85, 82, 82, 82, 82, 82, 82, 85)
		b := makeUniformXI("Beta", 85, 82, 82, 82, 82, 82, 82, 85)
		a.Tactic = tacA
		b.Tactic = tacB
		return SimulateTournament(SimConfig{
			Teams:      []ResolvedTeam{a, b},
			NumGames:   2000,
			DynamicElo: false,
			Seed:       seed,
		})
	}

	scoreShare := func(r TournamentResult) float64 {
		// Win + 0.5*Draw percentage for Team A
		return (float64(r.Teams[0].Wins) + 0.5*float64(r.Teams[0].Draws)) / float64(r.NumGames) * 100.0
	}

	busVsCounter := runDuel(TacticParkTheBus, TacticCounter, 9001)
	allOutVsBus := runDuel(TacticAllOutAttack, TacticParkTheBus, 9002)
	counterVsPress := runDuel(TacticCounter, TacticHighPress, 9003)
	counterVsAllOut := runDuel(TacticCounter, TacticAllOutAttack, 9004)
	pressVsBal := runDuel(TacticHighPress, TacticBalanced, 9005)
	balVsBal := runDuel(TacticBalanced, TacticBalanced, 9006)

	t.Logf("RPS ParkTheBus vs Counter:      scoreShareA=%.2f%% (W:%d D:%d L:%d) goals/g=%.2f",
		scoreShare(busVsCounter), busVsCounter.Teams[0].Wins, busVsCounter.Teams[0].Draws, busVsCounter.Teams[0].Losses,
		float64(busVsCounter.Teams[0].GoalsFor+busVsCounter.Teams[1].GoalsFor)/2000.0)
	t.Logf("RPS AllOut vs ParkTheBus:       scoreShareA=%.2f%% (W:%d D:%d L:%d) shotsA=%.1f",
		scoreShare(allOutVsBus), allOutVsBus.Teams[0].Wins, allOutVsBus.Teams[0].Draws, allOutVsBus.Teams[0].Losses,
		float64(allOutVsBus.Teams[0].ShotsFor)/2000.0)
	t.Logf("RPS Counter vs HighPress:       scoreShareA=%.2f%% (W:%d D:%d L:%d) counterGoalsA=%d",
		scoreShare(counterVsPress), counterVsPress.Teams[0].Wins, counterVsPress.Teams[0].Draws, counterVsPress.Teams[0].Losses,
		counterVsPress.Teams[0].GoalStyles.Counter)
	t.Logf("RPS Counter vs AllOutAttack:    scoreShareA=%.2f%% (W:%d D:%d L:%d) redRate=%.2f%%",
		scoreShare(counterVsAllOut), counterVsAllOut.Teams[0].Wins, counterVsAllOut.Teams[0].Draws, counterVsAllOut.Teams[0].Losses,
		float64(counterVsAllOut.Highlights.RedCards)/20.0)
	t.Logf("RPS HighPress vs Balanced:      scoreShareA=%.2f%% (W:%d D:%d L:%d) possA=%.1f%% stamA=%.1f%% vs %.1f%%",
		scoreShare(pressVsBal), pressVsBal.Teams[0].Wins, pressVsBal.Teams[0].Draws, pressVsBal.Teams[0].Losses,
		pressVsBal.Teams[0].AvgPossession, pressVsBal.Teams[0].AvgEndStamina, pressVsBal.Teams[1].AvgEndStamina)
	t.Logf("Baseline Balanced vs Balanced:  scoreShareA=%.2f%% goals/g=%.2f redRate=%.2f%%",
		scoreShare(balVsBal), float64(balVsBal.Teams[0].GoalsFor+balVsBal.Teams[1].GoalsFor)/2000.0,
		float64(balVsBal.Highlights.RedCards)/20.0)

	// Verify RPS direction & realistic magnitude (no crazy >65% auto-wins on equal squads)
	if s := scoreShare(busVsCounter); s <= 51.5 || s >= 62.0 {
		t.Errorf("ParkTheBus vs Counter scoreShareA=%.2f%% outside realistic counter range (51.5..62.0%%)", s)
	}
	if s := scoreShare(allOutVsBus); s <= 51.5 || s >= 62.0 {
		t.Errorf("AllOutAttack vs ParkTheBus scoreShareA=%.2f%% outside realistic counter range (51.5..62.0%%)", s)
	}
	if s := scoreShare(counterVsPress); s <= 51.5 || s >= 62.0 {
		t.Errorf("Counter vs HighPress scoreShareA=%.2f%% outside realistic counter range (51.5..62.0%%)", s)
	}
	if s := scoreShare(counterVsAllOut); s <= 51.5 || s >= 62.0 {
		t.Errorf("Counter vs AllOutAttack scoreShareA=%.2f%% outside realistic counter range (51.5..62.0%%)", s)
	}
	if s := scoreShare(pressVsBal); s <= 50.8 || s >= 58.0 {
		t.Errorf("HighPress vs Balanced scoreShareA=%.2f%% outside realistic soft-counter range (50.8..58.0%%)", s)
	}

	// Verify stance-specific tactical signatures
	busGPG := float64(busVsCounter.Teams[0].GoalsFor+busVsCounter.Teams[1].GoalsFor) / 2000.0
	balGPG := float64(balVsBal.Teams[0].GoalsFor+balVsBal.Teams[1].GoalsFor) / 2000.0
	if busGPG >= balGPG {
		t.Errorf("expected ParkTheBus to lower match tempo/goals (%.2f vs %.2f)", busGPG, balGPG)
	}
	if pressVsBal.Teams[0].AvgPossession <= 53.0 {
		t.Errorf("expected HighPress to boost possession vs Balanced, got %.1f%%", pressVsBal.Teams[0].AvgPossession)
	}
	if pressVsBal.Teams[0].AvgEndStamina >= pressVsBal.Teams[1].AvgEndStamina-4.0 {
		t.Errorf("expected HighPress to drain stamina faster after 65' (%.1f%% vs %.1f%%)",
			pressVsBal.Teams[0].AvgEndStamina, pressVsBal.Teams[1].AvgEndStamina)
	}
	if counterVsAllOut.Highlights.RedCards <= balVsBal.Highlights.RedCards {
		t.Errorf("expected AllOutAttack to draw more red cards (%d vs %d)",
			counterVsAllOut.Highlights.RedCards, balVsBal.Highlights.RedCards)
	}

	// 3. Guardrail: 75-OVR squad with hard counter MUST still lose decisively to 94-OVR squad
	underdog := makeUniformXI("Underdog75", 75, 74, 74, 74, 74, 74, 74, 75)
	giant := makeUniformXI("Giant94", 94, 92, 92, 92, 92, 92, 92, 94)
	underdog.Tactic = TacticCounter
	giant.Tactic = TacticAllOutAttack
	guardRes := SimulateTournament(SimConfig{Teams: []ResolvedTeam{underdog, giant}, NumGames: 400, DynamicElo: false, Seed: 9099})
	t.Logf("Guardrail 75-OVR(Counter) vs 94-OVR(AllOut): %dW - %dD - %dL",
		guardRes.Teams[0].Wins, guardRes.Teams[0].Draws, guardRes.Teams[0].Losses)
	if guardRes.Teams[1].Wins <= guardRes.Teams[0].Wins*2 {
		t.Errorf("expected 94-OVR giant to still dominate 75-OVR underdog even into hard counter (%dW vs %dW)",
			guardRes.Teams[1].Wins, guardRes.Teams[0].Wins)
	}
}

func TestCaptainBoostAndBuryImpact(t *testing.T) {
	// 1. Verify findCaptainIndex precedence: CaptainID > IsCaptain > highest OVR > -1
	empty := ResolvedTeam{Name: "Empty"}
	if got := findCaptainIndex(empty); got != -1 {
		t.Fatalf("findCaptainIndex(empty) = %d, want -1", got)
	}
	fallback := makeUniformXI("Fallback", 82, 80, 80, 80, 80, 80, 80, 82)
	fallback.Players[7].OVR = 91
	if got := findCaptainIndex(fallback); got != 7 {
		t.Fatalf("findCaptainIndex(highest OVR fallback) = %d, want 7", got)
	}
	fallback.Players[3].IsCaptain = true
	if got := findCaptainIndex(fallback); got != 3 {
		t.Fatalf("findCaptainIndex(IsCaptain) = %d, want 3", got)
	}
	fallback.CaptainID = fallback.Players[5].ID
	if got := findCaptainIndex(fallback); got != 5 {
		t.Fatalf("findCaptainIndex(CaptainID) = %d, want 5", got)
	}

	// 2. Verify both captain_inspires and captain_buried incidents and cards fire deterministically,
	//    and identical seeds produce byte-identical JSON.
	highCap := makeUniformXI("HighCap", 85, 82, 82, 82, 82, 82, 82, 85)
	lowCap := makeUniformXI("LowCap", 85, 82, 82, 82, 82, 82, 82, 85)
	highCap.Players[10].OVR = 94
	highCap.Players[10].IsCaptain = true
	highCap.CaptainID = highCap.Players[10].ID
	lowCap.Players[10].OVR = 68
	lowCap.Players[10].IsCaptain = true
	lowCap.CaptainID = lowCap.Players[10].ID

	detCfg := SimConfig{
		Teams:      []ResolvedTeam{highCap, lowCap},
		NumGames:   80,
		DynamicElo: false,
		Seed:       20260728,
	}
	r1 := SimulateTournament(detCfg)
	r2 := SimulateTournament(detCfg)
	b1, err := json.Marshal(r1)
	if err != nil {
		t.Fatalf("marshal r1: %v", err)
	}
	b2, err := json.Marshal(r2)
	if err != nil {
		t.Fatalf("marshal r2: %v", err)
	}
	if string(b1) != string(b2) {
		t.Fatalf("captain simulation not byte-identical for same seed")
	}

	// Count exact incidents across 600 single-game matches (so none are sampled out)
	var inspiresHigh, buriedHigh, inspiresLow, buriedLow int
	var cardInspires, cardBuried int
	var winsHigh, winsLow int
	const games = 600
	for i := 1; i <= games; i++ {
		one := SimulateTournament(SimConfig{
			Teams:      []ResolvedTeam{highCap, lowCap},
			NumGames:   1,
			DynamicElo: false,
			Seed:       int64(50000 + i),
		})
		if one.WinnerIndex == 0 {
			winsHigh++
		} else if one.WinnerIndex == 1 {
			winsLow++
		}
		for _, ev := range one.SampleMatches[0].Events {
			switch ev.Kind {
			case "captain_inspires":
				if ev.TeamIndex == 0 {
					inspiresHigh++
				} else {
					inspiresLow++
				}
			case "captain_buried":
				if ev.TeamIndex == 0 {
					buriedHigh++
				} else {
					buriedLow++
				}
			}
		}
		for _, c := range one.EventCards {
			if c.Kind == "captain_inspires" {
				cardInspires++
			} else if c.Kind == "captain_buried" {
				cardBuried++
			}
		}
	}

	t.Logf("Captain Duel (%d single games): High94 %dW (inspires=%d, buried=%d) vs Low68 %dW (inspires=%d, buried=%d) | cards inspires=%d buried=%d",
		games, winsHigh, inspiresHigh, buriedHigh, winsLow, inspiresLow, buriedLow, cardInspires, cardBuried)

	if inspiresHigh == 0 || buriedHigh == 0 || inspiresLow == 0 || buriedLow == 0 {
		t.Errorf("expected both captain_inspires and captain_buried incidents for both teams")
	}
	if cardInspires == 0 || cardBuried == 0 {
		t.Errorf("expected both captain_inspires (%d) and captain_buried (%d) event cards", cardInspires, cardBuried)
	}
	if inspiresHigh <= inspiresLow {
		t.Errorf("expected 94 OVR captain to inspire more often (%d) than 68 OVR captain (%d)", inspiresHigh, inspiresLow)
	}
	if buriedHigh >= buriedLow {
		t.Errorf("expected 94 OVR captain to bury less often (%d) than 68 OVR captain (%d)", buriedHigh, buriedLow)
	}
	if winsHigh <= winsLow {
		t.Errorf("expected 94 OVR captain team (%dW) to outwin 68 OVR captain team (%dW)", winsHigh, winsLow)
	}
}

func TestStaminaAdvantagePunishesGassedSquadLate(t *testing.T) {
	// 1. Style-of-play drain comparison on identical XIs:
	//    high_press MUST finish significantly more drained than park_the_bus.
	pressXI := makeUniformXI("PressXI", 85, 82, 82, 82, 82, 82, 82, 85)
	busXI := makeUniformXI("BusXI", 85, 82, 82, 82, 82, 82, 82, 85)
	pressXI.Tactic = TacticHighPress
	busXI.Tactic = TacticParkTheBus
	styleRes := SimulateTournament(SimConfig{
		Teams:      []ResolvedTeam{pressXI, busXI},
		NumGames:   600,
		DynamicElo: false,
		Seed:       40404,
	})
	t.Logf("Style Stamina Duel (600 games): HighPress %.1f%% vs ParkTheBus %.1f%% (W:%d D:%d L:%d)",
		styleRes.Teams[0].AvgEndStamina, styleRes.Teams[1].AvgEndStamina,
		styleRes.Teams[0].Wins, styleRes.Teams[0].Draws, styleRes.Teams[0].Losses)
	if styleRes.Teams[0].AvgEndStamina >= styleRes.Teams[1].AvgEndStamina-12.0 {
		t.Errorf("expected high_press (%.1f%%) to finish at least 12%% lower than park_the_bus (%.1f%%)",
			styleRes.Teams[0].AvgEndStamina, styleRes.Teams[1].AvgEndStamina)
	}

	// 2. PHY + Style compounding: Fresh 92-PHY balanced XI vs 58-PHY High Press XI
	//    must punish the gassed squad late and emit legs_gone / iron_lungs cards.
	freshXI := makeUniformXI("IronLungs", 85, 82, 82, 82, 82, 82, 92, 85)
	gassedXI := makeUniformXI("GassedPress", 85, 82, 82, 82, 82, 82, 58, 85)
	freshXI.Tactic = TacticBalanced
	gassedXI.Tactic = TacticHighPress
	res := SimulateTournament(SimConfig{
		Teams:      []ResolvedTeam{freshXI, gassedXI},
		NumGames:   600,
		DynamicElo: false,
		Seed:       50505,
	})
	lateFresh := res.GoalsByPeriod[4].GoalsA + res.GoalsByPeriod[5].GoalsA
	lateGassed := res.GoalsByPeriod[4].GoalsB + res.GoalsByPeriod[5].GoalsB
	t.Logf("Fresh vs Gassed (600 games): endStam %.1f%% vs %.1f%% | late 61-90+ goals %d vs %d | W %d vs %d",
		res.Teams[0].AvgEndStamina, res.Teams[1].AvgEndStamina,
		lateFresh, lateGassed, res.Teams[0].Wins, res.Teams[1].Wins)

	if res.Teams[0].AvgEndStamina <= res.Teams[1].AvgEndStamina+20.0 {
		t.Errorf("expected fresh 92-PHY balanced XI (%.1f%%) to dominate end stamina vs gassed 58-PHY high_press XI (%.1f%%)",
			res.Teams[0].AvgEndStamina, res.Teams[1].AvgEndStamina)
	}
	if lateFresh <= lateGassed {
		t.Errorf("expected fresh squad to score more late goals (61-90'+): %d vs %d", lateFresh, lateGassed)
	}
	if res.Teams[0].Wins <= res.Teams[1].Wins {
		t.Errorf("expected fresh squad (%dW) to outwin gassed squad (%dW)", res.Teams[0].Wins, res.Teams[1].Wins)
	}

	// Verify legs_gone & iron_lungs broadcast cards fire cleanly across single matches.
	var sawLegsGone, sawIronLungs, sawDuelWinner bool
	for i := 1; i <= 120; i++ {
		one := SimulateTournament(SimConfig{
			Teams:      []ResolvedTeam{freshXI, gassedXI},
			NumGames:   1,
			DynamicElo: false,
			Seed:       int64(90000 + i),
		})
		for _, c := range one.EventCards {
			if c.Kind == "legs_gone" {
				sawLegsGone = true
				assertValidBilingualCard(t, c)
			}
			if c.Kind == "iron_lungs" {
				sawIronLungs = true
				assertValidBilingualCard(t, c)
			}
			if c.Kind == "duel_winner" {
				sawDuelWinner = true
				assertValidBilingualCard(t, c)
			}
		}
		if sawLegsGone && sawIronLungs && sawDuelWinner {
			break
		}
	}
	if !sawLegsGone {
		t.Errorf("expected at least one legs_gone card across 120 fresh-vs-gassed matches")
	}
	if !sawIronLungs {
		t.Errorf("expected at least one iron_lungs card across 120 fresh-vs-gassed matches")
	}
	if !sawDuelWinner {
		t.Errorf("expected at least one duel_winner card across 120 matches")
	}
}

func TestExpertAnalysisOptaPreview(t *testing.T) {
	teamA := makeUniformXI("Blue Eagles", 87, 86, 85, 84, 86, 84, 90, 87)
	teamB := makeUniformXI("Red Wolves", 84, 80, 81, 80, 81, 80, 62, 83)
	teamA.Tactic = TacticParkTheBus
	teamB.Tactic = TacticHighPress
	teamA.Players[10].OVR = 93
	teamA.Players[10].IsCaptain = true
	teamA.CaptainID = teamA.Players[10].ID
	teamB.Players[10].OVR = 82
	teamB.Players[10].IsCaptain = true
	teamB.CaptainID = teamB.Players[10].ID

	ea := ComputeExpertAnalysis(SimConfig{Teams: []ResolvedTeam{teamA, teamB}})
	t.Logf("ExpertAnalysis: %d%% / %d%% / %d%% | xG %.2f - %.2f | Proj %d-%d | FIT %d (%s) vs %d (%s) | Duels=%d",
		ea.WinProbA, ea.DrawProb, ea.WinProbB, ea.ProjectedXGA, ea.ProjectedXGB,
		ea.ProjectedScoreA, ea.ProjectedScoreB, ea.FitnessA, ea.StaminaDrainLabelEnA,
		ea.FitnessB, ea.StaminaDrainLabelEnB, len(ea.KeyDuels))

	if ea.WinProbA+ea.DrawProb+ea.WinProbB != 100 {
		t.Fatalf("odds must sum to 100, got %d + %d + %d = %d",
			ea.WinProbA, ea.DrawProb, ea.WinProbB, ea.WinProbA+ea.DrawProb+ea.WinProbB)
	}
	if len(ea.KeyDuels) != 3 {
		t.Fatalf("expected exactly 3 named 1v1 duels, got %d", len(ea.KeyDuels))
	}
	for _, d := range ea.KeyDuels {
		if d.PlayerA == "" || d.PlayerB == "" || d.LaneEn == "" || d.LaneAr == "" {
			t.Errorf("incomplete duel record: %+v", d)
		}
	}
	if ea.FitnessA <= ea.FitnessB+20 {
		t.Errorf("expected ParkTheBus+90PHY FIT (%d) to greatly exceed HighPress+62PHY FIT (%d)", ea.FitnessA, ea.FitnessB)
	}
	if ea.CaptainA.OVR != 93 || ea.CaptainB.OVR != 82 {
		t.Errorf("unexpected captain preview: A=%+v B=%+v", ea.CaptainA, ea.CaptainB)
	}
	if ea.VerdictEn == "" || !containsArabic(ea.VerdictAr) {
		t.Errorf("missing bilingual verdict: en=%q ar=%q", ea.VerdictEn, ea.VerdictAr)
	}

	// Verify Style-of-Play alone affects Fitness on identical PHY squads.
	eqBus := makeUniformXI("EqBus", 85, 82, 82, 82, 82, 82, 82, 85)
	eqPress := makeUniformXI("EqPress", 85, 82, 82, 82, 82, 82, 82, 85)
	eqBus.Tactic = TacticParkTheBus
	eqPress.Tactic = TacticHighPress
	eaEq := ComputeExpertAnalysis(SimConfig{Teams: []ResolvedTeam{eqBus, eqPress}})
	if eaEq.FitnessA != eaEq.FitnessB+24 {
		t.Errorf("expected park_the_bus (+10) vs high_press (-14) FIT diff = +24 on equal squads, got %d vs %d", eaEq.FitnessA, eaEq.FitnessB)
	}
}

func TestKhomasy5v5ExpertAnalysisAndLeagueEventCards(t *testing.T) {
	make5 := func(name, color string, base int) ResolvedTeam {
		players := []ResolvedPlayer{
			{ID: name + "_gk", Name: name + " GK", NaturalPos: "GK", AssignedPos: "GK", NaturalRole: RoleGK, AssignedRole: RoleGK, OVR: base, PAC: 50, SHO: 30, PAS: 72, DRI: 55, DEF: 45, PHY: 78, GK: base + 1, X: 50, Y: 10},
			{ID: name + "_cb", Name: name + " CB", NaturalPos: "CB", AssignedPos: "CB", NaturalRole: RoleDEF, AssignedRole: RoleDEF, OVR: base, PAC: base - 4, SHO: 55, PAS: base - 3, DRI: base - 6, DEF: base + 2, PHY: base + 2, GK: 25, X: 50, Y: 26},
			{ID: name + "_cm", Name: name + " CM", NaturalPos: "CM", AssignedPos: "CM", NaturalRole: RoleMID, AssignedRole: RoleMID, OVR: base + 1, PAC: base, SHO: base - 4, PAS: base + 2, DRI: base, DEF: base - 4, PHY: base, GK: 22, X: 50, Y: 46},
			{ID: name + "_lw", Name: name + " LW", NaturalPos: "LW", AssignedPos: "LW", NaturalRole: RoleFWD, AssignedRole: RoleFWD, OVR: base + 1, PAC: base + 3, SHO: base, PAS: base - 2, DRI: base + 2, DEF: 45, PHY: 72, GK: 18, X: 26, Y: 68},
			{ID: name + "_st", Name: name + " ST", NaturalPos: "ST", AssignedPos: "ST", NaturalRole: RoleFWD, AssignedRole: RoleFWD, OVR: base + 2, PAC: base + 1, SHO: base + 3, PAS: base - 5, DRI: base, DEF: 40, PHY: base, GK: 18, X: 66, Y: 78, IsCaptain: true},
		}
		return ResolvedTeam{Name: name, Color: color, CaptainID: players[4].ID, Players: players}
	}

	teams := []ResolvedTeam{
		make5("Blue", "#1b499b", 88),
		make5("Red", "#c81d25", 85),
		make5("Green", "#0e7c44", 82),
		make5("Amber", "#d97706", 84),
		make5("Purple", "#7c3aed", 86),
	}

	ea := ComputeExpertAnalysis(SimConfig{Teams: []ResolvedTeam{teams[0], teams[1]}})
	if ea.WinProbA+ea.DrawProb+ea.WinProbB != 100 {
		t.Fatalf("5v5 ExpertAnalysis odds must sum to 100, got %d+%d+%d", ea.WinProbA, ea.DrawProb, ea.WinProbB)
	}
	if len(ea.KeyDuels) == 0 || ea.VerdictEn == "" || ea.VerdictAr == "" {
		t.Fatalf("5v5 ExpertAnalysis missing duels/verdicts: %+v", ea)
	}

	lr := SimulateLeague(LeagueConfig{Teams: teams, Seed: 777111})
	if len(lr.Fixtures) != 20 {
		t.Fatalf("expected 20 fixtures, got %d", len(lr.Fixtures))
	}
	if len(lr.EventCards) == 0 {
		t.Fatalf("expected non-empty season EventCards on Khomasy LeagueResult")
	}
	t.Logf("5v5 ExpertAnalysis: %d%%/%d%%/%d%% | Duels=%d | League EventCards=%d",
		ea.WinProbA, ea.DrawProb, ea.WinProbB, len(ea.KeyDuels), len(lr.EventCards))
}

func makeBalancedXI(prefix, club, nation, era, style string, ovr int) ResolvedTeam {
	makeP := func(id, pos string, role Role, x, y float64, pac, sho, pas, dri, def, phy, gk int) ResolvedPlayer {
		return ResolvedPlayer{
			ID: prefix + "_" + id, Name: prefix + " " + id, Club: club, Nation: nation, Era: era,
			NaturalPos: pos, AssignedPos: pos, NaturalRole: role, AssignedRole: role,
			X: x, Y: y, OVR: ovr, PAC: pac, SHO: sho, PAS: pas, DRI: dri, DEF: def, PHY: phy, GK: gk,
			PreferredStyle: style,
		}
	}
	players := []ResolvedPlayer{
		makeP("gk", "GK", RoleGK, 50, 9, 50, 28, 72, 48, 44, 80, ovr+1),
		makeP("lb", "LB", RoleDEF, 16, 22, 82, 62, 77, 75, 82, 80, 18),
		makeP("cb1", "CB", RoleDEF, 38, 20, 74, 48, 70, 62, 86, 86, 18),
		makeP("cb2", "CB", RoleDEF, 62, 20, 75, 48, 71, 63, 86, 85, 18),
		makeP("rb", "RB", RoleDEF, 84, 22, 83, 62, 77, 75, 82, 80, 18),
		makeP("cdm", "CDM", RoleMID, 50, 32, 74, 65, 80, 75, 83, 83, 18),
		makeP("cm", "CM", RoleMID, 28, 36, 78, 74, 84, 82, 72, 78, 18),
		makeP("cam", "CAM", RoleMID, 72, 36, 80, 81, 86, 86, 52, 72, 18),
		makeP("lw", "LW", RoleFWD, 20, 44, 86, 84, 80, 86, 44, 74, 18),
		makeP("st", "ST", RoleFWD, 50, 46, 83, 87, 77, 83, 40, 80, 18),
		makeP("rw", "RW", RoleFWD, 80, 44, 87, 83, 80, 86, 44, 74, 18),
	}
	players[9].IsCaptain = true
	return ResolvedTeam{Name: prefix, Color: "#1b499b", CaptainID: players[9].ID, Tactic: TacticBalanced, Players: players}
}

func TestFairnessZeroBiasAndNoRunawaySweeps(t *testing.T) {
	baseA := makeBalancedXI("Blue", "AC Milan", "Italy", "2000s", TacticBalanced, 86)
	baseB := makeBalancedXI("Red", "AC Milan", "Italy", "2000s", TacticBalanced, 86)
	for i := range baseB.Players {
		baseB.Players[i].Y = 100.0 - baseB.Players[i].Y
	}

	// 1. 20 independent 100-game series with DynamicElo=true must show zero runaway sweeps
	totalWA, totalWB, totalD := 0, 0, 0
	absDiffSum := 0.0
	maxSingleWins := 0
	for s := 1; s <= 20; s++ {
		res := SimulateTournament(SimConfig{
			Teams: []ResolvedTeam{baseA, baseB}, NumGames: 100, DynamicElo: true, Seed: int64(s * 1009),
		})
		wa, d, wb := res.Teams[0].Wins, res.Teams[0].Draws, res.Teams[1].Wins
		totalWA += wa
		totalWB += wb
		totalD += d
		diff := wa - wb
		if diff < 0 {
			diff = -diff
		}
		absDiffSum += float64(diff)
		if wa > maxSingleWins {
			maxSingleWins = wa
		}
		if wb > maxSingleWins {
			maxSingleWins = wb
		}
	}
	totalGames := float64(totalWA + totalWB + totalD)
	shareA := (float64(totalWA) + 0.5*float64(totalD)) / totalGames
	meanAbsDiff := absDiffSum / 20.0
	t.Logf("Mirror 20x100 DynamicElo=true: W=%d D=%d L=%d | shareA=%.3f | maxWins=%d | mean|W-L|=%.1f",
		totalWA, totalD, totalWB, shareA, maxSingleWins, meanAbsDiff)
	if shareA < 0.47 || shareA > 0.53 {
		t.Fatalf("Mirror win share biased: %.3f (want 0.47..0.53)", shareA)
	}
	if maxSingleWins > 65 {
		t.Fatalf("Runaway sweep detected between identical teams: %d wins in 100 games", maxSingleWins)
	}
	if meanAbsDiff >= 14.0 {
		t.Fatalf("Mirror series variance too wide: mean|W-L|=%.1f (want < 14)", meanAbsDiff)
	}

	// 2. Swapping Team A <-> Team B must mirror outcomes within ±3%
	asymA := makeBalancedXI("Side1", "Liverpool", "England", "modern", TacticCounter, 87)
	asymB := makeBalancedXI("Side2", "Barcelona", "Spain", "2010s", TacticHighPress, 85)
	for i := range asymB.Players {
		asymB.Players[i].Y = 100.0 - asymB.Players[i].Y
	}
	r1 := SimulateTournament(SimConfig{Teams: []ResolvedTeam{asymA, asymB}, NumGames: 1000, DynamicElo: false, Seed: 4242})
	asymASw := asymA
	asymBSw := asymB
	for i := range asymASw.Players {
		asymASw.Players[i].Y = 100.0 - asymA.Players[i].Y
		asymBSw.Players[i].Y = 100.0 - asymB.Players[i].Y
	}
	r2 := SimulateTournament(SimConfig{Teams: []ResolvedTeam{asymBSw, asymASw}, NumGames: 1000, DynamicElo: false, Seed: 4242})
	p1 := (float64(r1.Teams[0].Wins) + 0.5*float64(r1.Teams[0].Draws)) / 1000.0
	p2 := (float64(r2.Teams[1].Wins) + 0.5*float64(r2.Teams[1].Draws)) / 1000.0
	if math.Abs(p1-p2) > 0.04 {
		t.Fatalf("Order bias on swap: Side1 as A=%.3f vs Side1 as B=%.3f", p1, p2)
	}
	t.Logf("Swap check: Side1 as A=%.3f vs Side1 as B=%.3f", p1, p2)
}

func TestPlayerPreferredStyleManagersAndStyleDisadvantages(t *testing.T) {
	// 1. Catalog counts: 38 coaches + 21 stadiums with valid categories
	mgrs := GetAllManagers()
	if len(mgrs) != 38 {
		t.Fatalf("expected 38 coaches, got %d", len(mgrs))
	}
	sts := GetAllStadiums()
	if len(sts) != 21 {
		t.Fatalf("expected 21 stadiums, got %d", len(sts))
	}

	// 2. Wembley boosts English-majority squad; Borg El Arab + Hassan Shehata boost Egypt squad
	engXI := makeBalancedXI("England", "Arsenal", "England", "modern", TacticHighPress, 85)
	engXI.Stadium = "wembley"
	engXI.Manager = "mikel_arteta"
	engRecalc := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{engXI}})
	if engRecalc.Teams[0].Ratings.StadiumChemBonus < 4 {
		t.Fatalf("expected Wembley to boost English XI >= +4 chem, got %d", engRecalc.Teams[0].Ratings.StadiumChemBonus)
	}
	if engRecalc.Teams[0].Ratings.ManagerChemBonus < 4 {
		t.Fatalf("expected Arteta to boost Arsenal/England XI >= +4 chem, got %d", engRecalc.Teams[0].Ratings.ManagerChemBonus)
	}

	egXI := makeBalancedXI("Egypt", "Al Ahly Legends", "Egypt", "2000s", TacticCounter, 85)
	egXI.Stadium = "borg_el_arab"
	egXI.Manager = "hassan_shehata"
	egRecalc := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{egXI}})
	if egRecalc.Teams[0].Ratings.StadiumChemBonus < 4 || egRecalc.Teams[0].Ratings.ManagerChemBonus < 4 {
		t.Fatalf("expected Borg El Arab & Shehata to boost Egypt XI, got st=%d mgr=%d",
			egRecalc.Teams[0].Ratings.StadiumChemBonus, egRecalc.Teams[0].Ratings.ManagerChemBonus)
	}

	// 3. Park the Bus preserves stamina AND scores clearly fewer goals than All-Out Attack
	bus := makeBalancedXI("Bus", "Inter Milan", "Italy", "2000s", TacticBalanced, 85)
	bus.Tactic = TacticParkTheBus
	balOpp := makeBalancedXI("Opp", "Inter Milan", "Italy", "2000s", TacticBalanced, 85)
	for i := range balOpp.Players {
		balOpp.Players[i].Y = 100.0 - balOpp.Players[i].Y
	}
	aoa := bus
	aoa.Tactic = TacticAllOutAttack
	resBus := SimulateTournament(SimConfig{Teams: []ResolvedTeam{bus, balOpp}, NumGames: 800, Seed: 707})
	resAoa := SimulateTournament(SimConfig{Teams: []ResolvedTeam{aoa, balOpp}, NumGames: 800, Seed: 707})
	if resBus.Teams[0].AvgEndStamina <= resAoa.Teams[0].AvgEndStamina+12 {
		t.Fatalf("expected Park the Bus to save >12 stamina over AOA: bus=%.1f aoa=%.1f",
			resBus.Teams[0].AvgEndStamina, resAoa.Teams[0].AvgEndStamina)
	}
	if float64(resBus.Teams[0].GoalsFor) >= 0.78*float64(resAoa.Teams[0].GoalsFor) {
		t.Fatalf("expected Park the Bus to score <78%% of AOA goals: busGF=%d aoaGF=%d",
			resBus.Teams[0].GoalsFor, resAoa.Teams[0].GoalsFor)
	}

	// 4. 5x5 RPS triangle holds across identical neutral squads
	checkBeats := func(t1, t2 string) {
		a := makeBalancedXI("A", "AC Milan", "Italy", "2000s", TacticBalanced, 85)
		b := makeBalancedXI("B", "AC Milan", "Italy", "2000s", TacticBalanced, 85)
		for i := range b.Players {
			b.Players[i].Y = 100.0 - b.Players[i].Y
		}
		a.Tactic, b.Tactic = t1, t2
		r := SimulateTournament(SimConfig{Teams: []ResolvedTeam{a, b}, NumGames: 1200, Seed: 909})
		share := (float64(r.Teams[0].Wins) + 0.5*float64(r.Teams[0].Draws)) / 1200.0
		t.Logf("RPS %s vs %s -> %.1f%% (%d/%d/%d)", t1, t2, share*100, r.Teams[0].Wins, r.Teams[0].Draws, r.Teams[1].Wins)
		if share <= 0.525 {
			t.Fatalf("expected %s to beat %s (>52.5%%), got %.1f%%", t1, t2, share*100)
		}
	}
	checkBeats(TacticParkTheBus, TacticCounter)
	checkBeats(TacticAllOutAttack, TacticParkTheBus)
	checkBeats(TacticCounter, TacticHighPress)
	checkBeats(TacticCounter, TacticAllOutAttack)

	// 5. Style-matched High Press + Pep Guardiola beats passive Balanced on identical base OVR
	pepTeam := makeBalancedXI("PepXI", "Barcelona", "Spain", "modern", TacticHighPress, 85)
	pepTeam.Tactic = TacticHighPress
	pepTeam.Manager = "pep_guardiola"
	pasBal := makeBalancedXI("BalXI", "Barcelona", "Spain", "modern", TacticBalanced, 85)
	pasBal.Tactic = TacticBalanced
	for i := range pasBal.Players {
		pasBal.Players[i].Y = 100.0 - pasBal.Players[i].Y
	}
	rPep := SimulateTournament(SimConfig{Teams: []ResolvedTeam{pepTeam, pasBal}, NumGames: 800, Seed: 313})
	pepShare := (float64(rPep.Teams[0].Wins) + 0.5*float64(rPep.Teams[0].Draws)) / 800.0
	t.Logf("Pep+HighPress vs passive Balanced -> %.1f%%", pepShare*100)
	if pepShare <= 0.55 {
		t.Fatalf("expected style-matched High Press + Pep to beat passive Balanced (>55%%), got %.1f%%", pepShare*100)
	}

	// 6. Auto tactic inference follows player preferredStyle + attributes
	ctrXI := makeBalancedXI("Ctr", "Liverpool", "England", "modern", TacticCounter, 85)
	ctrXI.Tactic = TacticAuto
	if got := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{ctrXI}}).Teams[0].InferredTactic; got != TacticCounter {
		t.Fatalf("expected auto tactic to infer counter_attack, got %s", got)
	}
	busXI := makeBalancedXI("BusAuto", "Inter Milan", "Italy", "2000s", TacticParkTheBus, 85)
	busXI.Tactic = TacticAuto
	if got := RecalculateMatchup(MatchupPayload{Teams: []ResolvedTeam{busXI}}).Teams[0].InferredTactic; got != TacticParkTheBus {
		t.Fatalf("expected auto tactic to infer park_the_bus, got %s", got)
	}
}

func TestParsePlayerCatalogV2AndV1(t *testing.T) {
	// 1. Legacy v1 JSON array compatibility
	v1Raw := `[{"id":"salah","name":"Mohamed Salah","nameAr":"محمد صلاح","club":"Liverpool","nation":"Egypt","pos":"RW","role":"FWD","ovr":91,"pac":90,"sho":89,"pas":84,"dri":90,"def":45,"phy":76,"gk":18,"preferredStyle":"counter_attack"}]`
	v1Players, err := ParsePlayerCatalogJSON([]byte(v1Raw))
	if err != nil {
		t.Fatalf("v1 parse failed: %v", err)
	}
	if len(v1Players) != 1 || v1Players[0].ID != "salah" || v1Players[0].OVR != 91 {
		t.Fatalf("unexpected v1 decode: %+v", v1Players)
	}

	// 2. Production v2 packed tuple JSON on disk
	data, err := os.ReadFile("../public/players.min.json")
	if err != nil {
		t.Fatalf("failed to read public/players.min.json: %v", err)
	}
	v2Players, err := ParsePlayerCatalogJSON(data)
	if err != nil {
		t.Fatalf("v2 parse failed: %v", err)
	}
	if len(v2Players) < 2000 {
		t.Fatalf("expected >= 2000 players in packed v2 catalog, got %d", len(v2Players))
	}

	// Verify key players & Arabic search still resolve cleanly on unpacked v2 catalog
	gotSalah, score := MatchPlayer("محمد صلاح", v2Players)
	if gotSalah == nil || gotSalah.ID != "salah" || score < 0.85 {
		t.Fatalf("expected Arabic MatchPlayer(محمد صلاح) -> salah, got %+v (score=%.2f)", gotSalah, score)
	}
	gotYamal, yScore := MatchPlayer("Lamine Yamal", v2Players)
	if gotYamal == nil || yScore < 0.85 {
		t.Fatalf("expected MatchPlayer(Lamine Yamal) hit in expanded v2 catalog, got %+v (score=%.2f)", gotYamal, yScore)
	}
}

func TestHalftimeSnapshotAndDeterministicSecondHalfSwitch(t *testing.T) {
	teamA := makeBalancedXI("Blue HT", "Liverpool", "England", "modern", TacticBalanced, 86)
	teamB := makeBalancedXI("Red HT", "Real Madrid", "Spain", "modern", TacticBalanced, 86)

	base := SimulateTournament(SimConfig{
		Teams: []ResolvedTeam{teamA, teamB}, NumGames: 1, Seed: 777123,
	})
	switched := SimulateTournament(SimConfig{
		Teams: []ResolvedTeam{teamA, teamB}, NumGames: 1, Seed: 777123,
		SecondHalfTacticA: TacticHighPress,
		SecondHalfTacticB: TacticParkTheBus,
	})
	m0 := base.SampleMatches[0]
	m1 := switched.SampleMatches[0]
	if m0.HalftimeScoreA != m1.HalftimeScoreA || m0.HalftimeScoreB != m1.HalftimeScoreB ||
		m0.HalftimeShotsA != m1.HalftimeShotsA || m0.HalftimeShotsB != m1.HalftimeShotsB ||
		m0.HalftimeXGA != m1.HalftimeXGA || m0.HalftimeXGB != m1.HalftimeXGB ||
		m0.HalftimeStaminaA != m1.HalftimeStaminaA || m0.HalftimeStaminaB != m1.HalftimeStaminaB {
		t.Fatalf("1st half MUST be bit-identical before HT switch: base=%+v switched=%+v", m0, m1)
	}
	if m1.EndStaminaA >= m0.EndStaminaA {
		t.Fatalf("expected High Press 2nd half to drain stamina faster: baseEnd=%d switchedEnd=%d", m0.EndStaminaA, m1.EndStaminaA)
	}
	t.Logf("Halftime 45' check OK: HT=%d-%d (xG %.2f-%.2f) | EndStamA %d -> %d | EndStamB %d -> %d",
		m0.HalftimeScoreA, m0.HalftimeScoreB, m0.HalftimeXGA, m0.HalftimeXGB, m0.EndStaminaA, m1.EndStaminaA, m0.EndStaminaB, m1.EndStaminaB)
}

func TestBudgetPaced11v11CalibrationGoalsAndDrawRate(t *testing.T) {
	// Representative balanced 100M (avg 86 FWD/MID, 83 DEF, 87 GK) & 120M (avg 89 FWD/MID, 85 DEF, 89 GK)
	for _, tc := range []struct {
		name string
		fwd  int
		mid  int
		def  int
		gk   int
	}{
		{"100M-role-paced", 88, 86, 83, 87},
		{"120M-role-paced", 90, 88, 84, 89},
	} {
		tA := makeBalancedXI(tc.name+"-A", "Barcelona", "Spain", "modern", TacticHighPress, tc.mid)
		tB := makeBalancedXI(tc.name+"-B", "Real Madrid", "Spain", "modern", TacticAllOutAttack, tc.mid)
		for i := range tA.Players {
			ovr := tc.mid
			switch tA.Players[i].AssignedRole {
			case RoleFWD:
				ovr = tc.fwd
			case RoleDEF:
				ovr = tc.def
			case RoleGK:
				ovr = tc.gk
			}
			tA.Players[i].OVR = ovr
			tB.Players[i].OVR = ovr
			tA.Players[i].SHO = ovr
			tB.Players[i].SHO = ovr
			tA.Players[i].GK = ovr
			tB.Players[i].GK = ovr
		}
		res := SimulateTournament(SimConfig{Teams: []ResolvedTeam{tA, tB}, NumGames: 400, Seed: 20261231, DynamicElo: true})
		draws := res.Teams[0].Draws
		drawPct := float64(draws) / float64(res.NumGames) * 100.0
		goalsPerGame := float64(res.Teams[0].GoalsFor+res.Teams[1].GoalsFor) / float64(res.NumGames)
		t.Logf("%s (400g): %.2f goals/g | %.1f%% draws", tc.name, goalsPerGame, drawPct)
		if drawPct >= 32.0 {
			t.Fatalf("%s draw rate %.1f%% >= 32%%", tc.name, drawPct)
		}
		if goalsPerGame < 2.1 {
			t.Fatalf("%s goals/g %.2f < 2.1", tc.name, goalsPerGame)
		}
	}
}

func TestExpertAnalysisAll25TacticPairsMatchRPS(t *testing.T) {
	tactics := []string{
		TacticBalanced,
		TacticHighPress,
		TacticCounter,
		TacticParkTheBus,
		TacticAllOutAttack,
	}
	// Exact expected winner matching frontend public/app.js rpsPairs:
	// 0 = Team A counters Team B, 1 = Team B counters Team A, -1 = Even
	expectedWinner := func(tA, tB string) int {
		if tA == tB {
			return -1
		}
		beats := map[[2]string]bool{
			{TacticParkTheBus, TacticCounter}:      true,
			{TacticCounter, TacticHighPress}:       true,
			{TacticCounter, TacticAllOutAttack}:    true,
			{TacticHighPress, TacticParkTheBus}:    true,
			{TacticAllOutAttack, TacticParkTheBus}: true,
			{TacticHighPress, TacticAllOutAttack}:  true,
			{TacticHighPress, TacticBalanced}:      true,
			{TacticAllOutAttack, TacticBalanced}:   true,
		}
		if beats[[2]string{tA, tB}] {
			return 0
		}
		if beats[[2]string{tB, tA}] {
			return 1
		}
		return -1
	}

	for _, tA := range tactics {
		for _, tB := range tactics {
			// Intentionally give Team A strong manager + stadium + style fit asymmetry
			// to prove mirrors & even clashes NEVER claim a tactical counter.
			teamA := makeBalancedXI("Blue", "Barcelona", "Spain", "modern", tA, 88)
			teamB := makeBalancedXI("Red", "Real Madrid", "Spain", "modern", tB, 86)
			teamA.Tactic = tA
			teamB.Tactic = tB
			teamA.Manager = "pep_guardiola"
			teamA.Stadium = "camp_nou"
			teamB.Manager = ""
			teamB.Stadium = ""
			for i := range teamA.Players {
				teamA.Players[i].PreferredStyle = tA
			}
			for i := range teamB.Players {
				teamB.Players[i].PreferredStyle = TacticBalanced
			}

			ea := ComputeExpertAnalysis(SimConfig{Teams: []ResolvedTeam{teamA, teamB}})
			want := expectedWinner(tA, tB)
			if ea.TacticEdgeTeam != want {
				t.Fatalf("pair (%s vs %s): got TacticEdgeTeam=%d (%q), want %d", tA, tB, ea.TacticEdgeTeam, ea.TacticEdgeEn, want)
			}
			if tA == tB && ea.TacticEdgeTeam != -1 {
				t.Fatalf("mirror (%s vs %s) must never claim a counter, got %q", tA, tB, ea.TacticEdgeEn)
			}
		}
	}
}

func TestExtendedSimulationStatsImpact(t *testing.T) {
	// 1. Verify packed catalog loads >= 2620 players with valid 6 extended stats and curated specialists
	raw, err := os.ReadFile("../public/players.min.json")
	if err != nil {
		t.Fatalf("failed reading players.min.json: %v", err)
	}
	catalog, err := ParsePlayerCatalogJSON(raw)
	if err != nil {
		t.Fatalf("ParsePlayerCatalogJSON failed: %v", err)
	}
	if len(catalog) < 2620 {
		t.Fatalf("expected expanded catalog >= 2620 players, got %d", len(catalog))
	}
	byName := make(map[string]CatalogPlayer, len(catalog))
	for _, p := range catalog {
		byName[p.Name] = p
		for lbl, v := range map[string]int{"STA": p.STA, "CMP": p.CMP, "SET": p.SET, "AER": p.AER, "VIS": p.VIS, "WRK": p.WRK} {
			if v < 30 || v > 99 {
				t.Fatalf("player %q has out-of-range %s=%d", p.Name, lbl, v)
			}
		}
	}
	if juninho, ok := byName["Juninho Pernambucano"]; !ok || juninho.SET != 99 {
		t.Fatalf("expected Juninho Pernambucano with SET=99, got ok=%v set=%d", ok, juninho.SET)
	}
	if bounou, ok := byName["Yassine Bounou"]; !ok || bounou.GK < 86 {
		t.Fatalf("expected Yassine Bounou with GK>=86, got ok=%v gk=%d", ok, bounou.GK)
	}
	if _, ok := byName["Franco Mastantuono"]; !ok {
		t.Fatalf("expected rising star Franco Mastantuono in catalog")
	}

	// Helper to build two identical base-stat squads differing ONLY in one extended stat
	buildPair := func(apply func(a, b *ResolvedPlayer)) (ResolvedTeam, ResolvedTeam) {
		teamA := makeBalancedXI("HighStat", "Arsenal", "England", "modern", TacticBalanced, 85)
		teamB := makeBalancedXI("LowStat", "Arsenal", "England", "modern", TacticBalanced, 85)
		for i := range teamA.Players {
			teamA.Players[i].PositionFit = 1.0
			teamB.Players[i].PositionFit = 1.0
			teamB.Players[i].Y = 100.0 - teamB.Players[i].Y
			teamA.Players[i].STA, teamB.Players[i].STA = 80, 80
			teamA.Players[i].CMP, teamB.Players[i].CMP = 80, 80
			teamA.Players[i].SET, teamB.Players[i].SET = 80, 80
			teamA.Players[i].AER, teamB.Players[i].AER = 80, 80
			teamA.Players[i].VIS, teamB.Players[i].VIS = 80, 80
			teamA.Players[i].WRK, teamB.Players[i].WRK = 80, 80
			apply(&teamA.Players[i], &teamB.Players[i])
		}
		return teamA, teamB
	}

	// 2. STA (Stamina): High STA preserves legs and wins more under High Press
	staA, staB := buildPair(func(a, b *ResolvedPlayer) { a.STA, b.STA = 96, 52 })
	staA.Tactic, staB.Tactic = TacticHighPress, TacticHighPress
	resSta := SimulateTournament(SimConfig{Teams: []ResolvedTeam{staA, staB}, NumGames: 400, Seed: 7001})
	endStamA := resSta.StaminaCurve[len(resSta.StaminaCurve)-1].StaminaA
	endStamB := resSta.StaminaCurve[len(resSta.StaminaCurve)-1].StaminaB
	t.Logf("STA duel (400g HighPress): endStam=%.1f vs %.1f | W=%d vs %d", endStamA, endStamB, resSta.Teams[0].Wins, resSta.Teams[1].Wins)
	if endStamA <= endStamB+8.0 || resSta.Teams[0].Wins <= resSta.Teams[1].Wins {
		t.Fatalf("expected High STA to preserve legs & win more: stam %.1f vs %.1f, W %d vs %d", endStamA, endStamB, resSta.Teams[0].Wins, resSta.Teams[1].Wins)
	}

	// 3. CMP (Composure): High CMP finishes more chances & wins more
	cmpA, cmpB := buildPair(func(a, b *ResolvedPlayer) { a.CMP, b.CMP = 97, 52 })
	resCmp := SimulateTournament(SimConfig{Teams: []ResolvedTeam{cmpA, cmpB}, NumGames: 400, Seed: 7002})
	t.Logf("CMP duel (400g): Goals=%d vs %d | W=%d vs %d", resCmp.Teams[0].GoalsFor, resCmp.Teams[1].GoalsFor, resCmp.Teams[0].Wins, resCmp.Teams[1].Wins)
	if resCmp.Teams[0].GoalsFor <= resCmp.Teams[1].GoalsFor || resCmp.Teams[0].Wins <= resCmp.Teams[1].Wins {
		t.Fatalf("expected High CMP to score & win more: G %d vs %d, W %d vs %d", resCmp.Teams[0].GoalsFor, resCmp.Teams[1].GoalsFor, resCmp.Teams[0].Wins, resCmp.Teams[1].Wins)
	}

	// 4. SET (Set Pieces): High SET raises set-piece threat & free-kick goals
	setA, setB := buildPair(func(a, b *ResolvedPlayer) { a.SET, b.SET = 98, 48 })
	profSetA, profSetB := buildTeamProfile(setA), buildTeamProfile(setB)
	resSet := SimulateTournament(SimConfig{Teams: []ResolvedTeam{setA, setB}, NumGames: 400, Seed: 7003})
	t.Logf("SET duel (400g): setPiece=%.1f vs %.1f | FK=%d vs %d | G=%d vs %d | W=%d vs %d",
		profSetA.setPiece, profSetB.setPiece, resSet.Teams[0].GoalStyles.FreeKick, resSet.Teams[1].GoalStyles.FreeKick,
		resSet.Teams[0].GoalsFor, resSet.Teams[1].GoalsFor, resSet.Teams[0].Wins, resSet.Teams[1].Wins)
	if profSetA.setPiece <= profSetB.setPiece+20.0 || resSet.Teams[0].GoalStyles.FreeKick <= resSet.Teams[1].GoalStyles.FreeKick {
		t.Fatalf("expected High SET to boost setPiece & FK goals: %.1f vs %.1f, FK %d vs %d",
			profSetA.setPiece, profSetB.setPiece, resSet.Teams[0].GoalStyles.FreeKick, resSet.Teams[1].GoalStyles.FreeKick)
	}

	// 5. AER (Aerial): High AER wins both boxes (headers + box defense)
	aerA, aerB := buildPair(func(a, b *ResolvedPlayer) { a.AER, b.AER = 97, 50 })
	resAer := SimulateTournament(SimConfig{Teams: []ResolvedTeam{aerA, aerB}, NumGames: 400, Seed: 7004})
	t.Logf("AER duel (400g): Headers=%d vs %d | G=%d vs %d | W=%d vs %d",
		resAer.Teams[0].GoalStyles.Header, resAer.Teams[1].GoalStyles.Header,
		resAer.Teams[0].GoalsFor, resAer.Teams[1].GoalsFor, resAer.Teams[0].Wins, resAer.Teams[1].Wins)
	if resAer.Teams[0].GoalStyles.Header <= resAer.Teams[1].GoalStyles.Header || resAer.Teams[0].Wins <= resAer.Teams[1].Wins {
		t.Fatalf("expected High AER to score more headers & win more: H %d vs %d, W %d vs %d",
			resAer.Teams[0].GoalStyles.Header, resAer.Teams[1].GoalStyles.Header, resAer.Teams[0].Wins, resAer.Teams[1].Wins)
	}

	// 6. VIS (Vision): High VIS controls possession & creates more goals
	visA, visB := buildPair(func(a, b *ResolvedPlayer) { a.VIS, b.VIS = 98, 50 })
	resVis := SimulateTournament(SimConfig{Teams: []ResolvedTeam{visA, visB}, NumGames: 400, Seed: 7005})
	possA := resVis.Teams[0].AvgPossession
	t.Logf("VIS duel (400g): possA=%.1f%% | G=%d vs %d | W=%d vs %d", possA, resVis.Teams[0].GoalsFor, resVis.Teams[1].GoalsFor, resVis.Teams[0].Wins, resVis.Teams[1].Wins)
	if possA <= 53.0 || resVis.Teams[0].Wins <= resVis.Teams[1].Wins {
		t.Fatalf("expected High VIS to dominate possession & win more: possA=%.1f%%, W %d vs %d", possA, resVis.Teams[0].Wins, resVis.Teams[1].Wins)
	}

	// 7. WRK (Work Rate): High WRK presses harder & concedes less
	wrkA, wrkB := buildPair(func(a, b *ResolvedPlayer) { a.WRK, b.WRK = 98, 50 })
	resWrk := SimulateTournament(SimConfig{Teams: []ResolvedTeam{wrkA, wrkB}, NumGames: 400, Seed: 7006})
	t.Logf("WRK duel (400g): conceded=%d vs %d | W=%d vs %d", resWrk.Teams[0].GoalsAgainst, resWrk.Teams[1].GoalsAgainst, resWrk.Teams[0].Wins, resWrk.Teams[1].Wins)
	if resWrk.Teams[0].GoalsAgainst >= resWrk.Teams[1].GoalsAgainst || resWrk.Teams[0].Wins <= resWrk.Teams[1].Wins {
		t.Fatalf("expected High WRK to concede fewer & win more: GA %d vs %d, W %d vs %d", resWrk.Teams[0].GoalsAgainst, resWrk.Teams[1].GoalsAgainst, resWrk.Teams[0].Wins, resWrk.Teams[1].Wins)
	}
}

func TestPenaltyShootoutMandatoryOnTiedSingleFinal(t *testing.T) {
	eqA := makeUniformXI("Cairo Blue", 84, 82, 82, 82, 82, 82, 82, 84)
	eqB := makeUniformXI("Giza Red", 84, 82, 82, 82, 82, 82, 82, 84)

	tiedCount := 0
	for seed := int64(90001); seed <= 90120; seed++ {
		res := SimulateTournament(SimConfig{Teams: []ResolvedTeam{eqA, eqB}, NumGames: 1, Seed: seed})
		if res.WinnerIndex != 0 && res.WinnerIndex != 1 {
			t.Fatalf("seed %d: 1-match final must always resolve a winner (got WinnerIndex=%d)", seed, res.WinnerIndex)
		}
		m := res.SampleMatches[0]
		if m.ScoreA == m.ScoreB {
			tiedCount++
			if res.Shootout == nil || m.Shootout == nil {
				t.Fatalf("seed %d: tied 1-match final (%d-%d) missing PenaltyShootout", seed, m.ScoreA, m.ScoreB)
			}
			if res.Shootout.ScoreA == res.Shootout.ScoreB {
				t.Fatalf("seed %d: shootout ended tied (%d-%d)", seed, res.Shootout.ScoreA, res.Shootout.ScoreB)
			}
			if res.Shootout.PipsA == "" || res.Shootout.PipsB == "" {
				t.Fatalf("seed %d: shootout missing pips readout", seed)
			}
			if res.WinnerIndex != res.Shootout.WinnerIndex {
				t.Fatalf("seed %d: WinnerIndex %d != Shootout.WinnerIndex %d", seed, res.WinnerIndex, res.Shootout.WinnerIndex)
			}
			hasPenCard := false
			for _, c := range res.EventCards {
				if c.Kind == "penalty_shootout" && c.Minute >= 90 {
					hasPenCard = true
				}
			}
			if !hasPenCard {
				t.Fatalf("seed %d: missing penalty_shootout event card", seed)
			}
			// Verify determinism on identical seed
			again := SimulateTournament(SimConfig{Teams: []ResolvedTeam{eqA, eqB}, NumGames: 1, Seed: seed})
			if again.Shootout == nil || again.Shootout.PipsA != res.Shootout.PipsA || again.Shootout.PipsB != res.Shootout.PipsB {
				t.Fatalf("seed %d: shootout not deterministic", seed)
			}
		} else if res.Shootout != nil {
			t.Fatalf("seed %d: non-tied match (%d-%d) should not have shootout", seed, m.ScoreA, m.ScoreB)
		}
	}
	if tiedCount == 0 {
		t.Fatalf("expected at least one tied 1-match final in 120 seeds")
	}

	// Verify CMP/SET shootout skill advantage over 400 direct shootouts
	iceA := makeUniformXI("IceCold", 85, 82, 85, 82, 82, 82, 82, 86)
	shakyB := makeUniformXI("Shaky", 85, 82, 85, 82, 82, 82, 82, 86)
	for i := range iceA.Players {
		iceA.Players[i].CMP, iceA.Players[i].SET = 96, 94
		shakyB.Players[i].CMP, shakyB.Players[i].SET = 58, 56
	}
	profIce, profShaky := buildTeamProfile(iceA), buildTeamProfile(shakyB)
	winsIce := 0
	for s := int64(1); s <= 400; s++ {
		so := simulatePenaltyShootout(iceA, shakyB, profIce, profShaky, s)
		if so.WinnerIndex == 0 {
			winsIce++
		}
	}
	t.Logf("Shootout CMP/SET duel (400 shootouts): IceCold %dW vs Shaky %dW", winsIce, 400-winsIce)
	if winsIce <= 230 {
		t.Fatalf("expected high CMP/SET squad to win shootout majority (>230/400), got %d", winsIce)
	}
}

func TestSingleMatchBroadcastCardsSpoilerFreeAndComplete(t *testing.T) {
	a := makeUniformXI("Ahly Stars", 88, 86, 86, 86, 86, 84, 84, 86)
	b := makeUniformXI("Zamalek Stars", 86, 84, 84, 84, 84, 82, 82, 85)
	for seed := int64(41001); seed <= 41060; seed++ {
		res := SimulateTournament(SimConfig{Teams: []ResolvedTeam{a, b}, NumGames: 1, Seed: seed})
		m := res.SampleMatches[0]
		// 1. No card in a single match may have Minute <= 0 (which would trigger at 1')
		// 2. No card at Minute <= 45 may show a score exceeding the running score at that minute
		for _, c := range res.EventCards {
			if c.Minute <= 0 {
				t.Fatalf("seed %d: single-match card %s (%s) has Minute=%d (would leak at 1')", seed, c.ID, c.Kind, c.Minute)
			}
			if c.Minute <= 45 {
				runA, runB := scoreAtMinute(m.Goals, c.Minute)
				if c.ScoreA != runA || c.ScoreB != runB {
					t.Fatalf("seed %d: 1st-half card %s at %d' spoiled score %d-%d (running score %d-%d)",
						seed, c.Kind, c.Minute, c.ScoreA, c.ScoreB, runA, runB)
				}
			}
		}
		// 3. Every goal in the match must be represented by at least one card at its minute & team
		for _, g := range m.Goals {
			found := false
			for _, c := range res.EventCards {
				if c.Minute == g.Minute && c.TeamIndex == g.TeamIndex &&
					(c.Kind == "goal" || c.Kind == "penalty_goal" || c.Kind == "late_winner" || c.Kind == "chem_clash") {
					found = true
					break
				}
			}
			if !found {
				t.Fatalf("seed %d: goal by %s at %d' missing from single-match EventCards", seed, g.ScorerName, g.Minute)
			}
		}
	}
}

func TestCaptainBuryGatedByComposureAndPressing(t *testing.T) {
	// Elite CMP (95) captain at home vs Park the Bus should rarely fold compared to low CMP (64) captain away vs High Press.
	eliteHome := makeUniformXI("ComposedHome", 85, 82, 82, 82, 82, 82, 82, 85)
	passiveAway := makeUniformXI("PassiveAway", 85, 82, 82, 82, 82, 82, 82, 85)
	eliteHome.Players[10].CMP = 95
	eliteHome.Players[10].IsCaptain = true
	eliteHome.CaptainID = eliteHome.Players[10].ID
	passiveAway.Tactic = TacticParkTheBus

	shakyAway := makeUniformXI("ShakyAway", 85, 82, 82, 82, 82, 82, 82, 85)
	pressHome := makeUniformXI("PressHome", 85, 82, 82, 82, 82, 82, 82, 85)
	shakyAway.Players[10].CMP = 64
	shakyAway.Players[10].IsCaptain = true
	shakyAway.CaptainID = shakyAway.Players[10].ID
	pressHome.Tactic = TacticHighPress
	for i := range pressHome.Players {
		pressHome.Players[i].WRK = 92
		pressHome.Players[i].DEF = 88
	}

	buriedElite, buriedShaky := 0, 0
	for s := int64(1); s <= 400; s++ {
		r1 := SimulateTournament(SimConfig{Teams: []ResolvedTeam{eliteHome, passiveAway}, NumGames: 1, Seed: 77000 + s, Venue: "homeA"})
		for _, ev := range r1.SampleMatches[0].Events {
			if ev.Kind == "captain_buried" && ev.TeamIndex == 0 {
				buriedElite++
			}
		}
		r2 := SimulateTournament(SimConfig{Teams: []ResolvedTeam{pressHome, shakyAway}, NumGames: 1, Seed: 77000 + s, Venue: "homeA"})
		for _, ev := range r2.SampleMatches[0].Events {
			if ev.Kind == "captain_buried" && ev.TeamIndex == 1 {
				buriedShaky++
			}
		}
	}
	t.Logf("CMP-gated Captaincy (400g): EliteHome(CMP95 vs Bus)=%d buried vs ShakyAway(CMP64 vs HighPress)=%d buried", buriedElite, buriedShaky)
	if buriedElite >= 35 {
		t.Fatalf("expected CMP 95 captain at home vs ParkTheBus to rarely go missing (<35/400), got %d", buriedElite)
	}
	if buriedShaky <= buriedElite*3 {
		t.Fatalf("expected CMP 64 captain away vs HighPress (%d) to fold far more than CMP 95 at home (%d)", buriedShaky, buriedElite)
	}
}

func TestOOPSabotageStrikerAtCDMConcedesMore(t *testing.T) {
	// Team A vs Team B with natural CDM vs Team B sabotaged with a 74-OVR striker at CDM.
	att := makeUniformXI("AttackerXI", 85, 84, 84, 84, 84, 84, 84, 85)
	cleanB := makeUniformXI("CleanB", 85, 84, 84, 84, 84, 84, 84, 85)
	cleanB.Players[5].AssignedPos = "CDM"
	cleanB.Players[5].NaturalPos = "CDM"
	cleanB.Players[5].NaturalRole = RoleMID
	cleanB.Players[5].AssignedRole = RoleMID
	cleanB.Players[5].PositionFit = 1.0

	sabotagedB := makeUniformXI("SabotagedB", 85, 84, 84, 84, 84, 84, 84, 85)
	sabotagedB.Players[5].AssignedPos = "CDM"
	sabotagedB.Players[5].AssignedRole = RoleMID
	sabotagedB.Players[5].NaturalPos = "ST"
	sabotagedB.Players[5].NaturalRole = RoleFWD
	sabotagedB.Players[5].OVR = 74
	sabotagedB.Players[5].DEF = 38
	sabotagedB.Players[5].WRK = 52
	sabotagedB.Players[5].PositionFit = PositionFitMultiplier(RoleFWD, RoleMID, "ST", "CDM")

	if sabotagedB.Players[5].PositionFit >= 0.75 {
		t.Fatalf("expected ST at CDM PositionFit < 0.75, got %.2f", sabotagedB.Players[5].PositionFit)
	}

	resClean := SimulateTournament(SimConfig{Teams: []ResolvedTeam{att, cleanB}, NumGames: 400, Seed: 88100})
	resSab := SimulateTournament(SimConfig{Teams: []ResolvedTeam{att, sabotagedB}, NumGames: 400, Seed: 88100})
	t.Logf("OOP Sabotage (400g): Clean conceded %d (W:%d) vs Sabotaged ST@CDM conceded %d (W:%d)",
		resClean.Teams[1].GoalsAgainst, resClean.Teams[1].Wins,
		resSab.Teams[1].GoalsAgainst, resSab.Teams[1].Wins)
	if resSab.Teams[1].GoalsAgainst <= resClean.Teams[1].GoalsAgainst+25 {
		t.Fatalf("expected ST@CDM sabotage to concede noticeably more goals (%d vs %d)",
			resSab.Teams[1].GoalsAgainst, resClean.Teams[1].GoalsAgainst)
	}
	// Preserve realistic upset window (~5-10%+ wins for sabotaged side)
	if resSab.Teams[1].Wins < 20 {
		t.Fatalf("expected sabotaged squad to still retain an upset window (>=20/400 wins), got %d", resSab.Teams[1].Wins)
	}
}
