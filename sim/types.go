package main

// Role represents one of the four broad tactical lines on a soccer pitch.
type Role string

const (
	RoleGK  Role = "GK"
	RoleDEF Role = "DEF"
	RoleMID Role = "MID"
	RoleFWD Role = "FWD"
)

// Managerial tactical stances (explicit or auto-inferred from squad shape & ratings).
const (
	TacticAuto         = "auto"
	TacticBalanced     = "balanced"
	TacticParkTheBus   = "park_the_bus"
	TacticCounter      = "counter_attack"
	TacticHighPress    = "high_press"
	TacticAllOutAttack = "all_out_attack"
)

// PlayerHeadlineStats holds optional real-world headline stats shown in the stat drawer.
type PlayerHeadlineStats struct {
	Goals   int `json:"g"`
	Assists int `json:"a"`
	Apps    int `json:"apps"`
}

// CatalogPlayer is a known pro/legend soccer player loaded from players.min.json.
type CatalogPlayer struct {
	ID             string               `json:"id"`
	Name           string               `json:"name"`
	NameAr         string               `json:"nameAr,omitempty"`
	Aliases        []string             `json:"aliases,omitempty"`
	Club           string               `json:"club"`
	Nation         string               `json:"nation"`
	Era            string               `json:"era,omitempty"`            // "classic", "90s", "2000s", "2010s", "modern"
	Scope          string               `json:"scope,omitempty"`          // e.g. "2026/27 EPL", "2000s Legend", "Abroad"
	PrimaryPos     string               `json:"pos"`                      // e.g. "ST", "LW", "CM", "CB", "GK"
	Role           Role                 `json:"role"`                     // "GK", "DEF", "MID", "FWD"
	OVR            int                  `json:"ovr"`                      // 1-99 overall rating
	ATT            int                  `json:"att,omitempty"`            // Attacking split rating
	PAC            int                  `json:"pac"`                      // Pace
	SHO            int                  `json:"sho"`                      // Shooting
	PAS            int                  `json:"pas"`                      // Passing
	DRI            int                  `json:"dri"`                      // Dribbling
	DEF            int                  `json:"def"`                      // Defending
	PHY            int                  `json:"phy"`                      // Physical
	GK             int                  `json:"gk"`                       // Goalkeeping
	STA            int                  `json:"sta,omitempty"`            // Stamina / Engine
	CMP            int                  `json:"cmp,omitempty"`            // Composure / Clutch
	SET            int                  `json:"set,omitempty"`            // Set Pieces / Dead-Ball
	AER            int                  `json:"aer,omitempty"`            // Aerial / Heading
	VIS            int                  `json:"vis,omitempty"`            // Vision / Creativity
	WRK            int                  `json:"wrk,omitempty"`            // Work Rate / Pressing
	PreferredStyle string               `json:"preferredStyle,omitempty"` // "high_press", "counter_attack", "all_out_attack", "park_the_bus", "balanced"
	Stats          *PlayerHeadlineStats `json:"stats,omitempty"`
	WikiTitle      string               `json:"wiki,omitempty"`
	ImageURL       string               `json:"img,omitempty"`
}

// ScannedPlayer is a lightweight player entry resolved against the catalog.
type ScannedPlayer struct {
	RawName   string  `json:"rawName"`
	Pos       string  `json:"pos"` // Specific or broad pos, e.g. "GK", "CB", "CM", "ST"
	X         float64 `json:"x"`   // 0..100 left-to-right across pitch
	Y         float64 `json:"y"`   // 0..100 top-to-bottom on pitch
	Era       string  `json:"era,omitempty"`
	IsCaptain bool    `json:"isCaptain,omitempty"`
}

// ScannedTeam groups players for one side.
type ScannedTeam struct {
	Name    string          `json:"name"`
	Color   string          `json:"color,omitempty"`
	Tactic  string          `json:"tactic,omitempty"`
	Manager string          `json:"manager,omitempty"`
	Stadium string          `json:"stadium,omitempty"`
	Players []ScannedPlayer `json:"players"`
}

