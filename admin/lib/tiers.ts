// Book-size pricing — the one place the dashboard decides which tier an agent
// belongs in. Mirrors the app's `Tiers` (app/lib/services/subscription.dart)
// and the ceiling check in the `pay` function: Basic covers up to 300 live
// accounts, Standard up to 800, Pro has no ceiling (dopcollect.in/#pricing).
// The numbers themselves live in `plans.max_accounts`, edited on the Plans page.

export type TierPlan = {
  code: string;
  name?: string | null;
  price_inr: number;
  duration_days: number;
  active?: boolean;
  tier?: string | null;
  max_accounts?: number | null;
};

const cap = (p: TierPlan) => (p.max_accounts == null ? Infinity : Number(p.max_accounts));
const paidActive = (plans: TierPlan[]) =>
  plans.filter((p) => Number(p.price_inr) > 0 && p.active !== false && p.tier);

/** Display name of a tier code: "standard" -> "Standard". */
export const tierName = (t?: string | null) => (t ? t[0].toUpperCase() + t.slice(1) : "");

/**
 * The on-sale plans of the smallest tier that covers `accounts` — what this
 * agent would be offered in the app. Empty when there are no tiered plans, or
 * the book size is unknown.
 */
export function fittingPlans(plans: TierPlan[], accounts: number | null | undefined): TierPlan[] {
  if (accounts == null) return [];
  const fits = paidActive(plans).filter((p) => accounts <= cap(p));
  if (!fits.length) return [];
  const smallest = Math.min(...fits.map(cap));
  return fits.filter((p) => cap(p) === smallest).sort((a, b) => a.duration_days - b.duration_days);
}

/** Tier code that fits a book, or null when it can't be told. */
export const fittingTier = (plans: TierPlan[], accounts: number | null | undefined) =>
  fittingPlans(plans, accounts)[0]?.tier ?? null;

/**
 * True when the agent's CURRENT plan has a ceiling below their live book —
 * they've outgrown it and should move up at renewal. False for the trial, for
 * a plan with no ceiling, and when the book size is unknown.
 */
export function outgrown(planCode: string | null | undefined, plans: TierPlan[], accounts: number | null | undefined) {
  if (accounts == null || !planCode) return false;
  const p = plans.find((x) => x.code === planCode);
  return !!p && p.max_accounts != null && accounts > Number(p.max_accounts);
}

/** "Up to 300", "301–800", "800+" — compact, for table cells. */
export function rangeShort(p: TierPlan, plans: TierPlan[]): string {
  const below = plans
    .map((x) => x.max_accounts)
    .filter((c): c is number => c != null && (p.max_accounts == null || c < p.max_accounts));
  const lo = below.length ? Math.max(...below) : null;
  if (p.max_accounts == null) return lo == null ? "Any size" : `${lo}+`;
  return lo == null ? `Up to ${p.max_accounts}` : `${lo + 1}–${p.max_accounts}`;
}
