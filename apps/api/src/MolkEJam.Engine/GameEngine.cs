namespace MolkEJam.Engine;

public static class GameEngine
{
    private static readonly HashSet<int> SanctuaryTiles = [0, 10, 20];
    private static readonly int[] RailroadTiles = [5, 15, 25, 35];
    private static readonly int[] UtilityTiles = [12, 28];
    public const int MaxCycles = 12;
    public const int TargetFarrahBadges = 3;

    public const int MaxRankedTradeProposalsPerOpponentPerTurn = 2;

    public static GameState CreateGame(
        List<PlayerSetupInput> players,
        string mode = "advanced",
        Func<double>? rng = null,
        RulesetFlags? ruleset = null)
    {
        if (players.Count < 2 || players.Count > 6)
            throw new ArgumentException(EngineLocalizer.Get("engine.errors.player_count_range"));

        var random = rng ?? (() => Random.Shared.NextDouble());
        var state = new GameState
        {
            Mode = mode,
            Ruleset = ruleset ?? new RulesetFlags(),
            Players = players.Select((p, i) =>
            {
                var tokenId = string.IsNullOrWhiteSpace(p.TokenId) ? GameDataLoader.Tokens[i].Id : p.TokenId;
                return new PlayerState
                {
                    Id = string.IsNullOrWhiteSpace(p.Id) ? $"p{i + 1}" : p.Id,
                    Name = string.IsNullOrWhiteSpace(p.Name) ? EngineLocalizer.Format("engine.defaults.player_name", i + 1) : p.Name,
                    TokenId = tokenId,
                    Cosmetics = p.Cosmetics is not null
                        ? new PlayerCosmeticLoadout
                        {
                            DiceSkinId = string.IsNullOrWhiteSpace(p.Cosmetics.DiceSkinId) ? "dice_default_ivory" : p.Cosmetics.DiceSkinId,
                            FrameId = string.IsNullOrWhiteSpace(p.Cosmetics.FrameId) ? "frame_default_gold" : p.Cosmetics.FrameId,
                            TokenMotif = string.IsNullOrWhiteSpace(p.Cosmetics.TokenMotif) ? tokenId : p.Cosmetics.TokenMotif
                        }
                        : new PlayerCosmeticLoadout { TokenMotif = tokenId },
                    IsAI = p.IsAI,
                    AiDifficulty = p.AiDifficulty,
                    FarrahRerollReady = mode == "advanced",
                    PowerReady = mode == "advanced"
                };
            }).ToList(),
            ChanceDeck = Shuffle(GameDataLoader.Cards.Chance, random),
            ChestDeck = Shuffle(GameDataLoader.Cards.Chest, random)
        };

        state.CycleAnchorId = state.Players[0].Id;
        foreach (var tile in GameDataLoader.Tiles)
        {
            if (tile.Type is "property" or "railroad" or "utility")
                state.Properties[tile.Id] = new PropertyState();
        }

        var mod = state.Ruleset.EventModifier;
        if (mod is not null)
        {
            var startingHaftKhan = Math.Clamp(mod.StartingHaftKhan, 0, 7);
            foreach (var p in state.Players)
            {
                if (startingHaftKhan > 0)
                    p.HaftKhan = startingHaftKhan;
                if (mod.StartingGoldBonus != 0)
                    p.Money = Math.Max(0, p.Money + mod.StartingGoldBonus);
            }
        }

        AddLog(state, EngineLocalizer.Format("engine.logs.match_started", state.Players.Count, EngineLocalizer.Get(mode == "advanced" ? "engine.modes.advanced" : "engine.modes.classic")), "system");
        if (mod is not null && !string.IsNullOrWhiteSpace(mod.EventName))
        {
            AddLog(state, EngineLocalizer.Format("engine.logs.live_event_started", mod.EventName), "epic");
        }
        return state;
    }

    public static GameState CreateCampaignGame(int chapter, string humanPlayerName, string humanTokenId, Func<double>? rng = null)
    {
        var def = CampaignScenarios.GetChapter(chapter);
        var chosenHumanToken = GameDataLoader.Tokens.Any(t => t.Id == humanTokenId)
            ? humanTokenId
            : GameDataLoader.Tokens[0].Id;

        var usedTokens = new HashSet<string>(StringComparer.Ordinal) { chosenHumanToken };
        var setups = new List<PlayerSetupInput>
        {
            new("p1", string.IsNullOrWhiteSpace(humanPlayerName) ? EngineLocalizer.Get("engine.defaults.human_name") : humanPlayerName, chosenHumanToken, IsAI: false, AiDifficulty: "normal")
        };

        for (var i = 0; i < def.Opponents.Count; i++)
        {
            var bot = def.Opponents[i];
            var botToken = usedTokens.Add(bot.TokenId)
                ? bot.TokenId
                : GameDataLoader.Tokens.First(t => usedTokens.Add(t.Id)).Id;

            setups.Add(new PlayerSetupInput(
                Id: $"p{i + 2}",
                Name: bot.Name,
                TokenId: botToken,
                IsAI: true,
                AiDifficulty: bot.AiDifficulty
            ));
        }

        var state = CreateGame(setups, "advanced", rng);
        state.CampaignChapter = chapter;

        var human = state.Players[0];
        human.Money = def.PlayerStartingMoney;
        human.Position = def.PlayerStartingPosition;
        human.HaftKhan = def.PlayerStartingHaftKhan;
        human.FarrahBadges = def.PlayerStartingFarrahBadges;
        human.TaxImmunity = def.PlayerStartingTaxImmunity;
        ApplyStartingOwnership(state, human.Id, def.PlayerOwnedTiles);

        for (var i = 0; i < def.Opponents.Count; i++)
        {
            var botDef = def.Opponents[i];
            var botPlayer = state.Players[i + 1];
            botPlayer.Money = botDef.StartingMoney;
            botPlayer.Position = botDef.StartingPosition;
            botPlayer.HaftKhan = botDef.StartingHaftKhan;
            botPlayer.FarrahBadges = botDef.StartingFarrahBadges;
            ApplyStartingOwnership(state, botPlayer.Id, botDef.OwnedTiles);
        }

        AddLog(state, EngineLocalizer.Format("engine.logs.campaign_started", def.Title, def.ObjectiveTitle), "epic");
        return state;
    }

