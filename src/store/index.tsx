import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { detectLocale, makeT, type TFunction } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { today } from '@/lib/dates';
import { withPriceHistory } from '@/lib/billing';
import type { AppData, Settings, Subscription } from '@/lib/types';
import { defaultSettings, loadData, saveData, wipeData } from './storage';

interface StoreValue {
  ready: boolean;
  subscriptions: Subscription[];
  settings: Settings;
  t: TFunction;
  locale: string;
  language: 'en' | 'es';
  money: (value: number, compact?: boolean) => string;
  upsert: (sub: Subscription) => void;
  remove: (id: string) => void;
  markCancelled: (id: string) => void;
  reactivate: (id: string) => void;
  markReviewed: (id: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  replaceAll: (data: AppData) => void;
  wipe: () => Promise<void>;
}

const Ctx = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const loc = useMemo(() => detectLocale(), []);
  const fallbackCurrency = loc.currency ?? 'USD';
  const [data, setData] = useState<AppData>({ version: 2, subscriptions: [], settings: defaultSettings(fallbackCurrency) });
  const [ready, setReady] = useState(false);
  const hydrated = useRef(false);

  useEffect(() => {
    loadData(fallbackCurrency).then((d) => {
      setData(d);
      hydrated.current = true;
      setReady(true);
    });
  }, [fallbackCurrency]);

  // Persist after every change, but never before the first load finished.
  useEffect(() => {
    if (hydrated.current) saveData(data).catch(() => {});
  }, [data]);

  const patchSubs = useCallback((fn: (subs: Subscription[]) => Subscription[]) => {
    setData((d) => ({ ...d, subscriptions: fn(d.subscriptions) }));
  }, []);

  const value = useMemo<StoreValue>(() => {
    const t = makeT(loc.language);
    return {
      ready,
      subscriptions: data.subscriptions,
      settings: data.settings,
      t,
      locale: loc.tag,
      language: loc.language,
      money: (v, compact) => formatMoney(v, data.settings.currency, loc.tag, compact),
      upsert: (sub) =>
        patchSubs((subs) => (subs.some((s) => s.id === sub.id)
          ? subs.map((s) => (s.id === sub.id ? withPriceHistory(s, sub, today()) : s))
          : [...subs, sub])),
      remove: (id) => patchSubs((subs) => subs.filter((s) => s.id !== id)),
      markCancelled: (id) =>
        patchSubs((subs) => subs.map((s) => (s.id === id ? { ...s, status: 'cancelled', cancelledAt: today() } : s))),
      reactivate: (id) =>
        patchSubs((subs) =>
          subs.map((s) => (s.id === id ? { ...s, status: 'active', cancelledAt: undefined, lastReviewedAt: today() } : s)),
        ),
      markReviewed: (id) => patchSubs((subs) => subs.map((s) => (s.id === id ? { ...s, lastReviewedAt: today() } : s))),
      updateSettings: (patch) => setData((d) => ({ ...d, settings: { ...d.settings, ...patch } })),
      replaceAll: (next) => setData(next),
      wipe: async () => {
        await wipeData();
        setData({ version: 2, subscriptions: [], settings: defaultSettings(fallbackCurrency) });
      },
    };
  }, [data, ready, loc, patchSubs, fallbackCurrency]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): StoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside <StoreProvider>');
  return v;
}
