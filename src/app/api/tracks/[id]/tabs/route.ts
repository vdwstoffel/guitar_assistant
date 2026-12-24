import { NextRequest } from "next/server";
import { createTab, listTabs, readJsonBody } from "@/lib/tabs/tabRoutes";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: trackId } = await params;
  return listTabs({ trackId });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: trackId } = await params;
  return createTab({ trackId }, await readJsonBody(request));
}
