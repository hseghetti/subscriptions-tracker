import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, screen } from '@testing-library/react-native';
import { useStore } from '@/store';
import { eventually, iso, makeSub, renderWithStore, resetEnvironment, seed, stored } from '@/test/helpers';

beforeEach(resetEnvironment);

let api: ReturnType<typeof useStore>;
function Probe() {
  api = useStore();
  return null;
}
const mount = async () => renderWithStore(<Probe />);
const run = async (fn: () => void | Promise<void>) => act(async () => { await fn(); });

describe('Store', () => {
  it('starts empty with device-derived defaults on a fresh install', async () => {
    await mount();
    await eventually(() => expect(api.ready).toBe(true));
    expect(api.subscriptions).toEqual([]);
    expect(api.settings).toMatchObject({ currency: 'USD', notificationsEnabled: false });
    expect(api.money(12.5)).toBe('$12.50');
  });

  it('loads what was saved', async () => {
    await seed([makeSub({ name: 'Saved' })], { currency: 'EUR' });
    await mount();
    await eventually(() => expect(api.subscriptions.map((s) => s.name)).toEqual(['Saved']));
    expect(api.settings.currency).toBe('EUR');
  });

  it('never overwrites saved data with defaults before hydration finished', async () => {
    await seed([makeSub({ name: 'Precious' })]);
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    await mount();
    await eventually(() => expect(api.ready).toBe(true));
    expect(setItem).not.toHaveBeenCalledWith(expect.anything(), expect.stringContaining('"subscriptions":[]'));
    expect((await stored()).subscriptions[0].name).toBe('Precious');
  });

  it('upsert adds a new subscription and replaces an existing one by id, persisting both', async () => {
    await seed([]);
    await mount();
    await eventually(() => expect(api.ready).toBe(true));
    await run(() => api.upsert(makeSub({ id: 'a', name: 'A' })));
    await run(() => api.upsert(makeSub({ id: 'b', name: 'B' })));
    await run(() => api.upsert(makeSub({ id: 'a', name: 'A2', amount: 99 })));
    expect(api.subscriptions.map((s) => `${s.id}:${s.name}`)).toEqual(['a:A2', 'b:B']);
    await eventually(async () => expect((await stored()).subscriptions.map((s) => s.name)).toEqual(['A2', 'B']));
  });

  it('remove deletes only that subscription', async () => {
    await seed([makeSub({ id: 'a' }), makeSub({ id: 'b' })]);
    await mount();
    await eventually(() => expect(api.ready).toBe(true));
    await run(() => api.remove('a'));
    expect(api.subscriptions.map((s) => s.id)).toEqual(['b']);
    await eventually(async () => expect((await stored()).subscriptions.map((s) => s.id)).toEqual(['b']));
  });

  it('markCancelled stamps today; reactivate undoes it and counts as a review', async () => {
    await seed([makeSub({ id: 'a' })]);
    await mount();
    await eventually(() => expect(api.ready).toBe(true));
    await run(() => api.markCancelled('a'));
    expect(api.subscriptions[0]).toMatchObject({ status: 'cancelled', cancelledAt: iso(0) });
    await run(() => api.reactivate('a'));
    expect(api.subscriptions[0]).toMatchObject({ status: 'active', lastReviewedAt: iso(0) });
    expect(api.subscriptions[0].cancelledAt).toBeUndefined();
    await eventually(async () => expect((await stored()).subscriptions[0]).not.toHaveProperty('cancelledAt'));
  });

  it('markReviewed only touches the target', async () => {
    await seed([makeSub({ id: 'a' }), makeSub({ id: 'b' })]);
    await mount();
    await eventually(() => expect(api.ready).toBe(true));
    await run(() => api.markReviewed('b'));
    expect(api.subscriptions.find((s) => s.id === 'b')!.lastReviewedAt).toBe(iso(0));
    expect(api.subscriptions.find((s) => s.id === 'a')!.lastReviewedAt).toBeUndefined();
  });

  it('operations on unknown ids are harmless', async () => {
    await seed([makeSub({ id: 'a' })]);
    await mount();
    await eventually(() => expect(api.ready).toBe(true));
    await run(() => { api.remove('zzz'); api.markCancelled('zzz'); api.reactivate('zzz'); api.markReviewed('zzz'); });
    expect(api.subscriptions).toHaveLength(1);
    expect(api.subscriptions[0].status).toBe('active');
  });

  it('updateSettings merges, replaceAll swaps everything', async () => {
    await seed([makeSub({ id: 'a' })]);
    await mount();
    await eventually(() => expect(api.ready).toBe(true));
    await run(() => api.updateSettings({ reminderDays: 7 }));
    expect(api.settings).toMatchObject({ reminderDays: 7, currency: 'USD' });
    await run(() => api.replaceAll({ version: 2, subscriptions: [makeSub({ id: 'n' })], settings: { ...api.settings, currency: 'GBP' } }));
    expect(api.subscriptions.map((s) => s.id)).toEqual(['n']);
    await eventually(async () => expect((await stored()).settings.currency).toBe('GBP'));
  });

  it('wipe clears the data and stays cleared after a reload', async () => {
    await seed([makeSub({ id: 'a' })], { currency: 'EUR' });
    const first = await mount();
    await eventually(() => expect(api.ready).toBe(true));
    await run(() => api.wipe());
    expect(api.subscriptions).toEqual([]);
    await first.unmount();
    await mount();
    await eventually(() => expect(api.ready).toBe(true));
    expect(api.subscriptions).toEqual([]);
  });

  it('a corrupt stored value falls back to a clean state instead of crashing', async () => {
    await AsyncStorage.setItem('subscriptions-tracker:v2', '{{{not json');
    await mount();
    await eventually(() => expect(api.ready).toBe(true));
    expect(api.subscriptions).toEqual([]);
  });

  it('useStore outside the provider fails loudly', async () => {
    const { render } = require('@testing-library/react-native');
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(render(<Probe />)).rejects.toThrow(/inside <StoreProvider>/);
    spy.mockRestore();
  });
});
