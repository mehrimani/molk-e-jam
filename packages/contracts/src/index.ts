import type { CardDef, RajazEmojiDef, RajazSituation, RajazVerseDef, TokenId } from '@molk/game-data';
export type { TokenId };
export * from './constants.ts';

export type GameMode = 'advanced' | 'classic';
export type DifficultyLevel = 'easy' | 'normal' | 'master';

export type GamePhase =
  | 'pre_roll'
  | 'dice_decision'
  | 'landed_unowned'
  | 'rent_decision'
  | 'card_drawn'
  | 'duel_offer'
  | 'duel_resolve'
  | 'auction'
  | 'debt'
  | 'post_action'
  | 'game_over';

export interface PlayerSetupInput {
  id?: string;
  name: string;
  tokenId: TokenId;
  isAI?: boolean;
  aiDifficulty?: DifficultyLevel;
}

export interface PlayerCosmeticLoadout {
  diceSkinId: string;
  frameId: string;
  tokenMotif: string;
}

export interface PlayerState {
  id: string;
  name: string;
  tokenId: TokenId;
  cosmetics?: PlayerCosmeticLoadout;
  isAI: boolean;
  botTakeover?: boolean;
  aiDifficulty: DifficultyLevel;
  connected: boolean;
  money: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  jailFreeCards: Array<'chance' | 'chest'>;
  taxImmunity: number;
  haftKhan: number;
  farrahBadges: number;
  firstFortressBuilt: boolean;
  farrahRerollReady: boolean;
  powerReady: boolean;
  lapCount: number;
  mazandaranBonusThisLap: boolean;
  bankrupt: boolean;
}

export interface PropertyState {
  ownerId: string | null;
  level: number; // 0..4 Caravanserai, 5 Royal Fortress (دژ شاهی)
  mortgaged: boolean;
  fortAwarded: boolean;
}

export interface PeacePact {
  p1: string;
  p2: string;
  roundsRemaining: number;
}

export interface DrawnCardState {
  card: CardDef & { deckType: 'chance' | 'chest' };
  deckType: 'chance' | 'chest';
  canSwap: boolean;
}

export interface PendingRentState {
  tileId: number;
  ownerId: string;
  amount: number;
  canUseGorz: boolean;
  ownerOnTile: boolean;
}

export interface PendingDuelOffer {
  challengerId: string;
  opponentIds: string[];
  tileId: number;
  stakeType: 'gold50' | 'rent_waiver';
  rentAmount: number;
}

export interface ActiveDuelState {
  challengerId: string;
  opponentId: string;
  tileId: number;
  stakeType: 'gold50' | 'rent_waiver';
  rentAmount: number;
  challengerRoll: number;
  opponentRoll: number;
  challengerRerolled: boolean;
  opponentRerolled: boolean;
}

export interface PendingDebtState {
  debtorId: string;
  creditorId: string | null;
  amount: number;
  reason: string;
}

export interface AuctionState {
  tileId: number;
  highestBid: number;
  highestBidderId: string | null;
  eligibleIds: string[];
  passedIds: string[];
  turnCursor: number;
}

export interface PeekModalState {
  deckType: 'chance' | 'chest';
  cards: Array<CardDef & { deckType: 'chance' | 'chest' }>;
}

export interface StandingEntry {
  playerId: string;
  name: string;
  tokenId: TokenId;
  bankrupt: boolean;
  farrahBadges: number;
  money: number;
  netWorth: number;
}

export interface WinnerState {
  playerId: string;
  reason: string;
  standings: StandingEntry[];
}

export interface LogEntry {
  id: number;
  cycle: number;
  text: string;
  type: 'info' | 'good' | 'warn' | 'danger' | 'epic' | 'victory' | 'system';
}

export interface EventModifier {
  eventId?: string | null;
  eventName?: string | null;
  duelStakeMultiplier: number;
  startingHaftKhan: number;
  utilityRentMultiplier: number;
  startingGoldBonus: number;
}

export interface RulesetFlags {
  isRanked: boolean;
  eventModifier?: EventModifier | null;
}

