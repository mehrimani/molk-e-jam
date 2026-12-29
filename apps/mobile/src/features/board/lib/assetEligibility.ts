import { TILES } from '@molk/game-data';
import { getGroupTiles, hasAnyMortgagedInGroup, hasMonopoly } from '@molk/engine';
import { GamePhases, type GameState } from '@molk/contracts';
import type { TranslationKey } from '@molk/i18n';

export interface AssetBuildControl {
  visible: boolean;
  enabled: boolean;
  cost: number;
  isFortressUpgrade: boolean;
  kavehDiscount: number;
  reasonKey?: TranslationKey;
}

export interface AssetSellControl {
  visible: boolean;
  enabled: boolean;
  refund: number;
  reasonKey?: TranslationKey;
}

export interface AssetMortgageControl {
  isMortgaged: boolean;
  enabled: boolean;
  amount: number;
  reasonKey?: TranslationKey;
}

export interface AssetControls {
  buildCostBase: number;
  sellRefundBase: number;
  mortgageValue: number;
  unmortgageCost: number;
  build: AssetBuildControl;
  sell: AssetSellControl;
  mortgage: AssetMortgageControl;
}

export function getAssetControls(state: GameState, playerId: string, tileId: number): AssetControls {
  const tile = TILES[tileId];
  const prop = state.properties[tileId];
  const player = state.players.find((p) => p.id === playerId);
  const buildCostBase = tile?.buildCost ?? 0;
  const sellRefundBase = Math.floor(buildCostBase / 2);
  const mortgageValue = tile?.mortgage ?? 0;
  const isBazuband = state.mode === 'advanced' && player?.tokenId === 'bazuband';
  const unmortgageCost = isBazuband ? mortgageValue : Math.ceil(mortgageValue * 1.1);

  if (!tile || !prop || !player || prop.ownerId !== playerId) {
    return {
      buildCostBase,
      sellRefundBase,
      mortgageValue,
      unmortgageCost,
      build: {
        visible: false,
        enabled: false,
        cost: buildCostBase,
        isFortressUpgrade: false,
        kavehDiscount: 0
      },
      sell: { visible: false, enabled: false, refund: sellRefundBase },
      mortgage: {
        isMortgaged: Boolean(prop?.mortgaged),
        enabled: false,
        amount: prop?.mortgaged ? unmortgageCost : mortgageValue,
        reasonKey: 'mobile.board.assetReasonNotMortgageable'
      }
    };
  }

  const isMyTurn = state.players[state.currentPlayerIndex]?.id === playerId;
  const canBuildPhase = state.phase === GamePhases.PreRoll || state.phase === GamePhases.PostAction;
  const kavehDiscount =
    state.mode === 'advanced' && player.tokenId === 'kaveh' && player.powerReady ? 25 : 0;
  const effectiveBuildCost = buildCostBase > 0 ? Math.max(10, buildCostBase - kavehDiscount) : 0;

  let build: AssetBuildControl;
  if (tile.type !== 'property' || !tile.group || !tile.buildCost) {
    build = {
      visible: false,
      enabled: false,
      cost: 0,
      isFortressUpgrade: false,
      kavehDiscount: 0
    };
  } else {
    const groupTiles = getGroupTiles(tile.group);
    const minLevel = Math.min(...groupTiles.map((t) => state.properties[t.id].level));
    let reasonKey: TranslationKey | undefined;
    if (!isMyTurn) reasonKey = 'mobile.board.assetReasonNotYourTurn';
    else if (!canBuildPhase) reasonKey = 'mobile.board.assetReasonPhase';
    else if (!hasMonopoly(state, playerId, tile.group)) reasonKey = 'mobile.board.assetReasonNoMonopoly';
    else if (hasAnyMortgagedInGroup(state, tile.group)) reasonKey = 'mobile.board.assetReasonGroupMortgaged';
    else if (prop.level >= 5) reasonKey = 'mobile.board.assetReasonMaxLevel';
    else if (prop.level > minLevel) reasonKey = 'mobile.board.assetReasonUnevenBuild';
    else if (prop.level < 4 && state.bankSupply.caravanserais <= 0) reasonKey = 'mobile.board.assetReasonBankSupply';
    else if (prop.level === 4 && state.bankSupply.fortresses <= 0) reasonKey = 'mobile.board.assetReasonBankSupply';
    else if (player.money < effectiveBuildCost) reasonKey = 'mobile.board.assetReasonInsufficientFunds';

    build = {
      visible: true,
      enabled: !reasonKey,
      cost: effectiveBuildCost,
      isFortressUpgrade: prop.level === 4,
      kavehDiscount,
      reasonKey
    };
  }

  let sell: AssetSellControl;
  if (tile.type !== 'property' || !tile.group || !tile.buildCost || prop.level <= 0) {
    sell = { visible: false, enabled: false, refund: sellRefundBase };
  } else {
    const maxLevel = Math.max(...getGroupTiles(tile.group).map((t) => state.properties[t.id].level));
    let reasonKey: TranslationKey | undefined;
    if (!isMyTurn) reasonKey = 'mobile.board.assetReasonNotYourTurn';
    else if (prop.level < maxLevel) reasonKey = 'mobile.board.assetReasonUnevenSell';
    else if (prop.level === 5 && state.bankSupply.caravanserais < 4) reasonKey = 'mobile.board.assetReasonBankSupply';
    sell = {
      visible: true,
      enabled: !reasonKey,
      refund: sellRefundBase,
      reasonKey
    };
  }

  let mortgage: AssetMortgageControl;
  if (!mortgageValue) {
    mortgage = {
      isMortgaged: prop.mortgaged,
      enabled: false,
      amount: 0,
      reasonKey: 'mobile.board.assetReasonNotMortgageable'
    };
  } else if (!prop.mortgaged) {
    const hasGroupBuildings =
      Boolean(tile.group) &&
      tile.type === 'property' &&
      getGroupTiles(tile.group as string).some((t) => state.properties[t.id].level > 0);
    let reasonKey: TranslationKey | undefined;
    if (!isMyTurn) reasonKey = 'mobile.board.assetReasonNotYourTurn';
    else if (hasGroupBuildings) reasonKey = 'mobile.board.assetReasonHasBuildings';
    mortgage = {
      isMortgaged: false,
      enabled: !reasonKey,
      amount: mortgageValue,
      reasonKey
    };
  } else {
    let reasonKey: TranslationKey | undefined;
    if (!isMyTurn) reasonKey = 'mobile.board.assetReasonNotYourTurn';
    else if (player.money < unmortgageCost) reasonKey = 'mobile.board.assetReasonInsufficientFunds';
    mortgage = {
      isMortgaged: true,
      enabled: !reasonKey,
      amount: unmortgageCost,
      reasonKey
    };
  }

  return {
    buildCostBase,
    sellRefundBase,
    mortgageValue,
    unmortgageCost,
    build,
    sell,
    mortgage
  };
}
