namespace MolkEJam.Api.Services;

public static class PlayerLevelCurve
{
    public const int XpPerLevel = 500;

    public static int CalculateLevel(long farrahXp) =>
        1 + (int)(Math.Max(0L, farrahXp) / XpPerLevel);

    public static int ApplyMonotonic(int currentLevel, long farrahXp) =>
        Math.Max(Math.Max(1, currentLevel), CalculateLevel(farrahXp));
}
