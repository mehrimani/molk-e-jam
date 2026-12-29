import type { PaymentCurrency, PaymentProvider } from '@molk/contracts';

export interface StorePurchaseRequest {
  skuId: string;
  checkoutToken: string;
  currency: PaymentCurrency;
  amount: number;
}

export interface StorePurchaseResult {
  status: 'purchased' | 'cancelled' | 'unavailable';
  externalReceiptId?: string;
  receiptToken?: string;
}

export interface NativePaymentAdapter {
  readonly provider: PaymentProvider;
  isAvailable(): Promise<boolean>;
  purchase(request: StorePurchaseRequest): Promise<StorePurchaseResult>;
}
