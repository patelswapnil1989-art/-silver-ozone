import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Building2,
  Car,
  CheckCircle2,
  ClipboardList,
  Cloud,
  CloudUpload,
  Download,
  FileText,
  HardDrive,
  Layers,
  LogIn,
  LogOut,
  Moon,
  Plus,
  Send,
  Settings2,
  Sun,
  Zap,
  Check,
  Bell,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  AppState,
  FlatRecord,
  LanguageCode,
  PaymentMode,
  PaymentRecord,
  SCHEMA_LIMITS,
  VehicleRecord,
} from './types';
import {
  allMonths,
  calc,
  currentYm,
  fmt,
  getInstMode,
  getPdy,
  getPen,
  hasAct,
  heldAll,
  loadLocalState,
  mname,
  mshort,
  needRem,
  openWhatsAppReceipt,
  openWhatsAppReminder,
  saveLocalState,
  sigOf,
  snapData,
  splitPay,
  sugPenalty,
  todayStr,
  tot,
} from './lib/maintenance';
import { ensureGujaratiFonts, exportMonthPdf } from './lib/pdf';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  loadCloudWorkspace,
  pushFullWorkspaceToCloud,
  syncAddExpense,
  syncAddFlats,
  syncDeleteExpense,
  syncDeleteFlat,
  syncDeleteReceipt,
  syncDeleteVehicle,
  syncFlatAdvRem,
  syncFlatDetails,
  syncPaymentEntries,
  syncSaveReport,
  syncSocietySettings,
  syncUpsertVehicle,
} from './lib/cloudSync';
import { FlatGrid } from './components/FlatGrid';
import { VehicleDirectory } from './components/VehicleDirectory';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import {
  BackupRestoreModal,
  ExpensesModal,
  FlatDetailsModal,
  ManageFlatsModal,
  MonthlyReportsModal,
  PaymentModal,
} from './components/Modals';

type ActiveTab = 'maintenance' | 'vehicles';

type ActiveModal =
  | { type: 'none' }
  | { type: 'pay'; flatIndex: number }
  | { type: 'details'; flatIndex: number }
  | { type: 'manageFlats' }
  | { type: 'expenses' }
  | { type: 'reports' }
  | { type: 'backup' };

