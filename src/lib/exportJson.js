import { base44 } from "@/api/base44Client";
import { computeComboStats, STAT_FIELDS } from "@/lib/beyConstants";

const PIECE_FIELDS = [
  "name",
  "system",
  "piece_type",
  "spin_direction",
  "weight",
  "attack",
  "defense",
  "stamina",
  "height",
  "burst",
  "dash",
  "variants",
  "images",
];

export async function exportDatabase() {
  const [pieces, combos] = await Promise.all([
    base44.entities.Piece.list("-created_date", 10000),
    base44.entities.Combo.list("-created_date", 10000),
  ]);

  const pieceMap = {};
  pieces.forEach((p) => {
    pieceMap[p.id] = p;
  });

  const output = {
    exported_at: new Date().toISOString(),
    pieces: pieces.map((p) => {
      const obj = { id: p.id };
      PIECE_FIELDS.forEach((f) => {
        obj[f] = p[f] ?? (f === "variants" || f === "images" ? [] : null);
      });
      return obj;
    }),
    combos: combos.map((c) => ({
      id: c.id,
      name: c.name,
      system: c.system,
      parts: (c.parts || []).map((pt) => ({
        piece_type: pt.piece_type,
        piece_id: pt.piece_id,
        piece_name: pieceMap[pt.piece_id]?.name || null,
      })),
      stats: computeComboStats(c.parts || [], pieceMap),
      variants: c.variants || [],
      images: c.images || [],
    })),
  };

  const blob = new Blob([JSON.stringify(output, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `beytools-database-${Date.now()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}