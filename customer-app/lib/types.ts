export interface CustomerAccount {
  account_id: string;
  account_number: string;
  customer_name: string;
  denomination_amount: number;
  next_due_date: string;
  months_paid: number;
  serial: number;
  status: string;
  aslaas?: string | null;
  opening_date?: string | null;
  total_deposit?: number | null;
  pending_installments?: number | null;
  default_installments?: number | null;
  last_deposit_date?: string | null;
  route_order?: number | null;
  daily_amount?: number | null;
  closed_at?: string | null;
  deleted: boolean;
  origin_device?: string | null;
  client_updated_at: string;
  updated_at: string;
}

export interface CollectionEntry {
  account_id: string;
  uid: string;
  account_number: string;
  amount: number;
  installments: number;
  collected_at: string;
  cycle_ym: string;
  note?: string | null;
  deleted: boolean;
  origin_device?: string | null;
  client_updated_at: string;
  updated_at: string;
}

export interface DepositLot {
  account_id: string;
  uid: string;
  created_at: string;
  mode: string;
  items_json: string;
  reference_number?: string | null;
  submitted_at?: string | null;
  item_count: number;
  total_amount: number;
  deleted: boolean;
  origin_device?: string | null;
  client_updated_at: string;
  updated_at: string;
}

export interface AgentBookSummary {
  account_id: string;
  agent_id: string;
  accounts: number;
  collections: number;
  lots: number;
  last_write: string;
  total_book_value: number;
}

export type AccountFilterType =
  | "all"
  | "toCollect"
  | "firstHalf"
  | "secondHalf"
  | "defaulters"
  | "freezingSoon"
  | "matured"
  | "advancedPaid"
  | "zeroDeposit";

/** Display facts about this browser's session. The token is in an httpOnly cookie. */
export interface WebSession {
  agentId: string;
  agentName: string;
  expiresAt: number;
}
