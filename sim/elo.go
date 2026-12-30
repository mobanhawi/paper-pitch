package main

import (
	"fmt"
	"math"
	"math/rand/v2"
	"sort"
	"strings"
)

// OVRToElo maps a 1..99 FIFA/EA FC overall rating onto a World Football Elo scale.
// Example: 91 OVR -> 1820 Elo, 80 OVR -> 1600 Elo, 65 OVR -> 1300 Elo.
func OVRToElo(ovr int) float64 {
	return math.Round(1000.0 + float64(ovr-50)*20.0)
}

// PositionFitMultiplier returns how well a player performs when deployed out of their natural role.
func PositionFitMultiplier(naturalRole, assignedRole Role, naturalPos, assignedPos string) float64 {
	if naturalRole == assignedRole {
		if strings.EqualFold(naturalPos, assignedPos) {
			return 1.0
		}
		return 0.96 // Same line, slightly different flank/sub-role
	}
	// Goalkeeper swap is severe (hilarious & realistic!)
	if naturalRole == RoleGK || assignedRole == RoleGK {
		return 0.45
	}
	// Adjacent lines (DEF<->MID, MID<->FWD)
	if (naturalRole == RoleDEF && assignedRole == RoleMID) ||
		(naturalRole == RoleMID && assignedRole == RoleDEF) ||
		(naturalRole == RoleMID && assignedRole == RoleFWD) ||
		(naturalRole == RoleFWD && assignedRole == RoleMID) {
		return 0.88
	}
	// Opposite ends of outfield (DEF<->FWD)
	return 0.72
}

// EffectivePlayerElo applies the position-fit adjustment around a replacement baseline (1000).
func EffectivePlayerElo(baseElo, fit float64) float64 {
	// Scale the Elo above replacement (800) so a 90 OVR striker in goal drops sharply (~1250 instead of 1800)
	eff := 800.0 + (baseElo-800.0)*fit
	return math.Round(eff)
}

// ResolveTeams matches scanned players against the catalog and calculates Team/Line Elos.
func ResolveTeams(scan ScanPayload, catalog []CatalogPlayer) MatchupPayload {
	defaultColors := []string{"#2563eb", "#dc2626"}
	defaultNames := []string{"Blue Strikers", "Red United"}

	teams := make([]ResolvedTeam, 0, len(scan.Teams))
	for tIdx, st := range scan.Teams {
		name := strings.TrimSpace(st.Name)
		if name == "" {
			if tIdx < len(defaultNames) {
				name = defaultNames[tIdx]
			} else {
				name = fmt.Sprintf("Team %d", tIdx+1)
			}
		}
		color := strings.TrimSpace(st.Color)
		if color == "" {
			color = defaultColors[tIdx%len(defaultColors)]
		}

		resolvedPlayers := make([]ResolvedPlayer, 0, len(st.Players))
		for pIdx, sp := range st.Players {
			posStr := strings.TrimSpace(sp.Pos)
			var assignedPos string
			var assignedRole Role
			if posStr == "" {
				// Team 0 attacks downward (depth = y), Team 1 attacks upward (depth = 100-y)
				depth := sp.Y
				if tIdx == 1 {
					depth = 100.0 - sp.Y
				}
				assignedPos, assignedRole = InferPositionFromDepth(depth, sp.X)
			} else {
				assignedPos, assignedRole = NormalizePosition(posStr)
			}

			cp, conf := MatchPlayer(sp.RawName, catalog)
			var rp ResolvedPlayer
			if cp != nil {
				baseElo := OVRToElo(cp.OVR)
				fit := PositionFitMultiplier(cp.Role, assignedRole, cp.PrimaryPos, assignedPos)
				rp = ResolvedPlayer{
					ID:           fmt.Sprintf("%s-t%d-%d", cp.ID, tIdx, pIdx),
					RawName:      sp.RawName,
					Name:         cp.Name,
					Club:         cp.Club,
					Nation:       cp.Nation,
					AssignedPos:  assignedPos,
					AssignedRole: assignedRole,
					NaturalPos:   cp.PrimaryPos,
					NaturalRole:  cp.Role,
					X:            clampCoord(sp.X),
					Y:            clampCoord(sp.Y),
					OVR:          cp.OVR,
					PAC:          cp.PAC,
					SHO:          cp.SHO,
					PAS:          cp.PAS,
					DRI:          cp.DRI,
					DEF:          cp.DEF,
					PHY:          cp.PHY,
					GK:           cp.GK,
					BaseElo:      baseElo,
					PositionFit:  fit,
					EffectiveElo: EffectivePlayerElo(baseElo, fit),
					IsCustom:     false,
					MatchScore:   conf,
					WikiTitle:    cp.WikiTitle,
					ImageURL:     cp.ImageURL,
				}
			} else {
				rp = buildCustomPlayer(sp.RawName, assignedPos, assignedRole, pIdx)
				rp.ID = fmt.Sprintf("%s-t%d", rp.ID, tIdx)
				rp.X = clampCoord(sp.X)
				rp.Y = clampCoord(sp.Y)
			}
			resolvedPlayers = append(resolvedPlayers, rp)
		}

		rt := ResolvedTeam{
			Name:      name,
			Color:     color,
			Formation: DetectFormation(resolvedPlayers),
			Players:   resolvedPlayers,
		}
		rt.Ratings = ComputeTeamLineElos(rt.Players)
		teams = append(teams, rt)
	}

	// Populate head-to-head pre-match Elo win expectancies when 2 teams are present.
	if len(teams) >= 2 {
		ea := EloExpectedScore(teams[0].Ratings.Overall, teams[1].Ratings.Overall)
		teams[0].Ratings.WinProb = math.Round(ea*1000) / 1000
		teams[1].Ratings.WinProb = math.Round((1.0-ea)*1000) / 1000
	}

	return MatchupPayload{Teams: teams}
}

