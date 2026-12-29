using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Endpoints;

public static class ClaimsPrincipalExtensions
{
    public static string? GetUserId(this ClaimsPrincipal user) =>
        user.FindFirstValue(ClaimTypes.NameIdentifier);
}

public static class EndpointResults
{
    public static IResult Error(int statusCode, string? message, string? code = null) =>
        code is null
            ? Results.Json(new { error = message }, statusCode: statusCode)
            : Results.Json(new { error = message, code }, statusCode: statusCode);

    public static IResult ToHttpResult<T>(
        bool isSuccess,
        T? data,
        int statusCode,
        string? errorMessage,
        string? code = null) =>
        isSuccess
            ? Results.Ok(data)
            : Error(statusCode, errorMessage, code);

    public static IResult ToHttpResult(this WalletMutationResult result) =>
        result.Error switch
        {
            WalletMutationError.None => Results.Ok(new
            {
                wasDuplicate = result.WasDuplicate,
                wallet = result.Wallet,
                transaction = result.Transaction
            }),
            WalletMutationError.UserNotFound => Error(StatusCodes.Status404NotFound, result.ErrorMessage, "user_not_found"),
            WalletMutationError.InsufficientBalance => Error(StatusCodes.Status422UnprocessableEntity, result.ErrorMessage, "insufficient_balance"),
            WalletMutationError.IdempotencyConflict => Error(StatusCodes.Status409Conflict, result.ErrorMessage, "idempotency_conflict"),
            WalletMutationError.ConcurrencyConflict => Error(StatusCodes.Status409Conflict, result.ErrorMessage, "concurrency_conflict"),
            _ => Error(StatusCodes.Status400BadRequest, result.ErrorMessage, "invalid_input")
        };

    public static IResult ToHttpResult<T>(this MetaActionResult<T> result) =>
        ToHttpResult(
            result.Error == MetaActionError.None,
            result.Data,
            result.Error switch
            {
                MetaActionError.NotFound => StatusCodes.Status404NotFound,
                MetaActionError.Conflict => StatusCodes.Status409Conflict,
                _ => StatusCodes.Status400BadRequest
            },
            result.ErrorMessage,
            result.Code);

    public static IResult ToHttpResult<T>(this ChestActionResult<T> result) =>
        ToHttpResult(
            result.Error == ChestActionError.None,
            result.Data,
            result.Error switch
            {
                ChestActionError.NotFound => StatusCodes.Status404NotFound,
                ChestActionError.InsufficientGems => StatusCodes.Status422UnprocessableEntity,
                ChestActionError.NotReady or
                ChestActionError.AlreadyOpened or
                ChestActionError.NotStarted or
                ChestActionError.AlreadyStarted or
                ChestActionError.AnotherChestUnlocking or
                ChestActionError.AlreadyReady => StatusCodes.Status409Conflict,
                _ => StatusCodes.Status400BadRequest
            },
            result.ErrorMessage,
            result.ErrorCode);

    public static IResult ToHttpResult<T>(this SocialActionResult<T> result) =>
        ToHttpResult(
            result.Error == SocialActionError.None,
            result.Data,
            result.Error switch
            {
                SocialActionError.NotFound => StatusCodes.Status404NotFound,
                SocialActionError.Conflict => StatusCodes.Status409Conflict,
                SocialActionError.Forbidden => StatusCodes.Status403Forbidden,
                _ => StatusCodes.Status400BadRequest
            },
            result.ErrorMessage,
            result.Code);

    public static IResult ToHttpResult<T>(this LiveEventActionResult<T> result) =>
        ToHttpResult(
            result.Error == LiveEventActionError.None,
            result.Value,
            result.Error switch
            {
                LiveEventActionError.NotFound or LiveEventActionError.UserNotFound => StatusCodes.Status404NotFound,
                LiveEventActionError.Inactive => StatusCodes.Status409Conflict,
                LiveEventActionError.HeroNotOwned => StatusCodes.Status403Forbidden,
                _ => StatusCodes.Status400BadRequest
            },
            result.ErrorMessage,
            result.Error == LiveEventActionError.HeroNotOwned ? "hero_not_owned" : null);

    public static IResult ToHttpResult<T>(this TreasuryActionResult<T> result) =>
        ToHttpResult(
            result.Error == TreasuryActionError.None,
            result.Data,
            result.Error switch
            {
                TreasuryActionError.NotOwned => StatusCodes.Status403Forbidden,
                TreasuryActionError.NotFound or TreasuryActionError.UserNotFound => StatusCodes.Status404NotFound,
                _ => StatusCodes.Status400BadRequest
            },
            result.ErrorMessage,
            result.Code);

    public static IResult ToHttpResult<T>(this MarketActionResult<T> result) =>
        ToHttpResult(
            result.Error == MarketActionError.None,
            result.Data,
            result.Error switch
            {
                MarketActionError.AccountLinkRequired or MarketActionError.HeroRealMoneyOnly => StatusCodes.Status403Forbidden,
                MarketActionError.NotFound or MarketActionError.UserNotFound => StatusCodes.Status404NotFound,
                MarketActionError.InsufficientBalance => StatusCodes.Status422UnprocessableEntity,
                MarketActionError.Conflict => StatusCodes.Status409Conflict,
                _ => StatusCodes.Status400BadRequest
            },
            result.ErrorMessage,
            result.Code);

    public static IResult ToHttpResult<T>(this SeasonActionResult<T> result) =>
        ToHttpResult(
            result.Error == SeasonActionError.None,
            result.Data,
            result.Error switch
            {
                SeasonActionError.UserNotFound => StatusCodes.Status404NotFound,
                SeasonActionError.RoyalPassRequired => StatusCodes.Status403Forbidden,
                SeasonActionError.TierLocked or SeasonActionError.Conflict => StatusCodes.Status409Conflict,
                SeasonActionError.InsufficientGems => StatusCodes.Status422UnprocessableEntity,
                _ => StatusCodes.Status400BadRequest
            },
            result.ErrorMessage,
            result.Code);
}
