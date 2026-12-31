package main

import (
	"encoding/json"
	"strings"
	"testing"
	"unicode"
)

func containsArabic(s string) bool {
	for _, r := range s {
		if unicode.In(r, unicode.Arabic) {
			return true
		}
	}
	return false
}

func assertValidBilingualCard(t *testing.T, c SeriesEventCard) {
	t.Helper()
	if c.ID == "" {
		t.Errorf("card missing ID: %+v", c)
	}
	if c.Kind == "" || c.Category == "" {
		t.Errorf("card missing kind/category: %+v", c)
	}
	if c.Category != "chaos" && c.Category != "goals" && c.Category != "momentum" {
		t.Errorf("unexpected category %q on card %s", c.Category, c.ID)
	}
	if c.Severity < 2 || c.Severity > 3 {
		t.Errorf("unexpected severity %d on card %s", c.Severity, c.ID)
	}
	if strings.TrimSpace(c.TitleEn) == "" || strings.TrimSpace(c.DetailEn) == "" || strings.TrimSpace(c.TagEn) == "" {
		t.Errorf("card %s has empty EN text: %+v", c.ID, c)
	}
	if !containsArabic(c.TitleAr) || !containsArabic(c.DetailAr) || !containsArabic(c.TagAr) {
		t.Errorf("card %s missing Arabic text: %+v", c.ID, c)
	}
}

func TestCheckpointsAndBucketedCoverage100Games(t *testing.T) {
	teamA := makeUniformXI("Cairo Reds", 86, 84, 83, 84, 84, 83, 83, 86)
	teamB := makeUniformXI("Alex Blues", 86, 83, 84, 83, 83, 84, 83, 86)
	teamA.Ratings.AttChem, teamA.Ratings.DefChem = 85, 68
	teamB.Ratings.AttChem, teamB.Ratings.DefChem = 72, 65

	cfg := SimConfig{
		Teams:      []ResolvedTeam{teamA, teamB},
		NumGames:   100,
		DynamicElo: true,
		Seed:       424242,
	}
	res := SimulateTournament(cfg)

	// Checkpoints must be <= 100 and end on exact final W-D-L and Goals totals.
	if len(res.Checkpoints) == 0 || len(res.Checkpoints) > 100 {
		t.Fatalf("expected 1..100 checkpoints for 100 games, got %d", len(res.Checkpoints))
	}
	lastCP := res.Checkpoints[len(res.Checkpoints)-1]
	if lastCP.Game != 100 {
		t.Errorf("last checkpoint game = %d, want 100", lastCP.Game)
	}
	if lastCP.WinsA != res.Teams[0].Wins || lastCP.WinsB != res.Teams[1].Wins || lastCP.Draws != res.Teams[0].Draws {
		t.Errorf("checkpoint W-D-L (%d-%d-%d) != final (%d-%d-%d)",
			lastCP.WinsA, lastCP.Draws, lastCP.WinsB, res.Teams[0].Wins, res.Teams[0].Draws, res.Teams[1].Wins)
	}
	if lastCP.GoalsA != res.Teams[0].GoalsFor || lastCP.GoalsB != res.Teams[1].GoalsFor {
		t.Errorf("checkpoint goals (%d-%d) != final (%d-%d)",
			lastCP.GoalsA, lastCP.GoalsB, res.Teams[0].GoalsFor, res.Teams[1].GoalsFor)
	}
	// Check monotonic game numbers and W+D+L consistency across all checkpoints.
	for i, cp := range res.Checkpoints {
		if cp.WinsA+cp.WinsB+cp.Draws != cp.Game {
			t.Errorf("checkpoint[%d] W+D+L=%d != game=%d", i, cp.WinsA+cp.WinsB+cp.Draws, cp.Game)
		}
		if i > 0 && cp.Game <= res.Checkpoints[i-1].Game {
			t.Errorf("checkpoints not strictly increasing at index %d: %d <= %d", i, cp.Game, res.Checkpoints[i-1].Game)
		}
	}

	// Event cards: capped <= 30, valid EN/AR, early/mid/late coverage, no 3 identical kinds in a row.
	if len(res.EventCards) < 8 || len(res.EventCards) > 30 {
		t.Fatalf("expected 8..30 event cards on 100 games, got %d", len(res.EventCards))
	}
	var early, mid, late int
	for i, c := range res.EventCards {
		assertValidBilingualCard(t, c)
		if c.GameNumber <= 25 {
			early++
		} else if c.GameNumber <= 75 {
			mid++
		} else {
			late++
		}
		if i > 0 && c.GameNumber < res.EventCards[i-1].GameNumber {
			t.Errorf("eventCards not sorted chronologically at %d: G#%d < G#%d", i, c.GameNumber, res.EventCards[i-1].GameNumber)
		}
		if i >= 2 && c.Kind == res.EventCards[i-1].Kind && c.Kind == res.EventCards[i-2].Kind {
			t.Errorf("3 identical event card kinds back-to-back at %d: %s", i, c.Kind)
		}
	}
	if early == 0 || mid == 0 || late == 0 {
		t.Errorf("expected early/mid/late event coverage on 100 games, got early=%d mid=%d late=%d", early, mid, late)
	}

	// SampleMatches should include mid-series drama matches (games 11..85), deduped and sorted.
	midSamples := 0
	for i, sm := range res.SampleMatches {
		if sm.GameNumber > 10 && sm.GameNumber <= 85 {
			midSamples++
		}
		if i > 0 && sm.GameNumber <= res.SampleMatches[i-1].GameNumber {
			t.Errorf("sampleMatches not strictly sorted & deduped at %d: %d <= %d", i, sm.GameNumber, res.SampleMatches[i-1].GameNumber)
		}
	}
	if midSamples != 4 {
		t.Errorf("expected 4 mid-series drama matches in SampleMatches for 100 games, got %d", midSamples)
	}

	// Byte-for-byte determinism check.
	res2 := SimulateTournament(cfg)
	b1, _ := json.Marshal(res)
	b2, _ := json.Marshal(res2)
	if string(b1) != string(b2) {
		t.Fatalf("SimulateTournament not byte-for-byte deterministic with event cards enabled")
	}
}

