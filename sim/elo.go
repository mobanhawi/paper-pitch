package main

import (
	"fmt"
	"math"
	"math/rand/v2"
	"sort"
	"strings"
)

// Fixed, non-tunable football entropy baseline odds.
const (
	probRedCardPerMatch = 0.065 // ~6.5% per match
	probPenaltyPerMatch = 0.190 // ~19% per match
	probInjuryPerMatch  = 0.095 // ~9.5% per match
	probGKSwingPerMatch = 0.080 // ~8% per match
)

// simRNGStreams partitions one match/series seed into independent Split-PCG sub-streams
// so tuning events or injuries never shifts unrelated match rolls.
type simRNGStreams struct {
	match    *rand.Rand
	events   *rand.Rand
	injuries *rand.Rand
}

func splitMix64(x uint64) uint64 {
	x += 0x9e3779b97f4a7c15
	x = (x ^ (x >> 30)) * 0xbf58476d1ce4e5b9
	x = (x ^ (x >> 27)) * 0x94d049bb133111eb
	return x ^ (x >> 31)
}

func newSimRNGStreams(seed int64) simRNGStreams {
	var base uint64
	if seed != 0 {
		base = uint64(seed)
	} else {
		base = rand.Uint64()
	}
	m1, m2 := splitMix64(base^0x1111111111111111), splitMix64(base^0x2222222222222222)
	e1, e2 := splitMix64(base^0x3333333333333333), splitMix64(base^0x4444444444444444)
	i1, i2 := splitMix64(base^0x5555555555555555), splitMix64(base^0x6666666666666666)
	return simRNGStreams{
		match:    rand.New(rand.NewPCG(m1, m2)),
		events:   rand.New(rand.NewPCG(e1, e2)),
		injuries: rand.New(rand.NewPCG(i1, i2)),
	}
}

// OVRToElo maps a 1..99 overall rating onto a World Football Elo scale.
func OVRToElo(ovr int) float64 {
	return math.Round(1000.0 + float64(ovr-50)*20.0)
}

// PositionFitMultiplier returns how well a player performs when deployed out of their natural role.
// Outfield out-of-position carries a soft penalty (-15% adjacent line, -25% opposite outfield line).
func PositionFitMultiplier(naturalRole, assignedRole Role, naturalPos, assignedPos string) float64 {
	if naturalRole == assignedRole {
		if strings.EqualFold(naturalPos, assignedPos) {
			return 1.0
		}
		return 0.96 // Same line, slightly different flank/sub-role
	}
	// Goalkeeper swap is severe
	if naturalRole == RoleGK || assignedRole == RoleGK {
		return 0.45
	}
	// Striker/Winger forced into CDM defensive anchor role suffers heavy structural mismatch
	if naturalRole == RoleFWD && strings.EqualFold(assignedPos, "CDM") {
		return 0.68
	}
	// Adjacent lines (DEF<->MID, MID<->FWD): -15% soft penalty
	if (naturalRole == RoleDEF && assignedRole == RoleMID) ||
		(naturalRole == RoleMID && assignedRole == RoleDEF) ||
		(naturalRole == RoleMID && assignedRole == RoleFWD) ||
		(naturalRole == RoleFWD && assignedRole == RoleMID) {
		return 0.85
	}
	// Opposite ends of outfield (DEF<->FWD): -25% soft penalty
	return 0.75
}

// EffectivePlayerElo applies the position-fit adjustment around a replacement baseline (800).
func EffectivePlayerElo(baseElo, fit float64) float64 {
	eff := 800.0 + (baseElo-800.0)*fit
	return math.Round(eff)
}

// ResolveTeams matches players against the catalog and calculates Team/Line Elos & ATT/DEF Chemistry.
func ResolveTeams(scan ScanPayload, catalog []CatalogPlayer) MatchupPayload {
	defaultColors := []string{"#1246a0", "#d43232"}
	defaultNames := []string{"Blue Squad", "Red Squad"}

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
				era := cp.Era
				if sp.Era != "" {
					era = sp.Era
				}
				rp = ResolvedPlayer{
					ID:             fmt.Sprintf("%s-t%d-%d", cp.ID, tIdx, pIdx),
					RawName:        sp.RawName,
					Name:           cp.Name,
					Club:           cp.Club,
					Nation:         cp.Nation,
					Era:            era,
					AssignedPos:    assignedPos,
					AssignedRole:   assignedRole,
					NaturalPos:     cp.PrimaryPos,
					NaturalRole:    cp.Role,
					X:              clampCoord(sp.X),
					Y:              clampCoord(sp.Y),
					OVR:            cp.OVR,
					PAC:            cp.PAC,
					SHO:            cp.SHO,
					PAS:            cp.PAS,
					DRI:            cp.DRI,
					DEF:            cp.DEF,
					PHY:            cp.PHY,
					GK:             cp.GK,
					STA:            cp.STA,
					CMP:            cp.CMP,
					SET:            cp.SET,
					AER:            cp.AER,
					VIS:            cp.VIS,
					WRK:            cp.WRK,
					PreferredStyle: normalizeStyleValue(cp.PreferredStyle),
					BaseElo:        baseElo,
					PositionFit:    fit,
					EffectiveElo:   EffectivePlayerElo(baseElo, fit),
					IsCustom:       false,
					IsCaptain:      sp.IsCaptain,
					MatchScore:     conf,
					WikiTitle:      cp.WikiTitle,
					ImageURL:       cp.ImageURL,
				}
				if rp.PreferredStyle == "" {
					rp.PreferredStyle = inferPreferredStyleFromStats(rp)
				}
			} else {
				rp = buildCustomPlayer(sp.RawName, assignedPos, assignedRole, pIdx)
				rp.ID = fmt.Sprintf("%s-t%d", rp.ID, tIdx)
				rp.X = clampCoord(sp.X)
				rp.Y = clampCoord(sp.Y)
				rp.Era = sp.Era
				rp.IsCaptain = sp.IsCaptain
				rp.PreferredStyle = inferPreferredStyleFromStats(rp)
			}
			resolvedPlayers = append(resolvedPlayers, rp)
		}

		rt := ResolvedTeam{
			Name:      name,
			Color:     color,
			Formation: DetectFormation(resolvedPlayers),
			Tactic:    normalizeTactic(st.Tactic),
			Manager:   normalizeManagerID(st.Manager),
			Stadium:   normalizeStadiumID(st.Stadium),
			Players:   resolvedPlayers,
		}
		applyTeamRatingsAndChem(&rt)
		teams = append(teams, rt)
	}

	if len(teams) >= 2 {
		ea := EloExpectedScore(teams[0].Ratings.Overall, teams[1].Ratings.Overall)
		teams[0].Ratings.WinProb = math.Round(ea*1000) / 1000
		teams[1].Ratings.WinProb = math.Round((1.0-ea)*1000) / 1000
	}

	return MatchupPayload{Teams: teams}
}

func applyTeamRatingsAndChem(rt *ResolvedTeam) {
	rt.Formation = DetectFormation(rt.Players)
	for i := range rt.Players {
		rt.Players[i].PreferredStyle = normalizeStyleValue(rt.Players[i].PreferredStyle)
		if rt.Players[i].PreferredStyle == "" {
			rt.Players[i].PreferredStyle = inferPreferredStyleFromStats(rt.Players[i])
		}
	}
	rt.Ratings = ComputeTeamLineElos(rt.Players)
	chem := ComputeUnitChemistry(rt.Players)
	rt.Ratings.Chemistry = chem.Total
	rt.Ratings.AttChem = chem.AttChem
	rt.Ratings.DefChem = chem.DefChem
	rt.Ratings.ChemPosition = chem.PosPts
	rt.Ratings.ChemCountry = chem.CountryPts
	rt.Ratings.ChemClub = chem.ClubPts
	rt.Ratings.GoldenGenEra = chem.GoldenGenEra
	rt.Ratings.GoldenGenBonus = chem.GoldenGenBonus
	rt.ChemLinks = chem.Links
	for i := range rt.Players {
		if i < len(chem.PlayerScores) {
			rt.Players[i].ChemScore = chem.PlayerScores[i]
		}
		if i < len(chem.PlayerPips) {
			rt.Players[i].ChemPips = chem.PlayerPips[i]
		}
	}
	rt.Tactic = normalizeTactic(rt.Tactic)
	rt.Manager = normalizeManagerID(rt.Manager)
	rt.Stadium = normalizeStadiumID(rt.Stadium)
	rt.InferredTactic = inferTeamTactic(*rt)
	effTactic := resolveEffectiveTactic(*rt)
	mgrChem, _, _, _ := computeManagerBonus(*rt, effTactic)
	stChem, _ := computeStadiumBonus(*rt)
	rt.Ratings.ManagerChemBonus = mgrChem
	rt.Ratings.StadiumChemBonus = stChem
	totalBonus := mgrChem + stChem
	if totalBonus > 0 {
		rt.Ratings.Chemistry = int(clampFloat(float64(rt.Ratings.Chemistry+totalBonus), 0, 100))
		rt.Ratings.AttChem = int(clampFloat(float64(rt.Ratings.AttChem+totalBonus), 0, 100))
		rt.Ratings.DefChem = int(clampFloat(float64(rt.Ratings.DefChem+totalBonus), 0, 100))
	}
	styleFit, _, _ := computeTeamStyleFit(*rt, effTactic)
	rt.Ratings.StyleFit = styleFit
}

func normalizeNationKey(nation string) string {
	s := strings.ToLower(strings.TrimSpace(nation))
	if s == "" || s == "custom" || s == "unknown" || s == "world" || s == "legends" {
		return ""
	}
	return s
}

func normalizeClubKey(club, nation string) string {
	s := strings.ToLower(strings.TrimSpace(club))
	if s == "" || s == "custom" || s == "unknown" || s == "world football" || s == "legends" || s == "free agent" {
		return ""
	}
	s = strings.TrimSuffix(s, " (legend)")
	s = strings.TrimSuffix(s, " (legends)")
	s = strings.TrimSuffix(s, " legends")
	s = strings.TrimSuffix(s, " legend")
	s = strings.TrimSpace(s)
	if s == "" || s == "world" {
		return ""
	}
	nKey := normalizeNationKey(nation)
	if nKey != "" && s == nKey {
		return ""
	}
	return s
}

func normalizeEraKey(era string) string {
	s := strings.ToLower(strings.TrimSpace(era))
	if s == "" || s == "unknown" {
		return ""
	}
	return s
}

// UnitChemistryBreakdown holds overall and Attack/Defense split chemistry (0..100).
type UnitChemistryBreakdown struct {
	Total          int
	AttChem        int
	DefChem        int
	PosPts         int
	CountryPts     int
	ClubPts        int
	GoldenGenEra   string
	GoldenGenBonus bool
	Links          []ChemistryLink
	PlayerScores   []int
	PlayerPips     []int
}

func isAttackUnitPlayer(p ResolvedPlayer) bool {
	if p.AssignedRole == RoleFWD {
		return true
	}
	if p.AssignedRole == RoleMID {
		return p.AssignedPos == "CAM" || p.AssignedPos == "CM" || p.AssignedPos == "LM" || p.AssignedPos == "RM" || p.AssignedPos == "AM"
	}
	return false
}

func isDefenseUnitPlayer(p ResolvedPlayer) bool {
	if p.AssignedRole == RoleGK || p.AssignedRole == RoleDEF {
		return true
	}
	if p.AssignedRole == RoleMID {
		return p.AssignedPos == "CDM" || p.AssignedPos == "CM" || p.AssignedPos == "DM"
	}
	return false
}

func areAdjacentOnPitch(a, b ResolvedPlayer) bool {
	// If coordinates were placed on the pitch, strictly check spatial proximity
	// so far-flung players (e.g. GK-to-ST or LB-to-RB) do not link across the half.
	if (a.X > 0 || a.Y > 0) && (b.X > 0 || b.Y > 0) {
		return math.Hypot(a.X-b.X, a.Y-b.Y) <= 32.0
	}
	// Fallback / tactical adjacency: same line or adjacent tactical lines
	lineRank := func(r Role) int {
		switch r {
		case RoleGK:
			return 0
		case RoleDEF:
			return 1
		case RoleMID:
			return 2
		default:
			return 3
		}
	}
	diff := lineRank(a.AssignedRole) - lineRank(b.AssignedRole)
	if diff < 0 {
		diff = -diff
	}
	return diff <= 1
}

// ComputeUnitChemistry computes overall Chemistry plus ATT_CHEM (frontline + creative mids)
// and DEF_CHEM (backline + pivots + GK) from adjacent pitch links:
//
//	Club/NT: +3, Country: +2, Era: +1, plus +5 Golden Generation bonus if >= 8 starters share an era.
func ComputeUnitChemistry(players []ResolvedPlayer) UnitChemistryBreakdown {
	n := len(players)
	if n == 0 {
		return UnitChemistryBreakdown{}
	}

	nationKeys := make([]string, n)
	clubKeys := make([]string, n)
	eraKeys := make([]string, n)
	nationCount := make(map[string]int, n)
	clubCount := make(map[string]int, n)
	eraCount := make(map[string]int, n)
	fitSum := 0.0

	for i, p := range players {
		fit := p.PositionFit
		if fit <= 0 {
			fit = PositionFitMultiplier(p.NaturalRole, p.AssignedRole, p.NaturalPos, p.AssignedPos)
		}
		fitSum += fit

		nk := normalizeNationKey(p.Nation)
		ck := normalizeClubKey(p.Club, p.Nation)
		ek := normalizeEraKey(p.Era)
		nationKeys[i] = nk
		clubKeys[i] = ck
		eraKeys[i] = ek
		if nk != "" {
			nationCount[nk]++
		}
		if ck != "" {
			clubCount[ck]++
		}
		if ek != "" {
			eraCount[ek]++
		}
	}

	// Detect Golden Generation bonus (>= 8 starters sharing a non-empty era)
	goldenEra := ""
	goldenBonus := 0
	for era, cnt := range eraCount {
		if cnt >= 8 {
			if goldenEra == "" || era < goldenEra {
				goldenEra = era
				goldenBonus = 5
			}
		}
	}

	// 1. Overall Position / Country / Club breakdown (0..100) · Club and Nationality strictly symmetric
	avgFit := fitSum / float64(n)
	posFloat := clampFloat(((avgFit-0.50)/0.50)*44.0, 0, 44)

	countryCreditSum := 0.0
	clubCreditSum := 0.0
	for i := 0; i < n; i++ {
		if nk := nationKeys[i]; nk != "" {
			mates := nationCount[nk] - 1
			switch {
			case mates >= 3:
				countryCreditSum += 1.0
			case mates == 2:
				countryCreditSum += 0.90
			case mates == 1:
				countryCreditSum += 0.70
			}
		}
		if ck := clubKeys[i]; ck != "" {
			mates := clubCount[ck] - 1
			switch {
			case mates >= 3:
				clubCreditSum += 1.0
			case mates == 2:
				clubCreditSum += 0.90
			case mates == 1:
				clubCreditSum += 0.70
			}
		}
	}
	countryFloat := clampFloat((countryCreditSum/float64(n))*28.0, 0, 28)
	clubFloat := clampFloat((clubCreditSum/float64(n))*28.0, 0, 28)

	posPts := int(math.Round(posFloat))
	countryPts := int(math.Round(countryFloat))
	clubPts := int(math.Round(clubFloat))

	// 2. Unit-level adjacent link scoring for ATT_CHEM and DEF_CHEM
	// Equal single match: Club +3 OR Nation +3; stronger when BOTH match: +7 (+1 Era = +8)
	pairWeight := func(i, j int) int {
		w := 0
		sameClub := clubKeys[i] != "" && clubKeys[i] == clubKeys[j]
		sameNation := nationKeys[i] != "" && nationKeys[i] == nationKeys[j]
		sameEra := eraKeys[i] != "" && eraKeys[i] == eraKeys[j]
		switch {
		case sameClub && sameNation:
			w += 7
		case sameClub:
			w += 3
		case sameNation:
			w += 3
		}
		if sameEra {
			w += 1
		}
		return w
	}

	// Per-player adjacent points, ChemScore (0..100), and ChemPips (0..3)
	playerAdjPts := make([]int, n)
	playerScores := make([]int, n)
	playerPips := make([]int, n)
	for i := 0; i < n; i++ {
		pts := 0
		for j := 0; j < n; j++ {
			if i == j {
				continue
			}
			if !areAdjacentOnPitch(players[i], players[j]) {
				continue
			}
			if w := pairWeight(i, j); w > 0 {
				pts += w
			}
		}
		playerAdjPts[i] = pts

		fit := players[i].PositionFit
		if fit <= 0 {
			fit = PositionFitMultiplier(players[i].NaturalRole, players[i].AssignedRole, players[i].NaturalPos, players[i].AssignedPos)
		}
		posScore := clampFloat(((fit-0.45)/0.55)*44.0, 0, 44)
		linkScore := clampFloat(float64(pts)/20.0, 0, 1.0) * 56.0
		playerScores[i] = int(math.Round(clampFloat(posScore+linkScore+float64(goldenBonus), 0, 100)))

		switch {
		case fit < 0.85 || pts == 0:
			// Red: isolated (0 adjacent links) or severe OOP (<0.85 fit)
			playerPips[i] = 0
		case fit >= 0.96 && pts >= 10:
			// Gold: natural position + >=10 adjacent link points (rewards triangles or club+nation+era pairs)
			playerPips[i] = 3
		case fit >= 0.96 && pts >= 4:
			// Emerald: natural position + 4-9 adjacent link points
			playerPips[i] = 2
		case fit >= 0.85 && pts >= 10:
			// Emerald: mild OOP with strong links capped below gold
			playerPips[i] = 2
		default:
			// Amber: 1-3 adjacent points or mild OOP
			playerPips[i] = 1
		}
	}

	computeUnitScore := func(indices []int) int {
		if len(indices) == 0 {
			return int(clampFloat(posFloat+float64(goldenBonus), 0, 100))
		}
		unitFitSum := 0.0
		for _, idx := range indices {
			fit := players[idx].PositionFit
			if fit <= 0 {
				fit = PositionFitMultiplier(players[idx].NaturalRole, players[idx].AssignedRole, players[idx].NaturalPos, players[idx].AssignedPos)
			}
			unitFitSum += fit
		}
		unitPosBase := clampFloat(((unitFitSum/float64(len(indices))-0.50)/0.50)*44.0, 0, 44)

		// Per-player adjacent link credit (saturating at 20 pts for balanced +3/+3/+7 chemistry)
		linkCreditSum := 0.0
		for _, i := range indices {
			linkCreditSum += clampFloat(float64(playerAdjPts[i])/20.0, 0, 1.0)
		}
		unitLinkPts := (linkCreditSum / float64(len(indices))) * 56.0
		score := int(math.Round(unitPosBase+unitLinkPts)) + goldenBonus
		if score > 100 {
			score = 100
		}
		if score < 0 {
			score = 0
		}
		return score
	}

	attIdx := make([]int, 0, n)
	defIdx := make([]int, 0, n)
	for i, p := range players {
		if isAttackUnitPlayer(p) {
			attIdx = append(attIdx, i)
		}
		if isDefenseUnitPlayer(p) {
			defIdx = append(defIdx, i)
		}
	}
	attChem := computeUnitScore(attIdx)
	defChem := computeUnitScore(defIdx)

	total := posPts + countryPts + clubPts + goldenBonus
	if total > 100 {
		total = 100
	}

	classifyLinkUnit := func(a, b ResolvedPlayer) string {
		aAtt := isAttackUnitPlayer(a)
		bAtt := isAttackUnitPlayer(b)
		aDef := isDefenseUnitPlayer(a)
		bDef := isDefenseUnitPlayer(b)
		if aAtt && bAtt && !(aDef && bDef) {
			return "att"
		}
		if aDef && bDef && !(aAtt && bAtt) {
			return "def"
		}
		if a.AssignedRole == RoleFWD || b.AssignedRole == RoleFWD {
			return "att"
		}
		if a.AssignedRole == RoleGK || b.AssignedRole == RoleGK {
			return "def"
		}
		return "mid"
	}

	// 3. Build clean visual Chemistry Links (up to 14 closest/strongest pairs; era-only links require adjacency)
	type candLink struct {
		link ChemistryLink
		prio int
		adj  bool
		dist float64
	}
	cands := make([]candLink, 0, n*2)
	for i := 0; i < n; i++ {
		for j := i + 1; j < n; j++ {
			w := pairWeight(i, j)
			if w == 0 {
				continue
			}
			adj := areAdjacentOnPitch(players[i], players[j])
			sameClub := clubKeys[i] != "" && clubKeys[i] == clubKeys[j]
			sameNation := nationKeys[i] != "" && nationKeys[i] == nationKeys[j]
			if !sameClub && !sameNation && !adj {
				// Avoid cross-pitch era-only spaghetti beams
				continue
			}
			dx := players[i].X - players[j].X
			dy := players[i].Y - players[j].Y
			dist := math.Hypot(dx, dy)
			var kind, label string
			var prio int
			switch {
			case sameClub && sameNation:
				kind = "perfect"
				label = fmt.Sprintf("%s + %s", strings.TrimSuffix(players[i].Club, " Legends"), players[i].Nation)
				prio = 4
			case sameClub:
				kind = "club"
				label = strings.TrimSuffix(players[i].Club, " Legends")
				prio = 3
			case sameNation:
				kind = "country"
				label = players[i].Nation
				prio = 3
			default:
				kind = "era"
				label = strings.ToUpper(players[i].Era)
				prio = 1
			}
			unit := classifyLinkUnit(players[i], players[j])
			cands = append(cands, candLink{
				link: ChemistryLink{FromIndex: i, ToIndex: j, Kind: kind, Label: label, Weight: w, Unit: unit},
				prio: prio,
				adj:  adj,
				dist: dist,
			})
		}
	}
	sort.Slice(cands, func(a, b int) bool {
		if cands[a].prio != cands[b].prio {
			return cands[a].prio > cands[b].prio
		}
		if cands[a].adj != cands[b].adj {
			return cands[a].adj
		}
		if cands[a].link.Weight != cands[b].link.Weight {
			return cands[a].link.Weight > cands[b].link.Weight
		}
		if cands[a].dist != cands[b].dist {
			return cands[a].dist < cands[b].dist
		}
		if cands[a].link.FromIndex != cands[b].link.FromIndex {
			return cands[a].link.FromIndex < cands[b].link.FromIndex
		}
		return cands[a].link.ToIndex < cands[b].link.ToIndex
	})

	deg := make([]int, n)
	links := make([]ChemistryLink, 0, 14)
	for _, c := range cands {
		if len(links) >= 14 {
			break
		}
		if deg[c.link.FromIndex] >= 2 && deg[c.link.ToIndex] >= 2 {
			continue
		}
		links = append(links, c.link)
		deg[c.link.FromIndex]++
		deg[c.link.ToIndex]++
	}

	return UnitChemistryBreakdown{
		Total:          total,
		AttChem:        attChem,
		DefChem:        defChem,
		PosPts:         posPts,
		CountryPts:     countryPts,
		ClubPts:        clubPts,
		GoldenGenEra:   goldenEra,
		GoldenGenBonus: goldenBonus > 0,
		Links:          links,
		PlayerScores:   playerScores,
		PlayerPips:     playerPips,
	}
}