func clampCoord(v float64) float64 {
	if v < 4 {
		return 4
	}
	if v > 96 {
		return 96
	}
	return math.Round(v*10) / 10
}

// DetectFormation produces a classic "4-3-3" style string from assigned roles.
func DetectFormation(players []ResolvedPlayer) string {
	var def, mid, fwd int
	for _, p := range players {
		switch p.AssignedRole {
		case RoleDEF:
			def++
		case RoleMID:
			mid++
		case RoleFWD:
			fwd++
		}
	}
	return fmt.Sprintf("%d-%d-%d", def, mid, fwd)
}

// RecalculateMatchup updates position fits, effective Elos, formations, and line Elos
// after the user edits players on the pitch UI.
func RecalculateMatchup(m MatchupPayload) MatchupPayload {
	for ti := range m.Teams {
		for pi := range m.Teams[ti].Players {
			p := &m.Teams[ti].Players[pi]
			pos, role := NormalizePosition(p.AssignedPos)
			p.AssignedPos = pos
			p.AssignedRole = role
			if p.NaturalRole == "" {
				p.NaturalRole = role
				p.NaturalPos = pos
			}
			p.BaseElo = OVRToElo(p.OVR)
			p.PositionFit = PositionFitMultiplier(p.NaturalRole, p.AssignedRole, p.NaturalPos, p.AssignedPos)
			p.EffectiveElo = EffectivePlayerElo(p.BaseElo, p.PositionFit)
		}
		m.Teams[ti].Formation = DetectFormation(m.Teams[ti].Players)
		m.Teams[ti].Ratings = ComputeTeamLineElos(m.Teams[ti].Players)
	}
	if len(m.Teams) >= 2 {
		ea := EloExpectedScore(m.Teams[0].Ratings.Overall, m.Teams[1].Ratings.Overall)
		m.Teams[0].Ratings.WinProb = math.Round(ea*1000) / 1000
		m.Teams[1].Ratings.WinProb = math.Round((1.0-ea)*1000) / 1000
	}
	return m
}

