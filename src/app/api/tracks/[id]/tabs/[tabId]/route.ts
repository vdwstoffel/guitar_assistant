import { NextRequest } from "next/server";
import { deleteTab, readJsonBody, updateTab } from "@/lib/tabs/tabRoutes";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; tabId: string }> }
) {
  const { tabId } = await params;
  return updateTab(tabId, await readJsonBody(request));
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; tabId: string }> }
) {
  const { tabId } = await params;
  return deleteTab(tabId);
}
