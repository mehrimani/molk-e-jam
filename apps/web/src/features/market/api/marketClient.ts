import type {
  IapInitiateRequest,
  IapInitiateResponse,
  IapVerifyRequest,
  IapVerifyResponse,
  MarketOverviewDto,
  MarketPurchaseRequest,
  MarketPurchaseResponse
} from '@molk/contracts';
import { t } from '@molk/i18n';
import { authedFetch } from '../../auth/api/authClient';
import { ApiHttpError, readJsonOrThrow } from '../../../shared/api/httpClient';

export { ApiHttpError as MarketApiError };

export async function fetchMarket(): Promise<MarketOverviewDto> {
  const resp = await authedFetch('/api/market');
  return readJsonOrThrow<MarketOverviewDto>(resp, t('market.errors.fetchFailed'));
}

export async function purchaseDailyCosmetic(request: MarketPurchaseRequest): Promise<MarketPurchaseResponse> {
  const resp = await authedFetch('/api/market/purchase', {
    method: 'POST',
    body: JSON.stringify(request)
  });
  return readJsonOrThrow<MarketPurchaseResponse>(resp, t('market.errors.purchaseDailyFailed'));
}

export async function initiateIap(request: IapInitiateRequest): Promise<IapInitiateResponse> {
  const resp = await authedFetch('/api/market/iap/initiate', {
    method: 'POST',
    body: JSON.stringify(request)
  });
  return readJsonOrThrow<IapInitiateResponse>(resp, t('market.errors.initiateIapFailed'));
}

export async function verifyIap(request: IapVerifyRequest): Promise<IapVerifyResponse> {
  const resp = await authedFetch('/api/market/iap/verify', {
    method: 'POST',
    body: JSON.stringify(request)
  });
  return readJsonOrThrow<IapVerifyResponse>(resp, t('market.errors.verifyIapFailed'));
}
