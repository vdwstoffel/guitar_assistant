import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { completeAndAdvance, parseCursorRef } from "@/lib/bookCursorSync";
import { prismaBookCursorStore } from "@/lib/bookCursorPrisma";

// POST { kind: "track" | "video", id } — Home's Mark complete: complete the item
// and, when nothing else in its book is in progress, mark the next one.
export async function POST(request: NextRequest) {
  try {
    const ref = parseCursorRef(await request.json().catch(() => null));
    if (!ref) return NextResponse.json({ error: "Expected { kind: 'track' | 'video' | 'tab', id }" }, { status: 400 });

    const advanced = await prisma.$transaction((tx) => completeAndAdvance(prismaBookCursorStore(tx), ref));
    if (advanced === null) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ advanced });
  } catch (error) {
    console.error("Error completing practice item:", error);
    return NextResponse.json({ error: "Failed to complete" }, { status: 500 });
  }
}
