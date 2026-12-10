import React, { useState, useMemo } from "react";
import { X, Trash2, Loader2, Copy } from "lucide-react";
import { toast } from "react-hot-toast";

export default function DuplicatesModal({
  items,
  getKey,
  subFields = [],
  onDelete,
  onClose,
  entityLabel = "items",
}) {
  const [selected, setSelected] = useState({});
  const [busy, setBusy] = useState(false);

  const groups = useMemo(() => {
    const m = {};
    items.forEach((it) => {
      const k = getKey(it);
      if (!k) return;
      (m[k] = m[k] || []).push(it);
    });
    return Object.entries(m)
      .filter(([, arr]) => arr.length > 1)
      .sort((a, b) => b[1].length - a[1].length);
  }, [items, getKey]);

  const toggle = (id) =>
    setSelected((s) => ({ ...s, [id]: !s[id] }));

  const keepFirst = (group) => {
    setSelected((s) => {
      const next = { ...s };
      group.slice(1).forEach((it) => (next[it.id] = true));
      return next;
    });
  };

  const count = Object.values(selected).filter(Boolean).length;

  const handleDelete = async () => {
    const ids = Object.entries(selected)
      .filter(([, v]) => v)
      .map(([id]) => id);
    if (!ids.length) return;
    setBusy(true);
    let ok = 0;
    for (const id of ids) {
      try {
        await onDelete(id);
        ok++;
      } catch {}
    }
    setSelected({});
    setBusy(false);
    if (ok) toast.success(`Deleted ${ok} duplicate${ok > 1 ? "s" : ""}`);
    else toast.error("Failed to delete");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Copy className="h-5 w-5 text-amber-600" />
            Check duplicates
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto px-5 py-4">
          {groups.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">
              No duplicates found among {entityLabel}.
            </p>
          ) : (
            <div className="space-y-5">
              {groups.map(([key, arr]) => (
                <div key={key} className="rounded-lg border border-slate-200">
                  <div className="flex items-center justify-between border-b bg-slate-50 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-700">
                        {key}
                      </span>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                        {arr.length} copies
                      </span>
                    </div>
                    <button
                      onClick={() => keepFirst(arr)}
                      className="text-xs font-medium text-blue-600 hover:underline"
                    >
                      Keep first, mark rest
                    </button>
                  </div>
                  {arr.map((it) => (
                    <label
                      key={it.id}
                      className="flex cursor-pointer items-center gap-3 border-b px-3 py-2 last:border-b-0 hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={!!selected[it.id]}
                        onChange={() => toggle(it.id)}
                        className="h-4 w-4 accent-red-600"
                      />
                      <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        <span className="font-medium text-slate-800">
                          {it.name}
                        </span>
                        {subFields.map((f) => (
                          <span key={f.key} className="text-slate-500">
                            <span className="text-slate-400">{f.label}:</span>{" "}
                            {it[f.key] ?? "—"}
                          </span>
                        ))}
                      </div>
                      <span className="text-[10px] text-slate-300">
                        {it.created_date
                          ? new Date(it.created_date).toLocaleDateString()
                          : ""}
                      </span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t px-5 py-4">
          <span className="text-xs text-slate-400">
            {count > 0 ? `${count} marked for deletion` : "Nothing selected"}
          </span>
          <div className="flex justify-end gap-2">
            <button
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Leave as is
            </button>
            <button
              onClick={handleDelete}
              disabled={!count || busy}
              className="flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Delete selected
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}