// ComputeTeamChemistry keeps backward compatibility with callers expecting the 5-value signature.
func ComputeTeamChemistry(players []ResolvedPlayer) (total, posPts, countryPts, clubPts int, links []ChemistryLink) {
	b := ComputeUnitChemistry(players)
	return b.Total, b.PosPts, b.CountryPts, b.ClubPts, b.Links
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

func clampFloat(v, lo, hi float64) float64 {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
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

// RecalculateMatchup updates position fits, effective Elos, formations, ATT/DEF chemistry, and line Elos.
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
			if m.Teams[ti].CaptainID != "" && p.ID == m.Teams[ti].CaptainID {
				p.IsCaptain = true
			}
			p.BaseElo = OVRToElo(p.OVR)
			p.PositionFit = PositionFitMultiplier(p.NaturalRole, p.AssignedRole, p.NaturalPos, p.AssignedPos)
			p.EffectiveElo = EffectivePlayerElo(p.BaseElo, p.PositionFit)
		}
		applyTeamRatingsAndChem(&m.Teams[ti])
	}
	if len(m.Teams) >= 2 {
		ea := EloExpectedScore(m.Teams[0].Ratings.Overall, m.Teams[1].Ratings.Overall)
		m.Teams[0].Ratings.WinProb = math.Round(ea*1000) / 1000
		m.Teams[1].Ratings.WinProb = math.Round((1.0-ea)*1000) / 1000
	}
	return m
}

// ComputeTeamLineElos computes Attack, Midfield, Defense, Goalkeeper, and Overall Team Elo.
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
			gkSkillElo := OVRToElo(p.GK)
			if p.NaturalRole == RoleGK {
				gkSum += 0.55*p.EffectiveElo + 0.45*gkSkillElo
			} else {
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

	var keeperElo float64
	if gkCnt > 0 {
		keeperElo = gkSum / float64(gkCnt)
	} else {
		keeperElo = math.Max(900, avgAll-340)
	}

	var defElo float64
	if defCnt > 0 {
		defElo = defSum / float64(defCnt)
		if defCnt == 1 {
			defElo -= 140
		} else if defCnt == 2 && len(players) >= 9 {
			defElo -= 85
		} else if defCnt >= 5 {
			defElo += 35
		}
	} else {
		defElo = math.Max(900, avgAll-290)
	}

	var midElo float64
	if midCnt > 0 {
		midElo = midSum / float64(midCnt)
		if midCnt == 1 && len(players) >= 9 {
			midElo -= 85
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
			attElo += math.Min(90, float64(fwdCnt-3)*30)
		}
	} else {
		attElo = math.Max(950, midElo-170)
	}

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

func pickWeightedIndex(rng *rand.Rand, weights []float64) int {
	if len(weights) == 0 {
		return -1
	}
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

// normalizeTactic canonicalizes user/API tactic inputs to one of the supported stances.
func normalizeTactic(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "", TacticAuto:
		return TacticAuto
	case TacticBalanced:
		return TacticBalanced
	case TacticParkTheBus, "bus", "park":
		return TacticParkTheBus
	case TacticCounter, "counter":
		return TacticCounter
	case TacticHighPress, "press", "gegenpress":
		return TacticHighPress
	case TacticAllOutAttack, "all_out", "attack":
		return TacticAllOutAttack
	default:
		return TacticAuto
	}
}

// normalizeStyleValue returns a canonical non-auto style string or "" if invalid.
func normalizeStyleValue(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case TacticBalanced:
		return TacticBalanced
	case TacticParkTheBus, "bus", "park":
		return TacticParkTheBus
	case TacticCounter, "counter":
		return TacticCounter
	case TacticHighPress, "press", "gegenpress":
		return TacticHighPress
	case TacticAllOutAttack, "all_out", "attack":
		return TacticAllOutAttack
	default:
		return ""
	}
}

// inferPreferredStyleFromStats provides a deterministic fallback when a player omits preferredStyle.
func inferPreferredStyleFromStats(p ResolvedPlayer) string {
	if s := normalizeStyleValue(p.PreferredStyle); s != "" {
		return s
	}
	if p.NaturalRole == RoleGK || p.AssignedRole == RoleGK {
		if p.PAS >= 80 && p.PAC >= 55 {
			return TacticHighPress
		}
		if p.PAS >= 72 {
			return TacticBalanced
		}
		return TacticParkTheBus
	}
	if p.NaturalRole == RoleDEF || p.AssignedRole == RoleDEF {
		pos := strings.ToUpper(p.NaturalPos)
		if pos == "LB" || pos == "RB" || pos == "LWB" || pos == "RWB" {
			if p.PAC >= 84 {
				return TacticCounter
			}
			return TacticBalanced
		}
		if p.DEF >= 84 && p.PAS < 74 {
			return TacticParkTheBus
		}
		return TacticBalanced
	}
	if p.NaturalRole == RoleMID || p.AssignedRole == RoleMID {
		if p.SHO >= 84 && p.DRI >= 85 && p.DEF < 60 {
			return TacticAllOutAttack
		}
		if p.DEF >= 82 && p.PHY >= 83 && p.PAS < 78 {
			return TacticParkTheBus
		}
		if p.PAS >= 84 && p.DEF >= 72 {
			return TacticHighPress
		}
		return TacticBalanced
	}
	if p.PAC >= 86 && p.PAC >= p.SHO+3 {
		return TacticCounter
	}
	if p.SHO >= 86 && p.PAS < 78 {
		return TacticAllOutAttack
	}
	return TacticBalanced
}

// styleCompatScore scores how naturally a player's preferredStyle fits an active team tactic.
func styleCompatScore(playerStyle, activeTactic string) (compat float64, duelEdge float64, drainMult float64) {
	ps := normalizeStyleValue(playerStyle)
	at := normalizeStyleValue(activeTactic)
	if ps == "" || at == "" {
		return 0.55, 0.0, 1.0
	}
	if ps == at {
		return 1.0, 1.6, 0.94
	}
	// Balanced adapts calmly anywhere; compatible attacking/defensive pairs get partial fit.
	if ps == TacticBalanced || at == TacticBalanced ||
		(ps == TacticHighPress && at == TacticAllOutAttack) ||
		(ps == TacticAllOutAttack && at == TacticHighPress) ||
		(ps == TacticParkTheBus && at == TacticCounter) ||
		(ps == TacticCounter && at == TacticParkTheBus) {
		return 0.55, 0.3, 1.0
	}
	// Opposite clashes (bus vs attacking/pressing lines) feel awkward and drain slightly more.
	if (ps == TacticParkTheBus && (at == TacticAllOutAttack || at == TacticHighPress)) ||
		(at == TacticParkTheBus && (ps == TacticAllOutAttack || ps == TacticHighPress)) {
		return 0.15, -1.0, 1.05
	}
	return 0.40, -0.3, 1.02
}

// computeTeamStyleFit computes squad-wide style compatibility (0..100), exact matches count,
// and per-player duel edge bonuses.
func computeTeamStyleFit(team ResolvedTeam, activeTactic string) (fitPct int, exactMatches int, playerEdge []float64) {
	n := len(team.Players)
	if n == 0 {
		return 55, 0, nil
	}
	playerEdge = make([]float64, n)
	sum := 0.0
	for i, p := range team.Players {
		ps := p.PreferredStyle
		if ps == "" {
			ps = inferPreferredStyleFromStats(p)
		}
		compat, edge, _ := styleCompatScore(ps, activeTactic)
		if ps == normalizeStyleValue(activeTactic) {
			exactMatches++
		}
		sum += compat
		playerEdge[i] = edge
	}
	fitPct = int(math.Round(clampFloat((sum/float64(n))*100.0, 0, 100)))
	return fitPct, exactMatches, playerEdge
}

func computeTeamStyleDrainMult(team ResolvedTeam, activeTactic string) float64 {
	n := len(team.Players)
	if n == 0 {
		return 1.0
	}
	drainSum := 0.0
	for _, p := range team.Players {
		ps := p.PreferredStyle
		if ps == "" {
			ps = inferPreferredStyleFromStats(p)
		}
		_, _, dm := styleCompatScore(ps, activeTactic)
		drainSum += dm
	}
	return clampFloat(drainSum/float64(n), 0.92, 1.08)
}

// inferTeamTactic infers a squad's natural playstyle directly from weighted player preferredStyle
// votes combined with squad attributes and formation shape.
func inferTeamTactic(team ResolvedTeam) string {
	if len(team.Players) == 0 {
		return TacticBalanced
	}

	scores := map[string]float64{
		TacticBalanced:     0.6,
		TacticParkTheBus:   0.0,
		TacticCounter:      0.0,
		TacticHighPress:    0.0,
		TacticAllOutAttack: 0.0,
	}

	var defCnt, midCnt, fwdCnt int
	var fwdPacSum, midPasSum float64
	for _, p := range team.Players {
		fit := p.PositionFit
		if fit <= 0 {
			fit = 1.0
		}
		w := clampFloat(float64(p.OVR)/85.0, 0.70, 1.25) * fit
		ps := normalizeStyleValue(p.PreferredStyle)
		if ps == "" {
			ps = inferPreferredStyleFromStats(p)
		}
		scores[ps] += w

		switch p.AssignedRole {
		case RoleDEF:
			defCnt++
		case RoleMID:
			midCnt++
			midPasSum += effStat(p.PAS, fit)
		case RoleFWD:
			fwdCnt++
			fwdPacSum += effStat(p.PAC, fit)
		}
	}

	avgFwdPac := 0.0
	if fwdCnt > 0 {
		avgFwdPac = fwdPacSum / float64(fwdCnt)
	}
	avgMidPas := 0.0
	if midCnt > 0 {
		avgMidPas = midPasSum / float64(midCnt)
	}
	att := team.Ratings.Attack
	mid := team.Ratings.Midfield
	def := team.Ratings.Defense
	attChem := team.Ratings.AttChem

	// Squad attribute & formation shape reinforcements (ensures classic tactical archetypes win clearly)
	if defCnt >= 5 || (def >= att+75 && def >= mid+45) {
		scores[TacticParkTheBus] += 12.0
	}
	if fwdCnt >= 4 || (att >= def+85 && att >= mid+45) {
		scores[TacticAllOutAttack] += 12.0
	}
	if avgFwdPac >= 85.0 && defCnt >= 4 && fwdCnt >= 2 && def >= att-40 && (avgFwdPac >= avgMidPas+4.0 || def >= mid+25) {
		scores[TacticCounter] += 12.0
	}
	if (midCnt >= 4 && mid >= def+25 && attChem >= 65) ||
		(mid >= att+55 && mid >= def+55) ||
		(mid >= 1720 && attChem >= 75 && avgMidPas >= 84.0) {
		scores[TacticHighPress] += 12.0
	}

	// Deterministic tie-break order (Balanced wins when squads are genuinely all-round)
	candidates := []string{TacticParkTheBus, TacticCounter, TacticHighPress, TacticAllOutAttack, TacticBalanced}
	best := TacticBalanced
	bestScore := scores[TacticBalanced]
	for _, c := range candidates {
		if scores[c] > bestScore+1e-6 {
			bestScore = scores[c]
			best = c
		}
	}
	return best
}

// resolveEffectiveTactic returns the active non-auto stance for a team.
func resolveEffectiveTactic(team ResolvedTeam) string {
	norm := normalizeTactic(team.Tactic)
	if norm == TacticAuto {
		if team.InferredTactic != "" && team.InferredTactic != TacticAuto {
			return team.InferredTactic
		}
		return inferTeamTactic(team)
	}
	return norm
}

func tacticalLabelEn(tactic string) string {
	switch tactic {
	case TacticParkTheBus:
		return "Park the Bus"
	case TacticCounter:
		return "Counter Attack"
	case TacticHighPress:
		return "High Press"
	case TacticAllOutAttack:
		return "All-Out Attack"
	default:
		return "Balanced"
	}
}

func tacticalLabelAr(tactic string) string {
	switch tactic {
	case TacticParkTheBus:
		return "ركن الأتوبيس"
	case TacticCounter:
		return "المرتدات"
	case TacticHighPress:
		return "ضغط عالي"
	case TacticAllOutAttack:
		return "هجوم كاسح"
	default:
		return "متوازن"
	}
}

type tacticalModifiers struct {
	controlDelta      float64
	buildUpDelta      float64
	paceThreatDelta   float64
	aerialDelta       float64
	setPieceDelta     float64
	boxDefDelta       float64
	paceDefDelta      float64
	pressingDelta     float64
	keeperDelta       float64
	shotCreateDelta   float64
	xgMult            float64
	counterWeightAdd  float64
	setPieceWeightAdd float64
	earlyHalfEdge     float64
	staminaDrainMult  float64
	lateDrainMult     float64
	redCardWeight     float64
	redCardProbAdd    float64
	matchupEdge       float64
}

// tacticMatchupEntry encodes an explicit pairwise advantage/disadvantage between two playstyles.
type tacticMatchupEntry struct {
	edge            float64
	paceThreatDelta float64
	paceDefDelta    float64
	boxDefDelta     float64
	setPieceDelta   float64
	counterWeight   float64
	setPieceWeight  float64
	shotCreateDelta float64
	xgMult          float64
}

