import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "react-hot-toast";
import { X, Loader2, FileSpreadsheet } from "lucide-react";
import { SYSTEMS } from "@/lib/beyConstants";

function parseSheetId(url) {
  const m = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return m ? m[1] : null;
}

function parseGid(url) {
  const m = url.match(/[?&#]gid=([0-9]+)/);
  return m ? m[1] : "0";
}

function norm(h) {
  return String(h || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function looksLikeCsv(text) {
  if (!text) return false;
  const trimmed = text.trim();
  if (trimmed.startsWith("<") || /<!DOCTYPE|<html/i.test(trimmed)) return false;
  return trimmed.includes(",") || trimmed.includes("\n");
}

async function fetchCsv(id, gid, sheetName) {
  const urls = [
    `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&gid=${gid}`,
    `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`,
  ];
  if (sheetName) {
    urls.unshift(
      `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}`
    );
  }
  let lastErr = null;
  for (const u of urls) {
    try {
      const res = await fetch(u, { redirect: "follow" });
      const text = await res.text();
      if (res.ok && looksLikeCsv(text)) return text;
      lastErr = !res.ok
        ? `HTTP ${res.status}`
        : "Received a login page instead of data. The sheet is likely not shared publicly.";
    } catch (e) {
      lastErr = "Network/CORS blocked the request.";
    }
  }
  throw new Error(
    lastErr ||
      "Could not read the sheet. Make sure it is shared as 'Anyone with the link → Reader'."
  );
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else {
      if (c === '"') {
        inQuotes = true;
      } else if (c === ",") {
        row.push(field);
        field = "";
      } else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += c;
      }
    }
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ""));
}

const FIELD_ALIASES = {
  name: ["name", "nombre", "piece_name", "piece"],
  system: ["system", "sistema"],
  piece_type: ["piece_type", "type", "tipo", "part_type"],
  spin_direction: ["spin_direction", "spin", "spin_direction"],
  weight: ["weight", "peso"],
  attack: ["attack", "atk", "ataque"],
  defense: ["defense", "def", "defensa"],
  stamina: ["stamina", "sta", "estamina"],
  height: ["height", "altura"],
  burst: ["burst", "burst_resistance"],
  dash: ["dash"],
};

function buildHeaderIndex(headers) {
  const idx = {};
  for (const field in FIELD_ALIASES) {
    for (const alias of FIELD_ALIASES[field]) {
      const found = headers.findIndex((h) => norm(h) === alias);
      if (found >= 0) {
        idx[field] = found;
        break;
      }
    }
  }
  return idx;
}

function num(v) {
  if (v == null) return null;
  const n = parseFloat(String(v).replace(/[^0-9.\-]/g, ""));
  return isNaN(n) ? null : n;
}

export default function ImportFromSheetsModal({ onClose, onImported }) {
  const [link, setLink] = useState("");
  const [sheetName, setSheetName] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const handleImport = async () => {
    setError("");
    const id = parseSheetId(link.trim());
    if (!id) {
      setError("Invalid Google Sheets link. Paste the full URL from the address bar.");
      return;
    }
    const gid = parseGid(link.trim());
    setLoading(true);
    setStatus("Fetching spreadsheet...");
    try {
      const text = await fetchCsv(id, gid, sheetName.trim() || null);
      setStatus("Parsing rows...");

      const rows = parseCSV(text);
      if (rows.length < 2) {
        setError("Sheet is empty or has no data rows.");
        return;
      }
      // First row = headers (titles)
      const headers = rows[0];
      const colIdx = buildHeaderIndex(headers);
      if (colIdx.name == null) {
        setError(
          `No "name" column found in the first row. Detected headers: ${headers.join(", ")}`
        );
        return;
      }
      const dataRows = rows.slice(1);
      const records = [];
      const skipped = [];
      dataRows.forEach((r, i) => {
        const get = (f) => (colIdx[f] != null ? r[colIdx[f]] : undefined);
        const name = String(get("name") || "").trim();
        if (!name) {
          skipped.push(i + 2);
          return;
        }
        records.push({
          name,
          system:
            (colIdx.system != null && SYSTEMS.includes(r[colIdx.system]))
              ? r[colIdx.system]
              : "BX",
          piece_type: colIdx.piece_type != null ? r[colIdx.piece_type] : undefined,
          spin_direction:
            (colIdx.spin_direction != null &&
              String(r[colIdx.spin_direction]).trim() === "Left")
              ? "Left"
              : "Right",
          weight: num(get("weight")),
          attack: num(get("attack")),
          defense: num(get("defense")),
          stamina: num(get("stamina")),
          height: num(get("height")),
          burst: num(get("burst")),
          dash: num(get("dash")),
        });
      });

      if (!records.length) {
        setError("No valid rows with a name were found.");
        return;
      }

      setStatus(`Importing ${records.length} pieces...`);
      const created = await base44.entities.Piece.bulkCreate(records);
      toast.success(`Imported ${created.length} pieces`);
      if (skipped.length) {
        toast(`${skipped.length} rows skipped (no name)`, { icon: "⚠️" });
      }
      onImported?.(created);
      onClose();
    } catch (e) {
      setError(e.message || "Import failed.");
    } finally {
      setLoading(false);
      setStatus("");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
            Import from Google Sheets
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              Google Sheets link
            </label>
            <input
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/.../edit#gid=0"
              className="input-base w-full"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              Sheet name (optional)
            </label>
            <input
              value={sheetName}
              onChange={(e) => setSheetName(e.target.value)}
              placeholder="Sheet1"
              className="input-base w-full max-w-xs"
            />
          </div>
          <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
            The first row must contain the column titles (name, system,
            piece_type, spin_direction, weight, attack, defense, stamina,
            height, burst, dash). The sheet must be shared as{" "}
            <strong>Anyone with the link → Reader</strong>.
          </div>
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t px-5 py-4">
          <span className="text-xs text-slate-400">{status}</span>
          <div className="flex justify-end gap-2">
            <button
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              onClick={handleImport}
              disabled={loading || !link.trim()}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              {loading ? "Importing..." : "Import"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}