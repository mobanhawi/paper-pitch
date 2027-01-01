package main

import (
	"math"
	"math/rand/v2"
)

// 5 pitch zones & 3 horizontal lanes for the zone-to-zone player-duel Markov engine.
const (
	ZoneOwnBox     = 0
	ZoneBuildUp    = 1
	ZoneMidfield   = 2
	ZoneFinalThird = 3
	ZonePenaltyBox = 4

	LaneLeft   = 0
	LaneCenter = 1
	LaneRight  = 2
)

// styleStaminaProfile defines per-tactic stamina drain multipliers and pre-match Fitness offset.
type styleStaminaProfile struct {
	baseMult  float64
	lateMult  float64
	fitOffset int
	labelEn   string
	labelAr   string
	shortEn   string
	shortAr   string
}

func styleStaminaProfileFor(tactic string) styleStaminaProfile {
	switch normalizeTactic(tactic) {
	case TacticHighPress:
		return styleStaminaProfile{
			baseMult:  1.32,
			lateMult:  1.58,
			fitOffset: -14,
			labelEn:   "Extreme Drain",
			labelAr:   "استهلاك عالي جداً",
			shortEn:   "Extreme",
			shortAr:   "عالي جداً",
		}
	case TacticAllOutAttack:
		return styleStaminaProfile{
			baseMult:  1.18,
			lateMult:  1.30,
			fitOffset: -8,
			labelEn:   "Heavy Drain",
			labelAr:   "استهلاك عالي",
			shortEn:   "Heavy",
			shortAr:   "عالي",
		}
	case TacticCounter:
		return styleStaminaProfile{
			baseMult:  0.94,
			lateMult:  0.95,
			fitOffset: 4,
			labelEn:   "Light Drain",
			labelAr:   "استهلاك خفيف",
			shortEn:   "Light",
			shortAr:   "خفيف",
		}
	case TacticParkTheBus:
		return styleStaminaProfile{
			baseMult:  0.82,
			lateMult:  0.84,
			fitOffset: 10,
			labelEn:   "Ultra-Low Drain",
			labelAr:   "استهلاك خفيف جداً",
			shortEn:   "Ultra-Low",
			shortAr:   "خفيف جداً",
		}
	default:
		return styleStaminaProfile{
			baseMult:  1.00,
			lateMult:  1.00,
			fitOffset: 0,
			labelEn:   "Medium Drain",
			labelAr:   "استهلاك متوسط",
			shortEn:   "Med",
			shortAr:   "متوسط",
		}
	}
}

func laneNames(lane int) (en, ar string) {
	switch lane {
	case LaneLeft:
		return "Left Flank", "الجبهة الشمال"
	case LaneRight:
		return "Right Flank", "الجبهة اليمين"
	default:
		return "Central Spine", "العمق"
	}
}

func roleWorkrateFactor(pos string, role Role) float64 {
	if role == RoleGK {
		return 0.28
	}
	switch pos {
	case "LB", "RB", "LWB", "RWB":
		return 1.07
	case "CDM", "CM":
		return 1.05
	case "LW", "RW", "LM", "RM":
		return 1.03
	case "CAM", "AM":
		return 1.00
	case "ST", "CF", "SS":
		return 0.94
	case "CB":
		return 0.88
	default:
		if role == RoleMID {
			return 1.04
		}
		if role == RoleDEF {
			return 0.94
		}
		return 0.98
	}
}

// computePlayerBaseDrains returns each starter's per-phase base stamina drain before
// tactic/late/red-card/surge multipliers.
func computePlayerBaseDrains(team ResolvedTeam, prof teamTacticalProfile) []float64 {
	n := len(team.Players)
	drains := make([]float64, n)
	if n == 0 {
		return drains
	}
	pressWorkload := 1.0 + clampFloat((prof.pressing-76.0)/240.0, -0.04, 0.05)
	shortSquadFactor := 1.0 + math.Max(0, float64(11-n))*0.045
	for i, p := range team.Players {
		fit := p.PositionFit
		if fit <= 0 {
			fit = 1.0
		}
		staVal, _, _, _, _, _ := resolveExtendedStats(p)
		effPhy := effStat(p.PHY, fit)
		effSta := effStat(staVal, fit)
		endurance := 0.72*effSta + 0.28*effPhy
		phyDrain := clampFloat(1.38-(endurance-50.0)*0.0155, 0.66, 1.55)
		workrate := roleWorkrateFactor(p.AssignedPos, p.AssignedRole)
		oopTax := 1.0
		if fit < 0.92 {
			oopTax = 1.14
		}
		drains[i] = 0.98 * phyDrain * workrate * oopTax * pressWorkload * shortSquadFactor
	}
	return drains
}

