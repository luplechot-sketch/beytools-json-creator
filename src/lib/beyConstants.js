export const SYSTEMS = [
  "BX",
  "BX Infinity",
  "UX",
  "UX Infinity",
  "CX",
  "CX Infinity",
];

export const PIECE_TYPES = [
  "Blade",
  "Ratchet",
  "Bit",
  "Bladeratchet",
  "Lock Chip",
  "Main Blade",
  "Assist Blade",
  "Overblade",
  "Metal Blade",
  "Integrated Bit",
];

export const SPIN_DIRECTIONS = ["Left", "Right", "Both"];

// Piece types that can spin in both directions: all Ratchets and Bits,
// including integrated ones (Bladeratchet, Integrated Bit).
const SPIN_BOTH_TYPES = new Set([
  "Ratchet",
  "Bit",
  "Bladeratchet",
  "Integrated Bit",
]);
export function spinOptionsFor(pieceType) {
  return SPIN_BOTH_TYPES.has(pieceType)
    ? ["Left", "Right", "Both"]
    : ["Left", "Right"];
}

// Piece types that can exist within each system.
// UX Infinity only has Bladeratchet (a fused Blade + Ratchet) and Bit.
export const SYSTEM_PIECE_TYPES = {
  BX: ["Blade", "Ratchet", "Bit", "Integrated Bit"],
  "BX Infinity": ["Blade", "Ratchet", "Bit", "Integrated Bit"],
  UX: ["Blade", "Ratchet", "Bit", "Integrated Bit"],
  "UX Infinity": ["Bladeratchet", "Bit"],
  CX: ["Lock Chip", "Main Blade", "Assist Blade", "Ratchet", "Bit", "Integrated Bit"],
  "CX Infinity": [
    "Lock Chip",
    "Overblade",
    "Metal Blade",
    "Assist Blade",
    "Ratchet",
    "Bit",
    "Integrated Bit",
  ],
};

// Required part types to build a combo for each system
export const COMBO_PART_TYPES = {
  BX: ["Blade", "Ratchet", "Bit", "Integrated Bit"],
  "BX Infinity": ["Blade", "Ratchet", "Bit", "Integrated Bit"],
  UX: ["Blade", "Ratchet", "Bit", "Integrated Bit"],
  "UX Infinity": ["Bladeratchet", "Bit"],
  CX: ["Lock Chip", "Main Blade", "Assist Blade", "Ratchet", "Bit", "Integrated Bit"],
  "CX Infinity": [
    "Lock Chip",
    "Overblade",
    "Metal Blade",
    "Assist Blade",
    "Ratchet",
    "Bit",
    "Integrated Bit",
  ],
};

export const STAT_FIELDS = [
  { key: "weight", label: "Weight" },
  { key: "attack", label: "Attack" },
  { key: "defense", label: "Defense" },
  { key: "stamina", label: "Stamina" },
  { key: "height", label: "Height" },
  { key: "burst", label: "Burst" },
  { key: "dash", label: "Dash" },
];

// Display order of part types when generating a combo name.
// Bladeratchet (fused Blade + Ratchet) comes before Bit.
const PART_ORDER = {
  "Lock Chip": 1,
  Blade: 2,
  "Main Blade": 2,
  Overblade: 2,
  "Metal Blade": 3,
  "Assist Blade": 4,
  Bladeratchet: 5,
  Ratchet: 5,
  Bit: 6,
  "Integrated Bit": 6,
};

// Compatibility: which systems a piece of a given type can be used in.
// Bladeratchet is a unique part of the UX Infinity system only.
const COMPATIBLE_SYSTEMS = {
  Blade: ["BX", "BX Infinity", "UX"],
  Ratchet: ["BX", "BX Infinity", "UX", "CX", "CX Infinity"],
  Bit: ["BX", "BX Infinity", "UX", "UX Infinity", "CX", "CX Infinity"],
  Bladeratchet: ["UX Infinity"],
  "Integrated Bit": ["BX", "BX Infinity", "UX", "CX", "CX Infinity"],
  "Lock Chip": ["CX", "CX Infinity"],
  "Main Blade": ["CX", "CX Infinity"],
  "Assist Blade": ["CX", "CX Infinity"],
  Overblade: ["CX", "CX Infinity"],
  "Metal Blade": ["CX", "CX Infinity"],
};

// Extract short name: use abbreviation in parentheses if present
// e.g. "Flat (F)" -> "F", "DranSword" -> "DranSword"
export function getShortName(name) {
  if (!name) return "";
  const match = name.match(/\(([^)]+)\)\s*$/);
  return match ? match[1] : name;
}

export function buildComboName(parts, pieceMap) {
  const ordered = [...parts].sort(
    (a, b) => (PART_ORDER[a.piece_type] ?? 99) - (PART_ORDER[b.piece_type] ?? 99)
  );
  return ordered
    .map((p) => getShortName(pieceMap[p.piece_id]?.name))
    .filter(Boolean)
    .join(" ");
}

export function computeComboStats(parts, pieceMap) {
  const stats = {
    weight: 0,
    attack: 0,
    defense: 0,
    stamina: 0,
    height: 0,
    burst: 0,
    dash: 0,
  };
  for (const p of parts || []) {
    const piece = pieceMap[p.piece_id];
    if (!piece) continue;
    for (const f of STAT_FIELDS) {
      stats[f.key] += Number(piece[f.key] || 0);
    }
  }
  for (const k in stats) {
    stats[k] = Math.round(stats[k] * 100) / 100;
  }
  return stats;
}

export function isPieceCompatible(piece, comboSystem, partType) {
  if (!piece || piece.piece_type !== partType) return false;
  if (piece.system === comboSystem) return true;
  return (COMPATIBLE_SYSTEMS[partType] || []).includes(comboSystem);
}