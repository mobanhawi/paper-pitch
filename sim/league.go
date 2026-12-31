package main

import (
	"fmt"
	"math"
	"sort"
)

// LeagueConfig configures a deterministic 5-player double round-robin mini-league.
type LeagueConfig struct {
	Teams []ResolvedTeam `json:"teams"`
	Seed  int64          `json:"seed"`
}

// LeagueFixture holds the result of one Home & Away match in the mini-league.
type LeagueFixture struct {
	Matchday       int               `json:"matchday"`
	MatchIndex     int               `json:"matchIndex"`
	HomeIdx        int               `json:"homeIdx"`
	AwayIdx        int               `json:"awayIdx"`
	HomeName       string            `json:"homeName"`
	AwayName       string            `json:"awayName"`
	HomeColor      string            `json:"homeColor"`
	AwayColor      string            `json:"awayColor"`
	HomeGoals      int               `json:"homeGoals"`
	AwayGoals      int               `json:"awayGoals"`
	IsUpset        bool              `json:"isUpset"`
	IsTitleDecider bool              `json:"isTitleDecider"`
	DramaScore     float64           `json:"dramaScore"`
	SummaryEn      string            `json:"summaryEn"`
	SummaryAr      string            `json:"summaryAr"`
	Goals          []GoalEvent       `json:"goals,omitempty"`
	EventCards     []SeriesEventCard `json:"eventCards,omitempty"`
}

// LeagueStandingRow represents one row in the 5-team standings table.
type LeagueStandingRow struct {
	Rank         int     `json:"rank"`
	TeamIndex    int     `json:"teamIndex"`
	TeamName     string  `json:"teamName"`
	Color        string  `json:"color"`
	Played       int     `json:"played"`
	Wins         int     `json:"wins"`
	Draws        int     `json:"draws"`
	Losses       int     `json:"losses"`
	GoalsFor     int     `json:"goalsFor"`
	GoalsAgainst int     `json:"goalsAgainst"`
	GoalDiff     int     `json:"goalDiff"`
	Points       int     `json:"points"`
	AttChem      int     `json:"attChem"`
	DefChem      int     `json:"defChem"`
	OverallElo   float64 `json:"overallElo"`
}

// LeagueMatchdaySnapshot captures one matchday's fixtures and live table for the 5-second ticker.
type LeagueMatchdaySnapshot struct {
	Matchday     int                 `json:"matchday"`
	Fixtures     []LeagueFixture     `json:"fixtures"`
	LeaderIdx    int                 `json:"leaderIdx"`
	LeaderName   string              `json:"leaderName"`
	LeaderPoints int                 `json:"leaderPoints"`
	HighlightEn  string              `json:"highlightEn"`
	HighlightAr  string              `json:"highlightAr"`
	PauseReason  string              `json:"pauseReason,omitempty"` // "", "upset", "title_decider"
	Standings    []LeagueStandingRow `json:"standings"`
}

// LeagueResult is the deterministic output of SimulateLeague for all 20 Home & Away matches.
type LeagueResult struct {
	Seed                 int64                    `json:"seed"`
	TotalMatchdays       int                      `json:"totalMatchdays"`
	Fixtures             []LeagueFixture          `json:"fixtures"`
	Matchdays            []LeagueMatchdaySnapshot `json:"matchdays"`
	Standings            []LeagueStandingRow      `json:"standings"`
	StandingsOrder       []int                    `json:"standingsOrder"`
	ChampionIndex        int                      `json:"championIndex"`
	ChampionName         string                   `json:"championName"`
	WoodenSpoonIndex     int                      `json:"woodenSpoonIndex"`
	WoodenSpoonName      string                   `json:"woodenSpoonName"`
	WildestMatch         *LeagueFixture           `json:"wildestMatch,omitempty"`
	BiggestUpset         *LeagueFixture           `json:"biggestUpset,omitempty"`
	TitleDeciderMatchday int                      `json:"titleDeciderMatchday"`
	BiggestUpsetMatchday int                      `json:"biggestUpsetMatchday"`
	EventCards           []SeriesEventCard        `json:"eventCards,omitempty"`
}

type scheduledPair struct {
	matchday int
	homeIdx  int
	awayIdx  int
}

