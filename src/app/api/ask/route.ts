import { ask } from "@/lib/ai.server";
import { cleanHistory, validContext } from "@/lib/ask";
import { aiGate } from "@/lib/billing/gate";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const question = typeof body.question === "string" ? body.question.trim().slice(0, 500) : "";
  if (!question) return Response.json({ error: "Ask a question" }, { status: 400 });
  if (!validContext(body.context)) return Response.json({ error: "Invalid data" }, { status: 400 });
  // Claude only for a signed-in user with an open AI session; tell the app when that session is used up.
  const allowed = await aiGate(request, body);
  const out = await ask(question, body.context, cleanHistory(body.history), allowed);
  return Response.json({ ...out, sessionOk: allowed || !body.session });
}
