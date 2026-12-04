import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';

let viteServer;
let desk;
let page;

const award = (id, title, airsAmount, eventName = null) => ({
  recipe: { id, title, eventName, airsAmount },
  partner: { displayName: 'Hotel Taybo Kai' },
});

const withProducts = {
  products: [
    { id: 'p-1', enterpriseId: 'e-1', name: 'Noche de hospedaje', airsPerUnit: 1, recipeId: 'r-1' },
  ],
  manualAirs: false,
  awards: [award('r-1', 'Viajero del Gaira', 1, 'Hotel Taybo Kai'), award('r-2', 'Otra', 3)],
  canEditAirs: false,
};
const awardsOnly = { ...withProducts, products: [] };
const values = (overrides = {}) => ({
  choice: 'p-1',
  nights: '3',
  email: ' Guest@Example.COM ',
  recipientName: '',
  reference: '',
  ...overrides,
});

before(async () => {
  viteServer = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    logLevel: 'silent',
    server: { middlewareMode: true },
  });
  desk = await viteServer.ssrLoadModule('/src/marketplace/honor-desk.ts');
  page = await viteServer.ssrLoadModule('/src/pages/marketplace/honor-desk-page.tsx');
});

after(async () => {
  await viteServer?.close();
});

void test('desk paths point at the ally of the panel desk', () => {
  assert.equal(desk.honorDeskPath('e 1'), '/v1/admin/enterprises/e%201/honor-awards/desk');
  assert.equal(desk.honorDeskGrantsPath('e-1'), '/v1/admin/enterprises/e-1/honor-awards/grants');
});

void test('products are the choices when the ally has them, with their award Airs', () => {
  assert.deepEqual(desk.honorDeskChoices(withProducts), [
    {
      value: 'p-1',
      label: 'Noche de hospedaje · Viajero del Gaira · Hotel Taybo Kai',
      airsPerNight: 1,
    },
  ]);
  const orphan = { ...withProducts, awards: [] };
  assert.deepEqual(desk.honorDeskChoices(orphan), [
    { value: 'p-1', label: 'Noche de hospedaje', airsPerNight: 1 },
  ]);
});

void test('awards are the choices when the ally has no products', () => {
  assert.deepEqual(
    desk.honorDeskChoices(awardsOnly).map((item) => [item.value, item.label, item.airsPerNight]),
    [
      ['r-1', 'Viajero del Gaira · Hotel Taybo Kai', 1],
      ['r-2', 'Otra', 3],
    ]
  );
});

void test('the total is the award Airs per night times the nights', () => {
  assert.equal(desk.honorDeskTotal(withProducts, values()), 3);
  assert.equal(desk.honorDeskTotal(awardsOnly, values({ choice: 'r-2', nights: '2' })), 6);
  assert.equal(desk.honorDeskTotal(withProducts, values({ nights: 'x' })), 0);
  assert.equal(desk.honorDeskTotal(withProducts, values({ choice: 'nope' })), 0);
});

void test('the desk asks for a choice, 1 to 30 nights and a valid email', () => {
  assert.equal(desk.validateHonorDesk(withProducts, values()), null);
  assert.equal(desk.validateHonorDesk(withProducts, values({ choice: '' })), 'choice');
  assert.equal(desk.validateHonorDesk(withProducts, values({ nights: '0' })), 'nights');
  assert.equal(desk.validateHonorDesk(withProducts, values({ nights: '31' })), 'nights');
  assert.equal(desk.validateHonorDesk(withProducts, values({ nights: '1.5' })), 'nights');
  assert.equal(desk.validateHonorDesk(withProducts, values({ email: 'guest' })), 'email');
});

void test('the body sends the product or the award, the nights and the clean email', () => {
  assert.deepEqual(desk.buildHonorDeskBody(withProducts, values()), {
    productId: 'p-1',
    nights: 3,
    email: 'guest@example.com',
  });
  assert.deepEqual(
    desk.buildHonorDeskBody(
      awardsOnly,
      values({ choice: 'r-2', recipientName: ' Ana ', reference: ' R-9 ' })
    ),
    {
      recipeId: 'r-2',
      nights: 3,
      email: 'guest@example.com',
      recipientName: 'Ana',
      reference: 'R-9',
    }
  );
});

void test('the sent message follows what the send did', () => {
  assert.match(desk.honorDeskSentMessage({ kind: 'grant', grantId: 'g' }), /claims it in the app/);
  assert.match(
    desk.honorDeskSentMessage({
      kind: 'airs_report',
      reportId: 'a',
      reportStatus: 'released',
      airsAmount: 3,
    }),
    /3 Airs credited/
  );
  assert.match(
    desk.honorDeskSentMessage({
      kind: 'airs_report',
      reportId: 'a',
      reportStatus: 'pending_approval',
      airsAmount: 3,
    }),
    /approver/
  );
  assert.match(
    desk.honorDeskSentMessage({
      kind: 'airs_report',
      reportId: 'a',
      reportStatus: 'awaiting_claim',
      airsAmount: 3,
    }),
    /Airs account/
  );
});

void test('the desk page renders while its allies load', () => {
  const html = renderToString(createElement(page.HonorDeskPage));
  assert.ok(html.length > 0);
});
