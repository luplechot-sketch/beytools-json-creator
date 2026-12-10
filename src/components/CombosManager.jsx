import React, { useState, useEffect, useMemo, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "react-hot-toast";
import {
  Search,
  Plus,
  Trash2,
  Pencil,
  Loader2,
  X,
  Copy,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import {
  SYSTEMS,
  STAT_FIELDS,
  buildComboName,
  computeComboStats,
} from "@/lib/beyConstants";
import ComboEditor from "@/components/ComboEditor";
import SpacerRows from "@/components/SpacerRows";
import DuplicatesModal from "@/components/DuplicatesModal";
import { useSpacers } from "@/hooks/useSpacers";
import { Image } from "@/components/ui/image";

export default function CombosManager() {
  const [combos, setCombos] = useState([]);
  const [pieces, setPieces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterSystem, setFilterSystem] = useState("");
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState(1);
  const [editorCombo, setEditorCombo] = useState(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [dupesOpen, setDupesOpen] = useState(false);
  const { spacers, addBelow, removeBelow } = useSpacers("bx-spacers-combos");

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [c, p] = await Promise.all([
        base44.entities.Combo.list("-created_date", 10000),
        base44.entities.Piece.list("-created_date", 10000),
      ]);
      setCombos(c);
      setPieces(p);
    } catch (e) {
      toast.error("Failed to load combos");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const pieceMap = useMemo(() => {
    const m = {};
    pieces.forEach((p) => (m[p.id] = p));
    return m;
  }, [pieces]);

  const comboStats = useMemo(() => {
    const m = {};
    combos.forEach((c) => (m[c.id] = computeComboStats(c.parts || [], pieceMap)));
    return m;
  }, [combos, pieceMap]);

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => -d);
    } else {
      setSortKey(key);
      setSortDir(1);
    }
  };

  const visibleRows = useMemo(() => {
    let rows = [...combos];
    if (search.trim()) {
      const q = search.toLowerCase();
      rows = rows.filter((c) => (c.name || "").toLowerCase().includes(q));
    }
    if (filterSystem) rows = rows.filter((c) => c.system === filterSystem);
    if (sortKey) {
      rows.sort((a, b) => {
        let av, bv;
        if (sortKey === "name") {
          av = a.name || "";
          bv = b.name || "";
          return String(av).localeCompare(String(bv)) * sortDir;
        }
        av = comboStats[a.id]?.[sortKey] ?? 0;
        bv = comboStats[b.id]?.[sortKey] ?? 0;
        return (av - bv) * sortDir;
      });
    }
    return rows;
  }, [combos, search, filterSystem, sortKey, sortDir, comboStats]);

  const openNew = () => {
    setEditorCombo(null);
    setEditorOpen(true);
  };

  const openEdit = (combo) => {
    setEditorCombo(combo);
    setEditorOpen(true);
  };

  const deleteCombo = async (id) => {
    try {
      await base44.entities.Combo.delete(id);
      setCombos((prev) => prev.filter((c) => c.id !== id));
    } catch (e) {
      toast.error("Failed to delete combo");
    }
  };

  const handleSaved = (result) => {
    setCombos((prev) => {
      const exists = prev.find((c) => c.id === result.id);
      if (exists) {
        return prev.map((c) => (c.id === result.id ? result : c));
      }
      return [result, ...prev];
    });
  };

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search combos..."
            className="w-56 rounded-lg border py-1.5 pl-8 pr-3 text-sm outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={filterSystem}
          onChange={(e) => setFilterSystem(e.target.value)}
          className="rounded-lg border px-3 py-1.5 text-sm"
        >
          <option value="">All systems</option>
          {SYSTEMS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs text-slate-400">
            {visibleRows.length} combos
          </span>
          <button
            onClick={() => setDupesOpen(true)}
            className="flex items-center gap-1 rounded-lg border border-amber-200 px-3 py-1.5 text-sm font-medium text-amber-700 hover:bg-amber-50"
          >
            <Copy className="h-4 w-4" /> Duplicates
          </button>
          <button
            onClick={openNew}
            className="flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700"
          >
            <Plus className="h-4 w-4" /> New combo
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="relative flex-1 overflow-auto">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        ) : (
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-50">
                <th
                  onClick={() => toggleSort("name")}
                  className="cursor-pointer select-none border-b border-r px-3 py-2 text-left text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  <div className="flex items-center gap-1">
                    Combo
                    {sortKey === "name" &&
                      (sortDir === 1 ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      ))}
                  </div>
                </th>
                <th className="border-b border-r px-3 py-2 text-left text-xs font-semibold text-slate-600">
                  System
                </th>
                <th className="border-b border-r px-3 py-2 text-left text-xs font-semibold text-slate-600">
                  Spin
                </th>
                <th className="border-b border-r px-3 py-2 text-left text-xs font-semibold text-slate-600">
                  Parts
                </th>
                {STAT_FIELDS.map((f) => (
                  <th
                    key={f.key}
                    onClick={() => toggleSort(f.key)}
                    className="cursor-pointer select-none border-b border-r px-3 py-2 text-right text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    <div className="flex items-center justify-end gap-1">
                      {f.label}
                      {sortKey === f.key &&
                        (sortDir === 1 ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        ))}
                    </div>
                  </th>
                ))}
                <th className="border-b border-r px-3 py-2 text-left text-xs font-semibold text-slate-600">
                  Variants
                </th>
                <th className="border-b border-r px-3 py-2 text-left text-xs font-semibold text-slate-600">
                  IMG combos
                </th>
                <th className="sticky right-0 z-20 w-20 border-b border-l bg-slate-50 px-2" />
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((combo) => {
                const parts = combo.parts || [];
                const stats = comboStats[combo.id];
                return (
                  <React.Fragment key={combo.id}>
                  <tr
                    className="group odd:bg-white even:bg-slate-50/40"
                  >
                    <td className="border-b border-r px-3 py-2 font-medium text-slate-800">
                      {combo.name}
                    </td>
                    <td className="border-b border-r px-3 py-2 text-xs text-slate-500">
                      {combo.system}
                    </td>
                    <td className="border-b border-r px-3 py-2 text-xs text-slate-500">
                      {combo.spin_direction || "—"}
                    </td>
                    <td className="border-b border-r px-3 py-2 text-xs text-slate-500">
                      {parts
                        .map((p) => pieceMap[p.piece_id]?.name || "—")
                        .join(" + ")}
                    </td>
                    {STAT_FIELDS.map((f) => (
                      <td
                        key={f.key}
                        className="border-b border-r px-3 py-2 text-right text-xs tabular-nums text-slate-600"
                      >
                        {stats[f.key]}
                      </td>
                    ))}
                    <td className="border-b border-r px-3 py-2">
                      <ComboVariantCell combo={combo} />
                    </td>
                    <td className="border-b border-r px-3 py-2">
                      <ComboImagesCell images={combo.images} />
                    </td>
                    <td className="sticky right-0 z-10 w-20 border-b border-l bg-inherit px-2">
                      <div className="flex items-center justify-end gap-1 opacity-0 transition group-hover:opacity-100">
                        <button
                          onClick={() => addBelow(combo.id)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                          title="Insert blank row below"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => openEdit(combo)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => deleteCombo(combo.id)}
                          className="rounded p-1 text-red-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  <SpacerRows count={spacers[combo.id] || 0} empties={STAT_FIELDS.length + 5} controlSide="right" onRemove={() => removeBelow(combo.id)} />
                  </React.Fragment>
                );
              })}
              {visibleRows.length === 0 && (
                <tr>
                  <td
                    colSpan={STAT_FIELDS.length + 7}
                    className="py-12 text-center text-sm text-slate-400"
                  >
                    No combos yet. Click "New combo" to create one.
                  </td>
                </tr>
              )}
              <tr className="h-16">
                <td colSpan={STAT_FIELDS.length + 7} />
              </tr>
            </tbody>
          </table>
        )}
      </div>

      {editorOpen && (
        <ComboEditor
          combo={editorCombo}
          pieces={pieces}
          onClose={() => setEditorOpen(false)}
          onSaved={handleSaved}
        />
      )}
      {dupesOpen && (
        <DuplicatesModal
          items={combos}
          getKey={(c) => `${c.name || ""}|${c.system || ""}`}
          subFields={[{ key: "system", label: "System" }]}
          onDelete={async (id) => {
            await base44.entities.Combo.delete(id);
            setCombos((prev) => prev.filter((c) => c.id !== id));
          }}
          onClose={() => setDupesOpen(false)}
          entityLabel="combos"
        />
      )}
    </div>
  );
}

function ComboVariantCell({ combo }) {
  const vars = combo.variants || [];
  return (
    <div className="flex items-center gap-1">
      {vars[0]?.image ? (
        <div className="h-6 w-6 shrink-0 overflow-hidden rounded border bg-slate-50">
          <Image src={vars[0].image} alt="" className="h-full w-full object-cover" />
        </div>
      ) : null}
      <span className={vars.length ? "text-xs text-slate-600" : "text-xs text-slate-300"}>
        {vars.length || "—"}
      </span>
    </div>
  );
}

function ComboImagesCell({ images }) {
  const imgs = images || [];
  return (
    <div className="flex items-center gap-1">
      {imgs.slice(0, 3).map((url, i) => (
        <div key={i} className="h-6 w-6 shrink-0 overflow-hidden rounded border bg-slate-50">
          <Image src={url} alt="" className="h-full w-full object-cover" />
        </div>
      ))}
      {imgs.length > 3 && (
        <span className="text-xs text-slate-400">+{imgs.length - 3}</span>
      )}
      {imgs.length === 0 && <span className="text-xs text-slate-300">—</span>}
    </div>
  );
}