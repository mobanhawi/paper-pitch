package main

import (
	"fmt"
	"math"
	"sort"
	"strings"
)

// matchEventContext captures post-match facts purely deterministically without touching any RNG stream.
type matchEventContext struct {
	Seed                int64
	GameNumber          int
	NumGames            int
	DynamicElo          bool
	TeamA               ResolvedTeam
	TeamB               ResolvedTeam
	TacticA             string
	TacticB             string
	ScoreA              int
	ScoreB              int
	XGA                 float64
	XGB                 float64
	HalftimeXGA         float64
	HalftimeXGB         float64
	Shootout            *PenaltyShootout
	EloABefore          float64
	EloBBefore          float64
	EloAAfter           float64
	EloBAfter           float64
	EloWindowDeltaA     float64 // liveEloA(g) - liveEloA(max(0, g-6))
	HasEloWindow        bool
	SavesA              int
	SavesB              int
	BigSavesA           int
	BigSavesB           int
	GKNameA             string
	GKNameB             string
	CaptainImpactA      int // +1 inspired, -1 buried, 0 steady
	CaptainImpactB      int
	CaptainNameA        string
	CaptainNameB        string
	GKSwingHotHand      bool
	GKSwingTeam         int // -1 if none
	PrevLeadTeam        int // -1 tied, 0 A, 1 B
	NewLeadTeam         int
	PrevStreakTeam      int
	PrevStreakCount     int
	NewStreakTeam       int
	NewStreakCount      int
	CSStreakA           int // consecutive clean sheets for A including this game
	CSStreakB           int // consecutive clean sheets for B including this game
	EndStaminaA         float64
	EndStaminaB         float64
	ConcededLateGassedA int
	ConcededLateGassedB int
	ScoredLateFreshA    int
	ScoredLateFreshB    int
	DuelWinnerTeam      int // -1 if none, 0 = A, 1 = B
	DuelAttacker        string
	DuelDefender        string
	DuelLaneEn          string
	DuelLaneAr          string
	DuelEdge            int
	Goals               []GoalEvent
	Incidents           []MatchIncident
}

// matchDramaAnalysis summarizes chronological goal/lead progression for a single match.
type matchDramaAnalysis struct {
	HasComeback       bool
	ComebackTeam      int
	ComebackDeficit   int
	ComebackLateMin   int // >0 if trailed at 70'+
	HasLateDecisive   bool
	LateGoalTeam      int
	LateGoalMin       int
	LateGoalScorer    string
	LateGoalIsWinner  bool
	HasHatTrick       bool
	HatTrickCount     int
	HatTrickTeam      int
	HatTrickScorer    string
	HatTrickMins      []int
	MajorIncidentCnt  int
	ConcededAfterRedA int
	ConcededAfterRedB int
}

// analyzeMatchDrama deterministically inspects goals and incidents (never uses RNG).
func analyzeMatchDrama(scoreA, scoreB int, goals []GoalEvent, incidents []MatchIncident) matchDramaAnalysis {
	out := matchDramaAnalysis{
		ComebackTeam: -1,
		LateGoalTeam: -1,
		HatTrickTeam: -1,
	}

	sortedGoals := make([]GoalEvent, len(goals))
	copy(sortedGoals, goals)
	sort.SliceStable(sortedGoals, func(i, j int) bool {
		return sortedGoals[i].Minute < sortedGoals[j].Minute
	})

	// Track chronological score progression, max deficits, and whether a side trailed at 70'+.
	runA, runB := 0, 0
	maxDefA, maxDefB := 0, 0
	trailedAt70A, trailedAt70B := false, false
	lateMinA, lateMinB := 0, 0
	crossed70 := false

	type scorerAgg struct {
		teamIdx int
		name    string
		mins    []int
	}
	scorerMap := make(map[string]*scorerAgg, len(sortedGoals))
	scorerOrder := make([]string, 0, len(sortedGoals))

	redMinA, redMinB := -1, -1
	for _, inc := range incidents {
		switch inc.Kind {
		case "red_card":
			out.MajorIncidentCnt++
			if inc.TeamIndex == 0 && redMinA < 0 {
				redMinA = inc.Minute
			} else if inc.TeamIndex == 1 && redMinB < 0 {
				redMinB = inc.Minute
			}
		case "penalty", "injury", "gk_swing":
			out.MajorIncidentCnt++
		}
	}

	for _, g := range sortedGoals {
		if !crossed70 && g.Minute >= 70 {
			crossed70 = true
			if runA < runB {
				trailedAt70A = true
				lateMinA = 70
			} else if runB < runA {
				trailedAt70B = true
				lateMinB = 70
			}
		}

		if g.TeamIndex == 0 {
			runA++
			if redMinB > 0 && g.Minute >= redMinB {
				out.ConcededAfterRedB++
			}
		} else {
			runB++
			if redMinA > 0 && g.Minute >= redMinA {
				out.ConcededAfterRedA++
			}
		}

		if defA := runB - runA; defA > maxDefA {
			maxDefA = defA
		}
		if defB := runA - runB; defB > maxDefB {
			maxDefB = defB
		}

		if g.Minute >= 70 {
			if runA < runB {
				trailedAt70A = true
				if lateMinA == 0 {
					lateMinA = g.Minute
				}
			} else if runB < runA {
				trailedAt70B = true
				if lateMinB == 0 {
					lateMinB = g.Minute
				}
			}
		}

		key := g.ScorerID
		if key == "" {
			key = fmt.Sprintf("%d:%s", g.TeamIndex, g.ScorerName)
		}
		agg, ok := scorerMap[key]
		if !ok {
			agg = &scorerAgg{teamIdx: g.TeamIndex, name: g.ScorerName}
			scorerMap[key] = agg
			scorerOrder = append(scorerOrder, key)
		}
		agg.mins = append(agg.mins, g.Minute)

		// Detect stoppage-time/88'+ winning or equalizing goal matching the final match outcome.
		if g.Minute >= 88 {
			if g.TeamIndex == 0 && scoreA > scoreB && runA == runB+1 {
				out.HasLateDecisive = true
				out.LateGoalTeam = 0
				out.LateGoalMin = g.Minute
				out.LateGoalScorer = g.ScorerName
				out.LateGoalIsWinner = true
			} else if g.TeamIndex == 1 && scoreB > scoreA && runB == runA+1 {
				out.HasLateDecisive = true
				out.LateGoalTeam = 1
				out.LateGoalMin = g.Minute
				out.LateGoalScorer = g.ScorerName
				out.LateGoalIsWinner = true
			} else if scoreA == scoreB && runA == runB {
				out.HasLateDecisive = true
				out.LateGoalTeam = g.TeamIndex
				out.LateGoalMin = g.Minute
				out.LateGoalScorer = g.ScorerName
				out.LateGoalIsWinner = false
			}
		}
	}

	// Comeback check (winner trailed by ≥2 OR trailed at 70'+).
	if scoreA > scoreB && (maxDefA >= 2 || trailedAt70A) {
		out.HasComeback = true
		out.ComebackTeam = 0
		out.ComebackDeficit = maxDefA
		if trailedAt70A {
			out.ComebackLateMin = lateMinA
		}
	} else if scoreB > scoreA && (maxDefB >= 2 || trailedAt70B) {
		out.HasComeback = true
		out.ComebackTeam = 1
		out.ComebackDeficit = maxDefB
		if trailedAt70B {
			out.ComebackLateMin = lateMinB
		}
	}

	// Highest hat-trick (3+) in deterministic scorer order.
	for _, key := range scorerOrder {
		agg := scorerMap[key]
		if len(agg.mins) >= 3 && len(agg.mins) > out.HatTrickCount {
			out.HasHatTrick = true
			out.HatTrickCount = len(agg.mins)
			out.HatTrickTeam = agg.teamIdx
			out.HatTrickScorer = agg.name
			out.HatTrickMins = append([]int(nil), agg.mins...)
		}
	}

	return out
}

func formatMinutesList(mins []int) string {
	parts := make([]string, len(mins))
	for i, m := range mins {
		parts[i] = fmt.Sprintf("%d'", m)
	}
	return strings.Join(parts, ", ")
}

func hashEventKind(kind string) uint64 {
	var h uint64 = 14695981039346656037
	for i := 0; i < len(kind); i++ {
		h ^= uint64(kind[i])
		h *= 1099511628211
	}
	return h
}

