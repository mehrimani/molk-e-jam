using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Endpoints;

public static class WalletEndpoints
{
    public static IEndpointRouteBuilder MapWalletEndpoints(this IEndpointRouteBuilder app, bool enableDevEndpoints)
    {
        app.MapGet("/api/wallet", async (ClaimsPrincipal user, IWalletLedgerService walletLedger, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var wallet = await walletLedger.GetWalletAsync(userId, ct);
            return wallet is null ? Results.NotFound() : Results.Ok(wallet);
        }).RequireAuthorization();

        app.MapGet("/api/wallet/transactions", async (int? limit, string? currency, ClaimsPrincipal user, IWalletLedgerService walletLedger, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var ledger = await walletLedger.GetLedgerAsync(userId, limit ?? 50, currency, ct);
            return ledger is null ? Results.NotFound() : Results.Ok(ledger);
        }).RequireAuthorization();

        if (enableDevEndpoints)
        {
            app.MapPost("/api/wallet/credit", async (WalletMutationRequest req, ClaimsPrincipal user, IWalletLedgerService walletLedger, CancellationToken ct) =>
            {
                var userId = user.GetUserId();
                if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
                return (await walletLedger.CreditAsync(userId, req.Currency, req.Amount, req.IdempotencyKey, req.Reason, req.ReferenceId, ct)).ToHttpResult();
            }).RequireAuthorization();

            app.MapPost("/api/wallet/debit", async (WalletMutationRequest req, ClaimsPrincipal user, IWalletLedgerService walletLedger, CancellationToken ct) =>
            {
                var userId = user.GetUserId();
                if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
                return (await walletLedger.DebitAsync(userId, req.Currency, req.Amount, req.IdempotencyKey, req.Reason, req.ReferenceId, ct)).ToHttpResult();
            }).RequireAuthorization();
        }

        return app;
    }
}