// drainTeamPlayersForPhase updates every starter's stamina in-place (clamped 18..100)
// and returns the real mean stamina across outfield starters.
func drainTeamPlayersForPhase(
	stams []float64,
	baseDrains []float64,
	players []ResolvedPlayer,
	style styleStaminaProfile,
	minute int,
	redDrain, push float64,
	rng *rand.Rand,
) float64 {
	if len(stams) == 0 {
		return 100.0
	}
	styleMult := style.baseMult
	if minute >= 60 {
		styleMult = style.lateMult
	}
	phaseMult := styleMult * redDrain
	if push > 0 {
		phaseMult *= 1.32
	} else if push < 0 {
		phaseMult *= 0.84
	}
	// Shared phase tempo jitter + slight per-player variation so players diverge realistically.
	sharedJitter := 0.82 + rng.Float64()*0.38
	outSum := 0.0
	outCnt := 0
	allSum := 0.0
	for i := range stams {
		pJitter := 0.92 + rng.Float64()*0.16
		drop := baseDrains[i] * phaseMult * sharedJitter * pJitter
		v := clampFloat(stams[i]-drop, 18.0, 100.0)
		stams[i] = v
		allSum += v
		if players[i].AssignedRole != RoleGK {
			outSum += v
			outCnt++
		}
	}
	if outCnt > 0 {
		return outSum / float64(outCnt)
	}
	return allSum / float64(len(stams))
}

// computeSquadFitness calculates the deterministic pre-match Fitness score (0..100)
// factoring outfield STA/PHY, OOP tax, DEF_CHEM, and Style-of-Play offset.
func computeSquadFitness(team ResolvedTeam, tactic string) int {
	players := team.Players
	if len(players) == 0 {
		return 75
	}
	outEnduranceSum := 0.0
	outCnt := 0
	oopCnt := 0
	for _, p := range players {
		fit := p.PositionFit
		if fit <= 0 {
			fit = 1.0
		}
		if p.AssignedRole != RoleGK {
			staVal, _, _, _, _, _ := resolveExtendedStats(p)
			outEnduranceSum += 0.70*effStat(staVal, fit) + 0.30*effStat(p.PHY, fit)
			outCnt++
			if fit < 0.92 {
				oopCnt++
			}
		}
	}
	avgEndurance := 76.0
	if outCnt > 0 {
		avgEndurance = outEnduranceSum / float64(outCnt)
	}
	defChem := team.Ratings.DefChem
	if defChem == 0 {
		defChem = ComputeUnitChemistry(players).DefChem
	}
	style := styleStaminaProfileFor(tactic)
	oopPenalty := float64(oopCnt) * 2.2
	chemAdj := (float64(defChem) - 65.0) * 0.14
	base := 78.0 + (avgEndurance-76.0)*0.72 + chemAdj - oopPenalty + float64(style.fitOffset)
	return int(math.Round(clampFloat(base, 0, 100)))
}

// laneDuelPair identifies the primary attacking vs defending players for one pitch lane.
type laneDuelPair struct {
	Lane       int
	AttIndices []int
	DefIndices []int
	KeyAttIdx  int
	KeyDefIdx  int
}

// teamLaneMatchups holds the 3 lane battles for both attacking directions (A->B and B->A).
type teamLaneMatchups struct {
	A [3]laneDuelPair // A attacking Left/Center/Right vs B defending
	B [3]laneDuelPair // B attacking Left/Center/Right vs A defending
}

func classifyPlayerFlank(p ResolvedPlayer) int {
	switch p.AssignedPos {
	case "LW", "LM", "LB", "LWB", "LF":
		return LaneLeft
	case "RW", "RM", "RB", "RWB", "RF":
		return LaneRight
	case "GK":
		return LaneCenter
	}
	if p.X > 0 {
		if p.X < 28 {
			return LaneLeft
		}
		if p.X > 72 {
			return LaneRight
		}
	}
	return LaneCenter
}

func playerAttDuelRating(p ResolvedPlayer, lane int) float64 {
	fit := p.PositionFit
	if fit <= 0 {
		fit = 1.0
	}
	pac := effStat(p.PAC, fit)
	dri := effStat(p.DRI, fit)
	sho := effStat(p.SHO, fit)
	pas := effStat(p.PAS, fit)
	phy := effStat(p.PHY, fit)
	if lane == LaneCenter {
		return 0.34*sho + 0.28*dri + 0.22*pas + 0.16*phy
	}
	return 0.38*pac + 0.32*dri + 0.18*pas + 0.12*sho
}

