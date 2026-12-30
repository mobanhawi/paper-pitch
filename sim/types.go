package main

// Role represents one of the four broad tactical lines on a soccer pitch.
type Role string

const (
	RoleGK  Role = "GK"
	RoleDEF Role = "DEF"
	RoleMID Role = "MID"
	RoleFWD Role = "FWD"
)

// CatalogPlayer is a known pro/legend soccer player loaded from players.min.json.
type CatalogPlayer struct {
	ID         string   `json:"id"`
	Name       string   `json:"name"`
	Aliases    []string `json:"aliases,omitempty"`
	Club       string   `json:"club"`
	Nation     string   `json:"nation"`
	PrimaryPos string   `json:"pos"`      // e.g. "ST", "LW", "CM", "CB", "GK"
	Role       Role     `json:"role"`     // "GK", "DEF", "MID", "FWD"
	OVR        int      `json:"ovr"`      // 1-99 overall rating
	PAC        int      `json:"pac"`      // Pace
	SHO        int      `json:"sho"`      // Shooting
	PAS        int      `json:"pas"`      // Passing
	DRI        int      `json:"dri"`      // Dribbling
	DEF        int      `json:"def"`      // Defending
	PHY        int      `json:"phy"`      // Physical
	GK         int      `json:"gk"`       // Goalkeeping
	WikiTitle  string   `json:"wiki,omitempty"`
	ImageURL   string   `json:"img,omitempty"`
}

// ScannedPlayer is what the Python Worker's Vision AI extracts from the paper photo.
type ScannedPlayer struct {
	RawName string  `json:"rawName"`
	Pos     string  `json:"pos"` // Specific or broad pos, e.g. "GK", "CB", "CM", "ST"
	X       float64 `json:"x"`   // 0..100 left-to-right across pitch
	Y       float64 `json:"y"`   // 0..100 top-to-bottom on pitch
}

// ScannedTeam groups scanned players for one side.
type ScannedTeam struct {
	Name    string          `json:"name"`
	Color   string          `json:"color,omitempty"`
	Players []ScannedPlayer `json:"players"`
}

// ScanPayload is the input passed to ResolveTeams from JS.
type ScanPayload struct {
	Teams []ScannedTeam `json:"teams"`
}

// ResolvedPlayer is a matched (or custom) player placed on the pitch with computed Elo.
type ResolvedPlayer struct {
	ID           string  `json:"id"`
	RawName      string  `json:"rawName"`
	Name         string  `json:"name"`
	Club         string  `json:"club"`
	Nation       string  `json:"nation"`
	AssignedPos  string  `json:"assignedPos"`  // Where drawn on paper (e.g. "ST", "GK")
	AssignedRole Role    `json:"assignedRole"` // Broad line ("GK", "DEF", "MID", "FWD")
	NaturalPos   string  `json:"naturalPos"`
	NaturalRole  Role    `json:"naturalRole"`
	X            float64 `json:"x"`
	Y            float64 `json:"y"`
	OVR          int     `json:"ovr"`
	PAC          int     `json:"pac"`
	SHO          int     `json:"sho"`
	PAS          int     `json:"pas"`
	DRI          int     `json:"dri"`
	DEF          int     `json:"def"`
	PHY          int     `json:"phy"`
	GK           int     `json:"gk"`
	BaseElo      float64 `json:"baseElo"`
	PositionFit  float64 `json:"positionFit"`  // 0.45..1.00
	EffectiveElo float64 `json:"effectiveElo"` // BaseElo adjusted by position fit
	IsCustom     bool    `json:"isCustom"`
	MatchScore   float64 `json:"matchScore"` // 0..1 confidence from fuzzy matcher
	WikiTitle    string  `json:"wiki,omitempty"`
	ImageURL     string  `json:"img,omitempty"`
}

