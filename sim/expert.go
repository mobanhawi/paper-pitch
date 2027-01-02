package main

import (
	"fmt"
	"math"
)

// ExpertCaptain summarizes a squad's active captain for the pre-match studio card.
type ExpertCaptain struct {
	Name string `json:"name"`
	OVR  int    `json:"ovr"`
}

// ExpertDuel summarizes one named positional 1v1 matchup (Left Flank, Right Flank, Central Spine).
type ExpertDuel struct {
	LaneEn    string `json:"laneEn"`
	LaneAr    string `json:"laneAr"`
	PlayerA   string `json:"playerA"`
	PosA      string `json:"posA"`
	PlayerB   string `json:"playerB"`
	PosB      string `json:"posB"`
	EdgeTeam  int    `json:"edgeTeam"` // 0 = Blue (A), 1 = Red (B), -1 = Even
	EdgeScore int    `json:"edgeScore"`
	NoteEn    string `json:"noteEn"`
	NoteAr    string `json:"noteAr"`
}

// ExpertAnalysisResult holds the deterministic Opta/Dixon-Coles pre-match preview.
type ExpertAnalysisResult struct {
	TeamAName            string        `json:"teamAName"`
	TeamBName            string        `json:"teamBName"`
	WinProbA             int           `json:"winProbA"`
	DrawProb             int           `json:"drawProb"`
	WinProbB             int           `json:"winProbB"`
	ProjectedXGA         float64       `json:"projectedXgA"`
	ProjectedXGB         float64       `json:"projectedXgB"`
	ProjectedScoreA      int           `json:"projectedScoreA"`
	ProjectedScoreB      int           `json:"projectedScoreB"`
	FitnessA             int           `json:"fitnessA"`
	FitnessB             int           `json:"fitnessB"`
	StaminaDrainLabelEnA string        `json:"staminaDrainLabelEnA"`
	StaminaDrainLabelArA string        `json:"staminaDrainLabelArA"`
	StaminaDrainShortEnA string        `json:"staminaDrainShortEnA"`
	StaminaDrainShortArA string        `json:"staminaDrainShortArA"`
	StaminaDrainLabelEnB string        `json:"staminaDrainLabelEnB"`
	StaminaDrainLabelArB string        `json:"staminaDrainLabelArB"`
	StaminaDrainShortEnB string        `json:"staminaDrainShortEnB"`
	StaminaDrainShortArB string        `json:"staminaDrainShortArB"`
	FormationA           string        `json:"formationA"`
	FormationB           string        `json:"formationB"`
	TacticA              string        `json:"tacticA"`
	TacticB              string        `json:"tacticB"`
	TacticLabelEnA       string        `json:"tacticLabelEnA"`
	TacticLabelArA       string        `json:"tacticLabelArA"`
	TacticLabelEnB       string        `json:"tacticLabelEnB"`
	TacticLabelArB       string        `json:"tacticLabelArB"`
	TacticEdgeTeam       int           `json:"tacticEdgeTeam"`
	TacticEdgeEn         string        `json:"tacticEdgeEn"`
	TacticEdgeAr         string        `json:"tacticEdgeAr"`
	ManagerA             string        `json:"managerA,omitempty"`
	ManagerB             string        `json:"managerB,omitempty"`
	ManagerNameEnA       string        `json:"managerNameEnA,omitempty"`
	ManagerNameArA       string        `json:"managerNameArA,omitempty"`
	ManagerNameEnB       string        `json:"managerNameEnB,omitempty"`
	ManagerNameArB       string        `json:"managerNameArB,omitempty"`
	ManagerChemBonusA    int           `json:"managerChemBonusA,omitempty"`
	ManagerChemBonusB    int           `json:"managerChemBonusB,omitempty"`
	StadiumA             string        `json:"stadiumA,omitempty"`
	StadiumB             string        `json:"stadiumB,omitempty"`
	StadiumNameEnA       string        `json:"stadiumNameEnA,omitempty"`
	StadiumNameArA       string        `json:"stadiumNameArA,omitempty"`
	StadiumNameEnB       string        `json:"stadiumNameEnB,omitempty"`
	StadiumNameArB       string        `json:"stadiumNameArB,omitempty"`
	StadiumChemBonusA    int           `json:"stadiumChemBonusA,omitempty"`
	StadiumChemBonusB    int           `json:"stadiumChemBonusB,omitempty"`
	StyleFitA            int           `json:"styleFitA,omitempty"`
	StyleFitB            int           `json:"styleFitB,omitempty"`
	KeyDuels             []ExpertDuel  `json:"keyDuels"`
	CaptainA             ExpertCaptain `json:"captainA"`
	CaptainB             ExpertCaptain `json:"captainB"`
	VerdictEn            string        `json:"verdictEn"`
	VerdictAr            string        `json:"verdictAr"`
}

