package main

import (
	"fmt"
	"math"
	"math/rand/v2"
	"sort"
	"strings"
)

// OVRToElo maps a 1..99 overall rating onto a World Football Elo scale.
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
	// Goalkeeper swap is severe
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

// EffectivePlayerElo applies the position-fit adjustment around a replacement baseline (800).
func EffectivePlayerElo(baseElo, fit float64) float64 {
	eff := 800.0 + (baseElo-800.0)*fit
	return math.Round(eff)
}

// ResolveTeams matches scanned players against the catalog and calculates Team/Line Elos.
func ResolveTeams(scan ScanPayload, catalog []CatalogPlayer) MatchupPayload {
	defaultColors := []string{"#1246a0", "#d43232"}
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
		chemTotal, chemPos, chemCountry, chemClub, chemLinks := ComputeTeamChemistry(rt.Players)
		rt.Ratings.Chemistry = chemTotal
		rt.Ratings.ChemPosition = chemPos
		rt.Ratings.ChemCountry = chemCountry
		rt.Ratings.ChemClub = chemClub
		rt.ChemLinks = chemLinks
		teams = append(teams, rt)
	}

	if len(teams) >= 2 {
		ea := EloExpectedScore(teams[0].Ratings.Overall, teams[1].Ratings.Overall)
		teams[0].Ratings.WinProb = math.Round(ea*1000) / 1000
		teams[1].Ratings.WinProb = math.Round((1.0-ea)*1000) / 1000
	}

	return MatchupPayload{Teams: teams}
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
	// Strip trailing "legends" / "(legend)" so e.g. "Arsenal Legends" links with "Arsenal",
	// while ignoring national-team legend buckets like "Brazil Legends" as a club link.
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

