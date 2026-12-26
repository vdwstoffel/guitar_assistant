import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseCursorRef, startItem } from "@/lib/bookCursorSync";
import { prismaBookCursorStore } from "@/lib/bookCursorPrisma";

// POST { kind: "track" | "video", id } — Home's Start button: mark the item
// in progress (for a book left with nothing in progress).
export async function POST(request: NextRequest) {
  try {
    const ref = parseCursorRef(await request.json().catch(() => null));
    if (!ref) return NextResponse.json({ error: "Expected { kind: 'track' | 'video' | 'tab', id }" }, { status: 400 });

    const found = await prisma.$transaction((tx) => startItem(prismaBookCursorStore(tx), ref));
    if (!found) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error starting practice item:", error);
    return NextResponse.json({ error: "Failed to start" }, { status: 500 });
  }
}