func poissonPMF(k int, lambda float64) float64 {
	if lambda <= 0 {
		if k == 0 {
			return 1.0
		}
		return 0.0
	}
	fact := 1.0
	for i := 2; i <= k; i++ {
		fact *= float64(i)
	}
	return math.Pow(lambda, float64(k)) * math.Exp(-lambda) / fact
}

func dixonColesTau(i, j int, lamA, lamB, rho float64) float64 {
	switch {
	case i == 0 && j == 0:
		return 1.0 - lamA*lamB*rho
	case i == 0 && j == 1:
		return 1.0 + lamA*rho
	case i == 1 && j == 0:
		return 1.0 + lamB*rho
	case i == 1 && j == 1:
		return 1.0 - rho
	default:
		return 1.0
	}
}

func roundOddsTo100(pA, pD, pB float64) (int, int, int) {
	vals := [3]float64{pA * 100.0, pD * 100.0, pB * 100.0}
	floors := [3]int{int(math.Floor(vals[0])), int(math.Floor(vals[1])), int(math.Floor(vals[2]))}
	rems := [3]float64{vals[0] - float64(floors[0]), vals[1] - float64(floors[1]), vals[2] - float64(floors[2])}
	remSum := 100 - (floors[0] + floors[1] + floors[2])
	used := [3]bool{}
	for k := 0; k < remSum; k++ {
		best := -1
		bestRem := -1.0
		for i := 0; i < 3; i++ {
			if !used[i] && rems[i] > bestRem {
				bestRem = rems[i]
				best = i
			}
		}
		if best >= 0 {
			floors[best]++
			used[best] = true
		}
	}
	return floors[0], floors[1], floors[2]
}

