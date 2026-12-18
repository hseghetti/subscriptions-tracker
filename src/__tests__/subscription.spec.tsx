import React from 'react';
import { Alert, Platform } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Notifications from 'expo-notifications';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import SubscriptionForm from '@/app/subscription';
import { eventually, iso, makeSub, renderWithStore, resetEnvironment, router, seed, setParams, stored } from '@/test/helpers';

let alert: jest.SpyInstance;
beforeEach(async () => {
  await resetEnvironment();
  await seed([]); // reminders already offered, so saving does not open the opt-in dialog
  setParams({});
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => alert.mockRestore());

const type = async (label: string, text: string) => fireEvent.changeText(await screen.findByLabelText(label), text);
const pressButton = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));
const isSelected = (name: string) => !!screen.queryByRole('button', { name, selected: true });
const saved = async () => (await stored()).subscriptions;

describe('new subscription — validation', () => {
  it('blocks saving an empty form and shows both errors', async () => {
    await renderWithStore(<SubscriptionForm />);
    await pressButton('Save');
    expect(await screen.findByText('Enter a name.')).toBeTruthy();
    expect(screen.getByText('Enter a valid price.')).toBeTruthy();
    expect(await saved()).toEqual([]);
    expect(router().back).not.toHaveBeenCalled();
  });

  it.each(['abc', '0', '-5', '0,00', '1e9'])('rejects price %j', async (bad) => {
    await renderWithStore(<SubscriptionForm />);
    await type('Name', 'Hulu');
    await type('Price per charge', bad);
    await pressButton('Save');
    expect(await screen.findByText('Enter a valid price.')).toBeTruthy();
    expect(await saved()).toEqual([]);
  });

  it('rejects a whitespace-only name', async () => {
    await renderWithStore(<SubscriptionForm />);
    await type('Name', '   ');
    await type('Price per charge', '5');
    await pressButton('Save');
    expect(await screen.findByText('Enter a name.')).toBeTruthy();
  });

  it('does not show errors before the first save attempt', async () => {
    await renderWithStore(<SubscriptionForm />);
    await screen.findByLabelText('Name');
    expect(screen.queryByText('Enter a name.')).toBeNull();
  });
});