export default function App() {
  const [state, setState] = useState<AppState>(() => loadLocalState());
  const [activeTab, setActiveTab] = useState<ActiveTab>('maintenance');
  const [modal, setModal] = useState<ActiveModal>({ type: 'none' });
  const [toastMsg, setToastMsg] = useState<string>('');
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);

  // Theme state synced cleanly with documentElement.classList ('dark')
  const [dark, setDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('eblock-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  // Firebase Auth & Cloud Sync state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudReady, setCloudReady] = useState(false);
  const [needsCloudInit, setNeedsCloudInit] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const settingsSyncTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(''), 2600);
  }, []);

  // Apply dark class to <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('eblock-theme', dark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [dark]);

  // Persist locally on every state update
  useEffect(() => {
    saveLocalState(state);
  }, [state]);

  // Preload Gujarati fonts if selected
  useEffect(() => {
    if (state.set.lang === 'gu' || state.set.lang === 'both') {
      void ensureGujaratiFonts();
    }
  }, [state.set.lang]);

  // Auto-snapshot past active months once on startup
  useEffect(() => {
    const ym = currentYm();
    let changed = false;
    const nextReps = { ...(state.reps || {}) };
    for (const m of allMonths(state)) {
      if (m < ym && hasAct(state, m) && !nextReps[m]) {
        const d = snapData(state, m);
        nextReps[m] = { amt: d.amt, saved: new Date().toISOString(), sig: sigOf(d) };
        changed = true;
      }
    }
    if (changed) {
      setState((prev) => ({ ...prev, reps: nextReps }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auth listener & Cloud Workspace loader
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setCloudReady(false);
        setNeedsCloudInit(false);
        return;
      }
      setSyncing(true);
      try {
        const res = await loadCloudWorkspace(u.uid);
        if (res.exists && res.state) {
          setState(res.state);
          setCloudReady(true);
          setNeedsCloudInit(false);
          showToast('Synced from Cloud');
        } else {
          setCloudReady(false);
          setNeedsCloudInit(true);
        }
      } catch (err) {
        console.error(err);
        showToast('Could not load cloud data');
      } finally {
        setSyncing(false);
      }
    });
    return () => unsub();
  }, [showToast]);

  // Debounced cloud settings sync (>= 1s to keep Firestore writes lean)
  const scheduleSettingsSync = useCallback(
    (nextState: AppState) => {
      if (!user || !cloudReady) return;
      if (settingsSyncTimerRef.current) window.clearTimeout(settingsSyncTimerRef.current);
      settingsSyncTimerRef.current = window.setTimeout(() => {
        void syncSocietySettings(user.uid, nextState).catch((err) => {
          console.error(err);
        });
      }, 1000);
    },
    [user, cloudReady]
  );

  const handleInitCloud = async () => {
    if (!user) return;
    setSyncing(true);
    try {
      await pushFullWorkspaceToCloud(user.uid, state);
      setCloudReady(true);
      setNeedsCloudInit(false);
      showToast('Workspace synced to Firebase Cloud');
    } catch (err) {
      console.error(err);
      showToast('Cloud sync failed — please retry');
    } finally {
      setSyncing(false);
    }
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      if (err instanceof Error && err.message.includes('popup-closed')) return;
      showToast('Sign-in cancelled or failed');
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    showToast('Signed out (local mode)');
  };

  // Settings updaters
  const updateSetting = <K extends keyof AppState['set']>(
    key: K,
    value: AppState['set'][K]
  ) => {
    setState((prev) => {
      const nextSet = { ...prev.set, [key]: value };
      if (key === 'month' && typeof value === 'string') {
        const rep = prev.reps?.[value];
        if (rep) nextSet.amt = rep.amt;
      }
      const next = { ...prev, set: nextSet };
      scheduleSettingsSync(next);
      return next;
    });
  };

  const toggleInstMode = (target: 'wa' | 'only') => {
    const current = getInstMode(state);
    const nextMode = current === target ? '' : target;
    setState((prev) => {
      const next: AppState = {
        ...prev,
        set: {
          ...prev.set,
          instMode: nextMode,
          inst: nextMode === 'wa',
        },
      };
      scheduleSettingsSync(next);
      return next;
    });
    if (nextMode === 'wa') showToast('Instant Paid + WhatsApp ON');
    else if (nextMode === 'only') showToast('Instant Paid Only (No WA) ON');
    else showToast('Normal mode');
  };

  const handleSelectFloor = (fl: number) => {
    updateSetting('floor', fl);
  };

  // Floor & Flat management
  const handleAddFlats = useCallback(
    (newFlats: FlatRecord[]) => {
      if (newFlats.length === 0) return;
      const existingSet = new Set(state.flats.map((f) => f.no.trim().toLowerCase()));
      const uniqueAdded = newFlats.filter((f) => !existingSet.has(f.no.trim().toLowerCase()));
      if (uniqueAdded.length === 0) {
        showToast('Those flat numbers already exist');
        return;
      }

      const startOrder = state.flats.length;
      const nextFlats = [...state.flats, ...uniqueAdded].sort((a, b) => {
        if ((a.floor || 1) !== (b.floor || 1)) return (a.floor || 1) - (b.floor || 1);
        return a.no.localeCompare(b.no, undefined, { numeric: true, sensitivity: 'base' });
      });

      setState((prev) => ({
        ...prev,
        flats: nextFlats,
      }));

      if (user && cloudReady) {
        void syncAddFlats(user.uid, uniqueAdded, startOrder).catch(console.error);
      }
      showToast(
        `Added ${uniqueAdded.length} flat${uniqueAdded.length === 1 ? '' : 's'}`
      );
    },
    [state.flats, user, cloudReady, showToast]
  );

  const handleDeleteFlat = useCallback(
    (flatIndex: number) => {
      const target = state.flats[flatIndex];
      if (!target) return;

      setState((prev) => ({
        ...prev,
        flats: prev.flats.filter((_, i) => i !== flatIndex),
      }));

      if (user && cloudReady) {
        void syncDeleteFlat(user.uid, target.no).catch(console.error);
      }
      showToast(`Removed flat ${target.no}`);
    },
    [state.flats, user, cloudReady, showToast]
  );

  // Vehicle Directory CRUD
  const handleSaveVehicle = useCallback(
    (vehicle: VehicleRecord) => {
      setState((prev) => {
        const exists = prev.vehicles.some((v) => v.id === vehicle.id);
        const nextVehicles = exists
          ? prev.vehicles.map((v) => (v.id === vehicle.id ? vehicle : v))
          : [vehicle, ...prev.vehicles];
        return { ...prev, vehicles: nextVehicles };
      });
      if (user && cloudReady) {
        void syncUpsertVehicle(user.uid, vehicle).catch(console.error);
      }
      showToast(`Saved ${vehicle.regNo}`);
    },
    [user, cloudReady, showToast]
  );

  const handleDeleteVehicle = useCallback(
    (vehicleId: string) => {
      setState((prev) => ({
        ...prev,
        vehicles: prev.vehicles.filter((v) => v.id !== vehicleId),
      }));
      if (user && cloudReady) {
        void syncDeleteVehicle(user.uid, vehicleId).catch(console.error);
      }
      showToast('Vehicle removed');
    },
    [user, cloudReady, showToast]
  );

  // Record payment (from modal or instant tap)
  const recordPayment = useCallback(
    (
      flatIndex: number,
      payload: {
        amt: number;
        extra: number;
        pen: number;
        mode: PaymentMode;
        date: string;
        remark: string;
        sendWhatsApp: boolean;
      }
    ) => {
      const f = state.flats[flatIndex];
      if (!f) return;
      const m = state.set.month;
      const sp = splitPay(state, f, m, payload.amt);
      const nextRc = state.rc + 1;
      const rcStr = `EB-${m.replace('-', '')}-${String(nextRc).padStart(3, '0')}`;

      const mainPay: PaymentRecord = {
        id: nextRc,
        rc: rcStr,
        month: m,
        amt: sp.main,
        tot: payload.amt,
        al: sp.al,
        extra: payload.extra,
        pen: payload.pen,
        mode: payload.mode,
        date: payload.date,
        remark: payload.remark,
      };

      const advEntries: PaymentRecord[] = sp.al.map((q, k) => ({
        id: `${nextRc}a${k}`,
        rc: rcStr,
        month: q.m,
        amt: q.amt,
        adv: 1,
        extra: 0,
        pen: 0,
        mode: payload.mode,
        date: payload.date,
        remark: '',
      }));

      const nextFlats = state.flats.map((fl, idx) =>
        idx === flatIndex
          ? { ...fl, pays: [...fl.pays, mainPay, ...advEntries] }
          : fl
      );

      let nextState: AppState = {
        ...state,
        rc: nextRc,
        flats: nextFlats,
      };

      // Auto-save snapshot when all flats become paid
      let autoSavedSnap = null as {
        month: string;
        meta: { amt: number; saved: string; sig: string };
      } | null;
      if (
        nextState.flats.length > 0 &&
        tot(nextState, m).np === nextState.flats.length
      ) {
        const d = snapData(nextState, m);
        const meta = { amt: d.amt, saved: new Date().toISOString(), sig: sigOf(d) };
        nextState = {
          ...nextState,
          reps: { ...(nextState.reps || {}), [m]: meta },
        };
        autoSavedSnap = { month: m, meta };
      }

      setState(nextState);

      if (user && cloudReady) {
        void syncPaymentEntries(user.uid, nextRc, f.no, [mainPay, ...advEntries]).catch(
          console.error
        );
        if (autoSavedSnap) {
          void syncSaveReport(user.uid, autoSavedSnap.month, autoSavedSnap.meta).catch(
            console.error
          );
        }
      }

      const updatedFlat = nextState.flats[flatIndex];
      if (payload.sendWhatsApp) {
        showToast(`${f.no} Paid ${fmt(payload.amt)} · Opening WhatsApp…`);
        openWhatsAppReceipt(nextState, updatedFlat, mainPay);
      } else {
        showToast(`${f.no} marked Paid (${fmt(payload.amt)})`);
      }
    },
    [state, user, cloudReady, showToast]
  );

  const handleFlatTap = (flatIndex: number) => {
    const mode = getInstMode(state);
    if (mode === 'wa' || mode === 'only') {
      const f = state.flats[flatIndex];
      if (!f) return;
      const c = calc(state, f, state.set.month);
      if (c.due <= 0) {
        setModal({ type: 'pay', flatIndex });
        return;
      }
      const dt = todayStr();
      const pn = Number(sugPenalty(state, f, state.set.month, dt, c)) || 0;
      recordPayment(flatIndex, {
        amt: c.due,
        extra: 0,
        pen: pn,
        mode: 'Cash',
        date: dt,
        remark: '',
        sendWhatsApp: mode === 'wa',
      });
    } else {
      setModal({ type: 'pay', flatIndex });
    }
  };

  const handleSaveFlatDetails = (
    flatIndex: number,
    updates: Pick<FlatRecord, 'floor' | 'name' | 'ph' | 'type' | 'tn' | 'tp'>
  ) => {
    const updatedFlat: FlatRecord = { ...state.flats[flatIndex], ...updates };
    setState((prev) => {
      const nextFlats = prev.flats
        .map((f, i) => (i === flatIndex ? updatedFlat : f))
        .sort((a, b) => {
          if ((a.floor || 1) !== (b.floor || 1)) return (a.floor || 1) - (b.floor || 1);
          return a.no.localeCompare(b.no, undefined, { numeric: true, sensitivity: 'base' });
        });
      return { ...prev, flats: nextFlats };
    });
    if (user && cloudReady) {
      void syncFlatDetails(user.uid, updatedFlat).catch(console.error);
    }
    showToast('Flat details saved');
  };

  const handleDeleteReceipt = (flatIndex: number, rc: string) => {
    setState((prev) => ({
      ...prev,
      flats: prev.flats.map((f, i) =>
        i === flatIndex ? { ...f, pays: f.pays.filter((p) => p.rc !== rc) } : f
      ),
    }));
    if (user && cloudReady) {
      void syncDeleteReceipt(user.uid, rc).catch(console.error);
    }
    showToast(`Receipt ${rc} deleted`);
  };

  const handleSendAdvReminder = (flatIndex: number, lastMonth: string) => {
    const f = state.flats[flatIndex];
    if (!f) return;
    const updatedFlat = { ...f, advRem: lastMonth };
    const nextState: AppState = {
      ...state,
      flats: state.flats.map((fl, i) => (i === flatIndex ? updatedFlat : fl)),
    };
    setState(nextState);
    if (user && cloudReady) {
      void syncFlatAdvRem(user.uid, f.no, lastMonth).catch(console.error);
    }
    openWhatsAppReminder(nextState, updatedFlat, lastMonth);
  };

  const handleAddExpense = (title: string, amt: number) => {
    const expItem = {
      id: Date.now(),
      month: state.set.month,
      title,
      amt,
    };
    setState((prev) => ({ ...prev, exp: [...prev.exp, expItem] }));
    if (user && cloudReady) {
      void syncAddExpense(user.uid, expItem).catch(console.error);
    }
    showToast('Expense added');
  };

  const handleDeleteExpense = (id: string | number) => {
    setState((prev) => ({ ...prev, exp: prev.exp.filter((e) => e.id !== id) }));
    if (user && cloudReady) {
      void syncDeleteExpense(user.uid, id).catch(console.error);
    }
    showToast('Expense removed');
  };

  const handleSaveSnapshot = (month: string) => {
    const d = snapData(state, month);
    const meta = { amt: d.amt, saved: new Date().toISOString(), sig: sigOf(d) };
    setState((prev) => ({
      ...prev,
      reps: { ...(prev.reps || {}), [month]: meta },
    }));
    if (user && cloudReady) {
      void syncSaveReport(user.uid, month, meta).catch(console.error);
    }
    showToast('Report saved');
  };

  const handleSaveAllSnapshots = () => {
    const nextReps = { ...(state.reps || {}) };
    const savedEntries: [string, { amt: number; saved: string; sig: string }][] = [];
    for (const m of allMonths(state)) {
      if (hasAct(state, m)) {
        const d = snapData(state, m);
        const meta = { amt: d.amt, saved: new Date().toISOString(), sig: sigOf(d) };
        nextReps[m] = meta;
        savedEntries.push([m, meta]);
      }
    }
    setState((prev) => ({ ...prev, reps: nextReps }));
    if (user && cloudReady) {
      savedEntries.forEach(([m, meta]) => {
        void syncSaveReport(user.uid, m, meta).catch(console.error);
      });
    }
    showToast('All active reports saved');
  };

  const handleRestoreState = (restored: AppState) => {
    setState(restored);
    if (user && cloudReady) {
      setSyncing(true);
      void pushFullWorkspaceToCloud(user.uid, restored)
        .then(() => showToast('Restored & synced to Cloud'))
        .catch(console.error)
        .finally(() => setSyncing(false));
    }
  };

  // Derived metrics
  const m = state.set.month;
  const T = useMemo(() => tot(state, m), [state, m]);
  const advanceHeldTotal = useMemo(() => heldAll(state), [state]);
  const instMode = getInstMode(state);

  const pendingReminders = useMemo(
    () =>
      state.flats
        .map((f, idx) => ({ idx, flat: f, last: needRem(f) }))
        .filter((x) => Boolean(x.last)),
    [state.flats]
  );

  const kpiCards = [
    { label: 'Collected', value: fmt(T.paid), accent: 'border-t-emerald-600' },
    { label: 'Pending', value: fmt(T.due), accent: 'border-t-rose-600' },
    { label: 'Advance held', value: fmt(advanceHeldTotal), accent: 'border-t-violet-600' },
    { label: 'Extra fund', value: fmt(T.extra), accent: 'border-t-amber-500' },
    { label: 'Penalty', value: fmt(T.pen), accent: 'border-t-orange-500' },
    { label: 'Expenses', value: fmt(T.exp), accent: 'border-t-slate-500' },
    { label: 'Balance', value: fmt(T.bal), accent: 'border-t-blue-800 dark:border-t-blue-400' },
    {
      label: 'Paid flats',
      value: `${T.np}/${state.flats.length}`,
      accent: 'border-t-sky-500',
    },
  ];

  const settingsForm = (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Maintenance month
          </label>
          <input
            type="month"
            value={state.set.month}
            onChange={(e) => {
              if (e.target.value) updateSetting('month', e.target.value);
            }}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <span className="block text-[10px] text-slate-500 dark:text-slate-400 mt-1">
            Collected 1–10 of next month
          </span>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Monthly amount (₹)
          </label>
          <input
            type="number"
            inputMode="numeric"
            value={state.set.amt}
            onChange={(e) => updateSetting('amt', Math.max(0, Number(e.target.value) || 0))}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Collector name
          </label>
          <input
            type="text"
            maxLength={SCHEMA_LIMITS.COLLECTOR_NAME_MAX}
            value={state.set.col}
            onChange={(e) => updateSetting('col', e.target.value)}
            placeholder="Collecting person"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Society / Block name
          </label>
          <input
            type="text"
            maxLength={SCHEMA_LIMITS.SOCIETY_NAME_MAX}
            value={state.set.society}
            onChange={(e) => updateSetting('society', e.target.value || 'E Block')}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
          WhatsApp group name (optional · for parking notices)
        </label>
        <input
          type="text"
          maxLength={SCHEMA_LIMITS.GROUP_NAME_MAX}
          value={state.set.groupName || ''}
          onChange={(e) => updateSetting('groupName', e.target.value)}
          placeholder="e.g. E Block Residents Group"
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
          Language / ભાષા (WhatsApp + PDF)
        </label>
        <select
          value={state.set.lang || 'en'}
          onChange={(e) => {
            updateSetting('lang', e.target.value as LanguageCode);
            showToast('Language saved');
          }}
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="en">English</option>
          <option value="gu">ગુજરાતી (Gujarati)</option>
          <option value="both">English + ગુજરાતી</option>
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Late penalty (₹)
          </label>
          <input
            type="number"
            inputMode="numeric"
            value={getPen(state)}
            onChange={(e) => updateSetting('pen', Math.max(0, Number(e.target.value) || 0))}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Penalty after day
          </label>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            value={getPdy(state)}
            onChange={(e) =>
              updateSetting(
                'pdy',
                Math.max(1, Math.min(31, Number(e.target.value) || 10))
              )
            }
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh flex flex-col bg-[#f3f6fb] dark:bg-[#0b1322] text-slate-900 dark:text-slate-100">
      {/* Top Bar (Clean 3-zone contract) */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand Title */}
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-blue-900 text-white flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate max-w-[180px] sm:max-w-none">
              {state.set.society} Maintenance
            </span>
          </div>

          {/* Zone 2: Concise single-line navigation links (Desktop) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => setActiveTab('maintenance')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'maintenance'
                  ? 'text-blue-800 dark:text-blue-400 font-semibold'
                  : 'hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Maintenance
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('vehicles')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'vehicles'
                  ? 'text-blue-800 dark:text-blue-400 font-semibold'
                  : 'hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Vehicles ({state.vehicles.length})
            </button>
            <button
              type="button"
              onClick={() => setModal({ type: 'manageFlats' })}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Floors &amp; Flats
            </button>
            <button
              type="button"
              onClick={() => setModal({ type: 'reports' })}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reports
            </button>
            <button
              type="button"
              onClick={() => setModal({ type: 'backup' })}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Backup
            </button>
          </nav>

          {/* Zone 3: Install App + Theme + Primary Account / Cloud Sync Action */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact onInstalled={() => showToast('App installed!')} />
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {authReady && user ? (
              <button
                type="button"
                onClick={handleSignOut}
                title={`Signed in as ${user.email || user.displayName}. Click to sign out.`}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline max-w-[110px] truncate">
                  {user.displayName?.split(' ')[0] || 'Synced'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" />
                <span>Cloud Sync</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-16">
        {/* Cloud Initialization Prompt (Explicit user action — never silent mount seeding) */}
        {needsCloudInit && user && (
          <div className="mb-4 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-blue-950 dark:text-blue-100">
              <span className="font-semibold">Cloud workspace ready for {user.email}.</span>{' '}
              Save your {state.flats.length} flats and {state.vehicles.length} vehicles to
              Firebase to sync across devices.
            </div>
            <button
              type="button"
              disabled={syncing}
              onClick={handleInitCloud}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <CloudUpload className="w-4 h-4" />
              {syncing ? 'Syncing…' : 'Enable Cloud Sync'}
            </button>
          </div>
        )}

        {/* Primary 2-Data-Option Workspace Switcher */}
        <div className="mb-5 grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 max-w-xl">
          <button
            type="button"
            onClick={() => setActiveTab('maintenance')}
            className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'maintenance'
                ? 'bg-blue-900 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ClipboardList className="w-4 h-4 shrink-0" />
            <span className="truncate">Maintenance Register</span>
            <span className="font-num text-[11px] opacity-80">({state.flats.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('vehicles')}
            className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'vehicles'
                ? 'bg-blue-900 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Car className="w-4 h-4 shrink-0" />
            <span className="truncate">Vehicle Directory</span>
            <span className="font-num text-[11px] opacity-80">
              ({state.vehicles.length})
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">
          {/* Primary Column */}
          <section className="lg:col-span-8 space-y-4">
            {activeTab === 'maintenance' ? (
              <>
                {/* Period Headline + Mobile Settings Drawer Toggle */}
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                      {mname(m)} Collection
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Monthly rate{' '}
                      <span className="font-num font-semibold">{fmt(state.set.amt)}</span>
                      {' · '}
                      <span className="font-num font-semibold">
                        {T.np}/{state.flats.length}
                      </span>{' '}
                      flats paid
                      {state.set.col ? ` · Collector: ${state.set.col}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileSettingsOpen((v) => !v)}
                    className="lg:hidden min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Settings2 className="w-4 h-4" />
                    Settings
                    {mobileSettingsOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Collapsible Settings Panel on Mobile */}
                {mobileSettingsOpen && (
                  <div className="lg:hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
                    {settingsForm}
                  </div>
                )}

                {/* 8-KPI Summary Strip */}
                <div className="grid grid-cols-4 gap-2 sm:gap-2.5">
                  {kpiCards.map((k) => (
                    <div
                      key={k.label}
                      className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-[3px] ${k.accent} px-2 py-2.5 sm:px-3 sm:py-3 text-center`}
                    >
                      <div className="text-xs sm:text-sm font-bold font-num text-slate-900 dark:text-slate-100 truncate">
                        {k.value}
                      </div>
                      <div className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {k.label}
                      </div>
                    </div>
                  ))}
                </div>

                {/* All-Paid Celebration Banner */}
                {state.flats.length > 0 && T.np === state.flats.length && (
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      All {state.flats.length} flats paid – share the final report
                    </div>
                    <button
                      type="button"
                      onClick={() => void exportMonthPdf(state, m, true, showToast)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send PDF
                    </button>
                  </div>
                )}

                {/* Advance Completed Reminder Banners */}
                {pendingReminders.map(({ idx, flat, last }) => (
                  <div
                    key={`${flat.no}_${last}`}
                    className="rounded-xl bg-violet-50 dark:bg-violet-950/40 border border-violet-300 dark:border-violet-700 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-violet-900 dark:text-violet-200">
                      <Bell className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                      {flat.no} advance finished ({mshort(last)})
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSendAdvReminder(idx, last)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Send polite reminder
                    </button>
                  </div>
                ))}

                {/* Dual Instant Payment Mode Toggles */}
                {state.flats.length > 0 && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleInstMode('wa')}
                      className={`min-h-[46px] px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 border-b-4 transition-colors cursor-pointer ${
                        instMode === 'wa'
                          ? 'bg-emerald-600 hover:bg-emerald-500 border-b-emerald-800 text-white shadow-sm'
                          : 'bg-slate-800 hover:bg-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 border-b-slate-950 text-white'
                      }`}
                    >
                      <Zap className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        Instant Paid + WA: {instMode === 'wa' ? 'ON' : 'OFF'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleInstMode('only')}
                      className={`min-h-[46px] px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 border-b-4 transition-colors cursor-pointer ${
                        instMode === 'only'
                          ? 'bg-blue-700 hover:bg-blue-600 border-b-blue-950 text-white shadow-sm'
                          : 'bg-slate-800 hover:bg-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 border-b-slate-950 text-white'
                      }`}
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        Instant Paid Only: {instMode === 'only' ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  </div>
                )}

                {/* Dynamic Floor & Flat Register Grid */}
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 sm:p-5">
                  <FlatGrid
                    state={state}
                    totalPaidCount={T.np}
                    onSelectFloor={handleSelectFloor}
                    onFlatTap={handleFlatTap}
                    onFlatDetails={(idx) => setModal({ type: 'details', flatIndex: idx })}
                    onManageFlats={() => setModal({ type: 'manageFlats' })}
                  />
                </div>

                {/* Mobile / Tablet Quick Action Buttons */}
                <div className="lg:hidden space-y-2.5">
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setModal({ type: 'manageFlats' })}
                      className="min-h-[44px] px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Layers className="w-4 h-4" />
                      Floors/Flats
                    </button>
                    <button
                      type="button"
                      onClick={() => setModal({ type: 'expenses' })}
                      className="min-h-[44px] px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Expense
                    </button>
                    <button
                      type="button"
                      onClick={() => void exportMonthPdf(state, m, true, showToast)}
                      className="min-h-[44px] px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      Send PDF
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => void exportMonthPdf(state, m, false, showToast)}
                      className="min-h-[44px] px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      Save PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => setModal({ type: 'reports' })}
                      className="min-h-[44px] px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <FileText className="w-4 h-4" />
                      Reports
                    </button>
                    <button
                      type="button"
                      onClick={() => setModal({ type: 'backup' })}
                      className="min-h-[44px] px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <HardDrive className="w-4 h-4" />
                      Backup
                    </button>
                  </div>
                </div>
              </>
            ) : (
              /* Second Data Option: Vehicle & Parking Directory */
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                      Vehicle &amp; Parking Directory
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      2-Wheelers, 4-Wheelers &amp; custom vehicles · direct Call, WhatsApp &amp;
                      society group parking notices
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileSettingsOpen((v) => !v)}
                    className="lg:hidden min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Settings2 className="w-4 h-4" />
                    Settings
                    {mobileSettingsOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {mobileSettingsOpen && (
                  <div className="lg:hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
                    {settingsForm}
                  </div>
                )}

                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 sm:p-5">
                  <VehicleDirectory
                    state={state}
                    onSaveVehicle={handleSaveVehicle}
                    onDeleteVehicle={handleDeleteVehicle}
                    onManageFlats={() => setModal({ type: 'manageFlats' })}
                    onToast={showToast}
                  />
                </div>
              </div>
            )}
          </section>

          {/* Desktop Sidebar: Register Settings & Exports */}
          <aside className="hidden lg:block lg:col-span-4 space-y-4 lg:sticky lg:top-22">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Register Settings
                </h2>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {user && cloudReady ? 'Cloud synced' : 'Local storage'}
                </span>
              </div>
              {settingsForm}
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">
                Actions &amp; Export
              </h2>
              <button
                type="button"
                onClick={() => setModal({ type: 'manageFlats' })}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                Add / Manage Floors &amp; Flats
              </button>
              <button
                type="button"
                onClick={() => void exportMonthPdf(state, m, true, showToast)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                Send PDF Report
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void exportMonthPdf(state, m, false, showToast)}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => setModal({ type: 'expenses' })}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Expenses
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setModal({ type: 'reports' })}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  Reports
                </button>
                <button
                  type="button"
                  onClick={() => setModal({ type: 'backup' })}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <HardDrive className="w-4 h-4" />
                  Backup
                </button>
              </div>
              <PWAInstallButton onInstalled={() => showToast('App installed!')} />
            </div>
          </aside>
        </div>
      </main>

      {/* Modals */}
      {modal.type === 'pay' && state.flats[modal.flatIndex] && (
        <PaymentModal
          state={state}
          flatIndex={modal.flatIndex}
          onClose={() => setModal({ type: 'none' })}
          onRecordPayment={recordPayment}
          onToast={showToast}
        />
      )}

      {modal.type === 'details' && state.flats[modal.flatIndex] && (
        <FlatDetailsModal
          state={state}
          flatIndex={modal.flatIndex}
          onClose={() => setModal({ type: 'none' })}
          onSaveFlat={handleSaveFlatDetails}
          onDeleteFlat={handleDeleteFlat}
          onDeleteReceipt={handleDeleteReceipt}
          onOpenVehicles={() => setActiveTab('vehicles')}
        />
      )}

      {modal.type === 'manageFlats' && (
        <ManageFlatsModal
          state={state}
          onClose={() => setModal({ type: 'none' })}
          onAddFlats={handleAddFlats}
          onDeleteFlat={handleDeleteFlat}
          onToast={showToast}
        />
      )}

      {modal.type === 'expenses' && (
        <ExpensesModal
          state={state}
          onClose={() => setModal({ type: 'none' })}
          onAddExpense={handleAddExpense}
          onDeleteExpense={handleDeleteExpense}
          onToast={showToast}
        />
      )}

      {modal.type === 'reports' && (
        <MonthlyReportsModal
          state={state}
          onClose={() => setModal({ type: 'none' })}
          onSaveSnapshot={handleSaveSnapshot}
          onSaveAllSnapshots={handleSaveAllSnapshots}
          onToast={showToast}
        />
      )}

      {modal.type === 'backup' && (
        <BackupRestoreModal
          state={state}
          isSignedIn={Boolean(user)}
          cloudReady={cloudReady}
          syncing={syncing}
          onSyncNow={() => void handleInitCloud()}
          onRestoreState={handleRestoreState}
          onClose={() => setModal({ type: 'none' })}
          onToast={showToast}
        />
      )}

      {/* Offline Connectivity Indicator */}
      <OfflineIndicator />

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-medium shadow-lg whitespace-nowrap"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
