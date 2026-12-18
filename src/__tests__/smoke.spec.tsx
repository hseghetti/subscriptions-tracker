import React from 'react';
import { screen } from '@testing-library/react-native';
import Home from '@/app/(tabs)/index';
import { makeSub, renderWithStore, resetEnvironment, seed } from '@/test/helpers';

beforeEach(resetEnvironment);

it('renders the empty state', async () => {
  await renderWithStore(<Home />);
  expect(await screen.findByText('Find the money you forgot about')).toBeTruthy();
});

it('renders a seeded subscription', async () => {
  await seed([makeSub({ name: 'Spotify', amount: 12 })]);
  await renderWithStore(<Home />);
  expect(await screen.findByText('Spotify')).toBeTruthy();
});
