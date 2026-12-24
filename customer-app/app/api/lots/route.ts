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
      return NextResponse.json({ ok: false, error: "Invalid JSON payload" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    const {
      account_id = "df7837ef-f7d5-44f7-b378-047f4f53035a",
      mode = "Cash",
      items = [],
      total_amount = 0,
      reference_number = null,
    } = body;

    if (!account_id || typeof account_id !== "string") {
      return NextResponse.json({ ok: false, error: "Invalid account_id" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ ok: false, error: "List must contain at least 1 account" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    if (items.length > 500) {
      return NextResponse.json({ ok: false, error: "Cannot create list with more than 500 items" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    const numTotal = Number(total_amount);
    if (!Number.isFinite(numTotal) || numTotal <= 0) {
      return NextResponse.json({ ok: false, error: "Total amount must be greater than zero" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    const validMode = mode === "Cheque" ? "Cheque" : "Cash";
    const cleanRef = reference_number ? String(reference_number).trim().slice(0, 50) : null;
    const uid = crypto.randomUUID();
    const nowIso = new Date().toISOString();

    const { data, error } = await sb
      .from("book_lots")
      .insert({
        account_id: account_id.trim(),
        uid,
        mode: validMode,
        items_json: JSON.stringify(items),
        item_count: items.length,
        total_amount: numTotal,
        reference_number: cleanRef,
        submitted_at: cleanRef ? nowIso : null,
        created_at: nowIso,
        deleted: false,
        origin_device: "Desktop Web",
        client_updated_at: nowIso,
        updated_at: nowIso,
      })
      .select()
      .single();

    if (error) {
      console.error("Failed to insert lot:", error);
      return NextResponse.json({ ok: false, error: error.message }, { status: 500, headers: NO_CACHE_HEADERS });
    }

    return NextResponse.json({ ok: true, lot: data }, { headers: NO_CACHE_HEADERS });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}

export async function PATCH(request: Request) {
  try {
    const sb = getServiceSupabase();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, error: "Invalid JSON payload" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    const { uid, reference_number } = body;

    if (!uid || typeof uid !== "string" || uid.trim().length === 0) {
      return NextResponse.json({ ok: false, error: "Missing or invalid lot uid" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    if (!reference_number || typeof reference_number !== "string" || reference_number.trim().length === 0) {
      return NextResponse.json({ ok: false, error: "Reference number is required" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    const cleanRef = reference_number.trim().slice(0, 50);
    const nowIso = new Date().toISOString();

    const { data, error } = await sb
      .from("book_lots")
      .update({
        reference_number: cleanRef,
        submitted_at: nowIso,
        client_updated_at: nowIso,
        updated_at: nowIso,
      })
      .eq("uid", uid.trim())
      .select()
      .single();

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500, headers: NO_CACHE_HEADERS });
    }

    return NextResponse.json({ ok: true, lot: data }, { headers: NO_CACHE_HEADERS });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}

export async function DELETE(request: Request) {
  try {
    const sb = getServiceSupabase();
    const { searchParams } = new URL(request.url);
    const uid = searchParams.get("uid");

    if (!uid || typeof uid !== "string" || uid.trim().length === 0) {
      return NextResponse.json({ ok: false, error: "Missing or invalid lot uid" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    const nowIso = new Date().toISOString();
    const { data, error } = await sb
      .from("book_lots")
      .update({
        deleted: true,
        client_updated_at: nowIso,
        updated_at: nowIso,
      })
      .eq("uid", uid.trim())
      .select()
      .single();

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500, headers: NO_CACHE_HEADERS });
    }

    return NextResponse.json({ ok: true, lot: data }, { headers: NO_CACHE_HEADERS });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}

