using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using MolkEJam.Api.Data;
using MolkEJam.Api.Hubs;
using MolkEJam.Api.Services;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();

builder.Services.AddDbContext<AppDbContext>(opt =>
    opt.UseSqlite(builder.Configuration.GetConnectionString("Default") ?? "Data Source=molk-e-jam.db"));
builder.Services.AddSignalR();
builder.Services.AddSingleton<RoomManager>();
builder.Services.AddHostedService<DisconnectBotMonitor>();
builder.Services.AddCors(opt =>
    opt.AddDefaultPolicy(p => p.SetIsOriginAllowed(_ => true).AllowAnyHeader().AllowAnyMethod().AllowCredentials()));

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.EnsureCreated();
}

app.UseCors();

// Serve Remote Asset Pack (/assets/pack/manifest.json and illustrations)
var assetPackDir = Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "..", "..", "..", "..", "packages", "assets", "pack"));
if (Directory.Exists(assetPackDir))
{
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = new PhysicalFileProvider(assetPackDir),
        RequestPath = "/assets/pack",
        ServeUnknownFileTypes = true
    });
}

app.MapGet("/api/health", () => Results.Ok(new { status = "ok", service = "MolkEJam.Api", runtime = ".NET 11" }));
app.MapGet("/api/rooms", (RoomManager rooms) => Results.Ok(rooms.ListPublicRooms()));
app.MapGet("/api/history", async (AppDbContext db) =>
    Results.Ok(await db.MatchHistory.OrderByDescending(m => m.CompletedAtUtc).Take(20).ToListAsync()));

app.MapDefaultEndpoints();
app.MapHub<GameHub>("/hubs/game");

app.Run();
