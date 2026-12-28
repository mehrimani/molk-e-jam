using MolkEJam.Engine;
using Xunit;

namespace MolkEJam.Engine.Tests;

public sealed class RankedAntiKingmakingTests
{
    private static GameState CreateTwoOrThreePlayerGame(bool isRanked, int playerCount = 3)
    {
        var setups = new List<PlayerSetupInput>
        {
            new("p1", "رستم", "gorz"),
            new("p2", "سهراب", "taj")
        };
        if (playerCount >= 3)
            setups.Add(new("p3", "کیخسرو", "jam"));

        return GameEngine.CreateGame(setups, "advanced", ruleset: new RulesetFlags { IsRanked = isRanked });
    }

    [Fact]
    public void RankedMode_BlocksTradeBelowBasePriceDuringDebtPhase()
    {
        var state = CreateTwoOrThreePlayerGame(isRanked: true);
        // Tile 39 (تخت جمشید) has base price 400
        var tilePrice = GameDataLoader.Tiles[39].Price!.Value;
        state.Properties[39].OwnerId = "p1";
        state.Players[0].Money = 50;
        state.Players[1].Money = 1000;
        state.Phase = "debt";
        state.PendingDebt = new PendingDebtState
        {
            DebtorId = "p1",
            CreditorId = "p3",
            Amount = 300,
            Reason = "راهداری"
        };

        // Attempt to dump tile 39 for less than base price (kingmaking)
        var dumped = GameEngine.Dispatch(state, new PlayerIntentDto
        {
            Type = "TRADE",
            ToId = "p2",
            OfferMoney = 0,
            RequestMoney = tilePrice - 50,
            OfferTileIds = [39],
            RequestTileIds = []
        });

        Assert.False(dumped);
        Assert.Equal("p1", state.Properties[39].OwnerId);
        Assert.Equal(50, state.Players[0].Money);

        // Fair-value sale at base price is allowed in debt phase
        var fairSale = GameEngine.Dispatch(state, new PlayerIntentDto
        {
            Type = "TRADE",
            ToId = "p2",
            OfferMoney = 0,
            RequestMoney = tilePrice,
            OfferTileIds = [39],
            RequestTileIds = []
        });

        Assert.True(fairSale);
        Assert.Equal("p2", state.Properties[39].OwnerId);
        Assert.Equal(50 + tilePrice, state.Players[0].Money);
        Assert.Equal(1000 - tilePrice, state.Players[1].Money);
    }

    [Fact]
    public void NonRankedMode_AllowsTradeBelowBasePriceDuringDebtPhase()
    {
        var state = CreateTwoOrThreePlayerGame(isRanked: false);
        state.Properties[39].OwnerId = "p1";
        state.Players[0].Money = 50;
        state.Players[1].Money = 1000;
        state.Phase = "debt";
        state.PendingDebt = new PendingDebtState
        {
            DebtorId = "p1",
            CreditorId = "p3",
            Amount = 300,
            Reason = "راهداری"
        };

        var traded = GameEngine.Dispatch(state, new PlayerIntentDto
        {
            Type = "TRADE",
            ToId = "p2",
            OfferMoney = 0,
            RequestMoney = 10,
            OfferTileIds = [39],
            RequestTileIds = []
        });

        Assert.True(traded);
        Assert.Equal("p2", state.Properties[39].OwnerId);
        Assert.Equal(60, state.Players[0].Money);
    }