    private static void ApplyStartingOwnership(GameState state, string ownerId, IReadOnlyList<CampaignTileOwnership> tiles)
    {
        foreach (var item in tiles)
        {
            if (!state.Properties.TryGetValue(item.TileId, out var prop)) continue;
            prop.OwnerId = ownerId;
            if (item.Level > 0)
            {
                var clampedLevel = Math.Clamp(item.Level, 1, 5);
                prop.Level = clampedLevel;
                if (clampedLevel == 5)
                {
                    state.BankFortresses = Math.Max(0, state.BankFortresses - 1);
                    prop.FortAwarded = true;
                }
                else
                {
                    state.BankCaravanserais = Math.Max(0, state.BankCaravanserais - clampedLevel);
                }
            }
        }
    }

    public static PlayerState CurrentPlayer(GameState state) => state.Players[state.CurrentPlayerIndex];
    public static List<PlayerState> ActivePlayers(GameState state) => state.Players.Where(p => !p.Bankrupt).ToList();

    public static bool HasMonopoly(GameState state, string playerId, string? group)
    {
        if (string.IsNullOrEmpty(group) || group is "railroad" or "utility") return false;
        return GameDataLoader.Tiles.Where(t => t.Group == group).All(t => state.Properties[t.Id].OwnerId == playerId);
    }

    public static bool HasActivePact(GameState state, string p1, string p2) =>
        state.Pacts.Any(p => p.RoundsRemaining > 0 && ((p.P1 == p1 && p.P2 == p2) || (p.P1 == p2 && p.P2 == p1)));

    public static int CalculateRent(GameState state, int tileId, int diceSum, string? payerId = null, int railroadMult = 1, int utilityDiceMult = 0)
    {
        var tile = GameDataLoader.Tiles[tileId];
        if (!state.Properties.TryGetValue(tileId, out var prop) || prop.OwnerId is null || prop.Mortgaged) return 0;
        if (payerId is not null && HasActivePact(state, prop.OwnerId, payerId)) return 0;

        if (tile.Type == "railroad")
        {
            var count = GameDataLoader.Tiles.Count(t => t.Group == "railroad" && state.Properties[t.Id].OwnerId == prop.OwnerId && !state.Properties[t.Id].Mortgaged);
            return (int)(25 * Math.Pow(2, Math.Max(0, count - 1))) * railroadMult;
        }

        if (tile.Type == "utility")
        {
            int baseRent;
            if (utilityDiceMult > 0)
            {
                baseRent = diceSum * utilityDiceMult;
            }
            else
            {
                var count = GameDataLoader.Tiles.Count(t => t.Group == "utility" && state.Properties[t.Id].OwnerId == prop.OwnerId && !state.Properties[t.Id].Mortgaged);
                baseRent = diceSum * (count >= 2 ? 10 : 4);
            }

            var mult = state.Ruleset.EventModifier is { UtilityRentMultiplier: > 0 } evMod
                ? evMod.UtilityRentMultiplier
                : 1.0;
            return Math.Abs(mult - 1.0) > 1e-9
                ? (int)Math.Round(baseRent * mult, MidpointRounding.AwayFromZero)
                : baseRent;
        }

        if (tile.Type == "property" && tile.Rents is not null)
        {
            if (prop.Level > 0) return tile.Rents[prop.Level];
            var anyMortgaged = GameDataLoader.Tiles.Where(t => t.Group == tile.Group).Any(t => state.Properties[t.Id].Mortgaged);
            return tile.Rents[0] * (HasMonopoly(state, prop.OwnerId, tile.Group) && !anyMortgaged ? 2 : 1);
        }
        return 0;
    }

