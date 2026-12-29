import type {
  AchievementClaimResponse,
  AchievementsResponse,
  ClaimSeasonTierResponse,
  DailyQuestsResponse,
  HeroStatsResponseDto,
  IapInitiateRequest,
  IapInitiateResponse,
  IapVerifyRequest,
  IapVerifyResponse,
  LeaderboardResponseDto,
  LeagueStatusDto,
  MarketOverviewDto,
  MarketPurchaseRequest,
  MarketPurchaseResponse,
  PinAchievementsResponse,
  QuestClaimResponse,
  SeasonOverviewDto,
  SeasonTrack,
  TreasuryOverviewDto,
  UnlockRoyalPassResponse,
  UpdateLoadoutRequest,
  WalletCurrency,
  WalletLedgerResponse,
  WalletSnapshot,
  WeeklyFarrahAnalyticsDto
} from '@molk/contracts';
import type { HttpClient } from '../httpClient.ts';

export function createLeagueClient(http: HttpClient) {
  return {
    fetchMyLeague: () =>
      http.apiJson<LeagueStatusDto>('/api/league/me', {
        fallbackKey: 'league.errors.fetchMyLeague'
      }),
    fetchLeaderboard: (limit = 10) =>
      http.apiJson<LeaderboardResponseDto>(`/api/leaderboard?limit=${encodeURIComponent(String(limit))}`, {
        auth: false,
        fallbackKey: 'league.errors.fetchLeaderboard'
      })
  };
}

export function createMarketClient(http: HttpClient) {
  return {
    fetchMarket: () =>
      http.apiJson<MarketOverviewDto>('/api/market', {
        fallbackKey: 'market.errors.fetchFailed'
      }),
    purchaseDailyCosmetic: (request: MarketPurchaseRequest) =>
      http.apiJson<MarketPurchaseResponse>('/api/market/purchase', {
        method: 'POST',
        body: JSON.stringify(request),
        fallbackKey: 'market.errors.purchaseDailyFailed'
      }),
    initiateIap: (request: IapInitiateRequest) =>
      http.apiJson<IapInitiateResponse>('/api/market/iap/initiate', {
        method: 'POST',
        body: JSON.stringify(request),
        fallbackKey: 'market.errors.initiateIapFailed'
      }),
    verifyIap: (request: IapVerifyRequest) =>
      http.apiJson<IapVerifyResponse>('/api/market/iap/verify', {
        method: 'POST',
        body: JSON.stringify(request),
        fallbackKey: 'market.errors.verifyIapFailed'
      })
  };
}

export function createQuestsClient(http: HttpClient) {
  return {
    fetchDailyQuests: () =>
      http.apiJson<DailyQuestsResponse>('/api/quests', {
        fallbackKey: 'quests.errors.fetchDailyFailed'
      }),
    rerollDailyQuest: (questId: string) =>
      http.apiJson<DailyQuestsResponse>(`/api/quests/${encodeURIComponent(questId)}/reroll`, {
        method: 'POST',
        fallbackKey: 'quests.errors.rerollFailed'
      }),
    claimDailyQuest: (questId: string) =>
      http.apiJson<QuestClaimResponse>(`/api/quests/${encodeURIComponent(questId)}/claim`, {
        method: 'POST',
        fallbackKey: 'quests.errors.claimDailyFailed'
      }),
    fetchAchievements: () =>
      http.apiJson<AchievementsResponse>('/api/achievements', {
        fallbackKey: 'quests.errors.fetchAchievementsFailed'
      }),
    claimAchievement: (achievementId: string) =>
      http.apiJson<AchievementClaimResponse>(
        `/api/achievements/${encodeURIComponent(achievementId)}/claim`,
        {
          method: 'POST',
          fallbackKey: 'quests.errors.claimAchievementFailed'
        }
      ),
    pinAchievements: (achievementIds: string[]) =>
      http.apiJson<PinAchievementsResponse>('/api/achievements/pin', {
        method: 'PUT',
        body: JSON.stringify({ achievementIds }),
        fallbackKey: 'quests.errors.pinFailed'
      })
  };
}

export function createSeasonClient(http: HttpClient) {
  return {
    fetchCurrentSeason: () =>
      http.apiJson<SeasonOverviewDto>('/api/season/current', {
        fallbackKey: 'season.errors.fetchFailed'
      }),
    claimTier: (tier: number, track: SeasonTrack) =>
      http.apiJson<ClaimSeasonTierResponse>(`/api/season/claim/${tier}`, {
        method: 'POST',
        body: JSON.stringify({ track }),
        fallbackKey: 'season.errors.claimUnavailable'
      }),
    unlockRoyalPass: () =>
      http.apiJson<UnlockRoyalPassResponse>('/api/season/royal-pass/unlock', {
        method: 'POST',
        fallbackKey: 'season.errors.unlockUnavailable'
      })
  };
}

export function createTreasuryClient(http: HttpClient) {
  return {
    fetchTreasury: () =>
      http.apiJson<TreasuryOverviewDto>('/api/treasury', {
        fallbackKey: 'treasury.errors.fetchFailed'
      }),
    updateLoadout: (request: UpdateLoadoutRequest) =>
      http.apiJson<TreasuryOverviewDto>('/api/treasury/loadout', {
        method: 'PUT',
        body: JSON.stringify(request),
        fallbackKey: 'treasury.errors.saveLoadoutFailed'
      })
  };
}

export function createWalletClient(http: HttpClient) {
  return {
    fetchWallet: () =>
      http.apiJson<WalletSnapshot>('/api/wallet', {
        fallbackKey: 'wallet.errors.fetchWallet'
      }),
    fetchTransactions: (limit = 50, currency?: WalletCurrency) => {
      const params = new URLSearchParams({ limit: String(limit) });
      if (currency) params.set('currency', currency);
      return http.apiJson<WalletLedgerResponse>(`/api/wallet/transactions?${params.toString()}`, {
        fallbackKey: 'wallet.errors.fetchTransactions'
      });
    }
  };
}

export function createTelemetryClient(http: HttpClient) {
  return {
    fetchHeroStats: () =>
      http.apiJson<HeroStatsResponseDto>('/api/heroes/stats', {
        fallbackKey: 'telemetry.errors.fetchHeroStats'
      }),
    fetchWeeklyFarrah: () =>
      http.apiJson<WeeklyFarrahAnalyticsDto>('/api/analytics/weekly-farrah', {
        fallbackKey: 'telemetry.errors.fetchWeeklyFarrah'
      })
  };
}
