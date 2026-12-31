//go:build js && wasm

package main

import (
	"encoding/json"
	"fmt"
	"syscall/js"
)

var playerCatalog []CatalogPlayer

func jsonError(msg string) string {
	b, _ := json.Marshal(map[string]string{"error": msg})
	return string(b)
}

func jsInitPlayerDB(_ js.Value, args []js.Value) any {
	if len(args) < 1 {
		return jsonError("missing players JSON argument")
	}
	var loaded []CatalogPlayer
	if err := json.Unmarshal([]byte(args[0].String()), &loaded); err != nil {
		return jsonError(fmt.Sprintf("invalid player catalog JSON: %v", err))
	}
	playerCatalog = loaded
	out, _ := json.Marshal(map[string]any{"ok": true, "count": len(playerCatalog)})
	return string(out)
}

func jsResolveTeams(_ js.Value, args []js.Value) any {
	if len(args) < 1 {
		return jsonError("missing scan JSON argument")
	}
	var scan ScanPayload
	if err := json.Unmarshal([]byte(args[0].String()), &scan); err != nil {
		return jsonError(fmt.Sprintf("invalid scan payload: %v", err))
	}
	resolved := ResolveTeams(scan, playerCatalog)
	out, err := json.Marshal(resolved)
	if err != nil {
		return jsonError(fmt.Sprintf("marshal error: %v", err))
	}
	return string(out)
}

func jsRecalculateMatchup(_ js.Value, args []js.Value) any {
	if len(args) < 1 {
		return jsonError("missing matchup JSON argument")
	}
	var m MatchupPayload
	if err := json.Unmarshal([]byte(args[0].String()), &m); err != nil {
		return jsonError(fmt.Sprintf("invalid matchup payload: %v", err))
	}
	updated := RecalculateMatchup(m)
	out, err := json.Marshal(updated)
	if err != nil {
		return jsonError(fmt.Sprintf("marshal error: %v", err))
	}
	return string(out)
}

func jsSimulateTournament(_ js.Value, args []js.Value) any {
	if len(args) < 1 {
		return jsonError("missing sim config JSON argument")
	}
	var cfg SimConfig
	if err := json.Unmarshal([]byte(args[0].String()), &cfg); err != nil {
		return jsonError(fmt.Sprintf("invalid sim config: %v", err))
	}
	res := SimulateTournament(cfg)
	out, err := json.Marshal(res)
	if err != nil {
		return jsonError(fmt.Sprintf("marshal error: %v", err))
	}
	return string(out)
}

func jsSearchPlayers(_ js.Value, args []js.Value) any {
	if len(args) < 1 {
		return jsonError("missing search query JSON argument")
	}
	var q SearchQuery
	if err := json.Unmarshal([]byte(args[0].String()), &q); err != nil {
		return jsonError(fmt.Sprintf("invalid search query: %v", err))
	}
	res := SearchPlayers(q, playerCatalog)
	out, err := json.Marshal(res)
	if err != nil {
		return jsonError(fmt.Sprintf("marshal error: %v", err))
	}
	return string(out)
}

func jsSimulateLeague(_ js.Value, args []js.Value) any {
	if len(args) < 1 {
		return jsonError("missing league config JSON argument")
	}
	var cfg LeagueConfig
	if err := json.Unmarshal([]byte(args[0].String()), &cfg); err != nil {
		return jsonError(fmt.Sprintf("invalid league config: %v", err))
	}
	res := SimulateLeague(cfg)
	out, err := json.Marshal(res)
	if err != nil {
		return jsonError(fmt.Sprintf("marshal error: %v", err))
	}
	return string(out)
}

func jsExpertAnalysis(_ js.Value, args []js.Value) any {
	if len(args) < 1 {
		return jsonError("missing sim config JSON argument")
	}
	var cfg SimConfig
	if err := json.Unmarshal([]byte(args[0].String()), &cfg); err != nil {
		return jsonError(fmt.Sprintf("invalid sim config: %v", err))
	}
	res := ComputeExpertAnalysis(cfg)
	out, err := json.Marshal(res)
	if err != nil {
		return jsonError(fmt.Sprintf("marshal error: %v", err))
	}
	return string(out)
}

func jsGetManagers(_ js.Value, _ []js.Value) any {
	out, err := json.Marshal(GetAllManagers())
	if err != nil {
		return jsonError(fmt.Sprintf("marshal error: %v", err))
	}
	return string(out)
}

func jsGetStadiums(_ js.Value, _ []js.Value) any {
	out, err := json.Marshal(GetAllStadiums())
	if err != nil {
		return jsonError(fmt.Sprintf("marshal error: %v", err))
	}
	return string(out)
}

func main() {
	api := js.Global().Get("Object").New()
	api.Set("initPlayerDB", js.FuncOf(jsInitPlayerDB))
	api.Set("resolveTeams", js.FuncOf(jsResolveTeams))
	api.Set("recalculateMatchup", js.FuncOf(jsRecalculateMatchup))
	api.Set("simulateTournament", js.FuncOf(jsSimulateTournament))
	api.Set("simulateLeague", js.FuncOf(jsSimulateLeague))
	api.Set("searchPlayers", js.FuncOf(jsSearchPlayers))
	api.Set("expertAnalysis", js.FuncOf(jsExpertAnalysis))
	api.Set("getManagers", js.FuncOf(jsGetManagers))
	api.Set("getStadiums", js.FuncOf(jsGetStadiums))
	js.Global().Set("PaperSoccerSim", api)

	// Keep the Go runtime alive to handle calls from JS.
	select {}
}
