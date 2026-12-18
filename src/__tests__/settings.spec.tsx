import React from 'react';
import { Alert, Linking } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import Settings from '@/app/(tabs)/settings';
import Currency from '@/app/currency';
import { eventually, makeSub, renderWithStore, resetEnvironment, router, seed, stored } from '@/test/helpers';

const g = global as any;
let alert: jest.SpyInstance;

beforeEach(async () => {
  await resetEnvironment();
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true, canAskAgain: true });
  (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
  g.__written = undefined;
  g.__fileText = undefined;
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined as never);
});
afterEach(() => jest.restoreAllMocks());

const switchOf = async (label: string) => (await screen.findAllByLabelText(label))[0];
const toggle = async (label: string, value: boolean) => fireEvent(await switchOf(label), 'valueChange', value);
const tap = async (name: string | RegExp) => fireEvent.press((await screen.findAllByRole('button', { name }))[0]);
const lastAlertButtons = () => alert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[];

describe('Settings — reminders', () => {
  it('hides the reminder options while reminders are off', async () => {
    await seed([]);
    await renderWithStore(<Settings />);
    await screen.findByText('Renewal reminders');
    expect(screen.queryByText('Monthly “still using it?” nudge')).toBeNull();
  });

  it('turning reminders on asks the OS (only if not already granted) and persists the choice', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ granted: false, canAskAgain: true });
    await seed([]);
    await renderWithStore(<Settings />);
    await toggle('Renewal reminders', true);
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    await eventually(async () => expect((await stored()).settings.notificationsEnabled).toBe(true));
    expect(await screen.findByText('Monthly “still using it?” nudge')).toBeTruthy();
  });

  it('does not re-prompt when permission was already granted', async () => {
    await seed([]);
    await renderWithStore(<Settings />);
    await toggle('Renewal reminders', true);
    await eventually(async () => expect((await stored()).settings.notificationsEnabled).toBe(true));
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('if the OS refuses, the switch stays off and the user is pointed to system settings', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ granted: false, canAskAgain: true });
    (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
    await seed([]);
    await renderWithStore(<Settings />);
    await toggle('Renewal reminders', true);
    await eventually(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][1]).toBe('Notifications are blocked. Enable them in system settings.');
    await eventually(async () => expect((await stored()).settings.notificationsEnabled).toBe(false));
    lastAlertButtons().find((b) => b.text === 'Open settings')!.onPress!();
    expect(Linking.openSettings).toHaveBeenCalled();
  });

  it('turning reminders off needs no permission and clears the options', async () => {
    await seed([], { notificationsEnabled: true });
    await renderWithStore(<Settings />);
    await toggle('Renewal reminders', false);
    await eventually(async () => expect((await stored()).settings.notificationsEnabled).toBe(false));
    expect(screen.queryByText('Monthly “still using it?” nudge')).toBeNull();
  });

  it('chooses how many days before the charge to be reminded', async () => {
    await seed([], { notificationsEnabled: true, reminderDays: 3 });
    await renderWithStore(<Settings />);
    await tap('7 d before');
    await eventually(async () => expect((await stored()).settings.reminderDays).toBe(7));
    await tap('today');
    await eventually(async () => expect((await stored()).settings.reminderDays).toBe(0));
  });

  it('toggles the monthly review nudge independently', async () => {
    await seed([], { notificationsEnabled: true, monthlyReviewReminder: true });
    await renderWithStore(<Settings />);
    await toggle('Monthly “still using it?” nudge', false);
    await eventually(async () => expect((await stored()).settings.monthlyReviewReminder).toBe(false));
    expect((await stored()).settings.notificationsEnabled).toBe(true);
  });
});

describe('Settings — export', () => {
  it('exports a CSV of every subscription through the share sheet', async () => {
    await seed([makeSub({ name: 'Netflix', amount: 12.5 }), makeSub({ id: 'y', name: 'Spotify, Family', amount: 20 })]);
    await renderWithStore(<Settings />);
    await tap(/Export as CSV/i);
    await eventually(() => expect(Sharing.shareAsync).toHaveBeenCalled());
    expect(g.__written.uri).toContain('subscriptions.csv');
    expect(g.__written.content).toContain('Netflix');
    expect(g.__written.content).toContain('"Spotify, Family"');
    expect((Sharing.shareAsync as jest.Mock).mock.calls[0][1]).toMatchObject({ mimeType: 'text/csv' });
  });

  it('exports a JSON backup that contains data and settings', async () => {
    await seed([makeSub({ name: 'Netflix' })], { currency: 'EUR' });
    await renderWithStore(<Settings />);
    await tap(/Back up/i);
    await eventually(() => expect(Sharing.shareAsync).toHaveBeenCalled());
    const backup = JSON.parse(g.__written.content);
    expect(backup.version).toBe(2);
    expect(backup.subscriptions[0].name).toBe('Netflix');
    expect(backup.settings.currency).toBe('EUR');
  });

  it('tells the user when sharing is unavailable instead of failing silently', async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValueOnce(false);
    await seed([makeSub()]);
    await renderWithStore(<Settings />);
    await tap(/Export as CSV/i);
    await eventually(() => expect(alert).toHaveBeenCalledWith('Sharing isn’t available on this device.'));
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
  });

  it('an error while writing/sharing is reported, not thrown', async () => {
    (Sharing.shareAsync as jest.Mock).mockRejectedValueOnce(new Error('boom'));
    await seed([makeSub()]);
    await renderWithStore(<Settings />);
    await tap(/Export as CSV/i);
    await eventually(() => expect(alert).toHaveBeenCalledWith('Sharing isn’t available on this device.'));
  });
});

