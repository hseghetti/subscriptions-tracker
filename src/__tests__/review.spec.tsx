import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import Review from '@/app/review';
import { eventually, iso, makeSub, renderWithStore, resetEnvironment, router, seed, stored } from '@/test/helpers';

beforeEach(resetEnvironment);

const old = (over: Parameters<typeof makeSub>[0]) => makeSub({ createdAt: iso(-200), ...over });
const press = async (name: string) => fireEvent.press((await screen.findAllByRole('button', { name }))[0]);
const subs = () => [
  old({ id: 'cheap', name: 'Cheap', amount: 2 }),
  old({ id: 'big', name: 'Big', amount: 600, cycle: 'annual', cancelUrl: 'https://big.example/cancel' }),
  old({ id: 'mid', name: 'Mid', amount: 20 }),
  makeSub({ id: 'fresh', name: 'Fresh', createdAt: iso(-3) }),
  old({ id: 'gone', name: 'Gone', amount: 999, status: 'cancelled' }),
  old({ id: 'seen', name: 'Seen', amount: 50, lastReviewedAt: iso(-5) }),
];

describe('Review flow', () => {
  it('asks about the most expensive forgotten subscription first and shows what it costs per year', async () => {
    await seed(subs());
    await renderWithStore(<Review />);
    expect(await screen.findByText('Did you really use Big lately?')).toBeTruthy();
    expect(screen.getByText('It costs you $600.00 a year.')).toBeTruthy();
    expect(screen.getByText('1 of 3')).toBeTruthy();
  });

  it('only queues active subscriptions that have not been looked at for 90+ days', async () => {
    await seed(subs());
    await renderWithStore(<Review />);
    await screen.findByText('1 of 3');
    // 3 = Big, Mid, Cheap  (Fresh is recent, Gone is cancelled, Seen was reviewed)
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      seen.push(screen.getByText(/Did you really use .* lately\?/).props.children);
      await press('Decide later');
    }
    expect(seen).toEqual(['Did you really use Big lately?', 'Did you really use Mid lately?', 'Did you really use Cheap lately?']);
  });

  it('"Yes, keep it" marks it reviewed today, leaves it active and advances', async () => {
    await seed(subs());
    await renderWithStore(<Review />);
    await press('Yes, keep it');
    expect(await screen.findByText('2 of 3')).toBeTruthy();
    expect(screen.getByText('Did you really use Mid lately?')).toBeTruthy();
    await eventually(async () => expect((await stored()).subscriptions.find((s) => s.id === 'big')!.lastReviewedAt).toBe(iso(0)));
    expect((await stored()).subscriptions.find((s) => s.id === 'big')!.status).toBe('active');
    expect(Haptics.selectionAsync).toHaveBeenCalled();
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  });

  it('"No, I\'ll cancel it" cancels, opens the provider cancel page (or a search) and advances', async () => {
    await seed(subs());
    await renderWithStore(<Review />);
    await press('No, I’ll cancel it');
    expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith('https://big.example/cancel');
    await screen.findByText('2 of 3');
    await press('No, I’ll cancel it'); // Mid has no stored link -> web search
    expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith(expect.stringContaining('how%20to%20cancel%20Mid%20subscription'));
    await eventually(async () => {
      const all = (await stored()).subscriptions;
      expect(all.find((s) => s.id === 'big')).toMatchObject({ status: 'cancelled', cancelledAt: iso(0) });
      expect(all.find((s) => s.id === 'mid')!.status).toBe('cancelled');
      expect(all.find((s) => s.id === 'cheap')!.status).toBe('active');
    });
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(2);
  });

  it('"Decide later" changes nothing and the subscription stays in the next review', async () => {
    await seed(subs());
    await renderWithStore(<Review />);
    await press('Decide later');
    await screen.findByText('2 of 3');
    await eventually(async () => {
      const all = (await stored()).subscriptions;
      expect(all.find((x) => x.id === 'big')).toMatchObject({ status: 'active' });
      expect(all.find((x) => x.id === 'big')).not.toHaveProperty('lastReviewedAt');
      expect(all.filter((x) => x.status === 'cancelled').map((x) => x.id)).toEqual(['gone']);
    });
  });

  it('the queue is frozen: deciding does not reshuffle or shorten it mid-flow', async () => {
    await seed(subs());
    await renderWithStore(<Review />);
    await press('No, I’ll cancel it');
    expect(await screen.findByText('2 of 3')).toBeTruthy(); // still 3 total even though one is now cancelled
  });

  it('finishes with a summary and the money freed per year', async () => {
    await seed(subs());
    await renderWithStore(<Review />);
    await press('No, I’ll cancel it'); // Big: 200/yr
    await press('Yes, keep it'); // Mid
    await press('No, I’ll cancel it'); // Cheap: 24/yr
    expect(await screen.findByText('All reviewed')).toBeTruthy();
    expect(screen.getByText(/You kept 1 and are cancelling 2\./)).toBeTruthy();
    expect(screen.getByText(/That frees \$624\.00 a year\./)).toBeTruthy();
    await press('Done');
    expect(router().back).toHaveBeenCalled();
  });

  it('summary omits the savings line when nothing was cancelled', async () => {
    await seed([old({ id: 'a' })]);
    await renderWithStore(<Review />);
    await press('Yes, keep it');
    expect(await screen.findByText(/You kept 1 and are cancelling 0\./)).toBeTruthy();
    expect(screen.queryByText(/That frees/)).toBeNull();
  });

  it('shows a friendly empty state when nothing needs review', async () => {
    await seed([makeSub({ createdAt: iso(-5) })]);
    await renderWithStore(<Review />);
    expect(await screen.findByText('Nothing to review')).toBeTruthy();
    await press('Done');
    expect(router().back).toHaveBeenCalled();
  });

  it('the close button leaves the flow', async () => {
    await seed(subs());
    await renderWithStore(<Review />);
    await press('Done');
    expect(router().back).toHaveBeenCalled();
  });

  it('falls back to replace("/") when there is nothing to go back to', async () => {
    router().canGoBack.mockReturnValue(false);
    await seed(subs());
    await renderWithStore(<Review />);
    await press('Done');
    expect(router().replace).toHaveBeenCalledWith('/');
    router().canGoBack.mockReturnValue(true);
  });

  it('a failing browser launch never blocks the flow', async () => {
    (WebBrowser.openBrowserAsync as jest.Mock).mockRejectedValueOnce(new Error('no browser'));
    await seed([old({ id: 'a' }), old({ id: 'b', name: 'B' })]);
    await renderWithStore(<Review />);
    await press('No, I’ll cancel it');
    expect(await screen.findByText('2 of 2')).toBeTruthy();
  });
});
