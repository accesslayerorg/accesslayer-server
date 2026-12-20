export const TWAP_WINDOW_KEYS = ['1h', '4h', '24h', '7d'] as const;
export type TwapWindow = (typeof TWAP_WINDOW_KEYS)[number];

export const TWAP_WINDOW_MS: Record<TwapWindow, number> = {
   '1h': 60 * 60 * 1000,
   '4h': 4 * 60 * 60 * 1000,
   '24h': 24 * 60 * 60 * 1000,
   '7d': 7 * 24 * 60 * 60 * 1000,
};