// ScanPayload is the input passed to ResolveTeams from JS.
type ScanPayload struct {
	Teams []ScannedTeam `json:"teams"`
}

// ResolvedPlayer is a matched (or custom) player placed on the pitch with computed Elo.
type ResolvedPlayer struct {
	ID             string  `json:"id"`
	RawName        string  `json:"rawName"`
	Name           string  `json:"name"`
	Club           string  `json:"club"`
	Nation         string  `json:"nation"`
	Era            string  `json:"era,omitempty"`
	AssignedPos    string  `json:"assignedPos"`  // Assigned slot on pitch (e.g. "ST", "GK")
	AssignedRole   Role    `json:"assignedRole"` // Broad line ("GK", "DEF", "MID", "FWD")
	NaturalPos     string  `json:"naturalPos"`
	NaturalRole    Role    `json:"naturalRole"`
	X              float64 `json:"x"`
	Y              float64 `json:"y"`
	OVR            int     `json:"ovr"`
	PAC            int     `json:"pac"`
	SHO            int     `json:"sho"`
	PAS            int     `json:"pas"`
	DRI            int     `json:"dri"`
	DEF            int     `json:"def"`
	PHY            int     `json:"phy"`
	GK             int     `json:"gk"`
	STA            int     `json:"sta,omitempty"`
	CMP            int     `json:"cmp,omitempty"`
	SET            int     `json:"set,omitempty"`
	AER            int     `json:"aer,omitempty"`
	VIS            int     `json:"vis,omitempty"`
	WRK            int     `json:"wrk,omitempty"`
	PreferredStyle string  `json:"preferredStyle,omitempty"`
	BaseElo        float64 `json:"baseElo"`
	PositionFit    float64 `json:"positionFit"`  // 0.45..1.00
	EffectiveElo   float64 `json:"effectiveElo"` // BaseElo adjusted by position fit
	IsCustom       bool    `json:"isCustom"`
	IsCaptain      bool    `json:"isCaptain,omitempty"`
	MatchScore     float64 `json:"matchScore"`          // 0..1 confidence from fuzzy matcher
	ChemPips       int     `json:"chemPips,omitempty"`  // 0..3 per-player chemistry meter
	ChemScore      int     `json:"chemScore,omitempty"` // 0..100 per-player chemistry score
	WikiTitle      string  `json:"wiki,omitempty"`
	ImageURL       string  `json:"img,omitempty"`
}

// ChemistryLink represents a club, country, and/or era synergy bond between two teammates on the pitch.
type ChemistryLink struct {
	FromIndex int    `json:"fromIndex"`
	ToIndex   int    `json:"toIndex"`
	Kind      string `json:"kind"` // "perfect" (club + country), "club", "country", or "era"
	Label     string `json:"label"`
	Weight    int    `json:"weight,omitempty"`
	Unit      string `json:"unit,omitempty"` // "att", "def", or "mid"
}

// LineElos breaks a team's Elo strength down by tactical line and Attack/Defense chemistry.
type LineElos struct {
	Overall          float64 `json:"overall"`
	Attack           float64 `json:"attack"`
	Midfield         float64 `json:"midfield"`
	Defense          float64 `json:"defense"`
	Keeper           float64 `json:"keeper"`
	WinProb          float64 `json:"winProb"`      // Pre-match Elo win expectancy (0..1)
	Chemistry        int     `json:"chemistry"`    // 0..100 overall team chemistry
	AttChem          int     `json:"attChem"`      // 0..100 attacking unit chemistry (FWD + creative MID)
	DefChem          int     `json:"defChem"`      // 0..100 defensive unit chemistry (DEF + pivots + GK)
	ChemPosition     int     `json:"chemPosition"` // 0..45 from playing in natural positions
	ChemCountry      int     `json:"chemCountry"`  // 0..28 from shared country links
	ChemClub         int     `json:"chemClub"`     // 0..27 from shared club links
	ManagerChemBonus int     `json:"managerChemBonus,omitempty"`
	StadiumChemBonus int     `json:"stadiumChemBonus,omitempty"`
	StyleFit         int     `json:"styleFit,omitempty"`
	GoldenGenEra     string  `json:"goldenGenEra,omitempty"`
	GoldenGenBonus   bool    `json:"goldenGenBonus,omitempty"`
}