// LineElos breaks a team's Elo strength down by tactical line.
type LineElos struct {
	Overall float64 `json:"overall"`
	Attack  float64 `json:"attack"`
	Midfield float64 `json:"midfield"`
	Defense float64 `json:"defense"`
	Keeper  float64 `json:"keeper"`
	WinProb float64 `json:"winProb"` // Pre-match Elo win expectancy (0..1)
}

// ResolvedTeam holds resolved players and team Elo summary.
type ResolvedTeam struct {
	Name       string           `json:"name"`
	Color      string           `json:"color"`
	Formation  string           `json:"formation"`
	Players    []ResolvedPlayer `json:"players"`
	Ratings    LineElos         `json:"ratings"`
}

// MatchupPayload is both the output of ResolveTeams and the input to SimulateTournament.
type MatchupPayload struct {
	Teams []ResolvedTeam `json:"teams"`
}

// SimConfig configures an N-game tournament simulation.
type SimConfig struct {
	Teams      []ResolvedTeam `json:"teams"`
	NumGames   int            `json:"numGames"`
	DynamicElo bool           `json:"dynamicElo"`
	Seed       int64          `json:"seed,omitempty"`
}

// GoalEvent records an individual goal inside a simulated match.
type GoalEvent struct {
	Minute     int    `json:"minute"`
	TeamIndex  int    `json:"teamIndex"`
	ScorerID   string `json:"scorerId"`
	ScorerName string `json:"scorerName"`
	AssistID   string `json:"assistId,omitempty"`
	AssistName string `json:"assistName,omitempty"`
}

// MatchResult summarizes a single simulated game.
type MatchResult struct {
	GameNumber int         `json:"gameNumber"`
	ScoreA     int         `json:"scoreA"`
	ScoreB     int         `json:"scoreB"`
	EloAAfter  float64     `json:"eloAAfter"`
	EloBAfter  float64     `json:"eloBAfter"`
	Goals      []GoalEvent `json:"goals"`
	MVPName    string      `json:"mvpName"`
	MVPRating  float64     `json:"mvpRating"`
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
	AvgRating   float64 `json:"avgRating"`
	MotmAwards  int     `json:"motmAwards"`
}

// TeamTournamentSummary aggregates a team's record over N games.
type TeamTournamentSummary struct {
	Name        string  `json:"name"`
	Color       string  `json:"color"`
	Wins        int     `json:"wins"`
	Draws       int     `json:"draws"`
	Losses      int     `json:"losses"`
	GoalsFor    int     `json:"goalsFor"`
	GoalsAgainst int    `json:"goalsAgainst"`
	StartElo    float64 `json:"startElo"`
	EndElo      float64 `json:"endElo"`
	WinRate     float64 `json:"winRate"`
}

// EloPoint stores a point on the Elo-over-time series chart.
type EloPoint struct {
	Game int     `json:"game"`
	EloA float64 `json:"eloA"`
	EloB float64 `json:"eloB"`
}

// TournamentResult is the complete output rendered by the Tournament Dashboard.
type TournamentResult struct {
	NumGames        int                     `json:"numGames"`
	WinnerIndex     int                     `json:"winnerIndex"` // 0 = Team A, 1 = Team B, -1 = Tie
	WinnerName      string                  `json:"winnerName"`
	Teams           []TeamTournamentSummary `json:"teams"`
	GoldenBoot      *PlayerTournamentStats  `json:"goldenBoot,omitempty"`
	Playmaker       *PlayerTournamentStats  `json:"playmaker,omitempty"`
	GoldenGlove     *PlayerTournamentStats  `json:"goldenGlove,omitempty"`
	TournamentMVP   *PlayerTournamentStats  `json:"tournamentMvp,omitempty"`
	TopScorers      []PlayerTournamentStats `json:"topScorers"`
	AllPlayerStats  []PlayerTournamentStats `json:"allPlayerStats"`
	SampleMatches   []MatchResult           `json:"sampleMatches"`
	EloHistory      []EloPoint              `json:"eloHistory"`
	BiggestWin      string                  `json:"biggestWin"`
}