// ComputeTeamLineElos computes Attack, Midfield, Defense, Goalkeeper, and Overall Team Elo.
// Intentionally rewards tactical balance and penalizes missing lines (e.g., no GK or 0 defenders!).
func ComputeTeamLineElos(players []ResolvedPlayer) LineElos {
	if len(players) == 0 {
		return LineElos{Overall: 1000, Attack: 1000, Midfield: 1000, Defense: 1000, Keeper: 1000}
	}

	var gkSum, defSum, midSum, fwdSum float64
	var gkCnt, defCnt, midCnt, fwdCnt int
	var allSum float64

	for _, p := range players {
		allSum += p.EffectiveElo
		switch p.AssignedRole {
		case RoleGK:
			// Keeper Elo also reflects actual GK attribute vs OVR
			gkSkillElo := OVRToElo(p.GK)
			if p.NaturalRole == RoleGK {
				gkSum += p.EffectiveElo
			} else {
				// Outfield player thrown in goal uses blend of GK stat and heavy penalty
				gkSum += math.Min(p.EffectiveElo, (p.EffectiveElo+gkSkillElo)/2.0)
			}
			gkCnt++
		case RoleDEF:
			defSum += p.EffectiveElo
			defCnt++
		case RoleMID:
			midSum += p.EffectiveElo
			midCnt++
		case RoleFWD:
			fwdSum += p.EffectiveElo
			fwdCnt++
		}
	}

	avgAll := allSum / float64(len(players))

	// Line Elos with tactical shape bonuses/penalties:
	// - Having 0 keepers is catastrophic (~-320 Elo on Keeper line)
	// - Stacking 6 forwards gives an attack boost (+), while leaving 0-1 defenders hurts Defense (-)
	var keeperElo float64
	if gkCnt > 0 {
		keeperElo = gkSum / float64(gkCnt)
	} else {
		keeperElo = math.Max(900, avgAll-320)
	}

	var defElo float64
	if defCnt > 0 {
		defElo = defSum / float64(defCnt)
		// Shape adjustment relative to a balanced 3-4 defender backline
		if defCnt == 1 {
			defElo -= 140
		} else if defCnt == 2 && len(players) >= 9 {
			defElo -= 75
		} else if defCnt >= 5 {
			defElo += 40
		}
	} else {
		defElo = math.Max(900, avgAll-280)
	}

	var midElo float64
	if midCnt > 0 {
		midElo = midSum / float64(midCnt)
		if midCnt == 1 && len(players) >= 9 {
			midElo -= 80
		} else if midCnt >= 5 {
			midElo += 35
		}
	} else {
		midElo = math.Max(950, avgAll-180)
	}

	var attElo float64
	if fwdCnt > 0 {
		attElo = fwdSum / float64(fwdCnt)
		if fwdCnt >= 4 {
			attElo += math.Min(110, float64(fwdCnt-3)*35)
		}
	} else {
		// No forwards -> midfielders have to score
		attElo = math.Max(950, midElo-170)
	}

	// Squad size fairness (if one team has fewer players than standard, slight handicap)
	sizePenalty := 0.0
	if len(players) < 5 {
		sizePenalty = float64(5-len(players)) * 45.0
	}

	overall := 0.28*attElo + 0.27*midElo + 0.28*defElo + 0.17*keeperElo - sizePenalty

	return LineElos{
		Overall:  math.Round(overall),
		Attack:   math.Round(attElo),
		Midfield: math.Round(midElo),
		Defense:  math.Round(defElo),
		Keeper:   math.Round(keeperElo),
	}
}

// EloExpectedScore returns standard Elo win expectancy for Rating A vs Rating B.
func EloExpectedScore(eloA, eloB float64) float64 {
	return 1.0 / (1.0 + math.Pow(10.0, (eloB-eloA)/400.0))
}

// goalDiffMultiplier follows World Football Elo Ratings scaling by margin of victory.
func goalDiffMultiplier(diff int) float64 {
	if diff < 0 {
		diff = -diff
	}
	switch {
	case diff <= 1:
		return 1.0
	case diff == 2:
		return 1.5
	case diff == 3:
		return 1.75
	default:
		return 1.75 + float64(diff-3)/8.0
	}
}

// samplePoisson draws an integer from Poisson(lambda) using Knuth's algorithm.
func samplePoisson(rng *rand.Rand, lambda float64) int {
	if lambda <= 0 {
		return 0
	}
	if lambda > 12 {
		lambda = 12
	}
	L := math.Exp(-lambda)
	k := 0
	p := 1.0
	for p > L {
		k++
		p *= rng.Float64()
	}
	return k - 1
}

// pickWeightedIndex chooses an index proportional to non-negative weights.
func pickWeightedIndex(rng *rand.Rand, weights []float64) int {
	total := 0.0
	for _, w := range weights {
		if w > 0 {
			total += w
		}
	}
	if total <= 0 {
		return rng.IntN(len(weights))
	}
	target := rng.Float64() * total
	acc := 0.0
	for i, w := range weights {
		if w > 0 {
			acc += w
			if target <= acc {
				return i
			}
		}
	}
	return len(weights) - 1
}

