export const WalletCurrencies = {
  TreasuryGold: 'treasury_gold',
  FarrahGems: 'farrah_gems'
} as const;

export const GamePhases = {
  PreRoll: 'pre_roll',
  DiceDecision: 'dice_decision',
  LandedUnowned: 'landed_unowned',
  RentDecision: 'rent_decision',
  CardDrawn: 'card_drawn',
  DuelOffer: 'duel_offer',
  DuelResolve: 'duel_resolve',
  Auction: 'auction',
  Debt: 'debt',
  PostAction: 'post_action',
  GameOver: 'game_over'
} as const;

export const QueueTypes = {
  RankedSolo: 'ranked_solo',
  QuickMatch: 'quick_match'
} as const;

export const PaymentProviders = {
  Zarinpal: 'zarinpal',
  Cafebazaar: 'cafebazaar',
  Myket: 'myket',
  GooglePlay: 'google_play',
  AppleStorekit: 'apple_storekit'
} as const;

export const PaymentCurrencies = {
  IRR: 'IRR',
  USD: 'USD'
} as const;

export const ErrorCodes = {
  NetworkError: 'NETWORK_ERROR',
  Unauthorized: 'UNAUTHORIZED',
  GuestAccountRequired: 'GUEST_ACCOUNT_REQUIRED',
  InsufficientFunds: 'INSUFFICIENT_FUNDS',
  InvalidReceipt: 'INVALID_RECEIPT',
  RateLimited: 'RATE_LIMITED',
  NotFound: 'NOT_FOUND',
  Conflict: 'CONFLICT',
  ValidationFailed: 'VALIDATION_FAILED',
  ServerError: 'SERVER_ERROR',
  Unknown: 'UNKNOWN_ERROR'
} as const;

export type KnownErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];

export const MatchTimers = {
  TurnSeconds: 35,
  SubDecisionSeconds: 15,
  SpectatorDelaySeconds: 5
} as const;

export const StarterHeroCount = 4;
export const MaxPinnedAchievements = 3;
export const MaxPinnedRajazVerses = 3;
export const MaxVictoryChestSlots = 4;
