import React, { useEffect, useState } from 'react';
import {
  X,
  Send,
  Trash2,
  Download,
  Share2,
  ArrowLeft,
  Save,
  MessageSquare,
  Upload,
  CloudUpload,
  Plus,
  Building2,
  Car,
  Layers,
} from 'lucide-react';
import {
  AppState,
  ExpenseRecord,
  FlatRecord,
  OccupancyType,
  PaymentMode,
  PaymentRecord,
  SCHEMA_LIMITS,
} from '../types';
import {
  allMonths,
  calc,
  floorOrdinal,
  fmt,
  getPdy,
  getUniqueFloors,
  mname,
  mshort,
  openWhatsAppReceipt,
  openWhatsAppReportText,
  sanitizeState,
  sigOf,
  snapData,
  splitPay,
  sugPenalty,
  todayStr,
} from '../lib/maintenance';
import { exportMonthPdf, shareOrDownloadBackup } from '../lib/pdf';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
}

const ModalShell: React.FC<ModalShellProps> = ({
  title,
  subtitle,
  onClose,
  wide = false,
  children,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`w-full ${
          wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'
        } max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[40px] min-h-[40px] -mr-2 -mt-1 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
      </div>
    </div>
  );
};

/* ==================== Payment Modal ==================== */
interface PaymentModalProps {
  state: AppState;
  flatIndex: number;
  onClose: () => void;
  onRecordPayment: (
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
  ) => void;
  onToast: (msg: string) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  state,
  flatIndex,
  onClose,
  onRecordPayment,
  onToast,
}) => {
  const flat = state.flats[flatIndex];
  const month = state.set.month;
  const c = calc(state, flat, month);
  const initialDate = todayStr();

  const [amt, setAmt] = useState<string>(c.due ? String(c.due) : '');
  const [extra, setExtra] = useState<string>('');
  const [date, setDate] = useState<string>(initialDate);
  const [pen, setPen] = useState<string>(() => {
    const s = sugPenalty(state, flat, month, initialDate, c);
    return s === '' ? '' : String(s);
  });
  const [mode, setMode] = useState<PaymentMode>('Cash');
  const [remark, setRemark] = useState<string>('');

  const numericAmt = Number(amt) || 0;
  const splitPreview = splitPay(state, flat, month, numericAmt);
  const pdy = getPdy(state);

  const handleDateChange = (newDate: string) => {
    setDate(newDate);
    const s = sugPenalty(state, flat, month, newDate, c);
    setPen(s === '' ? '' : String(s));
  };

  const submit = (sendWhatsApp: boolean) => {
    const a = Math.max(0, Number(amt) || 0);
    const x = Math.max(0, Number(extra) || 0);
    const pn = Math.max(0, Number(pen) || 0);
    if (a <= 0 && x <= 0 && pn <= 0) {
      onToast('Enter an amount');
      return;
    }
    onRecordPayment(flatIndex, {
      amt: a,
      extra: x,
      pen: pn,
      mode,
      date: SCHEMA_LIMITS.DATE_PATTERN.test(date) ? date : todayStr(),
      remark: remark.trim().slice(0, SCHEMA_LIMITS.REMARK_MAX),
      sendWhatsApp,
    });
    onClose();
  };

  return (
    <ModalShell
      title={flat.name.trim() ? `${flat.no} · ${flat.name.trim()}` : flat.no}
      subtitle={`${mname(month)} · Monthly ${fmt(state.set.amt)} · Paid ${fmt(c.paid)} · Due ${fmt(c.due)}`}
      onClose={onClose}
    >
      <div className="space-y-3.5">
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Maintenance amount (₹)
          </label>
          <input
            type="number"
            inputMode="numeric"
            value={amt}
            onChange={(e) => setAmt(e.target.value)}
            placeholder="0"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          {splitPreview.al.length > 0 && (
            <p className="mt-1.5 text-xs font-medium text-violet-700 dark:text-violet-300">
              Advance:{' '}
              {splitPreview.al.map((q) => `${mshort(q.m)} ${fmt(q.amt)}`).join(', ')}{' '}
              (marked paid; counted in collection after that month ends)
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Extra fund (₹, optional)
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Late penalty (₹) · after {pdy}th
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={pen}
              onChange={(e) => setPen(e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Payment mode
            </label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as PaymentMode)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
              <option value="Cheque">Cheque</option>
              <option value="Bank">Bank</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Payment date
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => handleDateChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Remark (optional)
          </label>
          <input
            type="text"
            maxLength={SCHEMA_LIMITS.REMARK_MAX}
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            placeholder="e.g. advance for next month"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="pt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => submit(false)}
            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Save Only
          </button>
          <button
            type="button"
            onClick={() => submit(true)}
            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            Save &amp; WhatsApp
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

/* ==================== Flat Details & History Modal ==================== */
interface FlatDetailsModalProps {
  state: AppState;
  flatIndex: number;
  onClose: () => void;
  onSaveFlat: (
    flatIndex: number,
    updates: Pick<FlatRecord, 'floor' | 'name' | 'ph' | 'type' | 'tn' | 'tp'>
  ) => void;
  onDeleteFlat: (flatIndex: number) => void;
  onDeleteReceipt: (flatIndex: number, rc: string) => void;
  onOpenVehicles: () => void;
}

export const FlatDetailsModal: React.FC<FlatDetailsModalProps> = ({
  state,
  flatIndex,
  onClose,
  onSaveFlat,
  onDeleteFlat,
  onDeleteReceipt,
  onOpenVehicles,
}) => {
  const flat = state.flats[flatIndex];
  const [floor, setFloor] = useState<string>(String(flat.floor || 1));
  const [name, setName] = useState(flat.name);
  const [ph, setPh] = useState(flat.ph);
  const [type, setType] = useState<OccupancyType>(flat.type);
  const [tn, setTn] = useState(flat.tn);
  const [tp, setTp] = useState(flat.tp);
  const [confirmRc, setConfirmRc] = useState<string | null>(null);
  const [confirmDeleteFlat, setConfirmDeleteFlat] = useState(false);

  const visibleHistory = [...flat.pays].reverse().filter((p) => !p.adv);
  const flatVehicles = state.vehicles.filter((v) => v.flatNo === flat.no);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedFloor = Math.max(1, Math.min(50, Math.round(Number(floor) || flat.floor || 1)));
    onSaveFlat(flatIndex, {
      floor: parsedFloor,
      name: name.trim().slice(0, SCHEMA_LIMITS.PERSON_NAME_MAX),
      ph: ph.trim().slice(0, SCHEMA_LIMITS.PHONE_MAX),
      type,
      tn: tn.trim().slice(0, SCHEMA_LIMITS.PERSON_NAME_MAX),
      tp: tp.trim().slice(0, SCHEMA_LIMITS.PHONE_MAX),
    });
    onClose();
  };

  return (
    <ModalShell
      title={`${flat.no} Details`}
      subtitle={`${floorOrdinal(flat.floor || 1)} · Optional resident contact, vehicles & receipt history`}
      onClose={onClose}
    >
      <form onSubmit={handleSave} className="space-y-3">
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Floor no.
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={50}
              value={floor}
              onChange={(e) => setFloor(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Owner name (optional)
            </label>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.PERSON_NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Add manually if needed"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Owner mobile (optional)
            </label>
            <input
              type="tel"
              inputMode="tel"
              maxLength={SCHEMA_LIMITS.PHONE_MAX}
              value={ph}
              onChange={(e) => setPh(e.target.value)}
              placeholder="10-digit WhatsApp / call number"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Occupancy
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as OccupancyType)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="Owner">Owner</option>
              <option value="Rented">Rented</option>
            </select>
          </div>
        </div>

        {type === 'Rented' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/70">
            <div>
              <label className="block text-xs font-semibold text-sky-900 dark:text-sky-200 mb-1">
                Tenant name (optional)
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.PERSON_NAME_MAX}
                value={tn}
                onChange={(e) => setTn(e.target.value)}
                placeholder="Tenant full name"
                className="w-full rounded-xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-sky-900 dark:text-sky-200 mb-1">
                Tenant mobile (receipts go here)
              </label>
              <input
                type="tel"
                inputMode="tel"
                maxLength={SCHEMA_LIMITS.PHONE_MAX}
                value={tp}
                onChange={(e) => setTp(e.target.value)}
                placeholder="10-digit mobile"
                className="w-full rounded-xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              if (!confirmDeleteFlat) {
                setConfirmDeleteFlat(true);
                return;
              }
              onDeleteFlat(flatIndex);
              onClose();
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {confirmDeleteFlat ? 'Confirm Remove' : 'Remove Flat'}
          </button>
          <button
            type="submit"
            className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Save details
          </button>
        </div>
      </form>

      {/* Linked Vehicles Preview */}
      <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
            <Car className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            Registered Vehicles ({flatVehicles.length})
          </h4>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenVehicles();
            }}
            className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Open Vehicle Directory →
          </button>
        </div>
        {flatVehicles.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No vehicles added for {flat.no} yet. Add them in the Vehicle Directory tab.
          </p>
        ) : (
          <div className="space-y-1.5">
            {flatVehicles.map((v) => (
              <div
                key={v.id}
                className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-bold font-num text-slate-900 dark:text-slate-100">
                    {v.regNo}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {' '}
                    · {v.vehicleType}
                    {v.model ? ` · ${v.model}` : ''}
                  </span>
                </div>
                {v.slot && (
                  <span className="font-num text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                    Slot {v.slot}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">
          Maintenance history ({visibleHistory.length})
        </h4>
        {visibleHistory.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            No payments recorded for {flat.no} yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {visibleHistory.map((p) => (
              <div
                key={`${p.id}_${p.rc}`}
                className="py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 text-xs">
                  <div className="font-bold font-num text-slate-900 dark:text-slate-100">
                    {p.rc}
                  </div>
                  <div className="text-slate-700 dark:text-slate-300 mt-0.5">
                    {mname(p.month)} ·{' '}
                    <span className="font-num font-semibold">
                      {fmt(p.tot != null ? p.tot : p.amt)}
                    </span>
                    {p.al && p.al.length > 0 && (
                      <span className="text-violet-700 dark:text-violet-300">
                        {' '}
                        (incl. advance till {mshort(p.al[p.al.length - 1].m)})
                      </span>
                    )}
                    {p.extra > 0 && ` + extra ${fmt(p.extra)}`}
                    {p.pen > 0 && ` + penalty ${fmt(p.pen)}`} · {p.mode}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    {p.date}
                    {p.remark ? ` · ${p.remark}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openWhatsAppReceipt(state, flat, p)}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    WA
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirmRc !== p.rc) {
                        setConfirmRc(p.rc);
                        return;
                      }
                      onDeleteReceipt(flatIndex, p.rc);
                      setConfirmRc(null);
                    }}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    {confirmRc === p.rc ? 'Sure?' : <Trash2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  );
};

