import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

interface PlayerSession {
  context: BrowserContext;
  page: Page;
  name: string;
}

async function createRoomAsHost(
  browser: Browser,
  hostName: string,
): Promise<PlayerSession & { roomCode: string; roomUrl: string }> {
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto('/');
  await page.getByPlaceholder('Enter nickname...').fill(hostName);
  await page.getByTestId('create-room-btn').click();

  await page.waitForURL(/\/room\/[A-Z0-9]{6}$/);
  await expect(page.getByText('Game Lobby')).toBeVisible();

  const roomUrl = page.url();
  const roomCode = roomUrl.split('/room/')[1] ?? '';
  expect(roomCode).toMatch(/^[A-Z0-9]{6}$/);

  return { context, page, name: hostName, roomCode, roomUrl };
}

async function joinRoomViaLink(
  browser: Browser,
  roomUrl: string,
  playerName: string,
): Promise<PlayerSession> {
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto(roomUrl);
  await page.getByPlaceholder('Enter your name...').fill(playerName);
  await page.getByRole('button', { name: 'Enter Lobby' }).click();

  await expect(page.getByText('Game Lobby')).toBeVisible();
  await expect(page.getByText(playerName)).toBeVisible();

  return { context, page, name: playerName };
}

async function dismissCardModalIfVisible(page: Page): Promise<void> {
  const continueBtn = page.getByRole('button', { name: 'Continue' });
  if (await continueBtn.isVisible().catch(() => false)) {
    await continueBtn.click();
  }
}

async function findActiveTurnPlayer(sessions: PlayerSession[]): Promise<PlayerSession> {
  for (const session of sessions) {
    const isMyTurn = await session.page
      .getByText('Your Turn')
      .isVisible()
      .catch(() => false);
    if (isMyTurn) return session;
  }
  throw new Error('Could not determine active turn player across contexts');
}

