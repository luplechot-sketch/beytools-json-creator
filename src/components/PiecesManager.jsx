import React, { useState, useEffect, useMemo, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "react-hot-toast";
import {
  Search,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Image as ImageIcon,
  Loader2,
  X,
  Copy,
} from "lucide-react";
import {
  SYSTEMS,
  SYSTEM_PIECE_TYPES,
  PIECE_TYPES,
  SPIN_DIRECTIONS,
  spinOptionsFor,
} from "@/lib/beyConstants";
import PieceDetailModal from "@/components/PieceDetailModal";
import SpacerRows from "@/components/SpacerRows";
import DuplicatesModal from "@/components/DuplicatesModal";
import { useSpacers } from "@/hooks/useSpacers";
import { Image } from "@/components/ui/image";

const COLUMNS = [
  { key: "name", label: "Name", type: "text" },
  { key: "system", label: "System", type: "select", options: SYSTEMS },
  {
    key: "piece_type",
    label: "Type",
    type: "select",
    dynamic: true,
  },
  { key: "spin_direction", label: "Spin", type: "select", options: SPIN_DIRECTIONS },
  { key: "weight", label: "Weight", type: "number" },
  { key: "attack", label: "ATK", type: "number" },
  { key: "defense", label: "DEF", type: "number" },
  { key: "stamina", label: "STA", type: "number" },
  { key: "height", label: "Height", type: "number" },
  { key: "burst", label: "Burst", type: "number" },
  { key: "dash", label: "Dash", type: "number" },
  { key: "variants", label: "Variants", type: "display" },
  { key: "images", label: "IMG pieces", type: "display" },
];

const EDITABLE_KEYS = COLUMNS.filter((c) => c.type !== "display").map(
  (c) => c.key
);

export default function PiecesManager() {
  const [pieces, setPieces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState(1);
  const [filterSystem, setFilterSystem] = useState("");
  const [filterType, setFilterType] = useState("");
  const [editing, setEditing] = useState(null); // { rowId, key }
  const [draft, setDraft] = useState("");
  const [selected, setSelected] = useState(null); // { rowIndex, key }
  const [detailPiece, setDetailPiece] = useState(null);
  const [dupesOpen, setDupesOpen] = useState(false);
  const { spacers, addBelow, removeBelow } = useSpacers("bx-spacers-pieces");

  const fetchPieces = useCallback(async () => {
    setLoading(true);
    try {
      const data = await base44.entities.Piece.list("-created_date", 10000);
      setPieces(data);
    } catch (e) {
      toast.error("Failed to load pieces");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPieces();
  }, [fetchPieces]);

  const visibleRows = useMemo(() => {
    let rows = [...pieces];
    if (search.trim()) {
      const q = search.toLowerCase();
      rows = rows.filter((p) =>
        (p.name || "").toLowerCase().includes(q)
      );
    }
    if (filterSystem) rows = rows.filter((p) => p.system === filterSystem);
    if (filterType) rows = rows.filter((p) => p.piece_type === filterType);
    if (sortKey) {
      rows.sort((a, b) => {
        const av = a[sortKey] ?? "";
        const bv = b[sortKey] ?? "";
        if (typeof av === "number" && typeof bv === "number") {
          return (av - bv) * sortDir;
        }
        return String(av).localeCompare(String(bv)) * sortDir;
      });
    }
    return rows;
  }, [pieces, search, filterSystem, filterType, sortKey, sortDir]);

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => -d);
    } else {
      setSortKey(key);
      setSortDir(1);
    }
  };

  const colIndexByKey = useMemo(() => {
    const map = {};
    EDITABLE_KEYS.forEach((k, i) => (map[k] = i));
    return map;
  }, []);

  const saveCell = useCallback(
    async (piece, key, rawValue) => {
      const col = COLUMNS.find((c) => c.key === key);
      const value =
        col?.type === "number"
          ? rawValue === "" || rawValue == null
            ? null
            : Number(rawValue)
          : rawValue;
      // optimistic
      setPieces((prev) =>
        prev.map((p) => (p.id === piece.id ? { ...p, [key]: value } : p))
      );
      try {
        await base44.entities.Piece.update(piece.id, { [key]: value });
      } catch (e) {
        toast.error("Failed to save");
        fetchPieces();
      }
    },
    [fetchPieces]
  );

  const startEdit = (piece, key) => {
    setEditing({ rowId: piece.id, key });
    setDraft(piece[key] ?? (key === "variants" || key === "images" ? [] : ""));
    setSelected({ rowIndex: visibleRows.indexOf(piece), key });
  };

  const commitEdit = () => {
    if (!editing) return;
    const piece = pieces.find((p) => p.id === editing.rowId);
    if (piece) saveCell(piece, editing.key, draft);
    setEditing(null);
  };

  const cancelEdit = () => setEditing(null);

  const addRow = async () => {
    try {
      const created = await base44.entities.Piece.create({
        name: "New Piece",
        system: "BX",
        piece_type: "Blade",
        spin_direction: "Right",
      });
      setPieces((prev) => [created, ...prev]);
      setEditing({ rowId: created.id, key: "name" });
      setDraft("New Piece");
      setSelected({ rowIndex: 0, key: "name" });
    } catch (e) {
      toast.error("Failed to add piece");
    }
  };

  const deleteRow = async (id) => {
    try {
      await base44.entities.Piece.delete(id);
      setPieces((prev) => prev.filter((p) => p.id !== id));
    } catch (e) {
      toast.error("Failed to delete");
    }
  };

  const moveSelection = (dRow, dCol) => {
    if (!selected) {
      setSelected({ rowIndex: 0, key: EDITABLE_KEYS[0] });
      return;
    }
    const ci = colIndexByKey[selected.key] ?? 0;
    const newCi = Math.max(0, Math.min(EDITABLE_KEYS.length - 1, ci + dCol));
    const newRi = Math.max(
      0,
      Math.min(visibleRows.length - 1, selected.rowIndex + dRow)
    );
    setSelected({ rowIndex: newRi, key: EDITABLE_KEYS[newCi] });
  };

  const handleKeyDown = (e) => {
    if (editing) {
      if (e.key === "Enter") {
        e.preventDefault();
        commitEdit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        cancelEdit();
      }
      return;
    }
    const tag = e.target.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveSelection(1, 0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveSelection(-1, 0);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      moveSelection(0, 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      moveSelection(0, -1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const piece = visibleRows[selected?.rowIndex ?? 0];
      if (piece && selected) startEdit(piece, selected.key);
    } else if ((e.ctrlKey || e.metaKey) && e.key === "c" && selected) {
      e.preventDefault();
      const piece = visibleRows[selected.rowIndex];
      if (piece) {
        const val = piece[selected.key] ?? "";
        navigator.clipboard?.writeText(String(val));
      }
    }
  };

  const handlePaste = (e) => {
    if (editing) return;
    const tag = e.target.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (!selected) return;
    const text = e.clipboardData.getData("text");
    if (!text) return;
    e.preventDefault();

    const lines = text.replace(/\r/g, "").split("\n").filter((l, i, arr) => !(i === arr.length - 1 && l === ""));
    const startRow = selected.rowIndex;
    const startCol = colIndexByKey[selected.key] ?? 0;

    lines.forEach((line, rOffset) => {
      const cells = line.split("\t");
      cells.forEach((cellVal, cOffset) => {
        const ri = startRow + rOffset;
        const ci = startCol + cOffset;
        if (ri >= visibleRows.length || ci >= EDITABLE_KEYS.length) return;
        const piece = visibleRows[ri];
        const key = EDITABLE_KEYS[ci];
        saveCell(piece, key, cellVal);
      });
    });
  };

  const renderCell = (piece, col) => {
    const isEditing = editing?.rowId === piece.id && editing?.key === col.key;
    const isSelected =
      selected?.rowIndex === visibleRows.indexOf(piece) && selected?.key === col.key;
    const options =
      col.key === "piece_type"
        ? SYSTEM_PIECE_TYPES[piece.system] || []
        : col.key === "spin_direction"
        ? spinOptionsFor(piece.piece_type)
        : col.options;

    if (col.type === "display") {
      const open = () => setDetailPiece(piece);
      if (col.key === "images") {
        const imgs = piece.images || [];
        return (
          <div
            onClick={open}
            className="flex h-full w-full cursor-pointer items-center gap-1 px-2"
          >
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
      const vars = piece.variants || [];
      return (
        <div
          onClick={open}
          className="flex h-full w-full cursor-pointer items-center gap-1 px-2"
        >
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

    if (isEditing) {
      if (col.type === "select") {
        return (
          <select
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitEdit();
              } else if (e.key === "Escape") cancelEdit();
            }}
            className="h-full w-full bg-white px-2 text-xs outline-none ring-2 ring-blue-500"
          >
            {options.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        );
      }
      return (
        <input
          autoFocus
          type={col.type === "number" ? "number" : "text"}
          step="0.01"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitEdit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitEdit();
            } else if (e.key === "Escape") cancelEdit();
          }}
          className="h-full w-full bg-white px-2 text-xs outline-none ring-2 ring-blue-500"
        />
      );
    }

    return (
      <div
        onDoubleClick={() => startEdit(piece, col.key)}
        className={`flex h-full w-full items-center px-2 text-xs ${
          isSelected ? "ring-2 ring-inset ring-blue-400" : ""
        } ${col.type === "number" ? "justify-end tabular-nums" : ""}`}
      >
        {piece[col.key] ?? ""}
      </div>
    );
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
            placeholder="Search by name..."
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
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="rounded-lg border px-3 py-1.5 text-sm"
        >
          <option value="">All types</option>
          {PIECE_TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs text-slate-400">
            {visibleRows.length} pieces
          </span>
          <button
            onClick={() => setDupesOpen(true)}
            className="flex items-center gap-1 rounded-lg border border-amber-200 px-3 py-1.5 text-sm font-medium text-amber-700 hover:bg-amber-50"
          >
            <Copy className="h-4 w-4" /> Duplicates
          </button>
          <button
            onClick={addRow}
            className="flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700"
          >
            <Plus className="h-4 w-4" /> Add
          </button>
        </div>
      </div>

      {/* Table */}
      <div
        className="relative flex-1 overflow-auto"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
      >
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        ) : (
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-50">
                <th className="sticky left-0 z-20 w-10 border-b border-r bg-slate-50 px-1" />
                {COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    onClick={col.type === "display" ? undefined : () => toggleSort(col.key)}
                    className={`whitespace-nowrap border-b border-r px-3 py-2 text-left text-xs font-semibold text-slate-600 ${
                      col.type === "display" ? "" : "cursor-pointer hover:bg-slate-100"
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      {col.label}
                      {sortKey === col.key &&
                        (sortDir === 1 ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        ))}
                    </div>
                  </th>
                ))}
                <th className="sticky right-0 z-20 w-20 border-b border-l bg-slate-50 px-2" />
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((piece, ri) => (
                <React.Fragment key={piece.id}>
                <tr className="group odd:bg-white even:bg-slate-50/40">
                  <td className="sticky left-0 z-10 w-10 border-b border-r bg-inherit px-1 text-center">
                    <span className="text-xs text-slate-300 group-hover:hidden">{ri + 1}</span>
                    <button
                      onClick={() => addBelow(piece.id)}
                      className="hidden items-center justify-center text-slate-400 hover:text-slate-700 group-hover:flex"
                      title="Insert blank row below"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </td>
                  {COLUMNS.map((col) => (
                    <td
                      key={col.key}
                      className={`border-b border-r p-0 ${
                        col.type === "number" ? "text-right" : ""
                      }`}
                    >
                      {renderCell(piece, col)}
                    </td>
                  ))}
                  <td className="sticky right-0 z-10 w-20 border-b border-l bg-inherit px-2">
                    <div className="flex items-center justify-end gap-1 opacity-0 transition group-hover:opacity-100">
                      <button
                        onClick={() => setDetailPiece(piece)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
                        title="Details (images & variants)"
                      >
                        <ImageIcon className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => deleteRow(piece.id)}
                        className="rounded p-1 text-red-400 hover:bg-red-50 hover:text-red-600"
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
                <SpacerRows count={spacers[piece.id] || 0} empties={COLUMNS.length} onRemove={() => removeBelow(piece.id)} />
                </React.Fragment>
              ))}
              {visibleRows.length === 0 && (
                <tr>
                  <td
                    colSpan={COLUMNS.length + 2}
                    className="py-12 text-center text-sm text-slate-400"
                  >
                    No pieces found. Click "Add" to create one.
                  </td>
                </tr>
              )}
              <tr className="h-16">
                <td colSpan={COLUMNS.length + 2} />
              </tr>
            </tbody>
          </table>
        )}
      </div>

      {detailPiece && (
        <PieceDetailModal
          piece={detailPiece}
          onClose={() => setDetailPiece(null)}
          onUpdated={(updated) => {
            setPieces((prev) =>
              prev.map((p) => (p.id === updated.id ? updated : p))
            );
            setDetailPiece(null);
          }}
        />
      )}
      {dupesOpen && (
        <DuplicatesModal
          items={pieces}
          getKey={(p) => `${p.name || ""}|${p.system || ""}`}
          subFields={[
            { key: "system", label: "System" },
            { key: "piece_type", label: "Type" },
            { key: "weight", label: "Weight" },
          ]}
          onDelete={async (id) => {
            await base44.entities.Piece.delete(id);
            setPieces((prev) => prev.filter((p) => p.id !== id));
          }}
          onClose={() => setDupesOpen(false)}
          entityLabel="pieces"
        />
      )}
    </div>
  );
}