// SimulateTournament executes N Elo+Poisson matches and aggregates full tournament awards.
func SimulateTournament(cfg SimConfig) TournamentResult {
	if len(cfg.Teams) < 2 {
		return TournamentResult{}
	}
	n := cfg.NumGames
	if n < 1 {
		n = 1
	}
	if n > 10000 {
		n = 10000
	}

	// Ensure ratings are fresh
	recalc := RecalculateMatchup(MatchupPayload{Teams: cfg.Teams})
	teamA := recalc.Teams[0]
	teamB := recalc.Teams[1]

	var rng *rand.Rand
	if cfg.Seed != 0 {
		rng = rand.New(rand.NewPCG(uint64(cfg.Seed), uint64(cfg.Seed^0x517cc1b727220a95)))
	} else {
		rng = rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64()))
	}

	liveEloA := teamA.Ratings.Overall
	liveEloB := teamB.Ratings.Overall

	summaryA := TeamTournamentSummary{Name: teamA.Name, Color: teamA.Color, StartElo: liveEloA}
	summaryB := TeamTournamentSummary{Name: teamB.Name, Color: teamB.Color, StartElo: liveEloB}

	// Player stats accumulators
	type accStat struct {
		stat        PlayerTournamentStats
		ratingTotal float64
	}
	statsMap := make(map[string]*accStat)
	initTeamStats := func(tIdx int, t ResolvedTeam) {
		for _, p := range t.Players {
			statsMap[p.ID] = &accStat{
				stat: PlayerTournamentStats{
					PlayerID:    p.ID,
					Name:        p.Name,
					TeamIndex:   tIdx,
					TeamName:    t.Name,
					Role:        p.AssignedRole,
					AssignedPos: p.AssignedPos,
					ImageURL:    p.ImageURL,
					WikiTitle:   p.WikiTitle,
					IsCustom:    p.IsCustom,
				},
			}
		}
	}
	initTeamStats(0, teamA)
	initTeamStats(1, teamB)

	// Precompute scoring & assist weights for both rosters
	scorerWeights := func(players []ResolvedPlayer) []float64 {
		w := make([]float64, len(players))
		for i, p := range players {
			roleMult := 1.0
			switch p.AssignedRole {
			case RoleFWD:
				roleMult = 3.2
			case RoleMID:
				roleMult = 1.35
			case RoleDEF:
				roleMult = 0.28
			case RoleGK:
				roleMult = 0.015
			}
			skill := math.Pow(float64(p.SHO)/50.0, 2.1) * (0.65 + 0.35*p.PositionFit)
			w[i] = roleMult * skill
		}
		return w
	}
	assistWeights := func(players []ResolvedPlayer) []float64 {
		w := make([]float64, len(players))
		for i, p := range players {
			roleMult := 1.0
			switch p.AssignedRole {
			case RoleMID:
				roleMult = 2.6
			case RoleFWD:
				roleMult = 2.0
			case RoleDEF:
				roleMult = 0.65
			case RoleGK:
				roleMult = 0.04
			}
			skill := math.Pow(float64(p.PAS)/50.0, 1.9) * (0.65 + 0.35*p.PositionFit)
			w[i] = roleMult * skill
		}
		return w
	}

	scoreWA := scorerWeights(teamA.Players)
	scoreWB := scorerWeights(teamB.Players)
	assistWA := assistWeights(teamA.Players)
	assistWB := assistWeights(teamB.Players)

	// Find primary goalkeeper index for each team (if any)
	findGK := func(players []ResolvedPlayer) int {
		for i, p := range players {
			if p.AssignedRole == RoleGK {
				return i
			}
		}
		return -1
	}
	gkIdxA := findGK(teamA.Players)
	gkIdxB := findGK(teamB.Players)

	// Downsample Elo history to <= 60 points for crisp SVG charting
	historyStep := 1
	if n > 60 {
		historyStep = n / 60
	}
	eloHistory := []EloPoint{{Game: 0, EloA: liveEloA, EloB: liveEloB}}

	// Keep up to 25 sample matches (all matches if N <= 25, otherwise first 10 + last 15)
	sampleMatches := make([]MatchResult, 0, 25)

	biggestMargin := -1
	biggestWinText := ""

	for g := 1; g <= n; g++ {
		// Bounded form momentum from dynamic Elo (caps runaway feedback over long N-game series)
		momA := math.Max(-40, math.Min(40, liveEloA-teamA.Ratings.Overall))
		momB := math.Max(-40, math.Min(40, liveEloB-teamB.Ratings.Overall))

		// Tactical mismatch -> Expected Goals (xG)
		// Baseline ~1.35 goals/team shifted by (Attack+Midfield) vs (Defense+Keeper)
		attackPowerA := 0.65*teamA.Ratings.Attack + 0.35*teamA.Ratings.Midfield + momA*0.35
		defendPowerB := 0.62*teamB.Ratings.Defense + 0.38*teamB.Ratings.Keeper + momB*0.35

		attackPowerB := 0.65*teamB.Ratings.Attack + 0.35*teamB.Ratings.Midfield + momB*0.35
		defendPowerA := 0.62*teamA.Ratings.Defense + 0.38*teamA.Ratings.Keeper + momA*0.35

		xgA := 1.35 * math.Pow(10.0, (attackPowerA-defendPowerB)/560.0)
		xgB := 1.35 * math.Pow(10.0, (attackPowerB-defendPowerA)/560.0)

		// Add small matchday variance (form / weather / luck) and keep xG in realistic soccer bounds
		xgA = math.Max(0.22, math.Min(4.8, xgA*(0.85+rng.Float64()*0.30)))
		xgB = math.Max(0.22, math.Min(4.8, xgB*(0.85+rng.Float64()*0.30)))

		goalsA := samplePoisson(rng, xgA)
		goalsB := samplePoisson(rng, xgB)

		// Record W/D/L
		summaryA.GoalsFor += goalsA
		summaryA.GoalsAgainst += goalsB
		summaryB.GoalsFor += goalsB
		summaryB.GoalsAgainst += goalsA

		actualA := 0.5
		if goalsA > goalsB {
			summaryA.Wins++
			summaryB.Losses++
			actualA = 1.0
		} else if goalsB > goalsA {
			summaryB.Wins++
			summaryA.Losses++
			actualA = 0.0
		} else {
			summaryA.Draws++
			summaryB.Draws++
		}

		margin := goalsA - goalsB
		if margin < 0 {
			margin = -margin
		}
		if margin > biggestMargin {
			biggestMargin = margin
			if goalsA >= goalsB {
				biggestWinText = fmt.Sprintf("%s %d–%d %s (Game #%d)", teamA.Name, goalsA, goalsB, teamB.Name, g)
			} else {
				biggestWinText = fmt.Sprintf("%s %d–%d %s (Game #%d)", teamB.Name, goalsB, goalsA, teamA.Name, g)
			}
		}

		// Update Dynamic Elo
		if cfg.DynamicElo {
			expectedA := EloExpectedScore(liveEloA, liveEloB)
			kFactor := 24.0 * goalDiffMultiplier(goalsA-goalsB)
			delta := kFactor * (actualA - expectedA)
			liveEloA = math.Round((liveEloA+delta)*10) / 10
			liveEloB = math.Round((liveEloB-delta)*10) / 10
		}

		// Per-match player rating map
		matchGoals := make([]GoalEvent, 0, goalsA+goalsB)
		matchRatings := make(map[string]float64, len(teamA.Players)+len(teamB.Players))

		// Base match ratings (6.0–6.9 depending on skill & result)
		seedRatings := func(players []ResolvedPlayer, won, drew bool) {
			resultBonus := -0.35
			if won {
				resultBonus = 0.45
			} else if drew {
				resultBonus = 0.05
			}
			for _, p := range players {
				skillFactor := (float64(p.OVR) - 75.0) / 40.0
				r := 6.3 + resultBonus + skillFactor + (rng.Float64()-0.5)*0.9
				matchRatings[p.ID] = r
				statsMap[p.ID].stat.Games++
			}
		}
		seedRatings(teamA.Players, goalsA > goalsB, goalsA == goalsB)
		seedRatings(teamB.Players, goalsB > goalsA, goalsA == goalsB)

		// Assign goals & assists
		assignTeamGoals := func(tIdx int, count int, players []ResolvedPlayer, sw, aw []float64) {
			if len(players) == 0 {
				return
			}
			for i := 0; i < count; i++ {
				sIdx := pickWeightedIndex(rng, sw)
				scorer := players[sIdx]
				statsMap[scorer.ID].stat.Goals++
				matchRatings[scorer.ID] += 1.15

				ev := GoalEvent{
					Minute:     1 + rng.IntN(90),
					TeamIndex:  tIdx,
					ScorerID:   scorer.ID,
					ScorerName: scorer.Name,
				}
				// ~74% of soccer goals have an assist (pick someone other than scorer if team has >1 player)
				if len(players) > 1 && rng.Float64() < 0.74 {
					for tries := 0; tries < 5; tries++ {
						aIdx := pickWeightedIndex(rng, aw)
						if aIdx != sIdx {
							assister := players[aIdx]
							statsMap[assister.ID].stat.Assists++
							matchRatings[assister.ID] += 0.65
							ev.AssistID = assister.ID
							ev.AssistName = assister.Name
							break
						}
					}
				}
				matchGoals = append(matchGoals, ev)
			}
		}
		assignTeamGoals(0, goalsA, teamA.Players, scoreWA, assistWA)
		assignTeamGoals(1, goalsB, teamB.Players, scoreWB, assistWB)

		// Goalkeeper saves & clean sheets
		updateGK := func(players []ResolvedPlayer, gkIdx int, oppXG float64, conceded int) {
			if gkIdx < 0 || gkIdx >= len(players) {
				return
			}
			gk := players[gkIdx]
			shotsOnTarget := int(math.Round(oppXG*2.6)) + rng.IntN(3)
			if shotsOnTarget < conceded {
				shotsOnTarget = conceded
			}
			saves := shotsOnTarget - conceded
			statsMap[gk.ID].stat.Saves += saves
			matchRatings[gk.ID] += float64(saves)*0.18 - float64(conceded)*0.32
			if conceded == 0 {
				statsMap[gk.ID].stat.CleanSheets++
				matchRatings[gk.ID] += 0.85
			}
		}
		updateGK(teamA.Players, gkIdxA, xgB, goalsB)
		updateGK(teamB.Players, gkIdxB, xgA, goalsA)

		// Clean sheet defensive bonus for defenders
		awardDefCleanSheet := func(players []ResolvedPlayer, conceded int) {
			if conceded != 0 {
				return
			}
			for _, p := range players {
				if p.AssignedRole == RoleDEF {
					statsMap[p.ID].stat.CleanSheets++
					matchRatings[p.ID] += 0.45
				}
			}
		}
		awardDefCleanSheet(teamA.Players, goalsB)
		awardDefCleanSheet(teamB.Players, goalsA)

		// Clamp ratings to 3.5..10.0 and find Man of the Match
		motmID := ""
		motmName := ""
		motmRating := -1.0
		for id, r := range matchRatings {
			if r < 3.5 {
				r = 3.5
			}
			if r > 10.0 {
				r = 10.0
			}
			statsMap[id].ratingTotal += r
			if r > motmRating {
				motmRating = r
				motmID = id
				motmName = statsMap[id].stat.Name
			}
		}
		if motmID != "" {
			statsMap[motmID].stat.MotmAwards++
		}

		if g%historyStep == 0 || g == n {
			eloHistory = append(eloHistory, EloPoint{
				Game: g,
				EloA: math.Round(liveEloA),
				EloB: math.Round(liveEloB),
			})
		}

		keepSample := n <= 25 || g <= 10 || g > n-15
		if keepSample {
			sort.Slice(matchGoals, func(i, j int) bool {
				return matchGoals[i].Minute < matchGoals[j].Minute
			})
			sampleMatches = append(sampleMatches, MatchResult{
				GameNumber: g,
				ScoreA:     goalsA,
				ScoreB:     goalsB,
				EloAAfter:  math.Round(liveEloA),
				EloBAfter:  math.Round(liveEloB),
				Goals:      matchGoals,
				MVPName:    motmName,
				MVPRating:  math.Round(motmRating*10) / 10,
			})
		}
	}

	summaryA.EndElo = math.Round(liveEloA)
	summaryB.EndElo = math.Round(liveEloB)
	summaryA.WinRate = math.Round(float64(summaryA.Wins)/float64(n)*1000) / 10
	summaryB.WinRate = math.Round(float64(summaryB.Wins)/float64(n)*1000) / 10

	// Determine overall tournament winner (wins -> goal difference -> goals scored)
	winnerIdx := -1
	winnerName := "Dead Heat (Draw!)"
	gdA := summaryA.GoalsFor - summaryA.GoalsAgainst
	gdB := summaryB.GoalsFor - summaryB.GoalsAgainst
	if summaryA.Wins > summaryB.Wins ||
		(summaryA.Wins == summaryB.Wins && gdA > gdB) ||
		(summaryA.Wins == summaryB.Wins && gdA == gdB && summaryA.GoalsFor > summaryB.GoalsFor) {
		winnerIdx = 0
		winnerName = summaryA.Name
	} else if summaryB.Wins > summaryA.Wins ||
		(summaryB.Wins == summaryA.Wins && gdB > gdA) ||
		(summaryB.Wins == summaryA.Wins && gdB == gdA && summaryB.GoalsFor > summaryA.GoalsFor) {
		winnerIdx = 1
		winnerName = summaryB.Name
	}

	// Finalize player stats & awards
	allStats := make([]PlayerTournamentStats, 0, len(statsMap))
	for _, acc := range statsMap {
		if acc.stat.Games > 0 {
			acc.stat.AvgRating = math.Round((acc.ratingTotal/float64(acc.stat.Games))*100) / 100
		}
		allStats = append(allStats, acc.stat)
	}

	var goldenBoot, playmaker, goldenGlove, mvp *PlayerTournamentStats

	// Sort for Golden Boot
	scorers := append([]PlayerTournamentStats(nil), allStats...)
	sort.Slice(scorers, func(i, j int) bool {
		if scorers[i].Goals != scorers[j].Goals {
			return scorers[i].Goals > scorers[j].Goals
		}
		if scorers[i].Assists != scorers[j].Assists {
			return scorers[i].Assists > scorers[j].Assists
		}
		return scorers[i].AvgRating > scorers[j].AvgRating
	})
	if len(scorers) > 0 && scorers[0].Goals > 0 {
		gb := scorers[0]
		goldenBoot = &gb
	}

	// Top scorers slice (top 8 with > 0 goals)
	topScorers := make([]PlayerTournamentStats, 0, 8)
	for _, s := range scorers {
		if s.Goals > 0 && len(topScorers) < 8 {
			topScorers = append(topScorers, s)
		}
	}

	// Playmaker (most assists)
	assisters := append([]PlayerTournamentStats(nil), allStats...)
	sort.Slice(assisters, func(i, j int) bool {
		if assisters[i].Assists != assisters[j].Assists {
			return assisters[i].Assists > assisters[j].Assists
		}
		return assisters[i].AvgRating > assisters[j].AvgRating
	})
	if len(assisters) > 0 && assisters[0].Assists > 0 {
		pm := assisters[0]
		playmaker = &pm
	}

	// Golden Glove (goalkeepers ranked by clean sheets -> saves -> rating)
	keepers := make([]PlayerTournamentStats, 0, 4)
	for _, s := range allStats {
		if s.Role == RoleGK {
			keepers = append(keepers, s)
		}
	}
	sort.Slice(keepers, func(i, j int) bool {
		if keepers[i].CleanSheets != keepers[j].CleanSheets {
			return keepers[i].CleanSheets > keepers[j].CleanSheets
		}
		if keepers[i].Saves != keepers[j].Saves {
			return keepers[i].Saves > keepers[j].Saves
		}
		return keepers[i].AvgRating > keepers[j].AvgRating
	})
	if len(keepers) > 0 {
		gg := keepers[0]
		goldenGlove = &gg
	}

	// Player of the Tournament (MVP)
	sort.Slice(allStats, func(i, j int) bool {
		if allStats[i].AvgRating != allStats[j].AvgRating {
			return allStats[i].AvgRating > allStats[j].AvgRating
		}
		return allStats[i].MotmAwards > allStats[j].MotmAwards
	})
	if len(allStats) > 0 {
		best := allStats[0]
		mvp = &best
	}

	return TournamentResult{
		NumGames:       n,
		WinnerIndex:    winnerIdx,
		WinnerName:     winnerName,
		Teams:          []TeamTournamentSummary{summaryA, summaryB},
		GoldenBoot:     goldenBoot,
		Playmaker:      playmaker,
		GoldenGlove:    goldenGlove,
		TournamentMVP:  mvp,
		TopScorers:     topScorers,
		AllPlayerStats: allStats,
		SampleMatches:  sampleMatches,
		EloHistory:     eloHistory,
		BiggestWin:     biggestWinText,
	}
}