// ResolvedTeam holds resolved players and team Elo summary.
type ResolvedTeam struct {
	Name           string           `json:"name"`
	Color          string           `json:"color"`
	Formation      string           `json:"formation"`
	Tactic         string           `json:"tactic,omitempty"`
	InferredTactic string           `json:"inferredTactic,omitempty"`
	Manager        string           `json:"manager,omitempty"`
	Stadium        string           `json:"stadium,omitempty"`
	CaptainID      string           `json:"captainId,omitempty"`
	Players        []ResolvedPlayer `json:"players"`
	Ratings        LineElos         `json:"ratings"`
	ChemLinks      []ChemistryLink  `json:"chemLinks,omitempty"`
}

// MatchupPayload is both the output of ResolveTeams and the input to SimulateTournament.
type MatchupPayload struct {
	Teams []ResolvedTeam `json:"teams"`
}

// SimConfig configures an N-game tournament simulation.
// Entropy is fixed and non-tunable by design.
type SimConfig struct {
	Teams             []ResolvedTeam `json:"teams"`
	NumGames          int            `json:"numGames"`
	DynamicElo        bool           `json:"dynamicElo"`
	Seed              int64          `json:"seed,omitempty"`
	Mode              string         `json:"mode,omitempty"`              // "solo", "1v1", "league"
	MatchNumber       int            `json:"matchNumber,omitempty"`       // Used for auto-alternating Home/Away/Derby in 1v1
	Venue             string         `json:"venue,omitempty"`             // Optional explicit override: "neutral", "homeA", "homeB", "derby"
	ForceNeutralVenue bool           `json:"forceNeutralVenue,omitempty"` // Neutral Ground trump card wipes home venue & crowd edge
	SecondHalfTacticA string         `json:"secondHalfTacticA,omitempty"` // Optional halftime 45' stance switch for Team A (single-match final)
	SecondHalfTacticB string         `json:"secondHalfTacticB,omitempty"` // Optional halftime 45' stance switch for Team B (single-match final)
}

// GoalEvent records an individual goal inside a simulated match.
type GoalEvent struct {
	Minute        int    `json:"minute"`
	TeamIndex     int    `json:"teamIndex"`
	ScorerID      string `json:"scorerId"`
	ScorerName    string `json:"scorerName"`
	AssistID      string `json:"assistId,omitempty"`
	AssistName    string `json:"assistName,omitempty"`
	GoalType      string `json:"goalType,omitempty"`      // "", "Counter", "Header", "Free Kick", "Pen"
	ChemLinkKind  string `json:"chemLinkKind,omitempty"`  // "perfect" (+7), "club" (+3), "country" (+3)
	ChemLinkBonus int    `json:"chemLinkBonus,omitempty"` // 7 or 3
	ChemLinkLabel string `json:"chemLinkLabel,omitempty"` // e.g. "Liverpool + Egypt", "Real Madrid", "Egypt"
}

// MatchIncident records key non-goal turning points (red card, penalty, injury, GK swing, late surge).
type MatchIncident struct {
	Minute     int    `json:"minute"`
	TeamIndex  int    `json:"teamIndex"`
	Kind       string `json:"kind"`              // "red_card", "penalty", "injury", "gk_swing", "late_surge", "captain_inspires", "captain_buried"
	Outcome    string `json:"outcome,omitempty"` // For penalties: "scored" | "saved" | "missed"
	PlayerName string `json:"playerName,omitempty"`
	DetailEn   string `json:"detailEn"`
	DetailAr   string `json:"detailAr"`
}

// ShootoutKick records one spot-kick in a deterministic penalty shootout.
type ShootoutKick struct {
	Round     int    `json:"round"`
	TeamIndex int    `json:"teamIndex"`
	TakerID   string `json:"takerId,omitempty"`
	TakerName string `json:"takerName"`
	Scored    bool   `json:"scored"`
	Saved     bool   `json:"saved,omitempty"`
}