    public static bool Dispatch(GameState state, PlayerIntentDto intent, Func<double>? rng = null)
    {
        if (state.Phase == "game_over") return false;
        var random = rng ?? (() => Random.Shared.NextDouble());
        var player = CurrentPlayer(state);

        switch (intent.Type)
        {
            case "PEEK_CARDS":
            {
                if (state.Mode != "advanced" || player.TokenId != "jam" || !player.PowerReady) return false;
                if (state.Phase is not ("pre_roll" or "post_action")) return false;
                var deckType = string.Equals(intent.DeckType, "chest", StringComparison.OrdinalIgnoreCase) ? "chest" : "chance";
                var deck = deckType == "chest" ? state.ChestDeck : state.ChanceDeck;
                if (deck.Count == 0) return false;
                state.PeekModal = new PeekModalState
                {
                    DeckType = deckType,
                    Cards = deck.Take(3).ToList()
                };
                player.PowerReady = false;
                AddLog(state, EngineLocalizer.Format("engine.logs.peek_deck", player.Name), "epic");
                return true;
            }

            case "REORDER_PEEKED":
            {
                if (state.PeekModal is null) return false;
                var deckType = state.PeekModal.DeckType;
                var deck = deckType == "chest" ? state.ChestDeck : state.ChanceDeck;
                if (intent.OrderedIds is { Count: > 0 })
                {
                    var topCount = Math.Min(3, deck.Count);
                    var topCards = deck.Take(topCount).ToList();
                    var reordered = new List<CardDef>();
                    foreach (var id in intent.OrderedIds)
                    {
                        var found = topCards.FirstOrDefault(c => c.Id == id);
                        if (found is not null && !reordered.Contains(found)) reordered.Add(found);
                    }
                    foreach (var c in topCards)
                    {
                        if (!reordered.Contains(c)) reordered.Add(c);
                    }
                    for (var i = 0; i < reordered.Count; i++) deck[i] = reordered[i];
                }
                state.PeekModal = null;
                return true;
            }

            case "START_ROLL":
            {
                if (state.Phase != "pre_roll") return false;
                var d1 = RollDie(random);
                var d2 = RollDie(random);
                state.LastDice = [d1, d2];
                state.MovementShift = 0;
                var isDoubles = d1 == d2;

                if (player.InJail)
                {
                    if (isDoubles)
                    {
                        player.InJail = false;
                        player.JailTurns = 0;
                        state.RolledDoublesThisTurn = false;
                        MoveSteps(state, player, d1 + d2, random);
                        return true;
                    }
                    player.JailTurns++;
                    if (player.JailTurns >= 3)
                    {
                        player.InJail = false;
                        player.JailTurns = 0;
                        if (ApplyPayment(state, player, 50, null, EngineLocalizer.Get("engine.reasons.jail_exit_fine")))
                            MoveSteps(state, player, d1 + d2, random);
                        return true;
                    }
                    state.Phase = "post_action";
                    return true;
                }

                if (isDoubles)
                {
                    state.DoublesStreak++;
                    state.RolledDoublesThisTurn = true;
                }
                else
                {
                    state.DoublesStreak = 0;
                    state.RolledDoublesThisTurn = false;
                }

                AddLog(state, EngineLocalizer.Format("engine.logs.dice_rolled", player.Name, d1, d2, d1 + d2), "info");
                if (state.DoublesStreak >= 3)
                {
                    SendToJail(state, player, EngineLocalizer.Get("engine.reasons.three_doubles"));
                    return true;
                }

                if (state.Mode == "advanced" && (player.FarrahRerollReady || (player.TokenId == "rakhsh" && player.PowerReady)))
                {
                    state.Phase = "dice_decision";
                    return true;
                }

                MoveSteps(state, player, d1 + d2, random);
                return true;
            }

            case "USE_FARRAH_REROLL":
            {
                if (state.Phase != "dice_decision" || !player.FarrahRerollReady || intent.DieIndex is not (0 or 1)) return false;
                state.LastDice[intent.DieIndex.Value] = RollDie(random);
                player.FarrahRerollReady = false;
                var isDoubles = state.LastDice[0] == state.LastDice[1];
                if (isDoubles && !state.RolledDoublesThisTurn) { state.DoublesStreak++; state.RolledDoublesThisTurn = true; }
                else if (!isDoubles && state.RolledDoublesThisTurn) { state.DoublesStreak = Math.Max(0, state.DoublesStreak - 1); state.RolledDoublesThisTurn = false; }
                if (state.DoublesStreak >= 3) SendToJail(state, player, EngineLocalizer.Get("engine.reasons.three_doubles"));
                return true;
            }

            case "USE_RAKHSH_SHIFT":
            {
                if (state.Phase != "dice_decision" || player.TokenId != "rakhsh" || !player.PowerReady || intent.Delta is not (1 or -1)) return false;
                player.PowerReady = false;
                state.MovementShift = intent.Delta.Value;
                return true;
            }

            case "CONFIRM_DICE_MOVE":
            {
                if (state.Phase != "dice_decision") return false;
                var total = Math.Max(1, state.LastDice[0] + state.LastDice[1] + state.MovementShift);
                state.MovementShift = 0;
                MoveSteps(state, player, total, random);
                return true;
            }

            case "BUY_PROPERTY":
            {
                if (state.Phase != "landed_unowned") return false;
                var tile = GameDataLoader.Tiles[player.Position];
                var prop = state.Properties[tile.Id];
                if (tile.Price is null || prop.OwnerId is not null) return false;
                var useDerafsh = state.Mode == "advanced" && player.TokenId == "derafsh" && player.PowerReady;
                var useBazuband = state.Mode == "advanced" && player.TokenId == "bazuband" && player.PowerReady;
                var cost = Math.Max(0, tile.Price.Value - (useDerafsh ? 20 : 0));
                if (player.Money < cost) return false;
                player.Money -= cost;
                prop.OwnerId = player.Id;
                if (useDerafsh) player.PowerReady = false;
                else if (useBazuband) { player.PowerReady = false; player.Money += 25; }
                AddLog(state, EngineLocalizer.Format("engine.logs.property_bought", player.Name, tile.Name, cost), "good");
                state.Phase = "post_action";
                CheckDuelEligibility(state);
                return true;
            }

            case "DECLINE_TO_AUCTION":
            {
                if (state.Phase != "landed_unowned") return false;
                state.Auction = new AuctionState
                {
                    TileId = player.Position,
                    EligibleIds = ActivePlayers(state).Select(p => p.Id).ToList()
                };
                state.Phase = "auction";
                return true;
            }

            case "PLACE_BID":
            {
                if (state.Phase != "auction" || state.Auction is null || intent.PlayerId is null || intent.Amount is null) return false;
                var auc = state.Auction;
                var bidder = state.Players.FirstOrDefault(p => p.Id == intent.PlayerId);
                if (bidder is null || bidder.Bankrupt || auc.PassedIds.Contains(intent.PlayerId)) return false;
                var minReq = auc.HighestBid == 0 ? 10 : auc.HighestBid + 10;
                var discount = state.Mode == "advanced" && bidder.TokenId == "derafsh" && bidder.PowerReady ? 20 : 0;
                if (intent.Amount.Value < minReq || bidder.Money + discount < intent.Amount.Value) return false;
                auc.HighestBid = intent.Amount.Value;
                auc.HighestBidderId = bidder.Id;
                AdvanceAuctionCursor(state);
                return true;
            }

            case "PASS_BID":
            {
                if (state.Phase != "auction" || state.Auction is null || intent.PlayerId is null) return false;
                var auc = state.Auction;
                if (!auc.PassedIds.Contains(intent.PlayerId)) auc.PassedIds.Add(intent.PlayerId);
                var remaining = auc.EligibleIds.Where(id => !auc.PassedIds.Contains(id)).ToList();
                if (remaining.Count == 0 || (remaining.Count == 1 && auc.HighestBidderId == remaining[0]))
                {
                    FinalizeAuction(state);
                    return true;
                }
                AdvanceAuctionCursor(state);
                return true;
            }

            case "RESOLVE_RENT":
            {
                if (state.Phase != "rent_decision" || state.PendingRent is null) return false;
                var pr = state.PendingRent;
                var owner = state.Players.First(p => p.Id == pr.OwnerId);
                state.PendingRent = null;

                if (intent.Choice == "gorz" && pr.CanUseGorz)
                {
                    player.PowerReady = false;
                    var half = (int)Math.Ceiling(pr.Amount / 2.0);
                    if (ApplyPayment(state, player, half, owner.Id, EngineLocalizer.Get("engine.reasons.rent_gorz")))
                    {
                        state.Phase = "post_action";
                        CheckDuelEligibility(state);
                    }
                    return true;
                }
                if (intent.Choice == "duel_rent" && pr.OwnerOnTile)
                {
                    BeginActiveDuel(state, player.Id, owner.Id, pr.TileId, "rent_waiver", pr.Amount, random);
                    return true;
                }
                if (ApplyPayment(state, player, pr.Amount, owner.Id, EngineLocalizer.Get("engine.reasons.rent")))
                {
                    state.Phase = "post_action";
                    CheckDuelEligibility(state);
                }
                return true;
            }

            case "OFFER_DUEL_DECISION":
            {
                if (state.Phase != "duel_offer" || state.PendingDuel is null) return false;
                var offer = state.PendingDuel;
                state.PendingDuel = null;
                if (intent.Accept != true)
                {
                    state.Phase = "post_action";
                    return true;
                }
                var oppId = intent.OpponentId ?? offer.OpponentIds[0];
                BeginActiveDuel(state, offer.ChallengerId, oppId, offer.TileId, offer.StakeType, offer.RentAmount, random);
                return true;
            }

            case "DUEL_FARRAH_REROLL":
            {
                if (state.Phase != "duel_resolve" || state.ActiveDuel is null || intent.PlayerId is null) return false;
                var d = state.ActiveDuel;
                var target = state.Players.FirstOrDefault(p => p.Id == intent.PlayerId);
                if (target is null || !target.FarrahRerollReady) return false;
                if (target.Id == d.ChallengerId && !d.ChallengerRerolled)
                {
                    target.FarrahRerollReady = false;
                    d.ChallengerRerolled = true;
                    d.ChallengerRoll = RollDie(random);
                    return true;
                }
                if (target.Id == d.OpponentId && !d.OpponentRerolled)
                {
                    target.FarrahRerollReady = false;
                    d.OpponentRerolled = true;
                    d.OpponentRoll = RollDie(random);
                    return true;
                }
                return false;
            }

            case "FINALIZE_DUEL":
            {
                if (state.Phase != "duel_resolve" || state.ActiveDuel is null) return false;
                var d = state.ActiveDuel;
                state.ActiveDuel = null;
                var c = state.Players.First(p => p.Id == d.ChallengerId);
                var o = state.Players.First(p => p.Id == d.OpponentId);

                var duelMult = state.Ruleset.EventModifier is { DuelStakeMultiplier: > 0 } duelMod
                    ? duelMod.DuelStakeMultiplier
                    : 1.0;
                var duelGoldStake = (int)Math.Round(50 * duelMult, MidpointRounding.AwayFromZero);
                var duelRentPenalty = (int)Math.Round(25 * duelMult, MidpointRounding.AwayFromZero);

                if (d.ChallengerRoll > d.OpponentRoll)
                {
                    if (d.StakeType != "rent_waiver")
                    {
                        var prize = Math.Min(duelGoldStake, o.Money);
                        o.Money -= prize;
                        c.Money += prize;
                    }
                    AdvanceHaftKhan(state, c, EngineLocalizer.Format("engine.reasons.duel_win", o.Name));
                    if (state.Phase != "game_over") state.Phase = "post_action";
                }
                else if (d.OpponentRoll > d.ChallengerRoll)
                {
                    AdvanceHaftKhan(state, o, EngineLocalizer.Format("engine.reasons.duel_defend", c.Name));
                    var owed = d.StakeType == "rent_waiver" ? d.RentAmount + duelRentPenalty : duelGoldStake;
                    if (state.Phase != "game_over" && ApplyPayment(state, c, owed, o.Id, EngineLocalizer.Get("engine.reasons.duel_loss")))
                        state.Phase = "post_action";
                }
                else
                {
                    if (d.StakeType == "rent_waiver")
                    {
                        if (ApplyPayment(state, c, d.RentAmount, o.Id, EngineLocalizer.Get("engine.reasons.rent_after_tie")))
                            state.Phase = "post_action";
                    }
                    else
                    {
                        state.Phase = "post_action";
                    }
                }
                return true;
            }

            case "RESOLVE_CARD":
            {
                if (state.Phase != "card_drawn" || state.PendingCard is null) return false;
                var pending = state.PendingCard;
                state.PendingCard = null;
                var deck = pending.DeckType == "chance" ? state.ChanceDeck : state.ChestDeck;
                if (pending.Card.Action != "keep_jail_free") deck.Add(pending.Card);

                switch (pending.Card.Action)
                {
                    case "gain":
                        player.Money += pending.Card.Amount ?? 0;
                        state.Phase = "post_action";
                        CheckDuelEligibility(state);
                        return true;
                    case "pay":
                        if (ApplyPayment(state, player, pending.Card.Amount ?? 0, null, pending.Card.Title))
                        {
                            state.Phase = "post_action";
                            CheckDuelEligibility(state);
                        }
                        return true;
                    case "keep_jail_free":
                        player.JailFreeCards.Add(pending.DeckType);
                        state.Phase = "post_action";
                        return true;
                    case "go_to_jail":
                        SendToJail(state, player, pending.Card.Title);
                        return true;
                    case "move_to":
                        MoveTo(state, player, pending.Card.Target ?? 0, random, pending.Card.CollectGo != false);
                        return true;
                    case "move_back":
                        player.Position = (player.Position - (pending.Card.Steps ?? 3) + 40) % 40;
                        ResolveLanding(state, player, player.Position, random);
                        return true;
                    default:
                        state.Phase = "post_action";
                        return true;
                }
            }

            case "BUILD":
            {
                if (state.Phase is not ("pre_roll" or "post_action") || intent.TileId is null) return false;
                var tile = GameDataLoader.Tiles[intent.TileId.Value];
                if (tile.Type != "property" || tile.Group is null || tile.BuildCost is null) return false;
                var prop = state.Properties[tile.Id];
                if (prop.OwnerId != player.Id || !HasMonopoly(state, player.Id, tile.Group) || prop.Level >= 5) return false;
                var minLevel = GameDataLoader.Tiles.Where(t => t.Group == tile.Group).Min(t => state.Properties[t.Id].Level);
                if (prop.Level > minLevel) return false;

                var disc = state.Mode == "advanced" && player.TokenId == "kaveh" && player.PowerReady ? 25 : 0;
                var cost = Math.Max(10, tile.BuildCost.Value - disc);
                if (player.Money < cost) return false;
                if (prop.Level < 4 && state.BankCaravanserais <= 0) return false;
                if (prop.Level >= 4 && state.BankFortresses <= 0) return false;

                player.Money -= cost;
                if (disc > 0) player.PowerReady = false;

                if (prop.Level < 4)
                {
                    prop.Level++;
                    state.BankCaravanserais--;
                }
                else
                {
                    prop.Level = 5;
                    state.BankCaravanserais += 4;
                    state.BankFortresses--;
                    if (state.Mode == "advanced" && !prop.FortAwarded)
                    {
                        prop.FortAwarded = true;
                        player.FarrahBadges++;
                        if (!player.FirstFortressBuilt)
                        {
                            player.FirstFortressBuilt = true;
                            AdvanceHaftKhan(state, player, EngineLocalizer.Get("engine.reasons.first_fortress"));
                        }
                        CheckVictory(state);
                    }
                }
                return true;
            }

            case "FORM_PACT":
            {
                if (state.Mode != "advanced" || intent.PartnerId is null || player.Id == intent.PartnerId) return false;
                if (HasActivePact(state, player.Id, intent.PartnerId)) return false;
                state.Pacts.Add(new PeacePact { P1 = player.Id, P2 = intent.PartnerId, RoundsRemaining = 3 });
                if (player.TokenId == "bazuband" && player.PowerReady) { player.PowerReady = false; player.Money += 25; }
                return true;
            }

            case "BREAK_PACT":
            {
                if (intent.PartnerId is null) return false;
                var pact = state.Pacts.FirstOrDefault(p => p.RoundsRemaining > 0 && ((p.P1 == player.Id && p.P2 == intent.PartnerId) || (p.P1 == intent.PartnerId && p.P2 == player.Id)));
                if (pact is null) return false;
                state.Pacts.Remove(pact);
                ApplyPayment(state, player, 100, null, EngineLocalizer.Get("engine.reasons.pact_break_fine"));
                return true;
            }

            case "TRADE":
            {
                if (string.IsNullOrWhiteSpace(intent.ToId)) return false;
                var partner = state.Players.FirstOrDefault(p => p.Id == intent.ToId);
                if (partner is null || partner.Bankrupt || partner.Id == player.Id) return false;

                var offerMoney = intent.OfferMoney ?? 0;
                var requestMoney = intent.RequestMoney ?? 0;
                if (offerMoney < 0 || requestMoney < 0 || player.Money < offerMoney || partner.Money < requestMoney)
                    return false;

                var offerTileIds = intent.OfferTileIds ?? [];
                var requestTileIds = intent.RequestTileIds ?? [];
                if (offerTileIds.Distinct().Count() != offerTileIds.Count ||
                    requestTileIds.Distinct().Count() != requestTileIds.Count)
                    return false;

                foreach (var tileId in offerTileIds)
                {
                    if (!state.Properties.TryGetValue(tileId, out var prop) || prop.OwnerId != player.Id || prop.Level > 0)
                        return false;
                }

                foreach (var tileId in requestTileIds)
                {
                    if (!state.Properties.TryGetValue(tileId, out var prop) || prop.OwnerId != partner.Id || prop.Level > 0)
                        return false;
                }

                if (state.Ruleset.IsRanked)
                {
                    var proposalKey = $"{player.Id}->{partner.Id}";
                    var proposalsSoFar = state.TradeProposalsThisTurn.GetValueOrDefault(proposalKey, 0);
                    if (proposalsSoFar >= MaxRankedTradeProposalsPerOpponentPerTurn)
                        return false;

                    // Anti-kingmaking: in ranked debt phase, cannot transfer property below its board base price
                    // or dump net cash when offering no tiles
                    if (state.Phase == "debt")
                    {
                        if (offerTileIds.Count > 0)
                        {
                            var offerTilesBasePrice = offerTileIds.Sum(id => GameDataLoader.Tiles[id].Price ?? 0);
                            var requestTilesBasePrice = requestTileIds.Sum(id => GameDataLoader.Tiles[id].Price ?? 0);
                            var netValueReceived = requestMoney + requestTilesBasePrice - offerMoney;
                            if (netValueReceived < offerTilesBasePrice)
                                return false;
                        }
                        else if (offerMoney > requestMoney)
                        {
                            return false;
                        }
                    }

                    state.TradeProposalsThisTurn[proposalKey] = proposalsSoFar + 1;
                }

                player.Money = player.Money - offerMoney + requestMoney;
                partner.Money = partner.Money - requestMoney + offerMoney;
                foreach (var tileId in offerTileIds) state.Properties[tileId].OwnerId = partner.Id;
                foreach (var tileId in requestTileIds) state.Properties[tileId].OwnerId = player.Id;
                AddLog(state, EngineLocalizer.Format("engine.logs.trade_completed", player.Name, partner.Name), "good");
                return true;
            }

            case "SETTLE_DEBT":
            {
                if (state.Phase != "debt" || state.PendingDebt is null) return false;
                var debtor = state.Players.First(p => p.Id == state.PendingDebt.DebtorId);
                if (debtor.Money < state.PendingDebt.Amount) return false;
                debtor.Money -= state.PendingDebt.Amount;
                if (state.PendingDebt.CreditorId is not null)
                    state.Players.First(p => p.Id == state.PendingDebt.CreditorId).Money += state.PendingDebt.Amount;
                state.PendingDebt = null;
                state.Phase = "post_action";
                return true;
            }

            case "DECLARE_BANKRUPTCY":
            {
                if (state.Phase != "debt" || state.PendingDebt is null) return false;
                var debtor = state.Players.First(p => p.Id == state.PendingDebt.DebtorId);
                debtor.Bankrupt = true;
                debtor.Money = 0;
                foreach (var prop in state.Properties.Values.Where(p => p.OwnerId == debtor.Id))
                {
                    prop.OwnerId = state.PendingDebt.CreditorId;
                    if (prop.OwnerId is null) { prop.Level = 0; prop.Mortgaged = false; }
                }
                state.PendingDebt = null;
                if (!CheckVictory(state)) AdvanceTurn(state);
                return true;
            }

            case "END_TURN":
            {
                if (state.Phase != "post_action") return false;
                if (state.RolledDoublesThisTurn && !player.InJail)
                {
                    state.RolledDoublesThisTurn = false;
                    state.Phase = "pre_roll";
                    return true;
                }
                AdvanceTurn(state);
                return true;
            }

            default:
                return false;
        }
    }

