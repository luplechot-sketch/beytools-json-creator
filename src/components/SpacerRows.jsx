import React from "react";
import { X } from "lucide-react";

export default function SpacerRows({
  count,
  empties,
  onRemove,
  controlSide = "left",
  bg = "bg-slate-100",
}) {
  if (!count) return null;
  const emptyCells = Array.from({ length: empties }).map((_, j) => (
    <td key={j} className="h-8 border-b border-r" />
  ));
  const removeBtn = (
    <button
      onClick={onRemove}
      className="text-slate-400 hover:text-red-500"
      title="Remove blank row"
    >
      <X className="h-3 w-3" />
    </button>
  );
  return (
    <>
      {Array.from({ length: count }).map((_, i) =>
        controlSide === "left" ? (
          <tr key={"spacer-l-" + i} className={bg}>
            <td className={`sticky left-0 z-10 w-10 border-r ${bg} px-1 text-center`}>
              {removeBtn}
            </td>
            {emptyCells}
            <td className={`sticky right-0 z-10 w-20 border-b border-l ${bg}`} />
          </tr>
        ) : (
          <tr key={"spacer-r-" + i} className={bg}>
            {emptyCells}
            <td className={`sticky right-0 z-10 w-20 border-b border-l ${bg} px-1 text-center`}>
              {removeBtn}
            </td>
          </tr>
        )
      )}
    </>
  );
}