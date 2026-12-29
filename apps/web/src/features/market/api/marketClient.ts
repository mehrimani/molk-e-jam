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

export class MarketApiError extends Error {
  code?: string;
  status: number;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'MarketApiError';
    this.status = status;
    this.code = code;
  }
}

async function parseError(resp: Response, fallback: string): Promise<MarketApiError> {
  let message = fallback;
  let code: string | undefined;
  try {
    const body = (await resp.json()) as { error?: string; code?: string };
    if (body.error) message = body.error;
    if (body.code) code = body.code;
  } catch {
    // ignore json parse errors
  }
  return new MarketApiError(message, resp.status, code);
}

export async function fetchMarket(): Promise<MarketOverviewDto> {
  const resp = await authedFetch('/api/market');
  if (!resp.ok) {
    throw await parseError(resp, t('market.errors.fetchFailed'));
  }
  return (await resp.json()) as MarketOverviewDto;
}

export async function purchaseDailyCosmetic(request: MarketPurchaseRequest): Promise<MarketPurchaseResponse> {
  const resp = await authedFetch('/api/market/purchase', {
    method: 'POST',
    body: JSON.stringify(request)
  });
  if (!resp.ok) {
    throw await parseError(resp, t('market.errors.purchaseDailyFailed'));
  }
  return (await resp.json()) as MarketPurchaseResponse;
}

export async function initiateIap(request: IapInitiateRequest): Promise<IapInitiateResponse> {
  const resp = await authedFetch('/api/market/iap/initiate', {
    method: 'POST',
    body: JSON.stringify(request)
  });
  if (!resp.ok) {
    throw await parseError(resp, t('market.errors.initiateIapFailed'));
  }
  return (await resp.json()) as IapInitiateResponse;
}

export async function verifyIap(request: IapVerifyRequest): Promise<IapVerifyResponse> {
  const resp = await authedFetch('/api/market/iap/verify', {
    method: 'POST',
    body: JSON.stringify(request)
  });
  if (!resp.ok) {
    throw await parseError(resp, t('market.errors.verifyIapFailed'));
  }
  return (await resp.json()) as IapVerifyResponse;
}