// PenaltyShootout records a 5-kick (+ sudden death) penalty shootout deciding a tied 1-match final.
type PenaltyShootout struct {
	ScoreA      int            `json:"scoreA"`
	ScoreB      int            `json:"scoreB"`
	WinnerIndex int            `json:"winnerIndex"` // 0 = Team A, 1 = Team B
	WinnerName  string         `json:"winnerName"`
	SuddenDeath bool           `json:"suddenDeath,omitempty"`
	PipsA       string         `json:"pipsA"` // e.g. "⚽❌⚽⚽⚽"
	PipsB       string         `json:"pipsB"` // e.g. "⚽⚽❌⚽❌"
	KicksA      []ShootoutKick `json:"kicksA"`
	KicksB      []ShootoutKick `json:"kicksB"`
}

// MatchResult summarizes a single simulated game.
type MatchResult struct {
	GameNumber       int              `json:"gameNumber"`
	ScoreA           int              `json:"scoreA"`
	ScoreB           int              `json:"scoreB"`
	EloAAfter        float64          `json:"eloAAfter"`
	EloBAfter        float64          `json:"eloBAfter"`
	PossessionA      int              `json:"possessionA"`
	PossessionB      int              `json:"possessionB"`
	ShotsA           int              `json:"shotsA"`
	ShotsB           int              `json:"shotsB"`
	ShotsOnTargetA   int              `json:"shotsOnTargetA"`
	ShotsOnTargetB   int              `json:"shotsOnTargetB"`
	XGA              float64          `json:"xgA"`
	XGB              float64          `json:"xgB"`
	EndStaminaA      int              `json:"endStaminaA"`
	EndStaminaB      int              `json:"endStaminaB"`
	HalftimeScoreA   int              `json:"halftimeScoreA,omitempty"`
	HalftimeScoreB   int              `json:"halftimeScoreB,omitempty"`
	HalftimeShotsA   int              `json:"halftimeShotsA,omitempty"`
	HalftimeShotsB   int              `json:"halftimeShotsB,omitempty"`
	HalftimeXGA      float64          `json:"halftimeXgA,omitempty"`
	HalftimeXGB      float64          `json:"halftimeXgB,omitempty"`
	HalftimeStaminaA int              `json:"halftimeStaminaA,omitempty"`
	HalftimeStaminaB int              `json:"halftimeStaminaB,omitempty"`
	Venue            string           `json:"venue,omitempty"`
	Goals            []GoalEvent      `json:"goals"`
	Events           []MatchIncident  `json:"events,omitempty"`
	Shootout         *PenaltyShootout `json:"shootout,omitempty"`
	MVPName          string           `json:"mvpName"`
	MVPRating        float64          `json:"mvpRating"`
}

// PlayerTournamentStats tracks cumulative performance across all N games.
type PlayerTournamentStats struct {
	PlayerID    string  `json:"playerId"`
	Name        string  `json:"name"`
	TeamIndex   int     `json:"teamIndex"`
	TeamName    string  `json:"teamName"`
	Role        Role    `json:"role"`
	AssignedPos string  `json:"assignedPos"`
	ImageURL    string  `json:"img,omitempty"`
	WikiTitle   string  `json:"wiki,omitempty"`
	IsCustom    bool    `json:"isCustom"`
	Games       int     `json:"games"`
	Goals       int     `json:"goals"`
	Assists     int     `json:"assists"`
	Saves       int     `json:"saves"`
	CleanSheets int     `json:"cleanSheets"`
	Tackles     int     `json:"tackles"`
	KeyPasses   int     `json:"keyPasses"`
	AvgRating   float64 `json:"avgRating"`
	MotmAwards  int     `json:"motmAwards"`
}

// AttackBreakdown tracks how a team scored its goals.
type AttackBreakdown struct {
	OpenPlay int `json:"openPlay"`
	Counter  int `json:"counter"`
	Header   int `json:"header"`
	FreeKick int `json:"freeKick"`
	Penalty  int `json:"penalty"`
}

