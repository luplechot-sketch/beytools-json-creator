import { useState, useCallback, useEffect } from "react";

export function useSpacers(storageKey) {
  const [spacers, setSpacers] = useState({});
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setSpacers(JSON.parse(raw));
    } catch {}
  }, [storageKey]);
  const write = (next) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  };
  const addBelow = useCallback(
    (id) => {
      setSpacers((prev) => {
        const next = { ...prev, [id]: (prev[id] || 0) + 1 };
        write(next);
        return next;
      });
    },
    [storageKey]
  );
  const removeBelow = useCallback(
    (id) => {
      setSpacers((prev) => {
        const c = (prev[id] || 0) - 1;
        const next = { ...prev };
        if (c <= 0) delete next[id];
        else next[id] = c;
        write(next);
        return next;
      });
    },
    [storageKey]
  );
  return { spacers, addBelow, removeBelow };
}