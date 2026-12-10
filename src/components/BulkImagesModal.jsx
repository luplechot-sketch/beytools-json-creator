import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, FileJson, FolderOpen, Loader2, CheckCircle2, AlertTriangle, Upload } from "lucide-react";

const IMAGE_EXT = /\.(webp|png|jpe?g|gif|avif)$/i;

const norm = (p) =>
  String(p || "")
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/\/+/g, "/")
    .trim()
    .toLowerCase();

function relOf(file) {
  const parts = (file.webkitRelativePath || file.name).split("/");
  return norm(parts.length > 1 ? parts.slice(1).join("/") : parts[0]);
}

function buildIndex(files, baseFolder) {
  const bf = norm(baseFolder);
  const exact = new Map();
  const byBase = new Map();
  files.forEach((f) => {
    const rel = relOf(f);
    const keys = [rel];
    if (bf && rel.startsWith(bf + "/")) keys.push(rel.slice(bf.length + 1));
    keys.forEach((k) => {
      if (!exact.has(k)) exact.set(k, f);
      const base = k.split("/").pop();
      if (!byBase.has(base)) byBase.set(base, []);
      byBase.get(base).push(f);
    });
  });
  return { exact, byBase };
}

async function runLimited(items, limit, fn) {
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
}

async function buildPlan(json, files) {
  const { exact, byBase } = buildIndex(files, json.base_folder);

  const resolve = (path) => {
    const k = norm(path);
    if (exact.has(k)) return exact.get(k);
    const base = k.split("/").pop();
    const arr = byBase.get(base);
    return arr && arr.length === 1 ? arr[0] : null;
  };

  const records = await base44.entities.Piece.list("-created_date", 10000);
  const byId = new Map(records.map((r) => [r.id, r]));
  const byName = new Map(records.map((r) => [norm(r.name), r]));

  const groups = new Map();
  const missing = [];
  const notFound = [];
  let alreadyCount = 0;

  (json.pieces || []).forEach((entry) => {
    const record =
      byId.get(entry.piece_id) ||
      (entry.piece_name ? byName.get(norm(entry.piece_name)) : null);
    if (!record) {
      notFound.push(entry.piece_name || entry.piece_id || "(sin nombre)");
      return;
    }
    const g = groups.get(record.id) || { record, mains: [], variants: [] };
    if (entry.main_image) g.mains.push(entry.main_image);
    (entry.variants || []).forEach((v) => {
      if (v && v.file) g.variants.push(v);
    });
    groups.set(record.id, g);
  });

  const todo = [];
  let mainCount = 0;
  let variantCount = 0;

  groups.forEach((g) => {
    const tasks = [];
    const hasImages = (g.record.images || []).length > 0;

    g.mains.forEach((path) => {
      const file = resolve(path);
      if (!file) {
        missing.push(path);
      } else if (hasImages) {
        alreadyCount++;
      } else {
        tasks.push({ kind: "main", file, fileName: path });
        mainCount++;
      }
    });

    const existing = new Set((g.record.variants || []).map((v) => norm(v.name)));
    g.variants.forEach((v) => {
      const file = resolve(v.file);
      if (!file) {
        missing.push(v.file);
        return;
      }
      const key = norm(v.name);
      if (existing.has(key)) {
        alreadyCount++;
        return;
      }
      existing.add(key);
      tasks.push({ kind: "variant", file, name: v.name || "", fileName: v.file });
      variantCount++;
    });

    if (tasks.length) todo.push({ record: g.record, tasks });
  });

  return {
    todo,
    missing,
    notFound,
    mainCount,
    variantCount,
    alreadyCount,
    skipped: alreadyCount + notFound.length,
    totalUploads: mainCount + variantCount,
  };
}

