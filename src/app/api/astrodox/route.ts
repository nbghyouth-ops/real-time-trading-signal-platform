import { NextResponse } from "next/server";
import { getOrCreateAstrodoxSnapshot } from "@/lib/astrodox-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await getOrCreateAstrodoxSnapshot();
    return NextResponse.json({ ok: true, snapshot });
  } catch (error) {
    console.error("[api/astrodox] failed:", error);
    return NextResponse.json({ ok: false, error: "astrodox_failed" }, { status: 200 });
  }
}
