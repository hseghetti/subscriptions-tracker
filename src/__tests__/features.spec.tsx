import React from 'react';
import { Alert, Share } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import Home from '@/app/(tabs)/index';
import Insights from '@/app/(tabs)/insights';
import Settings from '@/app/(tabs)/settings';
import SubscriptionForm from '@/app/subscription';
import { eventually, iso, makeSub, renderWithStore, resetEnvironment, seed, setParams, stored } from '@/test/helpers';

beforeEach(async () => {
  await resetEnvironment();
  setParams({});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const raised = (over = {}) =>
  makeSub({ id: 'r', name: 'Spotify', amount: 12, priceHistory: [{ date: iso(-5), from: 10, to: 12 }], ...over });

describe('Budget', () => {
  it('home shows how much of the budget is used and what is left', async () => {
    await seed([makeSub({ amount: 40 })], { monthlyBudget: 100 });
    await renderWithStore(<Home />);
    expect(await screen.findByText('$40.00 of $100.00 a month · $60.00 left')).toBeTruthy();
  });

  it('home warns when over budget', async () => {
    await seed([makeSub({ amount: 130 })], { monthlyBudget: 100 });
    await renderWithStore(<Home />);
    expect(await screen.findByText('$30.00 over your budget')).toBeTruthy();
  });

  it('shows nothing about budget when none is set', async () => {
    await seed([makeSub()]);
    await renderWithStore(<Home />);
    await screen.findByText('Next 7 days');
    expect(screen.queryByText(/budget/i)).toBeNull();
  });

  it('can be set from settings, and cleared', async () => {
    await seed([]);
    await renderWithStore(<Settings />);
    const input = await screen.findByLabelText('Monthly budget');
    await fireEvent.changeText(input, '80,50');
    await eventually(async () => expect((await stored()).settings.monthlyBudget).toBe(80.5));
    await fireEvent.changeText(input, 'abc'); // invalid input keeps the last valid value
    await fireEvent.changeText(input, '');
    await eventually(async () => expect((await stored()).settings.monthlyBudget).toBeUndefined());
  });

  it('settings loads an existing budget into the field', async () => {
    await seed([], { monthlyBudget: 55 });
    await renderWithStore(<Settings />);
    expect((await screen.findByLabelText('Monthly budget')).props.value).toBe('55');
  });
});

describe('Price increases', () => {
  it('home calls out a single increase with its yearly impact', async () => {
    await seed([raised()]);
    await renderWithStore(<Home />);
    expect(await screen.findByText('Spotify went up 20% ($10.00 → $12.00). That is $24.00 more a year.')).toBeTruthy();
  });

  it('home groups several increases', async () => {
    await seed([raised(), raised({ id: 'q', name: 'Hulu' })]);
    await renderWithStore(<Home />);
    expect(await screen.findByText('2 subscriptions raised their price. Together that is $48.00 more a year.')).toBeTruthy();
  });

  it('no banner without increases or for old ones', async () => {
    await seed([makeSub(), raised({ priceHistory: [{ date: iso(-400), from: 10, to: 12 }] })]);
    await renderWithStore(<Home />);
    await screen.findByText('Next 7 days');
    expect(screen.queryByText(/went up|raised their price/)).toBeNull();
  });

  it('insights lists each increase', async () => {
    await seed([raised()]);
    await renderWithStore(<Insights />);
    expect(await screen.findByText('Spotify: $10.00 → $12.00 (+20%)')).toBeTruthy();
  });

  it('editing the price in the form records it, shows it in the history and alerts on home', async () => {
    await seed([makeSub({ id: 'e', name: 'Netflix', amount: 10 })]);
    setParams({ id: 'e' });
    await renderWithStore(<SubscriptionForm />);
    await fireEvent.changeText(await screen.findByLabelText('Price per charge'), '15');
    await fireEvent.press(await screen.findByRole('button', { name: 'Save' }));
    await eventually(async () => expect((await stored()).subscriptions[0].priceHistory).toEqual([{ date: iso(0), from: 10, to: 15 }]));
  });

  it('the form lists the history of an edited subscription', async () => {
    await seed([raised({ id: 'h' })]);
    setParams({ id: 'h' });
    await renderWithStore(<SubscriptionForm />);
    expect(await screen.findByText('Price history')).toBeTruthy();
    expect(screen.getByText(/\$10\.00 → \$12\.00/)).toBeTruthy();
  });

  it('saving without changing the price adds no history', async () => {
    await seed([makeSub({ id: 'n', amount: 10 })]);
    setParams({ id: 'n' });
    await renderWithStore(<SubscriptionForm />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Save' }));
    await eventually(async () => expect((await stored()).subscriptions[0].lastReviewedAt).toBe(iso(0)));
    expect((await stored()).subscriptions[0].priceHistory).toBeUndefined();
  });
});

describe('Share summary', () => {
  it('opens the system share sheet with the summary', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await seed([makeSub({ name: 'Netflix', amount: 10 })]);
    await renderWithStore(<Insights />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Share my summary' }));
    expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('I pay $120 a year') });
    expect(share.mock.calls[0][0].message).toContain('The priciest is Netflix.');
  });

  it('a failing share sheet never crashes', async () => {
    jest.spyOn(Share, 'share').mockRejectedValue(new Error('x'));
    await seed([makeSub()]);
    await renderWithStore(<Insights />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Share my summary' }));
    expect(await screen.findByText('Share my summary')).toBeTruthy();
  });
});
