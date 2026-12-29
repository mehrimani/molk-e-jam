using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Tests;

public sealed class PushTokenIntegrationTests
{
    private static readonly JsonSerializerOptions JsonOpts = new() { PropertyNameCaseInsensitive = true };

    private static async Task<(HttpClient Client, string UserId)> CreateAuthedClientAsync(ApiTestFactory factory, string displayName)
    {
        var client = factory.CreateClient();
        var resp = await client.PostAsJsonAsync("/api/auth/guest", new
        {
            deviceId = $"push-dev-{Guid.NewGuid():N}",
            displayName
        });
        resp.EnsureSuccessStatusCode();
        var auth = await resp.Content.ReadFromJsonAsync<AuthTokenResponse>(JsonOpts);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.AccessToken);
        return (client, auth.UserId);
    }

    [Fact]
    public async Task PushTokens_Unauthenticated_Returns401()
    {
        await using var factory = new ApiTestFactory();
        var client = factory.CreateClient();

        var reg = await client.PostAsJsonAsync("/api/notifications/push-tokens", new { token = "ExponentPushToken[abc]", platform = "android" });
        var unreg = await client.PostAsJsonAsync("/api/notifications/push-tokens/unregister", new { token = "ExponentPushToken[abc]" });
        var del = await client.DeleteAsync("/api/notifications/push-tokens?token=ExponentPushToken[abc]");

        Assert.Equal(HttpStatusCode.Unauthorized, reg.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, unreg.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, del.StatusCode);
    }

    [Theory]
    [InlineData("", "android")]
    [InlineData("ExponentPushToken[ok]", "desktop")]
    public async Task PushTokens_InvalidInput_Returns400(string token, string platform)
    {
        await using var factory = new ApiTestFactory();
        var (client, _) = await CreateAuthedClientAsync(factory, "رستم");

        var resp = await client.PostAsJsonAsync("/api/notifications/push-tokens", new { token, platform });
        Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
    }

    [Fact]
    public async Task PushTokens_RegisterTransferAndUnregister_FollowsOwnershipRules()
    {
        await using var factory = new ApiTestFactory();
        var (clientA, userA) = await CreateAuthedClientAsync(factory, "رستم");
        var (clientB, userB) = await CreateAuthedClientAsync(factory, "سهراب");
        const string deviceToken = "ExponentPushToken[shared-device-123]";

        // User A registers
        var regA = await clientA.PostAsJsonAsync("/api/notifications/push-tokens", new { token = deviceToken, platform = "ANDROID" });
        Assert.Equal(HttpStatusCode.OK, regA.StatusCode);
        var bodyA = await regA.Content.ReadFromJsonAsync<PushTokenResponse>(JsonOpts);
        Assert.True(bodyA!.Registered);
        Assert.Equal("android", bodyA.Platform);
        Assert.True(bodyA.Active);

        // User B cannot unregister User A's token
        var unregB = await clientB.PostAsJsonAsync("/api/notifications/push-tokens/unregister", new { token = deviceToken });
        Assert.Equal(HttpStatusCode.OK, unregB.StatusCode);
        using (var doc = JsonDocument.Parse(await unregB.Content.ReadAsStringAsync()))
        {
            Assert.False(doc.RootElement.GetProperty("unregistered").GetBoolean());
        }

        // User B logs in on the same device -> transfers ownership cleanly
        var regB = await clientB.PostAsJsonAsync("/api/notifications/push-tokens", new { token = deviceToken, platform = "ios" });
        Assert.Equal(HttpStatusCode.OK, regB.StatusCode);
        using (var scope = factory.Services.CreateScope())
        {
            var svc = scope.ServiceProvider.GetRequiredService<IPushTokenService>();
            Assert.Empty(await svc.GetActiveTokensForUserAsync(userA));
            var tokensB = await svc.GetActiveTokensForUserAsync(userB);
            Assert.Single(tokensB);
            Assert.Equal("ios", tokensB[0].Platform);
        }

        // User B unregisters via DELETE query param
        var delB = await clientB.DeleteAsync($"/api/notifications/push-tokens?token={Uri.EscapeDataString(deviceToken)}");
        Assert.Equal(HttpStatusCode.OK, delB.StatusCode);
        using (var doc = JsonDocument.Parse(await delB.Content.ReadAsStringAsync()))
        {
            Assert.True(doc.RootElement.GetProperty("unregistered").GetBoolean());
        }

        using (var scope = factory.Services.CreateScope())
        {
            var svc = scope.ServiceProvider.GetRequiredService<IPushTokenService>();
            Assert.Empty(await svc.GetActiveTokensForUserAsync(userB));
        }
    }
}