test.describe('Monopoly Online — Multi-Context E2E', () => {
  test('1. Room creation on / and joining via /room/:code link across multiple contexts', async ({
    browser,
  }) => {
    const alice = await createRoomAsHost(browser, 'Alice');
    const bob = await joinRoomViaLink(browser, alice.roomUrl, 'Bob');

    // Also verify joining by entering room code on Home Page
    const charlieContext = await browser.newContext();
    const charliePage = await charlieContext.newPage();
    await charliePage.goto('/');
    await charliePage.getByRole('button', { name: 'Join Code' }).click();
    await charliePage.getByTestId('join-code-input').fill(alice.roomCode);
    await charliePage.getByTestId('join-room-btn').click();
    await charliePage.waitForURL(new RegExp(`/room/${alice.roomCode}$`));
    await charliePage.getByPlaceholder('Enter your name...').fill('Charlie');
    await charliePage.getByRole('button', { name: 'Enter Lobby' }).click();

    try {
      await expect(alice.page.getByText('3 / 6 Seats Filled')).toBeVisible();
      await expect(bob.page.getByText('3 / 6 Seats Filled')).toBeVisible();
      await expect(charliePage.getByText('3 / 6 Seats Filled')).toBeVisible();

      await expect(alice.page.getByTestId('copy-invite-btn')).toBeVisible();
      await expect(alice.page.getByText('Charlie')).toBeVisible();
      await expect(bob.page.getByText('Alice')).toBeVisible();
    } finally {
      await alice.context.close();
      await bob.context.close();
      await charlieContext.close();
    }
  });

  test('2. Lobby settings sync, adding a bot, player ready toggle, and Start Game', async ({
    browser,
  }) => {
    const alice = await createRoomAsHost(browser, 'Alice');
    const bob = await joinRoomViaLink(browser, alice.roomUrl, 'Bob');

    try {
      // Host updates Starting Cash to $2,000
      await alice.page.getByLabel('Starting Cash').selectOption('2000');
      await expect(bob.page.getByLabel('Starting Cash')).toHaveValue('2000');

      // Host adds a Balanced Bot
      await alice.page.getByRole('button', { name: 'Add Bot' }).click();
      await expect(alice.page.getByText('3 / 6 Seats Filled')).toBeVisible();
      await expect(bob.page.getByText(/Bot \(Balanced\)/)).toBeVisible();

      // Guest marks Ready
      await bob.page.getByRole('button', { name: 'Mark Ready' }).click();
      await expect(bob.page.getByRole('button', { name: /Ready/ })).toBeVisible();

      // Host starts the game
      await expect(alice.page.getByTestId('start-game-btn')).toBeEnabled();
      await alice.page.getByTestId('start-game-btn').click();

      // All contexts transition to the 11x11 board with $2,000 starting cash
      for (const session of [alice, bob]) {
        await expect(session.page.getByTestId('board-space-0')).toBeVisible();
        await expect(session.page.getByTestId('board-space-10')).toBeVisible();
        await expect(session.page.getByTestId('board-space-20')).toBeVisible();
        await expect(session.page.getByTestId('board-space-30')).toBeVisible();
        await expect(session.page.getByText('$2,000').first()).toBeVisible();
      }
    } finally {
      await alice.context.close();
      await bob.context.close();
    }
  });

  test('3. Rolling dice, declining property triggers live Auction across contexts', async ({
    browser,
  }) => {
    const alice = await createRoomAsHost(browser, 'Alice');
    const bob = await joinRoomViaLink(browser, alice.roomUrl, 'Bob');

    try {
      await alice.page.getByTestId('start-game-btn').click();
      await expect(alice.page.getByTestId('board-space-0')).toBeVisible();
      await expect(bob.page.getByTestId('board-space-0')).toBeVisible();

      const sessions = [alice, bob];
      let declinedProperty = false;

      // Roll turns until an unowned purchasable property is landed on
      for (let attempt = 0; attempt < 16 && !declinedProperty; attempt++) {
        for (const s of sessions) {
          await dismissCardModalIfVisible(s.page);
        }

        const active = await findActiveTurnPlayer(sessions);
        const opponent = sessions.find((s) => s !== active)!;

        const rollBtn = active.page.getByTestId('roll-dice-btn');
        if (await rollBtn.isVisible().catch(() => false)) {
          await rollBtn.click();
        }

        // Wait briefly for server state sync / any card modal / action prompt
        await active.page.waitForTimeout(300);
        await dismissCardModalIfVisible(active.page);
        await dismissCardModalIfVisible(opponent.page);

        const flatTaxBtn = active.page.getByRole('button', { name: 'Pay $200' });
        if (await flatTaxBtn.isVisible().catch(() => false)) {
          await flatTaxBtn.click();
          await active.page.waitForTimeout(200);
        }

        const declineBtn = active.page.getByTestId('decline-property-btn');
        if (await declineBtn.isVisible().catch(() => false)) {
          await declineBtn.click();
          declinedProperty = true;

          // Verify Auction modal opens on BOTH contexts
          await expect(active.page.getByTestId('auction-modal')).toBeVisible();
          await expect(opponent.page.getByTestId('auction-modal')).toBeVisible();

          // Opponent bids +$10 ($10)
          await opponent.page.getByTestId('auction-bid-btn-10').click();
          await expect(active.page.getByTestId('auction-modal')).toContainText('$10');
          await expect(opponent.page.getByTestId('auction-modal')).toContainText('$10');

          // Active player passes -> with 2 players, opponent wins immediately
          await active.page.getByTestId('auction-pass-btn').click();

          await expect(active.page.getByTestId('auction-modal')).toBeHidden();
          await expect(opponent.page.getByTestId('auction-modal')).toBeHidden();

          // Verify auction winner toast/log for $10
          await expect(
            opponent.page.getByText(/won .+ at auction for \$10/i).first(),
          ).toBeVisible();
          break;
        }

        const endTurnBtn = active.page.getByTestId('end-turn-btn');
        if (await endTurnBtn.isVisible().catch(() => false)) {
          await endTurnBtn.click();
          await active.page.waitForTimeout(200);
        }
      }

      expect(declinedProperty).toBe(true);
    } finally {
      await alice.context.close();
      await bob.context.close();
    }
  });

  test('4. Reconnect resilience restores exact seat and cash after mid-game reload', async ({
    browser,
  }) => {
    const alice = await createRoomAsHost(browser, 'Alice');
    const bob = await joinRoomViaLink(browser, alice.roomUrl, 'Bob');

    try {
      await alice.page.getByTestId('start-game-btn').click();
      await expect(bob.page.getByTestId('board-space-0')).toBeVisible();

      const seatBefore = await bob.page.evaluate((code) => {
        return window.localStorage.getItem(`monopoly:seat:${code}`);
      }, alice.roomCode);
      expect(seatBefore).toBeTruthy();

      // Reload Bob's browser tab mid-game
      await bob.page.reload();

      // Bob should automatically rejoin his exact seat without seeing Join or Spectate prompts
      await expect(bob.page.getByTestId('board-space-0')).toBeVisible();
      await expect(bob.page.getByRole('button', { name: 'Enter Lobby' })).toBeHidden();
      await expect(bob.page.getByRole('button', { name: 'Join as Spectator' })).toBeHidden();
      await expect(bob.page.getByText('YOU').first()).toBeVisible();
      await expect(bob.page.getByText('$1,500').first()).toBeVisible();

      // Verify Alice still sees Bob connected
      await expect(alice.page.getByText('Bob').first()).toBeVisible();
    } finally {
      await alice.context.close();
      await bob.context.close();
    }
  });

  test('5. Spectator mode shows live board without player action controls', async ({
    browser,
  }) => {
    const alice = await createRoomAsHost(browser, 'Alice');
    const bob = await joinRoomViaLink(browser, alice.roomUrl, 'Bob');

    const spectatorContext = await browser.newContext();
    const spectatorPage = await spectatorContext.newPage();

    try {
      await alice.page.getByTestId('start-game-btn').click();
      await expect(alice.page.getByTestId('board-space-0')).toBeVisible();

      // New context opens room link after game has already started
      await spectatorPage.goto(alice.roomUrl);
      await expect(spectatorPage.getByText('Game in Progress')).toBeVisible();
      await spectatorPage.getByRole('button', { name: 'Join as Spectator' }).click();

      // Spectator sees live board (3D canvas or 2D grid) and Spectator badge, but no action buttons
      await expect(
        spectatorPage.locator('canvas').or(spectatorPage.getByTestId('board-space-0')).first(),
      ).toBeVisible();
      await expect(spectatorPage.getByText('Spectator')).toBeVisible();
      await expect(spectatorPage.getByTestId('roll-dice-btn')).toBeHidden();
      await expect(spectatorPage.getByTestId('buy-property-btn')).toBeHidden();
      await expect(spectatorPage.getByTestId('end-turn-btn')).toBeHidden();

      // Active player rolls dice -> spectator sees the roll result live
      const active = await findActiveTurnPlayer([alice, bob]);
      await active.page.getByTestId('roll-dice-btn').click();
      await expect(spectatorPage.getByText(/Rolled \d+/)).toBeVisible();
    } finally {
      await alice.context.close();
      await bob.context.close();
      await spectatorContext.close();
    }
  });

  test('6. Trade auto-pops for recipient & broadcasts to third parties, Activity Log stays visible under players, and 2D shows owner markers', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const alice = await createRoomAsHost(browser, 'Alice');
    const bob = await joinRoomViaLink(browser, alice.roomUrl, 'Bob');
    const charlie = await joinRoomViaLink(browser, alice.roomUrl, 'Charlie');

    try {
      await alice.page.getByTestId('start-game-btn').click();
      await expect(alice.page.getByTestId('board-space-0')).toBeVisible();
      await expect(charlie.page.getByTestId('board-space-0')).toBeVisible();

      // Lower-left Activity Log & right-side Deeds list are visible simultaneously
      await expect(charlie.page.getByText('Activity Log').first()).toBeVisible();
      await expect(charlie.page.getByText('You own 0 properties.').first()).toBeVisible();

      // Switch Charlie & Bob to 2D board early so SwiftShader renders fast while validating 2D view
      await charlie.page.getByTitle('Switch to Classic 2D Board').click();
      await bob.page.getByTitle('Switch to Classic 2D Board').click();

      // Alice proposes a $50 cash trade to Bob
      await alice.page.getByTestId('trade-open-btn').click();
      const offerInput = alice.page.locator('input[type="number"]').first();
      await offerInput.fill('50');
      await alice.page.getByTestId('trade-submit-btn').click();

      // Recipient (Bob) gets the Trade Center auto-popped with Accept / Reject
      await expect(bob.page.getByTestId('trade-accept-btn')).toBeVisible();

      // Third-party player (Charlie) gets the Live Trade Banner popup & can inspect Alice -> Bob
      await expect(charlie.page.getByTestId('live-trade-banner')).toBeVisible();
      await expect(charlie.page.getByTestId('live-trade-banner')).toContainText('Alice');
      await expect(charlie.page.getByTestId('live-trade-banner')).toContainText('Bob');
      await charlie.page.getByRole('button', { name: 'View Table Trades' }).click();
      await expect(charlie.page.getByText(/Live Table Trades \(1\)/)).toBeVisible();
      await charlie.page.getByRole('button', { name: 'Close' }).click();

      // Bob accepts the trade (auto-closes Trade Center when accepted)
      await bob.page.getByTestId('trade-accept-btn').click();
      await expect(bob.page.getByTestId('trade-accept-btn')).toBeHidden();

      // Roll until a property is bought, then verify 2D board shows unmistakable owner marker pill
      const sessions = [alice, bob, charlie];
      let ownedTileFound = false;
      for (let attempt = 0; attempt < 15 && !ownedTileFound; attempt++) {
        for (const s of sessions) {
          await dismissCardModalIfVisible(s.page);
        }
        const active = await findActiveTurnPlayer(sessions);
        const rollBtn = active.page.getByTestId('roll-dice-btn');
        if (await rollBtn.isVisible().catch(() => false)) {
          await rollBtn.click();
          await active.page.waitForTimeout(250);
        }
        for (const s of sessions) {
          await dismissCardModalIfVisible(s.page);
        }
        const flatTaxBtn = active.page.getByRole('button', { name: 'Pay $200' });
        if (await flatTaxBtn.isVisible().catch(() => false)) {
          await flatTaxBtn.click();
        }
        const buyBtn = active.page.getByTestId('buy-property-btn');
        if (await buyBtn.isVisible().catch(() => false)) {
          await buyBtn.click();
          await expect(charlie.page.locator('[data-testid^="tile-owner-marker-"]').first()).toBeVisible();
          await expect(charlie.page.locator('[data-testid^="tile-owner-marker-"]').first()).toContainText(
            active.name,
          );
          ownedTileFound = true;
          break;
        }
        const endTurnBtn = active.page.getByTestId('end-turn-btn');
        if (await endTurnBtn.isVisible().catch(() => false)) {
          await endTurnBtn.click();
          await active.page.waitForTimeout(200);
        }
      }
      expect(ownedTileFound).toBe(true);
    } finally {
      await alice.context.close();
      await bob.context.close();
      await charlie.context.close();
    }
  });
});
