using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace MolkEJam.Api.Data.Migrations.Postgres;

/// <inheritdoc />
public partial class _20261229082602_InitialPostgres : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "CampaignProgress",
            columns: table => new
            {
                Id = table.Column<int>(type: "integer", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                UserId = table.Column<string>(type: "text", nullable: false),
                Chapter = table.Column<int>(type: "integer", nullable: false),
                Completed = table.Column<bool>(type: "boolean", nullable: false),
                RewardClaimed = table.Column<bool>(type: "boolean", nullable: false),
                Attempts = table.Column<int>(type: "integer", nullable: false),
                FirstCompletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_CampaignProgress", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "FreeChestStates",
            columns: table => new
            {
                UserId = table.Column<string>(type: "text", nullable: false),
                Charges = table.Column<int>(type: "integer", nullable: false),
                LastRechargeAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                FreeOpensCount = table.Column<int>(type: "integer", nullable: false),
                VictoryChestsGrantedCount = table.Column<int>(type: "integer", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_FreeChestStates", x => x.UserId);
            });

        migrationBuilder.CreateTable(
            name: "Friendships",
            columns: table => new
            {
                Id = table.Column<string>(type: "text", nullable: false),
                RequesterUserId = table.Column<string>(type: "text", nullable: false),
                AddresseeUserId = table.Column<string>(type: "text", nullable: false),
                Status = table.Column<string>(type: "text", nullable: false),
                CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Friendships", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "LiveEvents",
            columns: table => new
            {
                Id = table.Column<string>(type: "text", nullable: false),
                TitleFa = table.Column<string>(type: "text", nullable: false),
                SubtitleFa = table.Column<string>(type: "text", nullable: false),
                BannerAssetKey = table.Column<string>(type: "text", nullable: false),
                RecommendedTheme = table.Column<string>(type: "text", nullable: false),
                StartsAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                EndsAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                EventModifierJson = table.Column<string>(type: "text", nullable: false),
                MilestonesJson = table.Column<string>(type: "text", nullable: false),
                PointsForParticipation = table.Column<int>(type: "integer", nullable: false),
                PointsForVictory = table.Column<int>(type: "integer", nullable: false),
                IsEnabled = table.Column<bool>(type: "boolean", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_LiveEvents", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "MatchHistory",
            columns: table => new
            {
                Id = table.Column<int>(type: "integer", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                MatchId = table.Column<Guid>(type: "uuid", nullable: false),
                RoomCode = table.Column<string>(type: "text", nullable: false),
                WinnerName = table.Column<string>(type: "text", nullable: false),
                Reason = table.Column<string>(type: "text", nullable: false),
                CyclesPlayed = table.Column<int>(type: "integer", nullable: false),
                CompletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_MatchHistory", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Notifications",
            columns: table => new
            {
                Id = table.Column<string>(type: "text", nullable: false),
                UserId = table.Column<string>(type: "text", nullable: false),
                Type = table.Column<string>(type: "text", nullable: false),
                Title = table.Column<string>(type: "text", nullable: false),
                Body = table.Column<string>(type: "text", nullable: false),
                PayloadJson = table.Column<string>(type: "text", nullable: true),
                IsRead = table.Column<bool>(type: "boolean", nullable: false),
                CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                ReadAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Notifications", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "OtpChallenges",
            columns: table => new
            {
                Id = table.Column<int>(type: "integer", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                PhoneNumber = table.Column<string>(type: "text", nullable: false),
                CodeHash = table.Column<string>(type: "text", nullable: false),
                CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                ExpiresAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                Consumed = table.Column<bool>(type: "boolean", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_OtpChallenges", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "PaymentReceipts",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                ExternalReceiptId = table.Column<string>(type: "text", nullable: false),
                UserId = table.Column<string>(type: "text", nullable: false),
                Provider = table.Column<string>(type: "text", nullable: false),
                SkuId = table.Column<string>(type: "text", nullable: false),
                SkuType = table.Column<string>(type: "text", nullable: false),
                Currency = table.Column<string>(type: "text", nullable: false),
                Amount = table.Column<decimal>(type: "numeric", nullable: false),
                Status = table.Column<string>(type: "text", nullable: false),
                FulfillmentJson = table.Column<string>(type: "text", nullable: false),
                VerifiedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PaymentReceipts", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "PlayerAchievements",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                UserId = table.Column<string>(type: "text", nullable: false),
                AchievementId = table.Column<string>(type: "text", nullable: false),
                Progress = table.Column<int>(type: "integer", nullable: false),
                Unlocked = table.Column<bool>(type: "boolean", nullable: false),
                UnlockedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                Claimed = table.Column<bool>(type: "boolean", nullable: false),
                ClaimedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                IsPinned = table.Column<bool>(type: "boolean", nullable: false),
                PinOrder = table.Column<int>(type: "integer", nullable: true),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PlayerAchievements", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "PlayerChests",
            columns: table => new
            {
                Id = table.Column<string>(type: "text", nullable: false),
                UserId = table.Column<string>(type: "text", nullable: false),
                Tier = table.Column<string>(type: "text", nullable: false),
                SlotIndex = table.Column<int>(type: "integer", nullable: false),
                Status = table.Column<string>(type: "text", nullable: false),
                UnlockDurationSeconds = table.Column<int>(type: "integer", nullable: false),
                GrantedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                UnlockStartedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                UnlocksAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                OpenedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                SpeedupUsed = table.Column<bool>(type: "boolean", nullable: false),
                SourceMatchId = table.Column<Guid>(type: "uuid", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PlayerChests", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "PlayerDailyMetrics",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                UserId = table.Column<string>(type: "text", nullable: false),
                TehranDate = table.Column<string>(type: "text", nullable: false),
                FarrahXpEarned = table.Column<int>(type: "integer", nullable: false),
                MatchesCompleted = table.Column<int>(type: "integer", nullable: false),
                Wins = table.Column<int>(type: "integer", nullable: false),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PlayerDailyMetrics", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "PlayerDailyQuestMetas",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                UserId = table.Column<string>(type: "text", nullable: false),
                TehranDate = table.Column<string>(type: "text", nullable: false),
                RerollsUsed = table.Column<int>(type: "integer", nullable: false),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PlayerDailyQuestMetas", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "PlayerEventProgress",
            columns: table => new
            {
                Id = table.Column<int>(type: "integer", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                UserId = table.Column<string>(type: "text", nullable: false),
                EventId = table.Column<string>(type: "text", nullable: false),
                EpicPoints = table.Column<int>(type: "integer", nullable: false),
                MatchesPlayed = table.Column<int>(type: "integer", nullable: false),
                MatchesWon = table.Column<int>(type: "integer", nullable: false),
                ClaimedMilestonesJson = table.Column<string>(type: "text", nullable: false),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PlayerEventProgress", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "PlayerHeroStats",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                UserId = table.Column<string>(type: "text", nullable: false),
                HeroId = table.Column<string>(type: "text", nullable: false),
                MatchesPlayed = table.Column<int>(type: "integer", nullable: false),
                Wins = table.Column<int>(type: "integer", nullable: false),
                ZoorBazooBonus = table.Column<int>(type: "integer", nullable: false),
                TakhtBonus = table.Column<int>(type: "integer", nullable: false),
                KheradBonus = table.Column<int>(type: "integer", nullable: false),
                PaydariBonus = table.Column<int>(type: "integer", nullable: false),
                FarrahBonus = table.Column<int>(type: "integer", nullable: false),
                RecentSamplesJson = table.Column<string>(type: "text", nullable: false),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PlayerHeroStats", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "PlayerOwnedCosmetics",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                UserId = table.Column<string>(type: "text", nullable: false),
                CosmeticId = table.Column<string>(type: "text", nullable: false),
                Category = table.Column<string>(type: "text", nullable: false),
                Rarity = table.Column<string>(type: "text", nullable: false),
                AcquiredAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                Source = table.Column<string>(type: "text", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PlayerOwnedCosmetics", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "PlayerQuests",
            columns: table => new
            {
                Id = table.Column<string>(type: "text", nullable: false),
                UserId = table.Column<string>(type: "text", nullable: false),
                TehranDate = table.Column<string>(type: "text", nullable: false),
                SlotIndex = table.Column<int>(type: "integer", nullable: false),
                QuestDefinitionId = table.Column<string>(type: "text", nullable: false),
                Difficulty = table.Column<string>(type: "text", nullable: false),
                Progress = table.Column<int>(type: "integer", nullable: false),
                Target = table.Column<int>(type: "integer", nullable: false),
                Completed = table.Column<bool>(type: "boolean", nullable: false),
                Claimed = table.Column<bool>(type: "boolean", nullable: false),
                ClaimedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PlayerQuests", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "PlayerSeasonProgress",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                UserId = table.Column<string>(type: "text", nullable: false),
                SeasonId = table.Column<string>(type: "text", nullable: false),
                SeasonXp = table.Column<int>(type: "integer", nullable: false),
                CurrentTier = table.Column<int>(type: "integer", nullable: false),
                RoyalPassUnlocked = table.Column<bool>(type: "boolean", nullable: false),
                RoyalPassUnlockedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                ClaimedFreeTiersJson = table.Column<string>(type: "text", nullable: false),
                ClaimedRoyalTiersJson = table.Column<string>(type: "text", nullable: false),
                PeakMmr = table.Column<int>(type: "integer", nullable: false),
                PeakLeagueTierId = table.Column<string>(type: "text", nullable: false),
                PeakLeagueTierNameFa = table.Column<string>(type: "text", nullable: false),
                SeasonEndRewardSent = table.Column<bool>(type: "boolean", nullable: false),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PlayerSeasonProgress", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "RefreshTokens",
            columns: table => new
            {
                Id = table.Column<int>(type: "integer", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                UserId = table.Column<string>(type: "text", nullable: false),
                TokenHash = table.Column<string>(type: "text", nullable: false),
                ExpiresAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                RevokedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                ReplacedByTokenHash = table.Column<string>(type: "text", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_RefreshTokens", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Rooms",
            columns: table => new
            {
                RoomCode = table.Column<string>(type: "text", nullable: false),
                MatchId = table.Column<Guid>(type: "uuid", nullable: false),
                HostName = table.Column<string>(type: "text", nullable: false),
                Mode = table.Column<string>(type: "text", nullable: false),
                IsPublic = table.Column<bool>(type: "boolean", nullable: false),
                IsRanked = table.Column<bool>(type: "boolean", nullable: false),
                CampaignChapter = table.Column<int>(type: "integer", nullable: true),
                CampaignUserId = table.Column<string>(type: "text", nullable: true),
                LiveEventId = table.Column<string>(type: "text", nullable: true),
                Started = table.Column<bool>(type: "boolean", nullable: false),
                Settled = table.Column<bool>(type: "boolean", nullable: false),
                MembersJson = table.Column<string>(type: "text", nullable: false),
                StateJson = table.Column<string>(type: "text", nullable: false),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Rooms", x => x.RoomCode);
            });

        migrationBuilder.CreateTable(
            name: "Seasons",
            columns: table => new
            {
                Id = table.Column<string>(type: "text", nullable: false),
                SeasonNumber = table.Column<int>(type: "integer", nullable: false),
                TitleFa = table.Column<string>(type: "text", nullable: false),
                SubtitleFa = table.Column<string>(type: "text", nullable: false),
                BannerAssetKey = table.Column<string>(type: "text", nullable: false),
                StartsAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                EndsAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                TotalTiers = table.Column<int>(type: "integer", nullable: false),
                XpPerTier = table.Column<int>(type: "integer", nullable: false),
                RoyalPassGemCost = table.Column<int>(type: "integer", nullable: false),
                IsActive = table.Column<bool>(type: "boolean", nullable: false),
                RolledOverAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Seasons", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "SettlementOutbox",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                MatchId = table.Column<Guid>(type: "uuid", nullable: false),
                RoomCode = table.Column<string>(type: "text", nullable: false),
                HookName = table.Column<string>(type: "text", nullable: false),
                PayloadJson = table.Column<string>(type: "text", nullable: false),
                Status = table.Column<string>(type: "text", nullable: false),
                Attempts = table.Column<int>(type: "integer", nullable: false),
                NextRetryAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                LastError = table.Column<string>(type: "text", nullable: true),
                CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                CompletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SettlementOutbox", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Users",
            columns: table => new
            {
                Id = table.Column<string>(type: "text", nullable: false),
                DeviceId = table.Column<string>(type: "text", nullable: true),
                AuthType = table.Column<string>(type: "text", nullable: false),
                PhoneNumber = table.Column<string>(type: "text", nullable: true),
                OAuthProvider = table.Column<string>(type: "text", nullable: true),
                OAuthSubject = table.Column<string>(type: "text", nullable: true),
                CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Users", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "WalletTransactions",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                UserId = table.Column<string>(type: "text", nullable: false),
                Currency = table.Column<string>(type: "text", nullable: false),
                Direction = table.Column<string>(type: "text", nullable: false),
                Amount = table.Column<int>(type: "integer", nullable: false),
                SignedDelta = table.Column<int>(type: "integer", nullable: false),
                BalanceAfter = table.Column<int>(type: "integer", nullable: false),
                IdempotencyKey = table.Column<string>(type: "text", nullable: false),
                Reason = table.Column<string>(type: "text", nullable: false),
                ReferenceId = table.Column<string>(type: "text", nullable: true),
                CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_WalletTransactions", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "PlayerProfiles",
            columns: table => new
            {
                UserId = table.Column<string>(type: "text", nullable: false),
                DisplayName = table.Column<string>(type: "text", nullable: false),
                PlayerTag = table.Column<string>(type: "text", nullable: false),
                StartersLocked = table.Column<bool>(type: "boolean", nullable: false),
                StarterHeroesJson = table.Column<string>(type: "text", nullable: false),
                UnlockedHeroesJson = table.Column<string>(type: "text", nullable: false),
                TreasuryGold = table.Column<int>(type: "integer", nullable: false),
                FarrahGems = table.Column<int>(type: "integer", nullable: false),
                FarrahXp = table.Column<int>(type: "integer", nullable: false),
                Level = table.Column<int>(type: "integer", nullable: false),
                Mmr = table.Column<int>(type: "integer", nullable: false),
                RankedMatchesPlayed = table.Column<int>(type: "integer", nullable: false),
                RankedWins = table.Column<int>(type: "integer", nullable: false),
                LeaverStrikes = table.Column<int>(type: "integer", nullable: false),
                LastLeaverStrikeAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                QueueBanUntilUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                PinnedAchievementsJson = table.Column<string>(type: "text", nullable: false),
                EquippedThemeId = table.Column<string>(type: "text", nullable: false),
                EquippedDiceId = table.Column<string>(type: "text", nullable: false),
                EquippedFrameId = table.Column<string>(type: "text", nullable: false),
                PinnedRelicIdsJson = table.Column<string>(type: "text", nullable: false),
                PinnedRajazJson = table.Column<string>(type: "text", nullable: false),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PlayerProfiles", x => x.UserId);
                table.ForeignKey(
                    name: "FK_PlayerProfiles_Users_UserId",
                    column: x => x.UserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "Wallets",
            columns: table => new
            {
                UserId = table.Column<string>(type: "text", nullable: false),
                TreasuryGold = table.Column<int>(type: "integer", nullable: false),
                FarrahGems = table.Column<int>(type: "integer", nullable: false),
                RowVersion = table.Column<long>(type: "bigint", nullable: false),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Wallets", x => x.UserId);
                table.ForeignKey(
                    name: "FK_Wallets_Users_UserId",
                    column: x => x.UserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "IX_CampaignProgress_UserId_Chapter",
            table: "CampaignProgress",
            columns: new[] { "UserId", "Chapter" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Friendships_AddresseeUserId",
            table: "Friendships",
            column: "AddresseeUserId");

        migrationBuilder.CreateIndex(
            name: "IX_Friendships_RequesterUserId",
            table: "Friendships",
            column: "RequesterUserId");

        migrationBuilder.CreateIndex(
            name: "IX_Friendships_RequesterUserId_AddresseeUserId",
            table: "Friendships",
            columns: new[] { "RequesterUserId", "AddresseeUserId" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_LiveEvents_IsEnabled_StartsAtUtc_EndsAtUtc",
            table: "LiveEvents",
            columns: new[] { "IsEnabled", "StartsAtUtc", "EndsAtUtc" });

        migrationBuilder.CreateIndex(
            name: "IX_MatchHistory_CompletedAtUtc",
            table: "MatchHistory",
            column: "CompletedAtUtc");

        migrationBuilder.CreateIndex(
            name: "IX_MatchHistory_MatchId",
            table: "MatchHistory",
            column: "MatchId",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Notifications_UserId_CreatedAtUtc",
            table: "Notifications",
            columns: new[] { "UserId", "CreatedAtUtc" });

        migrationBuilder.CreateIndex(
            name: "IX_Notifications_UserId_IsRead",
            table: "Notifications",
            columns: new[] { "UserId", "IsRead" });

        migrationBuilder.CreateIndex(
            name: "IX_Notifications_UserId_IsRead_CreatedAtUtc",
            table: "Notifications",
            columns: new[] { "UserId", "IsRead", "CreatedAtUtc" });

        migrationBuilder.CreateIndex(
            name: "IX_OtpChallenges_ExpiresAtUtc",
            table: "OtpChallenges",
            column: "ExpiresAtUtc");

        migrationBuilder.CreateIndex(
            name: "IX_OtpChallenges_PhoneNumber",
            table: "OtpChallenges",
            column: "PhoneNumber");

        migrationBuilder.CreateIndex(
            name: "IX_OtpChallenges_PhoneNumber_CreatedAtUtc",
            table: "OtpChallenges",
            columns: new[] { "PhoneNumber", "CreatedAtUtc" });

        migrationBuilder.CreateIndex(
            name: "IX_PaymentReceipts_ExternalReceiptId",
            table: "PaymentReceipts",
            column: "ExternalReceiptId",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_PaymentReceipts_UserId_SkuId",
            table: "PaymentReceipts",
            columns: new[] { "UserId", "SkuId" });

        migrationBuilder.CreateIndex(
            name: "IX_PlayerAchievements_UserId",
            table: "PlayerAchievements",
            column: "UserId");

        migrationBuilder.CreateIndex(
            name: "IX_PlayerAchievements_UserId_AchievementId",
            table: "PlayerAchievements",
            columns: new[] { "UserId", "AchievementId" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_PlayerChests_UserId_SourceMatchId",
            table: "PlayerChests",
            columns: new[] { "UserId", "SourceMatchId" });

        migrationBuilder.CreateIndex(
            name: "IX_PlayerChests_UserId_Status",
            table: "PlayerChests",
            columns: new[] { "UserId", "Status" });

        migrationBuilder.CreateIndex(
            name: "IX_PlayerChests_UserId_Status_UnlocksAtUtc",
            table: "PlayerChests",
            columns: new[] { "UserId", "Status", "UnlocksAtUtc" });

        migrationBuilder.CreateIndex(
            name: "IX_PlayerDailyMetrics_UserId_TehranDate",
            table: "PlayerDailyMetrics",
            columns: new[] { "UserId", "TehranDate" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_PlayerDailyQuestMetas_UserId_TehranDate",
            table: "PlayerDailyQuestMetas",
            columns: new[] { "UserId", "TehranDate" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_PlayerEventProgress_UserId_EventId",
            table: "PlayerEventProgress",
            columns: new[] { "UserId", "EventId" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_PlayerHeroStats_UserId_HeroId",
            table: "PlayerHeroStats",
            columns: new[] { "UserId", "HeroId" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_PlayerOwnedCosmetics_UserId_CosmeticId",
            table: "PlayerOwnedCosmetics",
            columns: new[] { "UserId", "CosmeticId" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_PlayerProfiles_PlayerTag",
            table: "PlayerProfiles",
            column: "PlayerTag",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_PlayerQuests_UserId_TehranDate",
            table: "PlayerQuests",
            columns: new[] { "UserId", "TehranDate" });

        migrationBuilder.CreateIndex(
            name: "IX_PlayerQuests_UserId_TehranDate_SlotIndex",
            table: "PlayerQuests",
            columns: new[] { "UserId", "TehranDate", "SlotIndex" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_PlayerSeasonProgress_SeasonId",
            table: "PlayerSeasonProgress",
            column: "SeasonId");

        migrationBuilder.CreateIndex(
            name: "IX_PlayerSeasonProgress_UserId_SeasonId",
            table: "PlayerSeasonProgress",
            columns: new[] { "UserId", "SeasonId" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_RefreshTokens_ExpiresAtUtc",
            table: "RefreshTokens",
            column: "ExpiresAtUtc");

        migrationBuilder.CreateIndex(
            name: "IX_RefreshTokens_TokenHash",
            table: "RefreshTokens",
            column: "TokenHash",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_RefreshTokens_UserId",
            table: "RefreshTokens",
            column: "UserId");

        migrationBuilder.CreateIndex(
            name: "IX_Rooms_Settled_UpdatedAtUtc",
            table: "Rooms",
            columns: new[] { "Settled", "UpdatedAtUtc" });

        migrationBuilder.CreateIndex(
            name: "IX_Rooms_Started_UpdatedAtUtc",
            table: "Rooms",
            columns: new[] { "Started", "UpdatedAtUtc" });

        migrationBuilder.CreateIndex(
            name: "IX_Seasons_IsActive",
            table: "Seasons",
            column: "IsActive");

        migrationBuilder.CreateIndex(
            name: "IX_Seasons_SeasonNumber",
            table: "Seasons",
            column: "SeasonNumber",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_SettlementOutbox_MatchId_HookName",
            table: "SettlementOutbox",
            columns: new[] { "MatchId", "HookName" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_SettlementOutbox_Status_NextRetryAtUtc",
            table: "SettlementOutbox",
            columns: new[] { "Status", "NextRetryAtUtc" });

        migrationBuilder.CreateIndex(
            name: "IX_Users_DeviceId",
            table: "Users",
            column: "DeviceId",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Users_OAuthProvider_OAuthSubject",
            table: "Users",
            columns: new[] { "OAuthProvider", "OAuthSubject" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Users_PhoneNumber",
            table: "Users",
            column: "PhoneNumber",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_WalletTransactions_IdempotencyKey",
            table: "WalletTransactions",
            column: "IdempotencyKey",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_WalletTransactions_UserId_CreatedAtUtc",
            table: "WalletTransactions",
            columns: new[] { "UserId", "CreatedAtUtc" });
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "CampaignProgress");

        migrationBuilder.DropTable(
            name: "FreeChestStates");

        migrationBuilder.DropTable(
            name: "Friendships");

        migrationBuilder.DropTable(
            name: "LiveEvents");

        migrationBuilder.DropTable(
            name: "MatchHistory");

        migrationBuilder.DropTable(
            name: "Notifications");

        migrationBuilder.DropTable(
            name: "OtpChallenges");

        migrationBuilder.DropTable(
            name: "PaymentReceipts");

        migrationBuilder.DropTable(
            name: "PlayerAchievements");

        migrationBuilder.DropTable(
            name: "PlayerChests");

        migrationBuilder.DropTable(
            name: "PlayerDailyMetrics");

        migrationBuilder.DropTable(
            name: "PlayerDailyQuestMetas");

        migrationBuilder.DropTable(
            name: "PlayerEventProgress");

        migrationBuilder.DropTable(
            name: "PlayerHeroStats");

        migrationBuilder.DropTable(
            name: "PlayerOwnedCosmetics");

        migrationBuilder.DropTable(
            name: "PlayerProfiles");

        migrationBuilder.DropTable(
            name: "PlayerQuests");

        migrationBuilder.DropTable(
            name: "PlayerSeasonProgress");

        migrationBuilder.DropTable(
            name: "RefreshTokens");

        migrationBuilder.DropTable(
            name: "Rooms");

        migrationBuilder.DropTable(
            name: "Seasons");

        migrationBuilder.DropTable(
            name: "SettlementOutbox");

        migrationBuilder.DropTable(
            name: "Wallets");

        migrationBuilder.DropTable(
            name: "WalletTransactions");

        migrationBuilder.DropTable(
            name: "Users");
    }
}
