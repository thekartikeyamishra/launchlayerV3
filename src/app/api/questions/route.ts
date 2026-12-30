// File: src/app/api/questions/route.ts
// Purpose: Public "Ask a question". No account, no contact details stored.
import { askSchema } from "@/lib/content/types";
import { clientIp, rateLimited } from "@/lib/public-api";
import { errorResponse, json, readJson, UserError } from "@/lib/server/api";
import { askQuestion } from "@/lib/server/content-service";
import { requireFlag } from "@/lib/server/flags";
import { getStore } from "@/lib/server/store";

export async function POST(req: Request) {
  try {
    if (rateLimited(`ask:${clientIp(req)}`, 4)) throw new UserError("That is a lot of questions at once. Wait a minute and try again.", 429);
    const b = await readJson(req, askSchema, 4_000);
    // Bots that fill the hidden field get a normal-looking answer and nothing is stored.
    if (!b.website) {
      const store = await getStore();
      await requireFlag(store, "ask");
      await askQuestion(store, b.question);
    }
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
