import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { getBotHostStatus } from "@/lib/bot-host";
import type { ApiResponse } from "@/types";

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
  // ─── Verify Cron Secret ─────────────────────────────
  // Vercel sends the CRON_SECRET header for cron jobs
  const authHeader = request.headers.get("Authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const supabase = createAdminClient();

    // ─── Fetch PM2 Status from Bot Manager ────────────
    let hostStatus;
    try {
      hostStatus = await getBotHostStatus();
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Bot host unreachable";

      console.error("Health check: Bot host unreachable:", message);

      // Log the failure
      await supabase.from("bot_logs").insert({
        bot_id: null,
        event: "health_check",
        message: `Health check failed: Bot host unreachable — ${message}`,
        metadata: { error: message },
      });

      return NextResponse.json({
        success: false,
        error: "Bot host unreachable",
      });
    }

    // ─── Get All Active Bots from Supabase ────────────
    const { data: dbBots } = await supabase
      .from("bots")
      .select("id, status, pm2_process_name")
      .not("status", "eq", "deleted");

    if (!dbBots) {
      return NextResponse.json({ success: true, data: { synced: 0 } });
    }

    // Build a map of PM2 process statuses
    const pm2StatusMap = new Map<string, string>();
    for (const proc of hostStatus.bots) {
      pm2StatusMap.set(proc.name, proc.status);
    }

    let syncCount = 0;

    // ─── Sync Discrepancies ───────────────────────────
    for (const bot of dbBots) {
      const processName = bot.pm2_process_name || `bot-${bot.id}`;
      const pm2Status = pm2StatusMap.get(processName);

      // Map PM2 status to our status
      let expectedStatus: string | null = null;

      if (pm2Status === "online") {
        expectedStatus = "running";
      } else if (pm2Status === "stopped" || pm2Status === "errored") {
        expectedStatus = pm2Status === "errored" ? "error" : "stopped";
      } else if (!pm2Status && bot.status === "running") {
        // Process not found in PM2 but DB says running — it crashed
        expectedStatus = "error";
      }

      // Update if discrepancy found
      if (expectedStatus && expectedStatus !== bot.status) {
        await supabase
          .from("bots")
          .update({
            status: expectedStatus,
            last_health_check: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...(expectedStatus === "error"
              ? { error_message: "Process not found or crashed (detected by health check)" }
              : { error_message: null }),
          })
          .eq("id", bot.id);

        await supabase.from("bot_logs").insert({
          bot_id: bot.id,
          event: "health_check",
          message: `Status synced: ${bot.status} → ${expectedStatus}`,
          metadata: { pm2Status, previousStatus: bot.status },
        });

        syncCount++;
      } else {
        // Just update last_health_check timestamp
        await supabase
          .from("bots")
          .update({ last_health_check: new Date().toISOString() })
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
