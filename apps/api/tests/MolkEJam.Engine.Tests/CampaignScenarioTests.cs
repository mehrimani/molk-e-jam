using MolkEJam.Engine;
using Xunit;

namespace MolkEJam.Engine.Tests;

public sealed class CampaignScenarioTests
{
    [Fact]
    public void AllSevenCampaignChapters_HaveDistinctScenariosAndValidServerInitialization()
    {
        Assert.Equal(7, CampaignScenarios.Chapters.Count);

        var signatures = new HashSet<string>();

        for (var chapter = 1; chapter <= 7; chapter++)
        {
            var def = CampaignScenarios.GetChapter(chapter);
            Assert.Equal(chapter, def.Chapter);
            Assert.False(string.IsNullOrWhiteSpace(def.Title));
            Assert.False(string.IsNullOrWhiteSpace(def.ObjectiveTitle));
            Assert.True(def.RewardTreasuryGold > 0);
            Assert.True(def.RewardFarrahXp > 0);
            Assert.InRange(def.Opponents.Count, 1, 3);

            var state = GameEngine.CreateCampaignGame(chapter, "رستمِ دستان", "rakhsh");
            Assert.Equal("advanced", state.Mode);
            Assert.Equal(chapter, state.CampaignChapter);
            Assert.Equal("pre_roll", state.Phase);
            Assert.Equal(1 + def.Opponents.Count, state.Players.Count);

            var human = state.Players[0];
            Assert.Equal("p1", human.Id);
            Assert.Equal("رستمِ دستان", human.Name);
            Assert.Equal("rakhsh", human.TokenId);
            Assert.False(human.IsAI);
            Assert.Equal(def.PlayerStartingMoney, human.Money);

            // All opponents must be server-controlled AI with unique tokens
            var usedTokens = new HashSet<string> { human.TokenId };
            for (var i = 1; i < state.Players.Count; i++)
            {
                var bot = state.Players[i];
                Assert.True(bot.IsAI);
                Assert.True(usedTokens.Add(bot.TokenId), $"Duplicate token {bot.TokenId} in chapter {chapter}");
            }

            // Build a scenario signature to confirm each chapter has a distinct starting board/opponent setup
            var ownedSummary = string.Join(",",
                state.Properties
                    .Where(kv => kv.Value.OwnerId is not null)
                    .OrderBy(kv => kv.Key)
                    .Select(kv => $"{kv.Key}:{kv.Value.OwnerId}:{kv.Value.Level}"));
            var sig = $"{def.Opponents.Count}|{human.Money}|{human.Position}|{human.HaftKhan}|{ownedSummary}";
            Assert.True(signatures.Add(sig), $"Chapter {chapter} does not have a distinct starting scenario.");
        }
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(8)]
    public void CreateCampaignGame_InvalidChapter_ThrowsArgumentOutOfRangeException(int invalidChapter)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            GameEngine.CreateCampaignGame(invalidChapter, "رستم", "rakhsh"));
    }

    [Fact]
    public void CreateCampaignGame_AvoidsTokenCollisionWhenHumanPicksBotDefaultToken()
    {
        // Chapter 1's bot defaults to "gorz"; if human chooses "gorz", bot must get an unused token
        var state = GameEngine.CreateCampaignGame(1, "رستم", "gorz");
        Assert.Equal("gorz", state.Players[0].TokenId);
        Assert.NotEqual("gorz", state.Players[1].TokenId);
    }

    [Fact]
    public void CreateCampaignGame_ChapterSeven_InitializesWhiteDemonBossAndSupportsFullTurnExecution()
    {
        var state = GameEngine.CreateCampaignGame(7, "رستم", "rakhsh");
        var human = state.Players[0];
        var boss = state.Players[1];

        Assert.Equal(3, human.HaftKhan);
        Assert.Equal(1, human.FarrahBadges);
        Assert.Equal(1, boss.FarrahBadges);
        Assert.Equal(boss.Id, state.Properties[37].OwnerId);
        Assert.Equal(boss.Id, state.Properties[39].OwnerId);
        Assert.Equal(1, state.Properties[37].Level);
        Assert.Equal(1, state.Properties[39].Level);
        Assert.Equal(30, state.BankCaravanserais);

        // Execute a human roll + move to confirm the campaign game state plays cleanly
        Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto { Type = "START_ROLL" }));
        if (state.Phase == "dice_decision")
        {
            Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto { Type = "CONFIRM_DICE_MOVE" }));
        }
        Assert.NotEqual("pre_roll", state.Phase);
    }
}