// tacticMatchupTable explicitly encodes the 5x5 Playstyle Advantage / Disadvantage Matrix:
//   - Park the Bus beats Counter Attack (+5.2), loses to All-Out Attack (-1.2) & High Press (-1.4)
//   - Counter Attack beats High Press (+3.8) & All-Out Attack (+3.2), loses to Park the Bus (-4.2)
//   - All-Out Attack beats Park the Bus (+1.4) & edges Balanced (+1.0), loses to Counter Attack (-2.6) & slightly High Press (-1.4)
//   - High Press beats Park the Bus (+1.8), edges All-Out Attack (+1.4) & Balanced (+0.6), loses to Counter Attack (-3.0)
//   - Balanced carries a passive ceiling disadvantage (-0.5..-0.8) vs committed press/attack, even vs mirror Balanced
var tacticMatchupTable = map[string]map[string]tacticMatchupEntry{
	TacticParkTheBus: {
		TacticCounter:      {edge: 4.0, paceDefDelta: 2.5, xgMult: 1.02},
		TacticAllOutAttack: {edge: -1.1, boxDefDelta: -0.7, xgMult: 1.0},
		TacticHighPress:    {edge: -1.5, boxDefDelta: -0.8, xgMult: 1.0},
	},
	TacticCounter: {
		TacticParkTheBus:   {edge: -3.2, counterWeight: -0.10, shotCreateDelta: -0.025, xgMult: 0.95},
		TacticHighPress:    {edge: 3.6, paceThreatDelta: 2.8, counterWeight: 0.11, xgMult: 1.03},
		TacticAllOutAttack: {edge: 3.0, paceThreatDelta: 2.2, counterWeight: 0.10, xgMult: 1.03},
	},
	TacticAllOutAttack: {
		TacticParkTheBus: {edge: 1.0, setPieceDelta: 1.0, setPieceWeight: 0.03, xgMult: 1.0},
		TacticCounter:    {edge: -2.4, paceDefDelta: -1.8, xgMult: 1.0},
		TacticHighPress:  {edge: -1.3, paceDefDelta: -0.9, xgMult: 1.0},
		TacticBalanced:   {edge: 1.0, xgMult: 1.01},
	},
	TacticHighPress: {
		TacticParkTheBus:   {edge: 1.8, xgMult: 1.01},
		TacticCounter:      {edge: -2.9, paceDefDelta: -2.1, xgMult: 1.0},
		TacticAllOutAttack: {edge: 1.4, paceDefDelta: 0.8, xgMult: 1.01},
		TacticBalanced:     {edge: 1.1, xgMult: 1.01},
	},
	TacticBalanced: {
		TacticAllOutAttack: {edge: -0.8, xgMult: 0.99},
		TacticHighPress:    {edge: -0.7, xgMult: 1.0},
	},
}

// computeTacticalModifiers applies both base managerial stance tradeoffs and the
// explicit 5x5 Playstyle Advantage/Disadvantage matrix against the opponent's stance.
func computeTacticalModifiers(myTactic, oppTactic string) tacticalModifiers {
	m := tacticalModifiers{
		xgMult:           1.0,
		staminaDrainMult: 1.0,
		lateDrainMult:    1.0,
		redCardWeight:    1.0,
	}

	// 1. Base stance traits (clear tradeoffs: ultra-low saves legs but struggles to score; balanced has lower ceiling)
	switch myTactic {
	case TacticParkTheBus:
		m.controlDelta = -4.4
		m.buildUpDelta = -3.4
		m.boxDefDelta = 3.8
		m.paceDefDelta = 3.4
		m.keeperDelta = 2.4
		m.shotCreateDelta = -0.048
		m.xgMult = 0.87
		m.staminaDrainMult = 0.82
		m.lateDrainMult = 0.84
		m.redCardWeight = 0.95
	case TacticCounter:
		m.controlDelta = -3.0
		m.buildUpDelta = -1.6
		m.paceThreatDelta = 3.6
		m.boxDefDelta = 0.8
		m.paceDefDelta = 0.6
		m.xgMult = 1.04
		m.counterWeightAdd = 0.16
		m.staminaDrainMult = 0.94
		m.lateDrainMult = 0.95
	case TacticHighPress:
		m.controlDelta = 3.6
		m.buildUpDelta = 0.8
		m.pressingDelta = 3.2
		m.paceDefDelta = -2.2
		m.shotCreateDelta = 0.016
		m.earlyHalfEdge = 2.4
		m.xgMult = 1.01
		m.staminaDrainMult = 1.32
		m.lateDrainMult = 1.58
		m.redCardWeight = 1.12
	case TacticAllOutAttack:
		m.controlDelta = 1.4
		m.buildUpDelta = 2.8
		m.aerialDelta = 2.2
		m.setPieceDelta = 2.6
		m.boxDefDelta = -3.4
		m.paceDefDelta = -4.0
		m.shotCreateDelta = 0.032
		m.xgMult = 1.04
		m.setPieceWeightAdd = 0.06
		m.staminaDrainMult = 1.16
		m.lateDrainMult = 1.28
		m.redCardWeight = 1.35
		m.redCardProbAdd = 0.016
	default: // Balanced: safe against hard counters, but pays a low-intensity ceiling penalty
		m.shotCreateDelta = -0.012
		m.xgMult = 0.97
	}

	// 2. Explicit 5x5 Playstyle Advantage / Disadvantage Matrix
	if row, ok := tacticMatchupTable[myTactic]; ok {
		if entry, ok2 := row[oppTactic]; ok2 {
			m.matchupEdge += entry.edge
			m.paceThreatDelta += entry.paceThreatDelta
			m.paceDefDelta += entry.paceDefDelta
			m.boxDefDelta += entry.boxDefDelta
			m.setPieceDelta += entry.setPieceDelta
			m.counterWeightAdd += entry.counterWeight
			m.setPieceWeightAdd += entry.setPieceWeight
			m.shotCreateDelta += entry.shotCreateDelta
			if entry.xgMult > 0 {
				m.xgMult *= entry.xgMult
			}
		}
	}

	// Park the Bus drags down match tempo/xG for opponents other than All-Out Attack
	if oppTactic == TacticParkTheBus && myTactic != TacticAllOutAttack {
		m.shotCreateDelta -= 0.022
		m.xgMult *= 0.95
	}

	return m
}

func applyTacticalModifiersToProfile(prof *teamTacticalProfile, mod tacticalModifiers) {
	prof.control = clampFloat(prof.control+mod.controlDelta, 30, 99)
	prof.buildUp = clampFloat(prof.buildUp+mod.buildUpDelta, 30, 99)
	prof.paceThreat = clampFloat(prof.paceThreat+mod.paceThreatDelta, 30, 99)
	prof.aerialThreat = clampFloat(prof.aerialThreat+mod.aerialDelta, 30, 99)
	prof.setPiece = clampFloat(prof.setPiece+mod.setPieceDelta, 40, 99)
	prof.boxDefense = clampFloat(prof.boxDefense+mod.boxDefDelta, 25, 99)
	prof.paceDefense = clampFloat(prof.paceDefense+mod.paceDefDelta, 25, 99)
	prof.pressing = clampFloat(prof.pressing+mod.pressingDelta, 25, 99)
	prof.keeperStop = clampFloat(prof.keeperStop+mod.keeperDelta, 26, 99)
	prof.staminaDrain *= mod.staminaDrainMult
}

type teamTacticalProfile struct {
	control      float64
	buildUp      float64
	paceThreat   float64
	aerialThreat float64
	setPiece     float64
	setPieceEdge float64 // Implicit set-piece edge (defensive/aerial profile + Captain (C))
	boxDefense   float64
	paceDefense  float64
	pressing     float64
	keeperStop   float64
	avgPhy       float64
	avgSta       float64
	avgCmp       float64
	staminaDrain float64
	attChem      int
	defChem      int
	hasCaptain   bool
	captainName  string
	gkIdx        int

	openPlayShooterW []float64
	counterShooterW  []float64
	headerShooterW   []float64
	setPieceTakerW   []float64
	penaltyTakerW    []float64
	assisterW        []float64
	crosserW         []float64
	defenderStopW    []float64
}

func effStat(stat int, fit float64) float64 {
	return 35.0 + (float64(stat)-35.0)*(0.35+0.65*fit)
}

// resolveExtendedStats returns (sta, cmp, set, aer, vis, wrk) for a player,
// deriving neutral backward-compatible fallbacks from core attributes whenever
// an extended stat is omitted (0) on legacy/synthetic players.
func resolveExtendedStats(p ResolvedPlayer) (sta, cmp, set, aer, vis, wrk int) {
	sta = p.STA
	if sta <= 0 {
		sta = p.PHY
	}
	cmp = p.CMP
	if cmp <= 0 {
		cmp = p.OVR
		if cmp <= 0 {
			cmp = 76
		}
	}
	set = p.SET
	if set <= 0 {
		set = int(math.Round(0.52*float64(p.SHO) + 0.48*float64(p.PAS)))
	}
	aer = p.AER
	if aer <= 0 {
		aer = p.PHY
	}
	vis = p.VIS
	if vis <= 0 {
		vis = p.PAS
	}
	wrk = p.WRK
	if wrk <= 0 {
		wrk = int(math.Round(0.52*float64(p.DEF) + 0.48*float64(p.PHY)))
	}
	return sta, cmp, set, aer, vis, wrk
}

func buildTeamProfile(team ResolvedTeam) teamTacticalProfile {
	players := team.Players
	n := len(players)
	prof := teamTacticalProfile{
		gkIdx:            -1,
		attChem:          team.Ratings.AttChem,
		defChem:          team.Ratings.DefChem,
		openPlayShooterW: make([]float64, n),
		counterShooterW:  make([]float64, n),
		headerShooterW:   make([]float64, n),
		setPieceTakerW:   make([]float64, n),
		penaltyTakerW:    make([]float64, n),
		assisterW:        make([]float64, n),
		crosserW:         make([]float64, n),
		defenderStopW:    make([]float64, n),
	}
	if n == 0 {
		return prof
	}

	var (
		midPasSum, midDriSum, midDefSum, midPhySum, midVisSum, midWrkSum, midCnt float64
		fwdPacSum, fwdDriSum, fwdShoSum, fwdPhySum, fwdAerSum, fwdCnt            float64
		defDefSum, defPhySum, defAerSum, defPacSum, defPasSum, defCnt            float64
		wingSum, wingCnt                                                         float64
		allPasSum, allDriSum, allDefSum, allPacSum, allCmpSum                    float64
		outPhySum, outStaSum, outPhyCnt                                          float64
		bestSetPiece                                                             float64
		gkBestScore                                                              float64
		oopDefTax                                                                float64
	)

	for i, p := range players {
		if p.IsCaptain || (team.CaptainID != "" && p.ID == team.CaptainID) {
			prof.hasCaptain = true
			prof.captainName = p.Name
		}

		staRaw, cmpRaw, setRaw, aerRaw, visRaw, wrkRaw := resolveExtendedStats(p)
		pac := effStat(p.PAC, p.PositionFit)
		sho := effStat(p.SHO, p.PositionFit)
		pas := effStat(p.PAS, p.PositionFit)
		dri := effStat(p.DRI, p.PositionFit)
		def := effStat(p.DEF, p.PositionFit)
		phy := effStat(p.PHY, p.PositionFit)
		sta := effStat(staRaw, p.PositionFit)
		cmp := effStat(cmpRaw, p.PositionFit)
		set := effStat(setRaw, p.PositionFit)
		aer := effStat(aerRaw, p.PositionFit)
		vis := effStat(visRaw, p.PositionFit)
		wrk := effStat(wrkRaw, p.PositionFit)

		// Meaningful structural tax when an out-of-position player (especially a forward)
		// is sabotaged into a defensive or CDM anchor slot.
		if p.AssignedRole == RoleDEF && p.PositionFit < 0.85 {
			oopDefTax += (0.85 - p.PositionFit) * 28.0
			if p.NaturalRole == RoleFWD {
				def *= 0.78
			}
		} else if (p.AssignedPos == "CDM" || p.AssignedRole == RoleMID) && p.NaturalRole == RoleFWD && p.PositionFit < 0.85 {
			oopDefTax += (0.85 - p.PositionFit) * 34.0
			def *= 0.74
		}

		allPasSum += pas
		allDriSum += dri
		allDefSum += def
		allPacSum += pac
		allCmpSum += cmp
		if p.AssignedRole != RoleGK {
			outPhySum += phy
			outStaSum += sta
			outPhyCnt++
		}

		spSkill := 0.74*set + 0.15*sho + 0.11*pas
		if (p.AssignedRole != RoleGK || setRaw >= 85) && spSkill > bestSetPiece {
			bestSetPiece = spSkill
		}

		if p.AssignedPos == "LW" || p.AssignedPos == "RW" || p.AssignedPos == "LM" || p.AssignedPos == "RM" || p.AssignedPos == "LB" || p.AssignedPos == "RB" {
			wingSum += 0.44*pac + 0.26*pas + 0.14*vis + 0.16*dri
			wingCnt++
		}

		switch p.AssignedRole {
		case RoleGK:
			gkRaw := float64(p.GK)
			if p.NaturalRole != RoleGK {
				gkRaw = math.Min(52.0, 26.0+0.35*float64(p.GK)+0.25*float64(p.OVR)*0.45)
			} else {
				gkRaw = gkRaw * (0.45 + 0.55*p.PositionFit)
			}
			if gkRaw > gkBestScore || prof.gkIdx == -1 {
				gkBestScore = gkRaw
				prof.gkIdx = i
			}
		case RoleDEF:
			defDefSum += def
			defPhySum += phy
			defAerSum += aer
			defPacSum += pac
			defPasSum += pas
			defCnt++
		case RoleMID:
			midPasSum += pas
			midDriSum += dri
			midDefSum += def
			midPhySum += phy
			midVisSum += vis
			midWrkSum += wrk
			midCnt++
		case RoleFWD:
			fwdPacSum += pac
			fwdDriSum += dri
			fwdShoSum += sho
			fwdPhySum += phy
			fwdAerSum += aer
			fwdCnt++
		}

		fitFactor := 0.55 + 0.45*p.PositionFit
		roleShoot := 1.0
		roleCounter := 1.0
		roleHeader := 1.0
		roleAssist := 1.0
		roleCross := 0.6
		roleDef := 0.5
		switch p.AssignedRole {
		case RoleFWD:
			roleShoot = 3.2
			roleCounter = 3.5
			roleHeader = 2.8
			roleAssist = 1.9
			roleCross = 1.5
			roleDef = 0.25
			if p.AssignedPos == "ST" || p.AssignedPos == "CF" {
				roleShoot = 3.8
				roleHeader = 3.6
			} else {
				roleCounter = 3.9
				roleCross = 2.6
			}
		case RoleMID:
			roleShoot = 1.35
			roleCounter = 1.35
			roleHeader = 0.9
			roleAssist = 2.9
			roleCross = 1.8
			roleDef = 1.65
			if p.AssignedPos == "CAM" {
				roleShoot = 2.1
				roleAssist = 3.4
				roleDef = 0.85
			} else if p.AssignedPos == "CDM" {
				roleShoot = 0.75
				roleDef = 2.5
			}
		case RoleDEF:
			roleShoot = 0.24
			roleCounter = 0.20
			roleHeader = 1.35
			roleAssist = 0.65
			roleCross = 1.75
			roleDef = 3.2
			if p.AssignedPos == "CB" {
				roleCross = 0.25
				roleHeader = 1.85
				roleDef = 3.6
			}
		case RoleGK:
			roleShoot = 0.005
			roleCounter = 0.002
			roleHeader = 0.005
			roleAssist = 0.04
			roleCross = 0.02
			roleDef = 0.05
		}

		capMult := 1.0
		if p.IsCaptain {
			capMult = 1.12
		}
		prof.openPlayShooterW[i] = roleShoot * math.Pow(sho/50.0, 2.2) * (0.72 + 0.16*(dri/80.0) + 0.12*(cmp/80.0)) * fitFactor * capMult
		prof.counterShooterW[i] = roleCounter * math.Pow((0.52*pac+0.30*sho+0.18*dri)/50.0, 2.3) * fitFactor * capMult
		prof.headerShooterW[i] = roleHeader * math.Pow((0.64*aer+0.18*phy+0.18*sho)/50.0, 2.2) * fitFactor * capMult
		prof.setPieceTakerW[i] = math.Pow((0.76*set+0.14*sho+0.10*pas)/50.0, 4.6) * fitFactor * capMult
		prof.penaltyTakerW[i] = math.Pow((0.52*sho+0.48*cmp)/50.0, 5.0) * fitFactor * capMult
		if p.AssignedRole == RoleGK && setRaw < 85 {
			prof.setPieceTakerW[i] = 0.001
			prof.penaltyTakerW[i] = 0.001
		}
		prof.assisterW[i] = roleAssist * math.Pow((0.46*vis+0.34*pas+0.20*dri)/50.0, 2.2) * fitFactor
		prof.crosserW[i] = roleCross * math.Pow((0.44*pas+0.22*vis+0.34*pac)/50.0, 2.0) * fitFactor
		prof.defenderStopW[i] = roleDef * math.Pow((0.46*def+0.24*wrk+0.16*phy+0.14*pac)/50.0, 2.1) * fitFactor
	}

	nf := float64(n)
	avgAllPas := allPasSum / nf
	avgAllDri := allDriSum / nf
	avgAllDef := allDefSum / nf
	avgAllPac := allPacSum / nf
	avgOutPhy := 72.0
	avgOutSta := 72.0
	if outPhyCnt > 0 {
		avgOutPhy = outPhySum / outPhyCnt
		avgOutSta = outStaSum / outPhyCnt
	}

	var midPas, midDri, midDef, midPhy, midVis, midWrk float64
	if midCnt > 0 {
		midPas, midDri, midDef, midPhy, midVis, midWrk = midPasSum/midCnt, midDriSum/midCnt, midDefSum/midCnt, midPhySum/midCnt, midVisSum/midCnt, midWrkSum/midCnt
	} else {
		midPas, midDri, midDef, midPhy = avgAllPas-10, avgAllDri-10, avgAllDef-10, 62
		midVis, midWrk = midPas, 62
	}

	var fwdPac, fwdDri, fwdSho, fwdPhy, fwdAer float64
	if fwdCnt > 0 {
		fwdPac, fwdDri, fwdSho, fwdPhy, fwdAer = fwdPacSum/fwdCnt, fwdDriSum/fwdCnt, fwdShoSum/fwdCnt, fwdPhySum/fwdCnt, fwdAerSum/fwdCnt
	} else {
		fwdPac, fwdDri, fwdSho, fwdPhy = avgAllPac-8, midDri-8, midPas-12, midPhy-6
		fwdAer = fwdPhy
	}

	var defDef, defPhy, defAer, defPac, defPas float64
	if defCnt > 0 {
		defDef, defPhy, defAer, defPac, defPas = defDefSum/defCnt, defPhySum/defCnt, defAerSum/defCnt, defPacSum/defCnt, defPasSum/defCnt
	} else {
		defDef, defPhy, defPac, defPas = avgAllDef-16, 62, avgAllPac-10, avgAllPas-10
		defAer = defPhy
	}

	wingQuality := avgAllPas
	if wingCnt > 0 {
		wingQuality = wingSum / wingCnt
	}

	midShape := 0.0
	if midCnt >= 4 {
		midShape += math.Min(4.5, (midCnt-3)*2.2)
	} else if midCnt <= 1 && n >= 8 {
		midShape -= 6.5
	}

	defShape := 0.0
	if defCnt >= 5 {
		defShape += 3.0
	} else if defCnt == 2 && n >= 9 {
		defShape -= 6.5
	} else if defCnt <= 1 {
		defShape -= 11.0
	}

	fwdShape := 0.0
	if fwdCnt >= 4 {
		fwdShape += math.Min(3.5, (fwdCnt-3)*1.8)
	} else if fwdCnt == 0 {
		fwdShape -= 9.0
	}

	// Split ATT_CHEM and DEF_CHEM boosts
	if prof.attChem == 0 && prof.defChem == 0 && n > 0 {
		c := ComputeUnitChemistry(players)
		prof.attChem = c.AttChem
		prof.defChem = c.DefChem
	}
	attChemBoost := clampFloat((float64(prof.attChem)-60.0)/9.0, -4.0, 4.8)
	defChemBoost := clampFloat((float64(prof.defChem)-60.0)/9.0, -4.0, 4.8)

	// Implicit set-piece edge boosted by defensive/aerial profile and Captain (C)
	aerialProfileBonus := clampFloat((0.65*defAer+0.35*defPhy-74.0)*0.18, -2.2, 3.6)
	captainBonus := 0.0
	if prof.hasCaptain {
		captainBonus = 3.5
	}
	prof.setPieceEdge = aerialProfileBonus + captainBonus

	prof.control = clampFloat(0.28*midPas+0.18*midVis+0.22*midDri+0.12*defPas+0.10*fwdDri+0.10*midWrk+midShape+(attChemBoost+defChemBoost)*0.55, 35, 99)
	prof.buildUp = clampFloat(0.22*midPas+0.16*midVis+0.26*fwdDri+0.24*fwdSho+0.12*midDri+fwdShape+attChemBoost*1.10, 35, 99)
	prof.paceThreat = clampFloat(0.56*fwdPac+0.30*fwdDri+0.14*fwdSho+fwdShape*0.5+attChemBoost*0.55, 35, 99)
	prof.aerialThreat = clampFloat(0.34*fwdAer+0.12*fwdPhy+0.34*wingQuality+0.20*fwdSho+fwdShape*0.4+attChemBoost*0.55+aerialProfileBonus*0.5, 35, 99)
	if bestSetPiece < 45 {
		bestSetPiece = 60
	}
	prof.setPiece = clampFloat(bestSetPiece+prof.setPieceEdge+attChemBoost*0.35, 45, 99)
	oopDefTax = clampFloat(oopDefTax, 0, 16.0)
	prof.boxDefense = clampFloat(0.46*defDef+0.18*defAer+0.12*defPhy+0.14*midDef+0.10*midWrk+defShape+defChemBoost*1.05-oopDefTax, 26, 99)
	prof.paceDefense = clampFloat(0.50*defPac+0.30*defDef+0.10*midDef+0.10*midWrk+defShape*0.7+defChemBoost*0.75-oopDefTax*0.72, 26, 99)
	prof.pressing = clampFloat(0.30*midDef+0.30*midWrk+0.14*midPhy+0.14*defDef+0.12*avgAllPac+midShape*0.4+defChemBoost*0.85-oopDefTax*0.60, 26, 99)
	prof.avgPhy = clampFloat(avgOutPhy, 40, 99)
	prof.avgSta = clampFloat(avgOutSta, 40, 99)
	prof.avgCmp = clampFloat(allCmpSum/nf, 40, 99)

	endurance := 0.72*prof.avgSta + 0.28*prof.avgPhy
	phyDrainFactor := clampFloat(1.38-(endurance-50.0)*0.0155, 0.66, 1.55)
	pressWorkload := 1.0 + clampFloat((prof.pressing-76.0)/240.0, -0.04, 0.05)
	shortSquadFactor := 1.0 + math.Max(0, float64(11-n))*0.045
	prof.staminaDrain = 1.04 * phyDrainFactor * pressWorkload * shortSquadFactor

	if prof.gkIdx >= 0 {
		prof.keeperStop = clampFloat(gkBestScore, 28, 99)
	} else {
		prof.keeperStop = 28.0
	}

	return prof
}