// buildDoubleRoundRobinSchedule generates a balanced Berger/circle-method double round-robin schedule.
// For 5 teams, this yields 10 matchdays x 2 fixtures = 20 Home & Away matches (every pair meets once Home and once Away).
func buildDoubleRoundRobinSchedule(numTeams int) []scheduledPair {
	if numTeams < 2 {
		return nil
	}
	slots := make([]int, 0, numTeams+1)
	for i := 0; i < numTeams; i++ {
		slots = append(slots, i)
	}
	if len(slots)%2 == 1 {
		slots = append(slots, -1) // BYE sentinel for odd team counts (e.g. 5 teams)
	}
	n := len(slots)
	halfRounds := n - 1

	firstHalf := make([]scheduledPair, 0, numTeams*(numTeams-1)/2)
	order := append([]int(nil), slots...)

	for r := 0; r < halfRounds; r++ {
		matchday := r + 1
		for p := 0; p < n/2; p++ {
			a := order[p]
			b := order[n-1-p]
			if a == -1 || b == -1 {
				continue
			}
			home, away := a, b
			if (p == 0 && r%2 == 1) || (p > 0 && (r+p)%2 == 1) {
				home, away = b, a
			}
			firstHalf = append(firstHalf, scheduledPair{
				matchday: matchday,
				homeIdx:  home,
				awayIdx:  away,
			})
		}
		// Rotate slots[1..n-1] clockwise while keeping slots[0] fixed.
		last := order[n-1]
		copy(order[2:], order[1:n-1])
		order[1] = last
	}

	full := make([]scheduledPair, 0, len(firstHalf)*2)
	full = append(full, firstHalf...)
	for _, f := range firstHalf {
		full = append(full, scheduledPair{
			matchday: f.matchday + halfRounds,
			homeIdx:  f.awayIdx,
			awayIdx:  f.homeIdx,
		})
	}
	return full
}

// sortLeagueStandings orders rows strictly by:
// 1) Points (desc)
// 2) Goal Difference (desc)
// 3) Head-to-Head among tied teams (H2H Points -> H2H GD -> H2H GF)
// 4) Overall Goals For (desc)
// 5) TeamIndex (asc) for 100% determinism
func sortLeagueStandings(rows []LeagueStandingRow, completedFixtures []LeagueFixture) []LeagueStandingRow {
	sorted := make([]LeagueStandingRow, len(rows))
	copy(sorted, rows)

	sort.SliceStable(sorted, func(i, j int) bool {
		if sorted[i].Points != sorted[j].Points {
			return sorted[i].Points > sorted[j].Points
		}
		if sorted[i].GoalDiff != sorted[j].GoalDiff {
			return sorted[i].GoalDiff > sorted[j].GoalDiff
		}
		if sorted[i].GoalsFor != sorted[j].GoalsFor {
			return sorted[i].GoalsFor > sorted[j].GoalsFor
		}
		return sorted[i].TeamIndex < sorted[j].TeamIndex
	})

	// Resolve ties on (Points, GoalDiff) using Head-to-Head mini-table.
	for start := 0; start < len(sorted); {
		end := start + 1
		for end < len(sorted) &&
			sorted[end].Points == sorted[start].Points &&
			sorted[end].GoalDiff == sorted[start].GoalDiff {
			end++
		}
		if end-start >= 2 {
			tiedSet := make(map[int]bool, end-start)
			for k := start; k < end; k++ {
				tiedSet[sorted[k].TeamIndex] = true
			}
			type h2hStat struct {
				pts int
				gd  int
				gf  int
			}
			h2h := make(map[int]*h2hStat, end-start)
			for idx := range tiedSet {
				h2h[idx] = &h2hStat{}
			}
			for _, fx := range completedFixtures {
				if !tiedSet[fx.HomeIdx] || !tiedSet[fx.AwayIdx] {
					continue
				}
				hs := h2h[fx.HomeIdx]
				as := h2h[fx.AwayIdx]
				hs.gf += fx.HomeGoals
				hs.gd += fx.HomeGoals - fx.AwayGoals
				as.gf += fx.AwayGoals
				as.gd += fx.AwayGoals - fx.HomeGoals
				if fx.HomeGoals > fx.AwayGoals {
					hs.pts += 3
				} else if fx.AwayGoals > fx.HomeGoals {
					as.pts += 3
				} else {
					hs.pts++
					as.pts++
				}
			}
			sub := sorted[start:end]
			sort.SliceStable(sub, func(i, j int) bool {
				hi := h2h[sub[i].TeamIndex]
				hj := h2h[sub[j].TeamIndex]
				if hi.pts != hj.pts {
					return hi.pts > hj.pts
				}
				if hi.gd != hj.gd {
					return hi.gd > hj.gd
				}
				if hi.gf != hj.gf {
					return hi.gf > hj.gf
				}
				if sub[i].GoalsFor != sub[j].GoalsFor {
					return sub[i].GoalsFor > sub[j].GoalsFor
				}
				return sub[i].TeamIndex < sub[j].TeamIndex
			})
		}
		start = end
	}

	for i := range sorted {
		sorted[i].Rank = i + 1
	}
	return sorted
}

