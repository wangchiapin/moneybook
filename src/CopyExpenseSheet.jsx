import React, { useState } from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import { INK, PAPER, STAMP, WEEKDAYS, todayISO, monthKeyOf, shiftMonth, monthLabel, dateLabel, parsePriceInput, fmt } from "./lib.js";
import { CatDot, fieldLabel, inputStyle } from "./components.jsx";

const navBtn = { background: "none", border: "none", cursor: "pointer", padding: 6, color: INK };

export default function CopyExpenseSheet({ source, category, expenses, onClose, onSubmit }) {
  const [today] = useState(todayISO);
  const [month, setMonth] = useState(() => monthKeyOf(today));
  const [dates, setDates] = useState([today]);
  const [price, setPrice] = useState(String(source.price ?? ""));
  const [note, setNote] = useState(source.note || "");

  const parsed = parsePriceInput(price);
  const canSubmit = dates.length > 0 && parsed.ok;
  const item = (source.item || "").trim();

  // 這些日期已經有同項目、同金額的紀錄
  const dupDates = new Set(
    expenses
      .filter((e) => (e.item || "").trim() === item && (item || e.category === source.category) && parsed.ok && Number(e.price) === parsed.value)
      .map((e) => e.date)
  );
  const picked = [...dates].sort();
  const dupPicked = picked.filter((d) => dupDates.has(d));

  const [y, m] = month.split("-").map(Number);
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const toggle = (d) => setDates((list) => (list.includes(d) ? list.filter((v) => v !== d) : [...list, d]));

  const submit = () => {
    if (!canSubmit) return;
    // 只複製這幾個欄位；發票號碼等匯入用的標記不帶過去
    onSubmit(picked.map((date) => ({ date, category: source.category, item, price: parsed.value, note: note.trim() })));
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(43,38,32,0.45)", zIndex: 30, display: "flex", alignItems: "flex-end", justifyContent: "center" }} onClick={onClose}>
      <div role="dialog" aria-label="複製這一筆" onClick={(e) => e.stopPropagation()} style={{ background: PAPER, width: "100%", maxWidth: 440, borderRadius: "20px 20px 0 0", padding: "16px 18px 22px", maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <h2 style={{ fontFamily: "'Noto Serif TC', serif", fontSize: 17, fontWeight: 800, margin: 0 }}>複製這一筆</h2>
          <button onClick={onClose} aria-label="關閉" style={{ background: "none", border: "none", cursor: "pointer", color: "#8A8072" }}><X size={20} /></button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 14, fontWeight: 700, marginBottom: 12 }}>
          <CatDot color={category.color} size={9} />
          <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{item || category.name}</span>
          <span style={{ fontSize: 12, fontWeight: 500, color: "#8A8072" }}>{category.name} · 原本 {dateLabel(source.date)}</span>
        </div>

        <label style={fieldLabel}>金額</label>
        <input type="text" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} style={{ ...inputStyle, fontFamily: "'JetBrains Mono', monospace" }} />
        <label style={fieldLabel}>備註（選填）</label>
        <input type="text" value={note} onChange={(e) => setNote(e.target.value)} style={inputStyle} />

        <label style={fieldLabel}>日期（可以多選）</label>
        <div style={{ background: "#fff", border: "1px solid #E0D5BC", borderRadius: 12, padding: "4px 8px 8px", marginBottom: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <button type="button" aria-label="月曆上個月" onClick={() => setMonth((v) => shiftMonth(v, -1))} style={navBtn}><ChevronLeft size={18} /></button>
            <span style={{ fontSize: 13, fontWeight: 700 }}>{monthLabel(month).tw}</span>
            <button type="button" aria-label="月曆下個月" onClick={() => setMonth((v) => shiftMonth(v, 1))} style={navBtn}><ChevronRight size={18} /></button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 3, textAlign: "center" }}>
            {WEEKDAYS.map((w) => <span key={w} style={{ fontSize: 11, color: "#8A8072" }}>{w}</span>)}
            {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const d = `${month}-${String(i + 1).padStart(2, "0")}`;
              const on = dates.includes(d);
              return (
                <button key={d} type="button" data-date={d} aria-pressed={on} onClick={() => toggle(d)}
                  style={{ height: 36, padding: 0, borderRadius: 9, cursor: "pointer", position: "relative", fontSize: 13, fontWeight: on ? 700 : 500, border: d === today ? `1px solid ${STAMP}` : "1px solid transparent", background: on ? STAMP : "transparent", color: on ? "#fff" : INK }}>
                  {i + 1}
                  {dupDates.has(d) && <span data-dup style={{ position: "absolute", bottom: 3, left: "50%", marginLeft: -2.5, width: 5, height: 5, borderRadius: "50%", background: on ? "#fff" : STAMP }} />}
                </button>
              );
            })}
          </div>
        </div>

        {picked.length > 0 && (
          <div style={{ fontSize: 12, color: "#5C5343", marginBottom: 6 }}>已選：{picked.map(dateLabel).join("、")}</div>
        )}
        {dupPicked.length > 0 && (
          <div style={{ fontSize: 12, color: STAMP, marginBottom: 6 }}>提醒：{dupPicked.map(dateLabel).join("、")} 已經有同項目、同金額的紀錄。</div>
        )}
        {!parsed.ok && <div style={{ fontSize: 12, color: STAMP, marginBottom: 6 }}>請輸入金額</div>}

        <button onClick={submit} disabled={!canSubmit}
          style={{ width: "100%", marginTop: 6, padding: "13px 0", borderRadius: 14, border: "none", background: canSubmit ? STAMP : "#D8CBAE", color: "#fff", fontWeight: 700, fontSize: 15, cursor: canSubmit ? "pointer" : "not-allowed" }}>
          {dates.length ? `複製成 ${dates.length} 筆（合計 $${fmt((parsed.ok ? parsed.value : 0) * dates.length)}）` : "請選日期"}
        </button>
      </div>
    </div>
  );
}
