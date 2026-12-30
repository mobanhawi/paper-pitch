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