// SimulateLeague runs a deterministic double round-robin mini-league from a single server-issued seed.
func SimulateLeague(cfg LeagueConfig) LeagueResult {
	numTeams := len(cfg.Teams)
	if numTeams < 2 {
		return LeagueResult{Seed: cfg.Seed}
	}

	// Ensure every team has fresh recalculated ratings and ATT/DEF chemistry.
	recalc := RecalculateMatchup(MatchupPayload{Teams: cfg.Teams})
	teams := recalc.Teams

	baseSeed := cfg.Seed
	if baseSeed == 0 {
		baseSeed = 424242
	}

	schedule := buildDoubleRoundRobinSchedule(numTeams)
	totalMatchdays := 0
	for _, s := range schedule {
		if s.matchday > totalMatchdays {
			totalMatchdays = s.matchday
		}
	}

	rows := make([]LeagueStandingRow, numTeams)
	for i, t := range teams {
		rows[i] = LeagueStandingRow{
			Rank:       i + 1,
			TeamIndex:  i,
			TeamName:   t.Name,
			Color:      t.Color,
			AttChem:    t.Ratings.AttChem,
			DefChem:    t.Ratings.DefChem,
			OverallElo: t.Ratings.Overall,
		}
	}

	fixtures := make([]LeagueFixture, 0, len(schedule))
	matchdayMap := make(map[int][]LeagueFixture, totalMatchdays)

	var wildest *LeagueFixture
	var biggestUpset *LeagueFixture
	biggestUpsetEloGap := -1.0
	seasonCards := make([]SeriesEventCard, 0, 24)

	for idx, sp := range schedule {
		homeTeam := teams[sp.homeIdx]
		awayTeam := teams[sp.awayIdx]

		// Derive an independent, deterministic match seed from the single league seed.
		matchSeed := int64(splitMix64(uint64(baseSeed) ^ (uint64(idx+1) * 0x9e3779b97f4a7c15)))
		if matchSeed == 0 {
			matchSeed = int64(idx + 1)
		}

		res := SimulateTournament(SimConfig{
			Teams:      []ResolvedTeam{homeTeam, awayTeam},
			NumGames:   1,
			DynamicElo: false,
			Seed:       matchSeed,
			Mode:       "league",
			Venue:      "homeA",
		})

		homeGoals, awayGoals := 0, 0
		var goals []GoalEvent
		var fxCards []SeriesEventCard
		eventsCount := 0
		lateGoal := false
		if len(res.SampleMatches) > 0 {
			m := res.SampleMatches[0]
			homeGoals = m.ScoreA
			awayGoals = m.ScoreB
			goals = m.Goals
			eventsCount = len(m.Events)
			for _, g := range m.Goals {
				if g.Minute >= 80 {
					lateGoal = true
				}
			}
		}
		if len(res.EventCards) > 0 {
			limit := len(res.EventCards)
			if limit > 2 {
				limit = 2
			}
			for ci := 0; ci < limit; ci++ {
				c := res.EventCards[ci]
				c.GameNumber = sp.matchday
				fxCards = append(fxCards, c)
				seasonCards = append(seasonCards, c)
			}
		}

		// Determine upset: underdog (by >= 25 Elo) wins the match.
		eloDiff := homeTeam.Ratings.Overall - awayTeam.Ratings.Overall // >0 means home favorite
		isUpset := false
		upsetGap := 0.0
		if homeGoals > awayGoals && eloDiff <= -25 {
			isUpset = true
			upsetGap = -eloDiff
		} else if awayGoals > homeGoals && eloDiff >= 25 {
			isUpset = true
			upsetGap = eloDiff
		}

		totalGoals := homeGoals + awayGoals
		margin := homeGoals - awayGoals
		if margin < 0 {
			margin = -margin
		}
		drama := float64(totalGoals)*2.2 + float64(eventsCount)*1.4
		if lateGoal {
			drama += 2.0
		}
		if isUpset {
			drama += 2.5 + math.Min(3.0, upsetGap/40.0)
		}
		if margin >= 3 {
			drama += 1.5
		}

		var summaryEn, summaryAr string
		if homeGoals > awayGoals {
			summaryEn = fmt.Sprintf("%s beat %s %d–%d at home", homeTeam.Name, awayTeam.Name, homeGoals, awayGoals)
			summaryAr = fmt.Sprintf("%s كسب %s بنتيجة %d–%d على أرضه", homeTeam.Name, awayTeam.Name, homeGoals, awayGoals)
		} else if awayGoals > homeGoals {
			summaryEn = fmt.Sprintf("%s stunned %s %d–%d away", awayTeam.Name, homeTeam.Name, awayGoals, homeGoals)
			summaryAr = fmt.Sprintf("%s خطف الفوز من %s بنتيجة %d–%d بره أرضه", awayTeam.Name, homeTeam.Name, awayGoals, homeGoals)
		} else {
			summaryEn = fmt.Sprintf("%s & %s shared the points %d–%d", homeTeam.Name, awayTeam.Name, homeGoals, awayGoals)
			summaryAr = fmt.Sprintf("تعادل %s و%s بنتيجة %d–%d", homeTeam.Name, awayTeam.Name, homeGoals, awayGoals)
		}

		fx := LeagueFixture{
			Matchday:   sp.matchday,
			MatchIndex: idx,
			HomeIdx:    sp.homeIdx,
			AwayIdx:    sp.awayIdx,
			HomeName:   homeTeam.Name,
			AwayName:   awayTeam.Name,
			HomeColor:  homeTeam.Color,
			AwayColor:  awayTeam.Color,
			HomeGoals:  homeGoals,
			AwayGoals:  awayGoals,
			IsUpset:    isUpset,
			DramaScore: math.Round(drama*100) / 100,
			SummaryEn:  summaryEn,
			SummaryAr:  summaryAr,
			Goals:      goals,
			EventCards: fxCards,
		}
		fixtures = append(fixtures, fx)
		matchdayMap[sp.matchday] = append(matchdayMap[sp.matchday], fx)

		if wildest == nil || fx.DramaScore > wildest.DramaScore {
			copyFx := fx
			wildest = &copyFx
		}
		if isUpset && (biggestUpset == nil || upsetGap > biggestUpsetEloGap) {
			copyFx := fx
			biggestUpset = &copyFx
			biggestUpsetEloGap = upsetGap
		}
	}

	// Build matchday-by-matchday standings snapshots so the ticker can animate MD 1..10.
	matchdays := make([]LeagueMatchdaySnapshot, 0, totalMatchdays)
	completed := make([]LeagueFixture, 0, len(fixtures))
	var finalStandings []LeagueStandingRow

	for md := 1; md <= totalMatchdays; md++ {
		mdFixtures := matchdayMap[md]
		for _, fx := range mdFixtures {
			completed = append(completed, fx)
			h := &rows[fx.HomeIdx]
			a := &rows[fx.AwayIdx]
			h.Played++
			a.Played++
			h.GoalsFor += fx.HomeGoals
			h.GoalsAgainst += fx.AwayGoals
			h.GoalDiff = h.GoalsFor - h.GoalsAgainst
			a.GoalsFor += fx.AwayGoals
			a.GoalsAgainst += fx.HomeGoals
			a.GoalDiff = a.GoalsFor - a.GoalsAgainst
			if fx.HomeGoals > fx.AwayGoals {
				h.Wins++
				h.Points += 3
				a.Losses++
			} else if fx.AwayGoals > fx.HomeGoals {
				a.Wins++
				a.Points += 3
				h.Losses++
			} else {
				h.Draws++
				a.Draws++
				h.Points++
				a.Points++
			}
		}

		sortedNow := sortLeagueStandings(rows, completed)
		finalStandings = sortedNow

		leader := sortedNow[0]
		hlEn := fmt.Sprintf("%s lead on %d pts", leader.TeamName, leader.Points)
		hlAr := fmt.Sprintf("%s في الصدارة برصيد %d نقطة", leader.TeamName, leader.Points)
		pauseReason := ""

		// Highlight biggest drama/upset on this matchday
		var mdBest *LeagueFixture
		for i := range mdFixtures {
			if mdBest == nil || mdFixtures[i].DramaScore > mdBest.DramaScore {
				mdBest = &mdFixtures[i]
			}
		}
		if mdBest != nil && mdBest.IsUpset {
			hlEn = "Upset! " + mdBest.SummaryEn
			hlAr = "مفاجأة! " + mdBest.SummaryAr
		}

		matchdays = append(matchdays, LeagueMatchdaySnapshot{
			Matchday:     md,
			Fixtures:     mdFixtures,
			LeaderIdx:    leader.TeamIndex,
			LeaderName:   leader.TeamName,
			LeaderPoints: leader.Points,
			HighlightEn:  hlEn,
			HighlightAr:  hlAr,
			PauseReason:  pauseReason,
			Standings:    sortedNow,
		})
	}

	// Determine the Title Decider matchday (first matchday where Champion mathematically clinches,
	// or Matchday 10 if decided on the final day) and flag PauseReason for ticker drama.
	championIdx := finalStandings[0].TeamIndex
	titleDeciderMD := totalMatchdays
	for i := 0; i < len(matchdays); i++ {
		snap := matchdays[i]
		if len(snap.Standings) < 2 {
			continue
		}
		first := snap.Standings[0]
		second := snap.Standings[1]
		maxGamesPerTeam := (numTeams - 1) * 2
		secondRemaining := maxGamesPerTeam - second.Played
		if first.TeamIndex == championIdx && first.Points > second.Points+secondRemaining*3 {
			titleDeciderMD = snap.Matchday
			break
		}
	}

	biggestUpsetMD := 0
	if biggestUpset != nil {
		biggestUpsetMD = biggestUpset.Matchday
	}

	for i := range matchdays {
		md := matchdays[i].Matchday
		if md == titleDeciderMD {
			matchdays[i].PauseReason = "title_decider"
			matchdays[i].HighlightEn = fmt.Sprintf("🏆 Title Decider! %s clinch the Mini-League!", finalStandings[0].TeamName)
			matchdays[i].HighlightAr = fmt.Sprintf("🏆 جولة الحسم! %s بطل الدوري المصغر!", finalStandings[0].TeamName)
			for j := range matchdays[i].Fixtures {
				fx := &matchdays[i].Fixtures[j]
				if fx.HomeIdx == championIdx || fx.AwayIdx == championIdx {
					fx.IsTitleDecider = true
				}
			}
		} else if biggestUpsetMD > 0 && md == biggestUpsetMD {
			matchdays[i].PauseReason = "upset"
			matchdays[i].HighlightEn = "⚡ Biggest Upset! " + biggestUpset.SummaryEn
			matchdays[i].HighlightAr = "⚡ أكبر مفاجأة في الموسم! " + biggestUpset.SummaryAr
		}
	}

	standingsOrder := make([]int, len(finalStandings))
	for i, row := range finalStandings {
		standingsOrder[i] = row.TeamIndex
	}

	sort.SliceStable(seasonCards, func(i, j int) bool {
		if seasonCards[i].Severity != seasonCards[j].Severity {
			return seasonCards[i].Severity > seasonCards[j].Severity
		}
		return seasonCards[i].GameNumber < seasonCards[j].GameNumber
	})
	if len(seasonCards) > 12 {
		seasonCards = seasonCards[:12]
	}

	wooden := finalStandings[len(finalStandings)-1]
	return LeagueResult{
		Seed:                 baseSeed,
		TotalMatchdays:       totalMatchdays,
		Fixtures:             fixtures,
		Matchdays:            matchdays,
		Standings:            finalStandings,
		StandingsOrder:       standingsOrder,
		ChampionIndex:        finalStandings[0].TeamIndex,
		ChampionName:         finalStandings[0].TeamName,
		WoodenSpoonIndex:     wooden.TeamIndex,
		WoodenSpoonName:      wooden.TeamName,
		WildestMatch:         wildest,
		BiggestUpset:         biggestUpset,
		TitleDeciderMatchday: titleDeciderMD,
		BiggestUpsetMatchday: biggestUpsetMD,
		EventCards:           seasonCards,
	}
}