// ComputeTeamChemistry evaluates 0..100 Team Chemistry from Position Fit (0..45),
// Shared Country links (0..28), and Shared Club links (0..27), plus visual pitch links.
func ComputeTeamChemistry(players []ResolvedPlayer) (total, posPts, countryPts, clubPts int, links []ChemistryLink) {
	n := len(players)
	if n == 0 {
		return 0, 0, 0, 0, nil
	}

	nationKeys := make([]string, n)
	clubKeys := make([]string, n)
	nationCount := make(map[string]int, n)
	clubCount := make(map[string]int, n)
	fitSum := 0.0

	for i, p := range players {
		fit := p.PositionFit
		if fit <= 0 {
			fit = PositionFitMultiplier(p.NaturalRole, p.AssignedRole, p.NaturalPos, p.AssignedPos)
		}
		fitSum += fit

		nk := normalizeNationKey(p.Nation)
		ck := normalizeClubKey(p.Club, p.Nation)
		nationKeys[i] = nk
		clubKeys[i] = ck
		if nk != "" {
			nationCount[nk]++
		}
		if ck != "" {
			clubCount[ck]++
		}
	}

	// 1. Position Chemistry (0..45)
	avgFit := fitSum / float64(n)
	posFloat := clampFloat(((avgFit-0.50)/0.50)*45.0, 0, 45)

	// 2. Country & Club Chemistry (0..28 and 0..27)
	// Per-player saturation curve: 1 teammate = strong boost, 2 = higher, 3+ = full credit.
	countryCreditSum := 0.0
	clubCreditSum := 0.0
	for i := 0; i < n; i++ {
		if nk := nationKeys[i]; nk != "" {
			mates := nationCount[nk] - 1
			switch {
			case mates >= 3:
				countryCreditSum += 1.0
			case mates == 2:
				countryCreditSum += 0.88
			case mates == 1:
				countryCreditSum += 0.65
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
	clubFloat := clampFloat((clubCreditSum/float64(n))*27.0, 0, 27)

	posPts = int(math.Round(posFloat))
	countryPts = int(math.Round(countryFloat))
	clubPts = int(math.Round(clubFloat))
	total = posPts + countryPts + clubPts
	if total > 100 {
		total = 100
	}

	// 3. Build clean visual Chemistry Links (up to 16 closest/strongest pairs so pitch stays uncluttered)
	type candLink struct {
		link ChemistryLink
		prio int
		dist float64
	}
	cands := make([]candLink, 0, n*2)
	for i := 0; i < n; i++ {
		for j := i + 1; j < n; j++ {
			sameClub := clubKeys[i] != "" && clubKeys[i] == clubKeys[j]
			sameNation := nationKeys[i] != "" && nationKeys[i] == nationKeys[j]
			if !sameClub && !sameNation {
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
				prio = 3
			case sameClub:
				kind = "club"
				label = strings.TrimSuffix(players[i].Club, " Legends")
				prio = 2
			default:
				kind = "country"
				label = players[i].Nation
				prio = 1
			}
			cands = append(cands, candLink{
				link: ChemistryLink{FromIndex: i, ToIndex: j, Kind: kind, Label: label},
				prio: prio,
				dist: dist,
			})
		}
	}
	sort.Slice(cands, func(a, b int) bool {
		if cands[a].prio != cands[b].prio {
			return cands[a].prio > cands[b].prio
		}
		return cands[a].dist < cands[b].dist
	})

	// Allow up to 2 links per player (and 14 total) so visual pitch lines stay crisp
	deg := make([]int, n)
	links = make([]ChemistryLink, 0, 14)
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

	return total, posPts, countryPts, clubPts, links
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

// RecalculateMatchup updates position fits, effective Elos, formations, chemistry, and line Elos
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
		chemTotal, chemPos, chemCountry, chemClub, chemLinks := ComputeTeamChemistry(m.Teams[ti].Players)
		m.Teams[ti].Ratings.Chemistry = chemTotal
		m.Teams[ti].Ratings.ChemPosition = chemPos
		m.Teams[ti].Ratings.ChemCountry = chemCountry
		m.Teams[ti].Ratings.ChemClub = chemClub
		m.Teams[ti].ChemLinks = chemLinks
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

// pickWeightedIndex chooses an index proportional to non-negative weights.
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

// teamTacticalProfile precomputes attribute-driven strengths and per-player event weights
// so every single attribute (PAC, SHO, PAS, DRI, DEF, PHY, GK) directly shapes match flow.
type teamTacticalProfile struct {
	control      float64 // Possession & build-up control (PAS + DRI + midfield shape)
	buildUp      float64 // Chance creation through passing & dribbling
	paceThreat   float64 // Counter-attack threat (forward/winger PAC + DRI)
	aerialThreat float64 // Wing cross / aerial physical threat (PHY + wing PAS + PAC)
	setPiece     float64 // Free kick / corner specialist quality (best PAS + SHO)
	boxDefense   float64 // Positional & physical defending (DEF + PHY + backline shape)
	paceDefense  float64 // Recovery speed against counter-attacks (defender PAC + DEF)
	pressing     float64 // Ball recovery in midfield & defense (DEF + PHY + PAC)
	keeperStop   float64 // Shot-stopping skill (GK stat * PositionFit)
	avgPhy       float64 // Outfield physical fitness & endurance (PHY)
	staminaDrain float64 // Base stamina drained per match phase (higher for low-PHY / short squads)
	gkIdx        int     // Index of goalkeeper in Players (-1 if none)

	// Per-player selection weights for different attacking and defensive events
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
	// Blend baseline floor (35) with fit-scaled attribute so out-of-position players lose sharpness
	return 35.0 + (float64(stat)-35.0)*(0.35+0.65*fit)
}

func buildTeamProfile(team ResolvedTeam) teamTacticalProfile {
	players := team.Players
	n := len(players)
	prof := teamTacticalProfile{
		gkIdx:            -1,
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
		midPasSum, midDriSum, midDefSum, midPhySum, midCnt float64
		fwdPacSum, fwdDriSum, fwdShoSum, fwdPhySum, fwdCnt float64
		defDefSum, defPhySum, defPacSum, defPasSum, defCnt float64
		wingSum, wingCnt                                   float64
		allPasSum, allDriSum, allDefSum, allPacSum         float64
		outPhySum, outPhyCnt                               float64
		bestSetPiece                                       float64
		gkBestScore                                        float64
	)

	for i, p := range players {
		pac := effStat(p.PAC, p.PositionFit)
		sho := effStat(p.SHO, p.PositionFit)
		pas := effStat(p.PAS, p.PositionFit)
		dri := effStat(p.DRI, p.PositionFit)
		def := effStat(p.DEF, p.PositionFit)
		phy := effStat(p.PHY, p.PositionFit)

		allPasSum += pas
		allDriSum += dri
		allDefSum += def
		allPacSum += pac
		if p.AssignedRole != RoleGK {
			outPhySum += phy
			outPhyCnt++
		}

		spSkill := 0.52*sho + 0.48*pas
		if p.AssignedRole != RoleGK && spSkill > bestSetPiece {
			bestSetPiece = spSkill
		}

		if p.AssignedPos == "LW" || p.AssignedPos == "RW" || p.AssignedPos == "LM" || p.AssignedPos == "RM" || p.AssignedPos == "LB" || p.AssignedPos == "RB" {
			wingSum += 0.48*pac + 0.34*pas + 0.18*dri
			wingCnt++
		}

		switch p.AssignedRole {
		case RoleGK:
			gkRaw := float64(p.GK)
			if p.NaturalRole != RoleGK {
				// Outfield player thrown in goal performs far below real keeper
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
			defPacSum += pac
			defPasSum += pas
			defCnt++
		case RoleMID:
			midPasSum += pas
			midDriSum += dri
			midDefSum += def
			midPhySum += phy
			midCnt++
		case RoleFWD:
			fwdPacSum += pac
			fwdDriSum += dri
			fwdShoSum += sho
			fwdPhySum += phy
			fwdCnt++
		}

		// Per-player event weights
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
			roleHeader = 1.35 // CBs go up for corners!
			roleAssist = 0.65
			roleCross = 1.75 // Fullbacks whip in crosses
			roleDef = 3.2
			if p.AssignedPos == "CB" {
				roleCross = 0.25
				roleHeader = 1.75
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

		prof.openPlayShooterW[i] = roleShoot * math.Pow(sho/50.0, 2.2) * (0.7 + 0.3*(dri/80.0)) * fitFactor
		prof.counterShooterW[i] = roleCounter * math.Pow((0.52*pac+0.30*sho+0.18*dri)/50.0, 2.3) * fitFactor
		prof.headerShooterW[i] = roleHeader * math.Pow((0.55*phy+0.45*sho)/50.0, 2.0) * fitFactor
		prof.setPieceTakerW[i] = math.Pow((0.55*sho+0.45*pas)/50.0, 4.2) * fitFactor
		prof.penaltyTakerW[i] = math.Pow(sho/50.0, 5.0) * fitFactor
		if p.AssignedRole == RoleGK {
			prof.setPieceTakerW[i] = 0.001
			prof.penaltyTakerW[i] = 0.001
		}
		prof.assisterW[i] = roleAssist * math.Pow((0.68*pas+0.32*dri)/50.0, 2.1) * fitFactor
		prof.crosserW[i] = roleCross * math.Pow((0.62*pas+0.38*pac)/50.0, 2.0) * fitFactor
		prof.defenderStopW[i] = roleDef * math.Pow((0.55*def+0.25*phy+0.20*pac)/50.0, 2.1) * fitFactor
	}

	nf := float64(n)
	avgAllPas := allPasSum / nf
	avgAllDri := allDriSum / nf
	avgAllDef := allDefSum / nf
	avgAllPac := allPacSum / nf
	avgOutPhy := 72.0
	if outPhyCnt > 0 {
		avgOutPhy = outPhySum / outPhyCnt
	}

	// Midfield averages (fallback gracefully when a line is empty)
	var midPas, midDri, midDef, midPhy float64
	if midCnt > 0 {
		midPas, midDri, midDef, midPhy = midPasSum/midCnt, midDriSum/midCnt, midDefSum/midCnt, midPhySum/midCnt
	} else {
		midPas, midDri, midDef, midPhy = avgAllPas-10, avgAllDri-10, avgAllDef-10, 62
	}

	var fwdPac, fwdDri, fwdSho, fwdPhy float64
	if fwdCnt > 0 {
		fwdPac, fwdDri, fwdSho, fwdPhy = fwdPacSum/fwdCnt, fwdDriSum/fwdCnt, fwdShoSum/fwdCnt, fwdPhySum/fwdCnt
	} else {
		fwdPac, fwdDri, fwdSho, fwdPhy = avgAllPac-8, midDri-8, midPas-12, midPhy-6
	}

	var defDef, defPhy, defPac, defPas float64
	if defCnt > 0 {
		defDef, defPhy, defPac, defPas = defDefSum/defCnt, defPhySum/defCnt, defPacSum/defCnt, defPasSum/defCnt
	} else {
		defDef, defPhy, defPac, defPas = avgAllDef-16, 62, avgAllPac-10, avgAllPas-10
	}

	wingQuality := avgAllPas
	if wingCnt > 0 {
		wingQuality = wingSum / wingCnt
	}

	// Shape modifiers (midfield overload boosts control; thin backline hurts defense)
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

	// Team Chemistry (0..100 from Position + Country + Club) boosts passing cohesion and defensive organization.
	chem := team.Ratings.Chemistry
	if chem <= 0 && n > 0 {
		chem, _, _, _, _ = ComputeTeamChemistry(players)
	}
	chemBoost := clampFloat((float64(chem)-60.0)/9.5, -4.0, 4.5)

	prof.control = clampFloat(0.48*midPas+0.26*midDri+0.14*defPas+0.12*fwdDri+midShape+chemBoost*1.15, 35, 99)
	prof.buildUp = clampFloat(0.36*midPas+0.28*fwdDri+0.24*fwdSho+0.12*midDri+fwdShape+chemBoost*1.05, 35, 99)
	prof.paceThreat = clampFloat(0.56*fwdPac+0.30*fwdDri+0.14*fwdSho+fwdShape*0.5+chemBoost*0.45, 35, 99)
	prof.aerialThreat = clampFloat(0.44*fwdPhy+0.36*wingQuality+0.20*fwdSho+fwdShape*0.4+chemBoost*0.55, 35, 99)
	if bestSetPiece < 45 {
		bestSetPiece = 60
	}
	prof.setPiece = clampFloat(bestSetPiece+chemBoost*0.35, 45, 99)
	prof.boxDefense = clampFloat(0.56*defDef+0.26*defPhy+0.18*midDef+defShape+chemBoost*0.95, 30, 99)
	prof.paceDefense = clampFloat(0.56*defPac+0.34*defDef+0.10*midDef+defShape*0.7+chemBoost*0.65, 30, 99)
	prof.pressing = clampFloat(0.42*midDef+0.26*midPhy+0.18*defDef+0.14*avgAllPac+midShape*0.4+chemBoost*0.85, 30, 99)
	prof.avgPhy = clampFloat(avgOutPhy, 40, 99)

	// Per-phase stamina drain across 34 phases:
	// High-PHY squads (~88) lose ~28% over 90' (finishing ~72%); low-PHY squads (~58) lose ~50% (finishing ~50%).
	// Short-handed squads (< 11 players) work harder and drain faster.
	phyDrainFactor := clampFloat(1.38-(prof.avgPhy-50.0)*0.0155, 0.66, 1.55)
	pressWorkload := 1.0 + clampFloat((prof.pressing-76.0)/90.0, -0.10, 0.14)
	shortSquadFactor := 1.0 + math.Max(0, float64(11-n))*0.045
	prof.staminaDrain = 1.04 * phyDrainFactor * pressWorkload * shortSquadFactor

	if prof.gkIdx >= 0 {
		prof.keeperStop = clampFloat(gkBestScore, 28, 99)
	} else {
		// No goalkeeper on the pitch at all!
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

// SimulateTournament executes N attribute-driven v2 matches and aggregates full tournament awards.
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

	profA := buildTeamProfile(teamA)
	profB := buildTeamProfile(teamB)

	// Unequal squad-size adjustment (e.g. 6v11 realistically penalizes the short-handed side)
	sizeEdgeA := clampFloat(float64(len(teamA.Players)-len(teamB.Players))*4.2, -18.0, 18.0)
	sizeEdgeB := -sizeEdgeA

	liveEloA := teamA.Ratings.Overall
	liveEloB := teamB.Ratings.Overall

	summaryA := TeamTournamentSummary{Name: teamA.Name, Color: teamA.Color, StartElo: liveEloA, Chemistry: teamA.Ratings.Chemistry}
	summaryB := TeamTournamentSummary{Name: teamB.Name, Color: teamB.Color, StartElo: liveEloB, Chemistry: teamB.Ratings.Chemistry}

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

	allPlayersCount := len(teamA.Players) + len(teamB.Players)

	historyStep := 1
	if n > 60 {
		historyStep = n / 60
	}
	eloHistory := []EloPoint{{Game: 0, EloA: liveEloA, EloB: liveEloB}}
	sampleMatches := make([]MatchResult, 0, 25)

	// Spatial Pitch Heat Map (6 cols across width X: 0..100, 8 rows along pitch Y: 0..100)
	// Team A starts top (Y=8..44) and attacks toward Y=100; Team B starts bottom (Y=56..92) and attacks toward Y=0.
	const hmCols = 6
	const hmRows = 8
	heatA := make([]float64, hmCols*hmRows)
	heatB := make([]float64, hmCols*hmRows)
	recordHeat := func(teamIdx int, x, y, weight float64) {
		cx := int(clampFloat(x, 0, 99.9) / 100.0 * float64(hmCols))
		cy := int(clampFloat(y, 0, 99.9) / 100.0 * float64(hmRows))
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
		idx := cy*hmCols + cx
		if teamIdx == 0 {
			heatA[idx] += weight
		} else {
			heatB[idx] += weight
		}
	}

	shotMap := make([]ShotPoint, 0, 72)
	shotSampleStride := 1
	if n > 8 {
		shotSampleStride = n / 8
	}

	// Stamina curve checkpoints across 90 minutes: 0', 15', 30', 45', 60', 75', 90'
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
	totalPossA := 0.0

	for g := 1; g <= n; g++ {
		// Subtle bounded series form momentum when DynamicElo is enabled (±3.5 stat points)
		formA := clampFloat((liveEloA-teamA.Ratings.Overall)/22.0, -3.5, 3.5)
		formB := clampFloat((liveEloB-teamB.Ratings.Overall)/22.0, -3.5, 3.5)

		// Higher entropy: Gaussian matchday form shock (±13.5 max, SD 4.6) + Goalkeeper matchday form (SD 5.2)
		// Produces authentic upsets, cup thrillers, and "keeper on fire" performances!
		matchFormA := clampFloat(rng.NormFloat64()*4.6, -13.5, 13.5)
		matchFormB := clampFloat(rng.NormFloat64()*4.6, -13.5, 13.5)
		gkFormA := clampFloat(rng.NormFloat64()*5.2, -14.0, 14.0)
		gkFormB := clampFloat(rng.NormFloat64()*5.2, -14.0, 14.0)

		sharpA := formA + matchFormA + sizeEdgeA
		sharpB := formB + matchFormB + sizeEdgeB

		// Live match stamina (0..100%) and mid-match momentum swing
		staminaA, staminaB := 100.0, 100.0
		momentumA, momentumB := 0.0, 0.0
		staminaSumA[0] += 100.0
		staminaSumB[0] += 100.0
		nextCheckpoint := 1

		// Track match totals
		var (
			goalsA, goalsB       int
			shotsA, shotsB       int
			sotA, sotB           int
			xgA, xgB             float64
			phasesA, phasesB     int
			savesA, savesB       int
			bigSavesA, bigSavesB int
		)

		matchGoals := make([]GoalEvent, 0, 8)
		matchRatings := make(map[string]float64, allPlayersCount)
		for _, p := range teamA.Players {
			matchRatings[p.ID] = 6.2 + (float64(p.OVR)-78.0)/55.0 + (rng.Float64()-0.5)*0.55
			statsMap[p.ID].stat.Games++
		}
		for _, p := range teamB.Players {
			matchRatings[p.ID] = 6.2 + (float64(p.OVR)-78.0)/55.0 + (rng.Float64()-0.5)*0.55
			statsMap[p.ID].stat.Games++
		}

		collectShotsThisGame := (g == 1 || g == n || g%shotSampleStride == 0) && len(shotMap) < 72

		// Simulate 34 match phases across 90 minutes (+ stoppage time)
		const totalPhases = 34
		for phase := 0; phase < totalPhases; phase++ {
			minStart := (phase * 92) / totalPhases
			minEnd := ((phase + 1) * 92) / totalPhases
			if minEnd <= minStart {
				minEnd = minStart + 1
			}
			minute := 1 + minStart + rng.IntN(minEnd-minStart)
			if minute > 94 {
				minute = 94
			}

			// Decay live match momentum gently each phase
			momentumA *= 0.78
			momentumB *= 0.78

			// Game-state tactical shifts in the closing 25 minutes:
			// Trailing teams push higher (+attack, -counter defense, extra stamina burn); narrow leaders sit deeper.
			pushA, pushB := 0.0, 0.0
			if minute >= 65 {
				diff := goalsA - goalsB
				if diff == -1 || diff == -2 {
					pushA = 4.2
				} else if diff == 1 && minute >= 76 {
					pushA = -2.2
				}
				if diff == 1 || diff == 2 {
					pushB = 4.2
				} else if diff == -1 && minute >= 76 {
					pushB = -2.2
				}
			}

			// Drain team stamina based on squad PHY, pressing workload, late-game push, and phase intensity entropy
			drainMultA := 1.0
			if pushA > 0 {
				drainMultA = 1.35
			} else if pushA < 0 {
				drainMultA = 0.82
			}
			drainMultB := 1.0
			if pushB > 0 {
				drainMultB = 1.35
			} else if pushB < 0 {
				drainMultB = 0.82
			}
			staminaA = clampFloat(staminaA-profA.staminaDrain*drainMultA*(0.78+rng.Float64()*0.46), 18.0, 100.0)
			staminaB = clampFloat(staminaB-profB.staminaDrain*drainMultB*(0.78+rng.Float64()*0.46), 18.0, 100.0)

			for nextCheckpoint < 7 && minute >= staminaMinutes[nextCheckpoint] {
				staminaSumA[nextCheckpoint] += staminaA
				staminaSumB[nextCheckpoint] += staminaB
				nextCheckpoint++
			}

			// Compute nonlinear fatigue penalties (tired defenses open late-game spaces!)
			fatA := fatiguePenalty(staminaA)
			fatB := fatiguePenalty(staminaB)

			// 1. Possession battle driven by Control, Chemistry, Stamina, Momentum, and Phase Entropy
			ctrlA := profA.control + sharpA + momentumA*0.7 + pushA*0.8 - fatA*0.70
			ctrlB := profB.control + sharpB + momentumB*0.7 + pushB*0.8 - fatB*0.70
			ctrlDiff := ctrlA - ctrlB + rng.NormFloat64()*3.0
			possProbA := clampFloat(sigmoid(ctrlDiff/13.0), 0.28, 0.72)

			var (
				attTeamIdx         int
				attTeam, defTeam   ResolvedTeam
				attProf, defProf   teamTacticalProfile
				attSharp, defSharp float64
				attPush, defPush   float64
				attFat, defFat     float64
				attMom, defMom     float64
				defGKForm          float64
			)
			if rng.Float64() < possProbA {
				phasesA++
				attTeamIdx = 0
				attTeam, defTeam = teamA, teamB
				attProf, defProf = profA, profB
				attSharp, defSharp = sharpA, sharpB
				attPush, defPush = pushA, pushB
				attFat, defFat = fatA, fatB
				attMom, defMom = momentumA, momentumB
				defGKForm = gkFormB
			} else {
				phasesB++
				attTeamIdx = 1
				attTeam, defTeam = teamB, teamA
				attProf, defProf = profB, profA
				attSharp, defSharp = sharpB, sharpA
				attPush, defPush = pushB, pushA
				attFat, defFat = fatB, fatA
				attMom, defMom = momentumB, momentumA
				defGKForm = gkFormA
			}

			if len(attTeam.Players) == 0 {
				continue
			}

			// 2. Choose Attack Archetype based on team tactical profile & opponent high line
			wBuild := 0.43 + math.Max(0, (attProf.buildUp-attProf.paceThreat)*0.006)
			wCounter := 0.26 + math.Max(0, (attProf.paceThreat-defProf.paceDefense)*0.008) + math.Max(0, defPush*0.028) + math.Max(0, (defFat-attFat)*0.014)
			wWing := 0.19 + math.Max(0, (attProf.aerialThreat-defProf.boxDefense)*0.005)
			wSetPiece := 0.12

			rType := rng.Float64() * (wBuild + wCounter + wWing + wSetPiece)
			attackKind := 0 // 0=open play, 1=counter, 2=wing/header, 3=set piece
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

			// Record midfield / build-up pitch heat zone based on attack direction & archetype
			// Team A attacks downward (Y -> 100); Team B attacks upward (Y -> 0).
			var midX, midY float64
			switch attackKind {
			case 0: // Central build-up
				midX = clampFloat(50.0+rng.NormFloat64()*18.0, 12, 88)
				midY = 58.0 + rng.Float64()*20.0
			case 1: // Fast counter channel
				if rng.Float64() < 0.5 {
					midX = 24.0 + rng.Float64()*22.0
				} else {
					midX = 54.0 + rng.Float64()*22.0
				}
				midY = 52.0 + rng.Float64()*28.0
			case 2: // Wide flank run & cross
				if rng.Float64() < 0.5 {
					midX = 6.0 + rng.Float64()*18.0
				} else {
					midX = 76.0 + rng.Float64()*18.0
				}
				midY = 66.0 + rng.Float64()*24.0
			default: // Set piece around final third
				midX = clampFloat(50.0+rng.NormFloat64()*24.0, 10, 90)
				midY = 74.0 + rng.Float64()*16.0
			}
			if attTeamIdx == 1 {
				midY = 100.0 - midY
			}
			recordHeat(attTeamIdx, midX, midY, 1.0)

			// 3. Attribute Matchup + Stamina Fatigue + Phase Chaos -> Break through or intercepted?
			phaseChaos := rng.NormFloat64() * 4.2
			var matchEdge float64
			switch attackKind {
			case 0: // Build-up play: Passing & Dribbling vs Pressing & Box Defense
				matchEdge = (attProf.buildUp + attSharp + attMom*0.8 + attPush*0.6 - attFat*0.65) -
					(0.45*defProf.pressing + 0.55*defProf.boxDefense + defSharp + defMom*0.5 - defPush*0.4 - defFat*1.18) + phaseChaos
			case 1: // Fast Counter: Forward Pace & Dribbling vs Defender Pace & Positioning
				matchEdge = (attProf.paceThreat + attSharp + attMom*0.7 + attPush*0.4 - attFat*0.82) -
					(defProf.paceDefense + defSharp + defMom*0.4 - defPush*0.95 - defFat*1.32) + phaseChaos
			case 2: // Wing Cross & Header: Aerial/Wing threat vs Box Defense
				matchEdge = (attProf.aerialThreat + attSharp + attMom*0.6 + attPush*0.5 - attFat*0.62) -
					(defProf.boxDefense + defSharp + defMom*0.4 - defPush*0.3 - defFat*1.10) + phaseChaos
			case 3: // Set Piece / Free Kick: Specialist quality vs Box Defense
				matchEdge = (attProf.setPiece + attSharp*0.6 + attMom*0.5 - attFat*0.30) -
					(0.65*defProf.boxDefense + 0.35*defProf.keeperStop + defSharp*0.5 - defFat*0.65) + phaseChaos*0.8
			}

			shotCreateProb := clampFloat(0.68*sigmoid(matchEdge/18.0)+0.24, 0.22, 0.88)
			if rng.Float64() > shotCreateProb {
				// Attack broken up cleanly — award a defensive tackle/interception & record defending heat!
				recordHeat(1-attTeamIdx, midX, midY, 0.65)
				if len(defTeam.Players) > 0 {
					dIdx := pickWeightedIndex(rng, defProf.defenderStopW)
					if dIdx >= 0 {
						defender := defTeam.Players[dIdx]
						statsMap[defender.ID].stat.Tackles++
						matchRatings[defender.ID] += 0.16
					}
				}
				continue
			}

			// 4. Chance Created -> Pick Shooter, Optional Creator, Shot Coordinates & Shot xG
			var (
				shooterIdx int
				goalType   string
				isPenalty  bool
				isFreeKick bool
			)

			switch attackKind {
			case 0:
				shooterIdx = pickWeightedIndex(rng, attProf.openPlayShooterW)
				goalType = ""
			case 1:
				shooterIdx = pickWeightedIndex(rng, attProf.counterShooterW)
				goalType = "Counter"
			case 2:
				shooterIdx = pickWeightedIndex(rng, attProf.headerShooterW)
				goalType = "Header"
			case 3:
				spRoll := rng.Float64()
				if spRoll < 0.15 {
					isPenalty = true
					shooterIdx = pickWeightedIndex(rng, attProf.penaltyTakerW)
					goalType = "Pen"
				} else if spRoll < 0.70 {
					isFreeKick = true
					shooterIdx = pickWeightedIndex(rng, attProf.setPieceTakerW)
					goalType = "Free Kick"
				} else {
					shooterIdx = pickWeightedIndex(rng, attProf.headerShooterW)
					goalType = "Header"
				}
			}
			if shooterIdx < 0 {
				continue
			}
			shooter := attTeam.Players[shooterIdx]
			shooterSho := effStat(shooter.SHO, shooter.PositionFit)

			// Generate realistic shot location on the pitch (in Team A's attack frame: goal at Y=98)
			var shotX, shotY float64
			switch {
			case isPenalty:
				shotX = 50.0 + (rng.Float64()-0.5)*2.0
				shotY = 88.5
			case isFreeKick:
				shotX = clampFloat(50.0+rng.NormFloat64()*16.0, 20, 80)
				shotY = 74.0 + rng.Float64()*7.5
			case goalType == "Header":
				shotX = clampFloat(50.0+rng.NormFloat64()*10.0, 32, 68)
				shotY = 88.0 + rng.Float64()*7.5
			case goalType == "Counter":
				shotX = clampFloat(50.0+rng.NormFloat64()*14.0, 24, 76)
				shotY = 83.0 + rng.Float64()*11.5
			default:
				shotX = clampFloat(50.0+rng.NormFloat64()*16.0, 20, 80)
				shotY = 78.0 + rng.Float64()*16.0
			}
			if attTeamIdx == 1 {
				shotY = 100.0 - shotY
			}
			recordHeat(attTeamIdx, shotX, shotY, 1.55)

			// Pick creator / assister (for open play, counters, crosses, corners)
			assisterIdx := -1
			if !isPenalty && !isFreeKick && len(attTeam.Players) > 1 {
				creatorWeights := attProf.assisterW
				if attackKind == 2 || (attackKind == 3 && goalType == "Header") {
					creatorWeights = attProf.crosserW
				}
				for tries := 0; tries < 5; tries++ {
					cand := pickWeightedIndex(rng, creatorWeights)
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

			// Compute realistic shot quality (xG) with extra entropy (tap-ins vs deflected thunderbolts)
			var shotXG float64
			if isPenalty {
				shotXG = clampFloat(0.76+(shooterSho-80.0)*0.004-(defProf.keeperStop-82.0)*0.004, 0.62, 0.88)
			} else if isFreeKick {
				fkSkill := 0.55*shooterSho + 0.45*effStat(shooter.PAS, shooter.PositionFit)
				shotXG = clampFloat(0.085*math.Pow(10.0, (fkSkill-80.0)/48.0)*(0.75+rng.Float64()*0.55), 0.04, 0.25)
			} else {
				baseXG := 0.112
				if attackKind == 1 {
					baseXG = 0.145 // Counter-attacks produce cleaner looks
				} else if attackKind == 2 {
					baseXG = 0.105 // Headers slightly lower conversion
				}
				shotXG = baseXG * math.Pow(10.0, (matchEdge*0.62+(shooterSho-80.0)*0.55)/76.0)
				shotXG = clampFloat(shotXG*(0.36+rng.Float64()*1.52), 0.03, 0.52)
			}

			if attTeamIdx == 0 {
				shotsA++
				xgA += shotXG
			} else {
				shotsB++
				xgB += shotXG
			}

			// 5. On-Target Check -> Real Goalkeeper Shot-Stopping Duel!
			var onTargetProb float64
			if isPenalty {
				onTargetProb = clampFloat(0.86+(shooterSho-80.0)*0.003, 0.76, 0.94)
			} else {
				onTargetProb = clampFloat(0.36+(shooterSho-72.0)*0.006+shotXG*0.35-attFat*0.004, 0.22, 0.70)
			}
			onTarget := rng.Float64() <= onTargetProb
			if !onTarget {
				if collectShotsThisGame && len(shotMap) < 72 && rng.Float64() < 0.45 {
					shotMap = append(shotMap, ShotPoint{
						X: math.Round(shotX*10) / 10, Y: math.Round(shotY*10) / 10,
						TeamIndex: attTeamIdx, IsGoal: false, OnTarget: false, Minute: minute, GoalType: goalType,
					})
				}
				continue // Shot off target / woodwork / blocked
			}

			if attTeamIdx == 0 {
				sotA++
			} else {
				sotB++
			}

			// Goalkeeper vs Shooter duel (includes matchday keeper hot-hand / shaky-hands variance!)
			baseConvert := clampFloat(shotXG/onTargetProb, 0.10, 0.92)
			effectiveGK := clampFloat(defProf.keeperStop+defGKForm-defFat*0.22, 26, 99)
			gkDelta := effectiveGK - 83.0
			keeperFactor := math.Exp(-gkDelta / 36.0)
			if defProf.gkIdx < 0 {
				keeperFactor = 1.85 // Empty net!
			}
			goalProb := clampFloat(baseConvert*keeperFactor, 0.05, 0.94)

			scored := rng.Float64() < goalProb
			if collectShotsThisGame && len(shotMap) < 72 && (scored || rng.Float64() < 0.70) {
				shotMap = append(shotMap, ShotPoint{
					X: math.Round(shotX*10) / 10, Y: math.Round(shotY*10) / 10,
					TeamIndex: attTeamIdx, IsGoal: scored, OnTarget: true, Minute: minute, GoalType: goalType,
				})
			}

			if !scored {
				// REAL GOALKEEPER SAVE!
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

			// GOAL SCORED!
			recordHeat(attTeamIdx, shotX, shotY, 2.2)

			periodIdx := (minute - 1) / 15
			if periodIdx < 0 {
				periodIdx = 0
			} else if periodIdx > 5 {
				periodIdx = 5
			}

			if attTeamIdx == 0 {
				goalsA++
				goalsByPeriod[periodIdx].GoalsA++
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
				// Momentum surge on goal (with entropy: occasionally conceding team fires back!)
				if rng.Float64() < 0.72 {
					momentumA = clampFloat(momentumA+3.2, -7.5, 7.5)
					momentumB = clampFloat(momentumB-1.8, -7.5, 7.5)
				} else {
					momentumB = clampFloat(momentumB+2.4, -7.5, 7.5)
				}
			} else {
				goalsB++
				goalsByPeriod[periodIdx].GoalsB++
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
				if rng.Float64() < 0.72 {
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

			if assisterIdx >= 0 && rng.Float64() < 0.78 {
				assister := attTeam.Players[assisterIdx]
				statsMap[assister.ID].stat.Assists++
				matchRatings[assister.ID] += 0.62
				ev.AssistID = assister.ID
				ev.AssistName = assister.Name
			}

			// Conceding penalty for goalkeeper & defenders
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

		// Fill any remaining stamina checkpoints at full-time
		for nextCheckpoint < 7 {
			staminaSumA[nextCheckpoint] += staminaA
			staminaSumB[nextCheckpoint] += staminaB
			nextCheckpoint++
		}
		totalEndStaminaA += staminaA
		totalEndStaminaB += staminaB

		// Record Match W/D/L and Aggregate Team Stats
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

		// Result & clean-sheet bonuses for realistic, position-fair match ratings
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

		_ = savesA + savesB + bigSavesA + bigSavesB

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

		// Dynamic Elo rating update
		if cfg.DynamicElo {
			expectedA := EloExpectedScore(liveEloA, liveEloB)
			kFactor := 24.0 * goalDiffMultiplier(goalsA-goalsB)
			delta := kFactor * (actualA - expectedA)
			liveEloA = math.Round((liveEloA+delta)*10) / 10
			liveEloB = math.Round((liveEloB-delta)*10) / 10
		}

		// Clamp player match ratings to 3.5..10.0 and find Man of the Match
		motmID := ""
		motmName := ""
		motmRating := -1.0
		for id, r := range matchRatings {
			r = clampFloat(r, 3.5, 10.0)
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
				GameNumber:     g,
				ScoreA:         goalsA,
				ScoreB:         goalsB,
				EloAAfter:      math.Round(liveEloA),
				EloBAfter:      math.Round(liveEloB),
				PossessionA:    possPctA,
				PossessionB:    possPctB,
				ShotsA:         shotsA,
				ShotsB:         shotsB,
				ShotsOnTargetA: sotA,
				ShotsOnTargetB: sotB,
				XGA:            math.Round(xgA*100) / 100,
				XGB:            math.Round(xgB*100) / 100,
				EndStaminaA:    int(math.Round(staminaA)),
				EndStaminaB:    int(math.Round(staminaB)),
				Goals:          matchGoals,
				MVPName:        motmName,
				MVPRating:      math.Round(motmRating*10) / 10,
			})
		}
	}

	// Normalize pitch heatmaps to 0..1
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
			out[i] = math.Round((v/maxVal)*1000) / 1000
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
		(summaryB.Wins == summaryA.Wins && gdB == gdA && summaryB.GoalsFor > summaryB.GoalsFor) {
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
		return assisters[i].AvgRating > assisters[j].AvgRating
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
		return keepers[i].AvgRating > keepers[j].AvgRating
	})
	if len(keepers) > 0 {
		gg := keepers[0]
		goldenGlove = &gg
	}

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
		HeatmapCols:    hmCols,
		HeatmapRows:    hmRows,
		HeatmapA:       normHeatA,
		HeatmapB:       normHeatB,
		ShotMap:        shotMap,
		StaminaCurve:   staminaCurve,
		GoalsByPeriod:  goalsByPeriod,
	}
}