export interface GameState {
  mode: GameMode;
  ruleset?: RulesetFlags;
  campaignChapter?: number | null;
  players: PlayerState[];
  currentPlayerIndex: number;
  cycleAnchorId: string;
  cycle: number;
  doublesStreak: number;
  rolledDoublesThisTurn: boolean;
  lastDice: [number, number];
  lastMoveTotal: number;
  movementShift: number;
  properties: Record<number, PropertyState>;
  bankSupply: {
    caravanserais: number;
    fortresses: number;
  };
  pacts: PeacePact[];
  decks: {
    chance: Array<CardDef & { deckType: 'chance' | 'chest' }>;
    chest: Array<CardDef & { deckType: 'chance' | 'chest' }>;
  };
  phase: GamePhase;
  pendingTileId: number | null;
  pendingRent: PendingRentState | null;
  pendingCard: DrawnCardState | null;
  pendingDuel: PendingDuelOffer | null;
  activeDuel: ActiveDuelState | null;
  pendingDebt: PendingDebtState | null;
  auction: AuctionState | null;
  peekModal: PeekModalState | null;
  winner: WinnerState | null;
  logs: LogEntry[];
  logCounter: number;
}

export type PlayerIntent =
  | { type: 'START_ROLL' }
  | { type: 'USE_FARRAH_REROLL'; dieIndex: 0 | 1 }
  | { type: 'USE_RAKHSH_SHIFT'; delta: 1 | -1 }
  | { type: 'CONFIRM_DICE_MOVE' }
  | { type: 'BUY_PROPERTY' }
  | { type: 'DECLINE_TO_AUCTION' }
  | { type: 'PLACE_BID'; playerId: string; amount: number }
  | { type: 'PASS_BID'; playerId: string }
  | { type: 'RESOLVE_RENT'; choice: 'pay' | 'gorz' | 'duel_rent' }
  | { type: 'SIMURGH_SWAP_CARD' }
  | { type: 'RESOLVE_CARD' }
  | { type: 'OFFER_DUEL_DECISION'; accept: boolean; opponentId?: string }
  | { type: 'DUEL_FARRAH_REROLL'; playerId: string }
  | { type: 'FINALIZE_DUEL' }
  | { type: 'PEEK_CARDS'; deckType: 'chance' | 'chest' }
  | { type: 'REORDER_PEEKED'; deckType: 'chance' | 'chest'; orderedIds: string[] }
  | { type: 'FLY_ARASH'; targetRailroadId: number }
  | { type: 'LEAVE_JAIL'; method: 'pay' | 'card' | 'simurgh' }
  | { type: 'BUILD'; tileId: number }
  | { type: 'SELL_BUILDING'; tileId: number }
  | { type: 'TOGGLE_MORTGAGE'; tileId: number }
  | { type: 'FORM_PACT'; partnerId: string }
  | { type: 'BREAK_PACT'; partnerId: string }
  | {
      type: 'TRADE';
      toId: string;
      offerMoney: number;
      requestMoney: number;
      offerTileIds: number[];
      requestTileIds: number[];
    }
  | { type: 'SETTLE_DEBT' }
  | { type: 'DECLARE_BANKRUPTCY' }
  | { type: 'END_TURN' };

export interface RoomSummary {
  roomCode: string;
  hostName: string;
  mode: GameMode;
  playerCount: number;
  maxPlayers: number;
  started: boolean;
  isPublic: boolean;
}

export interface AssetManifestEntry {
  key: string;
  file: string;
  sha256: string;
  bytes: number;
  category: 'hero' | 'board' | 'token' | 'tile' | 'card';
}

export interface AssetManifest {
  version: string;
  generatedAt: string;
  baseUrl: string;
  assets: AssetManifestEntry[];
}

export type AuthType = 'guest' | 'otp' | 'google' | 'apple';

export interface AuthTokenResponse {
  userId: string;
  authType: AuthType;
  isGuest: boolean;
  displayName: string;
  playerTag?: string;
  startersLocked: boolean;
  accessToken: string;
  accessExpiresAtUtc: string;
  refreshToken: string;
  refreshExpiresAtUtc: string;
}

export interface PlayerProfile {
  userId: string;
  authType: AuthType;
  isGuest: boolean;
  phoneNumber: string | null;
  oauthProvider: string | null;
  displayName: string;
  playerTag?: string;
  startersLocked: boolean;
  starterHeroIds: TokenId[];
  unlockedHeroIds: TokenId[];
  treasuryGold: number;
  farrahGems: number;
  farrahXp: number;
  level: number;
  mmr: number;
  pinnedAchievementIds?: string[];
}