    [Fact]
    public void RankedMode_EnforcesMaxTwoTradeProposalsPerOpponentPerTurn()
    {
        var state = CreateTwoOrThreePlayerGame(isRanked: true, playerCount: 3);
        state.Phase = "post_action";
        state.Players[0].Money = 1000;
        state.Players[1].Money = 1000;
        state.Players[2].Money = 1000;

        var tradeWithP2 = () => new PlayerIntentDto
        {
            Type = "TRADE",
            ToId = "p2",
            OfferMoney = 10,
            RequestMoney = 5,
            OfferTileIds = [],
            RequestTileIds = []
        };

        // 1st and 2nd trades with p2 succeed
        Assert.True(GameEngine.Dispatch(state, tradeWithP2()));
        Assert.True(GameEngine.Dispatch(state, tradeWithP2()));

        // 3rd trade with p2 in the same turn is blocked
        Assert.False(GameEngine.Dispatch(state, tradeWithP2()));

        // Trading with a different opponent (p3) still succeeds
        Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto
        {
            Type = "TRADE",
            ToId = "p3",
            OfferMoney = 10,
            RequestMoney = 5,
            OfferTileIds = [],
            RequestTileIds = []
        }));

        // End turn -> p2's turn -> p2 can trade with p1 (fresh turn counter)
        Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto { Type = "END_TURN" }));
        state.Phase = "post_action";
        Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto
        {
            Type = "TRADE",
            ToId = "p1",
            OfferMoney = 10,
            RequestMoney = 5,
            OfferTileIds = [],
            RequestTileIds = []
        }));
    }

    [Fact]
    public void NonRankedMode_AllowsMoreThanTwoTradesPerOpponentPerTurn()
    {
        var state = CreateTwoOrThreePlayerGame(isRanked: false, playerCount: 2);
        state.Phase = "post_action";

        for (var i = 0; i < 4; i++)
        {
            Assert.True(GameEngine.Dispatch(state, new PlayerIntentDto
            {
                Type = "TRADE",
                ToId = "p2",
                OfferMoney = 10,
                RequestMoney = 5,
                OfferTileIds = [],
                RequestTileIds = []
            }));
        }
    }

    [Fact]
    public void Trade_RejectsDuplicateTileIds_InOfferOrRequest()
    {
        var state = CreateTwoOrThreePlayerGame(isRanked: true);
        state.Phase = "post_action";
        state.Properties[1].OwnerId = "p1";
        state.Properties[3].OwnerId = "p2";

        var dupOffer = GameEngine.Dispatch(state, new PlayerIntentDto
        {
            Type = "TRADE",
            ToId = "p2",
            OfferMoney = 0,
            RequestMoney = 0,
            OfferTileIds = [1, 1],
            RequestTileIds = []
        });
        Assert.False(dupOffer);

        var dupRequest = GameEngine.Dispatch(state, new PlayerIntentDto
        {
            Type = "TRADE",
            ToId = "p2",
            OfferMoney = 0,
            RequestMoney = 0,
            OfferTileIds = [],
            RequestTileIds = [3, 3]
        });
        Assert.False(dupRequest);
    }

    [Fact]
    public void RankedMode_BlocksCashOnlyKingmakingDuringDebtPhase()
    {
        var state = CreateTwoOrThreePlayerGame(isRanked: true);
        state.Players[0].Money = 200;
        state.Players[1].Money = 500;
        state.Phase = "debt";
        state.PendingDebt = new PendingDebtState
        {
            DebtorId = "p1",
            CreditorId = "p3",
            Amount = 400,
            Reason = "راهداری"
        };

        var cashDump = GameEngine.Dispatch(state, new PlayerIntentDto
        {
            Type = "TRADE",
            ToId = "p2",
            OfferMoney = 150,
            RequestMoney = 0,
            OfferTileIds = [],
            RequestTileIds = []
        });

        Assert.False(cashDump);
        Assert.Equal(200, state.Players[0].Money);
        Assert.Equal(500, state.Players[1].Money);
    }

    [Fact]
    public void Build_DoesNotDeductMoneyOrConsumePower_WhenBankStockIsEmpty()
    {
        var setups = new List<PlayerSetupInput>
        {
            new("p1", "کاوه", "kaveh"),
            new("p2", "رستم", "gorz")
        };
        var state = GameEngine.CreateGame(setups, "advanced");
        state.Phase = "post_action";
        // Give p1 monopoly on brown group (tiles 1 and 3)
        state.Properties[1].OwnerId = "p1";
        state.Properties[3].OwnerId = "p1";
        state.Players[0].Money = 500;
        state.Players[0].PowerReady = true;

        // 1. Empty BankCaravanserais
        state.BankCaravanserais = 0;
        var builtCaravanserai = GameEngine.Dispatch(state, new PlayerIntentDto { Type = "BUILD", TileId = 1 });
        Assert.False(builtCaravanserai);
        Assert.Equal(500, state.Players[0].Money);
        Assert.True(state.Players[0].PowerReady);

        // 2. Empty BankFortresses (tiles at level 4)
        state.Properties[1].Level = 4;
        state.Properties[3].Level = 4;
        state.BankFortresses = 0;
        var builtFortress = GameEngine.Dispatch(state, new PlayerIntentDto { Type = "BUILD", TileId = 1 });
        Assert.False(builtFortress);
        Assert.Equal(500, state.Players[0].Money);
        Assert.True(state.Players[0].PowerReady);
    }
}