func eventTieHash(seed int64, gameNum int, kind string) uint64 {
	return splitMix64(uint64(seed) ^ uint64(gameNum)*0x9e3779b97f4a7c15 ^ hashEventKind(kind))
}

func teamNameForIdx(teamA, teamB ResolvedTeam, idx int) string {
	if idx == 0 {
		return teamA.Name
	}
	if idx == 1 {
		return teamB.Name
	}
	return teamA.Name
}

func scoreAftermathEnAr(teamIdx, scoreA, scoreB int) (won bool, drew bool, scoreStr string) {
	scoreStr = fmt.Sprintf("%d–%d", scoreA, scoreB)
	if teamIdx == 0 {
		return scoreA > scoreB, scoreA == scoreB, scoreStr
	}
	return scoreB > scoreA, scoreA == scoreB, scoreStr
}

func cardPriority(c SeriesEventCard) int {
	base := c.Severity * 100
	switch c.Kind {
	case "penalty_shootout":
		return base + 30
	case "hat_trick":
		return base + 28
	case "late_winner":
		return base + 26
	case "comeback":
		return base + 25
	case "momentum_switch":
		return base + 24
	case "second_half_surge":
		return base + 23
	case "penalty_saved":
		return base + 22
	case "red_card":
		return base + 20
	case "captain_inspires":
		return base + 19
	case "captain_buried":
		return base + 19
	case "chaos_thriller":
		return base + 18
	case "legs_gone", "iron_lungs", "duel_winner":
		return base + 18
	case "win_streak":
		return base + 16
	case "streak_snapped":
		return base + 15
	case "gk_masterclass":
		return base + 14
	case "penalty_missed":
		return base + 12
	case "penalty_goal":
		if c.Minute >= 70 {
			return base + 17
		}
		return base + 6
	case "goal":
		return base + 12
	case "upset":
		return base + 13
	case "chem_clash":
		return base + 11
	case "clean_sheet_run":
		return base + 10
	case "injury":
		return base + 8
	default:
		return base
	}
}

func scoreAtMinute(goals []GoalEvent, minute int) (int, int) {
	a, b := 0, 0
	for _, g := range goals {
		if g.Minute <= minute {
			if g.TeamIndex == 0 {
				a++
			} else {
				b++
			}
		}
	}
	return a, b
}

