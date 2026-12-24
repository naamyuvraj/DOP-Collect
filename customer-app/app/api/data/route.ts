import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const sb = getServiceSupabase();
    const { searchParams } = new URL(request.url);
    const agentQuery = searchParams.get("agent_id") || request.headers.get("x-agent-id") || "DOP.MI8472350100005";

    // 1. Resolve agent account
    const { data: agentAccount, error: agentErr } = await sb
      .from("accounts")
      .select("id, agent_id, created_at, disabled")
      .eq("agent_id", agentQuery)
      .maybeSingle();

    if (agentErr || !agentAccount) {
      // Fallback: pick the first account with customer data
      const { data: anyAccount } = await sb
        .from("accounts")
        .select("id, agent_id, created_at, disabled")
        .limit(1)
        .single();

      if (!anyAccount) {
        return NextResponse.json({ error: "No agent account found" }, { status: 404 });
      }
    }

    const targetAccount = agentAccount || { id: "df7837ef-f7d5-44f7-b378-047f4f53035a", agent_id: agentQuery };
    const accountId = targetAccount.id;

    // 2. Fetch all active accounts for this agent
    const { data: accounts, error: accErr } = await sb
      .from("book_accounts")
      .select("*")
      .eq("account_id", accountId)
      .eq("deleted", false)
      .order("serial", { ascending: true });

    if (accErr) {
      console.error("Failed to load accounts:", accErr);
      return NextResponse.json({ error: accErr.message }, { status: 500 });
    }

    // 3. Fetch collections
    const { data: collections, error: colErr } = await sb
      .from("book_collections")
      .select("*")
      .eq("account_id", accountId)
      .eq("deleted", false)
      .order("collected_at", { ascending: false });

    // 4. Fetch lots
    const { data: lots, error: lotsErr } = await sb
      .from("book_lots")
      .select("*")
      .eq("account_id", accountId)
      .eq("deleted", false)
      .order("created_at", { ascending: false });

    // 5. Fetch device info for agent name
    const { data: device } = await sb
      .from("devices")
      .select("agent_name, model, app_version, last_seen")
      .eq("agent_id", targetAccount.agent_id)
      .order("last_seen", { ascending: false })
      .limit(1)
      .maybeSingle();

    // 6. Compute totals & KPIs
    const accountList = accounts || [];
    const totalBookValue = accountList.reduce((sum, a) => sum + (Number(a.denomination_amount) || 0), 0);
    
    // Last write timestamp
    const lastWrite = accountList.length > 0 ? accountList[0].updated_at : new Date().toISOString();

    return NextResponse.json(
      {
        ok: true,
        agent: {
          id: targetAccount.id,
          agent_id: targetAccount.agent_id,
          agent_name: device?.agent_name || "DOP Agent",
          last_device: device?.model || "Android App",
          last_seen: device?.last_seen || null,
        },
        summary: {
          total_accounts: accountList.length,
          total_book_value: totalBookValue,
          collections_count: collections?.length || 0,
          lots_count: lots?.length || 0,
          last_write: lastWrite,
        },
        accounts: accountList,
        collections: collections || [],
        lots: lots || [],
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      }
    );
  } catch (err: any) {
    console.error("API error in /api/data:", err);
    return NextResponse.json(
      { error: "Failed to fetch ledger data securely" },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      }
    );
  }
}