func fatiguePenalty(stamina float64) float64 {
	if stamina >= 82.0 {
		return 0.0
	}
	return math.Pow((82.0-stamina)/40.0, 1.45) * 14.5
}

func sigmoid(x float64) float64 {
	return 1.0 / (1.0 + math.Exp(-x))
}

func resolveVenueForConfig(cfg SimConfig) string {
	if cfg.ForceNeutralVenue {
		return "neutral"
	}
	v := strings.ToLower(strings.TrimSpace(cfg.Venue))
	if v == "neutral" || v == "homea" || v == "homeb" || v == "derby" {
		if v == "homea" {
			return "homeA"
		}
		if v == "homeb" {
			return "homeB"
		}
		return v
	}
	if strings.ToLower(strings.TrimSpace(cfg.Mode)) == "1v1" {
		mn := cfg.MatchNumber
		if mn <= 1 {
			return "homeB" // First leg at Red (host) ground
		}
		if mn == 2 {
			return "homeA" // Return leg at Blue ground
		}
		return "derby" // Match 3+ escalates to Derby venue
	}
	return "neutral"
}

// findCaptainIndex returns the active captain index: explicit CaptainID match,
// IsCaptain flag, or highest-OVR starter fallback (-1 if team has no players).
func findCaptainIndex(team ResolvedTeam) int {
	if len(team.Players) == 0 {
		return -1
	}
	if team.CaptainID != "" {
		for i, p := range team.Players {
			if p.ID == team.CaptainID {
				return i
			}
		}
	}
	for i, p := range team.Players {
		if p.IsCaptain {
			return i
		}
	}
	bestIdx := 0
	for i := 1; i < len(team.Players); i++ {
		if team.Players[i].OVR > team.Players[bestIdx].OVR {
			bestIdx = i
		}
	}
	return bestIdx
}

// simulatePenaltyShootout resolves a tied 1-match final via deterministic 5-kick (+ sudden death)
// spot kicks weighted by each taker's CMP/SET/SHO against the opposing GK's shot-stopping & composure.
// Uses an isolated PCG stream so existing match/event/injury RNG streams never shift.
func simulatePenaltyShootout(teamA, teamB ResolvedTeam, profA, profB teamTacticalProfile, seed int64) *PenaltyShootout {
	s1 := splitMix64(uint64(seed) ^ 0x50454e53484f4f54)
	s2 := splitMix64(s1 ^ 0x9e3779b97f4a7c15)
	rng := rand.New(rand.NewPCG(s1, s2))

	rankTakers := func(players []ResolvedPlayer) []ResolvedPlayer {
		order := make([]ResolvedPlayer, len(players))
		copy(order, players)
		sort.SliceStable(order, func(i, j int) bool {
			a, b := order[i], order[j]
			_, cmpA, setA, _, _, _ := resolveExtendedStats(a)
			_, cmpB, setB, _, _, _ := resolveExtendedStats(b)
			scoreA := 0.50*effStat(cmpA, a.PositionFit) + 0.30*effStat(setA, a.PositionFit) + 0.20*effStat(a.SHO, a.PositionFit)
			scoreB := 0.50*effStat(cmpB, b.PositionFit) + 0.30*effStat(setB, b.PositionFit) + 0.20*effStat(b.SHO, b.PositionFit)
			if a.AssignedRole == RoleGK && setA < 85 {
				scoreA -= 35.0
			}
			if b.AssignedRole == RoleGK && setB < 85 {
				scoreB -= 35.0
			}
			if a.IsCaptain {
				scoreA += 2.0
			}
			if b.IsCaptain {
				scoreB += 2.0
			}
			if scoreA != scoreB {
				return scoreA > scoreB
			}
			return a.ID < b.ID
		})
		return order
	}

	takersA := rankTakers(teamA.Players)
	takersB := rankTakers(teamB.Players)

	gkStopSkill := func(team ResolvedTeam, prof teamTacticalProfile) float64 {
		if prof.gkIdx < 0 || prof.gkIdx >= len(team.Players) {
			return 55.0
		}
		gk := team.Players[prof.gkIdx]
		_, gkCmp, _, _, _, _ := resolveExtendedStats(gk)
		return 0.72*prof.keeperStop + 0.28*float64(gkCmp)
	}
	gkA := gkStopSkill(teamA, profA)
	gkB := gkStopSkill(teamB, profB)

	takeKick := func(round, teamIdx int, takers []ResolvedPlayer, oppGK float64, suddenDeath bool) ShootoutKick {
		taker := ResolvedPlayer{ID: fmt.Sprintf("t%d_k%d", teamIdx, round), Name: fmt.Sprintf("Taker #%d", round)}
		if len(takers) > 0 {
			taker = takers[(round-1)%len(takers)]
		}
		_, cmpRaw, setRaw, _, _, _ := resolveExtendedStats(taker)
		takerSkill := 0.52*effStat(cmpRaw, taker.PositionFit) + 0.30*effStat(setRaw, taker.PositionFit) + 0.18*effStat(taker.SHO, taker.PositionFit)
		nerveDrag := 0.0
		if suddenDeath {
			nerveDrag = 0.03
		}
		convProb := clampFloat(0.76+(takerSkill-80.0)*0.0055-(oppGK-80.0)*0.0042-nerveDrag, 0.52, 0.91)
		scored := rng.Float64() < convProb
		saved := false
		if !scored {
			saveShare := clampFloat(0.62+(oppGK-78.0)*0.01, 0.45, 0.82)
			saved = rng.Float64() < saveShare
		}
		return ShootoutKick{
			Round:     round,
			TeamIndex: teamIdx,
			TakerID:   taker.ID,
			TakerName: taker.Name,
			Scored:    scored,
			Saved:     saved,
		}
	}

	out := &PenaltyShootout{
		KicksA: make([]ShootoutKick, 0, 8),
		KicksB: make([]ShootoutKick, 0, 8),
	}
	var pipsA, pipsB strings.Builder

	for round := 1; round <= 5; round++ {
		kA := takeKick(round, 0, takersA, gkB, false)
		out.KicksA = append(out.KicksA, kA)
		if kA.Scored {
			out.ScoreA++
			pipsA.WriteString("⚽")
		} else {
			pipsA.WriteString("❌")
		}
		remA := 5 - round
		remB := 5 - (round - 1)
		if out.ScoreA > out.ScoreB+remB || out.ScoreB > out.ScoreA+remA {
			break
		}

		kB := takeKick(round, 1, takersB, gkA, false)
		out.KicksB = append(out.KicksB, kB)
		if kB.Scored {
			out.ScoreB++
			pipsB.WriteString("⚽")
		} else {
			pipsB.WriteString("❌")
		}
		remB = 5 - round
		if out.ScoreA > out.ScoreB+remB || out.ScoreB > out.ScoreA+remA {
			break
		}
	}

	for round := 6; out.ScoreA == out.ScoreB && round <= 20; round++ {
		out.SuddenDeath = true
		kA := takeKick(round, 0, takersA, gkB, true)
		out.KicksA = append(out.KicksA, kA)
		if kA.Scored {
			out.ScoreA++
			pipsA.WriteString("⚽")
		} else {
			pipsA.WriteString("❌")
		}

		kB := takeKick(round, 1, takersB, gkA, true)
		out.KicksB = append(out.KicksB, kB)
		if kB.Scored {
			out.ScoreB++
			pipsB.WriteString("⚽")
		} else {
			pipsB.WriteString("❌")
		}
	}

	if out.ScoreA == out.ScoreB {
		out.SuddenDeath = true
		if rng.Float64() < 0.5 {
			out.ScoreA++
			pipsA.WriteString("⚽")
			pipsB.WriteString("❌")
		} else {
			out.ScoreB++
			pipsA.WriteString("❌")
			pipsB.WriteString("⚽")
		}
	}

	out.PipsA = pipsA.String()
	out.PipsB = pipsB.String()
	if out.ScoreA > out.ScoreB {
		out.WinnerIndex = 0
		out.WinnerName = teamA.Name
	} else {
		out.WinnerIndex = 1
		out.WinnerName = teamB.Name
	}
	return out
}