    public static bool StepBot(GameState state, Func<double>? rng = null)
    {
        if (state.Phase == "game_over") return false;
        return state.Phase switch
        {
            "pre_roll" => Dispatch(state, new PlayerIntentDto { Type = "START_ROLL" }, rng),
            "dice_decision" => Dispatch(state, new PlayerIntentDto { Type = "CONFIRM_DICE_MOVE" }, rng),
            "landed_unowned" => Dispatch(state, new PlayerIntentDto { Type = CurrentPlayer(state).Money >= (GameDataLoader.Tiles[CurrentPlayer(state).Position].Price ?? 0) + 120 ? "BUY_PROPERTY" : "DECLINE_TO_AUCTION" }, rng),
            "rent_decision" => Dispatch(state, new PlayerIntentDto { Type = "RESOLVE_RENT", Choice = state.PendingRent?.CanUseGorz == true ? "gorz" : "pay" }, rng),
            "card_drawn" => Dispatch(state, new PlayerIntentDto { Type = "RESOLVE_CARD" }, rng),
            "duel_offer" => Dispatch(state, new PlayerIntentDto { Type = "OFFER_DUEL_DECISION", Accept = false }, rng),
            "duel_resolve" => Dispatch(state, new PlayerIntentDto { Type = "FINALIZE_DUEL" }, rng),
            "auction" => state.Auction is not null && Dispatch(state, new PlayerIntentDto { Type = "PASS_BID", PlayerId = state.Auction.EligibleIds[state.Auction.TurnCursor] }, rng),
            "debt" => Dispatch(state, new PlayerIntentDto { Type = "DECLARE_BANKRUPTCY" }, rng),
            "post_action" => Dispatch(state, new PlayerIntentDto { Type = "END_TURN" }, rng),
            _ => false
        };
    }