func TestCheckpointsCap1000GamesAndSingleMatchChronology(t *testing.T) {
	teamA := makeUniformXI("Ahly XI", 87, 85, 84, 84, 85, 83, 84, 87)
	teamB := makeUniformXI("Zamalek XI", 86, 84, 84, 83, 84, 82, 83, 86)

	res1000 := SimulateTournament(SimConfig{Teams: []ResolvedTeam{teamA, teamB}, NumGames: 1000, DynamicElo: true, Seed: 999111})
	if len(res1000.Checkpoints) == 0 || len(res1000.Checkpoints) > 100 {
		t.Fatalf("expected 1..100 checkpoints for 1000 games, got %d", len(res1000.Checkpoints))
	}
	last := res1000.Checkpoints[len(res1000.Checkpoints)-1]
	if last.Game != 1000 || last.WinsA != res1000.Teams[0].Wins || last.WinsB != res1000.Teams[1].Wins || last.Draws != res1000.Teams[0].Draws {
		t.Errorf("1000-game final checkpoint mismatch: %+v vs teams %+v/%+v", last, res1000.Teams[0], res1000.Teams[1])
	}
	if len(res1000.EventCards) > 30 {
		t.Errorf("eventCards exceeded cap on 1000 games: %d", len(res1000.EventCards))
	}

	// Single-match mode: check all emitted event cards are sorted by minute ascending.
	for seed := int64(100); seed < 140; seed++ {
		one := SimulateTournament(SimConfig{Teams: []ResolvedTeam{teamA, teamB}, NumGames: 1, DynamicElo: false, Seed: seed})
		for i, c := range one.EventCards {
			assertValidBilingualCard(t, c)
			if i > 0 && c.Minute < one.EventCards[i-1].Minute {
				t.Errorf("seed %d single match eventCards out of minute order: %d < %d", seed, c.Minute, one.EventCards[i-1].Minute)
			}
		}
		// Any penalty incident on a single match must carry an outcome ("scored"|"saved"|"missed").
		for _, m := range one.SampleMatches {
			for _, inc := range m.Events {
				if inc.Kind == "penalty" {
					if inc.Outcome != "scored" && inc.Outcome != "saved" && inc.Outcome != "missed" {
						t.Errorf("seed %d penalty incident missing valid outcome: %+v", seed, inc)
					}
				}
			}
		}
	}
}

