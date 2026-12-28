using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Tests;

public sealed class TreasuryAndLoadoutIntegrationTests : IAsyncLifetime
{
    private ApiTestFactory _factory = null!;
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public Task InitializeAsync()
    {
        _factory = new ApiTestFactory();
        return Task.CompletedTask;
    }

    public Task DisposeAsync()
    {
        _factory.Dispose();
        return Task.CompletedTask;
    }

    private async Task<(HttpClient Client, string UserId, string AccessToken)> CreateAuthenticatedClientAsync(string displayName = "پهلوانِ گنجینه")
    {
        var client = _factory.CreateClient();
        var deviceId = $"treasury-dev-{Guid.NewGuid():N}";
        var loginResp = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId, displayName });
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);

        var login = await loginResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var userId = login.GetProperty("userId").GetString()!;
        var token = login.GetProperty("accessToken").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return (client, userId, token);
    }

    private HubConnection BuildGameHubConnection(string accessToken)
    {
        var baseUri = _factory.Server.BaseAddress;
        return new HubConnectionBuilder()
            .WithUrl(new Uri(baseUri, $"/hubs/game?access_token={Uri.EscapeDataString(accessToken)}"), opts =>
            {
                opts.HttpMessageHandlerFactory = _ => _factory.Server.CreateHandler();
                opts.Transports = HttpTransportType.LongPolling;
            })
            .Build();
    }

    [Fact]
    public async Task GetTreasury_Returns80ItemCatalog_DefaultOwnedItems_AndReusesChestOwnedCosmetics()
    {
        using var anonClient = _factory.CreateClient();
        var unauthResp = await anonClient.GetAsync("/api/treasury");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthResp.StatusCode);

        var (client, _, _) = await CreateAuthenticatedClientAsync();
        using var _ = client;

        var resp = await client.GetAsync("/api/treasury");
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);
        var treasury = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);

        var expectedCount = MolkEJam.Api.Services.TreasuryCatalog.All.Count;
        Assert.True(expectedCount >= 80);
        Assert.Equal(expectedCount, treasury.GetProperty("totalCount").GetInt32());
        var items = treasury.GetProperty("items").EnumerateArray().ToList();
        Assert.Equal(expectedCount, items.Count);

        // Distinct IDs across expected categories
        var ids = items.Select(i => i.GetProperty("id").GetString()!).ToHashSet(StringComparer.Ordinal);
        Assert.Equal(expectedCount, ids.Count);

        var categories = items.Select(i => i.GetProperty("category").GetString()!).ToHashSet(StringComparer.Ordinal);
        Assert.Contains("board_theme", categories);
        Assert.Contains("dice_skin", categories);
        Assert.Contains("avatar_frame", categories);
        Assert.Contains("hero_skin", categories);
        Assert.Contains("relic_crest", categories);
        Assert.Contains("rajaz_pack", categories);

        // Default owned items & default equipped loadout
        var loadout = treasury.GetProperty("loadout");
        Assert.Equal("theme_lapis", loadout.GetProperty("equippedThemeId").GetString());
        Assert.Equal("dice_default_ivory", loadout.GetProperty("equippedDiceId").GetString());
        Assert.Equal("frame_default_gold", loadout.GetProperty("equippedFrameId").GetString());
        Assert.Empty(loadout.GetProperty("pinnedRelicIds").EnumerateArray());

        var ownedIds = treasury.GetProperty("ownedCosmeticIds").EnumerateArray().Select(e => e.GetString()!).ToHashSet();
        Assert.Contains("theme_lapis", ownedIds);
        Assert.Contains("dice_default_ivory", ownedIds);
        Assert.Contains("frame_default_gold", ownedIds);
        Assert.DoesNotContain("theme_atash", ownedIds);
        Assert.Equal(ownedIds.Count, treasury.GetProperty("ownedCount").GetInt32());

        // Opening a Royal Chest grants a cosmetic into PlayerOwnedCosmetics; Treasury must reuse it
        var openResp = await client.PostAsync("/api/chests/free/open", null);
        Assert.Equal(HttpStatusCode.OK, openResp.StatusCode);
        var openJson = await openResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var chestCosmeticId = openJson.GetProperty("cosmetic").GetProperty("cosmeticId").GetString()!;

        var refreshed = await client.GetFromJsonAsync<JsonElement>("/api/treasury", JsonOpts);
        var refreshedOwned = refreshed.GetProperty("ownedCosmeticIds").EnumerateArray().Select(e => e.GetString()!).ToHashSet();
        Assert.Contains(chestCosmeticId, refreshedOwned);
        Assert.Equal(ownedIds.Count + 1, refreshed.GetProperty("ownedCount").GetInt32());
    }

    [Fact]
    public async Task UpdateLoadout_RejectsUnownedItems_AndPersistsOwnedThemeDiceFrameAndPinnedRelics()
    {
        var (client, userId, _) = await CreateAuthenticatedClientAsync();
        using var _ = client;

        // 1. Equipping unowned theme_atash must be rejected
        var unownedThemeResp = await client.PutAsJsonAsync("/api/treasury/loadout", new
        {
            equippedThemeId = "theme_atash"
        });
        Assert.Equal(HttpStatusCode.Forbidden, unownedThemeResp.StatusCode);
        var errJson = await unownedThemeResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("cosmetic_not_owned", errJson.GetProperty("code").GetString());

        // 2. Equipping unowned dice skin must be rejected
        var unownedDiceResp = await client.PutAsJsonAsync("/api/treasury/loadout", new
        {
            equippedDiceId = "dice_jam_e_jam"
        });
        Assert.Equal(HttpStatusCode.Forbidden, unownedDiceResp.StatusCode);

        // 3. Wrong category (putting a dice skin in theme slot) must be rejected with 400
        var wrongCatResp = await client.PutAsJsonAsync("/api/treasury/loadout", new
        {
            equippedThemeId = "dice_default_ivory"
        });
        Assert.Equal(HttpStatusCode.BadRequest, wrongCatResp.StatusCode);

        // 4. Grant theme_atash, dice_jam_e_jam, frame_derafsh_kavian, and 6 relics via ITreasuryService.GrantCosmeticAsync
        var relicIds = new[]
        {
            "crest_rakhsh_hoof",
            "crest_gorz_gaosar",
            "crest_simurgh_seal",
            "crest_jam_e_jam",
            "crest_arash_bow",
            "crest_derafsh_kavian"
        };

        using (var scope = _factory.Services.CreateScope())
        {
            var treasuryService = scope.ServiceProvider.GetRequiredService<ITreasuryService>();

            var g1 = await treasuryService.GrantCosmeticAsync(userId, "theme_atash", "season_pass");
            Assert.True(g1.Success);
            Assert.False(g1.AlreadyOwned);

            // Idempotent re-grant
            var g1Dup = await treasuryService.GrantCosmeticAsync(userId, "theme_atash", "season_pass");
            Assert.True(g1Dup.Success);
            Assert.True(g1Dup.AlreadyOwned);

            Assert.True((await treasuryService.GrantCosmeticAsync(userId, "dice_jam_e_jam", "shop")).Success);
            Assert.True((await treasuryService.GrantCosmeticAsync(userId, "frame_derafsh_kavian", "shop")).Success);
            foreach (var r in relicIds)
            {
                Assert.True((await treasuryService.GrantCosmeticAsync(userId, r, "campaign")).Success);
            }
            // Grant a 7th relic to test max-6 validation
            Assert.True((await treasuryService.GrantCosmeticAsync(userId, "crest_kiani_crown", "campaign")).Success);
        }

        // 5. Pinning 7 relics must be rejected (max 6)
        var tooManyRelicsResp = await client.PutAsJsonAsync("/api/treasury/loadout", new
        {
            pinnedRelicIds = relicIds.Append("crest_kiani_crown").ToArray()
        });
        Assert.Equal(HttpStatusCode.BadRequest, tooManyRelicsResp.StatusCode);

        // 6. Equip valid owned theme, dice, frame, and 6 pinned relics
        var validResp = await client.PutAsJsonAsync("/api/treasury/loadout", new
        {
            equippedThemeId = "theme_atash",
            equippedDiceId = "dice_jam_e_jam",
            equippedFrameId = "frame_derafsh_kavian",
            pinnedRelicIds = relicIds
        });
        Assert.Equal(HttpStatusCode.OK, validResp.StatusCode);

        // 7. Verify persistence on subsequent GET /api/treasury
        var persisted = await client.GetFromJsonAsync<JsonElement>("/api/treasury", JsonOpts);
        var loadout = persisted.GetProperty("loadout");
        Assert.Equal("theme_atash", loadout.GetProperty("equippedThemeId").GetString());
        Assert.Equal("dice_jam_e_jam", loadout.GetProperty("equippedDiceId").GetString());
        Assert.Equal("frame_derafsh_kavian", loadout.GetProperty("equippedFrameId").GetString());
        var pinned = loadout.GetProperty("pinnedRelicIds").EnumerateArray().Select(x => x.GetString()!).ToArray();
        Assert.Equal(relicIds, pinned);
    }

    [Fact]
    public async Task MatchRoomState_BroadcastsEquippedDiceFrameAndTokenMotifToOpponents_WhileKeepingThemePersonal()
    {
        var (client1, userId1, token1) = await CreateAuthenticatedClientAsync("رستمِ آتشین");
        var (client2, userId2, token2) = await CreateAuthenticatedClientAsync("تهمینهٔ لاجوردی");
        using var _1 = client1;
        using var _2 = client2;

        // Grant and equip distinct cosmetics for P1 (theme_atash) and P2 (theme_lapis)
        using (var scope = _factory.Services.CreateScope())
        {
            var treasuryService = scope.ServiceProvider.GetRequiredService<ITreasuryService>();
            await treasuryService.GrantCosmeticAsync(userId1, "theme_atash", "test");
            await treasuryService.GrantCosmeticAsync(userId1, "dice_jam_e_jam", "test");
            await treasuryService.GrantCosmeticAsync(userId1, "frame_derafsh_kavian", "test");

            await treasuryService.GrantCosmeticAsync(userId2, "dice_simurgh_feather", "test");
            await treasuryService.GrantCosmeticAsync(userId2, "frame_silver_shamseh", "test");
        }

        Assert.Equal(HttpStatusCode.OK, (await client1.PutAsJsonAsync("/api/treasury/loadout", new
        {
            equippedThemeId = "theme_atash",
            equippedDiceId = "dice_jam_e_jam",
            equippedFrameId = "frame_derafsh_kavian"
        })).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await client2.PutAsJsonAsync("/api/treasury/loadout", new
        {
            equippedThemeId = "theme_lapis",
            equippedDiceId = "dice_simurgh_feather",
            equippedFrameId = "frame_silver_shamseh"
        })).StatusCode);

        await using var hub1 = BuildGameHubConnection(token1);
        await using var hub2 = BuildGameHubConnection(token2);

        var p2States = new ConcurrentQueue<JsonElement>();
        var p2StateReady = new TaskCompletionSource<JsonElement>(TaskCreationOptions.RunContinuationsAsynchronously);
        hub2.On<JsonElement>("StateUpdated", state =>
        {
            p2States.Enqueue(state);
            p2StateReady.TrySetResult(state);
        });

        await hub1.StartAsync();
        await hub2.StartAsync();

        var created = await hub1.InvokeAsync<JsonElement>("CreateRoom", "رستمِ آتشین", "rakhsh", "advanced", true);
        var roomCode = created.GetProperty("roomCode").GetString()!;

        var joined = await hub2.InvokeAsync<JsonElement>("JoinRoom", roomCode, "تهمینهٔ لاجوردی", "bazuband");
        var lobbyMembers = joined.GetProperty("members").EnumerateArray().ToList();
        Assert.Equal(2, lobbyMembers.Count);

        var m1 = lobbyMembers.First(m => m.GetProperty("playerId").GetString() == "p1");
        var m2 = lobbyMembers.First(m => m.GetProperty("playerId").GetString() == "p2");

        Assert.Equal("dice_jam_e_jam", m1.GetProperty("cosmetics").GetProperty("diceSkinId").GetString());
        Assert.Equal("frame_derafsh_kavian", m1.GetProperty("cosmetics").GetProperty("frameId").GetString());
        Assert.Equal("rakhsh", m1.GetProperty("cosmetics").GetProperty("tokenMotif").GetString());
        Assert.False(m1.GetProperty("cosmetics").TryGetProperty("equippedThemeId", out _));
        Assert.False(m1.GetProperty("cosmetics").TryGetProperty("themeId", out _));

        Assert.Equal("dice_simurgh_feather", m2.GetProperty("cosmetics").GetProperty("diceSkinId").GetString());
        Assert.Equal("frame_silver_shamseh", m2.GetProperty("cosmetics").GetProperty("frameId").GetString());
        Assert.Equal("bazuband", m2.GetProperty("cosmetics").GetProperty("tokenMotif").GetString());

        await hub1.InvokeAsync("StartMatch", roomCode, 0);

        var broadcastState = await p2StateReady.Task.WaitAsync(TimeSpan.FromSeconds(5));
        var players = broadcastState.GetProperty("players").EnumerateArray().ToList();
        Assert.Equal(2, players.Count);

        var p1 = players.First(p => p.GetProperty("id").GetString() == "p1");
        var p2 = players.First(p => p.GetProperty("id").GetString() == "p2");

        // Opponent (P2) receives P1's equipped dice skin, hero frame, and token motif
        Assert.Equal("dice_jam_e_jam", p1.GetProperty("cosmetics").GetProperty("diceSkinId").GetString());
        Assert.Equal("frame_derafsh_kavian", p1.GetProperty("cosmetics").GetProperty("frameId").GetString());
        Assert.Equal("rakhsh", p1.GetProperty("cosmetics").GetProperty("tokenMotif").GetString());

        // P2's own cosmetics are also broadcast
        Assert.Equal("dice_simurgh_feather", p2.GetProperty("cosmetics").GetProperty("diceSkinId").GetString());
        Assert.Equal("frame_silver_shamseh", p2.GetProperty("cosmetics").GetProperty("frameId").GetString());
        Assert.Equal("bazuband", p2.GetProperty("cosmetics").GetProperty("tokenMotif").GetString());

        // UI theme is strictly personal and never broadcast in GameState
        Assert.False(p1.GetProperty("cosmetics").TryGetProperty("themeId", out _));
        Assert.False(p1.GetProperty("cosmetics").TryGetProperty("equippedThemeId", out _));

        // Zero P2W: both players start with identical standard match stats
        Assert.Equal(1500, p1.GetProperty("money").GetInt32());
        Assert.Equal(1500, p2.GetProperty("money").GetInt32());
        Assert.Equal(0, p1.GetProperty("farrahBadges").GetInt32());
        Assert.Equal(0, p2.GetProperty("farrahBadges").GetInt32());
        Assert.Equal(0, p1.GetProperty("haftKhan").GetInt32());
        Assert.Equal(0, p2.GetProperty("haftKhan").GetInt32());
    }
}
