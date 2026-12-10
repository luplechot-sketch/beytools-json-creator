import React, { useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "react-hot-toast";
import { X, Plus, Trash2, Upload, Loader2, Save } from "lucide-react";
import { Image } from "@/components/ui/image";
import {
  SYSTEMS,
  COMBO_PART_TYPES,
  STAT_FIELDS,
  SPIN_DIRECTIONS,
  buildComboName,
  computeComboStats,
  isPieceCompatible,
} from "@/lib/beyConstants";

export default function ComboEditor({ combo, pieces, onClose, onSaved }) {
  const [system, setSystem] = useState(combo?.system || "BX");
  const [spin, setSpin] = useState(combo?.spin_direction || "Right");
  const [selectedParts, setSelectedParts] = useState(() => {
    const map = {};
    (combo?.parts || []).forEach((p) => {
      map[p.piece_type] = p.piece_id;
    });
    return map;
  });
  const [variants, setVariants] = useState(combo?.variants || []);
  const [images, setImages] = useState(combo?.images || []);
  const [nameOverride, setNameOverride] = useState(combo?.name || "");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(null);

  const pieceMap = useMemo(() => {
    const m = {};
    pieces.forEach((p) => (m[p.id] = p));
    return m;
  }, [pieces]);

  const partTypes = COMBO_PART_TYPES[system] || [];

  const partsArray = partTypes
    .filter((t) => selectedParts[t])
    .map((t) => ({ piece_type: t, piece_id: selectedParts[t] }));

  const comboName = buildComboName(partsArray, pieceMap);
  const finalName = nameOverride.trim() ? nameOverride.trim() : comboName;
  const stats = computeComboStats(partsArray, pieceMap);

  const handleSystemChange = (newSystem) => {
    setSystem(newSystem);
    // Clear parts not valid for new system
    const newTypes = COMBO_PART_TYPES[newSystem] || [];
    setSelectedParts((prev) => {
      const next = {};
      Object.keys(prev).forEach((t) => {
        if (newTypes.includes(t)) next[t] = prev[t];
      });
      return next;
    });
  };

  const handleUploadImage = async (file) => {
    setUploading("images");
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setImages((prev) => [...prev, file_url]);
    } finally {
      setUploading(null);
    }
  };

  const handleUploadVariantImage = async (file, index) => {
    setUploading(`variant-${index}`);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setVariants((prev) => {
        const next = [...prev];
        next[index] = { ...next[index], image: file_url };
        return next;
      });
    } finally {
      setUploading(null);
    }
  };

  const handleSave = async () => {
    if (!finalName.trim()) {
      toast.error("Select all parts first");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: finalName,
        system,
        spin_direction: spin,
        parts: partsArray,
        variants,
        images,
      };
      let result;
      if (combo?.id) {
        result = await base44.entities.Combo.update(combo.id, payload);
      } else {
        result = await base44.entities.Combo.create(payload);
      }
      onSaved(result);
      onClose();
    } catch (e) {
      toast.error("Failed to save combo");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b px-6 py-4">
          <h2 className="text-lg font-semibold">
            {combo?.id ? "Edit combo" : "New combo"}
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* System selector */}
          <div className="mb-5">
            <label className="mb-1 block text-xs font-medium text-slate-500">
              System
            </label>
            <select
              value={system}
              onChange={(e) => handleSystemChange(e.target.value)}
              className="input-base w-full max-w-xs"
            >
              {SYSTEMS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="mb-5">
            <label className="mb-1 block text-xs font-medium text-slate-500">
              Spin direction
            </label>
            <select
              value={spin}
              onChange={(e) => setSpin(e.target.value)}
              className="input-base w-full max-w-xs"
            >
              {SPIN_DIRECTIONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Part selectors */}
          <div className="mb-5 space-y-3">
            <h3 className="text-sm font-medium text-slate-700">Parts</h3>
            {partTypes.map((partType) => {
              const compatible = pieces.filter((p) =>
                isPieceCompatible(p, system, partType)
              );
              return (
                <div
                  key={partType}
                  className="flex items-center gap-3 rounded-lg border p-3"
                >
                  <span className="w-32 shrink-0 text-sm font-medium text-slate-600">
                    {partType}
                  </span>
                  <select
                    value={selectedParts[partType] || ""}
                    onChange={(e) =>
                      setSelectedParts((prev) => ({
                        ...prev,
                        [partType]: e.target.value,
                      }))
                    }
                    className="input-base flex-1"
                  >
                    <option value="">— Select {partType} —</option>
                    {compatible.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {selectedParts[partType] && pieceMap[selectedParts[partType]] && (
                    <span className="shrink-0 text-xs text-slate-400">
                      {pieceMap[selectedParts[partType]].weight}g
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Name + stats */}
          <div className="mb-5 rounded-lg bg-slate-50 p-4">
            <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Combo name</span>
              {nameOverride.trim() && (
                <button
                  type="button"
                  onClick={() => setNameOverride("")}
                  className="text-slate-400 hover:text-slate-700"
                >
                  Use auto-generated
                </button>
              )}
            </div>
            <input
              value={nameOverride}
              onChange={(e) => setNameOverride(e.target.value)}
              placeholder={comboName || "—"}
              className="input-base mb-1 text-lg font-semibold"
            />
            {!nameOverride.trim() && (
              <div className="text-xs text-slate-400">
                Auto: {comboName || "—"}
              </div>
            )}
            <div className="mt-4 grid grid-cols-7 gap-2">
              {STAT_FIELDS.map((f) => (
                <div key={f.key} className="text-center">
                  <div className="text-xs text-slate-400">{f.label}</div>
                  <div className="text-sm font-semibold tabular-nums">
                    {stats[f.key]}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Images */}
          <section className="mb-5">
            <h3 className="mb-3 text-sm font-medium text-slate-700">
              Combo images
            </h3>
            <div className="flex flex-wrap gap-3">
              {images.map((url, i) => (
                <div
                  key={i}
                  className="group relative h-20 w-20 overflow-hidden rounded-lg border"
                >
                  <Image src={url} alt="" className="h-full w-full object-cover" />
                  <button
                    onClick={() =>
                      setImages((prev) => prev.filter((_, j) => j !== i))
                    }
                    className="absolute right-1 top-1 rounded bg-black/50 p-1 text-white opacity-0 transition group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed text-slate-400 hover:border-slate-400 hover:text-slate-600">
                {uploading === "images" ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    <Upload className="mb-1 h-5 w-5" />
                    <span className="text-xs">Upload</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    e.target.files[0] && handleUploadImage(e.target.files[0])
                  }
                />
              </label>
            </div>
          </section>

          {/* Variants */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-medium text-slate-700">Variants</h3>
              <button
                onClick={() =>
                  setVariants((prev) => [...prev, { name: "", image: "" }])
                }
                className="flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5" /> Add variant
              </button>
            </div>
            <div className="space-y-3">
              {variants.map((v, i) => (
                <div key={i} className="flex items-center gap-3 rounded-lg border p-3">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border bg-slate-50">
                    {v.image ? (
                      <Image src={v.image} alt="" className="h-full w-full object-cover" />
                    ) : null}
                  </div>
                  <input
                    value={v.name || ""}
                    onChange={(e) => {
                      const next = [...variants];
                      next[i] = { ...next[i], name: e.target.value };
                      setVariants(next);
                    }}
                    placeholder="Variant name"
                    className="input-base flex-1"
                  />
                  <label className="cursor-pointer rounded-lg border px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50">
                    {uploading === `variant-${i}` ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : v.image ? (
                      "Change"
                    ) : (
                      "Image"
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        e.target.files[0] &&
                        handleUploadVariantImage(e.target.files[0], i)
                      }
                    />
                  </label>
                  <button
                    onClick={() =>
                      setVariants((prev) => prev.filter((_, j) => j !== i))
                    }
                    className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {variants.length === 0 && (
                <p className="text-sm text-slate-400">No variants yet.</p>
              )}
            </div>
          </section>
        </div>

        <div className="flex justify-end gap-2 border-t px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save combo"}
          </button>
        </div>
      </div>
    </div>
  );
}