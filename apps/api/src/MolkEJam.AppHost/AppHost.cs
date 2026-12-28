var builder = DistributedApplication.CreateBuilder(args);

var api = builder.AddProject<Projects.MolkEJam_Api>("api")
    .WithHttpHealthCheck("/health");

var repoRoot = Path.GetFullPath(Path.Combine(builder.AppHostDirectory, "..", "..", "..", ".."));
var webDir = Path.Combine(repoRoot, "apps", "web");

var npmCmd = OperatingSystem.IsWindows() ? "npm.cmd" : "npm";
builder.AddExecutable("web", npmCmd, webDir, "run", "dev", "--", "--host", "127.0.0.1", "--port", "4174")
    .WithReference(api)
    .WaitFor(api)
    .WithHttpEndpoint(port: 4174, isProxied: false)
    .WithExternalHttpEndpoints();

builder.Build().Run();
