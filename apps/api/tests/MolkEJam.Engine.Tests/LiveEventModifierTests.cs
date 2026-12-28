using MolkEJam.Engine;
using Xunit;

namespace MolkEJam.Engine.Tests;

public sealed class LiveEventModifierTests
{
    private static List<PlayerSetupInput> TwoPlayers() =>
    [
        new("p1", "رستم", "gorz"),
        new("p2", "سهراب", "taj")
    ];

    [Fact]
    public void EventModifier_StartingHaftKhanAndGoldBonus_AppliedOnGameCreation()
    {
        var modifier = new EventModifier
        {
            EventId = "shab-e-div-e-sepid",
            EventName = "شبِ دیوِ سپید و قلهٔ دماوند",
            DuelStakeMultiplier = 2.0,
            StartingHaftKhan = 2,
            StartingGoldBonus = 200
        };

        var state = GameEngine.CreateGame(
            TwoPlayers(),
            "advanced",
            ruleset: new RulesetFlags { EventModifier = modifier });

        Assert.All(state.Players, p =>
        {
            Assert.Equal(2, p.HaftKhan);
            Assert.Equal(1700, p.Money);
        });
        Assert.Contains(state.Logs, l => l.Type == "epic" && l.Text.Contains("شبِ دیوِ سپید"));
    }

    [Fact]
    public void EventModifier_DuelStakeMultiplier_DoublesGoldStakeAndRentPenalty()
    {
        var modifier = new EventModifier
        {
            EventId = "shab-e-div-e-sepid",
            EventName = "شبِ دیوِ سپید",
            DuelStakeMultiplier = 2.0
        };

        // 1) Challenger wins gold50 duel -> wins 100 instead of 50
        var stateWin = GameEngine.CreateGame(
            TwoPlayers(),
            "advanced",
            ruleset: new RulesetFlags { EventModifier = modifier });
        stateWin.Phase = "duel_resolve";
        stateWin.ActiveDuel = new ActiveDuelState
        {
            ChallengerId = "p1",
            OpponentId = "p2",
            TileId = 1,
            StakeType = "gold50",
            ChallengerRoll = 6,
            OpponentRoll = 2
        };

        Assert.True(GameEngine.Dispatch(stateWin, new PlayerIntentDto { Type = "FINALIZE_DUEL" }));
        Assert.Equal(1600, stateWin.Players[0].Money);
        Assert.Equal(1400, stateWin.Players[1].Money);

        // 2) Challenger loses gold50 duel -> pays 100 instead of 50
        var stateLose = GameEngine.CreateGame(
            TwoPlayers(),
            "advanced",
            ruleset: new RulesetFlags { EventModifier = modifier });
        stateLose.Phase = "duel_resolve";
        stateLose.ActiveDuel = new ActiveDuelState
        {
            ChallengerId = "p1",
            OpponentId = "p2",
            TileId = 1,
            StakeType = "gold50",
            ChallengerRoll = 1,
            OpponentRoll = 5
        };

        Assert.True(GameEngine.Dispatch(stateLose, new PlayerIntentDto { Type = "FINALIZE_DUEL" }));
        Assert.Equal(1400, stateLose.Players[0].Money);
        Assert.Equal(1600, stateLose.Players[1].Money);

        // 3) Challenger loses rent_waiver duel -> pays rent + 50 (25 * 2) instead of rent + 25
        var stateRentLose = GameEngine.CreateGame(
            TwoPlayers(),
            "advanced",
            ruleset: new RulesetFlags { EventModifier = modifier });
        stateRentLose.Phase = "duel_resolve";
        stateRentLose.ActiveDuel = new ActiveDuelState
        {
            ChallengerId = "p1",
            OpponentId = "p2",
            TileId = 1,
            StakeType = "rent_waiver",
            RentAmount = 80,
            ChallengerRoll = 2,
            OpponentRoll = 6
        };

        Assert.True(GameEngine.Dispatch(stateRentLose, new PlayerIntentDto { Type = "FINALIZE_DUEL" }));
        Assert.Equal(1500 - (80 + 50), stateRentLose.Players[0].Money);
        Assert.Equal(1500 + (80 + 50), stateRentLose.Players[1].Money);
    }

    [Fact]
    public void EventModifier_UtilityRentMultiplier_ScalesUtilityRentOnly()
    {
        var modifier = new EventModifier
        {
            EventId = "shab-e-atashkadeh",
            EventName = "شبِ آتشکدهٔ آذرگشنسب",
            UtilityRentMultiplier = 1.5
        };

        var eventState = GameEngine.CreateGame(
            TwoPlayers(),
            "advanced",
            ruleset: new RulesetFlags { EventModifier = modifier });
        var normalState = GameEngine.CreateGame(TwoPlayers(), "advanced");

        // Tile 12 is کاریز آناهیتا (utility), Tile 28 is آذرگاه مهر (utility)
        eventState.Properties[12].OwnerId = "p2";
        normalState.Properties[12].OwnerId = "p2";

        // 1 utility owned, diceSum = 10 -> base rent = 40, event rent = 60
        Assert.Equal(40, GameEngine.CalculateRent(normalState, 12, diceSum: 10, payerId: "p1"));
        Assert.Equal(60, GameEngine.CalculateRent(eventState, 12, diceSum: 10, payerId: "p1"));

        // 2 utilities owned, diceSum = 10 -> base rent = 100, event rent = 150
        eventState.Properties[28].OwnerId = "p2";
        normalState.Properties[28].OwnerId = "p2";
        Assert.Equal(100, GameEngine.CalculateRent(normalState, 12, diceSum: 10, payerId: "p1"));
        Assert.Equal(150, GameEngine.CalculateRent(eventState, 12, diceSum: 10, payerId: "p1"));

        // Normal property rent is unaffected by UtilityRentMultiplier
        eventState.Properties[1].OwnerId = "p2";
        normalState.Properties[1].OwnerId = "p2";
        Assert.Equal(
            GameEngine.CalculateRent(normalState, 1, diceSum: 10, payerId: "p1"),
            GameEngine.CalculateRent(eventState, 1, diceSum: 10, payerId: "p1"));
    }
}