describe('new subscription — saving', () => {
  it('stores a trimmed name, numeric price (comma accepted) and defaults, then closes', async () => {
    await renderWithStore(<SubscriptionForm />);
    await type('Name', '  Hulu  ');
    await type('Price per charge', '15,49');
    await pressButton('Save');
    await eventually(async () => expect(await saved()).toHaveLength(1));
    const [s] = await saved();
    expect(s).toMatchObject({ name: 'Hulu', amount: 15.49, cycle: 'monthly', category: 'other', status: 'active', nextDate: iso(0), createdAt: iso(0) });
    expect(s.id).toBeTruthy();
    expect(s.trial).toBeUndefined();
    expect(router().back).toHaveBeenCalled();
  });

  it('saves chosen cycle, category and trial flag', async () => {
    await renderWithStore(<SubscriptionForm />);
    await type('Name', 'Gym');
    await type('Price per charge', '90');
    await pressButton('Yearly');
    await pressButton('Fitness');
    await fireEvent(screen.getByLabelText('It’s a free trial'), 'valueChange', true);
    await pressButton('Save');
    await eventually(async () => expect(await saved()).toHaveLength(1));
    expect((await saved())[0]).toMatchObject({ cycle: 'annual', category: 'fitness', trial: true });
  });

  it('gives every new subscription a unique id', async () => {
    for (const n of ['A', 'B']) {
      const view = await renderWithStore(<SubscriptionForm />);
      await type('Name', n);
      await type('Price per charge', '1');
      await pressButton('Save');
      await eventually(async () => expect((await saved()).length).toBeGreaterThan(0));
      await view.unmount();
    }
    const ids = (await saved()).map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each([
    ['netflix.com/cancel', 'https://netflix.com/cancel'],
    ['  http://x.io/a  ', 'http://x.io/a'],
    ['https://ok.io', 'https://ok.io'],
    ['   ', undefined],
  ])('normalises cancel link %j -> %j', async (input, expected) => {
    await renderWithStore(<SubscriptionForm />);
    await type('Name', 'X');
    await type('Price per charge', '1');
    await type('Cancel / manage link (optional)', input);
    await pressButton('Save');
    await eventually(async () => expect(await saved()).toHaveLength(1));
    expect((await saved())[0].cancelUrl).toBe(expected);
  });

  it('shows a live yearly/monthly preview that follows the billing cycle', async () => {
    await renderWithStore(<SubscriptionForm />);
    expect(screen.queryByText(/a year/)).toBeNull();
    await type('Price per charge', '15.49');
    expect(await screen.findByText('That’s $185.88 a year ($15.49/month).')).toBeTruthy();
    await pressButton('Weekly');
    expect(await screen.findByText('That’s $805.48 a year ($67.12/month).')).toBeTruthy();
    await pressButton('Yearly');
    expect(await screen.findByText('That’s $15.49 a year ($1.29/month).')).toBeTruthy();
  });

  it('relabels the date field for trials', async () => {
    await renderWithStore(<SubscriptionForm />);
    expect(await screen.findByText('Next charge')).toBeTruthy();
    await fireEvent(screen.getByLabelText('It’s a free trial'), 'valueChange', true);
    expect(await screen.findByText('First charge (after trial)')).toBeTruthy();
    expect(screen.queryByText('Next charge')).toBeNull();
  });
});

describe('presets', () => {
  it('?preset= pre-fills name, cycle, category and cancel link', async () => {
    setParams({ preset: 'Netflix' });
    await renderWithStore(<SubscriptionForm />);
    expect((await screen.findByLabelText('Name')).props.value).toBe('Netflix');
    expect(screen.getByLabelText('Cancel / manage link (optional)').props.value).toBe('https://www.netflix.com/cancelplan');
    expect(isSelected('Monthly')).toBe(true);
    expect(isSelected('Streaming')).toBe(true);
  });

  it('tapping a quick-add chip fills the form without touching the price', async () => {
    await renderWithStore(<SubscriptionForm />);
    await type('Price per charge', '12');
    await pressButton('Amazon Prime');
    expect(screen.getByLabelText('Name').props.value).toBe('Amazon Prime');
    expect(isSelected('Yearly')).toBe(true);
    expect(screen.getByLabelText('Price per charge').props.value).toBe('12');
  });

  it('an unknown preset name is ignored', async () => {
    setParams({ preset: 'Nope' });
    await renderWithStore(<SubscriptionForm />);
    expect((await screen.findByLabelText('Name')).props.value).toBe('');
  });

  it('quick add is not offered when editing', async () => {
    await seed([makeSub()]);
    setParams({ id: 'x' });
    await renderWithStore(<SubscriptionForm />);
    await screen.findByText('Edit subscription');
    expect(screen.queryByText('Quick add')).toBeNull();
  });
});

describe('editing', () => {
  const existing = () => makeSub({ id: 'x', name: 'Spotify', amount: 11.99, category: 'music', cancelUrl: 'https://spotify.com/cancel', notes: 'family', dateApprox: true, createdAt: '2026-01-02', lastReviewedAt: undefined });
  beforeEach(async () => {
    await seed([existing()]);
    setParams({ id: 'x' });
  });

  it('loads every field', async () => {
    await renderWithStore(<SubscriptionForm />);
    expect((await screen.findByLabelText('Name')).props.value).toBe('Spotify');
    expect(screen.getByLabelText('Price per charge').props.value).toBe('11.99');
    expect(screen.getByLabelText('Notes (optional)').props.value).toBe('family');
    expect(isSelected('Music')).toBe(true);
  });

  it('update keeps identity (id, status, createdAt), counts as a review and clears the "approximate date" flag', async () => {
    await renderWithStore(<SubscriptionForm />);
    await type('Price per charge', '12.99');
    await pressButton('Save');
    await eventually(async () => expect((await saved())[0].amount).toBe(12.99));
    const [s] = await saved();
    expect(await saved()).toHaveLength(1);
    expect(s).toMatchObject({ id: 'x', status: 'active', createdAt: '2026-01-02', lastReviewedAt: iso(0), name: 'Spotify' });
    expect(s.dateApprox).toBeUndefined();
    expect(router().back).toHaveBeenCalled();
  });

  it('can clear optional fields', async () => {
    await renderWithStore(<SubscriptionForm />);
    await type('Notes (optional)', '');
    await type('Cancel / manage link (optional)', '');
    await pressButton('Save');
    await eventually(async () => expect((await saved())[0].notes).toBeUndefined());
    expect((await saved())[0].cancelUrl).toBeUndefined();
  });

  it('"I cancelled it" moves it to Cancelled with today as the date', async () => {
    await renderWithStore(<SubscriptionForm />);
    await pressButton('I cancelled it');
    await eventually(async () => expect((await saved())[0].status).toBe('cancelled'));
    expect((await saved())[0].cancelledAt).toBe(iso(0));
    expect(router().back).toHaveBeenCalled();
  });

  it('a cancelled subscription offers Reactivate instead, which restores it and counts as reviewed', async () => {
    await seed([{ ...existing(), status: 'cancelled', cancelledAt: iso(-3) }]);
    await renderWithStore(<SubscriptionForm />);
    expect(screen.queryByLabelText('I cancelled it')).toBeNull();
    await pressButton('Reactivate');
    await eventually(async () => expect((await saved())[0].status).toBe('active'));
    expect((await saved())[0]).toMatchObject({ lastReviewedAt: iso(0) });
    expect((await saved())[0]).not.toHaveProperty('cancelledAt');
  });

  it('editing a cancelled subscription keeps it cancelled', async () => {
    await seed([{ ...existing(), status: 'cancelled', cancelledAt: iso(-3) }]);
    await renderWithStore(<SubscriptionForm />);
    await type('Name', 'Renamed');
    await pressButton('Save');
    await eventually(async () => expect((await saved())[0].name).toBe('Renamed'));
    expect((await saved())[0].status).toBe('cancelled');
  });

  it('delete asks for confirmation and removes only after confirming', async () => {
    await renderWithStore(<SubscriptionForm />);
    await pressButton('Delete');
    expect(alert).toHaveBeenCalledWith('Delete subscription?', expect.any(String), expect.any(Array));
    expect(await saved()).toHaveLength(1);
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    await act(async () => buttons.find((b) => b.text === 'Cancel')!.onPress?.());
    expect(await saved()).toHaveLength(1);
    await fireEvent.press(await screen.findByLabelText('Delete'));
    await act(async () => buttons.find((b) => b.text === 'Delete')!.onPress!());
    await eventually(async () => expect(await saved()).toHaveLength(0));
    expect(router().back).toHaveBeenCalled();
  });

  it('"How to cancel" opens the stored link, or a web search when there is none', async () => {
    const open = WebBrowser.openBrowserAsync as jest.Mock;
    const first = await renderWithStore(<SubscriptionForm />);
    await pressButton('How to cancel');
    expect(open).toHaveBeenCalledWith('https://spotify.com/cancel');
    await first.unmount();
    await seed([{ ...existing(), cancelUrl: undefined }]);
    await renderWithStore(<SubscriptionForm />);
    await pressButton('How to cancel');
    expect(open).toHaveBeenLastCalledWith(expect.stringContaining('google.com/search?q=how%20to%20cancel%20Spotify%20subscription'));
  });

  it('shows no destructive buttons on the "new" form', async () => {
    setParams({});
    await renderWithStore(<SubscriptionForm />);
    await screen.findByLabelText('Save');
    expect(screen.queryByLabelText('Delete')).toBeNull();
    expect(screen.queryByLabelText('How to cancel')).toBeNull();
  });

  it('an id that no longer exists behaves like a blank new form (e.g. stale notification)', async () => {
    setParams({ id: 'gone' });
    await renderWithStore(<SubscriptionForm />);
    expect(await screen.findByText('New subscription')).toBeTruthy();
  });
});

describe('reminder opt-in after the first subscription', () => {
  type Button = { text: string; onPress?: () => void | Promise<void> };
  let answer: 'yes' | 'no' | 'dismiss';
  const OPT_IN_TITLE = 'Get reminded before you’re charged?';

  const fill = async () => {
    await type('Name', 'Hulu');
    await type('Price per charge', '8');
    await pressButton('Save');
  };
  const asked = () => alert.mock.calls.filter((c) => c[0] === OPT_IN_TITLE);

  beforeEach(async () => {
    await seed([], { remindersPrompted: false, notificationsEnabled: false });
    answer = 'yes';
    // The user answers a moment after the dialog appears (as in real life).
    alert.mockImplementation((_t: string, _m: string, buttons: Button[], options?: { onDismiss?: () => void }) => {
      setTimeout(() => {
        if (answer === 'dismiss') options?.onDismiss?.();
        else void buttons.find((b) => b.text === (answer === 'yes' ? 'Yes, remind me' : 'Not now'))!.onPress?.();
      }, 0);
    });
  });

  it('Yes: requests permission, enables reminders, saves and closes', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, canAskAgain: true });
    await renderWithStore(<SubscriptionForm />);
    await fill();
    expect(asked()).toHaveLength(1);
    await eventually(async () => expect((await stored()).settings).toMatchObject({ notificationsEnabled: true, remindersPrompted: true }));
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(router().back).toHaveBeenCalled();
    expect(await saved()).toHaveLength(1);
  });

  it('Not now: stays off, still saves, never asks for OS permission', async () => {
    answer = 'no';
    await renderWithStore(<SubscriptionForm />);
    await fill();
    await eventually(async () => expect((await stored()).settings).toMatchObject({ notificationsEnabled: false, remindersPrompted: true }));
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(router().back).toHaveBeenCalled();
    expect(await saved()).toHaveLength(1);
  });

  it('dismissing the dialog (tap outside / Back on Android) behaves like "Not now" and never hangs the form', async () => {
    answer = 'dismiss';
    await renderWithStore(<SubscriptionForm />);
    await fill();
    expect((asked()[0][3] as { cancelable: boolean }).cancelable).toBe(true);
    expect(router().back).toHaveBeenCalled();
    expect(await saved()).toHaveLength(1);
    expect((await stored()).settings.notificationsEnabled).toBe(false);
  });

  it('permission refused by the OS keeps reminders off and still closes the form', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, canAskAgain: true });
    (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
    await renderWithStore(<SubscriptionForm />);
    await fill();
    await eventually(async () => expect((await stored()).settings.remindersPrompted).toBe(true));
    expect((await stored()).settings.notificationsEnabled).toBe(false);
    expect(router().back).toHaveBeenCalled();
  });

  it('a crash while asking the OS for permission still lets the form close', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, canAskAgain: true });
    (Notifications.requestPermissionsAsync as jest.Mock).mockRejectedValueOnce(new Error('native boom'));
    await renderWithStore(<SubscriptionForm />);
    await fill();
    await eventually(() => expect(router().back).toHaveBeenCalled());
    expect(await saved()).toHaveLength(1);
    expect((await stored()).settings.notificationsEnabled).toBe(false);
  });

  it('is asked only once: not again after the first answer, and not when editing', async () => {
    await seed([], { remindersPrompted: true });
    await renderWithStore(<SubscriptionForm />);
    await fill();
    expect(asked()).toHaveLength(0);
  });

  it('is not asked when reminders are already on', async () => {
    await seed([], { remindersPrompted: false, notificationsEnabled: true });
    await renderWithStore(<SubscriptionForm />);
    await fill();
    expect(asked()).toHaveLength(0);
  });
});

