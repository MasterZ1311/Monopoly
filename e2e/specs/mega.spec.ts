import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

interface MegaPlayerSession {
  context: BrowserContext;
  page: Page;
  name: string;
}

async function createMegaRoomAsHost(
  browser: Browser,
  hostName: string,
): Promise<MegaPlayerSession & { roomCode: string; roomUrl: string }> {
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto('/');
  await page.getByPlaceholder('Enter nickname...').fill(hostName);
  await page.getByTestId('mode-mega-btn').click();
  await page.getByTestId('create-room-btn').click();

  await page.waitForURL(/\/room\/[A-Z0-9]{6}$/);
  await expect(page.getByText('Game Lobby')).toBeVisible();
  await expect(page.getByText('1 / 12 Seats Filled')).toBeVisible();

  const roomUrl = page.url();
  const roomCode = roomUrl.split('/room/')[1] ?? '';
  expect(roomCode).toMatch(/^[A-Z0-9]{6}$/);

  return { context, page, name: hostName, roomCode, roomUrl };
}

async function joinMegaRoomViaLink(
  browser: Browser,
  roomUrl: string,
  playerName: string,
): Promise<MegaPlayerSession> {
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto(roomUrl);
  await page.getByPlaceholder('Enter your name...').fill(playerName);
  await page.getByRole('button', { name: 'Enter Lobby' }).click();

  await expect(page.getByText('Game Lobby')).toBeVisible();
  await expect(page.getByText(playerName)).toBeVisible();

  return { context, page, name: playerName };
}

async function findActiveTurnPlayer(sessions: MegaPlayerSession[]): Promise<MegaPlayerSession> {
  for (const session of sessions) {
    const isMyTurn = await session.page
      .getByText('(Your Turn)')
      .isVisible()
      .catch(() => false);
    if (isMyTurn) return session;
  }
  throw new Error('Could not determine active turn player in Mega Mode');
}

test.describe('Mega Monopoly — 12-Player 3D Heptagon+Pentagon E2E', () => {
  test('1. Create Mega room, assign team, fill 12 seats with bots, and render 3D board + Mega HUD', async ({
    browser,
  }) => {
    const host = await createMegaRoomAsHost(browser, 'MegaHost');

    try {
      // Assign Host to Team 1
      await host.page.getByTitle('Assign Team').first().selectOption('T1');
      await expect(host.page.getByTitle('Assign Team').first()).toHaveValue('T1');

      // Add 11 bots to reach 12 / 12 seats
      const addBotBtn = host.page.getByRole('button', { name: 'Add Bot' });
      for (let i = 0; i < 11; i++) {
        await addBotBtn.click();
      }
      await expect(host.page.getByText('12 / 12 Seats Filled')).toBeVisible();
      await expect(host.page.getByRole('heading', { name: 'Players (12/12)' })).toBeVisible();

      // Start Mega game
      await expect(host.page.getByTestId('start-game-btn')).toBeEnabled();
      await host.page.getByTestId('start-game-btn').click();

      // Verify Mega Game Table & 3D canvas + Mega HUD render
      await expect(host.page.getByText(/MEGA · R\d+/)).toBeVisible();
      await expect(host.page.getByText('Vault:')).toBeVisible();
      await expect(host.page.locator('canvas')).toBeVisible();
      await expect(host.page.getByRole('button', { name: 'Deeds' })).toBeVisible();
      await expect(host.page.getByRole('button', { name: 'Stocks' })).toBeVisible();
      await expect(host.page.getByRole('button', { name: 'Cards' })).toBeVisible();
      await expect(host.page.getByRole('button', { name: 'Log' })).toBeVisible();
      await expect(host.page.getByText('T1').first()).toBeVisible();
    } finally {
      await host.context.close();
    }
  });

  test('2. Multi-context Mega gameplay: teams, District Stock purchase, Cards HUD, and 3-dice roll', async ({
    browser,
  }) => {
    const alice = await createMegaRoomAsHost(browser, 'Alice');
    const bob = await joinMegaRoomViaLink(browser, alice.roomUrl, 'Bob');

    try {
      await expect(alice.page.getByText('2 / 12 Seats Filled')).toBeVisible();

      // Host assigns Alice -> T1, Bob -> T2
      const teamSelects = alice.page.getByTitle('Assign Team');
      await teamSelects.nth(0).selectOption('T1');
      await teamSelects.nth(1).selectOption('T2');

      // Start game
      await alice.page.getByTestId('start-game-btn').click();

      for (const session of [alice, bob]) {
        await expect(session.page.getByText(/MEGA · R1/)).toBeVisible();
        await expect(session.page.locator('canvas')).toBeVisible();
        await expect(session.page.getByText('$10,000').first()).toBeVisible();
      }

      const active = await findActiveTurnPlayer([alice, bob]);
      const opponent = active === alice ? bob : alice;

      // Open Stocks tab and buy 1 District Stock share
      await active.page.getByRole('button', { name: 'Stocks' }).click();
      const buyShareBtn = active.page.getByRole('button', { name: /^Buy \$/ }).first();
      await expect(buyShareBtn).toBeEnabled();
      await buyShareBtn.click();
      await expect(active.page.getByText('You: 1/5')).toBeVisible();

      // Verify Cards / Bus Tickets tab renders
      await active.page.getByRole('button', { name: 'Cards' }).click();
      await expect(active.page.getByText(/Bus Tickets \(/)).toBeVisible();

      // Roll 3 dice (2d6 + MegaDie)
      await active.page.getByTestId('roll-dice-btn').click();

      // Both contexts see the 3-dice roll readout: 🎲 d1+d2 [megaDie]
      await expect(active.page.getByText(/🎲 \d+\+\d+ \[.+\]/)).toBeVisible();
      await expect(opponent.page.getByText(/🎲 \d+\+\d+ \[.+\]/)).toBeVisible();
    } finally {
      await alice.context.close();
      await bob.context.close();
    }
  });
});
