"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Trash2 } from "lucide-react";
import Link from "next/link";
import { formatDate } from "@/utils";

interface Memory {
  id: string;
  chat_id: string | null;
  memory_type: string;
  content: string;
  importance: number;
  created_at: string;
}

export default function BotMemoryPage() {
  const router = useRouter();
  const params = useParams();
  const botId = params.botId as string;
  const supabase = createClient();
  const [memories, setMemories] = useState<Memory[]>([]);
  const [loading, setLoading] = useState(true);
  const [clearLoading, setClearLoading] = useState(false);

  const fetchMemories = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      router.push("/signin");
      return;
    }

    const res = await fetch(`/api/bots/${botId}/memory`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    const json = await res.json();
    if (json.success) setMemories(json.data);
    setLoading(false);
  }, [supabase, botId, router]);

  useEffect(() => {
    fetchMemories();
  }, [fetchMemories]);

  async function handleDelete(id: string) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    const res = await fetch(`/api/bots/${botId}/memory/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (res.ok) await fetchMemories();
  }

  async function handleClearAll() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    if (!confirm("Clear ALL memories for this bot? This cannot be undone.")) return;

    setClearLoading(true);
    const res = await fetch(`/api/bots/${botId}/memory?all=true`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    setClearLoading(false);
    if (res.ok) await fetchMemories();
  }

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <Link
          href={`/dashboard/bots/${botId}`}
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Bot
        </Link>

        <Card className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-xl font-bold text-white">Bot Memory</h1>
            <Button
              variant="danger"
              size="sm"
              onClick={handleClearAll}
              loading={clearLoading}
              disabled={memories.length === 0}
            >
              <Trash2 className="h-4 w-4 mr-1" />
              Clear All
            </Button>
          </div>

          {loading ? (
            <p className="text-gray-400">Loading...</p>
          ) : memories.length === 0 ? (
            <p className="text-gray-400">No memories yet. Memories are created as the bot learns from conversations.</p>
          ) : (
            <div className="space-y-3">
              {memories.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-[#2a2a2a] bg-[#252525]/50 p-4 flex justify-between items-start gap-4"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-medium text-teal-400 uppercase">{m.memory_type}</span>
                      <span className="text-xs text-gray-500">• importance {m.importance}</span>
                      {m.chat_id && (
                        <span className="text-xs text-gray-500">• chat {m.chat_id}</span>
                      )}
                    </div>
                    <p className="text-sm text-gray-300">{m.content}</p>
                    <p className="text-xs text-gray-500 mt-1">{formatDate(m.created_at)}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(m.id)}
                    className="text-gray-500 hover:text-red-400 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