// TeamTournamentSummary aggregates a team's record over N games.
type TeamTournamentSummary struct {
	Name           string          `json:"name"`
	Color          string          `json:"color"`
	Tactic         string          `json:"tactic,omitempty"`
	InferredTactic string          `json:"inferredTactic,omitempty"`
	Wins           int             `json:"wins"`
	Draws          int             `json:"draws"`
	Losses         int             `json:"losses"`
	GoalsFor       int             `json:"goalsFor"`
	GoalsAgainst   int             `json:"goalsAgainst"`
	StartElo       float64         `json:"startElo"`
	EndElo         float64         `json:"endElo"`
	WinRate        float64         `json:"winRate"`
	AvgPossession  float64         `json:"avgPossession"`
	ShotsFor       int             `json:"shotsFor"`
	ShotsOnTarget  int             `json:"shotsOnTarget"`
	TotalXG        float64         `json:"totalXG"`
	AvgEndStamina  float64         `json:"avgEndStamina"`
	Chemistry      int             `json:"chemistry"`
	AttChem        int             `json:"attChem"`
	DefChem        int             `json:"defChem"`
	GoalStyles     AttackBreakdown `json:"goalStyles"`
}

// EloPoint stores a point on the Elo-over-time series chart.
type EloPoint struct {
	Game int     `json:"game"`
	EloA float64 `json:"eloA"`
	EloB float64 `json:"eloB"`
}

// ShotPoint records a pitch coordinate (0..100) for the Shot & Heat Map visualization.
type ShotPoint struct {
	X         float64 `json:"x"`
	Y         float64 `json:"y"`
	TeamIndex int     `json:"teamIndex"`
	IsGoal    bool    `json:"isGoal"`
	OnTarget  bool    `json:"onTarget"`
	Minute    int     `json:"minute"`
	GoalType  string  `json:"goalType,omitempty"`
}

// StaminaPoint records average team energy % at key match-minute checkpoints (0..90').
type StaminaPoint struct {
	Minute   int     `json:"minute"`
	StaminaA float64 `json:"staminaA"`
	StaminaB float64 `json:"staminaB"`
}

// GoalMinuteBucket counts goals scored in each 15-minute period of matches.
type GoalMinuteBucket struct {
	Label  string `json:"label"`
	GoalsA int    `json:"goalsA"`
	GoalsB int    `json:"goalsB"`
}

// HighlightBeat represents one of the 3 key beats for a single-match recap.
type HighlightBeat struct {
	Kind string `json:"kind"` // "unit_edge", "turning_point", "verdict"
	En   string `json:"en"`
	Ar   string `json:"ar"`
}

// SimHighlights provides compact bilingual highlights for single matches and N-game series.
type SimHighlights struct {
	Venue            string          `json:"venue"`
	SingleMatchBeats []HighlightBeat `json:"singleMatchBeats"`
	WildestMatch     string          `json:"wildest_match"`
	WildestMatchAr   string          `json:"wildest_match_ar"`
	BiggestMargin    string          `json:"biggest_margin"`
	BiggestMarginAr  string          `json:"biggest_margin_ar"`
	ChemistryEdge    string          `json:"chemistry_edge"`
	ChemistryEdgeAr  string          `json:"chemistry_edge_ar"`
	LateOrChaosRate  float64         `json:"late_or_chaos_rate"` // 0..100 %
	RedCards         int             `json:"redCards"`
	Penalties        int             `json:"penalties"`
	Injuries         int             `json:"injuries"`
	GKSwings         int             `json:"gkSwings"`
}

// SeriesCheckpoint stores cumulative match state at sampled games (≤100 entries)
// so the live simulation theater drives a real seesaw scoreboard and sparkline.
type SeriesCheckpoint struct {
	Game        int     `json:"game"`
	WinsA       int     `json:"winsA"`
	WinsB       int     `json:"winsB"`
	Draws       int     `json:"draws"`
	GoalsA      int     `json:"goalsA"`
	GoalsB      int     `json:"goalsB"`
	EloA        float64 `json:"eloA"`
	EloB        float64 `json:"eloB"`
	StaminaA    float64 `json:"staminaA"`
	StaminaB    float64 `json:"staminaB"`
	StreakTeam  int     `json:"streakTeam"`  // -1 = none, 0 = Team A, 1 = Team B
	StreakCount int     `json:"streakCount"` // consecutive wins by StreakTeam
	LeadTeam    int     `json:"leadTeam"`    // -1 = tied, 0 = Team A, 1 = Team B
}