export default function BulkImagesModal({ onClose, onImported }) {
  const [jsonFile, setJsonFile] = useState(null);
  const [folderFiles, setFolderFiles] = useState([]);
  const [plan, setPlan] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!jsonFile || folderFiles.length === 0) return;
    let cancelled = false;
    (async () => {
      setAnalyzing(true);
      setError("");
      setPlan(null);
      try {
        const json = JSON.parse(await jsonFile.text());
        const result = await buildPlan(json, folderFiles);
        if (!cancelled) setPlan(result);
      } catch (e) {
        if (!cancelled) setError("No se pudo leer el JSON: " + (e?.message || ""));
      } finally {
        if (!cancelled) setAnalyzing(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [jsonFile, folderFiles]);

  const runImport = async () => {
    setRunning(true);
    setProgress({ done: 0, total: plan.totalUploads });
    const errors = [];
    let uploaded = 0;

    for (const group of plan.todo) {
      const { record, tasks } = group;
      const newImages = [];
      const newVariants = [];

      await runLimited(tasks, 3, async (task) => {
        try {
          const { file_url } = await base44.integrations.Core.UploadPublicFile({
            file: task.file,
          });
          if (task.kind === "main") newImages.push(file_url);
          else newVariants.push({ name: task.name, image: file_url });
          uploaded++;
        } catch (e) {
          errors.push({
            fileName: task.fileName,
            message: e?.message || "falló la subida",
          });
        } finally {
          setProgress((p) => ({ ...p, done: p.done + 1 }));
        }
      });

      if (!newImages.length && !newVariants.length) continue;

      const patch = {};
      if (newImages.length && !(record.images || []).length) {
        patch.images = [...(record.images || []), ...newImages];
      }
      if (newVariants.length) {
        patch.variants = [...(record.variants || []), ...newVariants];
      }

      try {
        await base44.entities.Piece.update(record.id, patch);
      } catch (e) {
        errors.push({
          fileName: record.name,
          message: "no se pudo guardar la pieza",
        });
      }
    }

    setSummary({ uploaded, skipped: plan.skipped, errors });
    setRunning(false);
    onImported?.();
  };

  const reset = () => {
    setJsonFile(null);
    setFolderFiles([]);
    setPlan(null);
    setSummary(null);
    setError("");
  };

  const missingShown = plan?.missing.slice(0, 12) || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Upload className="h-5 w-5 text-slate-600" />
            Bulk import images
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Selectors */}
          <div className="space-y-3">
            <div className="rounded-lg border p-3">
              <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <FileJson className="h-4 w-4" /> JSON de correspondencias
              </label>
              <input
                type="file"
                accept=".json"
                onChange={(e) => {
                  setJsonFile(e.target.files?.[0] || null);
                  setSummary(null);
                }}
                disabled={running}
                className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white"
              />
              {jsonFile && (
                <p className="mt-1 text-xs text-slate-400">{jsonFile.name}</p>
              )}
            </div>

            <div className="rounded-lg border p-3">
              <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <FolderOpen className="h-4 w-4" /> Carpeta de imágenes
              </label>
              <input
                type="file"
                webkitdirectory=""
                directory=""
                multiple
                onChange={(e) => {
                  const all = Array.from(e.target.files || []);
                  setFolderFiles(all.filter((f) => IMAGE_EXT.test(f.name)));
                  setSummary(null);
                }}
                disabled={running}
                className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white"
              />
              {folderFiles.length > 0 && (
                <p className="mt-1 text-xs text-slate-400">
                  {folderFiles.length} imágenes encontradas
                </p>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {analyzing && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Analizando…
            </div>
          )}

          {/* Preview */}
          {plan && !summary && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <Stat label="Piezas a actualizar" value={plan.todo.length} />
                <Stat label="Imágenes principales" value={plan.mainCount} />
                <Stat label="Variantes" value={plan.variantCount} />
              </div>
              <p className="text-xs text-slate-500">
                {plan.skipped} elemento(s) se saltearán por ya existir o no
                encontrarse la pieza.
              </p>

              {plan.missing.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-amber-800">
                    <AlertTriangle className="h-4 w-4" />
                    {plan.missing.length} archivo(s) del JSON no están en la carpeta
                  </p>
                  <ul className="max-h-32 space-y-0.5 overflow-y-auto text-[11px] text-amber-700">
                    {missingShown.map((m, i) => (
                      <li key={i} className="truncate">{m}</li>
                    ))}
                    {plan.missing.length > missingShown.length && (
                      <li className="text-amber-600">
                        y {plan.missing.length - missingShown.length} más…
                      </li>
                    )}
                  </ul>
                </div>
              )}

              {plan.notFound.length > 0 && (
                <p className="text-xs text-slate-500">
                  {plan.notFound.length} pieza(s) del JSON no existen en la base
                  de datos.
                </p>
              )}
            </div>
          )}

          {/* Progress */}
          {running && (
            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-500">
                <span>Subiendo imágenes…</span>
                <span>
                  {progress.done} de {progress.total}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-slate-900 transition-all"
                  style={{
                    width: `${
                      progress.total
                        ? Math.round((progress.done / progress.total) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Summary */}
          {summary && (
            <div className="space-y-2 rounded-lg border bg-slate-50 p-3">
              <p className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Importación finalizada
              </p>
              <p className="text-xs text-slate-600">
                Subidas correctas: <strong>{summary.uploaded}</strong> · Piezas
                salteadas: <strong>{summary.skipped}</strong> · Errores:{" "}
                <strong>{summary.errors.length}</strong>
              </p>
              {summary.errors.length > 0 && (
                <ul className="max-h-32 space-y-0.5 overflow-y-auto text-[11px] text-red-600">
                  {summary.errors.map((e, i) => (
                    <li key={i} className="truncate">
                      {e.fileName}: {e.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t px-5 py-4">
          <button
            onClick={reset}
            disabled={running}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 disabled:opacity-40"
          >
            Elegir otros archivos
          </button>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              disabled={running}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
            >
              {summary ? "Cerrar" : "Cancelar"}
            </button>
            {!summary && (
              <button
                onClick={runImport}
                disabled={!plan || running || plan.totalUploads === 0}
                className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
              >
                {running ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                Confirmar
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg border p-3 text-center">
      <div className="text-xl font-semibold tabular-nums text-slate-900">
        {value}
      </div>
      <div className="text-[11px] leading-tight text-slate-500">{label}</div>
    </div>
  );
}