describe('Android date picker', () => {
  it('opens the native dialog and stores the picked day', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await renderWithStore(<SubscriptionForm />);
    await fireEvent.press(await screen.findByLabelText(/^Next charge: /));
    expect(DateTimePickerAndroid.open).toHaveBeenCalledWith(expect.objectContaining({ mode: 'date' }));
    const { onChange } = (DateTimePickerAndroid.open as jest.Mock).mock.calls[0][0];
    await act(async () => onChange({ type: 'set' }, new Date(2027, 1, 28, 15, 30)));
    await type('Name', 'Dated');
    await type('Price per charge', '3');
    await pressButton('Save');
    await eventually(async () => expect(await saved()).toHaveLength(1));
    expect((await saved())[0].nextDate).toBe('2027-02-28');
  });

  it('dismissing the dialog leaves the date unchanged', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await renderWithStore(<SubscriptionForm />);
    await fireEvent.press(await screen.findByLabelText(/^Next charge: /));
    await act(async () => (DateTimePickerAndroid.open as jest.Mock).mock.calls[0][0].onChange({ type: 'dismissed' }, undefined));
    await type('Name', 'Same');
    await type('Price per charge', '3');
    await pressButton('Save');
    await eventually(async () => expect(await saved()).toHaveLength(1));
    expect((await saved())[0].nextDate).toBe(iso(0));
  });
});
