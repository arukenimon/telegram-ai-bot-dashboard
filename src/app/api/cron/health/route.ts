import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { getBotHostStatus } from "@/lib/bot-host";
import type { ApiResponse } from "@/types";

const CRON_SECRET = process.env.CRON_SECRET;

if (!CRON_SECRET) {
  throw new Error(
    "Missing CRON_SECRET. Refusing to serve /api/cron/health without auth."
  );
}

function logCronUnauthorized(request: NextRequest, reason: string): void {
  console.warn("[SECURITY][CRON_UNAUTHORIZED]", {
    reason,
    path: request.nextUrl.pathname,
    ip:
      request.headers.get("x-forwarded-for") ??
      request.headers.get("x-real-ip") ??
      "unknown",
    userAgent: request.headers.get("user-agent") ?? "unknown",
    timestamp: new Date().toISOString(),
  });
}

/**
 * GET /api/cron/health
 *
 * Called by Vercel Cron every 5 minutes.
 * Fetches bot statuses from the GCP Bot Manager, compares with Supabase,
 * and syncs any discrepancies.
 */
export async function GET(
  request: NextRequest
): Promise<NextResponse<ApiResponse>> {
  const authHeader = request.headers.get("Authorization");
  if (!authHeader) {
    logCronUnauthorized(request, "missing_authorization_header");
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  if (authHeader !== `Bearer ${CRON_SECRET}`) {
    logCronUnauthorized(request, "invalid_authorization_header");
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const supabase = createAdminClient();

    let hostStatus;
    try {
      hostStatus = await getBotHostStatus();
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Bot host unreachable";

      console.error("Health check: Bot host unreachable:", message);

      return NextResponse.json({
        success: false,
        error: "Bot host unreachable",
      });
    }

    const { data: dbBots } = await supabase
      .from("bots")
      .select("id, status")
      .not("status", "eq", "deleted");

    if (!dbBots) {
      return NextResponse.json({ success: true, data: { synced: 0 } });
    }

    const pm2StatusMap = new Map<string, string>();
    for (const proc of hostStatus.bots) {
      pm2StatusMap.set(proc.processName, proc.status);
    }

    let syncCount = 0;

    for (const bot of dbBots) {
      const processName = `bot-${bot.id}`;
      const pm2Status = pm2StatusMap.get(processName);

      let expectedStatus: string | null = null;

      if (pm2Status === "online") {
        expectedStatus = "running";
      } else if (pm2Status === "stopped" || pm2Status === "errored") {
        expectedStatus = pm2Status === "errored" ? "error" : "stopped";
      } else if (!pm2Status && bot.status === "running") {
        expectedStatus = "error";
      }

      if (expectedStatus && expectedStatus !== bot.status) {
        await supabase
          .from("bots")
          .update({
            status: expectedStatus,
            updated_at: new Date().toISOString(),
          })
          .eq("id", bot.id);

        await supabase.from("bot_logs").insert({
          bot_id: bot.id,
          event_type: "health_check",
          message: `Status synced: ${bot.status} -> ${expectedStatus}`,
          metadata: { pm2Status, previousStatus: bot.status },
        });

        syncCount++;
      } else {
        await supabase
          .from("bots")
          .update({ updated_at: new Date().toISOString() })
          .eq("id", bot.id);
      }
    }

    console.log(
      `Health check complete: ${hostStatus.count} PM2 processes, ${dbBots.length} DB bots, ${syncCount} synced`
    );

    return NextResponse.json({
      success: true,
      data: {
        pm2Processes: hostStatus.count,
        dbBots: dbBots.length,
        synced: syncCount,
      },
    });
  } catch (error: unknown) {
    console.error("Health check error:", error);
    return NextResponse.json(
      { success: false, error: "Health check failed" },
      { status: 500 }
    );
  }
}