func playerDefDuelRating(p ResolvedPlayer, lane int) float64 {
	fit := p.PositionFit
	if fit <= 0 {
		fit = 1.0
	}
	def := effStat(p.DEF, fit)
	pac := effStat(p.PAC, fit)
	phy := effStat(p.PHY, fit)
	if lane == LaneCenter {
		return 0.48*def + 0.34*phy + 0.18*pac
	}
	return 0.44*def + 0.38*pac + 0.18*phy
}

func pickBestLaneAtt(players []ResolvedPlayer, idxs []int, lane int) int {
	best := -1
	bestScore := -1.0
	for _, i := range idxs {
		p := players[i]
		roleBonus := 0.0
		if p.AssignedRole == RoleFWD {
			roleBonus = 18.0
		} else if p.AssignedRole == RoleMID {
			roleBonus = 10.0
		} else if p.AssignedRole == RoleGK {
			roleBonus = -40.0
		}
		sc := playerAttDuelRating(p, lane) + roleBonus
		if sc > bestScore {
			bestScore = sc
			best = i
		}
	}
	return best
}

func pickBestLaneDef(players []ResolvedPlayer, idxs []int, lane int) int {
	best := -1
	bestScore := -1.0
	for _, i := range idxs {
		p := players[i]
		roleBonus := 0.0
		if p.AssignedRole == RoleDEF {
			roleBonus = 18.0
		} else if p.AssignedRole == RoleMID {
			if p.AssignedPos == "CDM" {
				roleBonus = 14.0
			} else {
				roleBonus = 6.0
			}
		} else if p.AssignedRole == RoleGK {
			roleBonus = -30.0
		}
		sc := playerDefDuelRating(p, lane) + roleBonus
		if sc > bestScore {
			bestScore = sc
			best = i
		}
	}
	return best
}

func collectLaneSide(players []ResolvedPlayer) (att [3][]int, def [3][]int) {
	var allOutfield []int
	var allFWDMID []int
	var allDEFMID []int
	for i, p := range players {
		if p.AssignedRole == RoleGK {
			continue
		}
		allOutfield = append(allOutfield, i)
		lane := classifyPlayerFlank(p)
		if p.AssignedRole == RoleFWD {
			allFWDMID = append(allFWDMID, i)
			att[lane] = append(att[lane], i)
		} else if p.AssignedRole == RoleMID {
			allFWDMID = append(allFWDMID, i)
			allDEFMID = append(allDEFMID, i)
			att[lane] = append(att[lane], i)
			if p.AssignedPos == "CDM" || p.AssignedPos == "LM" || p.AssignedPos == "RM" || p.AssignedPos == "CM" {
				def[lane] = append(def[lane], i)
			}
		} else if p.AssignedRole == RoleDEF {
			allDEFMID = append(allDEFMID, i)
			def[lane] = append(def[lane], i)
			if p.AssignedPos == "LB" || p.AssignedPos == "RB" || p.AssignedPos == "LWB" || p.AssignedPos == "RWB" {
				att[lane] = append(att[lane], i)
			}
		}
	}

	// Ensure every lane has realistic fallback duelists even in narrow or 5v5 squads.
	for lane := 0; lane < 3; lane++ {
		if len(att[lane]) == 0 {
			if len(allFWDMID) > 0 {
				att[lane] = append(att[lane], allFWDMID...)
			} else if len(allOutfield) > 0 {
				att[lane] = append(att[lane], allOutfield...)
			} else if len(players) > 0 {
				att[lane] = []int{0}
			}
		}
		if len(def[lane]) == 0 {
			if len(allDEFMID) > 0 {
				def[lane] = append(def[lane], allDEFMID...)
			} else if len(allOutfield) > 0 {
				def[lane] = append(def[lane], allOutfield...)
			} else if len(players) > 0 {
				def[lane] = []int{0}
			}
		}
	}
	return att, def
}

// buildLaneMatchups pairs starters by (x, y) / AssignedPos into Left Flank
// (A left att vs B right def), Right Flank (A right att vs B left def),
// and Central Spine (ST/CAM/CM vs CB/CDM + GK).
func buildLaneMatchups(teamA, teamB ResolvedTeam) teamLaneMatchups {
	attA, defA := collectLaneSide(teamA.Players)
	attB, defB := collectLaneSide(teamB.Players)

	makePair := func(lane int, attTeam, defTeam ResolvedTeam, aIdxs, dIdxs []int) laneDuelPair {
		return laneDuelPair{
			Lane:       lane,
			AttIndices: aIdxs,
			DefIndices: dIdxs,
			KeyAttIdx:  pickBestLaneAtt(attTeam.Players, aIdxs, lane),
			KeyDefIdx:  pickBestLaneDef(defTeam.Players, dIdxs, lane),
		}
	}

	return teamLaneMatchups{
		A: [3]laneDuelPair{
			makePair(LaneLeft, teamA, teamB, attA[LaneLeft], defB[LaneRight]),
			makePair(LaneCenter, teamA, teamB, attA[LaneCenter], defB[LaneCenter]),
			makePair(LaneRight, teamA, teamB, attA[LaneRight], defB[LaneLeft]),
		},
		B: [3]laneDuelPair{
			makePair(LaneLeft, teamB, teamA, attB[LaneLeft], defA[LaneRight]),
			makePair(LaneCenter, teamB, teamA, attB[LaneCenter], defA[LaneCenter]),
			makePair(LaneRight, teamB, teamA, attB[LaneRight], defA[LaneLeft]),
		},
	}
}