// collectMatchEventCards builds all deterministic event cards triggered by game g.
// Callers track lastEloSwingGame so Elo-swing momentum cards don't spam adjacent games.
func collectMatchEventCards(ctx matchEventContext, drama matchDramaAnalysis, lastEloSwingGame *int) []SeriesEventCard {
	cards := make([]SeriesEventCard, 0, 12)
	tA, tB := ctx.TeamA, ctx.TeamB
	scoreStr := fmt.Sprintf("%d–%d", ctx.ScoreA, ctx.ScoreB)
	isSingle := ctx.NumGames <= 1

	add := func(kind, category string, severity, teamIdx, minute int, titleEn, titleAr, detailEn, detailAr, tagEn, tagAr string) {
		effMin := minute
		cardScoreA, cardScoreB := ctx.ScoreA, ctx.ScoreB
		if isSingle {
			if effMin <= 0 {
				// Full-time summary cards must NEVER trigger at 1' before halftime.
				effMin = 90
			}
			if effMin < 90 {
				cardScoreA, cardScoreB = scoreAtMinute(ctx.Goals, effMin)
			}
		}
		id := fmt.Sprintf("g%d-%s-%d-%d", ctx.GameNumber, kind, effMin, len(cards))
		cards = append(cards, SeriesEventCard{
			ID:         id,
			GameNumber: ctx.GameNumber,
			Minute:     effMin,
			Kind:       kind,
			Category:   category,
			Severity:   severity,
			TeamIndex:  teamIdx,
			ScoreA:     cardScoreA,
			ScoreB:     cardScoreB,
			TitleEn:    titleEn,
			TitleAr:    titleAr,
			DetailEn:   detailEn,
			DetailAr:   detailAr,
			TagEn:      tagEn,
			TagAr:      tagAr,
		})
	}

	// 1. momentum_switch: series win-lead flip (after ≥3 games) OR ≥45 Elo swing inside 6-game window.
	leadFlipped := ctx.GameNumber >= 3 && ctx.PrevLeadTeam != -1 && ctx.NewLeadTeam != -1 && ctx.NewLeadTeam != ctx.PrevLeadTeam
	if leadFlipped {
		leader := teamNameForIdx(tA, tB, ctx.NewLeadTeam)
		chaser := teamNameForIdx(tA, tB, ctx.PrevLeadTeam)
		add(
			"momentum_switch", "momentum", 3, ctx.NewLeadTeam, 0,
			fmt.Sprintf("Lead Flip! %s takes over", leader),
			fmt.Sprintf("انقلاب في الصدارة! %s يخطف القمة", leader),
			fmt.Sprintf("%s overtook %s in the series win count after Game #%d (%s)", leader, chaser, ctx.GameNumber, scoreStr),
			fmt.Sprintf("%s قلب الموازين وتخطى %s في عدد الانتصارات بعد ماتش #%d (%s)", leader, chaser, ctx.GameNumber, scoreStr),
			"LEAD FLIP", "تغيير صدارة",
		)
	} else if ctx.DynamicElo && ctx.HasEloWindow && math.Abs(ctx.EloWindowDeltaA) >= 45.0 && ctx.GameNumber-*lastEloSwingGame >= 6 {
		*lastEloSwingGame = ctx.GameNumber
		swingTeam := 0
		if ctx.EloWindowDeltaA < 0 {
			swingTeam = 1
		}
		pts := int(math.Round(math.Abs(ctx.EloWindowDeltaA)))
		name := teamNameForIdx(tA, tB, swingTeam)
		add(
			"momentum_switch", "momentum", 3, swingTeam, 0,
			fmt.Sprintf("Momentum Surge! %s (+%d Elo)", name, pts),
			fmt.Sprintf("فورة زخم! %s (+%d نقطة)", name, pts),
			fmt.Sprintf("%s swung %d rating points across a blistering 6-game stretch", name, pts),
			fmt.Sprintf("%s حصد %d نقطة تقييم في ٦ ماتشات نارية متتالية", name, pts),
			"SWING", "انقلاب",
		)
	}

	// 2. win_streak: 4, 6, or 8+ straight wins.
	if ctx.NewStreakTeam >= 0 && (ctx.NewStreakCount == 4 || ctx.NewStreakCount == 6 || ctx.NewStreakCount == 8 || (ctx.NewStreakCount > 8 && ctx.NewStreakCount%4 == 0)) {
		sev := 2
		if ctx.NewStreakCount >= 6 {
			sev = 3
		}
		name := teamNameForIdx(tA, tB, ctx.NewStreakTeam)
		add(
			"win_streak", "momentum", sev, ctx.NewStreakTeam, 0,
			fmt.Sprintf("%d Straight Wins! %s", ctx.NewStreakCount, name),
			fmt.Sprintf("%d انتصارات متتالية! %s", ctx.NewStreakCount, name),
			fmt.Sprintf("%s are flying · %d wins in a row capped by a %s result", name, ctx.NewStreakCount, scoreStr),
			fmt.Sprintf("%s مولّع نار · %d فوز ورا بعض آخرهم بنتيجة %s", name, ctx.NewStreakCount, scoreStr),
			"STREAK", "سلسلة",
		)
	}

	// 3. streak_snapped: ending opponent's ≥4-match win streak.
	if ctx.PrevStreakTeam >= 0 && ctx.PrevStreakCount >= 4 && ctx.ScoreA != ctx.ScoreB {
		winner := 0
		if ctx.ScoreB > ctx.ScoreA {
			winner = 1
		}
		if winner != ctx.PrevStreakTeam {
			winName := teamNameForIdx(tA, tB, winner)
			loseName := teamNameForIdx(tA, tB, ctx.PrevStreakTeam)
			add(
				"streak_snapped", "momentum", 2, winner, 0,
				fmt.Sprintf("Streak Snapped! %s halts %s", winName, loseName),
				fmt.Sprintf("انكسرت السلسلة! %s يوقف %s", winName, loseName),
				fmt.Sprintf("%s ended %s's %d-match winning run with a %s victory", winName, loseName, ctx.PrevStreakCount, scoreStr),
				fmt.Sprintf("%s أوقف قطار %s بعد %d انتصارات متتالية بفوز %s", winName, loseName, ctx.PrevStreakCount, scoreStr),
				"SNAPPED", "كسر سلسلة",
			)
		}
	}

	// 4. hat_trick: 3 goals (Hat-Trick) or 4+ (Super Hat-Trick / Poker).
	if drama.HasHatTrick {
		tName := teamNameForIdx(tA, tB, drama.HatTrickTeam)
		mins := formatMinutesList(drama.HatTrickMins)
		lastMin := drama.HatTrickMins[len(drama.HatTrickMins)-1]
		titleEn := fmt.Sprintf("Hat-Trick! %s", drama.HatTrickScorer)
		titleAr := fmt.Sprintf("هاتريك! %s", drama.HatTrickScorer)
		tagEn, tagAr := "HAT-TRICK", "هاتريك"
		if drama.HatTrickCount >= 4 {
			titleEn = fmt.Sprintf("Super Hat-Trick! %s (%d)", drama.HatTrickScorer, drama.HatTrickCount)
			titleAr = fmt.Sprintf("سوبر هاتريك (بوكر)! %s (%d)", drama.HatTrickScorer, drama.HatTrickCount)
			tagEn, tagAr = "POKER 4+", "سوبر هاتريك"
		}
		add(
			"hat_trick", "goals", 3, drama.HatTrickTeam, lastMin,
			titleEn, titleAr,
			fmt.Sprintf("%s lit up %s's match with goals at %s (%s)", drama.HatTrickScorer, tName, mins, scoreStr),
			fmt.Sprintf("%s تألق مع %s وسجّل في الدقايق %s (%s)", drama.HatTrickScorer, tName, mins, scoreStr),
			tagEn, tagAr,
		)
	}

	// 5. Match incidents: red_card, penalty (saved/goal/missed), injury.
	gkMasterclassFromSwing := false
	for _, inc := range ctx.Incidents {
		tName := teamNameForIdx(tA, tB, inc.TeamIndex)
		oppIdx := 1 - inc.TeamIndex
		oppGK := ctx.GKNameB
		if oppIdx == 0 {
			oppGK = ctx.GKNameA
		}
		if oppGK == "" {
			oppGK = "Keeper"
		}

		switch inc.Kind {
		case "red_card":
			var detailEn, detailAr string
			if isSingle {
				rA, rB := scoreAtMinute(ctx.Goals, inc.Minute)
				liveSc := fmt.Sprintf("%d–%d", rA, rB)
				detailEn = fmt.Sprintf("%s sent off at %d'! %s reduced to 10 men (%s)", inc.PlayerName, inc.Minute, tName, liveSc)
				detailAr = fmt.Sprintf("طرد مباشر لـ %s في د%d! %s بيكمل بـ ١٠ لاعيبة (%s)", inc.PlayerName, inc.Minute, tName, liveSc)
			} else {
				won, drew, sc := scoreAftermathEnAr(inc.TeamIndex, ctx.ScoreA, ctx.ScoreB)
				concededAfter := drama.ConcededAfterRedA
				if inc.TeamIndex == 1 {
					concededAfter = drama.ConcededAfterRedB
				}
				switch {
				case won:
					detailEn = fmt.Sprintf("%s sent off at %d' · %s pulled off a 10-man victory (%s)!", inc.PlayerName, inc.Minute, tName, sc)
					detailAr = fmt.Sprintf("طرد %s د%d · بطولة خارقة! %s صمد بـ ١٠ لاعبين وكسب (%s)!", inc.PlayerName, inc.Minute, tName, sc)
				case drew:
					detailEn = fmt.Sprintf("%s sent off at %d' · 10-man %s held on for a gritty draw (%s)", inc.PlayerName, inc.Minute, tName, sc)
					detailAr = fmt.Sprintf("طرد %s د%d · %s خرج بتعادل بطولي بـ ١٠ لاعبين (%s)", inc.PlayerName, inc.Minute, tName, sc)
				case concededAfter >= 2:
					detailEn = fmt.Sprintf("%s sent off at %d' · collapse after the red (%d conceded, %s FT)", inc.PlayerName, inc.Minute, concededAfter, sc)
					detailAr = fmt.Sprintf("طرد %s د%d · انهيار بعد الطرد (استقبلوا %d أهداف بعده، %s)", inc.PlayerName, inc.Minute, concededAfter, sc)
				default:
					detailEn = fmt.Sprintf("%s sent off at %d' · down to 10, %s fell %s", inc.PlayerName, inc.Minute, tName, sc)
					detailAr = fmt.Sprintf("طرد %s د%d · النقص العددي أنهك %s وخسروا (%s)", inc.PlayerName, inc.Minute, tName, sc)
				}
			}
			add(
				"red_card", "chaos", 3, inc.TeamIndex, inc.Minute,
				fmt.Sprintf("Red Card! %s (%d')", inc.PlayerName, inc.Minute),
				fmt.Sprintf("طرد مباشر! %s (د%d)", inc.PlayerName, inc.Minute),
				detailEn, detailAr,
				"RED CARD", "طرد",
			)

		case "penalty":
			taker := inc.PlayerName
			if taker == "" {
				taker = tName + " taker"
			}
			penScoreStr := scoreStr
			if isSingle {
				rA, rB := scoreAtMinute(ctx.Goals, inc.Minute)
				penScoreStr = fmt.Sprintf("%d–%d", rA, rB)
			}
			switch inc.Outcome {
			case "saved":
				add(
					"penalty_saved", "chaos", 3, oppIdx, inc.Minute,
					fmt.Sprintf("Penalty Saved! %s", oppGK),
					fmt.Sprintf("صد ركلة جزاء! %s", oppGK),
					fmt.Sprintf("%s guessed right at %d' to deny %s from the spot (%s)", oppGK, inc.Minute, taker, penScoreStr),
					fmt.Sprintf("%s تألق في د%d وتصدى لركلة جزاء %s ببراعة (%s)", oppGK, inc.Minute, taker, penScoreStr),
					"PEN SAVED", "صد جزاء",
				)
			case "missed":
				add(
					"penalty_missed", "chaos", 2, inc.TeamIndex, inc.Minute,
					fmt.Sprintf("Penalty Missed! %s", taker),
					fmt.Sprintf("ركلة جزاء ضائعة! %s", taker),
					fmt.Sprintf("%s blazed a %d' penalty off target for %s (%s)", taker, inc.Minute, tName, penScoreStr),
					fmt.Sprintf("%s أضاع ركلة جزاء لـ %s وأطاح بها برّه في د%d (%s)", taker, tName, inc.Minute, penScoreStr),
					"PEN MISSED", "ضاعت",
				)
			case "scored":
				if inc.Minute >= 70 {
					add(
						"penalty_goal", "goals", 2, inc.TeamIndex, inc.Minute,
						fmt.Sprintf("Clutch Penalty! %s (%d')", taker, inc.Minute),
						fmt.Sprintf("جزائية قاتلة! %s (د%d)", taker, inc.Minute),
						fmt.Sprintf("%s kept ice-cold from the spot at %d' for %s (%s)", taker, inc.Minute, tName, penScoreStr),
						fmt.Sprintf("%s نفّذ ركلة الجزاء ببرود أعصاب في د%d لصالح %s (%s)", taker, inc.Minute, tName, penScoreStr),
						"PEN GOAL", "ركلة جزاء",
					)
				} else {
					add(
						"penalty_goal", "goals", 2, inc.TeamIndex, inc.Minute,
						fmt.Sprintf("Penalty Goal: %s (%d')", taker, inc.Minute),
						fmt.Sprintf("هدف من جزاء: %s (د%d)", taker, inc.Minute),
						fmt.Sprintf("%s buried a %d' penalty for %s (%s)", taker, inc.Minute, tName, penScoreStr),
						fmt.Sprintf("%s سجّل ركلة جزاء لصالح %s في د%d (%s)", taker, tName, inc.Minute, penScoreStr),
						"PEN GOAL", "ركلة جزاء",
					)
				}
			}

		case "injury":
			var injEn, injAr string
			if isSingle {
				rA, rB := scoreAtMinute(ctx.Goals, inc.Minute)
				liveSc := fmt.Sprintf("%d–%d", rA, rB)
				injEn = fmt.Sprintf("%s limped off injured at %d' · forced sub for %s (%s)", inc.PlayerName, inc.Minute, tName, liveSc)
				injAr = fmt.Sprintf("إصابة %s في د%d · تبديل اضطراري لـ %s (%s)", inc.PlayerName, inc.Minute, tName, liveSc)
			} else {
				won, drew, sc := scoreAftermathEnAr(inc.TeamIndex, ctx.ScoreA, ctx.ScoreB)
				afterEn := fmt.Sprintf("and %s lost %s", tName, sc)
				afterAr := fmt.Sprintf("وخسر %s بعدها (%s)", tName, sc)
				if won {
					afterEn = fmt.Sprintf("but %s still won %s", tName, sc)
					afterAr = fmt.Sprintf("لكن %s كسب برضو (%s)", tName, sc)
				} else if drew {
					afterEn = fmt.Sprintf("and %s salvaged a %s draw", tName, sc)
					afterAr = fmt.Sprintf("وخرج %s بتعادل (%s)", tName, sc)
				}
				injEn = fmt.Sprintf("%s limped off injured at %d', %s", inc.PlayerName, inc.Minute, afterEn)
				injAr = fmt.Sprintf("إصابة %s في د%d، %s", inc.PlayerName, inc.Minute, afterAr)
			}
			add(
				"injury", "chaos", 2, inc.TeamIndex, inc.Minute,
				fmt.Sprintf("Forced Sub: %s (%d')", inc.PlayerName, inc.Minute),
				fmt.Sprintf("تبديل اضطراري: %s (د%d)", inc.PlayerName, inc.Minute),
				injEn, injAr,
				"INJURY", "إصابة",
			)

		case "gk_swing":
			if ctx.GKSwingHotHand {
				gkMasterclassFromSwing = true
				gkSaves := ctx.SavesA
				if inc.TeamIndex == 1 {
					gkSaves = ctx.SavesB
				}
				saveWord := "saves"
				if gkSaves == 1 {
					saveWord = "save"
				}
				saveWordAr := "تصديات"
				if gkSaves == 1 {
					saveWordAr = "تصدي"
				}
				gkMin := inc.Minute
				if isSingle {
					// Surface GK brick-wall summary late so it doesn't spoil final save/score counts at 1'.
					gkMin = 84
				}
				add(
					"gk_masterclass", "chaos", 2, inc.TeamIndex, gkMin,
					fmt.Sprintf("Brick Wall! %s", inc.PlayerName),
					fmt.Sprintf("حيطة سد! %s", inc.PlayerName),
					fmt.Sprintf("%s caught fire in goal for %s (%d %s, %s)", inc.PlayerName, tName, gkSaves, saveWord, scoreStr),
					fmt.Sprintf("%s قدّم ماتش أسطوري في حراسة مرمى %s (%d %s، %s)", inc.PlayerName, tName, gkSaves, saveWordAr, scoreStr),
					"GK WALL", "تألق حارس",
				)
			}
		}
	}

	// 6. late_winner: winning or equalizing goal at 88'+.
	if drama.HasLateDecisive {
		tName := teamNameForIdx(tA, tB, drama.LateGoalTeam)
		if drama.LateGoalIsWinner {
			add(
				"late_winner", "goals", 3, drama.LateGoalTeam, drama.LateGoalMin,
				fmt.Sprintf("Late Winner! %s (%d')", drama.LateGoalScorer, drama.LateGoalMin),
				fmt.Sprintf("في البلس ٩٠! %s (د%d)", drama.LateGoalScorer, drama.LateGoalMin),
				fmt.Sprintf("%s snatched a dramatic winner for %s at %d' (%s)", drama.LateGoalScorer, tName, drama.LateGoalMin, scoreStr),
				fmt.Sprintf("%s خطف هدف الفوز القاتل لـ %s في البلس ٩٠ (%d' · %s)", drama.LateGoalScorer, tName, drama.LateGoalMin, scoreStr),
				"90+ WINNER", "البلس ٩٠",
			)
		} else {
			add(
				"late_winner", "goals", 3, drama.LateGoalTeam, drama.LateGoalMin,
				fmt.Sprintf("Late Equalizer! %s (%d')", drama.LateGoalScorer, drama.LateGoalMin),
				fmt.Sprintf("تعادل في البلس ٩٠! %s (د%d)", drama.LateGoalScorer, drama.LateGoalMin),
				fmt.Sprintf("%s rescued a last-gasp draw for %s at %d' (%s)", drama.LateGoalScorer, tName, drama.LateGoalMin, scoreStr),
				fmt.Sprintf("%s خطف تعادل قاتل لـ %s في آخر لحظة (%d' · %s)", drama.LateGoalScorer, tName, drama.LateGoalMin, scoreStr),
				"90+ EQUAL", "تعادل قاتل",
			)
		}
	}

	// 7. comeback: trailed by ≥2 OR trailed at 70'+ and came back to win.
	if drama.HasComeback {
		winName := teamNameForIdx(tA, tB, drama.ComebackTeam)
		var detailEn, detailAr string
		if drama.ComebackDeficit >= 2 {
			detailEn = fmt.Sprintf("%s overturned a %d-goal deficit to win %s!", winName, drama.ComebackDeficit, scoreStr)
			detailAr = fmt.Sprintf("ريمونتادا نار! %s قلب تأخره بـ %d أهداف وخطف الفوز %s!", winName, drama.ComebackDeficit, scoreStr)
		} else {
			detailEn = fmt.Sprintf("%s trailed at %d' and stormed back to win %s!", winName, drama.ComebackLateMin, scoreStr)
			detailAr = fmt.Sprintf("ريمونتادا قاتلة! %s كان خسران في د%d ورجع وكسب %s!", winName, drama.ComebackLateMin, scoreStr)
		}
		add(
			"comeback", "momentum", 3, drama.ComebackTeam, drama.ComebackLateMin,
			fmt.Sprintf("Remontada! %s comes back", winName),
			fmt.Sprintf("ريمونتادا! %s يقلب الطاولة", winName),
			detailEn, detailAr,
			"COMEBACK", "ريمونتادا",
		)
	}

	// 8. gk_masterclass from saves/clean sheet or ≥3 big saves (when not already emitted via hot-hand swing).
	if !gkMasterclassFromSwing {
		if (ctx.ScoreB == 0 && ctx.SavesA >= 7) || ctx.BigSavesA >= 3 {
			gkName := ctx.GKNameA
			if gkName == "" {
				gkName = tA.Name + " GK"
			}
			saveWord := "saves"
			if ctx.SavesA == 1 {
				saveWord = "save"
			}
			add(
				"gk_masterclass", "chaos", 2, 0, 0,
				fmt.Sprintf("GK Masterclass! %s", gkName),
				fmt.Sprintf("حيطة سد! %s", gkName),
				fmt.Sprintf("%s made %d %s (%d big) for %s (%s)", gkName, ctx.SavesA, saveWord, ctx.BigSavesA, tA.Name, scoreStr),
				fmt.Sprintf("%s تألق بـ %d تصديات (%d خطيرة) مع %s (%s)", gkName, ctx.SavesA, ctx.BigSavesA, tA.Name, scoreStr),
				"GK WALL", "تألق حارس",
			)
		} else if (ctx.ScoreA == 0 && ctx.SavesB >= 7) || ctx.BigSavesB >= 3 {
			gkName := ctx.GKNameB
			if gkName == "" {
				gkName = tB.Name + " GK"
			}
			saveWord := "saves"
			if ctx.SavesB == 1 {
				saveWord = "save"
			}
			add(
				"gk_masterclass", "chaos", 2, 1, 0,
				fmt.Sprintf("GK Masterclass! %s", gkName),
				fmt.Sprintf("حيطة سد! %s", gkName),
				fmt.Sprintf("%s made %d %s (%d big) for %s (%s)", gkName, ctx.SavesB, saveWord, ctx.BigSavesB, tB.Name, scoreStr),
				fmt.Sprintf("%s تألق بـ %d تصديات (%d خطيرة) مع %s (%s)", gkName, ctx.SavesB, ctx.BigSavesB, tB.Name, scoreStr),
				"GK WALL", "تألق حارس",
			)
		}
	}

	// 9. chaos_thriller: ≥6 total goals OR ≥2 major incidents in one match.
	totalGoals := ctx.ScoreA + ctx.ScoreB
	if totalGoals >= 6 || drama.MajorIncidentCnt >= 2 {
		chaosEn := fmt.Sprintf("%d-goal thriller between %s and %s!", totalGoals, tA.Name, tB.Name)
		chaosAr := fmt.Sprintf("مهرجان أهداف (%d أهداف) بين %s و%s!", totalGoals, tA.Name, tB.Name)
		if drama.MajorIncidentCnt > 0 {
			fpWord := "flashpoints"
			if drama.MajorIncidentCnt == 1 {
				fpWord = "flashpoint"
			}
			chaosEn = fmt.Sprintf("%d goals and %d %s between %s and %s!", totalGoals, drama.MajorIncidentCnt, fpWord, tA.Name, tB.Name)
			chaosAr = fmt.Sprintf("%d أهداف و%d أحداث مشتعلة بين %s و%s!", totalGoals, drama.MajorIncidentCnt, tA.Name, tB.Name)
		}
		add(
			"chaos_thriller", "chaos", 3, -1, 0,
			fmt.Sprintf("Chaos Thriller! %s", scoreStr),
			fmt.Sprintf("ماتش مجنون! %s", scoreStr),
			chaosEn,
			chaosAr,
			"CHAOS", "فوضى",
		)
	}

	// 10. clean_sheet_run: 3+ consecutive clean sheets by one team.
	if ctx.CSStreakA == 3 || ctx.CSStreakA == 5 || (ctx.CSStreakA > 5 && ctx.CSStreakA%3 == 0) {
		add(
			"clean_sheet_run", "momentum", 2, 0, 0,
			fmt.Sprintf("%d Straight Clean Sheets! %s", ctx.CSStreakA, tA.Name),
			fmt.Sprintf("%d كلين شيت متتالي! %s", ctx.CSStreakA, tA.Name),
			fmt.Sprintf("%s kept the back door shut for %d consecutive games", tA.Name, ctx.CSStreakA),
			fmt.Sprintf("دفاع %s قافل الباب بالضبّة · %d ماتشات بدون أهداف في مرماهم", tA.Name, ctx.CSStreakA),
			"SHUTOUT", "كلين شيت",
		)
	}
	if ctx.CSStreakB == 3 || ctx.CSStreakB == 5 || (ctx.CSStreakB > 5 && ctx.CSStreakB%3 == 0) {
		add(
			"clean_sheet_run", "momentum", 2, 1, 0,
			fmt.Sprintf("%d Straight Clean Sheets! %s", ctx.CSStreakB, tB.Name),
			fmt.Sprintf("%d كلين شيت متتالي! %s", ctx.CSStreakB, tB.Name),
			fmt.Sprintf("%s kept the back door shut for %d consecutive games", tB.Name, ctx.CSStreakB),
			fmt.Sprintf("دفاع %s قافل الباب بالضبّة · %d ماتشات بدون أهداف في مرماهم", tB.Name, ctx.CSStreakB),
			"SHUTOUT", "كلين شيت",
		)
	}

	// 11. upset: underdog (≥80 lower live Elo) wins by ≥2 goals.
	eloGap := ctx.EloABefore - ctx.EloBBefore
	if eloGap <= -80 && ctx.ScoreA-ctx.ScoreB >= 2 {
		add(
			"upset", "momentum", 2, 0, 0,
			fmt.Sprintf("Giant-Killing Upset! %s", tA.Name),
			fmt.Sprintf("مفاجأة مدوّية! %s", tA.Name),
			fmt.Sprintf("%s (%d Elo underdogs) stunned %s by a %s scoreline", tA.Name, int(math.Round(-eloGap)), tB.Name, scoreStr),
			fmt.Sprintf("%s (أقل بـ %d نقطة تقييم) فاجأ %s وفاز بنتيجة %s", tA.Name, int(math.Round(-eloGap)), tB.Name, scoreStr),
			"UPSET", "مفاجأة",
		)
	} else if eloGap >= 80 && ctx.ScoreB-ctx.ScoreA >= 2 {
		add(
			"upset", "momentum", 2, 1, 0,
			fmt.Sprintf("Giant-Killing Upset! %s", tB.Name),
			fmt.Sprintf("مفاجأة مدوّية! %s", tB.Name),
			fmt.Sprintf("%s (%d Elo underdogs) stunned %s by a %s scoreline", tB.Name, int(math.Round(eloGap)), tA.Name, scoreStr),
			fmt.Sprintf("%s (أقل بـ %d نقطة تقييم) فاجأ %s وفاز بنتيجة %s", tB.Name, int(math.Round(eloGap)), tA.Name, scoreStr),
			"UPSET", "مفاجأة",
		)
	} else {
		// 12. chem_clash: ATT_CHEM edge (≥15 vs opponent DEF_CHEM) erupts for 3+ goals.
		attEdgeA := tA.Ratings.AttChem - tB.Ratings.DefChem
		attEdgeB := tB.Ratings.AttChem - tA.Ratings.DefChem
		if attEdgeA >= 15 && ctx.ScoreA >= 3 {
			add(
				"chem_clash", "goals", 2, 0, 0,
				fmt.Sprintf("Chemistry Eruption! %s", tA.Name),
				fmt.Sprintf("انفجار التناغم! %s", tA.Name),
				fmt.Sprintf("%s ATT Chem (%d) carved up %s DEF Chem (%d) for %d goals (%s)", tA.Name, tA.Ratings.AttChem, tB.Name, tB.Ratings.DefChem, ctx.ScoreA, scoreStr),
				fmt.Sprintf("تناغم هجوم %s (%d) فتح شوارع في دفاع %s (%d) وسجّلوا %d أهداف (%s)", tA.Name, tA.Ratings.AttChem, tB.Name, tB.Ratings.DefChem, ctx.ScoreA, scoreStr),
				"CHEM EDGE", "تناغم هجومي",
			)
		} else if attEdgeB >= 15 && ctx.ScoreB >= 3 {
			add(
				"chem_clash", "goals", 2, 1, 0,
				fmt.Sprintf("Chemistry Eruption! %s", tB.Name),
				fmt.Sprintf("انفجار التناغم! %s", tB.Name),
				fmt.Sprintf("%s ATT Chem (%d) carved up %s DEF Chem (%d) for %d goals (%s)", tB.Name, tB.Ratings.AttChem, tA.Name, tA.Ratings.DefChem, ctx.ScoreB, scoreStr),
				fmt.Sprintf("تناغم هجوم %s (%d) فتح شوارع في دفاع %s (%d) وسجّلوا %d أهداف (%s)", tB.Name, tB.Ratings.AttChem, tA.Name, tA.Ratings.DefChem, ctx.ScoreB, scoreStr),
				"CHEM EDGE", "تناغم هجومي",
			)
		}
	}

	// 12b. chem_link payoff: highlight goals created by a Club+Country (+7) or Club/Country (+3) teammate link.
	var chemGoals []GoalEvent
	for _, g := range ctx.Goals {
		if g.ChemLinkBonus >= 3 && g.AssistName != "" {
			chemGoals = append(chemGoals, g)
		}
	}
	if len(chemGoals) > 0 {
		// Prefer +7 Club & Country links before +3 links while preserving minute order
		sort.SliceStable(chemGoals, func(i, j int) bool {
			if chemGoals[i].ChemLinkBonus != chemGoals[j].ChemLinkBonus {
				return chemGoals[i].ChemLinkBonus > chemGoals[j].ChemLinkBonus
			}
			return chemGoals[i].Minute < chemGoals[j].Minute
		})
		maxChemCards := 1
		if ctx.NumGames <= 3 {
			maxChemCards = 2
		}
		for idx, g := range chemGoals {
			if idx >= maxChemCards {
				break
			}
			var badgeEn, badgeAr, tagEn, tagAr string
			sev := 2
			switch g.ChemLinkKind {
			case "perfect":
				badgeEn = "⚡ Club & Country Link (+7)!"
				badgeAr = "⚡ رابط نادي ومنتخب (+٧)!"
				tagEn = "CHEM +7"
				tagAr = "تناغم +٧"
				sev = 3
			case "club":
				badgeEn = "⚡ Club Link (+3)!"
				badgeAr = "⚡ رابط النادي (+٣)!"
				tagEn = "CHEM +3"
				tagAr = "تناغم +٣"
			default:
				badgeEn = "⚡ Country Link (+3)!"
				badgeAr = "⚡ رابط المنتخب (+٣)!"
				tagEn = "CHEM +3"
				tagAr = "تناغم +٣"
			}
			linkSuffix := ""
			if g.ChemLinkLabel != "" {
				linkSuffix = fmt.Sprintf(" (%s)", g.ChemLinkLabel)
			}
			chemSc := scoreStr
			if isSingle {
				rA, rB := scoreAtMinute(ctx.Goals, g.Minute)
				chemSc = fmt.Sprintf("%d–%d", rA, rB)
			}
			add(
				"chem_clash", "goals", sev, g.TeamIndex, g.Minute,
				fmt.Sprintf("%s + %s (%d')", g.AssistName, g.ScorerName, g.Minute),
				fmt.Sprintf("%s + %s (د%d)", g.AssistName, g.ScorerName, g.Minute),
				fmt.Sprintf("%s linked up with %s%s for a clinical finish at %d' (%s)!", g.AssistName, g.ScorerName, linkSuffix, g.Minute, chemSc),
				fmt.Sprintf("%s عمل أسيست عالمي لـ %s%s بتفاهم التناغم في د%d (%s)!", g.AssistName, g.ScorerName, linkSuffix, g.Minute, chemSc),
				tagEn, tagAr,
			)
			if len(cards) > 0 {
				cards[len(cards)-1].ChemBadgeEn = badgeEn
				cards[len(cards)-1].ChemBadgeAr = badgeAr
				cards[len(cards)-1].ChemKind = g.ChemLinkKind
			}
		}
	}

	// 13. tactical_masterclass: managerial stance decisively wins its RPS counter matchup.
	if ctx.TacticA != "" && ctx.TacticB != "" && ctx.TacticA != ctx.TacticB {
		modA := computeTacticalModifiers(ctx.TacticA, ctx.TacticB)
		modB := computeTacticalModifiers(ctx.TacticB, ctx.TacticA)
		if modA.matchupEdge >= 1.5 && ctx.ScoreA > ctx.ScoreB && (ctx.ScoreA-ctx.ScoreB >= 2 || (ctx.TacticA == TacticParkTheBus && ctx.ScoreB == 0)) {
			add(
				"tactical_masterclass", "momentum", 2, 0, 0,
				fmt.Sprintf("Tactical Masterclass! %s", tA.Name),
				fmt.Sprintf("درس تكتيكي! %s", tA.Name),
				fmt.Sprintf("%s's %s outsmarted %s's %s (%s)", tA.Name, tacticalLabelEn(ctx.TacticA), tB.Name, tacticalLabelEn(ctx.TacticB), scoreStr),
				fmt.Sprintf("خطة %s (%s) تفوّقت على %s (%s) بنتيجة %s", tA.Name, tacticalLabelAr(ctx.TacticA), tB.Name, tacticalLabelAr(ctx.TacticB), scoreStr),
				"TACTICS", "تكتيك",
			)
		} else if modB.matchupEdge >= 1.5 && ctx.ScoreB > ctx.ScoreA && (ctx.ScoreB-ctx.ScoreA >= 2 || (ctx.TacticB == TacticParkTheBus && ctx.ScoreA == 0)) {
			add(
				"tactical_masterclass", "momentum", 2, 1, 0,
				fmt.Sprintf("Tactical Masterclass! %s", tB.Name),
				fmt.Sprintf("درس تكتيكي! %s", tB.Name),
				fmt.Sprintf("%s's %s outsmarted %s's %s (%s)", tB.Name, tacticalLabelEn(ctx.TacticB), tA.Name, tacticalLabelEn(ctx.TacticA), scoreStr),
				fmt.Sprintf("خطة %s (%s) تفوّقت على %s (%s) بنتيجة %s", tB.Name, tacticalLabelAr(ctx.TacticB), tA.Name, tacticalLabelAr(ctx.TacticA), scoreStr),
				"TACTICS", "تكتيك",
			)
		}
	}

	// 14. captain_inspires / captain_buried: captain leadership spotlight when outcome matches roll.
	for tIdx := 0; tIdx < 2; tIdx++ {
		capImpact := ctx.CaptainImpactA
		capName := ctx.CaptainNameA
		goalsFor := ctx.ScoreA
		won := ctx.ScoreA > ctx.ScoreB
		lost := ctx.ScoreA < ctx.ScoreB
		drew := ctx.ScoreA == ctx.ScoreB
		if tIdx == 1 {
			capImpact = ctx.CaptainImpactB
			capName = ctx.CaptainNameB
			goalsFor = ctx.ScoreB
			won = ctx.ScoreB > ctx.ScoreA
			lost = ctx.ScoreB < ctx.ScoreA
		}
		tName := teamNameForIdx(tA, tB, tIdx)
		if capName == "" {
			capName = tName + " Captain"
		}
		if capImpact == 1 && (won || (drew && goalsFor >= 2) || isSingle) {
			detailEn := fmt.Sprintf("%s wore the armband for %s and inspired a %s victory", capName, tName, scoreStr)
			detailAr := fmt.Sprintf("%s لبس شارة القيادة وقاد %s لفوز مستحق (%s)", capName, tName, scoreStr)
			if isSingle {
				detailEn = fmt.Sprintf("%s sets the tone early with vocal armband leadership for %s!", capName, tName)
				detailAr = fmt.Sprintf("%s بيشعل الملعب من البداية بروح شارة القيادة مع %s!", capName, tName)
			} else if drew {
				detailEn = fmt.Sprintf("%s wore the armband for %s and inspired a thrilling %s draw", capName, tName, scoreStr)
				detailAr = fmt.Sprintf("%s لبس شارة القيادة وأشعل %s في تعادل مثير (%s)", capName, tName, scoreStr)
			}
			add(
				"captain_inspires", "momentum", 2, tIdx, 1,
				"Captain Leads by Example!",
				"الكابتن يشعل الملعب!",
				detailEn, detailAr,
				"CAPTAIN (C)", "كابتن (C)",
			)
		} else if capImpact == -1 && (lost || isSingle) {
			buriedMin := 1
			detailEn := fmt.Sprintf("%s went missing under pressure as %s fell %s", capName, tName, scoreStr)
			detailAr := fmt.Sprintf("%s اختفى تحت الضغط و%s خسر الماتش (%s)", capName, tName, scoreStr)
			if isSingle {
				buriedMin = 36
				detailEn = fmt.Sprintf("%s looks rattled under heavy pressing · %s need more from their captain", capName, tName)
				detailAr = fmt.Sprintf("%s اتهز تحت الضغط العالي · %s محتاجين قائدهم يفوق بسرعة", capName, tName)
			}
			add(
				"captain_buried", "chaos", 2, tIdx, buriedMin,
				"Captain Ghosts the Match!",
				"الكابتن ضيّع الفريق!",
				detailEn, detailAr,
				"GHOST (C)", "اختفى (C)",
			)
		}
	}

	// 15. legs_gone: team ran below 55% stamina after 65' and conceded late.
	if ctx.ConcededLateGassedA > 0 {
		sev := 2
		if ctx.ConcededLateGassedA >= 2 {
			sev = 3
		}
		stamPct := int(math.Round(ctx.EndStaminaA))
		gWordEn := "goal"
		gWordAr := "جول"
		if ctx.ConcededLateGassedA > 1 {
			gWordEn = "goals"
			gWordAr = "أجوال"
		}
		add(
			"legs_gone", "chaos", sev, 0, 78,
			fmt.Sprintf("Gassed Out! 🥵 %s collapse late", tA.Name),
			fmt.Sprintf("نَفَسهم اتقطع! 🥵 %s انهاروا في الآخر", tA.Name),
			fmt.Sprintf("%s ran dry (%d%% left) and conceded %d late %s after 65' (%s)", tA.Name, stamPct, ctx.ConcededLateGassedA, gWordEn, scoreStr),
			fmt.Sprintf("%s فطسوا بدنياً (%d%% بس) ودخل فيهم %d %s بعد الدقيقة ٦٥ (%s)", tA.Name, stamPct, ctx.ConcededLateGassedA, gWordAr, scoreStr),
			"GASSED", "نَفَس مقطوع",
		)
	} else if ctx.ConcededLateGassedB > 0 {
		sev := 2
		if ctx.ConcededLateGassedB >= 2 {
			sev = 3
		}
		stamPct := int(math.Round(ctx.EndStaminaB))
		gWordEn := "goal"
		gWordAr := "جول"
		if ctx.ConcededLateGassedB > 1 {
			gWordEn = "goals"
			gWordAr = "أجوال"
		}
		add(
			"legs_gone", "chaos", sev, 1, 78,
			fmt.Sprintf("Gassed Out! 🥵 %s collapse late", tB.Name),
			fmt.Sprintf("نَفَسهم اتقطع! 🥵 %s انهاروا في الآخر", tB.Name),
			fmt.Sprintf("%s ran dry (%d%% left) and conceded %d late %s after 65' (%s)", tB.Name, stamPct, ctx.ConcededLateGassedB, gWordEn, scoreStr),
			fmt.Sprintf("%s فطسوا بدنياً (%d%% بس) ودخل فيهم %d %s بعد الدقيقة ٦٥ (%s)", tB.Name, stamPct, ctx.ConcededLateGassedB, gWordAr, scoreStr),
			"GASSED", "نَفَس مقطوع",
		)
	}

	// 16. iron_lungs: fresh squad punished a gassed opponent late (65'+).
	if ctx.ScoredLateFreshA > 0 {
		stamPct := int(math.Round(ctx.EndStaminaA))
		add(
			"iron_lungs", "momentum", 2, 0, 80,
			fmt.Sprintf("Iron Lungs! 🔋 %s outrun tired legs", tA.Name),
			fmt.Sprintf("لياقة حديد! 🔋 %s خلّصوا الماتش جري", tA.Name),
			fmt.Sprintf("Fresh legs (%d%% left) let %s punish gassed opponents after 65' (%s)", stamPct, tA.Name, scoreStr),
			fmt.Sprintf("لياقة حديد (%d%% لسه) خلت %s يدوسوا عليهم بعد الدقيقة ٦٥ (%s)", stamPct, tA.Name, scoreStr),
			"IRON LUNGS", "لياقة حديد",
		)
	} else if ctx.ScoredLateFreshB > 0 {
		stamPct := int(math.Round(ctx.EndStaminaB))
		add(
			"iron_lungs", "momentum", 2, 1, 80,
			fmt.Sprintf("Iron Lungs! 🔋 %s outrun tired legs", tB.Name),
			fmt.Sprintf("لياقة حديد! 🔋 %s خلّصوا الماتش جري", tB.Name),
			fmt.Sprintf("Fresh legs (%d%% left) let %s punish gassed opponents after 65' (%s)", stamPct, tB.Name, scoreStr),
			fmt.Sprintf("لياقة حديد (%d%% لسه) خلت %s يدوسوا عليهم بعد الدقيقة ٦٥ (%s)", stamPct, tB.Name, scoreStr),
			"IRON LUNGS", "لياقة حديد",
		)
	}

	// 17. duel_winner: decisive positional 1v1 lane mismatch.
	if (ctx.DuelWinnerTeam == 0 || ctx.DuelWinnerTeam == 1) && ctx.DuelAttacker != "" && ctx.DuelDefender != "" && ctx.DuelEdge >= 4 {
		winName := teamNameForIdx(tA, tB, ctx.DuelWinnerTeam)
		laneEn := ctx.DuelLaneEn
		laneAr := ctx.DuelLaneAr
		if laneEn == "" {
			laneEn = "flank"
		}
		if laneAr == "" {
			laneAr = "الجبهة"
		}
		add(
			"duel_winner", "goals", 2, ctx.DuelWinnerTeam, 0,
			fmt.Sprintf("1v1 Mismatch! 🔥 %s torched %s", ctx.DuelAttacker, ctx.DuelDefender),
			fmt.Sprintf("عدّى منه بالراحة! 🔥 %s دوّخ %s", ctx.DuelAttacker, ctx.DuelDefender),
			fmt.Sprintf("%s ruled the %s 1v1 against %s for %s (%s)", ctx.DuelAttacker, laneEn, ctx.DuelDefender, winName, scoreStr),
			fmt.Sprintf("%s دوّخ %s طول الماتش في %s مع %s (%s)", ctx.DuelAttacker, ctx.DuelDefender, laneAr, winName, scoreStr),
			"1V1 DUEL", "صراع ١×١",
		)
	}

	// 18. Single-match broadcast completeness: guarantee EVERY goal (both 1st and 2nd half)
	// renders a chronological feed card with exact running score, plus 2nd-half xG swings & shootout.
	if isSingle {
		coveredGoal := make(map[string]bool, len(cards))
		for _, c := range cards {
			if c.Kind == "penalty_goal" || c.Kind == "late_winner" || c.Kind == "chem_clash" {
				coveredGoal[fmt.Sprintf("%d:%d", c.TeamIndex, c.Minute)] = true
			}
		}
		sortedGoals := make([]GoalEvent, len(ctx.Goals))
		copy(sortedGoals, ctx.Goals)
		sort.SliceStable(sortedGoals, func(i, j int) bool {
			return sortedGoals[i].Minute < sortedGoals[j].Minute
		})
		for _, g := range sortedGoals {
			key := fmt.Sprintf("%d:%d", g.TeamIndex, g.Minute)
			if coveredGoal[key] {
				continue
			}
			coveredGoal[key] = true
			rA, rB := scoreAtMinute(sortedGoals, g.Minute)
			liveSc := fmt.Sprintf("%d–%d", rA, rB)
			tName := teamNameForIdx(tA, tB, g.TeamIndex)
			styleEn := ""
			styleAr := ""
			switch g.GoalType {
			case "Header":
				styleEn = " towering header"
				styleAr = " برأسية رائعة"
			case "Counter":
				styleEn = " blistering counter-attack"
				styleAr = " من مرتدة خاطفة"
			case "Free Kick":
				styleEn = " dead-ball free kick"
				styleAr = " من ركلة حرة مباشرة"
			case "Pen":
				styleEn = " from the penalty spot"
				styleAr = " من ركلة جزاء"
			}
			assistEn := ""
			assistAr := ""
			if g.AssistName != "" {
				assistEn = fmt.Sprintf(" (assist: %s)", g.AssistName)
				assistAr = fmt.Sprintf(" (أسيست: %s)", g.AssistName)
			}
			add(
				"goal", "goals", 2, g.TeamIndex, g.Minute,
				fmt.Sprintf("GOAL! %s (%d')", g.ScorerName, g.Minute),
				fmt.Sprintf("جووول! %s (د%d)", g.ScorerName, g.Minute),
				fmt.Sprintf("%s strikes%s for %s%s · %s", g.ScorerName, styleEn, tName, assistEn, liveSc),
				fmt.Sprintf("%s يسجّل%s لصالح %s%s · %s", g.ScorerName, styleAr, tName, assistAr, liveSc),
				"GOAL", "هدف",
			)
			if g.ChemLinkBonus >= 3 && len(cards) > 0 {
				switch g.ChemLinkKind {
				case "perfect":
					cards[len(cards)-1].ChemBadgeEn = "⚡ Club & Country Link (+7)!"
					cards[len(cards)-1].ChemBadgeAr = "⚡ رابط نادي ومنتخب (+٧)!"
				case "club":
					cards[len(cards)-1].ChemBadgeEn = "⚡ Club Link (+3)!"
					cards[len(cards)-1].ChemBadgeAr = "⚡ رابط النادي (+٣)!"
				default:
					cards[len(cards)-1].ChemBadgeEn = "⚡ Country Link (+3)!"
					cards[len(cards)-1].ChemBadgeAr = "⚡ رابط المنتخب (+٣)!"
				}
				cards[len(cards)-1].ChemKind = g.ChemLinkKind
			}
		}

		// Surface notable 2nd-half high-xG swings (e.g. halftime tactical switch paying off)
		xg2A := math.Max(0, ctx.XGA-ctx.HalftimeXGA)
		xg2B := math.Max(0, ctx.XGB-ctx.HalftimeXGB)
		htDiff := ctx.HalftimeXGA - ctx.HalftimeXGB
		h2Diff := xg2A - xg2B
		if h2Diff-htDiff >= 0.70 || (htDiff <= -0.15 && h2Diff >= 0.55) {
			add(
				"second_half_surge", "momentum", 2, 0, 72,
				fmt.Sprintf("2nd-Half Surge! %s turn the screw", tA.Name),
				fmt.Sprintf("انتفاضة الشوط التاني! %s يضغط بقوة", tA.Name),
				fmt.Sprintf("%s seized 2nd-half momentum with %.2f xG after the break (vs %.2f)", tA.Name, xg2A, xg2B),
				fmt.Sprintf("%s قلب الشوط التاني بـ %.2f أهداف متوقعة بعد الاستراحة (مقابل %.2f)", tA.Name, xg2A, xg2B),
				"2H SURGE", "ضغط الشوط ٢",
			)
		} else if htDiff-h2Diff >= 0.70 || (htDiff >= 0.15 && h2Diff <= -0.55) {
			add(
				"second_half_surge", "momentum", 2, 1, 72,
				fmt.Sprintf("2nd-Half Surge! %s turn the screw", tB.Name),
				fmt.Sprintf("انتفاضة الشوط التاني! %s يضغط بقوة", tB.Name),
				fmt.Sprintf("%s seized 2nd-half momentum with %.2f xG after the break (vs %.2f)", tB.Name, xg2B, xg2A),
				fmt.Sprintf("%s قلب الشوط التاني بـ %.2f أهداف متوقعة بعد الاستراحة (مقابل %.2f)", tB.Name, xg2B, xg2A),
				"2H SURGE", "ضغط الشوط ٢",
			)
		}

		// Mandatory 5-kick penalty shootout finale card on tied 1-match finals
		if ctx.Shootout != nil {
			so := ctx.Shootout
			sdEn := ""
			sdAr := ""
			if so.SuddenDeath {
				sdEn = " (Sudden Death)"
				sdAr = " (ركلات حاسمة)"
			}
			add(
				"penalty_shootout", "chaos", 3, so.WinnerIndex, 95,
				fmt.Sprintf("Penalties! %s win %d–%d%s", so.WinnerName, so.ScoreA, so.ScoreB, sdEn),
				fmt.Sprintf("ركلات الترجيح! %s يفوز %d–%d%s", so.WinnerName, so.ScoreA, so.ScoreB, sdAr),
				fmt.Sprintf("%s %s vs %s %s · %s hold their nerve from the spot!", tA.Name, so.PipsA, tB.Name, so.PipsB, so.WinnerName),
				fmt.Sprintf("%s %s مقابل %s %s · %s حسمها بأعصاب من حديد!", tA.Name, so.PipsA, tB.Name, so.PipsB, so.WinnerName),
				"PENALTIES", "ركلات ترجيح",
			)
		}
	}

	return cards
}