    private static void MoveSteps(GameState state, PlayerState player, int steps, Func<double> rng)
    {
        state.LastMoveTotal = steps;
        var raw = player.Position + steps;
        if (steps > 0 && raw >= 40) GrantGoSalary(state, player);
        player.Position = ((raw % 40) + 40) % 40;
        if (!CheckVictory(state)) ResolveLanding(state, player, player.Position, rng);
    }

    private static void MoveTo(GameState state, PlayerState player, int target, Func<double> rng, bool collectGo)
    {
        if (collectGo && (target < player.Position || target == 0)) GrantGoSalary(state, player);
        player.Position = target;
        if (!CheckVictory(state)) ResolveLanding(state, player, target, rng);
    }

    private static void GrantGoSalary(GameState state, PlayerState player)
    {
        player.Money += state.Mode == "advanced" && player.TokenId == "taj" ? 240 : 200;
        player.LapCount++;
        player.MazandaranBonusThisLap = false;
        if (state.Mode == "advanced") { player.FarrahRerollReady = true; player.PowerReady = true; }
        if (player.Id == state.CycleAnchorId) state.Cycle++;
    }

    private static void ResolveLanding(GameState state, PlayerState player, int tileId, Func<double> rng)
    {
        var tile = GameDataLoader.Tiles[tileId];
        state.PendingTileId = tileId;

        if (tile.IsMazandaran == true && state.Mode == "advanced" && !player.MazandaranBonusThisLap)
        {
            player.MazandaranBonusThisLap = true;
            AdvanceHaftKhan(state, player, EngineLocalizer.Get("engine.reasons.enter_mazandaran"));
            if (state.Phase == "game_over") return;
        }

        if (tile.Type is "go" or "jail" or "free") { state.Phase = "post_action"; CheckDuelEligibility(state); return; }
        if (tile.Type == "go_jail") { SendToJail(state, player, EngineLocalizer.Get("engine.reasons.shaghad_ambush")); return; }
        if (tile.Type == "tax")
        {
            if (state.Mode == "advanced" && player.TokenId == "siavash" && player.PowerReady) { player.PowerReady = false; state.Phase = "post_action"; CheckDuelEligibility(state); return; }
            if (state.Mode == "advanced" && player.TaxImmunity > 0) { player.TaxImmunity--; state.Phase = "post_action"; return; }
            if (ApplyPayment(state, player, tile.Amount ?? 0, null, tile.Name)) { state.Phase = "post_action"; CheckDuelEligibility(state); }
            return;
        }
        if (tile.Type is "chance" or "chest")
        {
            var deck = tile.Type == "chance" ? state.ChanceDeck : state.ChestDeck;
            var card = deck[0];
            deck.RemoveAt(0);
            state.PendingCard = new DrawnCardState { Card = card, DeckType = tile.Type, CanSwap = tile.Type == "chance" && player.TokenId == "simurgh" && player.PowerReady };
            state.Phase = "card_drawn";
            return;
        }

        var prop = state.Properties[tileId];
        if (prop.OwnerId is null) { state.Phase = "landed_unowned"; return; }
        if (prop.OwnerId == player.Id || prop.Mortgaged || HasActivePact(state, prop.OwnerId, player.Id))
        {
            state.Phase = "post_action";
            CheckDuelEligibility(state);
            return;
        }

        var rent = CalculateRent(state, tileId, state.LastMoveTotal, player.Id);
        var owner = state.Players.First(p => p.Id == prop.OwnerId);
        var canGorz = state.Mode == "advanced" && player.TokenId == "gorz" && player.PowerReady && prop.Level < 5 && rent > 0;
        var ownerHere = state.Mode == "advanced" && !owner.Bankrupt && !owner.InJail && owner.Position == tileId && !SanctuaryTiles.Contains(tileId);
        if (canGorz || ownerHere)
        {
            state.PendingRent = new PendingRentState { TileId = tileId, OwnerId = owner.Id, Amount = rent, CanUseGorz = canGorz, OwnerOnTile = ownerHere };
            state.Phase = "rent_decision";
            return;
        }

        if (ApplyPayment(state, player, rent, owner.Id, EngineLocalizer.Format("engine.reasons.rent_tile", tile.Name)))
        {
            state.Phase = "post_action";
            CheckDuelEligibility(state);
        }
    }