func TestAllEventCardDetectors(t *testing.T) {
	teamA := makeUniformXI("Blue Eagles", 86, 84, 84, 84, 84, 84, 84, 86)
	teamB := makeUniformXI("Red Lions", 85, 83, 83, 83, 83, 83, 83, 85)
	teamA.Ratings.AttChem, teamA.Ratings.DefChem = 90, 72
	teamB.Ratings.AttChem, teamB.Ratings.DefChem = 68, 66

	// 1. Hat-trick + Comeback + Late Winner + Chaos Thriller
	goals := []GoalEvent{
		{Minute: 12, TeamIndex: 1, ScorerID: "b1", ScorerName: "Opp1"},
		{Minute: 30, TeamIndex: 1, ScorerID: "b1", ScorerName: "Opp1"},
		{Minute: 55, TeamIndex: 0, ScorerID: "a1", ScorerName: "Salah"},
		{Minute: 74, TeamIndex: 0, ScorerID: "a1", ScorerName: "Salah"},
		{Minute: 89, TeamIndex: 0, ScorerID: "a1", ScorerName: "Salah"},
	}
	incs := []MatchIncident{
		{Minute: 40, TeamIndex: 0, Kind: "red_card", PlayerName: "Defender X"},
		{Minute: 62, TeamIndex: 1, Kind: "penalty", Outcome: "saved", PlayerName: "Opp1"},
		{Minute: 70, TeamIndex: 0, Kind: "injury", PlayerName: "Mid Y"},
	}
	drama := analyzeMatchDrama(3, 2, goals, incs)
	if !drama.HasHatTrick || drama.HatTrickCount != 3 || drama.HatTrickScorer != "Salah" {
		t.Errorf("expected hat-trick for Salah, got %+v", drama)
	}
	if !drama.HasComeback || drama.ComebackTeam != 0 || drama.ComebackDeficit != 2 {
		t.Errorf("expected 2-goal comeback for Team A, got %+v", drama)
	}
	if !drama.HasLateDecisive || !drama.LateGoalIsWinner || drama.LateGoalMin != 89 {
		t.Errorf("expected 89' late winner, got %+v", drama)
	}

	lastSwing := -100
	cards := collectMatchEventCards(matchEventContext{
		Seed:            77,
		GameNumber:      5,
		NumGames:        100,
		DynamicElo:      true,
		TeamA:           teamA,
		TeamB:           teamB,
		ScoreA:          3,
		ScoreB:          2,
		EloABefore:      1600,
		EloBBefore:      1700, // Team A is 100-Elo underdog (margin 1 -> no upset, wait test upset separately)
		EloWindowDeltaA: 52,
		HasEloWindow:    true,
		SavesA:          4,
		BigSavesA:       3,
		GKNameA:         "El-Hadary",
		GKNameB:         "Alisson",
		PrevLeadTeam:    1,
		NewLeadTeam:     0,
		PrevStreakTeam:  1,
		PrevStreakCount: 5,
		NewStreakTeam:   0,
		NewStreakCount:  1,
		Goals:           goals,
		Incidents:       incs,
	}, drama, &lastSwing)

	gotKinds := make(map[string]SeriesEventCard)
	for _, c := range cards {
		assertValidBilingualCard(t, c)
		gotKinds[c.Kind] = c
	}
	for _, want := range []string{
		"momentum_switch", "streak_snapped", "hat_trick", "red_card",
		"penalty_saved", "injury", "late_winner", "comeback",
		"gk_masterclass", "chaos_thriller", "chem_clash",
	} {
		if _, ok := gotKinds[want]; !ok {
			t.Errorf("missing expected event card kind %q; got %v", want, gotKinds)
		}
	}
	// Verify red_card aftermath celebrates 10-man win!
	if !strings.Contains(strings.ToLower(gotKinds["red_card"].DetailEn), "10-man victory") {
		t.Errorf("expected red_card aftermath to mention 10-man victory, got %q", gotKinds["red_card"].DetailEn)
	}
	// Verify late_winner AR includes authentic Egyptian phrasing
	if !strings.Contains(gotKinds["late_winner"].TitleAr, "البلس ٩٠") {
		t.Errorf("expected late_winner TitleAr to include 'البلس ٩٠', got %q", gotKinds["late_winner"].TitleAr)
	}

	// 2. Super Hat-Trick (4+), Penalty Goal (70'+), Penalty Missed, Win Streak (6), Clean Sheet Run (3), Upset (≥80 lower Elo win by ≥2)
	goals2 := []GoalEvent{
		{Minute: 10, TeamIndex: 0, ScorerID: "st", ScorerName: "Zizo"},
		{Minute: 28, TeamIndex: 0, ScorerID: "st", ScorerName: "Zizo"},
		{Minute: 52, TeamIndex: 0, ScorerID: "st", ScorerName: "Zizo"},
		{Minute: 78, TeamIndex: 0, ScorerID: "st", ScorerName: "Zizo", GoalType: "Pen"},
	}
	incs2 := []MatchIncident{
		{Minute: 78, TeamIndex: 0, Kind: "penalty", Outcome: "scored", PlayerName: "Zizo"},
		{Minute: 44, TeamIndex: 1, Kind: "penalty", Outcome: "missed", PlayerName: "Striker B"},
	}
	drama2 := analyzeMatchDrama(4, 0, goals2, incs2)
	cards2 := collectMatchEventCards(matchEventContext{
		Seed:           88,
		GameNumber:     10,
		NumGames:       100,
		TeamA:          teamA,
		TeamB:          teamB,
		ScoreA:         4,
		ScoreB:         0,
		EloABefore:     1500,
		EloBBefore:     1610, // 110 Elo underdog wins by 4!
		NewStreakTeam:  0,
		NewStreakCount: 6,
		CSStreakA:      3,
		Goals:          goals2,
		Incidents:      incs2,
	}, drama2, &lastSwing)

	gotKinds2 := make(map[string]SeriesEventCard)
	for _, c := range cards2 {
		assertValidBilingualCard(t, c)
		gotKinds2[c.Kind] = c
	}
	for _, want := range []string{"hat_trick", "penalty_goal", "penalty_missed", "win_streak", "clean_sheet_run", "upset"} {
		if _, ok := gotKinds2[want]; !ok {
			t.Errorf("missing expected event card kind %q in batch 2", want)
		}
	}
	if !strings.Contains(gotKinds2["hat_trick"].TitleEn, "Super Hat-Trick") {
		t.Errorf("expected Super Hat-Trick title for 4 goals, got %q", gotKinds2["hat_trick"].TitleEn)
	}
}

