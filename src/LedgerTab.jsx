import React, { useEffect, useMemo, useRef, useState } from "react";
import { Trash2, PiggyBank, Pencil, Check, StickyNote, Plus, RefreshCw } from "lucide-react";
import { INK, GOOD, STAMP, SYNCED_INCOME_SOURCE_ID, fmt, dateLabel, monthKeyOf } from "./lib.js";
import { CatDot, Tile, PasswordGate } from "./components.jsx";
import SwipeRow from "./SwipeRow.jsx";
import CategoryDetail, { categoryEntries } from "./CategoryDetail.jsx";

export default function LedgerTab({
  expenses, incomes, categories, catMap, incomeSources, monthStats, viewMonth,
  confirmDeleteId, setConfirmDeleteId, deleteExpense, onEdit, onCopy, editOpen,
  editingIncomeSrc, setEditingIncomeSrc, incomeDraft, setIncomeDraft,
  getIncomeAmount, saveIncome,
  monthlyNotes, addMonthlyNote, updateMonthlyNote, deleteMonthlyNote,
  categoryLockUnlocked, onUnlockCategoryLock,
  pendingBills, onOpenPending, billInboxCount, onOpenInbox,
}) {
  const monthGroups = useMemo(() => {
    const monthExp = expenses.filter((e) => monthKeyOf(e.date) === viewMonth);
    const byDate = {};
    monthExp.forEach((e) => { (byDate[e.date] = byDate[e.date] || []).push(e); });
    const dates = Object.keys(byDate).sort().reverse();
    return dates.map((d) => ({
      date: d,
      items: byDate[d].sort((a, b) => b.id.localeCompare(a.id)),
      subtotal: byDate[d].reduce((s, e) => s + Number(e.price || 0), 0),
    }));
  }, [expenses, viewMonth]);

  // 分類明細浮動視窗：記住目前點開的是哪個分類（null = 沒開）。
  const [openCatId, setOpenCatId] = useState(null);
  const categoryColRef = useRef(null);
  const openCat = categoryLockUnlocked ? categories.find((c) => c.id === openCatId) : null;

  // 點視窗和分類清單以外的地方就收起來；編輯視窗開著時不算，改完回來明細還在。
  useEffect(() => {
    if (openCatId === null || editOpen) return;
    const closeOutside = (e) => {
      if (!categoryColRef.current?.contains(e.target)) setOpenCatId(null);
    };
    document.addEventListener("click", closeOutside, true);
    return () => document.removeEventListener("click", closeOutside, true);
  }, [openCatId, editOpen]);

  const notesForMonth = useMemo(
    () => (monthlyNotes || []).filter((n) => n.month === viewMonth).sort((a, b) => a.createdAt - b.createdAt),
    [monthlyNotes, viewMonth]
  );

  return (
    <div>
      <style>{`
        .ledger-3col { display: flex; flex-direction: column; gap: 14px; }
        .ledger-3col .col-entries { order: 1; }
        .ledger-3col .col-category { order: 2; }
        .ledger-3col .col-income { order: 3; }
        .category-row:hover { background: #F6F1E6 !important; }
        .category-row[aria-expanded="true"] { background: #EDE4CE !important; }
        @media (min-width: 760px) {
          .ledger-3col { display: grid; grid-template-columns: 1fr 1.3fr 1fr; align-items: start; }
          .ledger-3col .col-category { order: 1; }
          .ledger-3col .col-entries { order: 2; }
          .ledger-3col .col-income { order: 3; }
        }
      `}</style>

      {(billInboxCount || 0) > 0 && (
        <button onClick={onOpenInbox}
          style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, textAlign: "left", background: "#fff", border: "1px solid #4A6FA5", borderRadius: 12, padding: "10px 12px", marginBottom: 12, cursor: "pointer" }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: "#4A6FA5" }}>📬 自動收到 {billInboxCount} 份帳單，等你確認</span>
          <span style={{ fontSize: 12, color: "#4A6FA5", whiteSpace: "nowrap" }}>查看 ›</span>
        </button>
      )}

      {(pendingBills || []).length > 0 && (
        <button onClick={onOpenPending}
          style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, textAlign: "left", background: "#fff", border: `1px solid ${STAMP}`, borderRadius: 12, padding: "10px 12px", marginBottom: 12, cursor: "pointer" }}>
          <span style={{ minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 13, fontWeight: 700, color: STAMP }}>待扣款 {pendingBills.length} 筆</span>
            <span style={{ display: "block", fontSize: 12, color: "#8A8072", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {pendingBills.map((b) => `${b.provider} ${fmt(b.amount)} 元${b.noPayNeeded ? "（暫無需繳款）" : ""}`).join("、")}
            </span>
          </span>
          <span style={{ fontSize: 12, color: STAMP, whiteSpace: "nowrap" }}>查看 ›</span>
        </button>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 16 }}>
        <Tile label="支出總計" value={monthStats.total} color={INK} />
        <Tile label="支出總計－卡費" value={monthStats.netExpense} color={INK} />
        <Tile label="收入合計" value={monthStats.incomeTotal} color={monthStats.incomeTotal >= 0 ? GOOD : STAMP} />
      </div>

      <div className="ledger-3col">
        <div className="col-category" ref={categoryColRef} style={{ position: "relative", background: "#fff", borderRadius: 16, padding: 14, border: "1px solid #ECE1C9" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#8A8072", marginBottom: 10, letterSpacing: 1 }}>分類明細</div>
          <PasswordGate
            unlocked={categoryLockUnlocked}
            onUnlock={onUnlockCategoryLock}
            compact
            message="分類明細已鎖定，請輸入密碼查看"
          >
            <div style={{ display: "flex", flexDirection: "column" }}>
              {categories.map((c) => (
                <button key={c.id} type="button" className="category-row" aria-expanded={openCatId === c.id}
                  onClick={() => setOpenCatId((id) => (id === c.id ? null : c.id))}
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, background: "transparent", border: "none", borderRadius: 8, padding: "4px 6px", margin: "0 -6px", cursor: "pointer" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 6, color: "#5C5343" }}>
                    <CatDot color={c.color} /> {c.name}
                  </span>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", color: monthStats.categoryTotals[c.id] ? INK : "#C9BFA9" }}>
                    {fmt(monthStats.categoryTotals[c.id])}
                  </span>
                </button>
              ))}
            </div>
          </PasswordGate>
          {openCat && (
            <CategoryDetail
              category={openCat}
              items={categoryEntries(expenses, viewMonth, openCat.id)}
              anchorRef={categoryColRef}
              onEdit={onEdit}
              onCopy={onCopy}
              onClose={() => setOpenCatId(null)}
            />
          )}
        </div>

        <div className="col-entries lg-scroll" style={{ background: "#fff", borderRadius: 16, padding: 14, border: "1px solid #ECE1C9", maxHeight: 560, overflowY: "auto" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#8A8072", marginBottom: 10, letterSpacing: 1 }}>每日支出狀況</div>
          {monthGroups.length === 0 && (
            <div style={{ textAlign: "center", padding: "36px 0", color: "#A79C89", fontSize: 13 }}>
              本月尚無紀錄，點右下角「＋」開始記帳
            </div>
          )}
          {monthGroups.map((g) => (
            <div key={g.date} style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "0 2px 6px", borderBottom: `1px solid #E0D5BC` }}>
                <span style={{ fontSize: 13, fontWeight: 700, fontFamily: "'Noto Serif TC', serif" }}>{dateLabel(g.date)}</span>
                <span style={{ fontSize: 12, color: "#8A8072", fontFamily: "'JetBrains Mono', monospace" }}>小計 ${fmt(g.subtotal)}</span>
              </div>
              {g.items.map((it) => {
                const cat = catMap[it.category] || { name: it.category || "未分類", color: "#999" };
                const confirming = confirmDeleteId === it.id;
                const zeroPrice = !(Number(it.price) > 0);
                const pending = it.quickNoteOrigin && (!it.category || !String(it.item || "").trim() || !(Number(it.price) > 0));
                return (
                  <SwipeRow key={it.id} onCopy={() => onCopy(it)} style={{ borderBottom: "1px solid #EFE7D4" }}>
                  <div
                    onClick={() => { if (confirming) setConfirmDeleteId(null); else onEdit(it); }}
                    style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 2px", cursor: "pointer", background: pending ? "#FBE4E1" : "transparent", borderRadius: pending ? 8 : 0 }}
                  >
                    <CatDot color={cat.color} size={9} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: zeroPrice ? 700 : 500, color: zeroPrice ? STAMP : undefined, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{it.item || cat.name}</div>
                      <div style={{ fontSize: 11, color: "#A79C89" }}>{cat.name}{it.note ? ` · ${it.note}` : ""}{pending ? " · 待確認" : ""}</div>
                    </div>
                    <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 14, fontWeight: 600 }}>${fmt(it.price)}</span>
                    {confirming ? (
                      <button onClick={(e) => { e.stopPropagation(); deleteExpense(it.id); }}
                        style={{ background: STAMP, color: "#fff", border: "none", borderRadius: 8, padding: "6px 8px", fontSize: 11, display: "flex", alignItems: "center", gap: 3, cursor: "pointer", flexShrink: 0 }}>
                        <Trash2 size={12} /> 確定
                      </button>
                    ) : (
                      <button onClick={(e) => { e.stopPropagation(); setConfirmDeleteId(it.id); }}
                        style={{ background: "none", border: "none", color: "#D8CBAE", cursor: "pointer", padding: 4, flexShrink: 0 }}>
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  </SwipeRow>
                );
              })}
            </div>
          ))}
        </div>

        <div className="col-income" style={{ background: "#fff", borderRadius: 16, padding: 14, border: "1px solid #ECE1C9" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "#8A8072", marginBottom: 10, letterSpacing: 1 }}>
            <PiggyBank size={14} /> 本月收入
          </div>
          {incomeSources.map((source) => {
            const amount = getIncomeAmount(viewMonth, source.id);
            const editing = editingIncomeSrc === source.id;
            const synced = source.id === SYNCED_INCOME_SOURCE_ID;
            return (
              <div key={source.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 0", fontSize: 13, borderBottom: "1px solid #F3ECDA" }}>
                <span style={{ color: "#5C5343", display: "flex", alignItems: "center", gap: 5 }}>
                  {source.name}
                  {synced && <RefreshCw size={10} color="#B8AC91" title="由「實際收入紀錄」自動同步" />}
                </span>
                {synced ? (
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13, color: "#5C5343" }} title="這個欄位由「實際收入紀錄」頁面自動同步，此處僅供查看">
                    ${fmt(amount)}
                  </span>
                ) : editing ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input
                      type="number" autoFocus defaultValue={amount || ""}
                      onChange={(e) => setIncomeDraft(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") saveIncome(viewMonth, source.id, Number(incomeDraft || 0)); }}
                      style={{ width: 80, border: "1px solid #D8CBAE", borderRadius: 8, padding: "4px 6px", fontSize: 13, textAlign: "right", fontFamily: "'JetBrains Mono', monospace" }}
                    />
                    <button onClick={() => saveIncome(viewMonth, source.id, Number(incomeDraft || 0))} style={{ background: GOOD, border: "none", color: "#fff", borderRadius: 6, padding: 5, cursor: "pointer" }}>
                      <Check size={13} />
                    </button>
                  </div>
                ) : (
                  <button onClick={() => { setEditingIncomeSrc(source.id); setIncomeDraft(String(amount || "")); }}
                    style={{ background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, color: INK, fontFamily: "'JetBrains Mono', monospace", fontSize: 13 }}>
                    ${fmt(amount)} <Pencil size={11} color="#B8AC91" />
                  </button>
                )}
              </div>
            );
          })}
          <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 10, fontSize: 13, fontWeight: 700 }}>
            <span>共計</span>
            <span style={{ fontFamily: "'JetBrains Mono', monospace", color: monthStats.incomeTotal >= 0 ? GOOD : STAMP }}>${fmt(monthStats.incomeTotal)}</span>
          </div>
        </div>
      </div>

      <MonthlyNotesCard
        notes={notesForMonth} viewMonth={viewMonth}
        addMonthlyNote={addMonthlyNote} updateMonthlyNote={updateMonthlyNote} deleteMonthlyNote={deleteMonthlyNote}
      />
    </div>
  );
}

