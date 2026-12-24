// Helper to normalize lot items whether they come from Flutter (a, n, d, i),
// the Web App maker, or external JSON formats.

export interface NormalizedLotItem {
  account_number: string;
  customer_name: string;
  denomination: number;
  installments: number;
  amount: number;
  aslaas?: string;
  cheque_number?: string;
  bank_account_number?: string;
  rebate?: number;
  default_fee?: number;
}

export function parseLotItems(source: any): NormalizedLotItem[] {
  if (!source) return [];

  let rawList: any[] = [];
  try {
    if (typeof source === "string") {
      rawList = JSON.parse(source);
    } else if (Array.isArray(source)) {
      rawList = source;
    } else if (source && typeof source === "object") {
      if (typeof source.items_json === "string") {
        rawList = JSON.parse(source.items_json);
      } else if (Array.isArray(source.items)) {
        rawList = source.items;
      }
    }
  } catch (err) {
    console.error("Failed to parse lot items:", err);
    return [];
  }

  if (!Array.isArray(rawList)) return [];

  return rawList.map((it: any) => {
    const account_number = String(
      it.account_number || it.accountNo || it.a || it.account || ""
    ).trim();

    const customer_name = String(
      it.customer_name || it.customerName || it.name || it.n || "Account"
    ).trim();

    const installments = Math.max(1, Number(it.installments || it.i || 1));

    // Handle denomination / amount
    let denomination = Number(
      it.denomination || it.denomination_amount || it.d || 0
    );
    let amount = Number(it.amount || 0);

    if (denomination <= 0 && amount > 0) {
      denomination = Math.round(amount / installments);
    } else if (amount <= 0 && denomination > 0) {
      amount = denomination * installments;
    } else if (denomination <= 0 && amount <= 0) {
      // Fallback if neither was set
      denomination = 0;
      amount = 0;
    }

    return {
      account_number,
      customer_name,
      denomination,
      installments,
      amount,
      aslaas: it.aslaas || it.as || undefined,
      cheque_number: it.cheque_number || it.chequeNumber || it.cn || undefined,
      bank_account_number:
        it.bank_account_number || it.bankAccountNumber || it.ba || undefined,
      rebate:
        it.rebate != null
          ? Number(it.rebate)
          : it.rb != null
          ? Number(it.rb)
          : undefined,
      default_fee:
        it.default_fee != null
          ? Number(it.default_fee)
          : it.df != null
          ? Number(it.df)
          : undefined,
    };
  });
}