// SeriesEventCard represents a deterministic bilingual broadcast highlight card.
type SeriesEventCard struct {
	ID          string `json:"id"`
	GameNumber  int    `json:"gameNumber"`
	Minute      int    `json:"minute,omitempty"` // 0 when series-wide
	Kind        string `json:"kind"`             // e.g. "momentum_switch", "hat_trick", "red_card", ...
	Category    string `json:"category"`         // "chaos" | "goals" | "momentum"
	Severity    int    `json:"severity"`         // 2 = notable, 3 = blockbuster
	TeamIndex   int    `json:"teamIndex"`        // 0 = Team A, 1 = Team B, -1 = neutral/both
	ScoreA      int    `json:"scoreA"`
	ScoreB      int    `json:"scoreB"`
	TitleEn     string `json:"titleEn"`
	TitleAr     string `json:"titleAr"`
	DetailEn    string `json:"detailEn"`
	DetailAr    string `json:"detailAr"`
	TagEn       string `json:"tagEn"`
	TagAr       string `json:"tagAr"`
	ChemBadgeEn string `json:"chemBadgeEn,omitempty"`
	ChemBadgeAr string `json:"chemBadgeAr,omitempty"`
	ChemKind    string `json:"chemKind,omitempty"`
}

// TournamentResult is the complete output rendered by the Tournament Dashboard.
type TournamentResult struct {
	NumGames       int                     `json:"numGames"`
	WinnerIndex    int                     `json:"winnerIndex"` // 0 = Team A, 1 = Team B, -1 = Tie
	WinnerName     string                  `json:"winnerName"`
	Teams          []TeamTournamentSummary `json:"teams"`
	GoldenBoot     *PlayerTournamentStats  `json:"goldenBoot,omitempty"`
	Playmaker      *PlayerTournamentStats  `json:"playmaker,omitempty"`
	GoldenGlove    *PlayerTournamentStats  `json:"goldenGlove,omitempty"`
	TournamentMVP  *PlayerTournamentStats  `json:"tournamentMvp,omitempty"`
	TopScorers     []PlayerTournamentStats `json:"topScorers"`
	AllPlayerStats []PlayerTournamentStats `json:"allPlayerStats"`
	SampleMatches  []MatchResult           `json:"sampleMatches"`
	EloHistory     []EloPoint              `json:"eloHistory"`
	Checkpoints    []SeriesCheckpoint      `json:"checkpoints,omitempty"`
	EventCards     []SeriesEventCard       `json:"eventCards,omitempty"`
	BiggestWin     string                  `json:"biggestWin"`
	Highlights     SimHighlights           `json:"highlights"`
	HeatmapCols    int                     `json:"heatmapCols"`
	HeatmapRows    int                     `json:"heatmapRows"`
	HeatmapA       []float64               `json:"heatmapA"`
	HeatmapB       []float64               `json:"heatmapB"`
	ShotMap        []ShotPoint             `json:"shotMap"`
	StaminaCurve   []StaminaPoint          `json:"staminaCurve"`
	GoalsByPeriod  []GoalMinuteBucket      `json:"goalsByPeriod"`
	Shootout       *PenaltyShootout        `json:"shootout,omitempty"`
}

// SearchQuery configures bilingual fuzzy player search from JS.
type SearchQuery struct {
	Query    string `json:"query"`
	ClubHint string `json:"clubHint,omitempty"`
	Pos      string `json:"pos,omitempty"`
	Role     string `json:"role,omitempty"`
	Limit    int    `json:"limit,omitempty"`
}

// SearchMatch pairs a CatalogPlayer with its bilingual match score.
type SearchMatch struct {
	Player CatalogPlayer `json:"player"`
	Score  float64       `json:"score"`
}
