import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Plus, ChevronLeft, ChevronRight, BarChart3, BookText,
  LineChart as LineChartIcon, Search as SearchIcon, Settings as SettingsIcon, LogOut, Home, X,
} from "lucide-react";
import { auth, db } from "./firebase.js";
import {
  onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, signOut,
} from "firebase/auth";
import { doc, collection, onSnapshot, setDoc, updateDoc, deleteDoc } from "firebase/firestore";
import { monthsCol, flattenMonthDocs, buildOps, writeOps, migrateLegacyExpenses } from "./monthStore.js";

import {
  DEFAULT_CATEGORIES, DEFAULT_INCOME_SOURCES, DEFAULT_APP_NAME, INK, PAPER, PAPER_DEEP, STAMP, GOOD,
  todayISO, monthKeyOf, genId, twYear, monthLabel, shiftMonth, catMapOf, computeMonthStats,
  sha256Hex, DEFAULT_STATS_PASSWORD_HASH_PROMISE,
} from "./lib.js";
import { StampBadge } from "./components.jsx";
import LedgerTab from "./LedgerTab.jsx";
import PendingBillsModal from "./PendingBillsModal.jsx";
import StatsTab from "./StatsTab.jsx";
import ChartsTab from "./ChartsTab.jsx";
import SearchTab from "./SearchTab.jsx";
import AddExpenseSheet from "./AddExpenseSheet.jsx";
import CopyExpenseSheet from "./CopyExpenseSheet.jsx";
import QuickNoteSheet from "./QuickNoteSheet.jsx";
import SettingsModal from "./SettingsModal.jsx";
import { sortInbox } from "./billInbox.js";

const DEFAULT_AI_SETTINGS = { apiKey: "", model: "gemini-flash-latest" };

// ---------- login screen ----------

