using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Middleware;

public sealed class RateLimitOptions
{
    public bool Enabled { get; set; } = true;
    public int GeneralLimitPerMinute { get; set; } = 120;
    public int GuestLoginLimitPer10Min { get; set; } = 20;
    public int OtpRequestLimitPer10Min { get; set; } = 5;
    public int OtpVerifyLimitPer10Min { get; set; } = 10;
    public int IapLimitPer5Min { get; set; } = 20;
}

public sealed class SecurityHeadersMiddleware(RequestDelegate next)
{
    public Task InvokeAsync(HttpContext context)
    {
        var headers = context.Response.Headers;
        headers.TryAdd("X-Content-Type-Options", "nosniff");
        headers.TryAdd("Referrer-Policy", "strict-origin-when-cross-origin");
        headers.TryAdd("X-Frame-Options", "DENY");
        return next(context);
    }
}

public sealed class GlobalRateLimitMiddleware(
    RequestDelegate next,
    IRateLimitStore rateLimitStore,
    RateLimitOptions options,
    ILogger<GlobalRateLimitMiddleware> logger)
{
    public async Task InvokeAsync(HttpContext context)
    {
        if (!options.Enabled)
        {
            await next(context);
            return;
        }

        var path = context.Request.Path;
        if (!path.StartsWithSegments("/api", StringComparison.OrdinalIgnoreCase))
        {
            await next(context);
            return;
        }

        var ip = context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        var userId = context.User.FindFirstValue(ClaimTypes.NameIdentifier);
        var identity = !string.IsNullOrWhiteSpace(userId) ? $"u:{userId}" : $"ip:{ip}";

        var (bucket, limit, window) = ResolvePolicy(path, context.Request.Method, ip, identity);
        var decision = await rateLimitStore.TryAcquireAsync(bucket, limit, window, context.RequestAborted);
        if (!decision.Allowed)
        {
            var retryAfterSeconds = Math.Max(1, (int)Math.Ceiling(decision.RetryAfter.TotalSeconds));
            context.Response.Headers["Retry-After"] = retryAfterSeconds.ToString();
            context.Response.Headers["X-RateLimit-Remaining"] = "0";
            context.Response.StatusCode = StatusCodes.Status429TooManyRequests;
            logger.LogWarning("Rate limit exceeded for path {Path} bucket {Bucket}", path.Value, bucket.Split(':')[0]);
            await context.Response.WriteAsJsonAsync(new
            {
                error = "rate_limit_exceeded",
                retryAfterSeconds
            }, context.RequestAborted);
            return;
        }

        context.Response.Headers["X-RateLimit-Remaining"] = decision.Remaining.ToString();
        await next(context);
    }

    private (string Bucket, int Limit, TimeSpan Window) ResolvePolicy(
        PathString path,
        string method,
        string ip,
        string identity)
    {
        if (HttpMethods.IsPost(method))
        {
            if (path.Equals("/api/auth/otp/request", StringComparison.OrdinalIgnoreCase))
                return ($"http:otp_req:{ip}", options.OtpRequestLimitPer10Min, TimeSpan.FromMinutes(10));

            if (path.Equals("/api/auth/otp/verify", StringComparison.OrdinalIgnoreCase))
                return ($"http:otp_ver:{ip}", options.OtpVerifyLimitPer10Min, TimeSpan.FromMinutes(10));

            if (path.Equals("/api/auth/guest", StringComparison.OrdinalIgnoreCase))
                return ($"http:guest:{ip}", options.GuestLoginLimitPer10Min, TimeSpan.FromMinutes(10));

            if (path.StartsWithSegments("/api/market/iap", StringComparison.OrdinalIgnoreCase))
                return ($"http:iap:{identity}:{ip}", options.IapLimitPer5Min, TimeSpan.FromMinutes(5));
        }

        return ($"http:gen:{identity}", options.GeneralLimitPerMinute, TimeSpan.FromMinutes(1));
    }
}

public static class AccessTokenRedactor
{
    public static string RedactPathAndQuery(PathString path, QueryString query)
    {
        if (!query.HasValue)
            return path.Value ?? "/";

        var value = query.Value ?? string.Empty;
        if (!value.Contains("access_token=", StringComparison.OrdinalIgnoreCase))
            return $"{path.Value}{value}";

        var parts = value.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries);
        for (var i = 0; i < parts.Length; i++)
        {
            if (parts[i].StartsWith("access_token=", StringComparison.OrdinalIgnoreCase))
            {
                parts[i] = "access_token=[REDACTED]";
            }
        }

        return $"{path.Value}?{string.Join('&', parts)}";
    }
}