// avgDuelistRating returns the stamina-scaled mean rating of a lane bucket (zero allocations).
func avgDuelistAttRating(players []ResolvedPlayer, stams []float64, idxs []int, lane int) (rating, avgStam float64) {
	if len(idxs) == 0 {
		return 70.0, 100.0
	}
	rSum, sSum := 0.0, 0.0
	for _, idx := range idxs {
		p := players[idx]
		st := 100.0
		if idx >= 0 && idx < len(stams) {
			st = stams[idx]
		}
		stamScale := 0.84 + 0.16*(st/100.0)
		rSum += playerAttDuelRating(p, lane) * stamScale
		sSum += st
	}
	nf := float64(len(idxs))
	return rSum / nf, sSum / nf
}

func avgDuelistDefRating(players []ResolvedPlayer, stams []float64, idxs []int, lane int) (rating, avgStam float64) {
	if len(idxs) == 0 {
		return 70.0, 100.0
	}
	rSum, sSum := 0.0, 0.0
	for _, idx := range idxs {
		p := players[idx]
		st := 100.0
		if idx >= 0 && idx < len(stams) {
			st = stams[idx]
		}
		stamScale := 0.82 + 0.18*(st/100.0)
		rSum += playerDefDuelRating(p, lane) * stamScale
		sSum += st
	}
	nf := float64(len(idxs))
	return rSum / nf, sSum / nf
}

// resolveMarkovZoneProgression runs the Build-Up -> Midfield -> Final Third -> Penalty Box
// zone duel chain and returns whether a shot opportunity was created, the lane duel edge,
// and the deepest zone reached.
func resolveMarkovZoneProgression(
	attackKind int,
	lane int,
	pair laneDuelPair,
	attTeam, defTeam ResolvedTeam,
	attStams, defStams []float64,
	baseEdge float64,
	shotCreateDelta float64,
	rng *rand.Rand,
) (createdShot bool, laneDelta float64, reachedZone int) {
	// Set pieces jump straight to Final Third / Penalty Box.
	if attackKind == 3 {
		reachedZone = ZonePenaltyBox
		prob := clampFloat(0.66*sigmoid(baseEdge/18.0)+0.22+shotCreateDelta, 0.18, 0.88)
		return rng.Float64() <= prob, 0, reachedZone
	}

	attLaneR, _ := avgDuelistAttRating(attTeam.Players, attStams, pair.AttIndices, lane)
	defLaneR, _ := avgDuelistDefRating(defTeam.Players, defStams, pair.DefIndices, lane)
	// Keep lane duel impact realistic (~±4–6 rating points swing on edge) so overall Elo stays dominant.
	laneDelta = clampFloat((attLaneR-defLaneR)*0.24, -6.5, 6.5)

	// Zone 1: Build-Up -> Midfield (Counter transitions skip straight from Midfield)
	if attackKind != 1 {
		reachedZone = ZoneBuildUp
		pBuildToMid := clampFloat(0.86+sigmoid((baseEdge+laneDelta*0.4)/26.0)*0.11, 0.72, 0.96)
		if rng.Float64() > pBuildToMid {
			return false, laneDelta, reachedZone
		}
	}

	// Zone 2: Midfield -> Final Third (Lane entry battle)
	reachedZone = ZoneMidfield
	pMidToFinal := clampFloat(0.76+sigmoid((baseEdge+laneDelta*0.7)/22.0)*0.18+shotCreateDelta*0.4, 0.56, 0.95)
	if rng.Float64() > pMidToFinal {
		return false, laneDelta, reachedZone
	}

	// Zone 3: Final Third -> Penalty Box (1v1 breakthrough scaled by personal stamina)
	reachedZone = ZoneFinalThird
	pFinalToBox := clampFloat(0.74*sigmoid((baseEdge+laneDelta)/18.0)+0.27+shotCreateDelta*0.8, 0.24, 0.94)
	if rng.Float64() > pFinalToBox {
		return false, laneDelta, reachedZone
	}

	return true, laneDelta, ZonePenaltyBox
}
