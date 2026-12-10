import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, Plus, Trash2, Upload, Loader2 } from "lucide-react";
import { Image } from "@/components/ui/image";
import { Switch } from "@/components/ui/switch";
import { SYSTEM_PIECE_TYPES, SPIN_DIRECTIONS, spinOptionsFor } from "@/lib/beyConstants";

export default function PieceDetailModal({ piece, onClose, onUpdated }) {
  const [form, setForm] = useState(piece);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(null);

  const update = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const handleUploadImage = async (file) => {
    setUploading("images");
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      update({ images: [...(form.images || []), file_url] });
    } finally {
      setUploading(null);
    }
  };

  const handleUploadVariantImage = async (file, index) => {
    setUploading(`variant-${index}`);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const variants = [...(form.variants || [])];
      variants[index] = { ...variants[index], image: file_url };
      update({ variants });
    } finally {
      setUploading(null);
    }
  };

  const addVariant = () => {
    update({ variants: [...(form.variants || []), { name: "", image: "" }] });
  };

  const removeVariant = (index) => {
    update({
      variants: (form.variants || []).filter((_, i) => i !== index),
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await base44.entities.Piece.update(piece.id, {
        name: form.name,
        system: form.system,
        piece_type: form.piece_type,
        spin_direction: form.spin_direction,
        weight: Number(form.weight) || 0,
        attack: Number(form.attack) || 0,
        defense: Number(form.defense) || 0,
        stamina: Number(form.stamina) || 0,
        height: Number(form.height) || 0,
        burst: Number(form.burst) || 0,
        dash: Number(form.dash) || 0,
        gimmick: form.piece_type === "Integrated Bit" ? !!form.gimmick : false,
        variants: form.variants || [],
        images: form.images || [],
      });
      onUpdated(updated);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b px-6 py-4">
          <h2 className="text-lg font-semibold">Edit piece details</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* Images */}
          <section className="mb-6">
            <h3 className="mb-3 text-sm font-medium text-slate-700">Images</h3>
            <div className="flex flex-wrap gap-3">
              {(form.images || []).map((url, i) => (
                <div key={i} className="group relative h-24 w-24 overflow-hidden rounded-lg border">
                  <Image src={url} alt="" className="h-full w-full object-cover" />
                  <button
                    onClick={() =>
                      update({
                        images: form.images.filter((_, j) => j !== i),
                      })
                    }
                    className="absolute right-1 top-1 rounded bg-black/50 p-1 text-white opacity-0 transition group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed text-slate-400 hover:border-slate-400 hover:text-slate-600">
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

          {/* Basic fields */}
          <section className="mb-6 grid grid-cols-2 gap-4">
            <Field label="Name">
              <input
                value={form.name || ""}
                onChange={(e) => update({ name: e.target.value })}
                className="input-base"
              />
            </Field>
            <Field label="System">
              <select
                value={form.system}
                onChange={(e) => {
                  const sys = e.target.value;
                  const pt = SYSTEM_PIECE_TYPES[sys]?.[0];
                  const patch = { system: sys, piece_type: pt };
                  if (pt && !spinOptionsFor(pt).includes(form.spin_direction)) {
                    patch.spin_direction = "Right";
                  }
                  update(patch);
                }}
                className="input-base"
              >
                {Object.keys(SYSTEM_PIECE_TYPES).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Piece type">
              <select
                value={form.piece_type}
                onChange={(e) => {
                  const t = e.target.value;
                  const patch = { piece_type: t };
                  if (!spinOptionsFor(t).includes(form.spin_direction)) {
                    patch.spin_direction = "Right";
                  }
                  update(patch);
                }}
                className="input-base"
              >
                {(SYSTEM_PIECE_TYPES[form.system] || []).map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Spin direction">
              <select
                value={form.spin_direction || ""}
                onChange={(e) => update({ spin_direction: e.target.value })}
                className="input-base"
              >
                {spinOptionsFor(form.piece_type).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Field>
            {form.piece_type === "Integrated Bit" && (
              <Field label="Gimmick">
                <div className="flex h-[38px] items-center gap-2">
                  <Switch
                    checked={!!form.gimmick}
                    onCheckedChange={(v) => update({ gimmick: v })}
                  />
                  <span className="text-sm text-slate-500">
                    {form.gimmick ? "Activated" : "Deactivated"}
                  </span>
                </div>
              </Field>
            )}
          </section>

          {/* Stats */}
          <section className="mb-6 grid grid-cols-4 gap-3">
            {["weight", "attack", "defense", "stamina", "height", "burst", "dash"].map(
              (f) => (
                <Field key={f} label={f.charAt(0).toUpperCase() + f.slice(1)}>
                  <input
                    type="number"
                    step="0.01"
                    value={form[f] ?? ""}
                    onChange={(e) => update({ [f]: e.target.value })}
                    className="input-base"
                  />
                </Field>
              )
            )}
          </section>

          {/* Variants */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-medium text-slate-700">Variants</h3>
              <button
                onClick={addVariant}
                className="flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5" /> Add variant
              </button>
            </div>
            <div className="space-y-3">
              {(form.variants || []).map((v, i) => (
                <div key={i} className="flex items-center gap-3 rounded-lg border p-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border bg-slate-50">
                    {v.image ? (
                      <Image src={v.image} alt="" className="h-full w-full object-cover" />
                    ) : null}
                  </div>
                  <input
                    value={v.name || ""}
                    onChange={(e) => {
                      const variants = [...form.variants];
                      variants[i] = { ...variants[i], name: e.target.value };
                      update({ variants });
                    }}
                    placeholder="Variant name (e.g. Black)"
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
                    onClick={() => removeVariant(i)}
                    className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {(!form.variants || form.variants.length === 0) && (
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
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
      {children}
    </label>
  );
}