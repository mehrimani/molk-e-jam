import React from 'react';
import type {
  AchievementsResponse,
  AchievementsSummaryDto,
  ActiveLiveEventResponse,
  CampaignOverview,
  ChestOverviewDto,
  DailyQuestsResponse,
  GameState,
  HeroStatsResponseDto,
  LeaderboardEntryDto,
  LeagueStatusDto,
  PlayerProfile,
  RankedQueueStatusDto,
  SeasonOverviewDto,
  TreasuryOverviewDto,
  TreasurySummaryDto,
  WalletSnapshot,
  WeeklyFarrahAnalyticsDto
} from '@molk/contracts';
import type { ThemePalette } from '@molk/theme';
import { AchievementsRibbon } from './AchievementsRibbon';
import { CurrencyCountersRow } from './CurrencyCountersRow';
import { DailyQuestsCard } from './DailyQuestsCard';
import { GuestHeroNoticeBanner } from './GuestHeroNoticeBanner';
import { HaftKhanCampaignCard } from './HaftKhanCampaignCard';
import { HeroProfileCard } from './HeroProfileCard';
import { LeaderboardCard } from './LeaderboardCard';
import { LeagueAndQueueCard } from './LeagueAndQueueCard';
import { LiveEventBanner } from './LiveEventBanner';
import { RoyalChestsCard } from './RoyalChestsCard';
import { TreasuryPreviewCard } from './TreasuryPreviewCard';
import { WeeklyFarrahChartCard } from './WeeklyFarrahChartCard';

