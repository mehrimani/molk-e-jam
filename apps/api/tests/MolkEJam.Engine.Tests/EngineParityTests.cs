using MolkEJam.Engine;
using Xunit;

namespace MolkEJam.Engine.Tests;

public sealed class EngineParityTests
{
    private static Func<double> SeqRng(params int[] faces)
    {
        var i = 0;
        return () =>
        {
            var f = faces[i % faces.Length];
            i++;
            return (f - 0.5) / 6.0;
        };
    }

    [Fact]
    public void SharedGameDataLoadsAll40TilesAnd10Tokens()
    {
        Assert.Equal(40, GameDataLoader.Tiles.Count);
        Assert.Equal("دژِ سپید", GameDataLoader.Tiles[14].Name);
        Assert.Equal(10, GameDataLoader.Tokens.Count);
        Assert.Equal(16, GameDataLoader.Cards.Chance.Count);
        Assert.Equal(16, GameDataLoader.Cards.Chest.Count);
    }

    [Fact]
    public void SharedFarrahTokenEnforcesOneUsePerLapAcrossMovementAndHeroicDuel()
    {
        var rng = SeqRng(1, 2, 3, 2, 5, 6);
        var state = GameEngine.CreateGame([
            new PlayerSetupInput("p1", "رستم", "gorz"),
            new PlayerSetupInput("p2", "سهراب", "taj")
        ], "advanced", rng);

        state.Players[1].Position = 5;
        state.Properties[5].OwnerId = "p2";

        Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto { Type = "START_ROLL" }, rng));
        Assert.Equal("dice_decision", state.Phase);
        Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto { Type = "USE_FARRAH_REROLL", DieIndex = 0 }, rng));
        Assert.False(state.Players[0].FarrahRerollReady);

        Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto { Type = "CONFIRM_DICE_MOVE" }, rng));
        Assert.Equal("rent_decision", state.Phase);

        Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto { Type = "RESOLVE_RENT", Choice = "duel_rent" }, rng));
        Assert.Equal("duel_resolve", state.Phase);

        // p1 already spent Farrah on movement -> must fail
        Assert.False(GameEngine.Dispatch(state, new PlayerIntentDto { Type = "DUEL_FARRAH_REROLL", PlayerId = "p1" }, rng));
        // p2 still has Farrah -> succeeds even on p1's turn!
        Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto { Type = "DUEL_FARRAH_REROLL", PlayerId = "p2" }, rng));

        Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto { Type = "FINALIZE_DUEL" }, rng));
        Assert.Equal("post_action", state.Phase);
        Assert.Equal(1, state.Players[1].HaftKhan);
    }

    [Fact]
    public void ThreeFortressesTriggerFarrahVictory()
    {
        var state = GameEngine.CreateGame([
            new PlayerSetupInput("p1", "کیخسرو", "kaveh"),
            new PlayerSetupInput("p2", "افراسیاب", "gorz")
        ]);
        var p1 = state.Players[0];
        p1.Money = 9000;
        foreach (var id in new[] { 1, 3, 6, 8, 9 })
        {
            state.Properties[id].OwnerId = "p1";
            state.Properties[id].Level = 4;
        }
        state.BankCaravanserais = 12;

        Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto { Type = "BUILD", TileId = 1 }));
        Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto { Type = "BUILD", TileId = 3 }));
        Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto { Type = "BUILD", TileId = 6 }));
        Assert.Equal("game_over", state.Phase);
        Assert.Equal("p1", state.Winner?.PlayerId);
    }
}
