import {
  AdvanceAllocation,
  AppState,
  FlatCalcResult,
  FlatRecord,
  InstantMode,
  LanguageCode,
  MonthTotals,
  ParkingScenario,
  PaymentMode,
  PaymentRecord,
  ReportRow,
  SCHEMA_LIMITS,
  SnapshotData,
  VehicleRecord,
} from '../types';

export const STORAGE_KEY = 'eblock-maint-v2';

export function floorOrdinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th Floor`;
  switch (n % 10) {
    case 1:
      return `${n}st Floor`;
    case 2:
      return `${n}nd Floor`;
    case 3:
      return `${n}rd Floor`;
    default:
      return `${n}th Floor`;
  }
}

export function floorShortLabel(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function getUniqueFloors(flats: FlatRecord[]): number[] {
  const set = new Set<number>();
  for (const f of flats) {
    set.add(Math.max(1, Math.min(50, Number(f.floor) || 1)));
  }
  return Array.from(set).sort((a, b) => a - b);
}

export function inferFloorFromFlatNo(no: string, fallbackIndex: number): number {
  const match = no.match(/(\d{3,4})/);
  if (match) {
    const num = Number(match[1]);
    const floor = Math.floor(num / 100);
    if (floor >= 1 && floor <= 50) return floor;
  }
  return Math.floor(fallbackIndex / 4) + 1;
}

export function currentYm(): string {
  const td = new Date();
  return `${td.getFullYear()}-${String(td.getMonth() + 1).padStart(2, '0')}`;
}

export function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function pm(m: string): string {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function nm(m: string): string {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function fmt(n: number | undefined | null): string {
  return '₹' + Number(n || 0).toLocaleString('en-IN');
}

export function mname(m: string): string {
  const [y, mo] = m.split('-').map(Number);
  if (!y || !mo) return m;
  return new Date(y, mo - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
}

export function mnameG(m: string): string {
  const [y, mo] = m.split('-').map(Number);
  if (!y || !mo) return m;
  try {
    return new Date(y, mo - 1, 1).toLocaleString('gu-IN', { month: 'long', year: 'numeric' });
  } catch {
    return mname(m);
  }
}

export function mshort(m: string): string {
  const [y, mo] = m.split('-').map(Number);
  if (!y || !mo) return m;
  return new Date(y, mo - 1, 1).toLocaleString('en-IN', { month: 'short', year: '2-digit' });
}

export function createDefaultState(): AppState {
  const ym = currentYm();
  return {
    set: {
      society: 'E Block',
      amt: 1000,
      col: '',
      month: pm(ym),
      lang: 'en',
      pen: 100,
      pdy: 10,
      v: 3,
      floor: 0,
      instMode: '',
      groupName: '',
    },
    rc: 0,
    exp: [],
    flats: [],
    vehicles: [],
    reps: {},
  };
}

export function sanitizeState(raw: unknown): AppState {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<AppState>;
  if (!obj.set || !Array.isArray(obj.flats)) return base;

  const ym = currentYm();
  const rawSet = obj.set;
  const lang: LanguageCode =
    rawSet.lang === 'gu' || rawSet.lang === 'both' ? rawSet.lang : 'en';
  const instMode: InstantMode =
    rawSet.instMode === 'wa' || rawSet.instMode === 'only'
      ? rawSet.instMode
      : rawSet.inst
        ? 'wa'
        : '';

  const month =
    typeof rawSet.month === 'string' && SCHEMA_LIMITS.MONTH_PATTERN.test(rawSet.month)
      ? rawSet.month
      : pm(ym);

  const flats: FlatRecord[] = obj.flats.map((f, idx) => {
    const no = String(f.no || `Flat ${idx + 1}`).slice(0, SCHEMA_LIMITS.FLAT_NO_MAX);
    const fl =
      typeof f.floor === 'number' && f.floor >= 1 && f.floor <= 50
        ? Math.floor(f.floor)
        : inferFloorFromFlatNo(no, idx);
    return {
      floor: fl,
      no,
      name: String(f.name || '').slice(0, SCHEMA_LIMITS.PERSON_NAME_MAX),
      ph: String(f.ph || '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
      type: f.type === 'Rented' ? 'Rented' : 'Owner',
      tn: String(f.tn || '').slice(0, SCHEMA_LIMITS.PERSON_NAME_MAX),
      tp: String(f.tp || '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
      veh: String(f.veh || ''),
      advRem: String(f.advRem || '').slice(0, 10),
      pays: Array.isArray(f.pays)
        ? f.pays.map((p, pIdx) => ({
            id: p.id ?? `p_${idx}_${pIdx}`,
            rc: String(p.rc || '').slice(0, SCHEMA_LIMITS.RECEIPT_NO_MAX),
            month:
              typeof p.month === 'string' && SCHEMA_LIMITS.MONTH_PATTERN.test(p.month)
                ? p.month
                : month,
            amt: Math.max(0, Math.min(10000000, Number(p.amt) || 0)),
            tot:
              p.tot != null
                ? Math.max(0, Math.min(10000000, Number(p.tot) || 0))
                : undefined,
            al: Array.isArray(p.al)
              ? p.al.slice(0, SCHEMA_LIMITS.ADV_MONTHS_MAX).map((a) => ({
                  m: String(a.m),
                  amt: Number(a.amt) || 0,
                }))
              : [],
            adv: p.adv ? 1 : 0,
            extra: Math.max(0, Math.min(10000000, Number(p.extra) || 0)),
            pen: Math.max(0, Math.min(1000000, Number(p.pen) || 0)),
            mode: (['Cash', 'UPI', 'Cheque', 'Bank'].includes(p.mode)
              ? p.mode
              : 'Cash') as PaymentMode,
            date:
              typeof p.date === 'string' && SCHEMA_LIMITS.DATE_PATTERN.test(p.date)
                ? p.date
                : todayStr(),
            remark: String(p.remark || '').slice(0, SCHEMA_LIMITS.REMARK_MAX),
          }))
        : [],
    };
  });

  const vehicles: VehicleRecord[] = Array.isArray(obj.vehicles)
    ? obj.vehicles
        .filter((v) => v && typeof v.regNo === 'string' && v.regNo.trim().length > 0)
        .map((v, idx) => ({
          id: String(v.id || `veh_${idx}_${Date.now()}`).replace(/[^a-zA-Z0-9_\-]/g, '_'),
          flatNo: String(v.flatNo || '').slice(0, SCHEMA_LIMITS.FLAT_NO_MAX),
          regNo: String(v.regNo).trim().toUpperCase().slice(0, SCHEMA_LIMITS.VEHICLE_REG_MAX),
          vehicleType:
            String(v.vehicleType || '4-Wheeler')
              .trim()
              .slice(0, SCHEMA_LIMITS.VEHICLE_TYPE_MAX) || '4-Wheeler',
          model: String(v.model || '').trim().slice(0, SCHEMA_LIMITS.VEHICLE_MODEL_MAX),
          slot: String(v.slot || '').trim().slice(0, SCHEMA_LIMITS.VEHICLE_SLOT_MAX),
          contactPhone: String(v.contactPhone || '')
            .trim()
            .slice(0, SCHEMA_LIMITS.PHONE_MAX),
          notes: String(v.notes || '').trim().slice(0, SCHEMA_LIMITS.VEHICLE_NOTES_MAX),
        }))
    : [];

  return {
    set: {
      society: String(rawSet.society || 'E Block').slice(0, SCHEMA_LIMITS.SOCIETY_NAME_MAX),
      amt: Math.max(0, Math.min(1000000, Number(rawSet.amt ?? 1000) || 0)),
      col: String(rawSet.col || '').slice(0, SCHEMA_LIMITS.COLLECTOR_NAME_MAX),
      month: rawSet.v ? month : pm(ym),
      lang,
      pen: Math.max(0, Math.min(100000, rawSet.pen == null ? 100 : Number(rawSet.pen) || 0)),
      pdy: Math.max(1, Math.min(31, rawSet.pdy == null ? 10 : Number(rawSet.pdy) || 10)),
      v: 3,
      floor: Math.max(0, Math.min(50, Number(rawSet.floor ?? 0) || 0)),
      instMode,
      inst: instMode === 'wa',
      groupName: String(rawSet.groupName || '').slice(0, SCHEMA_LIMITS.GROUP_NAME_MAX),
    },
    rc: Math.max(0, Math.min(1000000, Number(obj.rc || 0) || 0)),
    exp: Array.isArray(obj.exp)
      ? obj.exp
          .filter((e) => e && typeof e.title === 'string' && Number(e.amt) > 0)
          .map((e, idx) => ({
            id: e.id ?? `exp_${idx}`,
            month:
              typeof e.month === 'string' && SCHEMA_LIMITS.MONTH_PATTERN.test(e.month)
                ? e.month
                : month,
            title: String(e.title).trim().slice(0, SCHEMA_LIMITS.EXPENSE_TITLE_MAX),
            amt: Math.max(1, Math.min(10000000, Number(e.amt) || 0)),
          }))
      : [],
    flats,
    vehicles,
    reps: obj.reps && typeof obj.reps === 'object' ? { ...obj.reps } : {},
  };
}

export function loadLocalState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    return sanitizeState(JSON.parse(raw));
  } catch {
    return createDefaultState();
  }
}

export function saveLocalState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function getPen(S: AppState): number {
  return S.set.pen == null ? 100 : +S.set.pen;
}

export function getPdy(S: AppState): number {
  return S.set.pdy == null ? 10 : +S.set.pdy;
}

export function getInstMode(S: AppState): InstantMode {
  if (S.set.instMode) return S.set.instMode;
  if (S.set.inst) return 'wa';
  return '';
}

export function displayResidentName(f: FlatRecord): string {
  if (f.type === 'Rented' && f.tn.trim()) return f.tn.trim();
  if (f.name.trim()) return f.name.trim();
  return '';
}

export function shortFlatName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return '';
  const parts = trimmed.split(/\s+/);
  if (parts[0]?.toUpperCase() === 'PATEL' && parts[1]) return parts[1];
  return parts[0] || trimmed;
}

export function advLast(f: FlatRecord): string {
  let l = '';
  for (const p of f.pays) {
    if (p.adv && p.month > l) l = p.month;
  }
  return l;
}

export function needRem(f: FlatRecord): string {
  const ym = currentYm();
  const l = advLast(f);
  return l && l < ym && f.advRem !== l ? l : '';
}

export function heldAll(S: AppState): number {
  const ym = currentYm();
  let s = 0;
  for (const f of S.flats) {
    for (const p of f.pays) {
      if (p.adv && p.month >= ym) s += p.amt;
    }
  }
  return s;
}

export function paidIn(f: FlatRecord, m: string): number {
  let a = 0;
  for (const p of f.pays) {
    if (p.month === m) a += p.amt;
  }
  return a;
}

export function calc(
  S: AppState,
  f: FlatRecord,
  m: string,
  monthlyAmtOverride?: number
): FlatCalcResult {
  const ym = currentYm();
  let a = 0;
  let x = 0;
  let pn = 0;
  let h = 0;
  let ad = 0;
  for (const p of f.pays) {
    if (p.month === m) {
      a += p.amt;
      x += p.extra || 0;
      pn += p.pen || 0;
      if (p.adv) {
        ad += p.amt;
        if (m >= ym) h += p.amt;
      }
    }
  }
  const M = monthlyAmtOverride != null ? monthlyAmtOverride : +S.set.amt || 0;
  const al = advLast(f);
  const ah = al > m ? al : '';
  const full = a >= M && M > 0;
  return {
    paid: a,
    cash: a - h,
    held: h,
    ahead: ah,
    extra: x,
    pen: pn,
    due: Math.max(0, M - a),
    adv: Math.max(0, a - M),
    st: full ? (ad > 0 || ah ? 'a' : 'p') : a > 0 ? 'h' : 'u',
  };
}

export function tot(S: AppState, m: string, monthlyAmtOverride?: number): MonthTotals {
  const t: MonthTotals = {
    paid: 0,
    extra: 0,
    pen: 0,
    due: 0,
    adv: 0,
    np: 0,
    exp: 0,
    bal: 0,
  };
  for (const f of S.flats) {
    const c = calc(S, f, m, monthlyAmtOverride);
    t.paid += c.cash;
    t.extra += c.extra;
    t.pen += c.pen;
    t.due += c.due;
    t.adv += c.adv + c.held;
    if (c.st === 'p' || c.st === 'a') t.np++;
  }
  for (const e of S.exp) {
    if (e.month === m) t.exp += e.amt;
  }
  t.bal = t.paid + t.extra + t.pen - t.exp;
  return t;
}

export function splitPay(
  S: AppState,
  f: FlatRecord,
  m: string,
  a: number
): { main: number; al: AdvanceAllocation[] } {
  const M = +S.set.amt || 0;
  const c = calc(S, f, m);
  let main = a;
  const al: AdvanceAllocation[] = [];
  if (M > 0 && a > c.due) {
    main = c.due;
    let rem = a - c.due;
    let mm = nm(m);
    let n = 0;
    while (rem > 0 && n++ < SCHEMA_LIMITS.ADV_MONTHS_MAX) {
      const cap = Math.max(0, M - paidIn(f, mm));
      const t = Math.min(rem, cap);
      if (t > 0) {
        al.push({ m: mm, amt: t });
        rem -= t;
      }
      mm = nm(mm);
    }
  }
  return { main, al };
}

export function sugPenalty(
  S: AppState,
  f: FlatRecord,
  m: string,
  dt: string,
  c: FlatCalcResult
): number | '' {
  const pen = getPen(S);
  const pdy = getPdy(S);
  if (pen <= 0 || c.due <= 0 || f.pays.some((p) => p.month === m && p.pen > 0)) return '';
  return dt > `${nm(m)}-${String(pdy).padStart(2, '0')}` ? pen : '';
}

export function getMonthAmt(S: AppState, m: string): number {
  const r = S.reps && S.reps[m];
  if (r && m !== S.set.month) return r.amt;
  return +S.set.amt || 0;
}

export function rowsOf(S: AppState, m: string): ReportRow[] {
  const amt = getMonthAmt(S, m);
  return S.flats.map((f) => {
    const c = calc(S, f, m, amt);
    const remarks = f.pays
      .filter((p) => p.month === m && p.remark)
      .map((p) => p.remark)
      .join('; ');
    return {
      no: f.no,
      name: displayResidentName(f) || '-',
      type: f.type,
      paid: c.cash,
      held: c.held,
      extra: c.extra,
      pen: c.pen,
      due: c.due,
      adv: c.adv,
      st: c.st,
      rem: remarks + (c.held ? ` [Adv ${fmt(c.held)} held]` : ''),
    };
  });
}

export function snapData(S: AppState, m: string): SnapshotData {
  const amt = getMonthAmt(S, m);
  return {
    amt,
    T: tot(S, m, amt),
    rows: rowsOf(S, m),
    exp: S.exp.filter((e) => e.month === m).map((e) => ({ title: e.title, amt: e.amt })),
  };
}

export function sigOf(d: SnapshotData): string {
  return JSON.stringify([d.rows, d.exp]).slice(0, SCHEMA_LIMITS.SIG_MAX);
}

export function hasAct(S: AppState, m: string): boolean {
  return (
    S.exp.some((e) => e.month === m) ||
    S.flats.some((f) => f.pays.some((p) => p.month === m))
  );
}

export function allMonths(S: AppState): string[] {
  const s: Record<string, number> = {};
  s[S.set.month] = 1;
  for (const f of S.flats) {
    for (const p of f.pays) s[p.month] = 1;
  }
  for (const e of S.exp) s[e.month] = 1;
  for (const k of Object.keys(S.reps || {})) s[k] = 1;
  return Object.keys(s).sort().reverse();
}

// Labels for PDF + Report WhatsApp text
export const LABELS: Record<string, [string, string]> = {
  rep: ['Maintenance Report', 'મેન્ટેનન્સ રિપોર્ટ'],
  mon: ['Monthly', 'માસિક'],
  col: ['Collector', 'વસૂલ કરનાર'],
  paid: ['Paid', 'ચૂકવેલ'],
  due: ['Due', 'બાકી'],
  adv: ['Advance', 'એડવાન્સ'],
  ext: ['Extra', 'એક્સ્ટ્રા'],
  rent: ['Rented', 'ભાડુઆત'],
  own: ['Owner', 'માલિક'],
  exp: ['Expenses', 'ખર્ચ'],
  bal: ['Balance', 'શેષ રકમ'],
  cl: ['Collected', 'જમા'],
  ef: ['Extra fund', 'એક્સ્ટ્રા ફંડ'],
  fl: ['Flats paid', 'ચૂકવેલ ફ્લેટ'],
  pen: ['Penalty', 'પેનલ્ટી'],
  leg: [
    'Green = paid, Yellow = partial, Red = unpaid, Purple = advance',
    'લીલો = ચૂકવ્યું, પીળો = અડધું, લાલ = બાકી, જાંબલી = એડવાન્સ',
  ],
  ah: ['Advance held', 'એડવાન્સ જમા'],
  det: ['Flat-wise details', 'ફ્લેટ મુજબ વિગત'],
  flat: ['Flat', 'ફ્લેટ'],
  name: ['Name', 'નામ'],
  type: ['Type', 'પ્રકાર'],
  veh: ['Vehicle', 'વાહન'],
  rem: ['Remark', 'રીમાર્ક'],
  none: ['None', 'કોઈ નહીં'],
};

export function Lb(S: AppState, k: string): string {
  const pair = LABELS[k];
  if (!pair) return k;
  const l = S.set.lang || 'en';
  return l === 'gu' ? pair[1] : l === 'both' ? `${pair[0]}/${pair[1]}` : pair[0];
}

const MODE_GU: Record<string, string> = {
  Cash: 'રોકડ',
  UPI: 'UPI',
  Cheque: 'ચેક',
  Bank: 'બેંક',
};

function advLine(p: PaymentRecord, gu: boolean): string {
  if (!p.al || !p.al.length) return '';
  const l = p.al[p.al.length - 1].m;
  const L = p.al
    .map((q) => `${gu ? mnameG(q.m) : mname(q.m)} (${fmt(q.amt)})`)
    .join(', ');
  return gu
    ? `\n• એડવાન્સ જમા: ${L} (${mnameG(l)} સુધી)`
    : `\n• Advance Coverage: ${L} (covered through ${mname(l)})`;
}

function buildPoliteReceiptEn(S: AppState, f: FlatRecord, p: PaymentRecord): string {
  const effectiveAmt = p.tot != null ? p.tot : p.amt;
  const c = calc(S, f, p.month);
  const resident = displayResidentName(f);
  const salutation = resident ? `Dear ${resident},` : `Dear Resident of Flat ${f.no},`;
  const pen = getPen(S);
  const pdy = getPdy(S);

  const lines: string[] = [
    `*${S.set.society} – Official Maintenance Receipt*`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `Receipt No: ${p.rc}`,
    `Date: ${p.date}`,
    `Flat No: ${f.no}`,
  ];
  if (resident) lines.push(`Resident: ${resident}`);
  lines.push(`Maintenance Period: ${mname(p.month)}`);
  lines.push('');
  lines.push(salutation);
  lines.push(
    `Thank you for your timely contribution toward society upkeep. We are pleased to confirm receipt of your payment:`
  );
  lines.push('');
  lines.push(`• Maintenance Received: ${fmt(effectiveAmt)}`);
  if (p.extra > 0) lines.push(`• Extra / Special Fund: ${fmt(p.extra)}`);
  if (p.pen > 0) lines.push(`• Late Fee: ${fmt(p.pen)}`);
  lines.push(`• Payment Mode: ${p.mode}`);
  if (c.due > 0) {
    lines.push(`• Remaining Balance: ${fmt(c.due)}`);
  } else {
    lines.push(`• Status: Settled in full for ${mname(p.month)} ✅`);
  }
  if (c.adv > 0) lines.push(`• Advance Credit: ${fmt(c.adv)}`);
  const advText = advLine(p, false);
  if (advText) lines.push(advText.trim());
  if (p.remark) lines.push(`• Note: ${p.remark}`);

  if (pen > 0) {
    lines.push('');
    lines.push(
      `Kindly note: For smooth society operations, monthly maintenance is respectfully requested between the 1st and ${pdy}th of each month (a nominal late fee of ₹${pen} applies thereafter).`
    );
  }

  lines.push('');
  lines.push(`Warm regards,`);
  lines.push(S.set.col ? `${S.set.col} (${S.set.society} Management)` : `${S.set.society} Management Committee`);
  lines.push(`We sincerely appreciate your cooperation. 🙏`);
  return lines.join('\n');
}

function buildPoliteReceiptGu(S: AppState, f: FlatRecord, p: PaymentRecord): string {
  const effectiveAmt = p.tot != null ? p.tot : p.amt;
  const c = calc(S, f, p.month);
  const resident = displayResidentName(f);
  const salutation = resident
    ? `માનનીય ${resident},`
    : `માનનીય ફ્લેટ ${f.no} ના સભ્યશ્રી,`;
  const pen = getPen(S);
  const pdy = getPdy(S);

  const lines: string[] = [
    `*${S.set.society} – અધિકૃત મેન્ટેનન્સ રસીદ*`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `રસીદ નંબર: ${p.rc}`,
    `તારીખ: ${p.date}`,
    `ફ્લેટ નંબર: ${f.no}`,
  ];
  if (resident) lines.push(`સભ્યશ્રીનું નામ: ${resident}`);
  lines.push(`મેન્ટેનન્સ મહિનો: ${mnameG(p.month)}`);
  lines.push('');
  lines.push(salutation);
  lines.push(
    `સપ્રેમ નમસ્કાર. આપનું માસિક મેન્ટેનન્સ સમયસર જમા કરાવવા બદલ હૃદયપૂર્વક આભાર. નીચે મુજબની રકમ સફળતાપૂર્વક પ્રાપ્ત થઈ છે:`
  );
  lines.push('');
  lines.push(`• મળેલ મેન્ટેનન્સ રકમ: ${fmt(effectiveAmt)}`);
  if (p.extra > 0) lines.push(`• એક્સ્ટ્રા / સ્પેશિયલ ફંડ: ${fmt(p.extra)}`);
  if (p.pen > 0) lines.push(`• લેટ ફી: ${fmt(p.pen)}`);
  lines.push(`• ચુકવણી રીત: ${MODE_GU[p.mode] || p.mode}`);
  if (c.due > 0) {
    lines.push(`• બાકી રકમ: ${fmt(c.due)}`);
  } else {
    lines.push(`• સ્થિતિ: ${mnameG(p.month)} નું મેન્ટેનન્સ સંપૂર્ણ જમા થઈ ગયેલ છે ✅`);
  }
  if (c.adv > 0) lines.push(`• એડવાન્સ જમા: ${fmt(c.adv)}`);
  const advText = advLine(p, true);
  if (advText) lines.push(advText.trim());
  if (p.remark) lines.push(`• નોંધ: ${p.remark}`);

  if (pen > 0) {
    lines.push('');
    lines.push(
      `નમ્ર વિનંતી: સોસાયટીના સુચારુ સંચાલન માટે દર મહિનાની 1 થી ${pdy} તારીખ દરમિયાન મેન્ટેનન્સ જમા કરાવવા વિનંતી છે (${pdy} તારીખ પછી ₹${pen} લેટ ફી લાગુ પડશે).`
    );
  }

  lines.push('');
  lines.push(`આભાર સહ,`);
  lines.push(S.set.col ? `${S.set.col} (${S.set.society} મેનેજમેન્ટ)` : `${S.set.society} સોસાયટી કમિટી`);
  lines.push(`આપના સહકાર બદલ હૃદયપૂર્વક આભાર. 🙏`);
  return lines.join('\n');
}

export function buildReceiptMessage(S: AppState, f: FlatRecord, p: PaymentRecord): string {
  const l = S.set.lang || 'en';
  if (l === 'gu') return buildPoliteReceiptGu(S, f, p);
  if (l === 'both') {
    return `${buildPoliteReceiptGu(S, f, p)}\n\n――――――――――\n\n${buildPoliteReceiptEn(S, f, p)}`;
  }
  return buildPoliteReceiptEn(S, f, p);
}

function buildAdvRemMessagePart(S: AppState, f: FlatRecord, l: string, gu: boolean): string {
  const n1 = nm(l);
  const dm = nm(n1);
  const who = displayResidentName(f);
  const pen = getPen(S);
  const pdy = getPdy(S);
  if (gu) {
    return (
      `*${S.set.society} – એડવાન્સ મેન્ટેનન્સ માહિતી*\n` +
      `${who ? `માનનીય ${who} (ફ્લેટ ${f.no}),` : `માનનીય ફ્લેટ ${f.no} ના સભ્યશ્રી,`}\n\n` +
      `સપ્રેમ નમસ્કાર. આપને નમ્રપણે જાણ કરવામાં આવે છે કે આપનું એડવાન્સ મેન્ટેનન્સ ${mnameG(l)} સુધી પૂર્ણ થયું છે.\n` +
      `કૃપા કરીને ${mnameG(n1)} મહિનાનું મેન્ટેનન્સ ${mnameG(dm)} ની 1 થી ${pdy} તારીખ દરમિયાન જમા કરાવવા વિનંતી છે.` +
      (pen > 0 ? ` (${pdy} તારીખ પછી ₹${pen} લેટ ફી લાગુ પડશે.)` : '') +
      `\n\nઆભાર સહ,\n${S.set.col || `${S.set.society} મેનેજમેન્ટ`}\nઆપના સહકાર બદલ હૃદયપૂર્વક આભાર 🙏`
    );
  }
  return (
    `*${S.set.society} – Advance Maintenance Update*\n` +
    `${who ? `Dear ${who} (Flat ${f.no}),` : `Dear Resident of Flat ${f.no},`}\n\n` +
    `We hope you are doing well. This is a polite note that your advance maintenance credit has been fully utilized through ${mname(l)}.\n` +
    `We kindly request you to arrange the maintenance for ${mname(n1)} between the 1st and ${pdy}th of ${mname(dm)}.` +
    (pen > 0 ? ` (A late fee of ₹${pen} applies after the ${pdy}th.)` : '') +
    `\n\nWarm regards,\n${S.set.col || `${S.set.society} Management Committee`}\nThank you for your kind cooperation 🙏`
  );
}

export function buildAdvRemMessage(S: AppState, f: FlatRecord, l: string): string {
  const lg = S.set.lang || 'en';
  if (lg === 'gu') return buildAdvRemMessagePart(S, f, l, true);
  if (lg === 'both') {
    return `${buildAdvRemMessagePart(S, f, l, true)}\n\n――――――――――\n\n${buildAdvRemMessagePart(S, f, l, false)}`;
  }
  return buildAdvRemMessagePart(S, f, l, false);
}

/* ==================== Polite Vehicle & Parking WhatsApp Messages ==================== */

export const PARKING_SCENARIO_LABELS: Record<
  ParkingScenario,
  { label: string; shortDesc: string }
> = {
  move_car: {
    label: 'Move Vehicle / Blocking Exit',
    shortDesc: 'Polite request to move a vehicle blocking another car or driveway',
  },
  wrong_slot: {
    label: 'Wrong / Reserved Parking Slot',
    shortDesc: 'Polite request to shift to the allotted parking space',
  },
  lights_window: {
    label: 'Lights On / Window Open',
    shortDesc: 'Courtesy alert that headlights are on or a window/door is open',
  },
  cleaning_shift: {
    label: 'Parking Area Cleaning / Work',
    shortDesc: 'Request to temporarily shift vehicle during cleaning or maintenance',
  },
  adjust_parking: {
    label: 'Adjust Parking Alignment',
    shortDesc: 'Polite request to align vehicle so neighboring cars fit comfortably',
  },
  custom: {
    label: 'Custom Polite Notice',
    shortDesc: 'Write or customize your own courteous vehicle message',
  },
};

function buildParkingMessagePart(
  S: AppState,
  v: VehicleRecord,
  flat: FlatRecord | undefined,
  scenario: ParkingScenario,
  forGroup: boolean,
  gu: boolean,
  customBody?: string
): string {
  const resident = flat ? displayResidentName(flat) : '';
  const vehicleDesc = [v.vehicleType, v.model ? `(${v.model})` : '', v.regNo]
    .filter(Boolean)
    .join(' ');
  const slotInfo = v.slot ? (gu ? ` · પાર્કિંગ સ્લોટ: ${v.slot}` : ` · Slot: ${v.slot}`) : '';
  const sender = S.set.col
    ? `${S.set.col} (${S.set.society})`
    : `${S.set.society} Management`;
  const groupTitle = S.set.groupName?.trim() || `${S.set.society} Society`;

  if (gu) {
    const header = forGroup
      ? `*${groupTitle} – નમ્ર પાર્કિંગ વિનંતી*`
      : `*${S.set.society} – નમ્ર પાર્કિંગ સંદેશ*`;
    const greeting = forGroup
      ? `નમસ્કાર સભ્યશ્રીઓ,\nફ્લેટ *${v.flatNo}*${resident ? ` (${resident})` : ''} ના સભ્યશ્રીને નમ્ર વિનંતી:`
      : `${resident ? `માનનીય ${resident} (ફ્લેટ ${v.flatNo}),` : `માનનીય ફ્લેટ ${v.flatNo} ના સભ્યશ્રી,`}\nસપ્રેમ નમસ્કાર,`;

    let body = '';
    switch (scenario) {
      case 'move_car':
        body = `આપનું વાહન (*${vehicleDesc}*) હાલ અન્ય વાહન/બહાર નીકળવાના રસ્તાને અવરોધરૂપ ઊભું છે. શક્ય હોય તો કૃપા કરીને થોડી વારમાં વાહન ખસેડી આપવા નમ્ર વિનંતી છે. અસુવિધા બદલ ક્ષમાપ્રાર્થી છીએ.`;
        break;
      case 'wrong_slot':
        body = `આપનું વાહન (*${vehicleDesc}*) હાલ અન્ય નિર્ધારિત પાર્કિંગ જગ્યામાં પાર્ક થયેલ છે. કૃપા કરીને આપનું વાહન ફાળવેલ પાર્કિંગ સ્લોટમાં પાર્ક કરવા નમ્ર વિનંતી છે.`;
        break;
      case 'lights_window':
        body = `આપની જાણ માટે — આપના વાહન (*${vehicleDesc}*) ની લાઇટ ચાલુ રહી ગઈ છે અથવા કાચ/દરવાજો ખુલ્લો દેખાય છે. સુરક્ષા અને બેટરી માટે કૃપા કરીને એકવાર તપાસી લેવા વિનંતી.`;
        break;
      case 'cleaning_shift':
        body = `સોસાયટીના પાર્કિંગ વિસ્તારમાં સફાઈ / મેન્ટેનન્સ કામગીરી ચાલતી હોવાથી, કૃપા કરીને આપનું વાહન (*${vehicleDesc}*) થોડા સમય માટે બાજુમાં ખસેડી સહકાર આપવા નમ્ર વિનંતી છે.`;
        break;
      case 'adjust_parking':
        body = `કૃપા કરીને આપના વાહન (*${vehicleDesc}*) ને થોડું વ્યવસ્થિત પાર્ક કરવા વિનંતી છે, જેથી બાજુના અન્ય સભ્યો પણ સરળતાથી વાહન પાર્ક કરી શકે.`;
        break;
      case 'custom':
        body =
          customBody?.trim() ||
          `આપના વાહન (*${vehicleDesc}*) અંગે કૃપા કરીને પાર્કિંગ વિસ્તારમાં એકવાર ધ્યાન આપવા નમ્ર વિનંતી છે.`;
        break;
    }

    return `${header}\n━━━━━━━━━━━━━━━━━━━━\n${greeting}\n\n${body}\n\nવાહન વિગત: ${vehicleDesc}${slotInfo}\n\nઆપના સમજણ અને સહકાર બદલ હૃદયપૂર્વક આભાર 🙏\n– ${sender}`;
  }

  const header = forGroup
    ? `*${groupTitle} – Polite Parking Request*`
    : `*${S.set.society} – Courteous Parking Note*`;
  const greeting = forGroup
    ? `Dear Residents,\nKind attention to Flat *${v.flatNo}*${resident ? ` (${resident})` : ''}:`
    : `${resident ? `Dear ${resident} (Flat ${v.flatNo}),` : `Dear Resident of Flat ${v.flatNo},`}`;

  let body = '';
  switch (scenario) {
    case 'move_car':
      body = `Could you please kindly move your vehicle (*${vehicleDesc}*) at your earliest convenience? It is currently blocking another vehicle / exit path. Apologies for the brief inconvenience, and thank you so much for your help.`;
      break;
    case 'wrong_slot':
      body = `A gentle reminder that your vehicle (*${vehicleDesc}*) appears to be parked in another resident's allotted space. Whenever convenient, we kindly request shifting it to your designated parking slot.`;
      break;
    case 'lights_window':
      body = `Just a quick courtesy alert — it looks like the lights on your vehicle (*${vehicleDesc}*) may have been left on, or a window/door is slightly open. Please kindly check when you have a moment.`;
      break;
    case 'cleaning_shift':
      body = `Society parking area cleaning / maintenance work is scheduled shortly. We kindly request you to temporarily shift your vehicle (*${vehicleDesc}*) so the team can clean smoothly.`;
      break;
    case 'adjust_parking':
      body = `Could you please slightly adjust the parking alignment of your vehicle (*${vehicleDesc}*) when convenient? This will help neighboring vehicles park comfortably without risk of scratches.`;
      break;
    case 'custom':
      body =
        customBody?.trim() ||
        `Regarding your vehicle (*${vehicleDesc}*), we kindly request your brief attention in the society parking area at your earliest convenience.`;
      break;
  }

  return `${header}\n━━━━━━━━━━━━━━━━━━━━\n${greeting}\n\n${body}\n\nVehicle: ${vehicleDesc}${slotInfo}\n\nThank you very much for your understanding and cooperation 🙏\n– ${sender}`;
}