    private static void BeginActiveDuel(GameState state, string challengerId, string opponentId, int tileId, string stakeType, int rentAmount, Func<double> rng)
    {
        state.ActiveDuel = new ActiveDuelState
        {
            ChallengerId = challengerId,
            OpponentId = opponentId,
            TileId = tileId,
            StakeType = stakeType,
            RentAmount = rentAmount,
            ChallengerRoll = RollDie(rng),
            OpponentRoll = RollDie(rng)
        };
        state.Phase = "duel_resolve";
    }

    private static void CheckDuelEligibility(GameState state)
    {
        if (state.Mode != "advanced" || state.Phase != "post_action") return;
        var player = CurrentPlayer(state);
        if (player.InJail || SanctuaryTiles.Contains(player.Position)) return;
        var opps = ActivePlayers(state).Where(p => p.Id != player.Id && !p.InJail && p.Position == player.Position).Select(p => p.Id).ToList();
        if (opps.Count > 0)
        {
            state.PendingDuel = new PendingDuelOffer { ChallengerId = player.Id, OpponentIds = opps, TileId = player.Position };
            state.Phase = "duel_offer";
        }
    }

    private static void AdvanceHaftKhan(GameState state, PlayerState player, string reason)
    {
        if (state.Mode != "advanced" || player.Bankrupt) return;
        player.HaftKhan++;
        if (player.HaftKhan == 4) { player.Money += 100; player.TaxImmunity++; }
        else if (player.HaftKhan >= 7) { player.HaftKhan = 0; player.FarrahBadges++; player.Money += 50; CheckVictory(state); }
    }

