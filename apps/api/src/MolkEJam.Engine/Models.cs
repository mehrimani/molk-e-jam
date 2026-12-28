namespace MolkEJam.Engine;

public sealed class PlayerCosmeticLoadout
{
    public string DiceSkinId { get; set; } = "dice_default_ivory";
    public string FrameId { get; set; } = "frame_default_gold";
    public string TokenMotif { get; set; } = "gorz";
}

public sealed record PlayerSetupInput(
    string? Id,
    string Name,
    string TokenId,
    bool IsAI = false,
    string AiDifficulty = "normal",
    PlayerCosmeticLoadout? Cosmetics = null);

public sealed class PlayerState
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string TokenId { get; set; } = "gorz";
    public PlayerCosmeticLoadout Cosmetics { get; set; } = new();
    public bool IsAI { get; set; }
    public bool BotTakeover { get; set; }
    public string AiDifficulty { get; set; } = "normal";
    public bool Connected { get; set; } = true;
    public int Money { get; set; } = 1500;
    public int Position { get; set; }
    public bool InJail { get; set; }
    public int JailTurns { get; set; }
    public List<string> JailFreeCards { get; set; } = [];
    public int TaxImmunity { get; set; }
    public int HaftKhan { get; set; }
    public int FarrahBadges { get; set; }
    public bool FirstFortressBuilt { get; set; }
    public bool FarrahRerollReady { get; set; } = true;
    public bool PowerReady { get; set; } = true;
    public int LapCount { get; set; }
    public bool MazandaranBonusThisLap { get; set; }
    public bool Bankrupt { get; set; }
}

public sealed class PropertyState
{
    public string? OwnerId { get; set; }
    public int Level { get; set; }
    public bool Mortgaged { get; set; }
    public bool FortAwarded { get; set; }
}

public sealed class PeacePact
{
    public string P1 { get; set; } = string.Empty;
    public string P2 { get; set; } = string.Empty;
    public int RoundsRemaining { get; set; } = 3;
}

public sealed class DrawnCardState
{
    public CardDef Card { get; set; } = null!;
    public string DeckType { get; set; } = "chance";
    public bool CanSwap { get; set; }
}

public sealed class PendingRentState
{
    public int TileId { get; set; }
    public string OwnerId { get; set; } = string.Empty;
    public int Amount { get; set; }
    public bool CanUseGorz { get; set; }
    public bool OwnerOnTile { get; set; }
}

public sealed class PendingDuelOffer
{
    public string ChallengerId { get; set; } = string.Empty;
    public List<string> OpponentIds { get; set; } = [];
    public int TileId { get; set; }
    public string StakeType { get; set; } = "gold50";
    public int RentAmount { get; set; }
}

public sealed class ActiveDuelState
{
    public string ChallengerId { get; set; } = string.Empty;
    public string OpponentId { get; set; } = string.Empty;
    public int TileId { get; set; }
    public string StakeType { get; set; } = "gold50";
    public int RentAmount { get; set; }
    public int ChallengerRoll { get; set; }
    public int OpponentRoll { get; set; }
    public bool ChallengerRerolled { get; set; }
    public bool OpponentRerolled { get; set; }
}

public sealed class PendingDebtState
{
    public string DebtorId { get; set; } = string.Empty;
    public string? CreditorId { get; set; }
    public int Amount { get; set; }
    public string Reason { get; set; } = string.Empty;
}

public sealed class AuctionState
{
    public int TileId { get; set; }
    public int HighestBid { get; set; }
    public string? HighestBidderId { get; set; }
    public List<string> EligibleIds { get; set; } = [];
    public List<string> PassedIds { get; set; } = [];
    public int TurnCursor { get; set; }
}

public sealed class PeekModalState
{
    public string DeckType { get; set; } = "chance";
    public List<CardDef> Cards { get; set; } = [];
}

public sealed class StandingEntry
{
    public string PlayerId { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string TokenId { get; set; } = string.Empty;
    public bool Bankrupt { get; set; }
    public int FarrahBadges { get; set; }
    public int Money { get; set; }
    public int NetWorth { get; set; }
}

public sealed class WinnerState
{
    public string PlayerId { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public List<StandingEntry> Standings { get; set; } = [];
}

public sealed class LogEntry
{
    public int Id { get; set; }
    public int Cycle { get; set; }
    public string Text { get; set; } = string.Empty;
    public string Type { get; set; } = "info";
}

public sealed class EventModifier
{
    public string? EventId { get; set; }
    public string? EventName { get; set; }
    public double DuelStakeMultiplier { get; set; } = 1.0;
    public int StartingHaftKhan { get; set; }
    public double UtilityRentMultiplier { get; set; } = 1.0;
    public int StartingGoldBonus { get; set; }
}

public sealed class RulesetFlags
{
    public bool IsRanked { get; set; }
    public EventModifier? EventModifier { get; set; }
}

public sealed class GameState
{
    public string Mode { get; set; } = "advanced";
    public RulesetFlags Ruleset { get; set; } = new();
    public Dictionary<string, int> TradeProposalsThisTurn { get; set; } = new();
    public int? CampaignChapter { get; set; }
    public List<PlayerState> Players { get; set; } = [];
    public int CurrentPlayerIndex { get; set; }
    public string CycleAnchorId { get; set; } = string.Empty;
    public int Cycle { get; set; } = 1;
    public int DoublesStreak { get; set; }
    public bool RolledDoublesThisTurn { get; set; }
    public int[] LastDice { get; set; } = [1, 1];
    public int LastMoveTotal { get; set; } = 2;
    public int MovementShift { get; set; }
    public Dictionary<int, PropertyState> Properties { get; set; } = new();
    public int BankCaravanserais { get; set; } = 32;
    public int BankFortresses { get; set; } = 12;
    public List<PeacePact> Pacts { get; set; } = [];
    public List<CardDef> ChanceDeck { get; set; } = [];
    public List<CardDef> ChestDeck { get; set; } = [];
    public string Phase { get; set; } = "pre_roll";
    public int? PendingTileId { get; set; }
    public PendingRentState? PendingRent { get; set; }
    public DrawnCardState? PendingCard { get; set; }
    public PendingDuelOffer? PendingDuel { get; set; }
    public ActiveDuelState? ActiveDuel { get; set; }
    public PendingDebtState? PendingDebt { get; set; }
    public AuctionState? Auction { get; set; }
    public PeekModalState? PeekModal { get; set; }
    public WinnerState? Winner { get; set; }
    public List<LogEntry> Logs { get; set; } = [];
    public int LogCounter { get; set; }
}

public sealed class PlayerIntentDto
{
    public string Type { get; set; } = string.Empty;
    public int? DieIndex { get; set; }
    public int? Delta { get; set; }
    public string? PlayerId { get; set; }
    public int? Amount { get; set; }
    public string? Choice { get; set; }
    public bool? Accept { get; set; }
    public string? OpponentId { get; set; }
    public int? TileId { get; set; }
    public string? PartnerId { get; set; }
    public string? Method { get; set; }
    public int? TargetRailroadId { get; set; }
    public string? ToId { get; set; }
    public int? OfferMoney { get; set; }
    public int? RequestMoney { get; set; }
    public List<int>? OfferTileIds { get; set; }
    public List<int>? RequestTileIds { get; set; }
    public string? DeckType { get; set; }
    public List<string>? OrderedIds { get; set; }
}