// selectSeriesEventCards selects the final deterministic event card deck:
//   - n == 1: emit every key event in chronological minute order (1' → 94').
//   - n > 1: bucket across 8–10 timeline windows covering all games 1..n,
//     avoiding 3 identical kinds back-to-back, capped at 28 cards.
func selectSeriesEventCards(candidates []SeriesEventCard, numGames int, seed int64) []SeriesEventCard {
	if len(candidates) == 0 {
		return nil
	}
	if numGames <= 1 {
		out := make([]SeriesEventCard, len(candidates))
		copy(out, candidates)
		sort.SliceStable(out, func(i, j int) bool {
			if out[i].Minute != out[j].Minute {
				return out[i].Minute < out[j].Minute
			}
			if out[i].Severity != out[j].Severity {
				return out[i].Severity > out[j].Severity
			}
			if out[i].Kind != out[j].Kind {
				return out[i].Kind < out[j].Kind
			}
			return out[i].ID < out[j].ID
		})
		return out
	}

	const maxCards = 28
	numBuckets := 10
	if numGames < 10 {
		numBuckets = numGames
	} else if numGames < 20 {
		numBuckets = 8
	}
	if numBuckets < 1 {
		numBuckets = 1
	}

	bucketOf := func(game int) int {
		if game < 1 {
			return 0
		}
		b := ((game - 1) * numBuckets) / numGames
		if b >= numBuckets {
			b = numBuckets - 1
		}
		return b
	}

	buckets := make([][]SeriesEventCard, numBuckets)
	for _, c := range candidates {
		b := bucketOf(c.GameNumber)
		buckets[b] = append(buckets[b], c)
	}

	sortBucket := func(list []SeriesEventCard) {
		sort.SliceStable(list, func(i, j int) bool {
			pi, pj := cardPriority(list[i]), cardPriority(list[j])
			if pi != pj {
				return pi > pj
			}
			hi := eventTieHash(seed, list[i].GameNumber, list[i].Kind)
			hj := eventTieHash(seed, list[j].GameNumber, list[j].Kind)
			if hi != hj {
				return hi > hj
			}
			if list[i].GameNumber != list[j].GameNumber {
				return list[i].GameNumber < list[j].GameNumber
			}
			return list[i].ID < list[j].ID
		})
	}
	for b := range buckets {
		sortBucket(buckets[b])
	}

	chosen := make([]SeriesEventCard, 0, maxCards)
	usedIDs := make(map[string]bool, maxCards)
	bucketCounts := make([]int, numBuckets)
	kindCounts := make(map[string]int, 16)

	// Pass 1: up to 2 cards per bucket for steady coverage across ALL games 1..n.
	// Prefer kind diversity within each bucket and avoid stacking the same kind globally.
	for round := 0; round < 2 && len(chosen) < maxCards; round++ {
		for b := 0; b < numBuckets && len(chosen) < maxCards; b++ {
			list := buckets[b]
			if len(list) == 0 {
				continue
			}
			bestIdx := -1
			bestScore := -1
			for i, c := range list {
				if usedIDs[c.ID] {
					continue
				}
				score := cardPriority(c)
				// Encourage diversity across the deck
				score -= kindCounts[c.Kind] * 38
				if round == 1 {
					for _, prev := range chosen {
						if bucketOf(prev.GameNumber) == b && prev.Kind == c.Kind {
							score -= 120
							break
						}
					}
				}
				if score > bestScore || (score == bestScore && bestIdx >= 0 &&
					eventTieHash(seed, c.GameNumber, c.Kind) > eventTieHash(seed, list[bestIdx].GameNumber, list[bestIdx].Kind)) {
					bestScore = score
					bestIdx = i
				}
			}
			if bestIdx >= 0 {
				pick := list[bestIdx]
				chosen = append(chosen, pick)
				usedIDs[pick.ID] = true
				bucketCounts[b]++
				kindCounts[pick.Kind]++
			}
		}
	}

	// Pass 2: fill remaining slots up to maxCards across buckets (max 3 per bucket for balanced pacing).
	if len(chosen) < maxCards {
		remaining := make([]SeriesEventCard, 0, len(candidates))
		for _, c := range candidates {
			if !usedIDs[c.ID] {
				remaining = append(remaining, c)
			}
		}
		for len(chosen) < maxCards && len(remaining) > 0 {
			bestIdx := -1
			bestScore := -10000
			for i, c := range remaining {
				b := bucketOf(c.GameNumber)
				if bucketCounts[b] >= 3 {
					continue
				}
				score := cardPriority(c) - kindCounts[c.Kind]*42 - bucketCounts[b]*18
				if score > bestScore || (score == bestScore && bestIdx >= 0 &&
					eventTieHash(seed, c.GameNumber, c.Kind) > eventTieHash(seed, remaining[bestIdx].GameNumber, remaining[bestIdx].Kind)) {
					bestScore = score
					bestIdx = i
				}
			}
			if bestIdx < 0 {
				break
			}
			pick := remaining[bestIdx]
			chosen = append(chosen, pick)
			usedIDs[pick.ID] = true
			bucketCounts[bucketOf(pick.GameNumber)]++
			kindCounts[pick.Kind]++
			remaining = append(remaining[:bestIdx], remaining[bestIdx+1:]...)
		}
	}

	// Sort chronologically by game number then minute.
	sort.SliceStable(chosen, func(i, j int) bool {
		if chosen[i].GameNumber != chosen[j].GameNumber {
			return chosen[i].GameNumber < chosen[j].GameNumber
		}
		if chosen[i].Minute != chosen[j].Minute {
			return chosen[i].Minute < chosen[j].Minute
		}
		return chosen[i].ID < chosen[j].ID
	})

	// De-streak pass: ensure we never emit 3 identical kinds back-to-back.
	for i := 2; i < len(chosen); i++ {
		if chosen[i].Kind == chosen[i-1].Kind && chosen[i].Kind == chosen[i-2].Kind {
			b := bucketOf(chosen[i].GameNumber)
			swapped := false
			for _, alt := range buckets[b] {
				if usedIDs[alt.ID] || alt.Kind == chosen[i].Kind {
					continue
				}
				// Ensure replacement doesn't create a new run with following cards.
				if i+1 < len(chosen) && chosen[i+1].Kind == alt.Kind && i+2 < len(chosen) && chosen[i+2].Kind == alt.Kind {
					continue
				}
				delete(usedIDs, chosen[i].ID)
				chosen[i] = alt
				usedIDs[alt.ID] = true
				swapped = true
				break
			}
			if !swapped {
				// Try swapping forward inside chosen if another nearby game has a different kind.
				for j := i + 1; j < len(chosen); j++ {
					if chosen[j].Kind != chosen[i].Kind && chosen[j].GameNumber-chosen[i].GameNumber <= numGames/numBuckets+1 {
						chosen[i], chosen[j] = chosen[j], chosen[i]
						break
					}
				}
			}
		}
	}

	return chosen
}
