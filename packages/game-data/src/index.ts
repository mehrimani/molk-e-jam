import colorGroups from '../data/color-groups.json' with { type: 'json' };
import tiles from '../data/tiles.json' with { type: 'json' };
import tokens from '../data/tokens.json' with { type: 'json' };
import cards from '../data/cards.json' with { type: 'json' };
import haftKhanNames from '../data/haft-khan.json' with { type: 'json' };
import rajazKhani from '../data/rajaz-khani.json' with { type: 'json' };

export interface ColorGroupDef {
  name: string;
  color: string;
  textColor: string;
  size: number;
}

export type TileType =
  | 'go'
  | 'property'
  | 'railroad'
  | 'utility'
  | 'chance'
  | 'chest'
  | 'tax'
  | 'jail'
  | 'free'
  | 'go_jail';

export interface TileDef {
  id: number;
  type: TileType;
  group?: string;
  name: string;
  subtitle?: string;
  price?: number;
  buildCost?: number;
  rents?: number[];
  mortgage?: number;
  amount?: number;
  isMazandaran?: boolean;
  lore: string;
  whySelected?: string;
}

export type TokenId =
  | 'gorz'
  | 'simurgh'
  | 'derafsh'
  | 'jam'
  | 'rakhsh'
  | 'arash'
  | 'kaveh'
  | 'taj'
  | 'bazuband'
  | 'siavash';

export interface HeroBaseStats {
  zoorBazoo: number;
  takht: number;
  kherad: number;
  paydari: number;
  farrah: number;
}

export interface TokenDef {
  id: TokenId;
  name: string;
  symbol: string;
  color: string;
  secondaryColor?: string;
  heroId: string;
  heroName: string;
  heroTitle: string;
  heroAssetKey: string;
  motifName?: string;
  badgeIcons?: [string, string];
  rating?: number;
  myth: string;
  heroStory: string;
  whyThisToken: string;
  powerName: string;
  powerDesc: string;
  triggerType: string;
  baseStats?: HeroBaseStats;
}

export interface CardDef {
  id: string;
  title: string;
  text: string;
  action: string;
  target?: number;
  collectGo?: boolean;
  rentMult?: number;
  diceMult?: number;
  amount?: number;
  steps?: number;
  perHouse?: number;
  perHotel?: number;
}

export type RajazSituation = 'duel' | 'victory' | 'fortress' | 'escape' | 'greeting' | 'taunt';

export interface RajazEmojiDef {
  id: string;
  nameFa: string;
  symbol: string;
  motifFa: string;
  situation: RajazSituation;
  accentColor: string;
}

export interface RajazVerseDef {
  id: string;
  firstHemistich: string;
  secondHemistich: string;
  fullText: string;
  heroFa: string;
  situation: RajazSituation;
  situationFa: string;
  tags: string[];
}

export interface RajazDataset {
  emojis: RajazEmojiDef[];
  verses: RajazVerseDef[];
}

export const RAJAZ_SITUATION_LABELS: Record<RajazSituation, string> = {
  duel: 'رَزمِ پهلوانی',
  victory: 'پیروزی',
  fortress: 'ساخت دژ شاهی',
  escape: 'رهایی از چاه',
  greeting: 'آغاز نبرد',
  taunt: 'رجزخوانی'
};

export const COLOR_GROUPS: Record<string, ColorGroupDef> = colorGroups;
export const TILES: TileDef[] = tiles as TileDef[];
export const TOKENS: TokenDef[] = tokens as TokenDef[];
export const CHANCE_CARDS: CardDef[] = cards.chance as CardDef[];
export const CHEST_CARDS: CardDef[] = cards.chest as CardDef[];
export const HAFT_KHAN_NAMES: string[] = haftKhanNames;
export const RAJAZ_DATASET: RajazDataset = rajazKhani as RajazDataset;
export const RAJAZ_EMOJIS: RajazEmojiDef[] = RAJAZ_DATASET.emojis;
export const RAJAZ_VERSES: RajazVerseDef[] = RAJAZ_DATASET.verses;