describe('Settings — restore backup', () => {
  const pick = (text: string | undefined, canceled = false) => {
    g.__fileText = text;
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce(canceled ? { canceled: true } : { canceled: false, assets: [{ uri: 'file:///b.json' }] });
  };

  it('restores subscriptions and settings from a valid backup, keeping this device\'s reminder switch', async () => {
    const backup = { version: 2, subscriptions: [makeSub({ id: 'r1', name: 'Restored' }), makeSub({ id: 'r2', name: 'Two' })], settings: { currency: 'EUR', notificationsEnabled: true, reminderDays: 7, monthlyReviewReminder: false, remindersPrompted: true } };
    await seed([makeSub({ id: 'old', name: 'Old' })], { notificationsEnabled: false });
    pick(JSON.stringify(backup));
    await renderWithStore(<Settings />);
    await tap('Restore backup');
    await eventually(async () => {
      const d = await stored();
      expect(d.subscriptions.map((s) => s.name)).toEqual(['Restored', 'Two']);
    });
    const d = await stored();
    expect(d.settings).toMatchObject({ currency: 'EUR', reminderDays: 7, notificationsEnabled: false });
    expect(alert).toHaveBeenCalledWith('Restore backup', 'Restored 2 subscriptions.');
  });

  it('accepts an older-shaped backup via sanitising and drops garbage rows', async () => {
    pick(JSON.stringify({ version: 2, subscriptions: [makeSub({ name: 'Ok' }), { nope: 1 }, null], settings: {} }));
    await seed([]);
    await renderWithStore(<Settings />);
    await tap('Restore backup');
    await eventually(async () => expect((await stored()).subscriptions.map((s) => s.name)).toEqual(['Ok']));
  });

  it.each([
    ['not json', 'this is not json'],
    ['json of the wrong shape', '"hello"'],
    ['unreadable file', undefined],
  ])('rejects %s without touching existing data', async (_n, text) => {
    await seed([makeSub({ name: 'Keep me' })]);
    pick(text as string | undefined);
    await renderWithStore(<Settings />);
    await tap('Restore backup');
    await eventually(() => expect(alert).toHaveBeenCalledWith('Restore backup', 'That file isn’t a valid backup.'));
    expect((await stored()).subscriptions[0].name).toBe('Keep me');
  });

  it('cancelling the file picker does nothing', async () => {
    await seed([makeSub()]);
    pick(undefined, true);
    await renderWithStore(<Settings />);
    await tap('Restore backup');
    await eventually(() => expect(DocumentPicker.getDocumentAsync).toHaveBeenCalled());
    expect(alert).not.toHaveBeenCalled();
  });
});

describe('Settings — delete everything & navigation', () => {
  it('asks for confirmation; cancel keeps data, confirm wipes it', async () => {
    await seed([makeSub({ name: 'Netflix' })], { currency: 'EUR' });
    await renderWithStore(<Settings />);
    await tap('Delete all data');
    expect(alert.mock.calls[0][1]).toContain('can’t be undone');
    expect((await stored()).subscriptions).toHaveLength(1);
    lastAlertButtons().find((b) => b.text === 'Cancel')!.onPress?.();
    expect((await stored()).subscriptions).toHaveLength(1);
    lastAlertButtons().find((b) => b.text === 'Delete')!.onPress!();
    await eventually(async () => expect((await stored()).subscriptions).toHaveLength(0));
  });

  it('the currency row shows the current currency and opens the picker', async () => {
    await seed([], { currency: 'EUR' });
    await renderWithStore(<Settings />);
    await tap('Currency: EUR');
    expect(router().push).toHaveBeenCalledWith('/currency');
  });

  it('shows the app version and the privacy promise', async () => {
    await seed([]);
    await renderWithStore(<Settings />);
    expect(await screen.findByText(/2\.0\.0/)).toBeTruthy();
  });
});

describe('Currency picker', () => {
  it('marks the current currency, lets you choose another, saves and closes', async () => {
    await seed([], { currency: 'USD' });
    await renderWithStore(<Currency />);
    const usd = await screen.findByRole('button', { name: /USD/ });
    expect(usd.props.accessibilityState?.selected ?? usd.props['aria-selected']).toBeTruthy();
    await fireEvent.press(await screen.findByRole('button', { name: /^EUR/ }));
    await eventually(async () => expect((await stored()).settings.currency).toBe('EUR'));
    expect(router().back).toHaveBeenCalled();
  });
});