export interface HeroCatalogEntry {
  id: TokenId;
  name: string;
  symbol: string;
  color: string;
  secondaryColor?: string;
  heroId?: string;
  heroName?: string;
  heroTitle?: string;
  heroAssetKey?: string;
  motifName?: string;
  myth: string;
  heroStory?: string;
  whyThisToken?: string;
  powerName: string;
  powerDesc: string;
  triggerType: string;
}

export type WalletCurrency = 'treasury_gold' | 'farrah_gems';
export type WalletDirection = 'credit' | 'debit';

export interface WalletSnapshot {
  userId: string;
  treasuryGold: number;
  farrahGems: number;
  rowVersion: number;
  updatedAtUtc: string;
}

export interface WalletTransaction {
  id: number;
  userId: string;
  currency: WalletCurrency;
  direction: WalletDirection;
  amount: number;
  signedDelta: number;
  balanceAfter: number;
  idempotencyKey: string;
  reason: string;
  referenceId: string | null;
  createdAtUtc: string;
}

export interface WalletLedgerResponse {
  wallet: WalletSnapshot;
  transactions: WalletTransaction[];
}

export interface TurnTimerEvent {
  matchId: string;
  roomCode: string;
  playerId: string;
  phase: GamePhase;
  isSubDecision: boolean;
  durationSeconds: number;
  startedAtUtc: string;
  endsAtUtc: string;
}

export interface BotTakeoverEvent {
  roomCode: string;
  playerId: string;
  name: string;
  reason: 'consecutive_timeouts' | 'disconnect_timeout';
}

export interface MatchStandingDto {
  playerId: string;
  userId: string | null;
  name: string;
  tokenId: TokenId;
  bankrupt: boolean;
  farrahBadges: number;
  money: number;
  netWorth: number;
  botTakeoverActivated: boolean;
}

export interface MatchSummaryDto {
  matchId: string;
  roomCode: string;
  mode: GameMode;
  winnerPlayerId: string;
  winnerName: string;
  reason: string;
  cyclesPlayed: number;
  completedAtUtc: string;
  standings: MatchStandingDto[];
}

export type DailyQuestDifficulty = 'easy' | 'medium' | 'epic';

export interface DailyQuestDto {
  id: string;
  questDefinitionId: string;
  difficulty: DailyQuestDifficulty;
  titleFa: string;
  descriptionFa: string;
  metric: string;
  progress: number;
  target: number;
  completed: boolean;
  claimed: boolean;
  rewardGold: number;
  rewardGems: number;
  rewardFarrahXp: number;
  imageKey: string;
}

export interface DailyQuestsResponse {
  tehranDate: string;
  resetsAtUtc: string;
  secondsUntilReset: number;
  rerollsRemaining: number;
  quests: DailyQuestDto[];
}

export interface QuestClaimResponse {
  wasDuplicate: boolean;
  quest: DailyQuestDto;
  wallet: WalletSnapshot | null;
  farrahXp: number;
  level: number;
}

export interface AchievementItemDto {
  id: string;
  titleFa: string;
  descriptionFa: string;
  category: string;
  categoryFa: string;
  iconKey: string;
  metric: string;
  progress: number;
  target: number;
  unlocked: boolean;
  unlockedAtUtc: string | null;
  claimed: boolean;
  claimedAtUtc: string | null;
  isPinned: boolean;
  pinOrder: number | null;
  rewardGold: number;
  rewardGems: number;
  rewardFarrahXp: number;
}

export interface AchievementsResponse {
  totalCount: number;
  unlockedCount: number;
  claimedCount: number;
  pinnedAchievementIds: string[];
  achievements: AchievementItemDto[];
}

export interface AchievementClaimResponse {
  wasDuplicate: boolean;
  achievement: AchievementItemDto;
  wallet: WalletSnapshot | null;
  farrahXp: number;
  level: number;
}

export interface PinAchievementsResponse {
  pinnedAchievementIds: string[];
}

export type ChestTier = 'free' | 'bronze' | 'silver' | 'gold' | 'kiani';
export type VictoryChestStatus = 'locked' | 'unlocking' | 'ready' | 'opened';

export interface FreeChestStatus {
  charges: number;
  maxCharges: number;
  rechargeHours: number;
  nextChargeAtUtc: string | null;
  remainingSeconds: number;
  isReady: boolean;
}

