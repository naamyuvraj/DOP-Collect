import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import crypto from "crypto";

export const dynamic = "force-dynamic";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

export async function POST(request: Request) {
  try {
    const sb = getServiceSupabase();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    const { account_id, account_number, amount, installments = 1, cycle_ym, note } = body;

    // Strict validation
    if (!account_id || typeof account_id !== "string" || account_id.trim().length === 0) {
      return NextResponse.json({ error: "Invalid or missing account_id" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    if (!account_number || typeof account_number !== "string" || account_number.trim().length < 3 || account_number.trim().length > 30) {
      return NextResponse.json({ error: "Invalid account_number format" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0 || numAmount > 10000000) {
      return NextResponse.json({ error: "Amount must be a positive number up to ₹1,00,00,000" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    const numInstallments = Math.floor(Number(installments));
    if (!Number.isFinite(numInstallments) || numInstallments < 1 || numInstallments > 120) {
      return NextResponse.json({ error: "Installments must be an integer between 1 and 120" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    if (!cycle_ym || typeof cycle_ym !== "string" || !/^\d{4}-\d{2}$/.test(cycle_ym.trim())) {
      return NextResponse.json({ error: "Invalid cycle_ym format (expected YYYY-MM)" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    const cleanNote = typeof note === "string" ? note.slice(0, 200).trim() : "Collected via Desktop Web App";
    const cleanAccountNo = account_number.trim();
    const uid = crypto.randomUUID();
    const nowIso = new Date().toISOString();

    const newCollection = {
      account_id: account_id.trim(),
      uid,
      account_number: cleanAccountNo,
      amount: numAmount,
      installments: numInstallments,
      collected_at: nowIso,
      cycle_ym: cycle_ym.trim(),
      note: cleanNote,
      deleted: false,
      origin_device: "desktop-web-app",
      client_updated_at: nowIso,
      updated_at: nowIso,
    };

    const { data, error } = await sb.from("book_collections").insert(newCollection).select().single();

    if (error) {
      console.error("Failed to insert collection:", error);
      return NextResponse.json({ error: error.message }, { status: 500, headers: NO_CACHE_HEADERS });
    }

    return NextResponse.json({ ok: true, collection: data }, { headers: NO_CACHE_HEADERS });
  } catch (err: any) {
    console.error("API error in POST /api/collections:", err);
    return NextResponse.json({ error: err.message || "Internal error" }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}

export async function DELETE(request: Request) {
  try {
    const sb = getServiceSupabase();
    const { searchParams } = new URL(request.url);
    const uid = searchParams.get("uid");

    if (!uid || typeof uid !== "string" || uid.trim().length === 0 || uid.length > 64) {
      return NextResponse.json({ error: "Missing or invalid collection uid" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    // Soft delete with tombstone so it syncs down to mobile phone
    const { data, error } = await sb
      .from("book_collections")
      .update({
        deleted: true,
        client_updated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("uid", uid.trim())
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500, headers: NO_CACHE_HEADERS });
    }

    return NextResponse.json({ ok: true, deleted: data }, { headers: NO_CACHE_HEADERS });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Internal error" }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}