export interface DashboardViewProps {
  state: GameState;
  theme: ThemePalette;
  assetUrls: Record<string, string>;
  profile?: PlayerProfile | null;
  wallet?: WalletSnapshot | null;
  heroStats?: HeroStatsResponseDto | null;
  weeklyFarrah?: WeeklyFarrahAnalyticsDto | null;
  guestHeroNotice?: string | null;
  onDismissGuestHeroNotice?: () => void;
  dailyQuests?: DailyQuestsResponse | null;
  achievements?: AchievementsResponse | null;
  achievementsSummary?: AchievementsSummaryDto | null;
  onClaimQuest?: (questId: string) => Promise<void>;
  onRerollQuest?: (questId: string) => Promise<void>;
  onOpenAchievements?: () => void;
  chests?: ChestOverviewDto | null;
  onChestsUpdated?: (overview: ChestOverviewDto) => void;
  treasury?: TreasuryOverviewDto | null;
  treasurySummary?: TreasurySummaryDto | null;
  onOpenTreasury?: () => void;
  season?: SeasonOverviewDto | null;
  onOpenSeasonPass?: () => void;
  onWalletUpdated?: (wallet: WalletSnapshot) => void;
  league?: LeagueStatusDto | null;
  leaderboard?: LeaderboardEntryDto[];
  currentUserId?: string | null;
  queueStatus?: RankedQueueStatusDto | null;
  queueBusy?: boolean;
  queueError?: string | null;
  matchedRoomCode?: string | null;
  onToggleRankedQueue?: () => void;
  quickMatchStatus?: RankedQueueStatusDto | null;
  onToggleQuickMatchQueue?: () => void;
  campaign?: CampaignOverview | null;
  campaignLaunching?: boolean;
  campaignError?: string | null;
  liveEvent?: ActiveLiveEventResponse | null;
  liveEventLaunching?: boolean;
  liveEventError?: string | null;
  onEnterBoard: () => void;
  onStartCampaignChapter?: (chapter: number) => void;
  onPlayLiveEvent?: (eventId: string) => void;
  onClaimEventMilestone?: (eventId: string, milestoneIndex: number) => Promise<void>;
  onSelectHeroKey?: (key: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  theme,
  assetUrls,
  profile,
  wallet,
  heroStats,
  weeklyFarrah,
  guestHeroNotice,
  onDismissGuestHeroNotice,
  dailyQuests,
  achievements,
  achievementsSummary,
  onClaimQuest,
  onRerollQuest,
  onOpenAchievements,
  chests,
  onChestsUpdated,
  treasury,
  treasurySummary,
  onOpenTreasury,
  season,
  onOpenSeasonPass,
  onWalletUpdated,
  league,
  leaderboard = [],
  currentUserId,
  queueStatus,
  queueBusy = false,
  queueError,
  matchedRoomCode,
  onToggleRankedQueue,
  quickMatchStatus,
  onToggleQuickMatchQueue,
  campaign,
  campaignLaunching = false,
  campaignError = null,
  liveEvent,
  liveEventLaunching = false,
  liveEventError = null,
  onEnterBoard,
  onStartCampaignChapter,
  onPlayLiveEvent,
  onClaimEventMilestone,
  onSelectHeroKey
}) => {
  const human = state.players.find((p) => !p.isAI) || state.players[0];

  return (
    <section className="dash-grid">
      {/* RIGHT COLUMN IN RTL (5fr): HERO CARD + DAILY KHANS + ACHIEVEMENTS */}
      <div className="stack-20">
        {guestHeroNotice && (
          <GuestHeroNoticeBanner
            notice={guestHeroNotice}
            onDismiss={onDismissGuestHeroNotice}
          />
        )}

        <HeroProfileCard
          theme={theme}
          assetUrls={assetUrls}
          profile={profile}
          heroStats={heroStats}
          onSelectHeroKey={onSelectHeroKey}
        />

        <DailyQuestsCard
          dailyQuests={dailyQuests}
          assetUrls={assetUrls}
          onClaimQuest={onClaimQuest}
          onRerollQuest={onRerollQuest}
          onEnterBoard={onEnterBoard}
        />

        <AchievementsRibbon
          achievements={achievements}
          achievementsSummary={achievementsSummary}
          assetUrls={assetUrls}
          onOpenAchievements={onOpenAchievements}
        />
      </div>

      {/* LEFT COLUMN IN RTL (7fr) */}
      <div className="stack-20">
        {/* TOP ROW: GOLD + FARRAH GEMS + SEASON */}
        <CurrencyCountersRow
          wallet={wallet}
          season={season}
          assetUrls={assetUrls}
          onOpenSeasonPass={onOpenSeasonPass}
        />

        {/* SECOND ROW: SHAHANSHAH LEAGUE + ROYAL CHEST TIMER + 3D GEM */}
        <div className="sub-row-12 sub-row-league">
          <LeagueAndQueueCard
            league={league}
            queueStatus={queueStatus}
            queueBusy={queueBusy}
            queueError={queueError}
            matchedRoomCode={matchedRoomCode}
            onToggleRankedQueue={onToggleRankedQueue}
            quickMatchStatus={quickMatchStatus}
            onToggleQuickMatchQueue={onToggleQuickMatchQueue}
          />

          <RoyalChestsCard
            chests={chests}
            assetUrls={assetUrls}
            onChestsUpdated={onChestsUpdated}
            onWalletUpdated={onWalletUpdated}
          />
        </div>

        {/* THIRD ROW: EVENT BANNER + WEEKLY FARRAH CHART */}
        <div className="sub-row-12 sub-row-event">
          <LiveEventBanner
            theme={theme}
            assetUrls={assetUrls}
            liveEvent={liveEvent}
            liveEventLaunching={liveEventLaunching}
            liveEventError={liveEventError}
            onEnterBoard={onEnterBoard}
            onPlayLiveEvent={onPlayLiveEvent}
            onClaimEventMilestone={onClaimEventMilestone}
          />

          <WeeklyFarrahChartCard weeklyFarrah={weeklyFarrah} />
        </div>

        {/* FOURTH ROW: HAFT-KHAN + TREASURY RELICS + RANKING */}
        <div className="sub-row-12 sub-row-bottom">
          <HaftKhanCampaignCard
            campaign={campaign}
            campaignLaunching={campaignLaunching}
            campaignError={campaignError}
            fallbackHaftKhan={human.haftKhan}
            assetUrls={assetUrls}
            onStartCampaignChapter={onStartCampaignChapter}
            onEnterBoard={onEnterBoard}
          />

          <TreasuryPreviewCard
            treasury={treasury}
            treasurySummary={treasurySummary}
            assetUrls={assetUrls}
            onOpenTreasury={onOpenTreasury}
          />

          <LeaderboardCard
            leaderboard={leaderboard}
            currentUserId={currentUserId}
            players={state.players}
          />
        </div>
      </div>
    </section>
  );
};
