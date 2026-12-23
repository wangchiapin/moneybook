import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { INK, STAMP, fmt, dateLabel, monthKeyOf } from "./lib.js";
import { CatDot } from "./components.jsx";
import SwipeRow from "./SwipeRow.jsx";

// 跟記帳頁三欄版面同一個斷點：窄於這個寬度時，明細改成蓋在畫面中間。
const WIDE_QUERY = "(min-width: 760px)";

// 某個月、某個分類的支出，日期新的在前（同一天的順序跟「每日支出狀況」一樣）。
export function categoryEntries(expenses, month, categoryId) {
  return expenses
    .filter((e) => e.category === categoryId && monthKeyOf(e.date) === month)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

function useIsWide() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(WIDE_QUERY);
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return wide;
}

// 浮動視窗最高 560px，畫面下方空間不夠時縮短，讓視窗裡自己捲動。
function useFitHeight(anchorRef) {
  const [height, setHeight] = useState(560);
  useEffect(() => {
    const update = () => {
      const top = anchorRef.current ? anchorRef.current.getBoundingClientRect().top : 0;
      setHeight(Math.min(560, Math.max(280, window.innerHeight - Math.max(top, 0) - 16)));
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update);
    };
  }, [anchorRef]);
  return height;
}

export default function CategoryDetail({ category, items, anchorRef, onEdit, onCopy, onClose }) {
  const wide = useIsWide();
  const fitHeight = useFitHeight(anchorRef);
  const total = items.reduce((s, e) => s + Number(e.price || 0), 0);

  const panel = (
    <div
      className="category-detail"
      role="dialog"
      aria-label={`${category.name}明細`}
      onClick={(e) => e.stopPropagation()}
      style={{
        background: "#fff", borderRadius: 16, border: "1px solid #D8CBAE",
        boxShadow: "0 12px 32px rgba(43,38,32,0.22)", display: "flex", flexDirection: "column", boxSizing: "border-box",
        ...(wide
          ? { position: "absolute", top: 0, left: "calc(100% + 10px)", width: 360, maxHeight: fitHeight, zIndex: 25 }
          : { width: "100%", maxWidth: 400, maxHeight: "80vh" }),
      }}
    >
      <div style={{ padding: "12px 14px 10px", borderBottom: "1px solid #E0D5BC" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 14, fontWeight: 700, color: INK, minWidth: 0 }}>
            <CatDot color={category.color} size={9} /> {category.name}明細
          </span>
          <button onClick={onClose} aria-label="關閉明細" style={{ background: "none", border: "none", cursor: "pointer", color: "#8A8072", padding: 4, display: "flex", flexShrink: 0 }}>
            <X size={17} />
          </button>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, fontSize: 12, color: "#8A8072" }}>
          <span>共 {items.length} 筆</span>
          <span style={{ fontFamily: "'JetBrains Mono', monospace" }}>合計 ${fmt(total)}</span>
        </div>
      </div>

      <div className="lg-scroll" style={{ overflowY: "auto", overscrollBehavior: "contain", padding: "0 14px 6px", minHeight: 0 }}>
        {items.length === 0 && (
          <div style={{ textAlign: "center", padding: "28px 0", color: "#A79C89", fontSize: 13 }}>本月沒有紀錄</div>
        )}
        {items.map((it, i) => {
          const zeroPrice = !(Number(it.price) > 0);
          const pending = it.quickNoteOrigin && (!String(it.item || "").trim() || zeroPrice);
          return (
            <SwipeRow key={it.id} onCopy={() => onCopy(it)} style={{ flexShrink: 0, borderBottom: i === items.length - 1 ? "none" : "1px solid #EFE7D4" }}>
            <button
              onClick={() => onEdit(it)}
              style={{
                width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "9px 2px", textAlign: "left",
                background: pending ? "#FBE4E1" : "transparent", border: "none", cursor: "pointer",
              }}
            >
              <span style={{ width: 68, flexShrink: 0, fontSize: 12, color: "#8A8072", fontFamily: "'Noto Serif TC', serif" }}>{dateLabel(it.date)}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: zeroPrice ? 700 : 500, color: zeroPrice ? STAMP : INK, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {it.item || category.name}
                </span>
                {(it.note || pending) && (
                  <span style={{ display: "block", fontSize: 11, color: "#A79C89", overflowWrap: "anywhere" }}>
                    {[it.note, pending ? "待確認" : ""].filter(Boolean).join(" · ")}
                  </span>
                )}
              </span>
              <span style={{ flexShrink: 0, fontFamily: "'JetBrains Mono', monospace", fontSize: 14, fontWeight: 600, color: INK }}>${fmt(it.price)}</span>
            </button>
            </SwipeRow>
          );
        })}
      </div>
    </div>
  );

  if (wide) return panel;
  return (
    <div
      className="category-detail-backdrop"
      onClick={(e) => { e.stopPropagation(); onClose(); }}
      style={{ position: "fixed", inset: 0, background: "rgba(43,38,32,0.45)", zIndex: 25, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
    >
      {panel}
    </div>
  );
}
