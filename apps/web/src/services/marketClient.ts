import type {
  IapInitiateRequest,
  IapInitiateResponse,
  IapVerifyRequest,
  IapVerifyResponse,
  MarketOverviewDto,
  MarketPurchaseRequest,
  MarketPurchaseResponse
} from '@molk/contracts';
import { authedFetch } from './authClient';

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
    throw await parseError(resp, 'خطا در دریافت اطلاعات چارسویِ کاروان');
  }
  return (await resp.json()) as MarketOverviewDto;
}

export async function purchaseDailyCosmetic(request: MarketPurchaseRequest): Promise<MarketPurchaseResponse> {
  const resp = await authedFetch('/api/market/purchase', {
    method: 'POST',
    body: JSON.stringify(request)
  });
  if (!resp.ok) {
    throw await parseError(resp, 'خطا در خرید قلم تزئینی');
  }
  return (await resp.json()) as MarketPurchaseResponse;
}

export async function initiateIap(request: IapInitiateRequest): Promise<IapInitiateResponse> {
  const resp = await authedFetch('/api/market/iap/initiate', {
    method: 'POST',
    body: JSON.stringify(request)
  });
  if (!resp.ok) {
    throw await parseError(resp, 'خطا در آغاز پرداخت درون‌برنامه‌ای');
  }
  return (await resp.json()) as IapInitiateResponse;
}

export async function verifyIap(request: IapVerifyRequest): Promise<IapVerifyResponse> {
  const resp = await authedFetch('/api/market/iap/verify', {
    method: 'POST',
    body: JSON.stringify(request)
  });
  if (!resp.ok) {
    throw await parseError(resp, 'خطا در تأیید رسید پرداخت');
  }
  return (await resp.json()) as IapVerifyResponse;
}