// ComputeExpertAnalysis computes the deterministic Opta/Dixon-Coles pre-match preview
// using real line Elos, Chemistry, GK, Tactics RPS, Fitness, Captains, and 3 positional 1v1 duels.
func ComputeExpertAnalysis(cfg SimConfig) ExpertAnalysisResult {
	if len(cfg.Teams) < 2 {
		return ExpertAnalysisResult{}
	}
	recalc := RecalculateMatchup(MatchupPayload{Teams: cfg.Teams})
	teamA := recalc.Teams[0]
	teamB := recalc.Teams[1]

	tacticA := resolveEffectiveTactic(teamA)
	tacticB := resolveEffectiveTactic(teamB)
	tacModA := computeTacticalModifiers(tacticA, tacticB)
	tacModB := computeTacticalModifiers(tacticB, tacticA)
	pureEdgeA := tacModA.matchupEdge
	pureEdgeB := tacModB.matchupEdge

	styleFitA, _, _ := computeTeamStyleFit(teamA, tacticA)
	styleFitB, _, _ := computeTeamStyleFit(teamB, tacticB)
	mgrChemA, mgrEdgeA, _, balOffsetA := computeManagerBonus(teamA, tacticA)
	mgrChemB, mgrEdgeB, _, balOffsetB := computeManagerBonus(teamB, tacticB)
	stChemA, crowdEdgeA := computeStadiumBonus(teamA)
	stChemB, crowdEdgeB := computeStadiumBonus(teamB)
	if cfg.ForceNeutralVenue {
		crowdEdgeA = 0
		crowdEdgeB = 0
	}

	tacModA.matchupEdge += clampFloat((float64(styleFitA)-52.0)*0.055, -2.0, 2.6) + mgrEdgeA + crowdEdgeA
	tacModB.matchupEdge += clampFloat((float64(styleFitB)-52.0)*0.055, -2.0, 2.6) + mgrEdgeB + crowdEdgeB
	if tacticA == TacticBalanced && balOffsetA > 0 {
		tacModA.shotCreateDelta += 0.014 * balOffsetA
		tacModA.xgMult *= 1.0 + 0.04*balOffsetA
	}
	if tacticB == TacticBalanced && balOffsetB > 0 {
		tacModB.shotCreateDelta += 0.014 * balOffsetB
		tacModB.xgMult *= 1.0 + 0.04*balOffsetB
	}

	styleA := styleStaminaProfileFor(tacticA)
	styleB := styleStaminaProfileFor(tacticB)
	fitA := computeSquadFitness(teamA, tacticA)
	fitB := computeSquadFitness(teamB, tacticB)

	profA := buildTeamProfile(teamA)
	profB := buildTeamProfile(teamB)
	applyTacticalModifiersToProfile(&profA, tacModA)
	applyTacticalModifiersToProfile(&profB, tacModB)

	capIdxA := findCaptainIndex(teamA)
	capIdxB := findCaptainIndex(teamB)
	capA := ExpertCaptain{Name: "-", OVR: 0}
	capB := ExpertCaptain{Name: "-", OVR: 0}
	if capIdxA >= 0 {
		capA = ExpertCaptain{Name: teamA.Players[capIdxA].Name, OVR: teamA.Players[capIdxA].OVR}
	}
	if capIdxB >= 0 {
		capB = ExpertCaptain{Name: teamB.Players[capIdxB].Name, OVR: teamB.Players[capIdxB].OVR}
	}

	// Build expected goals (lambdaA, lambdaB) aligned with ~2.45 total goals/game baseline.
	attEdgeA := (profA.buildUp*0.55 + profA.paceThreat*0.25 + profA.aerialThreat*0.20) -
		(profB.boxDefense*0.50 + profB.paceDefense*0.30 + profB.pressing*0.20)
	attEdgeB := (profB.buildUp*0.55 + profB.paceThreat*0.25 + profB.aerialThreat*0.20) -
		(profA.boxDefense*0.50 + profA.paceDefense*0.30 + profA.pressing*0.20)

	eloDiff := teamA.Ratings.Overall - teamB.Ratings.Overall
	chemDiffA := float64(profA.attChem-profB.defChem) * 0.0042
	chemDiffB := float64(profB.attChem-profA.defChem) * 0.0042
	fitDiffA := float64(fitA-fitB) * 0.0055
	gkModA := -(profB.keeperStop - 83.0) * 0.011
	gkModB := -(profA.keeperStop - 83.0) * 0.011
	capDiffA := float64(capA.OVR-capB.OVR) * 0.004

	// Tempo/shot volume factor reflects tactics (Park the Bus suppresses, All-Out Attack opens up).
	tempoA := 1.0 + tacModA.shotCreateDelta*2.2
	tempoB := 1.0 + tacModB.shotCreateDelta*2.2

	lamA := 1.22 * math.Exp((attEdgeA*0.016)+(eloDiff/760.0)+chemDiffA+fitDiffA+gkModA+capDiffA+tacModA.matchupEdge*0.035) * tacModA.xgMult * tempoA
	lamB := 1.22 * math.Exp((attEdgeB*0.016)-(eloDiff/760.0)+chemDiffB-fitDiffA+gkModB-capDiffA+tacModB.matchupEdge*0.035) * tacModB.xgMult * tempoB
	lamA = clampFloat(lamA, 0.25, 3.60)
	lamB = clampFloat(lamB, 0.25, 3.60)

	// Dixon-Coles joint scoreline distribution over 0..8 goals.
	const maxGoals = 8
	const rho = -0.11
	var matrix [maxGoals + 1][maxGoals + 1]float64
	totalMass := 0.0
	for i := 0; i <= maxGoals; i++ {
		pi := poissonPMF(i, lamA)
		for j := 0; j <= maxGoals; j++ {
			pj := poissonPMF(j, lamB)
			tau := math.Max(0.05, dixonColesTau(i, j, lamA, lamB, rho))
			p := pi * pj * tau
			matrix[i][j] = p
			totalMass += p
		}
	}

	pWinA, pDraw, pWinB := 0.0, 0.0, 0.0
	bestI, bestJ, bestP := 1, 0, -1.0
	for i := 0; i <= maxGoals; i++ {
		for j := 0; j <= maxGoals; j++ {
			p := matrix[i][j] / totalMass
			if i > j {
				pWinA += p
			} else if i == j {
				pDraw += p
			} else {
				pWinB += p
			}
			if p > bestP {
				bestP = p
				bestI, bestJ = i, j
			}
		}
	}
	winA, drawP, winB := roundOddsTo100(pWinA, pDraw, pWinB)

	// Tactical edge readout computed strictly from pure pairwise RPS delta
	// so mirrors never claim a counter and studio matches frontend Coaching Tactics.
	pureDelta := pureEdgeA - pureEdgeB
	tacEdgeTeam := -1
	tacEdgeEn := fmt.Sprintf("Even tactical clash (%s vs %s)", tacticalLabelEn(tacticA), tacticalLabelEn(tacticB))
	tacEdgeAr := fmt.Sprintf("مواجهة تكتيكية متوازنة (%s ضد %s)", tacticalLabelAr(tacticA), tacticalLabelAr(tacticB))
	if pureDelta >= 1.5 {
		tacEdgeTeam = 0
		tacEdgeEn = fmt.Sprintf("%s's %s counters %s's %s", teamA.Name, tacticalLabelEn(tacticA), teamB.Name, tacticalLabelEn(tacticB))
		tacEdgeAr = fmt.Sprintf("خطة %s (%s) بتضرب %s (%s)", teamA.Name, tacticalLabelAr(tacticA), teamB.Name, tacticalLabelAr(tacticB))
	} else if pureDelta <= -1.5 {
		tacEdgeTeam = 1
		tacEdgeEn = fmt.Sprintf("%s's %s counters %s's %s", teamB.Name, tacticalLabelEn(tacticB), teamA.Name, tacticalLabelEn(tacticA))
		tacEdgeAr = fmt.Sprintf("خطة %s (%s) بتضرب %s (%s)", teamB.Name, tacticalLabelAr(tacticB), teamA.Name, tacticalLabelAr(tacticA))
	}

	// Build 3 named positional 1v1 duels: Left Flank, Right Flank, Central Spine.
	matchups := buildLaneMatchups(teamA, teamB)
	duelDefs := [3]struct {
		lane   int
		pairA  laneDuelPair
		pairB  laneDuelPair
		oppTag string
	}{
		{lane: LaneLeft, pairA: matchups.A[LaneLeft], pairB: matchups.B[LaneRight]},
		{lane: LaneRight, pairA: matchups.A[LaneRight], pairB: matchups.B[LaneLeft]},
		{lane: LaneCenter, pairA: matchups.A[LaneCenter], pairB: matchups.B[LaneCenter]},
	}
	duels := make([]ExpertDuel, 0, 3)
	for _, dd := range duelDefs {
		lEn, lAr := laneNames(dd.lane)
		pAName, pAPos := "-", "-"
		pBName, pBPos := "-", "-"
		idxA := dd.pairA.KeyAttIdx
		idxB := dd.pairA.KeyDefIdx
		if idxA >= 0 && idxA < len(teamA.Players) {
			pAName = teamA.Players[idxA].Name
			pAPos = teamA.Players[idxA].AssignedPos
		}
		if idxB >= 0 && idxB < len(teamB.Players) {
			pBName = teamB.Players[idxB].Name
			pBPos = teamB.Players[idxB].AssignedPos
		}
		// Net bidirectional lane rating edge (positive = Team A advantage).
		attA, _ := avgDuelistAttRating(teamA.Players, nil, dd.pairA.AttIndices, dd.lane)
		defB, _ := avgDuelistDefRating(teamB.Players, nil, dd.pairA.DefIndices, dd.lane)
		attB, _ := avgDuelistAttRating(teamB.Players, nil, dd.pairB.AttIndices, dd.pairB.Lane)
		defA, _ := avgDuelistDefRating(teamA.Players, nil, dd.pairB.DefIndices, dd.pairB.Lane)
		netEdge := (attA - defB) - (attB - defA)
		// Add small key-duelist 1v1 weight so marquee stars stand out.
		if idxA >= 0 && idxB >= 0 {
			netEdge = netEdge*0.65 + (playerAttDuelRating(teamA.Players[idxA], dd.lane)-playerDefDuelRating(teamB.Players[idxB], dd.lane))*0.35
		}
		score := int(math.Round(clampFloat(netEdge, -20, 20)))
		edgeTeam := -1
		noteEn := "Dead even · tight battle all 90'"
		noteAr := "مواجهة متكافئة جداً على مدار الـ ٩٠ دقيقة"
		if score >= 3 {
			edgeTeam = 0
			noteEn = fmt.Sprintf("%s can torch %s in transition", pAName, pBName)
			noteAr = fmt.Sprintf("%s ممكن يعدّي من %s بالراحة", pAName, pBName)
		} else if score <= -3 {
			edgeTeam = 1
			noteEn = fmt.Sprintf("%s has the lock on %s", pBName, pAName)
			noteAr = fmt.Sprintf("%s قادر يقفل الشارع على %s", pBName, pAName)
		}
		duels = append(duels, ExpertDuel{
			LaneEn:    lEn,
			LaneAr:    lAr,
			PlayerA:   pAName,
			PosA:      pAPos,
			PlayerB:   pBName,
			PosB:      pBPos,
			EdgeTeam:  edgeTeam,
			EdgeScore: int(math.Abs(float64(score))),
			NoteEn:    noteEn,
			NoteAr:    noteAr,
		})
	}

	// Studio 1-line verdict in natural EN & modern Egyptian Masri.
	var verdictEn, verdictAr string
	switch {
	case winA-winB >= 14:
		verdictEn = fmt.Sprintf("%s are clear favorites (%d%%) · watch %s's legs late if the tempo stays high.", teamA.Name, winA, teamB.Name)
		verdictAr = fmt.Sprintf("%s كفته أتقل (%d%%) · لو الماتش سخن %s ممكن نَفَسهم يتقطع في الآخر.", teamA.Name, winA, teamB.Name)
	case winB-winA >= 14:
		verdictEn = fmt.Sprintf("%s are clear favorites (%d%%) · watch %s's legs late if the tempo stays high.", teamB.Name, winB, teamA.Name)
		verdictAr = fmt.Sprintf("%s كفته أتقل (%d%%) · لو الماتش سخن %s ممكن نَفَسهم يتقطع في الآخر.", teamB.Name, winB, teamA.Name)
	case fitA-fitB >= 10:
		verdictEn = fmt.Sprintf("Coin flip early, but %s (FIT %d vs %d) have the legs to steal it after 65'.", teamA.Name, fitA, fitB)
		verdictAr = fmt.Sprintf("الماتش مقفول في الأول، بس %s (لياقة %d ضد %d) يقدر يخطفه بعد الدقيقة ٦٥.", teamA.Name, fitA, fitB)
	case fitB-fitA >= 10:
		verdictEn = fmt.Sprintf("Coin flip early, but %s (FIT %d vs %d) have the legs to steal it after 65'.", teamB.Name, fitB, fitA)
		verdictAr = fmt.Sprintf("الماتش مقفول في الأول، بس %s (لياقة %d ضد %d) يقدر يخطفه بعد الدقيقة ٦٥.", teamB.Name, fitB, fitA)
	default:
		verdictEn = fmt.Sprintf("Razor-close clash · %d–%d projected, could flip on one 1v1 duel or late spark.", bestI, bestJ)
		verdictAr = fmt.Sprintf("قمة نار على صفيح ساخن · التوقع %d–%d، وحسمها في لقطة فردية أو آخر ١٠ دقايق.", bestI, bestJ)
	}

	var mgrNameEnA, mgrNameArA, mgrNameEnB, mgrNameArB string
	if m, ok := GetManagerByID(teamA.Manager); ok {
		mgrNameEnA, mgrNameArA = m.Name, m.NameAr
	}
	if m, ok := GetManagerByID(teamB.Manager); ok {
		mgrNameEnB, mgrNameArB = m.Name, m.NameAr
	}
	var stNameEnA, stNameArA, stNameEnB, stNameArB string
	if s, ok := GetStadiumByID(teamA.Stadium); ok {
		stNameEnA, stNameArA = s.Name, s.NameAr
	}
	if s, ok := GetStadiumByID(teamB.Stadium); ok {
		stNameEnB, stNameArB = s.Name, s.NameAr
	}

	return ExpertAnalysisResult{
		TeamAName:            teamA.Name,
		TeamBName:            teamB.Name,
		WinProbA:             winA,
		DrawProb:             drawP,
		WinProbB:             winB,
		ProjectedXGA:         math.Round(lamA*100) / 100,
		ProjectedXGB:         math.Round(lamB*100) / 100,
		ProjectedScoreA:      bestI,
		ProjectedScoreB:      bestJ,
		FitnessA:             fitA,
		FitnessB:             fitB,
		StaminaDrainLabelEnA: styleA.labelEn,
		StaminaDrainLabelArA: styleA.labelAr,
		StaminaDrainShortEnA: styleA.shortEn,
		StaminaDrainShortArA: styleA.shortAr,
		StaminaDrainLabelEnB: styleB.labelEn,
		StaminaDrainLabelArB: styleB.labelAr,
		StaminaDrainShortEnB: styleB.shortEn,
		StaminaDrainShortArB: styleB.shortAr,
		FormationA:           teamA.Formation,
		FormationB:           teamB.Formation,
		TacticA:              tacticA,
		TacticB:              tacticB,
		TacticLabelEnA:       tacticalLabelEn(tacticA),
		TacticLabelArA:       tacticalLabelAr(tacticA),
		TacticLabelEnB:       tacticalLabelEn(tacticB),
		TacticLabelArB:       tacticalLabelAr(tacticB),
		TacticEdgeTeam:       tacEdgeTeam,
		TacticEdgeEn:         tacEdgeEn,
		TacticEdgeAr:         tacEdgeAr,
		ManagerA:             teamA.Manager,
		ManagerB:             teamB.Manager,
		ManagerNameEnA:       mgrNameEnA,
		ManagerNameArA:       mgrNameArA,
		ManagerNameEnB:       mgrNameEnB,
		ManagerNameArB:       mgrNameArB,
		ManagerChemBonusA:    mgrChemA,
		ManagerChemBonusB:    mgrChemB,
		StadiumA:             teamA.Stadium,
		StadiumB:             teamB.Stadium,
		StadiumNameEnA:       stNameEnA,
		StadiumNameArA:       stNameArA,
		StadiumNameEnB:       stNameEnB,
		StadiumNameArB:       stNameArB,
		StadiumChemBonusA:    stChemA,
		StadiumChemBonusB:    stChemB,
		StyleFitA:            styleFitA,
		StyleFitB:            styleFitB,
		KeyDuels:             duels,
		CaptainA:             capA,
		CaptainB:             capB,
		VerdictEn:            verdictEn,
		VerdictAr:            verdictAr,
	}
}
