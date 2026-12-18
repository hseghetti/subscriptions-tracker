import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import Renewals from '@/app/(tabs)/renewals';
import Insights from '@/app/(tabs)/insights';
import { iso, makeSub, renderWithStore, resetEnvironment, router, seed } from '@/test/helpers';

beforeEach(resetEnvironment);

describe('Renewals', () => {
  it('shows 12 month cards starting with the current month, with real cash-out totals', async () => {
    await seed([
      makeSub({ id: 'a', name: 'Monthly', amount: 10, nextDate: iso(5) }), // Dec 23
      makeSub({ id: 'b', name: 'Annual', amount: 120, cycle: 'annual', nextDate: '2027-02-03' }),
    ]);
    await renderWithStore(<Renewals />);
    expect(await screen.findByText('December 2026')).toBeTruthy();
    expect(screen.getByText('January 2027')).toBeTruthy();
    expect(screen.getByText('November 2027')).toBeTruthy();
    expect(screen.queryByText('December 2027')).toBeNull();
    expect(screen.getByText('$130.00')).toBeTruthy(); // Feb: 10 + 120
    expect(screen.getAllByText('$10.00').length).toBeGreaterThanOrEqual(2); // Dec total + Jan total...
  });

  it('only counts what is still to be paid this month', async () => {
    await seed([makeSub({ nextDate: iso(-10) })]); // Dec 8 already happened -> next is Jan 8
    await renderWithStore(<Renewals />);
    await screen.findByText('December 2026');
    expect(screen.getByText('No charges this month')).toBeTruthy();
  });

  it('lists each charge with its weekday/date and opens it on tap', async () => {
    await seed([makeSub({ id: 'z', name: 'Zed', amount: 7, nextDate: '2026-12-23' })]);
    await renderWithStore(<Renewals />);
    await fireEvent.press((await screen.findAllByLabelText('Zed, $7.00'))[0]);
    expect(router().push).toHaveBeenCalledWith({ pathname: '/subscription', params: { id: 'z' } });
    expect(screen.getAllByText('Wed, Dec 23').length).toBe(1);
  });

  it('weekly subscriptions appear several times in a month', async () => {
    await seed([makeSub({ cycle: 'weekly', amount: 2, nextDate: '2026-12-21' })]);
    await renderWithStore(<Renewals />);
    await screen.findByText('December 2026');
    expect(screen.getAllByLabelText('Netflix, $2.00').length).toBeGreaterThanOrEqual(50);
  });

  it('ignores cancelled subscriptions; with nothing active shows the empty state', async () => {
    await seed([makeSub({ status: 'cancelled' })]);
    await renderWithStore(<Renewals />);
    expect(await screen.findByText('Add subscriptions to see where your money goes.')).toBeTruthy();
    expect(screen.queryByText('December 2026')).toBeNull();
  });

  it('includes a free trial first charge in the forecast', async () => {
    await seed([makeSub({ name: 'Trial', amount: 9.99, trial: true, nextDate: iso(2) })]);
    await renderWithStore(<Renewals />);
    expect((await screen.findAllByLabelText('Trial, $9.99')).length).toBeGreaterThanOrEqual(2);
  });
});

describe('Insights', () => {
  const data = () => [
    makeSub({ id: '1', name: 'Adobe', amount: 60, category: 'software' }),
    makeSub({ id: '2', name: 'Gym', amount: 45, category: 'fitness' }),
    makeSub({ id: '3', name: 'Netflix', amount: 15, category: 'streaming' }),
    makeSub({ id: '4', name: 'Hulu', amount: 15, category: 'streaming' }),
    makeSub({ id: '5', name: 'Old', amount: 500, category: 'gaming', status: 'cancelled' }),
    makeSub({ id: '6', name: 'Trial', amount: 80, category: 'news', trial: true, nextDate: iso(3) }),
  ];

  it('summarises daily cost, 10-year cost and the single biggest saving', async () => {
    await seed(data());
    await renderWithStore(<Insights />);
    // yearly = (60+45+15+15)*12 = 1620
    expect(await screen.findByText('Your subscriptions cost $4.44 every single day.')).toBeTruthy();
    expect(screen.getByText('In 10 years that is $16,200.')).toBeTruthy();
    expect(screen.getByText('Cancelling Adobe alone would save $720 a year.')).toBeTruthy();
  });

  it('breaks spend down by category, biggest first, excluding cancelled and trials', async () => {
    await seed(data());
    await renderWithStore(<Insights />);
    await screen.findByText('Where the money goes');
    const labels = screen.getAllByText(/^(Software & AI|Fitness|Streaming|Gaming|News & reading)$/).map((n) => n.props.children);
    expect(labels).toEqual(['Software & AI', 'Fitness', 'Streaming']);
    expect(screen.getByText('$60.00/mo')).toBeTruthy();
    expect(screen.getByText('$30.00/mo')).toBeTruthy();
    expect(screen.getByText('44%')).toBeTruthy(); // 60 / 135
    expect(screen.getByText('22%')).toBeTruthy(); // 30 / 135
  });

  it('ranks the most expensive per year, max 5', async () => {
    await seed(Array.from({ length: 8 }, (_, i) => makeSub({ id: `s${i}`, name: `Svc${i}`, amount: 10 + i })));
    await renderWithStore(<Insights />);
    await screen.findByText('Most expensive (per year)');
    const rows = screen.getAllByText(/^Svc\d$/).map((n) => n.props.children);
    expect(rows).toEqual(['Svc7', 'Svc6', 'Svc5', 'Svc4', 'Svc3']);
  });

  it('shows an empty state with no paying subscriptions (trial-only counts as none)', async () => {
    await seed([makeSub({ trial: true, nextDate: iso(3) })]);
    await renderWithStore(<Insights />);
    expect(await screen.findByText('Add subscriptions to see where your money goes.')).toBeTruthy();
  });
});