export interface PlayerChestDto {
  id: string;
  tier: Exclude<ChestTier, 'free'>;
  tierNameFa: string;
  slotIndex: number;
  status: VictoryChestStatus;
  unlockDurationSeconds: number;
  grantedAtUtc: string;
  unlockStartedAtUtc: string | null;
  unlocksAtUtc: string | null;
  remainingSeconds: number;
  speedupGemCost: number;
  speedupUsed: boolean;
}

export interface ChestOverviewDto {
  serverNowUtc: string;
  freeChest: FreeChestStatus;
  maxVictorySlots: number;
  victoryChests: PlayerChestDto[];
}

export interface OpenedCosmeticRewardDto {
  cosmeticId: string;
  nameFa: string;
  category: string;
  rarity: string;
  isDuplicate: boolean;
  duplicateGoldAwarded: number;
}

export interface OpenChestResponseDto {
  chestId: string | null;
  tier: ChestTier;
  tierNameFa: string;
  treasuryGoldAwarded: number;
  totalTreasuryGoldAwarded: number;
  cosmetic: OpenedCosmeticRewardDto;
  wallet: WalletSnapshot;
  overview: ChestOverviewDto;
}

export interface SpeedupChestResponseDto {
  chest: PlayerChestDto;
  gemsSpent: number;
  wallet: WalletSnapshot;
  overview: ChestOverviewDto;
}

export interface LeaderboardEntryDto {
  rank: number;
  userId: string;
  displayName: string;
  mmr: number;
  tierNameFa: string;
  wins: number;
  matchesPlayed: number;
}

export interface LeaderboardResponseDto {
  seasonId: string;
  entries: LeaderboardEntryDto[];
}

export interface LeagueStatusDto {
  userId: string;
  displayName: string;
  mmr: number;
  tierId: string;
  tierNameFa: string;
  division: number;
  lpInTier: number;
  pointsToNextTier: number;
  nextTierNameFa: string | null;
  progressPercent: number;
  rank: number | null;
  wins: number;
  matchesPlayed: number;
  leaverStrikes: number;
  queueBanUntilUtc: string | null;
  queueBanRemainingSeconds: number;
}

export interface RankedQueueStatusDto {
  inQueue: boolean;
  queueSize: number;
  mmr: number;
  currentMmrRange: number;
  enqueuedAtUtc: string | null;
}

export interface MatchFoundPlayerDto {
  playerId: string;
  userId: string;
  displayName: string;
  tokenId: TokenId;
}

export interface MatchFoundEventDto {
  roomCode: string;
  matchId: string;
  mode: GameMode;
  isRanked: boolean;
  players: MatchFoundPlayerDto[];
}

export interface HeroAttributeVectorDto {
  zoorBazoo: number;
  takht: number;
  kherad: number;
  paydari: number;
  farrah: number;
}

export interface HeroTelemetryStatsDto {
  heroId: TokenId;
  heroSlug: string;
  heroName: string;
  heroTitle: string;
  heroAssetKey: string;
  isOwned: boolean;
  statsHiddenUntilPurchased: boolean;
  matchesPlayed: number;
  recentSampleCount: number;
  wins: number;
  baseStats: HeroAttributeVectorDto;
  telemetryBonus: HeroAttributeVectorDto;
  totalStats: HeroAttributeVectorDto;
}

export interface HeroStatsResponseDto {
  windowSize: number;
  heroes: HeroTelemetryStatsDto[];
}

export interface DailyFarrahPointDto {
  tehranDate: string;
  dayIndex: number;
  shortLabel: string;
  labelFa: string;
  farrahXp: number;
  matchesCompleted: number;
  wins: number;
  isPeak: boolean;
  isToday: boolean;
}

export interface WeeklyFarrahAnalyticsDto {
  weekStartTehranDate: string;
  weekEndTehranDate: string;
  totalFarrahXp: number;
  previousWeekFarrahXp: number;
  growthPercent: number;
  peakDay: DailyFarrahPointDto;
  days: DailyFarrahPointDto[];
}

export interface RoomMemberDto {
  playerId: string;
  userId: string | null;
  name: string;
  tokenId: TokenId;
  isAI: boolean;
  isGuestHero: boolean;
  botTakeoverActive: boolean;
}

