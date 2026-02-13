"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import Link from "next/link";

interface Skill {
  id: string;
  skill_name: string;
  description: string;
  trigger_patterns: string[];
  instructions: string;
  enabled: boolean;
  created_at: string;
}

export default function BotSkillsPage() {
  const router = useRouter();
  const params = useParams();
  const botId = params.botId as string;
  const supabase = createClient();
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newTriggers, setNewTriggers] = useState("");
  const [newInstructions, setNewInstructions] = useState("");
  const [submitLoading, setSubmitLoading] = useState(false);

  const fetchSkills = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      router.push("/signin");
      return;
    }

    const res = await fetch(`/api/bots/${botId}/skills`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    const json = await res.json();
    if (json.success) setSkills(json.data);
    setLoading(false);
  }, [supabase, botId, router]);

  useEffect(() => {
    fetchSkills();
  }, [fetchSkills]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    setSubmitLoading(true);
    const res = await fetch(`/api/bots/${botId}/skills`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        skill_name: newName.trim(),
        description: newDesc.trim(),
        trigger_patterns: newTriggers.split(",").map((t) => t.trim()).filter(Boolean),
        instructions: newInstructions.trim(),
      }),
    });
    setSubmitLoading(false);
    if (res.ok) {
      setShowForm(false);
      setNewName("");
      setNewDesc("");
      setNewTriggers("");
      setNewInstructions("");
      await fetchSkills();
    }
  }

  async function handleToggle(id: string, enabled: boolean) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    await fetch(`/api/bots/${botId}/skills/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ enabled }),
    });
    await fetchSkills();
  }

  async function handleDelete(id: string) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    if (!confirm("Delete this skill?")) return;

    await fetch(`/api/bots/${botId}/skills/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    await fetchSkills();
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
            <h1 className="text-xl font-bold text-white">Bot Skills</h1>
            <Button variant="secondary" size="sm" onClick={() => setShowForm(!showForm)}>
              <Plus className="h-4 w-4 mr-1" />
              Create Skill
            </Button>
          </div>

          {showForm && (
            <form onSubmit={handleCreate} className="mb-6 p-4 rounded-lg border border-[#2a2a2a] bg-[#252525]/30 space-y-3">
              <Input label="Skill Name" value={newName} onChange={(e) => setNewName(e.target.value)} required />
              <Input label="Description" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} required />
              <Input
                label="Trigger Patterns (comma-separated)"
                value={newTriggers}
                onChange={(e) => setNewTriggers(e.target.value)}
                placeholder="e.g. summarize, summary, key points"
              />
              <Textarea
                label="Instructions"
                value={newInstructions}
                onChange={(e) => setNewInstructions(e.target.value)}
                rows={3}
                required
              />
              <div className="flex gap-2">
                <Button type="submit" size="sm" loading={submitLoading}>Create</Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowForm(false)}>Cancel</Button>
              </div>
            </form>
          )}

          {loading ? (
            <p className="text-gray-400">Loading...</p>
          ) : skills.length === 0 ? (
            <p className="text-gray-400">No custom skills. Built-in skills (memory recall, web research, etc.) are always available.</p>
          ) : (
            <div className="space-y-3">
              {skills.map((s) => (
                <div
                  key={s.id}
                  className="rounded-lg border border-[#2a2a2a] bg-[#252525]/50 p-4 flex justify-between items-start gap-4"
                >
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-white">{s.skill_name}</h3>
                    <p className="text-sm text-gray-400 mt-0.5">{s.description}</p>
                    {s.trigger_patterns?.length > 0 && (
                      <p className="text-xs text-gray-500 mt-2">
                        Triggers: {s.trigger_patterns.join(", ")}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggle(s.id, !s.enabled)}
                      className={`text-xs px-2 py-1 rounded ${s.enabled ? "bg-green-500/20 text-green-400" : "bg-gray-500/20 text-gray-500"}`}
                    >
                      {s.enabled ? "On" : "Off"}
                    </button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(s.id)}
                      className="text-gray-500 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