/* ==================== Expenses Modal ==================== */
interface ExpensesModalProps {
  state: AppState;
  onClose: () => void;
  onAddExpense: (title: string, amt: number) => void;
  onDeleteExpense: (id: string | number) => void;
  onToast: (msg: string) => void;
}

export const ExpensesModal: React.FC<ExpensesModalProps> = ({
  state,
  onClose,
  onAddExpense,
  onDeleteExpense,
  onToast,
}) => {
  const month = state.set.month;
  const [title, setTitle] = useState('');
  const [amt, setAmt] = useState('');

  const monthExpenses = state.exp.filter((e) => e.month === month);
  const totalMonthExp = monthExpenses.reduce((s, e) => s + e.amt, 0);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amt) || 0;
    if (!title.trim() || numeric <= 0) {
      onToast('Enter title and amount');
      return;
    }
    onAddExpense(title.trim().slice(0, SCHEMA_LIMITS.EXPENSE_TITLE_MAX), numeric);
    setTitle('');
    setAmt('');
  };

  return (
    <ModalShell
      title={`Expenses – ${mname(month)}`}
      subtitle={`Total this month: ${fmt(totalMonthExp)}`}
      onClose={onClose}
    >
      <form onSubmit={handleAdd} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Expense title
          </label>
          <input
            type="text"
            maxLength={SCHEMA_LIMITS.EXPENSE_TITLE_MAX}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Cleaning, Electricity, Lift AMC"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Amount (₹)
          </label>
          <input
            type="number"
            inputMode="numeric"
            value={amt}
            onChange={(e) => setAmt(e.target.value)}
            placeholder="0"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            type="submit"
            className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Expense
          </button>
        </div>
      </form>

      <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
        {monthExpenses.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
            No expenses recorded for {mname(month)} yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {monthExpenses.map((e: ExpenseRecord) => (
              <div
                key={String(e.id)}
                className="py-2.5 flex items-center justify-between gap-3"
              >
                <div className="text-sm text-slate-800 dark:text-slate-200 min-w-0 truncate">
                  {e.title}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-bold font-num text-slate-900 dark:text-slate-100">
                    {fmt(e.amt)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteExpense(e.id)}
                    aria-label={`Delete ${e.title}`}
                    className="min-w-[34px] min-h-[34px] rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  );
};

/* ==================== Monthly Reports Modal ==================== */
interface MonthlyReportsModalProps {
  state: AppState;
  onClose: () => void;
  onSaveSnapshot: (month: string) => void;
  onSaveAllSnapshots: () => void;
  onToast: (msg: string) => void;
}

export const MonthlyReportsModal: React.FC<MonthlyReportsModalProps> = ({
  state,
  onClose,
  onSaveSnapshot,
  onSaveAllSnapshots,
  onToast,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const ms = allMonths(state);

  if (!selectedMonth) {
    let grandCollected = 0;
    let grandExpenses = 0;
    const rows = ms.map((m) => {
      const d = snapData(state, m);
      const r = state.reps?.[m];
      const collected = d.T.paid + d.T.extra + d.T.pen;
      grandCollected += collected;
      grandExpenses += d.T.exp;
      const status = r
        ? r.sig === sigOf(d)
          ? 'Saved'
          : 'Changed – update'
        : 'Not saved';
      return { m, d, collected, status };
    });

    return (
      <ModalShell
        title="Monthly Reports"
        subtitle={`All months · Collected ${fmt(grandCollected)} · Expenses ${fmt(grandExpenses)} · Balance ${fmt(grandCollected - grandExpenses)}`}
        onClose={onClose}
        wide
      >
        <div className="flex flex-wrap gap-2 mb-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onSaveAllSnapshots}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save all reports
          </button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {rows.map(({ m, d, collected, status }) => (
            <button
              key={m}
              type="button"
              onClick={() => setSelectedMonth(m)}
              className="w-full py-3.5 px-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {mname(m)}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <span className="font-num">
                    {d.T.np}/{state.flats.length}
                  </span>{' '}
                  paid · {status}
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold font-num text-slate-900 dark:text-slate-100">
                  {fmt(collected)}
                </div>
                <div className="text-xs font-num text-slate-500 dark:text-slate-400">
                  Pending {fmt(d.T.due)}
                </div>
              </div>
            </button>
          ))}
        </div>
      </ModalShell>
    );
  }

  const d = snapData(state, selectedMonth);
  const r = state.reps?.[selectedMonth];
  const T = d.T;
  const paymentsList: [FlatRecord, PaymentRecord][] = [];
  for (const f of state.flats) {
    for (const p of f.pays) {
      if (p.month === selectedMonth) paymentsList.push([f, p]);
    }
  }
  paymentsList.sort((a, b) => a[1].date.localeCompare(b[1].date));

  const snapStatus = r
    ? r.sig === sigOf(d)
      ? `Saved ${r.saved.slice(0, 10)}`
      : `Changed since ${r.saved.slice(0, 10)}`
    : 'Not saved yet';

  const rowTint = (st: string) => {
    if (st === 'a') return 'bg-violet-50/70 dark:bg-violet-950/30';
    if (st === 'p') return 'bg-emerald-50/70 dark:bg-emerald-950/30';
    if (st === 'h') return 'bg-amber-50/70 dark:bg-amber-950/30';
    return 'bg-rose-50/60 dark:bg-rose-950/30';
  };

  return (
    <ModalShell
      title={mname(selectedMonth)}
      subtitle={`Monthly ${fmt(d.amt)} · Collector ${state.set.col || '-'} · ${snapStatus}`}
      onClose={onClose}
      wide
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
        {[
          ['Collected', fmt(T.paid)],
          ['Pending', fmt(T.due)],
          ['Adv. held', fmt(T.adv)],
          ['Extra fund', fmt(T.extra)],
          ['Penalty', fmt(T.pen)],
          ['Expenses', fmt(T.exp)],
          ['Balance', fmt(T.bal)],
          ['Paid flats', `${T.np}/${state.flats.length}`],
        ].map(([label, val]) => (
          <div
            key={label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-2.5 text-center"
          >
            <div className="text-sm font-bold font-num text-slate-900 dark:text-slate-100">
              {val}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 mb-5">
        <button
          type="button"
          onClick={() => setSelectedMonth(null)}
          className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
        <button
          type="button"
          onClick={() => onSaveSnapshot(selectedMonth)}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          {r ? 'Update report' : 'Save report'}
        </button>
        <button
          type="button"
          onClick={() => void exportMonthPdf(state, selectedMonth, false, onToast)}
          className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          PDF
        </button>
        <button
          type="button"
          onClick={() => void exportMonthPdf(state, selectedMonth, true, onToast)}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5" />
          Share PDF
        </button>
        <button
          type="button"
          onClick={() => openWhatsAppReportText(state, selectedMonth)}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          WA Text
        </button>
      </div>

      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-2">
        Flat-wise details
      </h4>
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 mb-5">
        <table className="w-full text-xs border-collapse whitespace-nowrap">
          <thead>
            <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-left">
              <th className="px-2.5 py-2 font-semibold">Flat</th>
              <th className="px-2.5 py-2 font-semibold">Name</th>
              <th className="px-2.5 py-2 font-semibold">Type</th>
              <th className="px-2.5 py-2 font-semibold text-right">Paid</th>
              <th className="px-2.5 py-2 font-semibold text-right">Extra</th>
              <th className="px-2.5 py-2 font-semibold text-right">Penalty</th>
              <th className="px-2.5 py-2 font-semibold text-right">Due/Adv</th>
              <th className="px-2.5 py-2 font-semibold">Remark</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {d.rows.map((row) => (
              <tr key={row.no} className={rowTint(row.st)}>
                <td className="px-2.5 py-2 font-bold font-num">{row.no}</td>
                <td className="px-2.5 py-2">{row.name || '—'}</td>
                <td className="px-2.5 py-2 text-slate-600 dark:text-slate-300">
                  {row.type}
                </td>
                <td className="px-2.5 py-2 text-right font-num">{fmt(row.paid)}</td>
                <td className="px-2.5 py-2 text-right font-num">{fmt(row.extra)}</td>
                <td className="px-2.5 py-2 text-right font-num">{fmt(row.pen)}</td>
                <td className="px-2.5 py-2 text-right font-num font-semibold">
                  {row.adv ? `+${fmt(row.adv)}` : fmt(row.due)}
                </td>
                <td className="px-2.5 py-2 text-slate-600 dark:text-slate-400">
                  {row.rem}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-2">
        Payments / receipts ({paymentsList.length})
      </h4>
      {paymentsList.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">No payments</p>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 mb-5">
          {paymentsList.map(([f, p], idx) => (
            <div key={`${p.id}_${idx}`} className="py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-700 dark:text-slate-300">
                  <b>{f.no}</b> · <span className="font-num">{p.rc}</span> · {p.date} ·{' '}
                  {p.mode}
                  {p.adv ? ' · advance' : ''}
                </span>
                <span className="font-num font-semibold text-slate-900 dark:text-slate-100">
                  {fmt(p.amt)}
                  {p.extra ? ` +${fmt(p.extra)} extra` : ''}
                  {p.pen ? ` +${fmt(p.pen)} pen` : ''}
                </span>
              </div>
              {p.remark && (
                <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                  {p.remark}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-2">
        Expenses ({d.exp.length})
      </h4>
      {d.exp.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">No expenses</p>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {d.exp.map((e, i) => (
            <div
              key={`${e.title}_${i}`}
              className="py-2 flex items-center justify-between text-xs"
            >
              <span>{e.title}</span>
              <span className="font-num font-semibold">{fmt(e.amt)}</span>
            </div>
          ))}
        </div>
      )}
    </ModalShell>
  );
};

/* ==================== Backup & Restore Modal ==================== */
interface BackupRestoreModalProps {
  state: AppState;
  isSignedIn: boolean;
  cloudReady: boolean;
  syncing: boolean;
  onSyncNow: () => void;
  onRestoreState: (restored: AppState) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const BackupRestoreModal: React.FC<BackupRestoreModalProps> = ({
  state,
  isSignedIn,
  cloudReady,
  syncing,
  onSyncNow,
  onRestoreState,
  onClose,
  onToast,
}) => {
  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !parsed.set || !Array.isArray(parsed.flats)) {
          throw new Error('Invalid format');
        }
        const cleaned = sanitizeState(parsed);
        onRestoreState(cleaned);
        onClose();
        onToast('Backup restored successfully');
      } catch {
        onToast('Invalid backup file');
      }
    };
    reader.readAsText(file);
  };

  return (
    <ModalShell
      title="Backup & Restore"
      subtitle="Export a compatible .json backup or import records from a previous backup"
      onClose={onClose}
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Save a backup file to your phone, Google Drive, or WhatsApp so you never lose
          your maintenance records. Backups are 100% compatible with your E Block
          Maintenance JSON format.
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void shareOrDownloadBackup(state, false, onToast)}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download
          </button>
          <button
            type="button"
            onClick={() => void shareOrDownloadBackup(state, true, onToast)}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            Share
          </button>
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Restore from a saved backup (.json)
          </label>
          <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-400 p-5 cursor-pointer transition-colors">
            <Upload className="w-5 h-5 text-slate-500 dark:text-slate-400" />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Choose .json backup file
            </span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleFile}
              className="hidden"
            />
          </label>
        </div>

        {isSignedIn && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Firebase Cloud Sync
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {cloudReady
                    ? 'Connected · changes sync automatically'
                    : 'Not initialized yet in cloud'}
                </div>
              </div>
              <button
                type="button"
                disabled={syncing}
                onClick={onSyncNow}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CloudUpload className="w-4 h-4" />
                {syncing ? 'Syncing…' : 'Push to Cloud'}
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
};

/* ==================== Manage Floors & Flats Modal ==================== */
interface ManageFlatsModalProps {
  state: AppState;
  onClose: () => void;
  onAddFlats: (newFlats: FlatRecord[]) => void;
  onDeleteFlat: (flatIndex: number) => void;
  onToast: (msg: string) => void;
}

export const ManageFlatsModal: React.FC<ManageFlatsModalProps> = ({
  state,
  onClose,
  onAddFlats,
  onDeleteFlat,
  onToast,
}) => {
  const existingFloors = getUniqueFloors(state.flats);
  const suggestedNextFloor =
    existingFloors.length > 0 ? Math.min(50, Math.max(...existingFloors) + 1) : 1;

  const [mode, setMode] = useState<'floor' | 'single'>('floor');

  // Batch Floor state
  const [floorNo, setFloorNo] = useState<string>(String(suggestedNextFloor));
  const [wingPrefix, setWingPrefix] = useState<string>(() => {
    const firstWord = (state.set.society || 'E').trim().split(/\s+/)[0];
    return firstWord.length <= 3 ? firstWord.toUpperCase() : 'E';
  });
  const [startNum, setStartNum] = useState<string>(String(suggestedNextFloor * 100 + 1));
  const [flatCount, setFlatCount] = useState<string>('4');

  // Single Flat state
  const [singleFloor, setSingleFloor] = useState<string>(
    String(existingFloors.length > 0 ? existingFloors[existingFloors.length - 1] : 1)
  );
  const [singleNo, setSingleNo] = useState<string>('');
  const [singleName, setSingleName] = useState<string>('');
  const [singlePhone, setSinglePhone] = useState<string>('');
  const [singleType, setSingleType] = useState<OccupancyType>('Owner');

  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState<number | null>(null);

  const existingFlatSet = React.useMemo(
    () => new Set(state.flats.map((f) => f.no.trim().toLowerCase())),
    [state.flats]
  );

  const batchPreview = React.useMemo(() => {
    const fl = Math.max(1, Math.min(50, Math.round(Number(floorNo) || 1)));
    const cnt = Math.max(1, Math.min(20, Math.round(Number(flatCount) || 1)));
    const st = Math.max(1, Math.round(Number(startNum) || fl * 100 + 1));
    const prefix = wingPrefix.trim();
    const list: { no: string; duplicate: boolean }[] = [];
    for (let i = 0; i < cnt; i++) {
      const no = (prefix ? `${prefix} ${st + i}` : String(st + i)).slice(
        0,
        SCHEMA_LIMITS.FLAT_NO_MAX
      );
      list.push({ no, duplicate: existingFlatSet.has(no.toLowerCase()) });
    }
    return list;
  }, [floorNo, flatCount, startNum, wingPrefix, existingFlatSet]);

  const handleFloorNoChange = (val: string) => {
    setFloorNo(val);
    const num = Math.round(Number(val));
    if (num >= 1 && num <= 50) {
      setStartNum(String(num * 100 + 1));
    }
  };

  const handleAddFloorBatch = (e: React.FormEvent) => {
    e.preventDefault();
    const fl = Math.max(1, Math.min(50, Math.round(Number(floorNo) || 1)));
    const toAdd = batchPreview
      .filter((item) => !item.duplicate)
      .map(
        (item): FlatRecord => ({
          no: item.no,
          floor: fl,
          name: '',
          ph: '',
          type: 'Owner',
          tn: '',
          tp: '',
          pays: [],
        })
      );

    if (toAdd.length === 0) {
      onToast('All previewed flat numbers already exist');
      return;
    }

    onAddFlats(toAdd);
    const nextFl = Math.min(50, fl + 1);
    setFloorNo(String(nextFl));
    setStartNum(String(nextFl * 100 + 1));
  };

  const handleAddSingleFlat = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNo = singleNo.trim().slice(0, SCHEMA_LIMITS.FLAT_NO_MAX);
    if (!cleanNo) {
      onToast('Enter a flat number (e.g. E 101)');
      return;
    }
    if (existingFlatSet.has(cleanNo.toLowerCase())) {
      onToast(`Flat ${cleanNo} already exists`);
      return;
    }
    const fl = Math.max(1, Math.min(50, Math.round(Number(singleFloor) || 1)));
    onAddFlats([
      {
        no: cleanNo,
        floor: fl,
        name: singleName.trim().slice(0, SCHEMA_LIMITS.PERSON_NAME_MAX),
        ph: singlePhone.trim().slice(0, SCHEMA_LIMITS.PHONE_MAX),
        type: singleType,
        tn: '',
        tp: '',
        pays: [],
      },
    ]);
    setSingleNo('');
    setSingleName('');
    setSinglePhone('');
  };

  return (
    <ModalShell
      title="Manage Floors & Flats"
      subtitle="Manually add floors or individual flat numbers — owner names and mobile numbers are optional"
      onClose={onClose}
      wide
    >
      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 mb-4">
        <button
          type="button"
          onClick={() => setMode('floor')}
          className={`min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            mode === 'floor'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4" />
          Add Floor (Batch)
        </button>
        <button
          type="button"
          onClick={() => setMode('single')}
          className={`min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            mode === 'single'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Building2 className="w-4 h-4" />
          Add Single Flat
        </button>
      </div>

      {mode === 'floor' ? (
        <form onSubmit={handleAddFloorBatch} className="space-y-3.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Floor number
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={50}
                value={floorNo}
                onChange={(e) => handleFloorNoChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Block / prefix
              </label>
              <input
                type="text"
                maxLength={8}
                value={wingPrefix}
                onChange={(e) => setWingPrefix(e.target.value)}
                placeholder="e.g. E"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Starting flat no.
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={startNum}
                onChange={(e) => setStartNum(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Flats on floor
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={20}
                value={flatCount}
                onChange={(e) => setFlatCount(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              Preview ({floorOrdinal(Math.max(1, Math.min(50, Math.round(Number(floorNo) || 1))))})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {batchPreview.map((item) => (
                <span
                  key={item.no}
                  className={`px-2.5 py-1 rounded-lg text-xs font-num font-semibold border ${
                    item.duplicate
                      ? 'bg-slate-200/70 dark:bg-slate-800 text-slate-400 line-through border-slate-300 dark:border-slate-700'
                      : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {item.no}
                </span>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add {batchPreview.filter((i) => !i.duplicate).length} Flat
            {batchPreview.filter((i) => !i.duplicate).length === 1 ? '' : 's'} to{' '}
            {floorOrdinal(Math.max(1, Math.min(50, Math.round(Number(floorNo) || 1))))}
          </button>
        </form>
      ) : (
        <form onSubmit={handleAddSingleFlat} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Floor number
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={50}
                value={singleFloor}
                onChange={(e) => setSingleFloor(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Flat number *
              </label>
              <input
                type="text"
                required
                maxLength={SCHEMA_LIMITS.FLAT_NO_MAX}
                value={singleNo}
                onChange={(e) => setSingleNo(e.target.value)}
                placeholder="e.g. E 101"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Occupancy
              </label>
              <select
                value={singleType}
                onChange={(e) => setSingleType(e.target.value as OccupancyType)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="Owner">Owner</option>
                <option value="Rented">Rented</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Owner name (optional)
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.PERSON_NAME_MAX}
                value={singleName}
                onChange={(e) => setSingleName(e.target.value)}
                placeholder="Leave blank if not needed"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Mobile number (optional)
              </label>
              <input
                type="tel"
                inputMode="tel"
                maxLength={SCHEMA_LIMITS.PHONE_MAX}
                value={singlePhone}
                onChange={(e) => setSinglePhone(e.target.value)}
                placeholder="Optional WhatsApp / call number"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Flat
          </button>
        </form>
      )}

      {/* Existing Floors & Flats List */}
      <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Added Flats ({state.flats.length})
          </h4>
          {existingFloors.length > 0 && (
            <span className="text-xs text-slate-500 dark:text-slate-400 font-num">
              {existingFloors.length} {existingFloors.length === 1 ? 'floor' : 'floors'}
            </span>
          )}
        </div>

        {state.flats.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
            No flats added yet. Use Add Floor (Batch) or Add Single Flat above.
          </p>
        ) : (
          <div className="space-y-3">
            {existingFloors.map((fl) => {
              const items = state.flats
                .map((flat, index) => ({ flat, index }))
                .filter((x) => (x.flat.floor || 1) === fl);
              return (
                <div
                  key={fl}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3"
                >
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                    {floorOrdinal(fl)} ({items.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {items.map(({ flat, index }) => (
                      <div
                        key={flat.no}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 pl-2.5 pr-1 py-1 text-xs"
                      >
                        <span className="font-bold font-num text-slate-900 dark:text-slate-100">
                          {flat.no}
                        </span>
                        {flat.name.trim() && (
                          <span className="text-slate-500 dark:text-slate-400 max-w-[90px] truncate">
                            {flat.name.trim()}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (confirmDeleteIdx !== index) {
                              setConfirmDeleteIdx(index);
                              return;
                            }
                            onDeleteFlat(index);
                            setConfirmDeleteIdx(null);
                          }}
                          aria-label={`Remove ${flat.no}`}
                          className={`min-w-[26px] min-h-[26px] px-1.5 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                            confirmDeleteIdx === index
                              ? 'bg-rose-600 text-white font-semibold'
                              : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60'
                          }`}
                        >
                          {confirmDeleteIdx === index ? (
                            'Sure?'
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalShell>
  );
};