// SimulateTournament executes N deterministic football matches with Split-PCG sub-streams,
// asymmetric ATT_CHEM vs DEF_CHEM matchups, fixed entropy events, and structured SimHighlights.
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

	recalc := RecalculateMatchup(MatchupPayload{Teams: cfg.Teams})
	teamA := recalc.Teams[0]
	teamB := recalc.Teams[1]

	streams := newSimRNGStreams(cfg.Seed)
	rngMatch := streams.match
	rngEvents := streams.events
	rngInjuries := streams.injuries

	tacticA := resolveEffectiveTactic(teamA)
	tacticB := resolveEffectiveTactic(teamB)
	tacModA := computeTacticalModifiers(tacticA, tacticB)
	tacModB := computeTacticalModifiers(tacticB, tacticA)
	styleA := styleStaminaProfileFor(tacticA)
	styleB := styleStaminaProfileFor(tacticB)

	styleFitA, _, _ := computeTeamStyleFit(teamA, tacticA)
	styleFitB, _, _ := computeTeamStyleFit(teamB, tacticB)
	_, mgrEdgeA, mgrDrainA, balOffsetA := computeManagerBonus(teamA, tacticA)
	_, mgrEdgeB, mgrDrainB, balOffsetB := computeManagerBonus(teamB, tacticB)
	_, crowdEdgeA := computeStadiumBonus(teamA)
	_, crowdEdgeB := computeStadiumBonus(teamB)
	if cfg.ForceNeutralVenue {
		crowdEdgeA = 0
		crowdEdgeB = 0
	}
	styleDrainA := computeTeamStyleDrainMult(teamA, tacticA)
	styleDrainB := computeTeamStyleDrainMult(teamB, tacticB)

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
	styleA.baseMult *= mgrDrainA * styleDrainA
	styleA.lateMult *= mgrDrainA * styleDrainA
	styleB.baseMult *= mgrDrainB * styleDrainB
	styleB.lateMult *= mgrDrainB * styleDrainB

	profA := buildTeamProfile(teamA)
	profB := buildTeamProfile(teamB)
	applyTacticalModifiersToProfile(&profA, tacModA)
	applyTacticalModifiersToProfile(&profB, tacModB)

	baseDrainsA := computePlayerBaseDrains(teamA, profA)
	baseDrainsB := computePlayerBaseDrains(teamB, profB)
	laneMatchups := buildLaneMatchups(teamA, teamB)
	playerStamA := make([]float64, len(teamA.Players))
	playerStamB := make([]float64, len(teamB.Players))

	venue := resolveVenueForConfig(cfg)
	venueEdgeA, venueEdgeB, derbyTempo := 0.0, 0.0, 0.0
	switch venue {
	case "homeA":
		venueEdgeA = 2.1
	case "homeB":
		venueEdgeB = 2.1
	case "derby":
		derbyTempo = 1.2
	}

	sizeEdgeA := clampFloat(float64(len(teamA.Players)-len(teamB.Players))*4.2, -18.0, 18.0)
	sizeEdgeB := -sizeEdgeA

	liveEloA := teamA.Ratings.Overall
	liveEloB := teamB.Ratings.Overall
	seriesFormA, seriesFormB := 0.0, 0.0

	summaryA := TeamTournamentSummary{
		Name:           teamA.Name,
		Color:          teamA.Color,
		Tactic:         tacticA,
		InferredTactic: teamA.InferredTactic,
		StartElo:       liveEloA,
		Chemistry:      teamA.Ratings.Chemistry,
		AttChem:        teamA.Ratings.AttChem,
		DefChem:        teamA.Ratings.DefChem,
	}
	summaryB := TeamTournamentSummary{
		Name:           teamB.Name,
		Color:          teamB.Color,
		Tactic:         tacticB,
		InferredTactic: teamB.InferredTactic,
		StartElo:       liveEloB,
		Chemistry:      teamB.Ratings.Chemistry,
		AttChem:        teamB.Ratings.AttChem,
		DefChem:        teamB.Ratings.DefChem,
	}

	type accStat struct {
		stat        PlayerTournamentStats
		ratingTotal float64
	}
	statsMap := make(map[string]*accStat)
	orderedIDs := make([]string, 0, len(teamA.Players)+len(teamB.Players))
	initTeamStats := func(tIdx int, t ResolvedTeam) {
		for _, p := range t.Players {
			orderedIDs = append(orderedIDs, p.ID)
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

	allPlayersCount := len(teamA.Players) + len(teamB.Players)

	historyStep := 1
	if n > 60 {
		historyStep = n / 60
	}
	eloHistory := []EloPoint{{Game: 0, EloA: liveEloA, EloB: liveEloB}}
	sampleMatches := make([]MatchResult, 0, 25)

	const hmCols = 6
	const hmRows = 8
	heatA := make([]float64, hmCols*hmRows)
	heatB := make([]float64, hmCols*hmRows)
	recordHeat := func(teamIdx int, x, y, weight float64) {
		fx := clampFloat(x, 0, 99.9) / 100.0 * float64(hmCols)
		fy := clampFloat(y, 0, 99.9) / 100.0 * float64(hmRows)
		cx := int(fx)
		cy := int(fy)
		if cx < 0 {
			cx = 0
		} else if cx >= hmCols {
			cx = hmCols - 1
		}
		if cy < 0 {
			cy = 0
		} else if cy >= hmRows {
			cy = hmRows - 1
		}
		target := heatA
		if teamIdx != 0 {
			target = heatB
		}
		const invTwoSigmaSq = 1.0 / (2.0 * 0.68 * 0.68)
		for dr := -1; dr <= 1; dr++ {
			rr := cy + dr
			if rr < 0 || rr >= hmRows {
				continue
			}
			dy := (float64(rr) + 0.5) - fy
			for dc := -1; dc <= 1; dc++ {
				cc := cx + dc
				if cc < 0 || cc >= hmCols {
					continue
				}
				dx := (float64(cc) + 0.5) - fx
				k := math.Exp(-(dx*dx + dy*dy) * invTwoSigmaSq)
				target[rr*hmCols+cc] += weight * k
			}
		}
	}

	shotMap := make([]ShotPoint, 0, 72)
	shotSampleStride := 1
	if n > 8 {
		shotSampleStride = n / 8
	}

	staminaMinutes := [7]int{0, 15, 30, 45, 60, 75, 90}
	var staminaSumA, staminaSumB [7]float64
	totalEndStaminaA, totalEndStaminaB := 0.0, 0.0

	goalsByPeriod := []GoalMinuteBucket{
		{Label: "1–15'"},
		{Label: "16–30'"},
		{Label: "31–45'"},
		{Label: "46–60'"},
		{Label: "61–75'"},
		{Label: "76–90+'"},
	}

	biggestMargin := -1
	biggestWinText := ""
	biggestWinAr := ""
	wildestScore := -1
	wildestMatchText := ""
	wildestMatchAr := ""
	totalPossA := 0.0

	// Aggregate chaos/event counters for Highlights & calibration verification
	totalRedCards := 0
	totalPenalties := 0
	totalInjuries := 0
	totalGKSwings := 0
	lateOrChaosMatches := 0

	var headlineMatch MatchResult

	// 65'+ defensive fatigue scaling by DEF_CHEM
	defFatigueScaleA := clampFloat(1.0-(float64(profA.defChem)-55.0)/130.0, 0.65, 1.25)
	defFatigueScaleB := clampFloat(1.0-(float64(profB.defChem)-55.0)/130.0, 0.65, 1.25)

	// Asymmetric ATT_CHEM vs opposing DEF_CHEM unit edges
	attChemEdgeA := clampFloat(float64(profA.attChem-profB.defChem)*0.11, -5.5, 5.5)
	attChemEdgeB := clampFloat(float64(profB.attChem-profA.defChem)*0.11, -5.5, 5.5)

	// Deterministic checkpoint, streak, and broadcast event card trackers (ZERO extra RNG calls)
	cpStep := 1
	if n > 100 {
		cpStep = (n + 96) / 97
	}
	checkpoints := make([]SeriesCheckpoint, 0, 100)
	eventCandidates := make([]SeriesEventCard, 0, 64)
	eloTrackA := make([]float64, n+1)
	eloTrackA[0] = liveEloA
	winStreakTeam, winStreakCount := -1, 0
	csStreakA, csStreakB := 0, 0
	seriesLeadTeam := -1
	lastNonTiedLead := -1
	lastEloSwingGame := -100
	gkNameA, gkNameB := "Keeper", "Keeper"
	if profA.gkIdx >= 0 {
		gkNameA = teamA.Players[profA.gkIdx].Name
	}
	if profB.gkIdx >= 0 {
		gkNameB = teamB.Players[profB.gkIdx].Name
	}
	capIdxA := findCaptainIndex(teamA)
	capIdxB := findCaptainIndex(teamB)
	capNameA, capNameB := "", ""
	if capIdxA >= 0 {
		capNameA = teamA.Players[capIdxA].Name
	}
	if capIdxB >= 0 {
		capNameB = teamB.Players[capIdxB].Name
	}
	type midDramaCand struct {
		score int
		tie   uint64
		match MatchResult
	}
	midDrama := make([]midDramaCand, 0, 4)

	for g := 1; g <= n; g++ {
		eloABefore, eloBBefore := liveEloA, liveEloB
		// Fast-decaying short-term hot/cold streak prevents runaway sweeps between even teams.
		seriesFormA *= 0.55
		seriesFormB *= 0.55
		formA := clampFloat(seriesFormA, -1.0, 1.0)
		formB := clampFloat(seriesFormB, -1.0, 1.0)

		// Matchday form & GK form via rngEvents (independent of rngMatch)
		matchFormA := clampFloat(rngEvents.NormFloat64()*4.4, -13.0, 13.0)
		matchFormB := clampFloat(rngEvents.NormFloat64()*4.4, -13.0, 13.0)
		gkFormA := clampFloat(rngEvents.NormFloat64()*4.2, -10.0, 10.0)
		gkFormB := clampFloat(rngEvents.NormFloat64()*4.2, -10.0, 10.0)

		matchIncidents := make([]MatchIncident, 0, 6)
		hadChaosThisMatch := false

		// Captain (C) Leadership Roll via rngEvents (independent of rngMatch & rngInjuries),
		// gated by real Composure (CMP) vs opposing pressing intensity & hostile venue pressure.
		capImpactA, capImpactB := 0, 0
		capSharpnessA, capSharpnessB := 0.0, 0.0
		capRatingDeltaA, capRatingDeltaB := 0.0, 0.0
		rollCaptainImpact := func(tIdx int, team ResolvedTeam, capIdx int, oppProf teamTacticalProfile, oppTacMod tacticalModifiers, oppName string) (int, float64, float64) {
			if capIdx < 0 || capIdx >= len(team.Players) {
				return 0, 0.0, 0.0
			}
			cap := team.Players[capIdx]
			_, capCmp, _, _, _, _ := resolveExtendedStats(cap)
			hostileVenue := 0.0
			if (tIdx == 0 && venue == "homeB") || (tIdx == 1 && venue == "homeA") {
				hostileVenue = 5.5
			} else if venue == "derby" {
				hostileVenue = 3.0
			} else if (tIdx == 0 && venue == "homeA") || (tIdx == 1 && venue == "homeB") {
				hostileVenue = -1.5
			}
			oppPressPressure := (oppProf.pressing+oppTacMod.pressingDelta-76.0)*0.70 + hostileVenue
			nerveGap := float64(capCmp) - (79.0 + oppPressPressure)
			capRating := 0.50*float64(cap.OVR) + 0.50*float64(capCmp)
			ovrShift := clampFloat((capRating-80.0)*0.0050, -0.07, 0.09)
			inspireProb := clampFloat(0.24+ovrShift, 0.14, 0.37)
			buryProb := clampFloat(0.16-nerveGap*0.0085, 0.03, 0.36)
			u := rngEvents.Float64()
			if u < inspireProb {
				matchIncidents = append(matchIncidents, MatchIncident{
					Minute:     1,
					TeamIndex:  tIdx,
					Kind:       "captain_inspires",
					PlayerName: cap.Name,
					DetailEn:   fmt.Sprintf("1' Captain's spark! %s (CMP %d) rallies %s with ice-cold leadership", cap.Name, capCmp, team.Name),
					DetailAr:   fmt.Sprintf("د1 شارة القيادة تشعل الملعب! %s (هدوء %d) يرفع معنويات %s", cap.Name, capCmp, team.Name),
				})
				return 1, 4.0, 0.65
			} else if u < inspireProb+buryProb {
				causeEn := fmt.Sprintf("under %s's press", oppName)
				causeAr := fmt.Sprintf("تحت ضغط %s", oppName)
				if hostileVenue >= 3.0 {
					causeEn = fmt.Sprintf("in a hostile cauldron against %s's press", oppName)
					causeAr = fmt.Sprintf("في ملعب مشتعل وتحت ضغط %s", oppName)
				}
				matchIncidents = append(matchIncidents, MatchIncident{
					Minute:     36,
					TeamIndex:  tIdx,
					Kind:       "captain_buried",
					PlayerName: cap.Name,
					DetailEn:   fmt.Sprintf("36' Captain rattled! %s (CMP %d) fades %s", cap.Name, capCmp, causeEn),
					DetailAr:   fmt.Sprintf("د36 الكابتن اتهز! %s (هدوء %d) اختفى %s", cap.Name, capCmp, causeAr),
				})
				return -1, -4.0, -0.75
			}
			return 0, 0.0, 0.0
		}
		capImpactA, capSharpnessA, capRatingDeltaA = rollCaptainImpact(0, teamA, capIdxA, profB, tacModB, teamB.Name)
		capImpactB, capSharpnessB, capRatingDeltaB = rollCaptainImpact(1, teamB, capIdxB, profA, tacModA, teamA.Name)

		// Fixed Entropy Event 1: GK Form Swing (~8% of matches)
		gkSwingTeam := -1
		gkSwingHotHand := false
		if rngEvents.Float64() < probGKSwingPerMatch {
			totalGKSwings++
			hadChaosThisMatch = true
			swingTeam := rngEvents.IntN(2)
			hotHand := rngEvents.Float64() < 0.55
			gkSwingTeam = swingTeam
			gkSwingHotHand = hotHand
			swingVal := 12.5
			if !hotHand {
				swingVal = -11.5
			}
			tName := teamA.Name
			gkName := "Keeper"
			if swingTeam == 0 {
				gkFormA = clampFloat(gkFormA+swingVal, -16.0, 16.0)
				if profA.gkIdx >= 0 {
					gkName = teamA.Players[profA.gkIdx].Name
				}
			} else {
				tName = teamB.Name
				gkFormB = clampFloat(gkFormB+swingVal, -16.0, 16.0)
				if profB.gkIdx >= 0 {
					gkName = teamB.Players[profB.gkIdx].Name
				}
			}
			enMsg := fmt.Sprintf("%s turned into a brick wall in goal for %s", gkName, tName)
			arMsg := fmt.Sprintf("%s قدّم ماتش أسطوري في حراسة مرمى %s", gkName, tName)
			if !hotHand {
				enMsg = fmt.Sprintf("%s had a shaky night between the posts for %s", gkName, tName)
				arMsg = fmt.Sprintf("%s عانى من يوم صعب في حراسة مرمى %s", gkName, tName)
			}
			matchIncidents = append(matchIncidents, MatchIncident{
				Minute: 1, TeamIndex: swingTeam, Kind: "gk_swing", PlayerName: gkName, DetailEn: enMsg, DetailAr: arMsg,
			})
		}

		// Fixed Entropy Event 2: Red Card (~6.5% baseline, elevated for exposed All-Out Attack lines)
		redCardMinute := -1
		redCardTeam := -1
		redCardProb := clampFloat(probRedCardPerMatch+tacModA.redCardProbAdd+tacModB.redCardProbAdd, 0.03, 0.14)
		if rngEvents.Float64() < redCardProb {
			totalRedCards++
			hadChaosThisMatch = true
			redCardMinute = 14 + rngEvents.IntN(68)
			if tacModA.redCardWeight == tacModB.redCardWeight {
				redCardTeam = rngEvents.IntN(2)
			} else if rngEvents.Float64() < tacModA.redCardWeight/(tacModA.redCardWeight+tacModB.redCardWeight) {
				redCardTeam = 0
			} else {
				redCardTeam = 1
			}
			victimTeam := teamA
			if redCardTeam == 1 {
				victimTeam = teamB
			}
			pName := victimTeam.Name + " player"
			if len(victimTeam.Players) > 0 {
				pName = victimTeam.Players[rngEvents.IntN(len(victimTeam.Players))].Name
			}
			matchIncidents = append(matchIncidents, MatchIncident{
				Minute:     redCardMinute,
				TeamIndex:  redCardTeam,
				Kind:       "red_card",
				PlayerName: pName,
				DetailEn:   fmt.Sprintf("%d' Red card! %s sent off (%s down to 10)", redCardMinute, pName, victimTeam.Name),
				DetailAr:   fmt.Sprintf("د%d طرد مباشر! %s يغادر الملعب (%s يكمل بـ ١٠ لاعبين)", redCardMinute, pName, victimTeam.Name),
			})
		}

		// Fixed Entropy Event 3: Penalty (~19% of matches)
		penaltyMinute := -1
		penaltyTeam := -1
		penaltyTaken := false
		if rngEvents.Float64() < probPenaltyPerMatch {
			totalPenalties++
			hadChaosThisMatch = true
			penaltyMinute = 10 + rngEvents.IntN(78)
			// Weight slightly toward stronger attacking side
			pProbA := clampFloat(0.5+(profA.buildUp-profB.buildUp)*0.008, 0.35, 0.65)
			if rngEvents.Float64() < pProbA {
				penaltyTeam = 0
			} else {
				penaltyTeam = 1
			}
		}

		// Fixed Entropy Event 4: Injury / Forced Sub (~9.5% of matches) via independent rngInjuries stream
		injuryMinute := -1
		injuryTeam := -1
		if rngInjuries.Float64() < probInjuryPerMatch {
			totalInjuries++
			hadChaosThisMatch = true
			injuryMinute = 16 + rngInjuries.IntN(62)
			injuryTeam = rngInjuries.IntN(2)
			injTeam := teamA
			if injuryTeam == 1 {
				injTeam = teamB
			}
			pName := injTeam.Name + " starter"
			if len(injTeam.Players) > 0 {
				pName = injTeam.Players[rngInjuries.IntN(len(injTeam.Players))].Name
			}
			matchIncidents = append(matchIncidents, MatchIncident{
				Minute:     injuryMinute,
				TeamIndex:  injuryTeam,
				Kind:       "injury",
				PlayerName: pName,
				DetailEn:   fmt.Sprintf("%d' Forced sub: %s pulled off injured for %s", injuryMinute, pName, injTeam.Name),
				DetailAr:   fmt.Sprintf("د%d تبديل اضطراري: إصابة %s في %s", injuryMinute, pName, injTeam.Name),
			})
		}

		sharpA := formA + matchFormA + sizeEdgeA + venueEdgeA + derbyTempo + capSharpnessA
		sharpB := formB + matchFormB + sizeEdgeB + venueEdgeB + derbyTempo + capSharpnessB

		staminaA, staminaB := 100.0, 100.0
		for i := range playerStamA {
			playerStamA[i] = 100.0
		}
		for i := range playerStamB {
			playerStamB[i] = 100.0
		}
		momentumA, momentumB := 0.0, 0.0
		staminaSumA[0] += 100.0
		staminaSumB[0] += 100.0
		nextCheckpoint := 1

		var (
			goalsA, goalsB       int
			shotsA, shotsB       int
			sotA, sotB           int
			xgA, xgB             float64
			phasesA, phasesB     int
			savesA, savesB       int
			bigSavesA, bigSavesB int
			lateGoalScored       bool
			lateSurgeRecorded    bool
			concededLateGassedA  int
			concededLateGassedB  int
			scoredLateFreshA     int
			scoredLateFreshB     int
			laneDuelScoreA       [3]int
			laneDuelScoreB       [3]int
			penIncidentIdx       = -1
			htScoreA, htScoreB   int
			htShotsA, htShotsB   int
			htXGA, htXGB         float64
			htStamA, htStamB     int
			htApplied            bool
		)

		matchGoals := make([]GoalEvent, 0, 8)
		matchRatings := make(map[string]float64, allPlayersCount)
		for _, p := range teamA.Players {
			matchRatings[p.ID] = 6.2 + (float64(p.OVR)-78.0)/55.0 + (rngMatch.Float64()-0.5)*0.55
			statsMap[p.ID].stat.Games++
		}
		for _, p := range teamB.Players {
			matchRatings[p.ID] = 6.2 + (float64(p.OVR)-78.0)/55.0 + (rngMatch.Float64()-0.5)*0.55
			statsMap[p.ID].stat.Games++
		}
		if capIdxA >= 0 {
			matchRatings[teamA.Players[capIdxA].ID] += capRatingDeltaA
		}
		if capIdxB >= 0 {
			matchRatings[teamB.Players[capIdxB].ID] += capRatingDeltaB
		}

		collectShotsThisGame := (g == 1 || g == n || g%shotSampleStride == 0) && len(shotMap) < 72

		const totalPhases = 34
		for phase := 0; phase < totalPhases; phase++ {
			if phase == 17 && !htApplied {
				htApplied = true
				htScoreA, htScoreB = goalsA, goalsB
				htShotsA, htShotsB = shotsA, shotsB
				htXGA, htXGB = xgA, xgB
				htStamA, htStamB = int(math.Round(staminaA)), int(math.Round(staminaB))
				if n == 1 && (cfg.SecondHalfTacticA != "" || cfg.SecondHalfTacticB != "") {
					tac2A := tacticA
					if cfg.SecondHalfTacticA != "" {
						tac2A = normalizeTactic(cfg.SecondHalfTacticA)
						if tac2A == TacticAuto {
							tac2A = tacticA
						}
					}
					tac2B := tacticB
					if cfg.SecondHalfTacticB != "" {
						tac2B = normalizeTactic(cfg.SecondHalfTacticB)
						if tac2B == TacticAuto {
							tac2B = tacticB
						}
					}
					if tac2A != tacticA || tac2B != tacticB {
						tacticA, tacticB = tac2A, tac2B
						tacModA = computeTacticalModifiers(tacticA, tacticB)
						tacModB = computeTacticalModifiers(tacticB, tacticA)
						styleA = styleStaminaProfileFor(tacticA)
						styleB = styleStaminaProfileFor(tacticB)
						sf2A, _, _ := computeTeamStyleFit(teamA, tacticA)
						sf2B, _, _ := computeTeamStyleFit(teamB, tacticB)
						_, mEdge2A, mDrain2A, bOff2A := computeManagerBonus(teamA, tacticA)
						_, mEdge2B, mDrain2B, bOff2B := computeManagerBonus(teamB, tacticB)
						sDrain2A := computeTeamStyleDrainMult(teamA, tacticA)
						sDrain2B := computeTeamStyleDrainMult(teamB, tacticB)
						tacModA.matchupEdge += clampFloat((float64(sf2A)-52.0)*0.055, -2.0, 2.6) + mEdge2A + crowdEdgeA
						tacModB.matchupEdge += clampFloat((float64(sf2B)-52.0)*0.055, -2.0, 2.6) + mEdge2B + crowdEdgeB
						if tacticA == TacticBalanced && bOff2A > 0 {
							tacModA.shotCreateDelta += 0.014 * bOff2A
							tacModA.xgMult *= 1.0 + 0.04*bOff2A
						}
						if tacticB == TacticBalanced && bOff2B > 0 {
							tacModB.shotCreateDelta += 0.014 * bOff2B
							tacModB.xgMult *= 1.0 + 0.04*bOff2B
						}
						styleA.baseMult *= mDrain2A * sDrain2A
						styleA.lateMult *= mDrain2A * sDrain2A
						styleB.baseMult *= mDrain2B * sDrain2B
						styleB.lateMult *= mDrain2B * sDrain2B
						profA = buildTeamProfile(teamA)
						profB = buildTeamProfile(teamB)
						applyTacticalModifiersToProfile(&profA, tacModA)
						applyTacticalModifiersToProfile(&profB, tacModB)
						baseDrainsA = computePlayerBaseDrains(teamA, profA)
						baseDrainsB = computePlayerBaseDrains(teamB, profB)
					}
				}
			}
			minStart := (phase * 92) / totalPhases
			minEnd := ((phase + 1) * 92) / totalPhases
			if minEnd <= minStart {
				minEnd = minStart + 1
			}
			minute := 1 + minStart + rngMatch.IntN(minEnd-minStart)
			if minute > 94 {
				minute = 94
			}

			momentumA *= 0.78
			momentumB *= 0.78

			// Dynamic red-card & injury penalties active after incident minute
			redPenA, redPenB := 0.0, 0.0
			redDrainA, redDrainB := 1.0, 1.0
			if redCardMinute > 0 && minute >= redCardMinute {
				if redCardTeam == 0 {
					redPenA = 8.5
					redDrainA = 1.22
				} else {
					redPenB = 8.5
					redDrainB = 1.22
				}
			}
			injPenA, injPenB := 0.0, 0.0
			if injuryMinute > 0 && minute >= injuryMinute {
				if injuryTeam == 0 {
					injPenA = 3.4
				} else {
					injPenB = 3.4
				}
			}

			// Late Surge (75'+ when trailing by 1) + closing tactical push
			pushA, pushB := 0.0, 0.0
			if minute >= 65 {
				diff := goalsA - goalsB
				if minute >= 75 && diff == -1 {
					pushA = 6.5
					if !lateSurgeRecorded {
						lateSurgeRecorded = true
						matchIncidents = append(matchIncidents, MatchIncident{
							Minute:    minute,
							TeamIndex: 0,
							Kind:      "late_surge",
							DetailEn:  fmt.Sprintf("%d' Late surge! %s throw everyone forward chasing an equalizer", minute, teamA.Name),
							DetailAr:  fmt.Sprintf("د%d ضغط ناري أخير من %s بحثاً عن التعادل!", minute, teamA.Name),
						})
					}
				} else if diff == -1 || diff == -2 {
					pushA = 4.0
				} else if diff == 1 && minute >= 76 {
					pushA = -2.2
				}

				if minute >= 75 && diff == 1 {
					pushB = 6.5
					if !lateSurgeRecorded {
						lateSurgeRecorded = true
						matchIncidents = append(matchIncidents, MatchIncident{
							Minute:    minute,
							TeamIndex: 1,
							Kind:      "late_surge",
							DetailEn:  fmt.Sprintf("%d' Late surge! %s throw everyone forward chasing an equalizer", minute, teamB.Name),
							DetailAr:  fmt.Sprintf("د%d ضغط ناري أخير من %s بحثاً عن التعادل!", minute, teamB.Name),
						})
					}
				} else if diff == 1 || diff == 2 {
					pushB = 4.0
				} else if diff == -1 && minute >= 76 {
					pushB = -2.2
				}
			}

			staminaA = drainTeamPlayersForPhase(playerStamA, baseDrainsA, teamA.Players, styleA, minute, redDrainA, pushA, rngMatch)
			staminaB = drainTeamPlayersForPhase(playerStamB, baseDrainsB, teamB.Players, styleB, minute, redDrainB, pushB, rngMatch)

			for nextCheckpoint < 7 && minute >= staminaMinutes[nextCheckpoint] {
				staminaSumA[nextCheckpoint] += staminaA
				staminaSumB[nextCheckpoint] += staminaB
				nextCheckpoint++
			}

			fatA := fatiguePenalty(staminaA)
			fatB := fatiguePenalty(staminaB)
			// 65'+ defensive fatigue decay scaled by DEF_CHEM + amplified collapse when gassed (<55%)
			defFatA, defFatB := fatA, fatB
			if minute >= 65 {
				defFatA = fatA * defFatigueScaleA
				defFatB = fatB * defFatigueScaleB
				if staminaA < 55.0 {
					defFatA *= 1.22
				}
				if staminaB < 55.0 {
					defFatB *= 1.22
				}
			}

			// Scheduled Penalty Kick trigger for this phase
			forcedPenaltyThisPhase := !penaltyTaken && penaltyMinute > 0 && minute >= penaltyMinute

			var (
				attTeamIdx         int
				attTeam, defTeam   ResolvedTeam
				attProf, defProf   teamTacticalProfile
				attTac             tacticalModifiers
				attSharp, defSharp float64
				attPush, defPush   float64
				attFat, defFat     float64
				attMom, defMom     float64
				attChemEdge        float64
				defGKForm          float64
			)

			if forcedPenaltyThisPhase {
				penaltyTaken = true
				attTeamIdx = penaltyTeam
				if attTeamIdx == 0 {
					phasesA++
				} else {
					phasesB++
				}
			} else {
				ctrlA := profA.control + sharpA - redPenA - injPenA + momentumA*0.7 + pushA*0.8 - fatA*0.70
				ctrlB := profB.control + sharpB - redPenB - injPenB + momentumB*0.7 + pushB*0.8 - fatB*0.70
				ctrlDiff := ctrlA - ctrlB + rngMatch.NormFloat64()*3.0
				possProbA := clampFloat(sigmoid(ctrlDiff/13.0), 0.28, 0.72)
				if rngMatch.Float64() < possProbA {
					phasesA++
					attTeamIdx = 0
				} else {
					phasesB++
					attTeamIdx = 1
				}
			}

			if attTeamIdx == 0 {
				attTeam, defTeam = teamA, teamB
				attProf, defProf = profA, profB
				attTac = tacModA
				attSharp, defSharp = sharpA-redPenA-injPenA, sharpB-redPenB-injPenB
				attPush, defPush = pushA, pushB
				attFat, defFat = fatA, defFatB
				attMom, defMom = momentumA, momentumB
				attChemEdge = attChemEdgeA
				defGKForm = gkFormB
			} else {
				attTeam, defTeam = teamB, teamA
				attProf, defProf = profB, profA
				attTac = tacModB
				attSharp, defSharp = sharpB-redPenB-injPenB, sharpA-redPenA-injPenA
				attPush, defPush = pushB, pushA
				attFat, defFat = fatB, defFatA
				attMom, defMom = momentumB, momentumA
				attChemEdge = attChemEdgeB
				defGKForm = gkFormA
			}

			if len(attTeam.Players) == 0 {
				continue
			}

			var (
				shooterIdx int
				goalType   string
				isPenalty  bool
				isFreeKick bool
				attackKind int
				matchEdge  float64
				activeLane = LaneCenter
			)

			if forcedPenaltyThisPhase {
				isPenalty = true
				attackKind = 3
				goalType = "Pen"
				shooterIdx = pickWeightedIndex(rngMatch, attProf.penaltyTakerW)
				if shooterIdx >= 0 {
					taker := attTeam.Players[shooterIdx]
					penIncidentIdx = len(matchIncidents)
					matchIncidents = append(matchIncidents, MatchIncident{
						Minute:     minute,
						TeamIndex:  attTeamIdx,
						Kind:       "penalty",
						PlayerName: taker.Name,
						DetailEn:   fmt.Sprintf("%d' Penalty awarded to %s (%s steps up)", minute, attTeam.Name, taker.Name),
						DetailAr:   fmt.Sprintf("د%d ركلة جزاء لـ %s يتقدم لها %s", minute, attTeam.Name, taker.Name),
					})
				}
			} else {
				wBuild := 0.43 + math.Max(0, (attProf.buildUp-attProf.paceThreat)*0.006)
				wCounter := math.Max(0.08, 0.26+math.Max(0, (attProf.paceThreat-defProf.paceDefense)*0.008)+math.Max(0, defPush*0.028)+math.Max(0, (defFat-attFat)*0.014)+attTac.counterWeightAdd)
				wWing := 0.19 + math.Max(0, (attProf.aerialThreat-defProf.boxDefense)*0.005)
				wSetPiece := math.Max(0.08, 0.12+clampFloat(attProf.setPieceEdge*0.006, 0, 0.04)+attTac.setPieceWeightAdd)

				rType := rngMatch.Float64() * (wBuild + wCounter + wWing + wSetPiece)
				switch {
				case rType < wBuild:
					attackKind = 0
				case rType < wBuild+wCounter:
					attackKind = 1
				case rType < wBuild+wCounter+wWing:
					attackKind = 2
				default:
					attackKind = 3
				}

				var midX, midY float64
				switch attackKind {
				case 0:
					midX = clampFloat(50.0+rngMatch.NormFloat64()*18.0, 12, 88)
					midY = 58.0 + rngMatch.Float64()*20.0
				case 1:
					if rngMatch.Float64() < 0.5 {
						midX = 24.0 + rngMatch.Float64()*22.0
					} else {
						midX = 54.0 + rngMatch.Float64()*22.0
					}
					midY = 52.0 + rngMatch.Float64()*28.0
				case 2:
					if rngMatch.Float64() < 0.5 {
						midX = 6.0 + rngMatch.Float64()*18.0
					} else {
						midX = 76.0 + rngMatch.Float64()*18.0
					}
					midY = 66.0 + rngMatch.Float64()*24.0
				default:
					midX = clampFloat(50.0+rngMatch.NormFloat64()*24.0, 10, 90)
					midY = 74.0 + rngMatch.Float64()*16.0
				}
				if midX < 34 {
					activeLane = LaneLeft
				} else if midX > 66 {
					activeLane = LaneRight
				} else {
					activeLane = LaneCenter
				}
				if attTeamIdx == 1 {
					midY = 100.0 - midY
				}
				recordHeat(attTeamIdx, midX, midY, 1.0)
				// Record realistic buildup/transition corridor touches (zero extra RNG calls)
				buildupX := 50.0 + (midX-50.0)*0.68
				var buildupY float64
				switch attackKind {
				case 0: // possession build-up through midfield pivot
					buildupY = 38.0 + (midY-50.0)*0.22
					if attTeamIdx == 1 {
						buildupY = 100.0 - (38.0 + (50.0-midY)*0.22)
					}
					recordHeat(attTeamIdx, buildupX, buildupY, 0.42)
				case 1: // counter-attack transition channel
					buildupY = 34.0
					if attTeamIdx == 1 {
						buildupY = 66.0
					}
					recordHeat(attTeamIdx, buildupX, buildupY, 0.36)
				case 2: // wide flank overlap
					buildupY = 48.0
					if attTeamIdx == 1 {
						buildupY = 52.0
					}
					recordHeat(attTeamIdx, midX, buildupY, 0.44)
				}

				phaseChaos := rngMatch.NormFloat64() * 4.2
				tacticPhaseBonus := attTac.matchupEdge
				if minute <= 45 {
					tacticPhaseBonus += attTac.earlyHalfEdge
				}
				switch attackKind {
				case 0:
					matchEdge = (attProf.buildUp + attSharp + attChemEdge + attMom*0.8 + attPush*0.6 - attFat*0.65) -
						(0.45*defProf.pressing + 0.55*defProf.boxDefense + defSharp + defMom*0.5 - defPush*0.4 - defFat*1.18) + tacticPhaseBonus + phaseChaos
				case 1:
					matchEdge = (attProf.paceThreat + attSharp + attChemEdge*0.8 + attMom*0.7 + attPush*0.4 - attFat*0.82) -
						(defProf.paceDefense + defSharp + defMom*0.4 - defPush*0.95 - defFat*1.32) + tacticPhaseBonus + phaseChaos
				case 2:
					matchEdge = (attProf.aerialThreat + attSharp + attChemEdge*0.7 + attMom*0.6 + attPush*0.5 - attFat*0.62) -
						(defProf.boxDefense + defSharp + defMom*0.4 - defPush*0.3 - defFat*1.10) + tacticPhaseBonus + phaseChaos
				case 3:
					matchEdge = (attProf.setPiece + attSharp*0.6 + attMom*0.5 - attFat*0.30) -
						(0.65*defProf.boxDefense + 0.35*defProf.keeperStop + defSharp*0.5 - defFat*0.65) + tacticPhaseBonus*0.75 + phaseChaos*0.8
				}

				var lanePair laneDuelPair
				var attStams, defStams []float64
				if attTeamIdx == 0 {
					lanePair = laneMatchups.A[activeLane]
					attStams, defStams = playerStamA, playerStamB
				} else {
					lanePair = laneMatchups.B[activeLane]
					attStams, defStams = playerStamB, playerStamA
				}

				createdShot, laneDelta, _ := resolveMarkovZoneProgression(
					attackKind, activeLane, lanePair, attTeam, defTeam, attStams, defStams,
					matchEdge, attTac.shotCreateDelta, rngMatch,
				)
				matchEdge += laneDelta * 0.45
				if !createdShot {
					if attackKind != 3 {
						if attTeamIdx == 0 {
							laneDuelScoreB[activeLane]++
						} else {
							laneDuelScoreA[activeLane]++
						}
					}
					recordHeat(1-attTeamIdx, midX, midY, 0.65)
					if len(defTeam.Players) > 0 {
						dIdx := pickWeightedIndex(rngMatch, defProf.defenderStopW)
						if dIdx >= 0 {
							defender := defTeam.Players[dIdx]
							statsMap[defender.ID].stat.Tackles++
							matchRatings[defender.ID] += 0.16
						}
					}
					continue
				}
				if attackKind != 3 {
					if attTeamIdx == 0 {
						laneDuelScoreA[activeLane]++
					} else {
						laneDuelScoreB[activeLane]++
					}
				}

				switch attackKind {
				case 0:
					shooterIdx = pickWeightedIndex(rngMatch, attProf.openPlayShooterW)
					goalType = ""
				case 1:
					shooterIdx = pickWeightedIndex(rngMatch, attProf.counterShooterW)
					goalType = "Counter"
				case 2:
					shooterIdx = pickWeightedIndex(rngMatch, attProf.headerShooterW)
					goalType = "Header"
				case 3:
					if rngMatch.Float64() < 0.62 {
						isFreeKick = true
						shooterIdx = pickWeightedIndex(rngMatch, attProf.setPieceTakerW)
						goalType = "Free Kick"
					} else {
						shooterIdx = pickWeightedIndex(rngMatch, attProf.headerShooterW)
						goalType = "Header"
					}
				}
			}

			if shooterIdx < 0 {
				continue
			}
			shooter := attTeam.Players[shooterIdx]
			shooterSho := effStat(shooter.SHO, shooter.PositionFit)
			_, sCmpRaw, sSetRaw, sAerRaw, _, _ := resolveExtendedStats(shooter)
			shooterCmp := effStat(sCmpRaw, shooter.PositionFit)
			shooterSet := effStat(sSetRaw, shooter.PositionFit)
			shooterAer := effStat(sAerRaw, shooter.PositionFit)

			var shotX, shotY float64
			switch {
			case isPenalty:
				shotX = 50.0 + (rngMatch.Float64()-0.5)*2.0
				shotY = 88.5
			case isFreeKick:
				shotX = clampFloat(50.0+rngMatch.NormFloat64()*16.0, 20, 80)
				shotY = 74.0 + rngMatch.Float64()*7.5
			case goalType == "Header":
				shotX = clampFloat(50.0+rngMatch.NormFloat64()*10.0, 32, 68)
				shotY = 88.0 + rngMatch.Float64()*7.5
			case goalType == "Counter":
				shotX = clampFloat(50.0+rngMatch.NormFloat64()*14.0, 24, 76)
				shotY = 83.0 + rngMatch.Float64()*11.5
			default:
				shotX = clampFloat(50.0+rngMatch.NormFloat64()*16.0, 20, 80)
				shotY = 78.0 + rngMatch.Float64()*16.0
			}
			if attTeamIdx == 1 {
				shotY = 100.0 - shotY
			}
			recordHeat(attTeamIdx, shotX, shotY, 1.55)

			assisterIdx := -1
			if !isPenalty && !isFreeKick && len(attTeam.Players) > 1 {
				creatorWeights := attProf.assisterW
				if attackKind == 2 || (attackKind == 3 && goalType == "Header") {
					creatorWeights = attProf.crosserW
				}
				for tries := 0; tries < 5; tries++ {
					cand := pickWeightedIndex(rngMatch, creatorWeights)
					if cand >= 0 && cand != shooterIdx {
						assisterIdx = cand
						break
					}
				}
				if assisterIdx >= 0 {
					creator := attTeam.Players[assisterIdx]
					statsMap[creator.ID].stat.KeyPasses++
					matchRatings[creator.ID] += 0.08
				}
			}

			// Calibrated shot quality (peaks at realistic 1-0, 2-1, 1-1, 2-0 scorelines across 10k sims)
			shooterStam := 100.0
			attAvgStam := staminaA
			if attTeamIdx == 1 {
				attAvgStam = staminaB
				if shooterIdx >= 0 && shooterIdx < len(playerStamB) {
					shooterStam = playerStamB[shooterIdx]
				}
			} else if shooterIdx >= 0 && shooterIdx < len(playerStamA) {
				shooterStam = playerStamA[shooterIdx]
			}
			shotXGMult := attTac.xgMult
			if !isPenalty && (shooterStam < 50.0 || attAvgStam < 50.0) {
				shotXGMult *= 0.92
			}
			// Composure weighs heavier in late clutch minutes (75'+) and 1v1 penalties
			finishSkill := 0.70*shooterSho + 0.30*shooterCmp
			if minute >= 75 {
				finishSkill = 0.55*shooterSho + 0.45*shooterCmp
			}
			if goalType == "Header" {
				finishSkill = 0.55*shooterAer + 0.30*shooterSho + 0.15*shooterCmp
			}
			var shotXG float64
			if isPenalty {
				penSkill := 0.50*shooterSho + 0.50*shooterCmp
				shotXG = clampFloat(0.76+(penSkill-80.0)*0.0048-(defProf.keeperStop-82.0)*0.004, 0.60, 0.90)
			} else if isFreeKick {
				fkSkill := 0.76*shooterSet + 0.14*shooterSho + 0.10*effStat(shooter.PAS, shooter.PositionFit)
				shotXG = clampFloat(0.080*math.Pow(10.0, (fkSkill-80.0)/46.0)*(0.75+rngMatch.Float64()*0.55)*shotXGMult, 0.04, 0.28)
			} else {
				baseXG := 0.095
				if attackKind == 1 {
					baseXG = 0.122
				} else if attackKind == 2 {
					baseXG = 0.089
				}
				shotXG = baseXG * math.Pow(10.0, (matchEdge*0.60+(finishSkill-80.0)*0.52)/76.0)
				shotXG = clampFloat(shotXG*(0.38+rngMatch.Float64()*1.46)*shotXGMult, 0.03, 0.50)
			}

			if attTeamIdx == 0 {
				shotsA++
				xgA += shotXG
			} else {
				shotsB++
				xgB += shotXG
			}

			var onTargetProb float64
			if isPenalty {
				penSkill := 0.50*shooterSho + 0.50*shooterCmp
				onTargetProb = clampFloat(0.86+(penSkill-80.0)*0.0035, 0.74, 0.95)
			} else if isFreeKick {
				fkSkill := 0.76*shooterSet + 0.14*shooterSho + 0.10*effStat(shooter.PAS, shooter.PositionFit)
				onTargetProb = clampFloat(0.36+(fkSkill-72.0)*0.0065+shotXG*0.35-attFat*0.004, 0.22, 0.72)
			} else {
				onTargetProb = clampFloat(0.36+(finishSkill-72.0)*0.006+shotXG*0.35-attFat*0.004, 0.22, 0.70)
			}
			onTarget := rngMatch.Float64() <= onTargetProb
			if !onTarget {
				if isPenalty && penIncidentIdx >= 0 {
					matchIncidents[penIncidentIdx].Outcome = "missed"
				}
				if collectShotsThisGame && len(shotMap) < 72 && rngMatch.Float64() < 0.45 {
					shotMap = append(shotMap, ShotPoint{
						X: math.Round(shotX*10) / 10, Y: math.Round(shotY*10) / 10,
						TeamIndex: attTeamIdx, IsGoal: false, OnTarget: false, Minute: minute, GoalType: goalType,
					})
				}
				continue
			}

			if attTeamIdx == 0 {
				sotA++
			} else {
				sotB++
			}

			baseConvert := clampFloat(shotXG/onTargetProb, 0.10, 0.92)
			effectiveGK := clampFloat(defProf.keeperStop+defGKForm-defFat*0.22, 26, 99)
			gkDelta := effectiveGK - 83.0
			keeperFactor := math.Exp(-gkDelta / 36.0)
			if defProf.gkIdx < 0 {
				keeperFactor = 1.85
			}
			goalProb := clampFloat(baseConvert*keeperFactor, 0.05, 0.94)

			scored := rngMatch.Float64() < goalProb
			if collectShotsThisGame && len(shotMap) < 72 && (scored || rngMatch.Float64() < 0.70) {
				shotMap = append(shotMap, ShotPoint{
					X: math.Round(shotX*10) / 10, Y: math.Round(shotY*10) / 10,
					TeamIndex: attTeamIdx, IsGoal: scored, OnTarget: true, Minute: minute, GoalType: goalType,
				})
			}

			if !scored {
				if isPenalty && penIncidentIdx >= 0 {
					matchIncidents[penIncidentIdx].Outcome = "saved"
				}
				if defProf.gkIdx >= 0 {
					gk := defTeam.Players[defProf.gkIdx]
					statsMap[gk.ID].stat.Saves++
					if attTeamIdx == 0 {
						savesB++
						if shotXG >= 0.22 {
							bigSavesB++
						}
					} else {
						savesA++
						if shotXG >= 0.22 {
							bigSavesA++
						}
					}
					saveBonus := 0.22
					if shotXG >= 0.22 || isPenalty {
						saveBonus = 0.42
					}
					matchRatings[gk.ID] += saveBonus
				}
				continue
			}

			if isPenalty && penIncidentIdx >= 0 {
				matchIncidents[penIncidentIdx].Outcome = "scored"
			}
			// GOAL SCORED!
			recordHeat(attTeamIdx, shotX, shotY, 2.2)
			if minute >= 75 {
				lateGoalScored = true
			}

			periodIdx := (minute - 1) / 15
			if periodIdx < 0 {
				periodIdx = 0
			} else if periodIdx > 5 {
				periodIdx = 5
			}

			if attTeamIdx == 0 {
				goalsA++
				goalsByPeriod[periodIdx].GoalsA++
				if !isPenalty {
					laneDuelScoreA[activeLane] += 2
				}
				if minute >= 65 && staminaB < 55.0 {
					concededLateGassedB++
					if staminaA >= 65.0 {
						scoredLateFreshA++
					}
				}
				switch goalType {
				case "Counter":
					summaryA.GoalStyles.Counter++
				case "Header":
					summaryA.GoalStyles.Header++
				case "Free Kick":
					summaryA.GoalStyles.FreeKick++
				case "Pen":
					summaryA.GoalStyles.Penalty++
				default:
					summaryA.GoalStyles.OpenPlay++
				}
				if rngMatch.Float64() < 0.72 {
					momentumA = clampFloat(momentumA+3.2, -7.5, 7.5)
					momentumB = clampFloat(momentumB-1.8, -7.5, 7.5)
				} else {
					momentumB = clampFloat(momentumB+2.4, -7.5, 7.5)
				}
			} else {
				goalsB++
				goalsByPeriod[periodIdx].GoalsB++
				if !isPenalty {
					laneDuelScoreB[activeLane] += 2
				}
				if minute >= 65 && staminaA < 55.0 {
					concededLateGassedA++
					if staminaB >= 65.0 {
						scoredLateFreshB++
					}
				}
				switch goalType {
				case "Counter":
					summaryB.GoalStyles.Counter++
				case "Header":
					summaryB.GoalStyles.Header++
				case "Free Kick":
					summaryB.GoalStyles.FreeKick++
				case "Pen":
					summaryB.GoalStyles.Penalty++
				default:
					summaryB.GoalStyles.OpenPlay++
				}
				if rngMatch.Float64() < 0.72 {
					momentumB = clampFloat(momentumB+3.2, -7.5, 7.5)
					momentumA = clampFloat(momentumA-1.8, -7.5, 7.5)
				} else {
					momentumA = clampFloat(momentumA+2.4, -7.5, 7.5)
				}
			}

			statsMap[shooter.ID].stat.Goals++
			matchRatings[shooter.ID] += 1.12

			ev := GoalEvent{
				Minute:     minute,
				TeamIndex:  attTeamIdx,
				ScorerID:   shooter.ID,
				ScorerName: shooter.Name,
				GoalType:   goalType,
			}

			if assisterIdx >= 0 && rngMatch.Float64() < 0.78 {
				assister := attTeam.Players[assisterIdx]
				statsMap[assister.ID].stat.Assists++
				matchRatings[assister.ID] += 0.62
				ev.AssistID = assister.ID
				ev.AssistName = assister.Name
				ckA := normalizeClubKey(shooter.Club, shooter.Nation)
				ckB := normalizeClubKey(assister.Club, assister.Nation)
				nkA := normalizeNationKey(shooter.Nation)
				nkB := normalizeNationKey(assister.Nation)
				sameClub := ckA != "" && ckA == ckB
				sameNation := nkA != "" && nkA == nkB
				switch {
				case sameClub && sameNation:
					ev.ChemLinkKind = "perfect"
					ev.ChemLinkBonus = 7
					ev.ChemLinkLabel = fmt.Sprintf("%s + %s", strings.TrimSuffix(shooter.Club, " Legends"), shooter.Nation)
				case sameClub:
					ev.ChemLinkKind = "club"
					ev.ChemLinkBonus = 3
					ev.ChemLinkLabel = strings.TrimSuffix(shooter.Club, " Legends")
				case sameNation:
					ev.ChemLinkKind = "country"
					ev.ChemLinkBonus = 3
					ev.ChemLinkLabel = shooter.Nation
				}
			}

			if defProf.gkIdx >= 0 {
				matchRatings[defTeam.Players[defProf.gkIdx].ID] -= 0.26
			}
			for _, dp := range defTeam.Players {
				if dp.AssignedRole == RoleDEF {
					matchRatings[dp.ID] -= 0.12
				}
			}

			matchGoals = append(matchGoals, ev)
		}

		if hadChaosThisMatch || lateGoalScored {
			lateOrChaosMatches++
		}

		for nextCheckpoint < 7 {
			staminaSumA[nextCheckpoint] += staminaA
			staminaSumB[nextCheckpoint] += staminaB
			nextCheckpoint++
		}
		totalEndStaminaA += staminaA
		totalEndStaminaB += staminaB

		possPctA := int(math.Round(float64(phasesA) / float64(totalPhases) * 100.0))
		possPctB := 100 - possPctA
		totalPossA += float64(possPctA)

		summaryA.GoalsFor += goalsA
		summaryA.GoalsAgainst += goalsB
		summaryA.ShotsFor += shotsA
		summaryA.ShotsOnTarget += sotA
		summaryA.TotalXG += xgA

		summaryB.GoalsFor += goalsB
		summaryB.GoalsAgainst += goalsA
		summaryB.ShotsFor += shotsB
		summaryB.ShotsOnTarget += sotB
		summaryB.TotalXG += xgB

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

		applyResultAndCleanSheet := func(players []ResolvedPlayer, gkIdx int, won, drew bool, conceded int) {
			resBonus := -0.28
			if won {
				resBonus = 0.42
			} else if drew {
				resBonus = 0.06
			}
			for i, p := range players {
				matchRatings[p.ID] += resBonus
				if conceded == 0 {
					if i == gkIdx {
						statsMap[p.ID].stat.CleanSheets++
						matchRatings[p.ID] += 0.85
					} else if p.AssignedRole == RoleDEF {
						statsMap[p.ID].stat.CleanSheets++
						matchRatings[p.ID] += 0.55
					} else if p.AssignedPos == "CDM" {
						statsMap[p.ID].stat.CleanSheets++
						matchRatings[p.ID] += 0.30
					}
				}
			}
		}
		applyResultAndCleanSheet(teamA.Players, profA.gkIdx, goalsA > goalsB, goalsA == goalsB, goalsB)
		applyResultAndCleanSheet(teamB.Players, profB.gkIdx, goalsB > goalsA, goalsA == goalsB, goalsA)

		margin := goalsA - goalsB
		if margin < 0 {
			margin = -margin
		}
		if margin > biggestMargin {
			biggestMargin = margin
			if goalsA >= goalsB {
				biggestWinText = fmt.Sprintf("%s %d–%d %s (Game #%d)", teamA.Name, goalsA, goalsB, teamB.Name, g)
				biggestWinAr = fmt.Sprintf("%s %d–%d %s (ماتش #%d)", teamA.Name, goalsA, goalsB, teamB.Name, g)
			} else {
				biggestWinText = fmt.Sprintf("%s %d–%d %s (Game #%d)", teamB.Name, goalsB, goalsA, teamA.Name, g)
				biggestWinAr = fmt.Sprintf("%s %d–%d %s (ماتش #%d)", teamB.Name, goalsB, goalsA, teamA.Name, g)
			}
		}

		// Track wildest match (highest total goals + drama bonus)
		dramaScore := (goalsA+goalsB)*10 + len(matchIncidents)*4
		if lateGoalScored {
			dramaScore += 5
		}
		if dramaScore > wildestScore {
			wildestScore = dramaScore
			wildestMatchText = fmt.Sprintf("%s %d–%d %s (Game #%d)", teamA.Name, goalsA, goalsB, teamB.Name, g)
			wildestMatchAr = fmt.Sprintf("%s %d–%d %s (ماتش #%d)", teamA.Name, goalsA, goalsB, teamB.Name, g)
		}

		if goalsA > goalsB {
			seriesFormA = clampFloat(seriesFormA+0.50, -1.0, 1.0)
			seriesFormB = clampFloat(seriesFormB-0.50, -1.0, 1.0)
		} else if goalsB > goalsA {
			seriesFormA = clampFloat(seriesFormA-0.50, -1.0, 1.0)
			seriesFormB = clampFloat(seriesFormB+0.50, -1.0, 1.0)
		}

		if cfg.DynamicElo {
			expectedA := EloExpectedScore(liveEloA, liveEloB)
			kFactor := 16.0 * goalDiffMultiplier(goalsA-goalsB)
			delta := kFactor * (actualA - expectedA)
			revA := 0.05 * (liveEloA - teamA.Ratings.Overall)
			revB := 0.05 * (liveEloB - teamB.Ratings.Overall)
			liveEloA = math.Round((liveEloA+delta-revA)*10) / 10
			liveEloB = math.Round((liveEloB-delta-revB)*10) / 10
		}

		// Deterministic slice-order MOTM selection (never relies on map iteration order)
		motmID := ""
		motmName := ""
		motmRating := -1.0
		for _, id := range orderedIDs {
			r := clampFloat(matchRatings[id], 3.5, 10.0)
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

		// Update streak, clean-sheet streak, lead-team & Elo swing trackers (pure deterministic inspection)
		prevNonTiedLead := lastNonTiedLead
		prevStreakTeam, prevStreakCount := winStreakTeam, winStreakCount
		if goalsA > goalsB {
			if winStreakTeam == 0 {
				winStreakCount++
			} else {
				winStreakTeam = 0
				winStreakCount = 1
			}
		} else if goalsB > goalsA {
			if winStreakTeam == 1 {
				winStreakCount++
			} else {
				winStreakTeam = 1
				winStreakCount = 1
			}
		} else {
			winStreakTeam = -1
			winStreakCount = 0
		}
		if goalsB == 0 {
			csStreakA++
		} else {
			csStreakA = 0
		}
		if goalsA == 0 {
			csStreakB++
		} else {
			csStreakB = 0
		}
		if summaryA.Wins > summaryB.Wins {
			seriesLeadTeam = 0
		} else if summaryB.Wins > summaryA.Wins {
			seriesLeadTeam = 1
		} else {
			seriesLeadTeam = -1
		}
		if seriesLeadTeam != -1 {
			lastNonTiedLead = seriesLeadTeam
		}
		eloTrackA[g] = liveEloA
		lookback := g - 6
		if lookback < 0 {
			lookback = 0
		}
		eloWindowDeltaA := liveEloA - eloTrackA[lookback]
		hasEloWindow := g >= 2

		duelWinnerTeam := -1
		duelAttacker, duelDefender := "", ""
		duelLaneEn, duelLaneAr := "", ""
		duelEdge := 0
		for lane := 0; lane < 3; lane++ {
			diff := laneDuelScoreA[lane] - laneDuelScoreB[lane]
			absDiff := diff
			if absDiff < 0 {
				absDiff = -absDiff
			}
			if absDiff > duelEdge {
				duelEdge = absDiff
				duelLaneEn, duelLaneAr = laneNames(lane)
				if diff > 0 {
					duelWinnerTeam = 0
					pair := laneMatchups.A[lane]
					if pair.KeyAttIdx >= 0 && pair.KeyAttIdx < len(teamA.Players) {
						duelAttacker = teamA.Players[pair.KeyAttIdx].Name
					}
					if pair.KeyDefIdx >= 0 && pair.KeyDefIdx < len(teamB.Players) {
						duelDefender = teamB.Players[pair.KeyDefIdx].Name
					}
				} else {
					duelWinnerTeam = 1
					pair := laneMatchups.B[lane]
					if pair.KeyAttIdx >= 0 && pair.KeyAttIdx < len(teamB.Players) {
						duelAttacker = teamB.Players[pair.KeyAttIdx].Name
					}
					if pair.KeyDefIdx >= 0 && pair.KeyDefIdx < len(teamA.Players) {
						duelDefender = teamA.Players[pair.KeyDefIdx].Name
					}
				}
			}
		}

		var matchShootout *PenaltyShootout
		if n == 1 && goalsA == goalsB {
			matchShootout = simulatePenaltyShootout(teamA, teamB, profA, profB, cfg.Seed)
			if matchShootout.WinnerIndex == 0 {
				summaryA.Wins = 1
				summaryB.Losses = 1
				summaryA.Draws = 0
				summaryB.Draws = 0
			} else {
				summaryB.Wins = 1
				summaryA.Losses = 1
				summaryA.Draws = 0
				summaryB.Draws = 0
			}
		}

		drama := analyzeMatchDrama(goalsA, goalsB, matchGoals, matchIncidents)
		matchCards := collectMatchEventCards(matchEventContext{
			Seed:                cfg.Seed,
			GameNumber:          g,
			NumGames:            n,
			DynamicElo:          cfg.DynamicElo,
			TeamA:               teamA,
			TeamB:               teamB,
			TacticA:             tacticA,
			TacticB:             tacticB,
			ScoreA:              goalsA,
			ScoreB:              goalsB,
			XGA:                 xgA,
			XGB:                 xgB,
			HalftimeXGA:         htXGA,
			HalftimeXGB:         htXGB,
			Shootout:            matchShootout,
			EloABefore:          eloABefore,
			EloBBefore:          eloBBefore,
			EloAAfter:           liveEloA,
			EloBAfter:           liveEloB,
			EloWindowDeltaA:     eloWindowDeltaA,
			HasEloWindow:        hasEloWindow,
			SavesA:              savesA,
			SavesB:              savesB,
			BigSavesA:           bigSavesA,
			BigSavesB:           bigSavesB,
			GKNameA:             gkNameA,
			GKNameB:             gkNameB,
			CaptainImpactA:      capImpactA,
			CaptainImpactB:      capImpactB,
			CaptainNameA:        capNameA,
			CaptainNameB:        capNameB,
			GKSwingHotHand:      gkSwingHotHand,
			GKSwingTeam:         gkSwingTeam,
			PrevLeadTeam:        prevNonTiedLead,
			NewLeadTeam:         seriesLeadTeam,
			PrevStreakTeam:      prevStreakTeam,
			PrevStreakCount:     prevStreakCount,
			NewStreakTeam:       winStreakTeam,
			NewStreakCount:      winStreakCount,
			CSStreakA:           csStreakA,
			CSStreakB:           csStreakB,
			EndStaminaA:         staminaA,
			EndStaminaB:         staminaB,
			ConcededLateGassedA: concededLateGassedA,
			ConcededLateGassedB: concededLateGassedB,
			ScoredLateFreshA:    scoredLateFreshA,
			ScoredLateFreshB:    scoredLateFreshB,
			DuelWinnerTeam:      duelWinnerTeam,
			DuelAttacker:        duelAttacker,
			DuelDefender:        duelDefender,
			DuelLaneEn:          duelLaneEn,
			DuelLaneAr:          duelLaneAr,
			DuelEdge:            duelEdge,
			Goals:               matchGoals,
			Incidents:           matchIncidents,
		}, drama, &lastEloSwingGame)
		eventCandidates = append(eventCandidates, matchCards...)

		if g == 1 || g%cpStep == 0 || g == n {
			checkpoints = append(checkpoints, SeriesCheckpoint{
				Game:        g,
				WinsA:       summaryA.Wins,
				WinsB:       summaryB.Wins,
				Draws:       summaryA.Draws,
				GoalsA:      summaryA.GoalsFor,
				GoalsB:      summaryB.GoalsFor,
				EloA:        math.Round(liveEloA),
				EloB:        math.Round(liveEloB),
				StaminaA:    math.Round(staminaA*10) / 10,
				StaminaB:    math.Round(staminaB*10) / 10,
				StreakTeam:  winStreakTeam,
				StreakCount: winStreakCount,
				LeadTeam:    seriesLeadTeam,
			})
		}

		keepSample := n <= 25 || g <= 10 || g > n-15
		inMidRange := n > 25 && g > 10 && g <= n-15
		midScore := dramaScore + drama.MajorIncidentCnt*2
		if drama.HasComeback {
			midScore += 10
		}
		if drama.HasHatTrick {
			midScore += 8
		}
		if drama.HasLateDecisive {
			midScore += 8
		}
		midTie := splitMix64(uint64(cfg.Seed) ^ uint64(g))
		qualifiesMid := false
		if inMidRange {
			if len(midDrama) < 4 {
				qualifiesMid = true
			} else {
				worstIdx := 0
				for i := 1; i < len(midDrama); i++ {
					if midDrama[i].score < midDrama[worstIdx].score ||
						(midDrama[i].score == midDrama[worstIdx].score && midDrama[i].tie < midDrama[worstIdx].tie) {
						worstIdx = i
					}
				}
				if midScore > midDrama[worstIdx].score ||
					(midScore == midDrama[worstIdx].score && midTie > midDrama[worstIdx].tie) {
					qualifiesMid = true
				}
			}
		}

		if keepSample || qualifiesMid || g == 1 {
			sort.Slice(matchGoals, func(i, j int) bool {
				return matchGoals[i].Minute < matchGoals[j].Minute
			})
			sort.Slice(matchIncidents, func(i, j int) bool {
				return matchIncidents[i].Minute < matchIncidents[j].Minute
			})
			mr := MatchResult{
				GameNumber:       g,
				ScoreA:           goalsA,
				ScoreB:           goalsB,
				EloAAfter:        math.Round(liveEloA),
				EloBAfter:        math.Round(liveEloB),
				PossessionA:      possPctA,
				PossessionB:      possPctB,
				ShotsA:           shotsA,
				ShotsB:           shotsB,
				ShotsOnTargetA:   sotA,
				ShotsOnTargetB:   sotB,
				XGA:              math.Round(xgA*100) / 100,
				XGB:              math.Round(xgB*100) / 100,
				EndStaminaA:      int(math.Round(staminaA)),
				EndStaminaB:      int(math.Round(staminaB)),
				HalftimeScoreA:   htScoreA,
				HalftimeScoreB:   htScoreB,
				HalftimeShotsA:   htShotsA,
				HalftimeShotsB:   htShotsB,
				HalftimeXGA:      math.Round(htXGA*100) / 100,
				HalftimeXGB:      math.Round(htXGB*100) / 100,
				HalftimeStaminaA: htStamA,
				HalftimeStaminaB: htStamB,
				Venue:            venue,
				Goals:            matchGoals,
				Events:           matchIncidents,
				Shootout:         matchShootout,
				MVPName:          motmName,
				MVPRating:        math.Round(motmRating*10) / 10,
			}
			if g == 1 {
				headlineMatch = mr
			}
			if keepSample {
				sampleMatches = append(sampleMatches, mr)
			} else if qualifiesMid {
				if len(midDrama) < 4 {
					midDrama = append(midDrama, midDramaCand{score: midScore, tie: midTie, match: mr})
				} else {
					worstIdx := 0
					for i := 1; i < len(midDrama); i++ {
						if midDrama[i].score < midDrama[worstIdx].score ||
							(midDrama[i].score == midDrama[worstIdx].score && midDrama[i].tie < midDrama[worstIdx].tie) {
							worstIdx = i
						}
					}
					midDrama[worstIdx] = midDramaCand{score: midScore, tie: midTie, match: mr}
				}
			}
		}
	}

	// Merge top 4 mid-series drama matches into SampleMatches, deduped and sorted by GameNumber.
	if len(midDrama) > 0 {
		seenGames := make(map[int]bool, len(sampleMatches)+len(midDrama))
		merged := make([]MatchResult, 0, len(sampleMatches)+len(midDrama))
		for _, mr := range sampleMatches {
			if !seenGames[mr.GameNumber] {
				seenGames[mr.GameNumber] = true
				merged = append(merged, mr)
			}
		}
		for _, cand := range midDrama {
			if !seenGames[cand.match.GameNumber] {
				seenGames[cand.match.GameNumber] = true
				merged = append(merged, cand.match)
			}
		}
		sort.Slice(merged, func(i, j int) bool {
			return merged[i].GameNumber < merged[j].GameNumber
		})
		sampleMatches = merged
	}

	// Blend deterministic formation & tactical positional touch footprint so heatmaps reflect
	// genuine full-pitch football shape (wing corridors, half-spaces, midfield pivot, pressing height).
	addFormationFootprint := func(teamIdx int, tm ResolvedTeam, tac string, raw []float64) {
		totalPhase := 0.0
		for _, v := range raw {
			totalPhase += v
		}
		if totalPhase <= 0 || len(tm.Players) == 0 {
			return
		}
		yShift := 0.0
		switch tac {
		case TacticHighPress:
			yShift = 10.0
		case TacticAllOutAttack:
			yShift = 13.0
		case TacticParkTheBus:
			yShift = -9.0
		case TacticCounter:
			yShift = -3.0
		}
		dir := 1.0
		if teamIdx == 1 {
			dir = -1.0
		}
		// Keep formation footprint subtle (~16% of phase activity) and weighted by each player's
		// real involvement (passing/dribbling + role) so stronger flanks naturally run hotter!
		baseUnit := (totalPhase * 0.16) / float64(len(tm.Players))
		for _, p := range tm.Players {
			roleMult := 1.0
			switch p.AssignedRole {
			case RoleGK:
				roleMult = 0.28
			case RoleMID:
				roleMult = 1.15
			case RoleDEF:
				roleMult = 0.78
			case RoleFWD:
				roleMult = 1.08
			}
			// Let higher-rated playmakers/wingers carry more touch volume on their side of the pitch
			involvement := 0.72 + clampFloat((float64(p.PAS+p.DRI)/2.0-68.0)/45.0, 0.0, 0.65)
			px := clampFloat(p.X, 6, 94)
			py := p.Y
			if p.AssignedRole != RoleGK {
				py = clampFloat(p.Y+dir*yShift, 8, 92)
			}
			recordHeat(teamIdx, px, py, baseUnit*roleMult*involvement)
			// Outfield wingers & fullbacks also create touches further up their flank channel
			if p.AssignedRole != RoleGK && (px < 30 || px > 70) {
				advY := clampFloat(py+dir*14.0, 10, 90)
				recordHeat(teamIdx, px, advY, baseUnit*0.42*involvement)
			}
		}
	}
	addFormationFootprint(0, teamA, tacticA, heatA)
	addFormationFootprint(1, teamB, tacticB, heatB)

	// Normalize pitch heatmaps to 0..1 with crisp football contrast
	normHeat := func(raw []float64) []float64 {
		maxVal := 0.0
		for _, v := range raw {
			if v > maxVal {
				maxVal = v
			}
		}
		out := make([]float64, len(raw))
		if maxVal <= 0 {
			return out
		}
		for i, v := range raw {
			scaled := math.Pow(clampFloat(v/maxVal, 0, 1), 0.96)
			out[i] = math.Round(scaled*1000) / 1000
		}
		return out
	}
	normHeatA := normHeat(heatA)
	normHeatB := normHeat(heatB)

	staminaCurve := make([]StaminaPoint, 7)
	for i := 0; i < 7; i++ {
		staminaCurve[i] = StaminaPoint{
			Minute:   staminaMinutes[i],
			StaminaA: math.Round((staminaSumA[i]/float64(n))*10) / 10,
			StaminaB: math.Round((staminaSumB[i]/float64(n))*10) / 10,
		}
	}

	summaryA.EndElo = math.Round(liveEloA)
	summaryB.EndElo = math.Round(liveEloB)
	summaryA.WinRate = math.Round(float64(summaryA.Wins)/float64(n)*1000) / 10
	summaryB.WinRate = math.Round(float64(summaryB.Wins)/float64(n)*1000) / 10
	summaryA.AvgPossession = math.Round((totalPossA/float64(n))*10) / 10
	summaryB.AvgPossession = math.Round((100.0-summaryA.AvgPossession)*10) / 10
	summaryA.TotalXG = math.Round(summaryA.TotalXG*10) / 10
	summaryB.TotalXG = math.Round(summaryB.TotalXG*10) / 10
	summaryA.AvgEndStamina = math.Round((totalEndStaminaA/float64(n))*10) / 10
	summaryB.AvgEndStamina = math.Round((totalEndStaminaB/float64(n))*10) / 10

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
		(summaryB.Wins == summaryA.Wins && gdB == gdA && summaryB.GoalsFor > summaryB.GoalsFor) {
		winnerIdx = 1
		winnerName = summaryB.Name
	}

	// Deterministic player stat finalization
	allStats := make([]PlayerTournamentStats, 0, len(orderedIDs))
	for _, id := range orderedIDs {
		acc := statsMap[id]
		if acc.stat.Games > 0 {
			acc.stat.AvgRating = math.Round((acc.ratingTotal/float64(acc.stat.Games))*100) / 100
		}
		allStats = append(allStats, acc.stat)
	}

	var goldenBoot, playmaker, goldenGlove, mvp *PlayerTournamentStats

	scorers := append([]PlayerTournamentStats(nil), allStats...)
	sort.Slice(scorers, func(i, j int) bool {
		if scorers[i].Goals != scorers[j].Goals {
			return scorers[i].Goals > scorers[j].Goals
		}
		if scorers[i].Assists != scorers[j].Assists {
			return scorers[i].Assists > scorers[j].Assists
		}
		if scorers[i].AvgRating != scorers[j].AvgRating {
			return scorers[i].AvgRating > scorers[j].AvgRating
		}
		return scorers[i].PlayerID < scorers[j].PlayerID
	})
	if len(scorers) > 0 && scorers[0].Goals > 0 {
		gb := scorers[0]
		goldenBoot = &gb
	}

	topScorers := make([]PlayerTournamentStats, 0, 8)
	for _, s := range scorers {
		if s.Goals > 0 && len(topScorers) < 8 {
			topScorers = append(topScorers, s)
		}
	}

	assisters := append([]PlayerTournamentStats(nil), allStats...)
	sort.Slice(assisters, func(i, j int) bool {
		if assisters[i].Assists != assisters[j].Assists {
			return assisters[i].Assists > assisters[j].Assists
		}
		if assisters[i].AvgRating != assisters[j].AvgRating {
			return assisters[i].AvgRating > assisters[j].AvgRating
		}
		return assisters[i].PlayerID < assisters[j].PlayerID
	})
	if len(assisters) > 0 && assisters[0].Assists > 0 {
		pm := assisters[0]
		playmaker = &pm
	}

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
		if keepers[i].AvgRating != keepers[j].AvgRating {
			return keepers[i].AvgRating > keepers[j].AvgRating
		}
		return keepers[i].PlayerID < keepers[j].PlayerID
	})
	if len(keepers) > 0 {
		gg := keepers[0]
		goldenGlove = &gg
	}

	sort.Slice(allStats, func(i, j int) bool {
		if allStats[i].AvgRating != allStats[j].AvgRating {
			return allStats[i].AvgRating > allStats[j].AvgRating
		}
		if allStats[i].MotmAwards != allStats[j].MotmAwards {
			return allStats[i].MotmAwards > allStats[j].MotmAwards
		}
		return allStats[i].PlayerID < allStats[j].PlayerID
	})
	if len(allStats) > 0 {
		best := allStats[0]
		mvp = &best
	}

	highlights := buildSimHighlights(
		venue, teamA, teamB, summaryA, summaryB, headlineMatch, winnerIdx, winnerName,
		wildestMatchText, wildestMatchAr, biggestWinText, biggestWinAr,
		math.Round((float64(lateOrChaosMatches)/float64(n))*1000)/10,
		totalRedCards, totalPenalties, totalInjuries, totalGKSwings,
	)

	eventCards := selectSeriesEventCards(eventCandidates, n, cfg.Seed)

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
		Checkpoints:    checkpoints,
		EventCards:     eventCards,
		BiggestWin:     biggestWinText,
		Highlights:     highlights,
		HeatmapCols:    hmCols,
		HeatmapRows:    hmRows,
		HeatmapA:       normHeatA,
		HeatmapB:       normHeatB,
		ShotMap:        shotMap,
		StaminaCurve:   staminaCurve,
		GoalsByPeriod:  goalsByPeriod,
		Shootout:       headlineMatch.Shootout,
	}
}

