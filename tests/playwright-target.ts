// Where the Playwright suite points, and whether it starts its own dev server.
// playwright.config.ts reads this; tests/unit/playwright-target.test.ts proves it.
//
// The factory checks every ticket out to `.worktrees/T-NNN` and can run two
// tickets' QA lanes at once. On one shared port the second suite would attach
// to the first ticket's server, grade that ticket's code, and lose the server
// when the first lane ended (headspace T-219). So a ticket checkout gets a
// port of its own, 4000 plus the ticket number, and any other checkout stays
// on 3000 so a `bun dev` you already have running is reused.

export const DEFAULT_PORT = 3000;
export const TICKET_PORT_BASE = 4000;

// `.worktrees/T-142`, `.worktrees/T-142-notes`, and anything nested below
// either. A `.worktrees` directory with no ticket id in it is not a factory
// checkout.
const FACTORY_CHECKOUT = /[\\/]\.worktrees[\\/]T-(\d+)(?:-[^\\/]*)?(?:[\\/]|$)/;

export function ticketNumber(dir: string): number | null {
  const match = FACTORY_CHECKOUT.exec(dir);
  return match ? Number(match[1]) : null;
}

export function isFactoryCheckout(dir: string): boolean {
  return ticketNumber(dir) !== null;
}

export type PlaywrightTarget =
  | { baseURL: string; startServer: false }
  | { baseURL: string; startServer: true; port: number };

// PLAYWRIGHT_BASE_URL wins over everything and starts nothing: a run against
// production must talk to production, not to a local Next booted beside it.
export function resolvePlaywrightTarget(
  dir: string,
  env: Record<string, string | undefined>,
): PlaywrightTarget {
  const override = env.PLAYWRIGHT_BASE_URL;
  if (override) return { baseURL: override, startServer: false };

  const ticket = ticketNumber(dir);
  const port = ticket === null ? DEFAULT_PORT : TICKET_PORT_BASE + ticket;
  return { baseURL: `http://localhost:${port}`, startServer: true, port };
}
