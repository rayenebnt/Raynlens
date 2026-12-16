import { load, save } from './app';

// News of each sale, for every account (free included): one message when a catalogue is out,
// three days before the sale. By app notification or e-mail; WhatsApp is for the Pro alerts.

export type NewsChannel = 'app' | 'email';
export const NEWS_CHANNELS: NewsChannel[] = ['app', 'email'];

export interface SaleNews {
  on: boolean;
  channels: NewsChannel[];
}

export function loadSaleNews(): SaleNews {
  const n = load<Partial<SaleNews>>('raynlens.saleNews', {});
  const channels = Array.isArray(n.channels) ? NEWS_CHANNELS.filter((c) => n.channels?.includes(c)) : NEWS_CHANNELS;
  return { on: n.on !== false, channels };
}

export const saveSaleNews = (n: SaleNews) => save('raynlens.saleNews', n);