export interface JoinRoomResponseDto {
  roomCode: string;
  playerId: string;
  tokenId?: TokenId;
  isGuestHero?: boolean;
  guestHeroNotice?: string | null;
  reconnected: boolean;
  members: RoomMemberDto[];
  state?: GameState | null;
}

export interface GuestHeroNoticeEventDto {
  roomCode: string;
  tokenId: TokenId;
  message: string;
}

export type CampaignChapterStatusKind = 'completed' | 'unlocked' | 'locked';

export interface CampaignChapterStatus {
  chapter: number;
  title: string;
  subtitle: string;
  objectiveTitle: string;
  description: string;
  tileAssetKey: string;
  rewardTreasuryGold: number;
  rewardFarrahXp: number;
  opponentCount: number;
  status: CampaignChapterStatusKind;
  completed: boolean;
  rewardClaimed: boolean;
  attempts: number;
  firstCompletedAtUtc: string | null;
}

export interface CampaignOverview {
  currentChapter: number;
  completedCount: number;
  totalChapters: number;
  chapters: CampaignChapterStatus[];
}

export interface CampaignStartResponse {
  roomCode: string;
  matchId: string;
  chapter: number;
  title: string;
  objectiveTitle: string;
  state: GameState;
}

export type RajazKind = 'emoji' | 'verse';

export interface RajazCatalogResponse {
  emojis: RajazEmojiDef[];
  verses: RajazVerseDef[];
  pinnedVerseIds: string[];
  maxPins: number;
}

export interface UpdateRajazPinsResponse {
  pinnedVerseIds: string[];
}

export interface RajazBroadcastEvent {
  roomCode: string;
  senderPlayerId: string;
  senderUserId: string;
  senderName: string;
  senderTokenId: TokenId | string;
  kind: RajazKind;
  itemId: string;
  displayText: string;
  symbol: string | null;
  heroFa: string | null;
  situation: RajazSituation | string | null;
  sentAtUtc: string;
}

export type NotificationType =
  | 'friend_request'
  | 'friend_accepted'
  | 'match_invite'
  | 'chest_ready'
  | 'season_reward'
  | 'system'
  | string;

export interface NotificationDto {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  payloadJson: string | null;
  isRead: boolean;
  createdAtUtc: string;
  readAtUtc: string | null;
}

export interface NotificationsResponseDto {
  unreadCount: number;
  notifications: NotificationDto[];
}

export interface NotificationReceivedEventDto {
  notification: NotificationDto;
  unreadCount: number;
}

export type PresenceStatus = 'online' | 'in_match' | 'offline';

export interface FriendDto {
  friendshipId: string;
  userId: string;
  displayName: string;
  playerTag: string;
  mmr: number;
  presenceStatus: PresenceStatus;
  activeRoomCode: string | null;
}

export interface PendingFriendRequestDto {
  friendshipId: string;
  userId: string;
  displayName: string;
  playerTag: string;
  createdAtUtc: string;
}

export interface FriendsOverviewResponseDto {
  myPlayerTag: string;
  friends: FriendDto[];
  incomingRequests: PendingFriendRequestDto[];
  outgoingRequests: PendingFriendRequestDto[];
}

export interface MatchInviteEventDto {
  roomCode: string;
  senderUserId: string;
  senderDisplayName: string;
  senderPlayerTag: string;
  sentAtUtc: string;
}

export interface FriendPresenceChangedEventDto {
  userId: string;
  status: PresenceStatus;
  activeRoomCode: string | null;
}

export interface SpectatorJoinResponseDto {
  roomCode: string;
  isSpectator: boolean;
  delaySeconds: number;
  state: GameState | null;
}
export interface LiveEventMilestoneDto {
  index: number;
  requiredPoints: number;
  titleFa: string;
  rewardCurrency: WalletCurrency;
  rewardAmount: number;
  rewardCosmeticId: string | null;
  unlocked: boolean;
  claimed: boolean;
}

export interface LiveEventActiveDto {
  id: string;
  titleFa: string;
  subtitleFa: string;
  bannerAssetKey: string;
  recommendedTheme: string;
  startsAtUtc: string;
  endsAtUtc: string;
  remainingSeconds: number;
  modifier: EventModifier;
  pointsForParticipation: number;
  pointsForVictory: number;
  epicPoints: number;
  maxPoints: number;
  matchesPlayed: number;
  matchesWon: number;
  milestones: LiveEventMilestoneDto[];
}

