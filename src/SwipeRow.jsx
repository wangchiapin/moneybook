import React, { useEffect, useRef, useState } from "react";
import { Copy } from "lucide-react";
import { STAMP } from "./lib.js";

const OPEN = 72; // 「複製」按鈕露出的寬度

// 明細列：往右滑（電腦上按住往右拖）露出左邊的「複製」按鈕
export default function SwipeRow({ children, onCopy, background = "#fff", style }) {
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const rootRef = useRef(null);
  const drag = useRef(null);
  const swiped = useRef(false); // 剛剛是滑動，不要當成點一下

  // 點別的地方就收回去
  useEffect(() => {
    if (!x || dragging) return;
    const close = (e) => { if (!rootRef.current?.contains(e.target)) setX(0); };
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [x, dragging]);

  const down = (e) => {
    swiped.current = false;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { px: e.clientX, py: e.clientY, from: x, horizontal: false, x };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    if (e.pointerType === "mouse" && !(e.buttons & 1)) { drag.current = null; return; }
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (!d.horizontal) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) >= Math.abs(dx)) { drag.current = null; return; } // 上下捲動
      d.horizontal = true;
      swiped.current = true;
      setDragging(true);
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    }
    d.x = Math.max(0, Math.min(OPEN, d.from + dx));
    setX(d.x);
  };
  const end = () => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (d?.horizontal) setX(d.x > OPEN / 2 ? OPEN : 0);
  };
  const clickCapture = (e) => {
    if (e.target.closest("[data-swipe-copy]")) return;
    if (swiped.current || x) {
      e.stopPropagation();
      e.preventDefault();
      if (!swiped.current) setX(0); // 已經滑開時點一下只收回，不進修改
      swiped.current = false;
    }
  };

  return (
    <div ref={rootRef} style={{ position: "relative", overflow: "hidden", ...style }} onClickCapture={clickCapture}>
      <button type="button" data-swipe-copy tabIndex={x ? 0 : -1} aria-hidden={!x}
        onClick={(e) => { e.stopPropagation(); setX(0); onCopy(); }}
        style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: OPEN, border: "none", background: STAMP, color: "#fff", fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: 4, cursor: "pointer", visibility: x ? "visible" : "hidden" }}>
        <Copy size={13} /> 複製
      </button>
      <div onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
        style={{ position: "relative", background, transform: `translateX(${x}px)`, transition: dragging ? "none" : "transform .18s", touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}>
        {children}
      </div>
    </div>
  );
}
