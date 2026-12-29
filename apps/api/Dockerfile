FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src

COPY ["apps/api/src/MolkEJam.Api/MolkEJam.Api.csproj", "apps/api/src/MolkEJam.Api/"]
COPY ["apps/api/src/MolkEJam.Engine/MolkEJam.Engine.csproj", "apps/api/src/MolkEJam.Engine/"]
COPY ["apps/api/src/MolkEJam.ServiceDefaults/MolkEJam.ServiceDefaults.csproj", "apps/api/src/MolkEJam.ServiceDefaults/"]
RUN dotnet restore "apps/api/src/MolkEJam.Api/MolkEJam.Api.csproj"

COPY apps/api/src/ apps/api/src/
COPY packages/game-data/ packages/game-data/

RUN dotnet publish "apps/api/src/MolkEJam.Api/MolkEJam.Api.csproj" -c Release -o /app/publish --no-restore /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS final
WORKDIR /app
ENV ASPNETCORE_URLS=http://+:8080 \
    ASPNETCORE_ENVIRONMENT=Production \
    DOTNET_EnableDiagnostics=0

EXPOSE 8080
COPY --from=build /app/publish .
USER app

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8080/health/live || exit 1

ENTRYPOINT ["dotnet", "MolkEJam.Api.dll"]