export interface ActiveLiveEventResponse {
  active: boolean;
  serverNowUtc: string;
  event: LiveEventActiveDto | null;
}

export interface PlayLiveEventResponse {
  roomCode: string;
  matchId: string;
  eventId: string;
  eventTitleFa: string;
  modifier: EventModifier;
  state: GameState;
}

export interface ClaimEventMilestoneResponse {
  eventId: string;
  milestoneIndex: number;
  alreadyClaimed: boolean;
  rewardCurrency: WalletCurrency;
  rewardAmount: number;
  rewardCosmeticId: string | null;
  epicPoints: number;
  claimedMilestoneIndices: number[];
  wallet: WalletSnapshot;
}

export type TreasuryCategory =
  | 'board_theme'
  | 'dice_skin'
  | 'avatar_frame'
  | 'hero_skin'
  | 'relic_crest'
  | 'rajaz_pack';

export type TreasuryRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface PlayerLoadoutDto {
  equippedThemeId: string;
  equippedDiceId: string;
  equippedFrameId: string;
  pinnedRelicIds: string[];
}

export interface TreasuryItemDto {
  id: string;
  nameFa: string;
  category: TreasuryCategory;
  categoryFa: string;
  rarity: TreasuryRarity;
  descriptionFa: string;
  previewKey: string;
  badgeColor: string;
  isDefault: boolean;
  themeVariant: 'lapis' | 'atash' | null;
  owned: boolean;
  equipped: boolean;
  pinned: boolean;
}

export interface TreasuryOverviewDto {
  totalCount: number;
  ownedCount: number;
  loadout: PlayerLoadoutDto;
  ownedCosmeticIds: string[];
  items: TreasuryItemDto[];
}

export interface UpdateLoadoutRequest {
  equippedThemeId?: string;
  equippedDiceId?: string;
  equippedFrameId?: string;
  pinnedRelicIds?: string[];
}

export type PaymentProvider =
  | 'zarinpal'
  | 'cafebazaar'
  | 'myket'
  | 'google_play'
  | 'apple_storekit';

export type PaymentCurrency = 'IRR' | 'USD';

export interface MarketHeroOfferDto {
  skuId: string;
  tokenId: string;
  heroId: string;
  heroName: string;
  heroTitle: string;
  tokenName: string;
  powerName: string;
  powerDesc: string;
  heroAssetKey: string;
  realMoneyOnly: boolean;
  priceIrr: number;
  priceUsd: number;
}

export interface MarketDailyCosmeticDto {
  cosmeticId: string;
  nameFa: string;
  category: TreasuryCategory;
  categoryFa: string;
  rarity: TreasuryRarity;
  descriptionFa: string;
  previewKey: string;
  badgeColor: string;
  currency: WalletCurrency;
  price: number;
  owned: boolean;
}

export interface MarketGemPackDto {
  skuId: string;
  titleFa: string;
  subtitleFa: string;
  gemAmount: number;
  bonusPercent: number;
  realMoneyOnly: boolean;
  priceIrr: number;
  priceUsd: number;
}

export interface MarketRoyalPassDto {
  skuId: string;
  titleFa: string;
  subtitleFa: string;
  realMoneyOnly: boolean;
  priceIrr: number;
  priceUsd: number;
  owned: boolean;
}

export interface MarketOverviewDto {
  serverNowUtc: string;
  dailyRotationDate: string;
  secondsUntilDailyReset: number;
  isGuest: boolean;
  accountLinkRequiredForIap: boolean;
  supportedProviders: PaymentProvider[];
  ownedHeroIds: string[];
  heroes: MarketHeroOfferDto[];
  dailyCosmetics: MarketDailyCosmeticDto[];
  gemPacks: MarketGemPackDto[];
  royalPass: MarketRoyalPassDto;
}

export interface MarketPurchaseRequest {
  itemId: string;
  idempotencyKey?: string;
}

export interface MarketPurchaseResponse {
  wasDuplicate: boolean;
  cosmeticId: string;
  currency: WalletCurrency;
  price: number;
  wallet: WalletSnapshot;
}

export interface IapInitiateRequest {
  skuId: string;
  provider: PaymentProvider;
  currency: PaymentCurrency;
}

