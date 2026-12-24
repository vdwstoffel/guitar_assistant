import { NextRequest } from "next/server";
import { deleteTab, readJsonBody, updateTab } from "@/lib/tabs/tabRoutes";

// One of a lesson video's tabs. The owner whose linked speed is re-derived
// comes from the tab's row, as on the track route.

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; videoId: string; tabId: string }> }
) {
  const { tabId } = await params;
  return updateTab(tabId, await readJsonBody(request));
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; videoId: string; tabId: string }> }
) {
  const { tabId } = await params;
  return deleteTab(tabId);
}
