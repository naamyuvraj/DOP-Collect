import { CustomerAccount, CollectionEntry } from "./types";

/**
 * Calculates how many months behind an account is.
 * >= 1 : Missed installment (Defaulter)
 * 0    : Due this current month (Regular / Due)
 * <= -1: Paid ahead into future month(s) (Deposited / Advance)
 */
export function getMonthsBehind(acc: CustomerAccount, now: Date = new Date()): number {
  if (acc.default_installments && acc.default_installments > 0) {
    return acc.default_installments;
  }
  if (!acc.next_due_date) return 0;
  try {
    const d = new Date(acc.next_due_date);
    if (isNaN(d.getTime())) return 0;
    const nowYm = now.getFullYear() * 12 + (now.getMonth() + 1);
    const dueYm = d.getFullYear() * 12 + (d.getMonth() + 1);
    return nowYm - dueYm;
  } catch {
    return 0;
  }
}

/**
 * Checks whether the account falls in the 1st fortnight (1st-15th) or 2nd (16th-31st)
 */
export function getFortnight(acc: CustomerAccount): "first" | "second" {
  if (!acc.next_due_date) return "first";
  try {
    const day = new Date(acc.next_due_date).getDate();
    return day <= 15 ? "first" : "second";
  } catch {
    return "first";
  }
}

/**
 * Returns human-readable standing label and styling tokens for an account
 */
export function getAccountStanding(
  acc: CustomerAccount,
  now: Date = new Date(),
  isCollectedThisMonth = false
) {
  const behind = getMonthsBehind(acc, now);

  if (behind >= 6) {
    return {
      type: "freezing" as const,
      label: `About to Freeze (${behind}mo)`,
      badgeBg: "bg-[#FBE9E9]",
      badgeText: "text-[#D64545]",
      badgeBorder: "border-[#D64545]/20",
    };
  }

  if (behind >= 1) {
    return {
      type: "defaulter" as const,
      label: `Defaulter (${behind}mo)`,
      badgeBg: "bg-[#FBE9E9]",
      badgeText: "text-[#D64545]",
      badgeBorder: "border-[#D64545]/20",
    };
  }

  if (acc.months_paid >= 60 || acc.status?.toLowerCase().includes("mature")) {
    return {
      type: "matured" as const,
      label: "Matured (60/60)",
      badgeBg: "bg-[#E6F4EC]",
      badgeText: "text-[#15A06A]",
      badgeBorder: "border-[#15A06A]/20",
    };
  }

  if (isCollectedThisMonth || behind <= -1) {
    return {
      type: "deposited" as const,
      label: behind <= -2 ? `Advance Paid (${Math.abs(behind)}mo)` : "Deposited / Paid",
      badgeBg: "bg-[#E6F4EC]",
      badgeText: "text-[#15A06A]",
      badgeBorder: "border-[#15A06A]/20",
    };
  }

  return {
    type: "regular" as const,
    label: "Due this Month",
    badgeBg: "bg-[#FBF1D2]",
    badgeText: "text-[#8A6100]",
    badgeBorder: "border-[#8A6100]/20",
  };
}

/**
 * Tests whether an account matches a given filter key (matching dashboard cards)
 */
export function matchesAccountFilter(
  acc: CustomerAccount,
  filter: string,
  now: Date = new Date(),
  paidAccountSet: Set<string> = new Set()
): boolean {
  if (!filter || filter === "all") return true;

  const behind = getMonthsBehind(acc, now);
  const isFirstHalf = getFortnight(acc) === "first";
  const isPaid = paidAccountSet.has(acc.account_number) || behind <= -1;

  switch (filter) {
    case "firstHalf":
      return isFirstHalf;

    case "secondHalf":
      return !isFirstHalf;

    case "firstHalfPending":
      return isFirstHalf && !isPaid;

    case "firstHalfDeposited":
      return isFirstHalf && isPaid;

    case "secondHalfPending":
      return !isFirstHalf && !isPaid;

    case "secondHalfDeposited":
      return !isFirstHalf && isPaid;

    case "defaulters":
      return behind >= 1;

    case "freezingSoon":
    case "aboutToFreeze":
      return behind >= 6;

    case "toCollect":
    case "pending":
      // Due this month or overdue, and not yet paid
      return !isPaid && behind >= 0;

    case "deposited":
    case "paid":
      return isPaid;

    case "matured":
      return (
        acc.months_paid >= 56 ||
        (acc.months_paid > 0 && 60 - acc.months_paid <= 2) ||
        Boolean(acc.status?.toLowerCase().includes("mature"))
      );

    case "advancedPaid":
      return behind <= -2;

    default:
      return true;
  }
}