export function buildParkingMessage(
  S: AppState,
  v: VehicleRecord,
  flat: FlatRecord | undefined,
  scenario: ParkingScenario,
  forGroup: boolean,
  customBody?: string
): string {
  const lg = S.set.lang || 'en';
  if (lg === 'gu') {
    return buildParkingMessagePart(S, v, flat, scenario, forGroup, true, customBody);
  }
  if (lg === 'both') {
    const guPart = buildParkingMessagePart(S, v, flat, scenario, forGroup, true, customBody);
    const enPart = buildParkingMessagePart(S, v, flat, scenario, forGroup, false, customBody);
    return `${guPart}\n\n――――――――――\n\n${enPart}`;
  }
  return buildParkingMessagePart(S, v, flat, scenario, forGroup, false, customBody);
}

export function buildReportText(S: AppState, m: string): string {
  const amt = getMonthAmt(S, m);
  const T = tot(S, m, amt);
  const rows = rowsOf(S, m);
  const g = (S.set.lang || 'en') !== 'en' ? ` / ${mnameG(m)}` : '';
  return (
    `*${S.set.society} – ${Lb(S, 'rep')}*\n` +
    `${mname(m)}${g}\n\n` +
    rows
      .map(
        (r) =>
          `${r.no} ${r.st === 'p' || r.st === 'a' ? '✅' : r.st === 'h' ? '🟡' : '❌'} ${fmt(r.paid)}` +
          (r.pen ? ` (+${fmt(r.pen)} ${Lb(S, 'pen')})` : '') +
          (r.adv ? ` ${Lb(S, 'adv')} ${fmt(r.adv)}` : '') +
          (r.due ? ` ${Lb(S, 'due')} ${fmt(r.due)}` : '')
      )
      .join('\n') +
    `\n\n${Lb(S, 'cl')}: ${fmt(T.paid)}\n` +
    `${Lb(S, 'ef')}: ${fmt(T.extra)}\n` +
    `${Lb(S, 'pen')}: ${fmt(T.pen)}\n` +
    `${Lb(S, 'due')}: ${fmt(T.due)}\n` +
    `${Lb(S, 'exp')}: ${fmt(T.exp)}\n` +
    `*${Lb(S, 'bal')}: ${fmt(T.bal)}*`
  );
}

