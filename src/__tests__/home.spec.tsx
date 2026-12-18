import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import Home from '@/app/(tabs)/index';
import { iso, makeSub, renderWithStore, resetEnvironment, router, seed } from '@/test/helpers';

beforeEach(resetEnvironment);

describe('Home — empty state', () => {
  it('invites the user to add subscriptions and offers one-tap presets', async () => {
    await renderWithStore(<Home />);
    expect(await screen.findByText('Find the money you forgot about')).toBeTruthy();
    for (const name of ['Netflix', 'Spotify', 'YouTube Premium', 'Disney+', 'iCloud+']) expect(screen.getByText(name)).toBeTruthy();
  });

  it('tapping a preset opens the form pre-filled with that service', async () => {
    await renderWithStore(<Home />);
    await fireEvent.press(await screen.findByLabelText('Spotify'));
    expect(router().push).toHaveBeenCalledWith({ pathname: '/subscription', params: { preset: 'Spotify' } });
  });

  it('"Add another one" opens a blank form', async () => {
    await renderWithStore(<Home />);
    await fireEvent.press(await screen.findByLabelText('Add another one'));
    expect(router().push).toHaveBeenCalledWith('/subscription');
  });
});

describe('Home — with data', () => {
  const data = () => [
    makeSub({ id: 'n', name: 'Netflix', amount: 15.49, nextDate: iso(3), lastReviewedAt: iso(-1) }),
    makeSub({ id: 's', name: 'Spotify', amount: 11.99, nextDate: iso(1), lastReviewedAt: iso(-1) }),
    makeSub({ id: 'a', name: 'Prime', amount: 120, cycle: 'annual', nextDate: iso(60), lastReviewedAt: iso(-1) }),
  ];

  it('shows the real yearly cost, plus monthly and daily equivalents', async () => {
    await seed(data());
    await renderWithStore(<Home />);
    // (15.49 + 11.99) * 12 + 120 = 449.76  ->  $450 (no cents above 1000 only; here 2 decimals)
    expect(await screen.findByText('$449.76')).toBeTruthy();
    expect(screen.getByText(/≈ \$37\.48 a month · \$1\.23 a day/)).toBeTruthy();
    expect(screen.getByText('You pay every year')).toBeTruthy();
  });

  it('lists active subscriptions by soonest renewal with a friendly countdown', async () => {
    await seed(data());
    await renderWithStore(<Home />);
    await screen.findByText('Spotify');
    const names = screen.getAllByText(/^(Netflix|Spotify|Prime)$/).map((n) => n.props.children);
    expect(names).toEqual(['Spotify', 'Netflix', 'Prime']);
    expect(screen.getByText('Tomorrow')).toBeTruthy();
    expect(screen.getByText('In 3 days')).toBeTruthy();
    expect(screen.getByText('In 60 days')).toBeTruthy();
  });

  it('next-7-days card sums only charges in the window', async () => {
    await seed(data());
    await renderWithStore(<Home />);
    expect(await screen.findByText('$27.48')).toBeTruthy(); // Spotify + Netflix, not the annual one
    expect(screen.getByText('2 charges')).toBeTruthy();
  });

  it('says "1 charge" (singular) and "Nothing to pay"', async () => {
    await seed([makeSub({ nextDate: iso(2), lastReviewedAt: iso(-1) })]);
    const first = await renderWithStore(<Home />);
    expect(await screen.findByText('1 charge')).toBeTruthy();
    await first.unmount();
    await seed([makeSub({ nextDate: iso(40), lastReviewedAt: iso(-1) })]);
    await renderWithStore(<Home />);
    expect(await screen.findByText('Nothing to pay')).toBeTruthy();
  });

  it('opens the editor for a tapped subscription and the blank form from "Add"', async () => {
    await seed(data());
    await renderWithStore(<Home />);
    await fireEvent.press(await screen.findByLabelText(/^Netflix, \$15\.49/));
    expect(router().push).toHaveBeenCalledWith({ pathname: '/subscription', params: { id: 'n' } });
    await fireEvent.press(screen.getByLabelText('Add'));
    expect(router().push).toHaveBeenCalledWith('/subscription');
  });

  it('flags a due-today subscription as "Today"', async () => {
    await seed([makeSub({ nextDate: iso(0), lastReviewedAt: iso(-1) })]);
    await renderWithStore(<Home />);
    expect(await screen.findByText('Today')).toBeTruthy();
  });

  it('rolls an old anchor date forward instead of showing a past date', async () => {
    await seed([makeSub({ nextDate: iso(-45), lastReviewedAt: iso(-1) })]);
    await renderWithStore(<Home />);
    expect(await screen.findByText(/In \d+ days|Today|Tomorrow/)).toBeTruthy();
    expect(screen.queryByText(/-\d+ days/)).toBeNull();
  });
});

describe('Home — leak protection features', () => {
  it('shows the review banner with the count and sends the user to the review flow', async () => {
    await seed([makeSub({ id: '1', createdAt: iso(-200) }), makeSub({ id: '2', name: 'B', createdAt: iso(-100) }), makeSub({ id: '3', name: 'C', createdAt: iso(-5) })]);
    await renderWithStore(<Home />);
    expect(await screen.findByText('Still using all of these?')).toBeTruthy();
    expect(screen.getByText('2 subscriptions haven’t been reviewed in 3+ months.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Review'));
    expect(router().push).toHaveBeenCalledWith('/review');
  });

  it('hides the banner when everything was reviewed recently', async () => {
    await seed([makeSub({ createdAt: iso(-300), lastReviewedAt: iso(-3) })]);
    await renderWithStore(<Home />);
    await screen.findByText('Netflix');
    expect(screen.queryByText('Still using all of these?')).toBeNull();
  });

  it('warns about running free trials and keeps them out of the yearly total', async () => {
    await seed([
      makeSub({ id: 'p', name: 'Paid', amount: 10, lastReviewedAt: iso(-1) }),
      makeSub({ id: 't', name: 'Trial', amount: 20, trial: true, nextDate: iso(2), createdAt: iso(-5) }),
    ]);
    await renderWithStore(<Home />);
    expect(await screen.findByText('If you forget to cancel these, you will pay $240.00 a year.')).toBeTruthy();
    expect(screen.getByText('$120.00')).toBeTruthy(); // paid only
    expect(screen.getByText(/Free trial · charges/)).toBeTruthy();
  });

  it('counts savings from cancelled subscriptions and lists them separately, struck through', async () => {
    await seed([
      makeSub({ id: 'a', name: 'Active', lastReviewedAt: iso(-1) }),
      makeSub({ id: 'c', name: 'Gone', amount: 13.99, status: 'cancelled', cancelledAt: iso(-2) }),
    ]);
    await renderWithStore(<Home />);
    expect(await screen.findByText('$167.88')).toBeTruthy();
    expect(screen.getByText('Cancelled')).toBeTruthy();
    expect(screen.getByText('Gone').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ textDecorationLine: 'line-through' })]));
  });

  it('asks migrated users for the exact date', async () => {
    await seed([makeSub({ dateApprox: true, lastReviewedAt: iso(-1) })]);
    await renderWithStore(<Home />);
    expect(await screen.findByText('Set exact date')).toBeTruthy();
  });

  it('does not nag about the exact date on cancelled subscriptions', async () => {
    await seed([makeSub({ dateApprox: true, status: 'cancelled' })]);
    await renderWithStore(<Home />);
    await screen.findByText('Netflix');
    expect(screen.queryByText('Set exact date')).toBeNull();
  });
});