export interface IapInitiateResponse {
  skuId: string;
  skuType: 'hero_unlock' | 'gem_pack' | 'royal_pass';
  provider: PaymentProvider;
  currency: PaymentCurrency;
  amount: number;
  checkoutToken: string;
  checkoutUrl: string;
}

export interface IapVerifyRequest {
  skuId: string;
  provider: PaymentProvider;
  currency: PaymentCurrency;
  externalReceiptId: string;
  receiptToken: string;
}

export interface IapVerifyResponse {
  wasDuplicate: boolean;
  externalReceiptId: string;
  skuId: string;
  skuType: 'hero_unlock' | 'gem_pack' | 'royal_pass';
  provider: PaymentProvider;
  currency: PaymentCurrency;
  amount: number;
  unlockedHeroId: string | null;
  grantedGems: number;
  royalPassUnlocked: boolean;
  wallet: WalletSnapshot | null;
}

export type SeasonTrack = 'free' | 'royal';
export type SeasonRewardType = 'treasury_gold' | 'farrah_gems' | 'cosmetic';

export interface SeasonRewardDto {
  type: SeasonRewardType;
  amount: number;
  cosmeticId: string | null;
  labelFa: string;
  claimed: boolean;
  canClaim: boolean;
}

export interface SeasonTierDto {
  tier: number;
  requiredXp: number;
  unlocked: boolean;
  freeReward: SeasonRewardDto;
  royalReward: SeasonRewardDto;
}

export interface SeasonOverviewDto {
  seasonId: string;
  seasonNumber: number;
  titleFa: string;
  subtitleFa: string;
  fullNameFa: string;
  bannerAssetKey: string;
  startsAtUtc: string;
  endsAtUtc: string;
  remainingSeconds: number;
  totalTiers: number;
  xpPerTier: number;
  maxSeasonXp: number;
  seasonXp: number;
  currentTier: number;
  xpInCurrentTier: number;
  progressPercent: number;
  royalPassUnlocked: boolean;
  royalPassGemCost: number;
  peakMmr: number;
  peakLeagueTierId: string;
  peakLeagueTierNameFa: string;
  tiers: SeasonTierDto[];
}

export interface ClaimSeasonTierResponse {
  seasonId: string;
  tier: number;
  track: SeasonTrack;
  alreadyClaimed: boolean;
  reward: SeasonRewardDto;
  wallet: WalletSnapshot | null;
  season: SeasonOverviewDto;
}

export interface UnlockRoyalPassResponse {
  seasonId: string;
  alreadyUnlocked: boolean;
  gemsSpent: number;
  wallet: WalletSnapshot;
  season: SeasonOverviewDto;
}

export interface AchievementsSummaryDto {
  totalCount: number;
  unlockedCount: number;
  claimedCount: number;
  pinnedAchievementIds: string[];
  pinnedAchievements: AchievementItemDto[];
}

export interface TreasurySummaryDto {
  totalCount: number;
  ownedCount: number;
  loadout: PlayerLoadoutDto;
  equippedThemeVariant: 'lapis' | 'atash';
  pinnedRelics: TreasuryItemDto[];
}

export interface DashboardSnapshotDto {
  serverNowUtc: string;
  profile: PlayerProfile;
  wallet: WalletSnapshot;
  league: LeagueStatusDto | null;
  leaderboardTop: LeaderboardEntryDto[];
  season: SeasonOverviewDto | null;
  dailyQuests: DailyQuestsResponse | null;
  achievementsSummary: AchievementsSummaryDto | null;
  chests: ChestOverviewDto;
  activeEvent: ActiveLiveEventResponse;
  campaign: CampaignOverview;
  heroStats: HeroStatsResponseDto | null;
  weeklyFarrah: WeeklyFarrahAnalyticsDto;
  treasurySummary: TreasurySummaryDto | null;
  unreadNotificationCount: number;
}

export type PushTokenPlatform = 'android' | 'ios' | 'web';

export interface RegisterPushTokenRequest {
  token: string;
  platform: PushTokenPlatform;
}

export interface UnregisterPushTokenRequest {
  token: string;
}

export interface PushTokenResponse {
  registered: boolean;
  token: string;
  platform: PushTokenPlatform;
  active: boolean;
  updatedAtUtc: string;
}