export function openExternalLink(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function getWhatsAppPhone(f?: FlatRecord): string {
  if (!f) return '';
  let n = (f.type === 'Rented' && f.tp ? f.tp : f.ph).replace(/\D/g, '');
  if (n.length === 10) n = '91' + n;
  return n;
}

export function getVehicleDialPhone(v: VehicleRecord, f?: FlatRecord): string {
  const raw = v.contactPhone?.trim() || (f ? (f.type === 'Rented' && f.tp ? f.tp : f.ph) : '');
  return raw.replace(/[^\d+]/g, '');
}

export function getVehicleWhatsAppPhone(v: VehicleRecord, f?: FlatRecord): string {
  const raw = v.contactPhone?.trim() || (f ? (f.type === 'Rented' && f.tp ? f.tp : f.ph) : '');
  let n = raw.replace(/\D/g, '');
  if (n.length === 10) n = '91' + n;
  return n;
}

export function openWhatsAppReceipt(S: AppState, f: FlatRecord, p: PaymentRecord): void {
  const phone = getWhatsAppPhone(f);
  const text = buildReceiptMessage(S, f, p);
  const base = phone ? `https://wa.me/${phone}` : 'https://wa.me/';
  openExternalLink(`${base}?text=${encodeURIComponent(text)}`);
}

export function openWhatsAppReminder(S: AppState, f: FlatRecord, lastAdvMonth: string): void {
  const phone = getWhatsAppPhone(f);
  const text = buildAdvRemMessage(S, f, lastAdvMonth);
  const base = phone ? `https://wa.me/${phone}` : 'https://wa.me/';
  openExternalLink(`${base}?text=${encodeURIComponent(text)}`);
}

export function openWhatsAppReportText(S: AppState, m: string): void {
  const text = buildReportText(S, m);
  openExternalLink(`https://wa.me/?text=${encodeURIComponent(text)}`);
}

export function openWhatsAppDirectMessage(phone: string, text: string): void {
  const base = phone ? `https://wa.me/${phone}` : 'https://wa.me/';
  openExternalLink(`${base}?text=${encodeURIComponent(text)}`);
}

export function openWhatsAppGroupMessage(text: string): void {
  openExternalLink(`https://wa.me/?text=${encodeURIComponent(text)}`);
}