func TestPenaltyOutcomesAcrossSeries(t *testing.T) {
	teamA := makeUniformXI("Alpha", 85, 82, 82, 82, 82, 82, 82, 85)
	teamB := makeUniformXI("Beta", 85, 82, 82, 82, 82, 82, 82, 85)
	res := SimulateTournament(SimConfig{Teams: []ResolvedTeam{teamA, teamB}, NumGames: 400, DynamicElo: false, Seed: 12345})

	outcomes := map[string]int{}
	for _, m := range res.SampleMatches {
		for _, inc := range m.Events {
			if inc.Kind == "penalty" {
				outcomes[inc.Outcome]++
			}
		}
	}
	for _, c := range res.EventCards {
		if c.Kind == "penalty_goal" {
			outcomes["card_scored"]++
		} else if c.Kind == "penalty_saved" {
			outcomes["card_saved"]++
		} else if c.Kind == "penalty_missed" {
			outcomes["card_missed"]++
		}
	}
	t.Logf("Observed penalty outcomes (sampleMatches + cards): %+v", outcomes)
	if outcomes["scored"]+outcomes["saved"]+outcomes["missed"] == 0 {
		t.Errorf("expected at least one penalty incident with outcome in 400-game sample")
	}
	if outcomes[""] > 0 {
		t.Errorf("found penalty incident(s) with empty outcome: %d", outcomes[""])
	}
}

func TestChemistryLinkGoalCommentary(t *testing.T) {
	teamA := makeUniformXI("Cairo Stars", 86, 84, 84, 84, 84, 84, 84, 86)
	teamB := makeUniformXI("Rivals", 85, 84, 84, 84, 84, 84, 84, 85)
	goals := []GoalEvent{
		{
			Minute:        34,
			TeamIndex:     0,
			ScorerID:      "p1",
			ScorerName:    "Mohamed Salah",
			AssistID:      "p2",
			AssistName:    "Omar Marmoush",
			ChemLinkKind:  "perfect",
			ChemLinkBonus: 7,
			ChemLinkLabel: "Al Ahly + Egypt",
		},
		{
			Minute:        68,
			TeamIndex:     1,
			ScorerID:      "b1",
			ScorerName:    "Vinicius",
			AssistID:      "b2",
			AssistName:    "Bellingham",
			ChemLinkKind:  "club",
			ChemLinkBonus: 3,
			ChemLinkLabel: "Real Madrid",
		},
	}
	drama := analyzeMatchDrama(1, 1, goals, nil)
	lastSwing := 0
	cards := collectMatchEventCards(matchEventContext{
		Seed:       42,
		GameNumber: 1,
		NumGames:   1,
		TeamA:      teamA,
		TeamB:      teamB,
		ScoreA:     1,
		ScoreB:     1,
		Goals:      goals,
	}, drama, &lastSwing)

	foundPerfect := false
	foundClub := false
	for _, c := range cards {
		if c.Kind == "chem_clash" && c.ChemKind == "perfect" {
			foundPerfect = true
			if !strings.Contains(c.ChemBadgeEn, "+7") || !strings.Contains(c.ChemBadgeAr, "+٧") {
				t.Errorf("expected +7 badge on perfect link card, got en=%q ar=%q", c.ChemBadgeEn, c.ChemBadgeAr)
			}
		}
		if c.Kind == "chem_clash" && c.ChemKind == "club" {
			foundClub = true
			if !strings.Contains(c.ChemBadgeEn, "+3") || !strings.Contains(c.ChemBadgeAr, "+٣") {
				t.Errorf("expected +3 badge on club link card, got en=%q ar=%q", c.ChemBadgeEn, c.ChemBadgeAr)
			}
		}
	}
	if !foundPerfect || !foundClub {
		t.Errorf("expected both perfect (+7) and club (+3) chemistry commentary cards, foundPerfect=%v foundClub=%v cards=%+v", foundPerfect, foundClub, cards)
	}
}