function LoginScreen() {
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "signin") await signInWithEmailAndPassword(auth, email, password);
      else await createUserWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setError(err.message.replace("Firebase: ", ""));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: PAPER, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Noto Sans TC', sans-serif", padding: 20 }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@700;900&family=Noto+Sans+TC:wght@400;500;700&display=swap');`}</style>
      <form onSubmit={submit} style={{ background: "#fff", borderRadius: 20, padding: 28, width: "100%", maxWidth: 360, border: "1px solid #ECE1C9" }}>
        <h1 style={{ fontFamily: "'Noto Serif TC', serif", fontSize: 22, fontWeight: 900, margin: "0 0 4px", color: INK }}>{DEFAULT_APP_NAME}</h1>
        <p style={{ fontSize: 12, color: "#8A8072", margin: "0 0 20px" }}>{mode === "signin" ? "登入你的帳本" : "建立你的帳本帳號（僅需一次）"}</p>
        <input type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)}
          style={{ width: "100%", boxSizing: "border-box", border: "1px solid #E0D5BC", borderRadius: 12, padding: "11px 12px", fontSize: 14, marginBottom: 10 }} />
        <input type="password" required placeholder="密碼（至少 6 碼）" value={password} onChange={(e) => setPassword(e.target.value)}
          style={{ width: "100%", boxSizing: "border-box", border: "1px solid #E0D5BC", borderRadius: 12, padding: "11px 12px", fontSize: 14, marginBottom: 14 }} />
        {error && <div style={{ color: STAMP, fontSize: 12, marginBottom: 12 }}>{error}</div>}
        <button type="submit" disabled={busy} style={{ width: "100%", padding: "12px 0", borderRadius: 14, border: "none", background: STAMP, color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
          {busy ? "處理中…" : mode === "signin" ? "登入" : "建立帳號"}
        </button>
        <button type="button" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
          style={{ width: "100%", background: "none", border: "none", color: "#8A8072", fontSize: 12, marginTop: 12, cursor: "pointer" }}>
          {mode === "signin" ? "第一次使用？建立帳號" : "已經有帳號？登入"}
        </button>
      </form>
    </div>
  );
}

// ---------- month / year jump picker ----------

function MonthYearPicker({ viewMonth, onSelect, onClose }) {
  const [year, setYear] = useState(Number(viewMonth.split("-")[0]));
  const selectedYear = Number(viewMonth.split("-")[0]);
  const selectedMonth = Number(viewMonth.split("-")[1]);

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(43,38,32,0.45)", zIndex: 45, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: PAPER, borderRadius: 20, padding: "18px 20px 22px", width: "100%", maxWidth: 320, border: "1px solid #ECE1C9" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <h3 style={{ fontFamily: "'Noto Serif TC', serif", fontSize: 16, fontWeight: 800, margin: 0 }}>跳到指定年月</h3>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#8A8072" }}><X size={18} /></button>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 18, marginBottom: 16 }}>
          <button onClick={() => setYear((y) => y - 1)} style={{ background: "none", border: "none", cursor: "pointer", color: INK, padding: 6 }} aria-label="上一年">
            <ChevronLeft size={18} />
          </button>
          <div style={{ textAlign: "center", minWidth: 96 }}>
            <div style={{ fontFamily: "'Noto Serif TC', serif", fontWeight: 700, fontSize: 15 }}>民國 {twYear(year)} 年</div>
            <div style={{ fontSize: 11, color: "#8A8072", fontFamily: "'JetBrains Mono', monospace" }}>{year}</div>
          </div>
          <button onClick={() => setYear((y) => y + 1)} style={{ background: "none", border: "none", cursor: "pointer", color: INK, padding: 6 }} aria-label="下一年">
            <ChevronRight size={18} />
          </button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
            const active = year === selectedYear && m === selectedMonth;
            return (
              <button key={m} onClick={() => onSelect(`${year}-${String(m).padStart(2, "0")}`)}
                style={{
                  border: active ? `2px solid ${STAMP}` : "1px solid #E0D5BC",
                  background: active ? `${STAMP}14` : "#fff", color: active ? STAMP : "#5C5343",
                  borderRadius: 10, padding: "10px 0", fontSize: 13, fontWeight: 600, cursor: "pointer",
                }}>
                {m}月
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------- main app ----------

const TABS = [
  ["ledger", "記帳", BookText],
  ["stats", "統計", BarChart3],
  ["charts", "圖表", LineChartIcon],
  ["search", "搜尋", SearchIcon],
];

export default function App() {
  const [user, setUser] = useState(undefined);
  const [expenses, setExpenses] = useState([]);
  const [incomes, setIncomes] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [incomeSources, setIncomeSources] = useState(DEFAULT_INCOME_SOURCES);
  const [appName, setAppName] = useState(DEFAULT_APP_NAME);
  const [aiSettings, setAiSettings] = useState(DEFAULT_AI_SETTINGS);
  const [invoiceNames, setInvoiceNames] = useState([]);   // 匯入帳單證明：每支電話（發票上遮蔽的號碼）記成什麼項目
  const [utilityReadings, setUtilityReadings] = useState([]);   // 水電使用紀錄（每個表、每一期的度數）
  const [pendingBills, setPendingBills] = useState([]);   // 待扣款：電信帳單（沒有付款證明，等信用卡真的扣了才記帳）
  const [showPending, setShowPending] = useState(false);
  const [billInbox, setBillInbox] = useState([]);   // 📬 收件機器人放進來、等你確認的帳單（billInbox/{uid}/items）
  const [inboxAutoLoad, setInboxAutoLoad] = useState(false);
  const [monthlyNotes, setMonthlyNotes] = useState([]);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [viewMonth, setViewMonth] = useState(monthKeyOf(todayISO()));
  const [tab, setTab] = useState("ledger");
  const [showAdd, setShowAdd] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsSection, setSettingsSection] = useState("categories");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [copyingExpense, setCopyingExpense] = useState(null);
  const [copiedMsg, setCopiedMsg] = useState("");
  const [editingIncomeSrc, setEditingIncomeSrc] = useState(null);
  const [incomeDraft, setIncomeDraft] = useState("");
  const [saveError, setSaveError] = useState(false);
  const [statsPasswordHash, setStatsPasswordHash] = useState(null); // null = use default "0000"
  const [statsUnlocked, setStatsUnlocked] = useState(false);
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [showQuickNote, setShowQuickNote] = useState(false);
  const [quickNoteDraft, setQuickNoteDraft] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [slowLoad, setSlowLoad] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [synced, setSynced] = useState(false);
  const [syncBlockedMsg, setSyncBlockedMsg] = useState(false);
  const [monthsLoaded, setMonthsLoaded] = useState(false);   // 每月支出文件是否已經讀到（離線時讀到快取也算）
  const [monthsSynced, setMonthsSynced] = useState(false);   // 是否已經確認是伺服器上的最新資料
  const [legacyExpenses, setLegacyExpenses] = useState([]);  // 主文件裡還沒搬家的舊支出
  const [migrateState, setMigrateState] = useState("idle");  // idle | running | failed
  const [migrateError, setMigrateError] = useState("");
  const initializedMonth = useRef(false);
  const expensesRef = useRef([]);  // 永遠指向最新的支出清單，連續快速操作時才不會算錯差異
  expensesRef.current = expenses;

  useEffect(() => onAuthStateChanged(auth, (u) => setUser(u)), []);

  // 跨月自動跳轉：App 放在背景過了月底，回來（或午夜）時，
  // 如果原本就在看「當月」，就自動跳到新的當月；刻意在看舊月份則不動。
  const lastCurrentMonth = useRef(monthKeyOf(todayISO()));
  useEffect(() => {
    const check = () => {
      const nowMonth = monthKeyOf(todayISO());
      const prevMonth = lastCurrentMonth.current;
      if (nowMonth === prevMonth) return;
      lastCurrentMonth.current = nowMonth;
      setViewMonth((v) => (v === prevMonth ? nowMonth : v));
    };
    const onVisible = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    const timer = setInterval(check, 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    setLoadError(false);
    const ref = doc(db, "ledgers", user.uid);
    const unsub = onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snap) => {
        // Only treat the data as safe to write on top of once it's confirmed
        // to have come from the server (not a locally-cached copy) — that's
        // the only situation where this device could be holding data that's
        // stale relative to another device/session. A write of our own
        // that's still in flight (hasPendingWrites) does NOT create that
        // risk: the local state already reflects that write, so anything
        // done next is still building on top of it, not overwriting it.
        // Gating on hasPendingWrites too would just make every single
        // add/edit force a wait for a round trip to the server before the
        // next one is allowed, with no actual safety benefit.
        const isSynced = !snap.metadata.fromCache;
        const data = snap.data() || {};
        // 支出已改放在 ledgers/{uid}/months（見 monthStore.js）；主文件裡如果還有 expenses 陣列，是還沒搬家的舊資料
        setLegacyExpenses(Array.isArray(data.expenses) ? data.expenses : []);
        setIncomes(data.incomes || []);
        setCategories(data.categories && data.categories.length ? data.categories : DEFAULT_CATEGORIES);
        setIncomeSources(data.incomeSources && data.incomeSources.length ? data.incomeSources : DEFAULT_INCOME_SOURCES);
        setAppName(data.appName || DEFAULT_APP_NAME);
        setAiSettings(data.ai ? { ...DEFAULT_AI_SETTINGS, ...data.ai } : DEFAULT_AI_SETTINGS);
        setInvoiceNames(Array.isArray(data.invoiceNames) ? data.invoiceNames : []);
        setUtilityReadings(Array.isArray(data.utilityReadings) ? data.utilityReadings : []);
        setPendingBills(Array.isArray(data.pendingBills) ? data.pendingBills : []);
        setMonthlyNotes(data.monthlyNotes || []);
        setStatsPasswordHash(data.statsPasswordHash || null);
        setQuickNoteDraft(data.quickNoteDraft || "");
        setDataLoaded(true);
        setLoadError(false);
        setSynced(isSynced);
      },
      () => { setSaveError(true); setLoadError(true); }
    );
    return unsub;
  }, [user, retryTick]);

  // 📬 自動收到的帳單：Firebase 規則還沒加或讀不到時，就當作沒有（不影響記帳）
  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      collection(db, "billInbox", user.uid, "items"),
      (snap) => setBillInbox(sortInbox(snap.docs.map((d) => ({ id: d.id, ...d.data() })))),
      (e) => { console.warn("讀不到自動收到的帳單：", e && e.message); setBillInbox([]); }
    );
    return unsub;
  }, [user]);
  const removeInboxItems = async (ids) => {
    try { await Promise.all((ids || []).map((id) => deleteDoc(doc(db, "billInbox", user.uid, "items", id)))); }
    catch (e) { console.warn("移除收件匣項目失敗：", e && e.message); }
  };

  // 每月支出文件：監聽整個 months 集合，把每個月的 items 合成一份清單
  useEffect(() => {
    if (!user) return;
    setMonthsLoaded(false);
    setMonthsSynced(false);
    const unsub = onSnapshot(
      monthsCol(db, user.uid),
      { includeMetadataChanges: true },
      (snap) => {
        const list = flattenMonthDocs(snap.docs.map((d) => ({ id: d.id, data: d.data() })));
        setExpenses(list);
        // 一開始就顯示「今天所在的月份」（useState 已設定），不再跳到最後一筆記錄的月份，
        // 否則新月份還沒有記錄時，畫面會停在上個月。
        initializedMonth.current = true;
        setMonthsLoaded(true);
        setMonthsSynced(!snap.metadata.fromCache);
      },
      () => { setSaveError(true); setLoadError(true); }
    );
    return unsub;
  }, [user, retryTick]);

  // 舊資料搬家（只會做一次；也會順便收拾「舊版網頁在別台裝置又寫回來」的零星資料）
  const migratingRef = useRef(false);
  useEffect(() => {
    if (!user || !synced || !monthsSynced || legacyExpenses.length === 0) return;
    if (migratingRef.current || migrateState === "failed" || migrateState === "done") return;
    migratingRef.current = true;
    setMigrateState("running");
    setMigrateError("");
    migrateLegacyExpenses(db, user.uid, legacyExpenses, setDoc, updateDoc, doc(db, "ledgers", user.uid))
      .then(() => { setMigrateState("done"); })
      .catch((e) => {
        console.error("支出搬家失敗", e);
        setMigrateError(String((e && e.message) || e));
        setMigrateState("failed");
      })
      .finally(() => { migratingRef.current = false; });
  }, [user, synced, monthsSynced, legacyExpenses, migrateState]);

  // If loading hangs with no error at all (e.g. a stalled connection that
  // never actually fails), still give the user something actionable instead
  // of an infinite "載入帳本中…" with no way out.
  useEffect(() => {
    if (dataLoaded && monthsLoaded) { setSlowLoad(false); return; }
    const t = setTimeout(() => setSlowLoad(true), 8000);
    return () => clearTimeout(t);
  }, [dataLoaded, monthsLoaded, user, retryTick]);

  const retryLoad = () => {
    setLoadError(false);
    setSlowLoad(false);
    setRetryTick((t) => t + 1);
  };

  useEffect(() => {
    document.title = appName;
  }, [appName]);

  // Central choke point for every write in the app. Refuses to write while
  // we haven't yet confirmed we're looking at the server's latest data, so
  // this device can never merge a stale local copy on top of newer data
  // saved from another device/session.
  const persist = useCallback(async (patch) => {
    if (!user) return;
    if (!synced) {
      setSyncBlockedMsg(true);
      setTimeout(() => setSyncBlockedMsg(false), 1800);
      return;
    }
    try {
      await setDoc(doc(db, "ledgers", user.uid), { ...patch, updatedAt: Date.now() }, { merge: true });
    } catch (e) {
      setSaveError(true);
    }
  }, [user, synced]);

  // 支出的寫入：只寫「有變的那幾筆、那幾格」，不再整份陣列覆蓋，所以離線也可以記帳，
  // 連上網路後 Firestore 會自動補送；也不會蓋掉別台裝置記的其他筆。
  const persistExpenses = useCallback(async (next) => {
    if (!user) return;
    const prev = expensesRef.current;
    const ops = buildOps(prev, next);
    if (!ops.length) return;
    expensesRef.current = next;
    try {
      await writeOps(db, user.uid, ops);
    } catch (e) {
      console.error("支出寫入失敗", e);
      setSaveError(true);
    }
  }, [user]);

  // Used to guard entry points into write flows (opening the add/quick-note
  // sheets, editing an expense, opening Settings) so the user gets an
  // immediate, clear "still syncing" message instead of filling out a form
  // that then silently fails to save.
  // Shared guard: returns true (and shows a brief toast) if a write should
  // be blocked because we haven't confirmed we have the server's latest
  // data yet. Used both to gate entry points (via requireSynced) and inside
  // the write functions themselves, so local state is never optimistically
  // updated only to be silently reverted a moment later.
  const blockIfUnsynced = useCallback(() => {
    if (synced) return false;
    setSyncBlockedMsg(true);
    setTimeout(() => setSyncBlockedMsg(false), 1800);
    return true;
  }, [synced]);

  const requireSynced = useCallback((action) => {
    if (blockIfUnsynced()) return;
    action();
  }, [blockIfUnsynced]);

  const verifyStatsPassword = async (attempt) => {
    const attemptHash = await sha256Hex(attempt);
    const targetHash = statsPasswordHash || (await DEFAULT_STATS_PASSWORD_HASH_PROMISE);
    if (attemptHash === targetHash) {
      setStatsUnlocked(true);
      return true;
    }
    return false;
  };

  const setStatsPasswordPersist = async (newPlainPassword) => {
    if (blockIfUnsynced()) return;
    const hash = await sha256Hex(newPlainPassword);
    setStatsPasswordHash(hash);
    persist({ statsPasswordHash: hash });
  };

  const addExpense = (entry) => {
    const next = [...expensesRef.current, { id: genId(), ...entry }];
    setExpenses(next);
    persistExpenses(next);
    setShowAdd(false);
  };
  const copyExpense = (entries) => {
    const next = [...expensesRef.current, ...entries.map((entry) => ({ id: genId(), ...entry }))];
    setExpenses(next);
    persistExpenses(next);
    setCopyingExpense(null);
    setCopiedMsg(`已複製 ${entries.length} 筆`);
    setTimeout(() => setCopiedMsg(""), 2000);
  };
  const deleteExpense = (id) => {
    const next = expensesRef.current.filter((e) => e.id !== id);
    setExpenses(next);
    persistExpenses(next);
    setConfirmDeleteId(null);
  };
  const updateExpense = (id, patch) => {
    const next = expensesRef.current.map((e) => (e.id === id ? { ...e, ...patch } : e));
    setExpenses(next);
    persistExpenses(next);
    setEditingExpense(null);
  };
  const getIncomeAmount = (month, sourceId) =>
    incomes.find((i) => i.month === month && i.source === sourceId)?.amount || 0;
  const saveIncome = (month, sourceId, amount) => {
    if (blockIfUnsynced()) return;
    const others = incomes.filter((i) => !(i.month === month && i.source === sourceId));
    const next = amount !== 0 ? [...others, { id: genId(), month, source: sourceId, amount }] : others;
    setIncomes(next);
    persist({ incomes: next });
    setEditingIncomeSrc(null);
  };
  const setCategoriesPersist = (next) => {
    if (blockIfUnsynced()) return;
    setCategories(next);
    persist({ categories: next });
  };
  const setIncomeSourcesPersist = (next) => {
    if (blockIfUnsynced()) return;
    setIncomeSources(next);
    persist({ incomeSources: next });
  };
  const setAppNamePersist = (next) => {
    if (blockIfUnsynced()) return;
    const name = (next || "").trim() || DEFAULT_APP_NAME;
    setAppName(name);
    persist({ appName: name });
  };
  const setAiSettingsPersist = (next) => {
    if (blockIfUnsynced()) return;
    setAiSettings(next);
    persist({ ai: next });
  };
  const setInvoiceNamesPersist = (next) => {
    if (blockIfUnsynced()) return;
    setInvoiceNames(next);
    persist({ invoiceNames: next });
  };
  const setUtilityReadingsPersist = (next) => {
    if (blockIfUnsynced()) return;
    setUtilityReadings(next);
    persist({ utilityReadings: next });
  };
  const setPendingBillsPersist = (next) => {
    if (blockIfUnsynced()) return;
    setPendingBills(next);
    persist({ pendingBills: next });
  };
  const setDataPersist = (nextExpenses, nextIncomes) => {
    if (blockIfUnsynced()) return;
    setExpenses(nextExpenses);
    setIncomes(nextIncomes);
    persistExpenses(nextExpenses);
    persist({ incomes: nextIncomes });
  };
  const setQuickNoteDraftPersist = (text) => {
    if (blockIfUnsynced()) return;
    setQuickNoteDraft(text);
    persist({ quickNoteDraft: text });
  };
  const addQuickNoteExpenses = (candidates) => {
    const newExpenses = candidates.map((c) => ({
      id: genId(),
      date: c.date,
      category: c.category,
      item: c.item.trim(),
      price: Number(c.price) || 0,
      note: "",
      quickNoteOrigin: true,
    }));
    const next = [...expensesRef.current, ...newExpenses];
    setExpenses(next);
    persistExpenses(next);
  };

  const addMonthlyNote = (month, text) => {
    if (!text.trim()) return;
    if (blockIfUnsynced()) return;
    const next = [...monthlyNotes, { id: genId(), month, text: text.trim(), createdAt: Date.now() }];
    setMonthlyNotes(next);
    persist({ monthlyNotes: next });
  };
  const updateMonthlyNote = (id, text) => {
    if (blockIfUnsynced()) return;
    const next = monthlyNotes.map((n) => (n.id === id ? { ...n, text: text.trim() } : n));
    setMonthlyNotes(next);
    persist({ monthlyNotes: next });
  };
  const deleteMonthlyNote = (id) => {
    if (blockIfUnsynced()) return;
    const next = monthlyNotes.filter((n) => n.id !== id);
    setMonthlyNotes(next);
    persist({ monthlyNotes: next });
  };

  const switchTab = useCallback((key) => {
    setTab(key);
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  }, []);

  const goHome = useCallback(() => {
    setTab("ledger");
    setViewMonth(monthKeyOf(todayISO()));
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  }, []);

  const catMap = useMemo(() => catMapOf(categories), [categories]);
  const monthStats = useMemo(
    () => computeMonthStats(expenses, incomes, categories, viewMonth, incomeSources),
    [expenses, incomes, categories, incomeSources, viewMonth]
  );

  if (user === undefined) {
    return <div style={{ minHeight: "100vh", background: PAPER, display: "flex", alignItems: "center", justifyContent: "center", color: INK }}>載入中…</div>;
  }
  if (user === null) return <LoginScreen />;
  if (migrateState === "failed") {
    return (
      <div style={{ minHeight: "100vh", background: PAPER, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: INK, padding: 24, textAlign: "center", gap: 14 }}>
        <div style={{ fontSize: 14, lineHeight: 1.7 }}>
          帳本資料升級沒有完成（你的帳都還在，什麼都沒有被刪掉）。<br />
          <span style={{ fontSize: 12, color: "#8A8072" }}>{migrateError}</span>
        </div>
        <button onClick={() => { setMigrateState("idle"); }}
          style={{ padding: "10px 22px", borderRadius: 12, border: "none", background: STAMP, color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
          再試一次
        </button>
      </div>
    );
  }
  if (dataLoaded && monthsLoaded && legacyExpenses.length > 0 && migrateState !== "done") {
    return (
      <div style={{ minHeight: "100vh", background: PAPER, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: INK, padding: 24, textAlign: "center", gap: 14 }}>
        <div style={{ fontSize: 14, lineHeight: 1.7 }}>
          {synced && monthsSynced
            ? "正在升級帳本的存放方式（只需要一次，請不要關閉頁面）…"
            : "帳本的存放方式需要升級，請先連上網路（只需要一次）"}
        </div>
      </div>
    );
  }
  if (!dataLoaded || !monthsLoaded) {
    return (
      <div style={{ minHeight: "100vh", background: PAPER, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: INK, padding: 24, textAlign: "center", gap: 14 }}>
        <div style={{ fontSize: 14, lineHeight: 1.7 }}>
          {loadError ? "載入帳本時發生問題，請確認網路連線" : slowLoad ? "載入時間有點久，可能是網路不穩" : "載入帳本中…"}
        </div>
        {(loadError || slowLoad) && (
          <button onClick={retryLoad}
            style={{ padding: "10px 22px", borderRadius: 12, border: "none", background: STAMP, color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
            重試
          </button>
        )}
      </div>
    );
  }

  const { tw, greg } = monthLabel(viewMonth);

  return (
    <div style={{ minHeight: "100vh", background: PAPER, color: INK, fontFamily: "'Noto Sans TC', sans-serif", paddingBottom: 96 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@500;700;900&family=Noto+Sans+TC:wght@400;500;700&family=JetBrains+Mono:wght@400;500;700&display=swap');
        .lg-scroll::-webkit-scrollbar { height: 6px; width: 6px; }
        .lg-scroll::-webkit-scrollbar-thumb { background: #D8CBAE; border-radius: 4px; }
        button { font-family: inherit; }
        input, select { font-family: inherit; }
        .app-header, .app-content { max-width: 440px; margin: 0 auto; padding: 0 16px; }
        @media (min-width: 760px) {
          .app-content.app-content--wide { max-width: 1120px; }
        }
      `}</style>

      <div className="app-header">
        <div style={{ position: "sticky", top: 0, zIndex: 15, background: PAPER, paddingTop: 20, paddingBottom: 4 }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 8 }}>
            <button onClick={goHome} style={{ background: "none", border: "none", cursor: "pointer", textAlign: "left", padding: 0 }} aria-label="回主頁（當月）">
              <h1 style={{ fontFamily: "'Noto Serif TC', serif", fontSize: 24, fontWeight: 900, margin: 0, letterSpacing: 1, color: INK }}>{appName}</h1>
              <p style={{ fontSize: 12, color: "#8A8072", margin: "2px 0 0" }}>{user.email}</p>
            </button>
            <StampBadge value={monthStats.balance} size={86} />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 14, marginBottom: 10 }}>
            <button onClick={goHome} style={{ background: "none", border: "none", color: "#B8AC91", fontSize: 12, display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
              <Home size={13} /> 回主頁（當月）
            </button>
            <button onClick={() => requireSynced(() => { setSettingsSection("categories"); setShowSettings(true); })} style={{ background: "none", border: "none", color: "#B8AC91", fontSize: 12, display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
              <SettingsIcon size={13} /> 設定
            </button>
            <button onClick={() => signOut(auth)} style={{ background: "none", border: "none", color: "#B8AC91", fontSize: 12, display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
              <LogOut size={13} /> 登出
            </button>
          </div>

          {saveError && (
            <div style={{ background: "#F7E3D9", border: "1px solid #E0B49A", borderRadius: 10, padding: "8px 12px", fontSize: 12, marginBottom: 12 }}>
              雲端同步時發生問題，請確認網路連線或 Firebase 設定。
            </div>
          )}

          {!synced && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, background: "#F3ECDA", borderRadius: 10, padding: "6px 12px", fontSize: 11.5, color: "#8A8072", marginBottom: 12 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: STAMP, flexShrink: 0 }} />
              正在跟雲端核對最新資料；現在記的帳會先存起來，連上網路後自動送出（設定、收入欄位要等核對完才能改）
            </div>
          )}

          {syncBlockedMsg && (
            <div style={{ background: "#F7E3D9", border: "1px solid #E0B49A", borderRadius: 10, padding: "8px 12px", fontSize: 12, marginBottom: 12 }}>
              資料同步中，請稍等一下再試一次
            </div>
          )}

          <div style={{ background: PAPER_DEEP, borderRadius: 16, padding: "10px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
            <button onClick={() => setViewMonth((m) => shiftMonth(m, -1))} style={{ background: "none", border: "none", cursor: "pointer", padding: 6, color: INK }} aria-label="上個月">
              <ChevronLeft size={20} />
            </button>
            <button onClick={() => setShowMonthPicker(true)} style={{ background: "none", border: "none", cursor: "pointer", textAlign: "center", padding: "4px 8px", color: INK }} aria-label="選擇年月">
              <div style={{ fontFamily: "'Noto Serif TC', serif", fontWeight: 700, fontSize: 16 }}>{tw}</div>
              <div style={{ fontSize: 11, color: "#8A8072", fontFamily: "'JetBrains Mono', monospace" }}>{greg}</div>
            </button>
            <button onClick={() => setViewMonth((m) => shiftMonth(m, 1))} style={{ background: "none", border: "none", cursor: "pointer", padding: 6, color: INK }} aria-label="下個月">
              <ChevronRight size={20} />
            </button>
          </div>

          <div style={{ display: "flex", background: PAPER_DEEP, borderRadius: 999, padding: 4, marginBottom: 10, gap: 4 }}>
            {TABS.map(([key, label, Icon]) => (
              <button key={key} onClick={() => switchTab(key)}
                style={{
                  flex: 1, border: "none", cursor: "pointer", padding: "9px 0", borderRadius: 999,
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
                  background: tab === key ? "#FFFFFF" : "transparent",
                  color: tab === key ? STAMP : "#8A8072",
                  fontWeight: tab === key ? 700 : 500, fontSize: 12,
                  boxShadow: tab === key ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                  transition: "all .15s",
                }}>
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={`app-content${(tab === "stats" || tab === "ledger") ? " app-content--wide" : ""}`}>
        {tab === "ledger" && (
          <LedgerTab
            expenses={expenses} incomes={incomes} categories={categories} catMap={catMap} incomeSources={incomeSources}
            monthStats={monthStats} viewMonth={viewMonth}
            confirmDeleteId={confirmDeleteId} setConfirmDeleteId={setConfirmDeleteId} deleteExpense={deleteExpense}
            editingIncomeSrc={editingIncomeSrc} setEditingIncomeSrc={(src) => requireSynced(() => setEditingIncomeSrc(src))}
            incomeDraft={incomeDraft} setIncomeDraft={setIncomeDraft}
            getIncomeAmount={getIncomeAmount} saveIncome={saveIncome}
            onEdit={(entry) => setEditingExpense(entry)}
            onCopy={(entry) => { setConfirmDeleteId(null); setCopyingExpense(entry); }}
            editOpen={!!editingExpense || !!copyingExpense}
            monthlyNotes={monthlyNotes} addMonthlyNote={addMonthlyNote}
            updateMonthlyNote={updateMonthlyNote} deleteMonthlyNote={deleteMonthlyNote}
            categoryLockUnlocked={statsUnlocked} onUnlockCategoryLock={verifyStatsPassword}
            pendingBills={pendingBills} onOpenPending={() => setShowPending(true)}
            billInboxCount={billInbox.length}
            onOpenInbox={() => { setSettingsSection("data"); setInboxAutoLoad(true); setShowSettings(true); }}
          />
        )}
        {tab === "stats" && (
          <StatsTab expenses={expenses} incomes={incomes} categories={categories} incomeSources={incomeSources} viewMonth={viewMonth} setViewMonth={setViewMonth} setTab={switchTab} monthlyNotes={monthlyNotes} unlocked={statsUnlocked} onUnlock={verifyStatsPassword} />
        )}
        {tab === "charts" && (
          <ChartsTab expenses={expenses} incomes={incomes} categories={categories} incomeSources={incomeSources} viewMonth={viewMonth} utilityReadings={utilityReadings} setUtilityReadingsPersist={setUtilityReadingsPersist} />
        )}
        {tab === "search" && (
          <SearchTab expenses={expenses} categories={categories} catMap={catMap} />
        )}
      </div>

      {tab === "ledger" && (
        <button onClick={() => setShowQuickNote(true)} aria-label="隨手記"
          style={{
            position: "fixed", bottom: 92, right: "50%", transform: "translateX(190px)",
            width: 56, height: 56, borderRadius: "50%", background: GOOD, color: "#fff",
            border: "none", boxShadow: "0 6px 16px rgba(63,125,92,0.4)", cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "center", zIndex: 20,
            fontSize: 10.5, fontWeight: 700, lineHeight: 1.3, padding: 0,
          }}>
          隨手記
        </button>
      )}

      {tab === "ledger" && (
        <button onClick={() => setShowAdd(true)} aria-label="新增支出"
          style={{
            position: "fixed", bottom: 24, right: "50%", transform: "translateX(190px)",
            width: 56, height: 56, borderRadius: "50%", background: STAMP, color: "#fff",
            border: "none", boxShadow: "0 6px 16px rgba(163,53,42,0.4)", cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "center", zIndex: 20,
          }}>
          <Plus size={26} />
        </button>
      )}

      {(showAdd || editingExpense) && (
        <AddExpenseSheet
          viewMonth={viewMonth} categories={categories} expenses={expenses} initialEntry={editingExpense} aiSettings={aiSettings}
          onClose={() => { setShowAdd(false); setEditingExpense(null); }}
          onSubmit={(patch, id) => (id ? updateExpense(id, patch) : addExpense(patch))}
        />
      )}
      {copyingExpense && (
        <CopyExpenseSheet
          source={copyingExpense} expenses={expenses}
          category={catMap[copyingExpense.category] || { name: copyingExpense.category || "未分類", color: "#999" }}
          onClose={() => setCopyingExpense(null)} onSubmit={copyExpense}
        />
      )}
      {copiedMsg && (
        <div role="status" style={{ position: "fixed", bottom: 96, left: "50%", transform: "translateX(-50%)", background: INK, color: "#fff", borderRadius: 999, padding: "8px 16px", fontSize: 13, zIndex: 40, whiteSpace: "nowrap" }}>{copiedMsg}</div>
      )}
      {showPending && (
        <PendingBillsModal
          pendingBills={pendingBills} setPendingBillsPersist={setPendingBillsPersist}
          expenses={expenses} incomes={incomes} setDataPersist={setDataPersist}
          categories={categories} invoiceNames={invoiceNames} setInvoiceNamesPersist={setInvoiceNamesPersist}
          onClose={() => setShowPending(false)}
        />
      )}
      {showSettings && (
        <SettingsModal
          appName={appName} setAppNamePersist={setAppNamePersist}
          categories={categories} setCategoriesPersist={setCategoriesPersist}
          incomeSources={incomeSources} setIncomeSourcesPersist={setIncomeSourcesPersist}
          expenses={expenses} incomes={incomes} setDataPersist={setDataPersist}
          aiSettings={aiSettings} setAiSettingsPersist={setAiSettingsPersist}
          invoiceNames={invoiceNames} setInvoiceNamesPersist={setInvoiceNamesPersist}
          utilityReadings={utilityReadings} setUtilityReadingsPersist={setUtilityReadingsPersist}
          onOpenPending={() => { setShowSettings(false); setShowPending(true); }}
          pendingBills={pendingBills} setPendingBillsPersist={setPendingBillsPersist}
          billInbox={billInbox} onInboxRemove={removeInboxItems} autoLoadInbox={inboxAutoLoad}
          setStatsPasswordPersist={setStatsPasswordPersist}
          initialSection={settingsSection}
          onClose={() => { setShowSettings(false); setInboxAutoLoad(false); }}
        />
      )}
      {showQuickNote && (
        <QuickNoteSheet
          categories={categories}
          initialDraft={quickNoteDraft}
          onClose={() => setShowQuickNote(false)}
          onConfirm={addQuickNoteExpenses}
          onSaveDraft={setQuickNoteDraftPersist}
        />
      )}
      {showMonthPicker && (
        <MonthYearPicker
          viewMonth={viewMonth}
          onSelect={(mk) => { setViewMonth(mk); setShowMonthPicker(false); }}
          onClose={() => setShowMonthPicker(false)}
        />
      )}
    </div>
  );
}
