"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

// "Recently viewed" (spec §7): kept on this device only, never sent to the server.
const KEY = "dos.recentClients";
const MAX = 4;

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Put on a client's page to remember the visit. */
export function RememberClient({ id }: { id: string }) {
  useEffect(() => {
    const list = [id, ...read().filter((x) => x !== id)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(list));
  }, [id]);
  return null;
}

/** Chips of the last clients opened on this device. */
export function RecentClients({ clients, title }: { clients: { id: string; name: string }[]; title: string }) {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => setIds(read()), []);

  const byId = new Map(clients.map((c) => [c.id, c]));
  const recent = ids.map((id) => byId.get(id)).filter((c): c is { id: string; name: string } => Boolean(c));
  if (recent.length === 0) return null;

  return (
    <section aria-label={title} className="mb-4">
      <h2 className="mb-2 text-xs font-semibold text-muted">{title}</h2>
      <div className="flex flex-wrap gap-2">
        {recent.map((c) => (
          <Link
            key={c.id}
            href={`/clients/${c.id}`}
            className="flex h-9 items-center rounded-full border border-line bg-surface px-3.5 text-sm font-semibold"
          >
            {c.name}
          </Link>
        ))}
      </div>
    </section>
  );
}