    private static bool CheckVictory(GameState state)
    {
        if (state.Phase == "game_over") return true;
        var active = ActivePlayers(state);
        if (active.Count == 1)
        {
            state.Phase = "game_over";
            state.Winner = new WinnerState { PlayerId = active[0].Id, Reason = EngineLocalizer.Get("engine.reasons.win_last_standing") };
            return true;
        }
        if (state.Mode == "advanced")
        {
            var farrahWinner = active.FirstOrDefault(p => p.FarrahBadges >= TargetFarrahBadges);
            if (farrahWinner is not null)
            {
                state.Phase = "game_over";
                state.Winner = new WinnerState { PlayerId = farrahWinner.Id, Reason = EngineLocalizer.Get("engine.reasons.win_farrah_badges") };
                return true;
            }
            if (state.Cycle > MaxCycles)
            {
                var top = active.OrderByDescending(p => p.Money + p.FarrahBadges * 300).First();
                state.Phase = "game_over";
                state.Winner = new WinnerState { PlayerId = top.Id, Reason = EngineLocalizer.Get("engine.reasons.win_cycle_limit") };
                return true;
            }
        }
        return false;
    }

    private static void SendToJail(GameState state, PlayerState player, string reason)
    {
        player.Position = 10;
        player.InJail = true;
        player.JailTurns = 0;
        state.DoublesStreak = 0;
        state.RolledDoublesThisTurn = false;
        if (state.Phase != "game_over") state.Phase = "post_action";
    }