function MonthlyNotesCard({ notes, viewMonth, addMonthlyNote, updateMonthlyNote, deleteMonthlyNote }) {
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState("");
  const [confirmId, setConfirmId] = useState(null);

  const submit = () => {
    if (!draft.trim()) return;
    addMonthlyNote(viewMonth, draft);
    setDraft("");
  };

  return (
    <div style={{ background: "#fff", borderRadius: 16, padding: 14, border: "1px solid #ECE1C9", marginTop: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "#8A8072", marginBottom: 10, letterSpacing: 1 }}>
        <StickyNote size={14} /> 本月備註
      </div>

      {notes.length === 0 && (
        <div style={{ fontSize: 12.5, color: "#A79C89", marginBottom: 10 }}>還沒有備註，例如可以記「帳單金額異常，之後查」之類的事。</div>
      )}

      {notes.map((n) => (
        <div key={n.id} style={{ display: "flex", alignItems: "flex-start", gap: 8, padding: "8px 0", borderBottom: "1px solid #F3ECDA" }}>
          {editingId === n.id ? (
            <>
              <input
                type="text" autoFocus value={editDraft} onChange={(e) => setEditDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && editDraft.trim()) { updateMonthlyNote(n.id, editDraft); setEditingId(null); } }}
                style={{ flex: 1, border: "1px solid #D8CBAE", borderRadius: 8, padding: "6px 8px", fontSize: 13 }}
              />
              <button onClick={() => { if (editDraft.trim()) { updateMonthlyNote(n.id, editDraft); setEditingId(null); } }}
                style={{ background: GOOD, border: "none", color: "#fff", borderRadius: 6, padding: 5, cursor: "pointer", flexShrink: 0 }}>
                <Check size={13} />
              </button>
            </>
          ) : (
            <>
              <div style={{ flex: 1, fontSize: 13, color: "#3A342A", lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{n.text}</div>
              <button onClick={() => { setEditingId(n.id); setEditDraft(n.text); }}
                style={{ background: "none", border: "none", color: "#B8AC91", cursor: "pointer", padding: 4, flexShrink: 0 }}>
                <Pencil size={13} />
              </button>
              {confirmId === n.id ? (
                <button onClick={() => { deleteMonthlyNote(n.id); setConfirmId(null); }}
                  style={{ background: STAMP, color: "#fff", border: "none", borderRadius: 6, padding: "4px 6px", fontSize: 11, display: "flex", alignItems: "center", gap: 3, cursor: "pointer", flexShrink: 0 }}>
                  <Trash2 size={12} /> 確定
                </button>
              ) : (
                <button onClick={() => setConfirmId(n.id)}
                  style={{ background: "none", border: "none", color: "#D8CBAE", cursor: "pointer", padding: 4, flexShrink: 0 }}>
                  <Trash2 size={13} />
                </button>
              )}
            </>
          )}
        </div>
      ))}

      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <input
          type="text" placeholder="新增一則備註…" value={draft} onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
          style={{ flex: 1, border: "1px solid #E0D5BC", borderRadius: 10, padding: "8px 10px", fontSize: 13 }}
        />
        <button onClick={submit}
          style={{ background: STAMP, border: "none", color: "#fff", borderRadius: 10, padding: "0 12px", cursor: "pointer", display: "flex", alignItems: "center" }}>
          <Plus size={16} />
        </button>
      </div>
    </div>
  );
}