func buildSimHighlights(
	venue string,
	teamA, teamB ResolvedTeam,
	sumA, sumB TeamTournamentSummary,
	headline MatchResult,
	winnerIdx int,
	winnerName string,
	wildestEn, wildestAr, marginEn, marginAr string,
	lateOrChaosRate float64,
	redCards, penalties, injuries, gkSwings int,
) SimHighlights {
	// Beat 1: Biggest Unit Edge (ATT_CHEM vs opposing DEF_CHEM)
	diffA := teamA.Ratings.AttChem - teamB.Ratings.DefChem
	diffB := teamB.Ratings.AttChem - teamA.Ratings.DefChem
	var unitEn, unitAr string
	if diffA >= diffB && diffA >= 4 {
		unitEn = fmt.Sprintf("%s Attack Chem (%d) exploited %s Defense Chem (%d)", teamA.Name, teamA.Ratings.AttChem, teamB.Name, teamB.Ratings.DefChem)
		unitAr = fmt.Sprintf("تناغم هجوم %s (%d) تفوّق على دفاع %s (%d)", teamA.Name, teamA.Ratings.AttChem, teamB.Name, teamB.Ratings.DefChem)
	} else if diffB > diffA && diffB >= 4 {
		unitEn = fmt.Sprintf("%s Attack Chem (%d) exploited %s Defense Chem (%d)", teamB.Name, teamB.Ratings.AttChem, teamA.Name, teamA.Ratings.DefChem)
		unitAr = fmt.Sprintf("تناغم هجوم %s (%d) تفوّق على دفاع %s (%d)", teamB.Name, teamB.Ratings.AttChem, teamA.Name, teamA.Ratings.DefChem)
	} else if teamA.Ratings.Overall >= teamB.Ratings.Overall {
		unitEn = fmt.Sprintf("Tight tactical duel · %s edged midfield control (ATT %d / DEF %d)", teamA.Name, teamA.Ratings.AttChem, teamA.Ratings.DefChem)
		unitAr = fmt.Sprintf("معركة تكتيكية متقاربة · %s حسم السيطرة (هجوم %d / دفاع %d)", teamA.Name, teamA.Ratings.AttChem, teamA.Ratings.DefChem)
	} else {
		unitEn = fmt.Sprintf("Tight tactical duel · %s edged midfield control (ATT %d / DEF %d)", teamB.Name, teamB.Ratings.AttChem, teamB.Ratings.DefChem)
		unitAr = fmt.Sprintf("معركة تكتيكية متقاربة · %s حسم السيطرة (هجوم %d / دفاع %d)", teamB.Name, teamB.Ratings.AttChem, teamB.Ratings.DefChem)
	}

	// Beat 2: Sharpest Turning Point
	var turnEn, turnAr string
	if len(headline.Events) > 0 {
		ev := headline.Events[len(headline.Events)-1]
		turnEn = ev.DetailEn
		turnAr = ev.DetailAr
	} else if len(headline.Goals) > 0 {
		lastG := headline.Goals[len(headline.Goals)-1]
		turnEn = fmt.Sprintf("%d' Decisive strike by %s", lastG.Minute, lastG.ScorerName)
		turnAr = fmt.Sprintf("د%d هدف حاسم بتوقيع %s", lastG.Minute, lastG.ScorerName)
	} else {
		turnEn = fmt.Sprintf("Goalkeepers stole the show in a cagey %d–%d battle", headline.ScoreA, headline.ScoreB)
		turnAr = fmt.Sprintf("حراس المرمى خطفوا الأضواء في مواجهة تكتيكية %d–%d", headline.ScoreA, headline.ScoreB)
	}

	// Beat 3: Verdict
	var verdictEn, verdictAr string
	if winnerIdx == 0 {
		verdictEn = fmt.Sprintf("%s take the crown (%.1f%% win rate · %d–%d goals)", sumA.Name, sumA.WinRate, sumA.GoalsFor, sumB.GoalsFor)
		verdictAr = fmt.Sprintf("%s يحسم اللقب (نسبة فوز %.1f%% · أهداف %d–%d)", sumA.Name, sumA.WinRate, sumA.GoalsFor, sumB.GoalsFor)
	} else if winnerIdx == 1 {
		verdictEn = fmt.Sprintf("%s take the crown (%.1f%% win rate · %d–%d goals)", sumB.Name, sumB.WinRate, sumB.GoalsFor, sumA.GoalsFor)
		verdictAr = fmt.Sprintf("%s يحسم اللقب (نسبة فوز %.1f%% · أهداف %d–%d)", sumB.Name, sumB.WinRate, sumB.GoalsFor, sumA.GoalsFor)
	} else {
		verdictEn = fmt.Sprintf("%s · nothing could separate these two XIs!", winnerName)
		verdictAr = fmt.Sprintf("تعادل تام · مفيش حاجة قدرت تفرق بين التشكيلتين!")
	}

	// Chemistry edge summary
	chemDelta := (teamA.Ratings.AttChem + teamA.Ratings.DefChem) - (teamB.Ratings.AttChem + teamB.Ratings.DefChem)
	var chemEn, chemAr string
	if chemDelta > 4 {
		chemEn = fmt.Sprintf("%s held the chemistry edge (ATT %d / DEF %d vs %d / %d)", teamA.Name, teamA.Ratings.AttChem, teamA.Ratings.DefChem, teamB.Ratings.AttChem, teamB.Ratings.DefChem)
		chemAr = fmt.Sprintf("%s تفوّق في التناغم (هجوم %d / دفاع %d مقابل %d / %d)", teamA.Name, teamA.Ratings.AttChem, teamA.Ratings.DefChem, teamB.Ratings.AttChem, teamB.Ratings.DefChem)
	} else if chemDelta < -4 {
		chemEn = fmt.Sprintf("%s held the chemistry edge (ATT %d / DEF %d vs %d / %d)", teamB.Name, teamB.Ratings.AttChem, teamB.Ratings.DefChem, teamA.Ratings.AttChem, teamA.Ratings.DefChem)
		chemAr = fmt.Sprintf("%s تفوّق في التناغم (هجوم %d / دفاع %d مقابل %d / %d)", teamB.Name, teamB.Ratings.AttChem, teamB.Ratings.DefChem, teamA.Ratings.AttChem, teamA.Ratings.DefChem)
	} else {
		chemEn = fmt.Sprintf("Balanced chemistry (%d/%d vs %d/%d)", teamA.Ratings.AttChem, teamA.Ratings.DefChem, teamB.Ratings.AttChem, teamB.Ratings.DefChem)
		chemAr = fmt.Sprintf("تناغم متوازن (%d/%d مقابل %d/%d)", teamA.Ratings.AttChem, teamA.Ratings.DefChem, teamB.Ratings.AttChem, teamB.Ratings.DefChem)
	}

	return SimHighlights{
		Venue: venue,
		SingleMatchBeats: []HighlightBeat{
			{Kind: "unit_edge", En: unitEn, Ar: unitAr},
			{Kind: "turning_point", En: turnEn, Ar: turnAr},
			{Kind: "verdict", En: verdictEn, Ar: verdictAr},
		},
		WildestMatch:    wildestEn,
		WildestMatchAr:  wildestAr,
		BiggestMargin:   marginEn,
		BiggestMarginAr: marginAr,
		ChemistryEdge:   chemEn,
		ChemistryEdgeAr: chemAr,
		LateOrChaosRate: lateOrChaosRate,
		RedCards:        redCards,
		Penalties:       penalties,
		Injuries:        injuries,
		GKSwings:        gkSwings,
	}
}