    private static bool ApplyPayment(GameState state, PlayerState payer, int amount, string? creditorId, string reason)
    {
        if (amount <= 0) return true;
        if (payer.Money >= amount)
        {
            payer.Money -= amount;
            if (creditorId is not null)
            {
                var cred = state.Players.FirstOrDefault(p => p.Id == creditorId);
                if (cred is not null && !cred.Bankrupt) cred.Money += amount;
            }
            return true;
        }
        state.PendingDebt = new PendingDebtState { DebtorId = payer.Id, CreditorId = creditorId, Amount = amount, Reason = reason };
        state.Phase = "debt";
        return false;
    }

    private static void AdvanceAuctionCursor(GameState state)
    {
        var auc = state.Auction!;
        var remaining = auc.EligibleIds.Where(id => !auc.PassedIds.Contains(id)).ToList();
        if (remaining.Count <= 1 && auc.HighestBidderId is not null) { FinalizeAuction(state); return; }
        for (var step = 1; step <= auc.EligibleIds.Count; step++)
        {
            var next = (auc.TurnCursor + step) % auc.EligibleIds.Count;
            if (!auc.PassedIds.Contains(auc.EligibleIds[next])) { auc.TurnCursor = next; return; }
        }
    }

    private static void FinalizeAuction(GameState state)
    {
        var auc = state.Auction!;
        if (auc.HighestBidderId is not null)
        {
            var winner = state.Players.First(p => p.Id == auc.HighestBidderId);
            winner.Money -= auc.HighestBid;
            state.Properties[auc.TileId].OwnerId = winner.Id;
        }
        state.Auction = null;
        state.Phase = "post_action";
    }

    private static void AdvanceTurn(GameState state)
    {
        state.DoublesStreak = 0;
        state.RolledDoublesThisTurn = false;
        state.TradeProposalsThisTurn.Clear();
        for (var step = 1; step <= state.Players.Count; step++)
        {
            var next = (state.CurrentPlayerIndex + step) % state.Players.Count;
            if (!state.Players[next].Bankrupt) { state.CurrentPlayerIndex = next; break; }
        }
        if (!CheckVictory(state)) state.Phase = "pre_roll";
    }

    private static int RollDie(Func<double> rng) => (int)Math.Floor(rng() * 6) + 1;

    private static List<T> Shuffle<T>(IReadOnlyList<T> items, Func<double> rng)
    {
        var list = items.ToList();
        for (var i = list.Count - 1; i > 0; i--)
        {
            var j = (int)Math.Floor(rng() * (i + 1));
            (list[i], list[j]) = (list[j], list[i]);
        }
        return list;
    }

    private static void AddLog(GameState state, string text, string type)
    {
        state.Logs.Insert(0, new LogEntry { Id = ++state.LogCounter, Cycle = state.Cycle, Text = text, Type = type });
        if (state.Logs.Count > 120) state.Logs.RemoveRange(120, state.Logs.Count - 120);
    }
}
