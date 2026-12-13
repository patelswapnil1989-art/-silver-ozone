import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AdvanceAllocation,
  AppState,
  ExpenseRecord,
  FlatRecord,
  PaymentRecord,
  ReportSnapshotMeta,
  SCHEMA_LIMITS,
  VehicleRecord,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import { getInstMode, getPdy, getPen, sanitizeState } from './maintenance';

export const DEFAULT_SOCIETY_ID = 'e-block';

function societyDocRef(uid: string, societyId = DEFAULT_SOCIETY_ID) {
  return doc(db, 'users', uid, 'societies', societyId);
}

export function flatDocId(flatNo: string): string {
  return flatNo.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 64) || 'flat';
}

function safeDocId(raw: string | number, prefix: string): string {
  const cleaned = String(raw).replace(/[^a-zA-Z0-9_\-]/g, '_');
  if (cleaned.startsWith(`${prefix}_`)) return cleaned.slice(0, 120);
  return `${prefix}_${cleaned}`.slice(0, 120);
}

function encodeAdvMonths(al?: AdvanceAllocation[]): string[] {
  if (!Array.isArray(al)) return [];
  return al
    .slice(0, SCHEMA_LIMITS.ADV_MONTHS_MAX)
    .map((item) => `${item.m}:${Number(item.amt) || 0}`.slice(0, 32));
}

function decodeAdvMonths(arr: unknown): AdvanceAllocation[] {
  if (!Array.isArray(arr)) return [];
  const res: AdvanceAllocation[] = [];
  for (const item of arr) {
    if (typeof item !== 'string') continue;
    const [m, amtStr] = item.split(':');
    if (m && SCHEMA_LIMITS.MONTH_PATTERN.test(m)) {
      res.push({ m, amt: Number(amtStr) || 0 });
    }
  }
  return res;
}

export interface CloudLoadResult {
  exists: boolean;
  state: AppState | null;
}

export async function loadCloudWorkspace(uid: string): Promise<CloudLoadResult> {
  const basePath = `users/${uid}/societies/${DEFAULT_SOCIETY_ID}`;
  try {
    const socSnap = await getDoc(societyDocRef(uid));
    if (!socSnap.exists()) {
      return { exists: false, state: null };
    }

    const socData = socSnap.data();

    const flatsPath = `${basePath}/flats`;
    const vehiclesPath = `${basePath}/vehicles`;
    const paymentsPath = `${basePath}/payments`;
    const expensesPath = `${basePath}/expenses`;
    const reportsPath = `${basePath}/reports`;

    const [flatsSnap, vehiclesSnap, paymentsSnap, expensesSnap, reportsSnap] = await Promise.all([
      getDocs(query(collection(db, flatsPath), where('ownerId', '==', uid), limit(200))).catch(
        (e) => handleFirestoreError(e, OperationType.LIST, flatsPath)
      ),
      getDocs(query(collection(db, vehiclesPath), where('ownerId', '==', uid), limit(500))).catch(
        (e) => handleFirestoreError(e, OperationType.LIST, vehiclesPath)
      ),
      getDocs(query(collection(db, paymentsPath), where('ownerId', '==', uid), limit(2000))).catch(
        (e) => handleFirestoreError(e, OperationType.LIST, paymentsPath)
      ),
      getDocs(query(collection(db, expensesPath), where('ownerId', '==', uid), limit(500))).catch(
        (e) => handleFirestoreError(e, OperationType.LIST, expensesPath)
      ),
      getDocs(query(collection(db, reportsPath), where('ownerId', '==', uid), limit(120))).catch(
        (e) => handleFirestoreError(e, OperationType.LIST, reportsPath)
      ),
    ]);

    const paysByFlat: Record<string, PaymentRecord[]> = {};
    paymentsSnap.forEach((docSnap) => {
      const p = docSnap.data();
      const flatNo = String(p.flatNo || '');
      if (!paysByFlat[flatNo]) paysByFlat[flatNo] = [];
      paysByFlat[flatNo].push({
        id: docSnap.id,
        rc: String(p.rc || ''),
        month: String(p.month || ''),
        amt: Number(p.amt) || 0,
        tot: Number(p.tot) || 0,
        al: decodeAdvMonths(p.advMonths),
        adv: p.adv ? 1 : 0,
        extra: Number(p.extra) || 0,
        pen: Number(p.pen) || 0,
        mode: p.mode || 'Cash',
        date: String(p.date || ''),
        remark: String(p.remark || ''),
      });
    });

    const flatEntries: { order: number; flat: FlatRecord }[] = [];
    flatsSnap.forEach((docSnap) => {
      const f = docSnap.data();
      const no = String(f.no || '');
      flatEntries.push({
        order: Number(f.order) || 0,
        flat: {
          floor: Number(f.floor) || 1,
          no,
          name: String(f.name || ''),
          ph: String(f.ph || ''),
          type: f.type === 'Rented' ? 'Rented' : 'Owner',
          tn: String(f.tn || ''),
          tp: String(f.tp || ''),
          advRem: String(f.advRem || ''),
          pays: (paysByFlat[no] || []).sort((a, b) => a.date.localeCompare(b.date)),
        },
      });
    });
    flatEntries.sort((a, b) => a.order - b.order);

    const vehicles: VehicleRecord[] = [];
    vehiclesSnap.forEach((docSnap) => {
      const v = docSnap.data();
      vehicles.push({
        id: docSnap.id,
        flatNo: String(v.flatNo || ''),
        regNo: String(v.regNo || ''),
        vehicleType: String(v.vehicleType || '4-Wheeler'),
        model: String(v.model || ''),
        slot: String(v.slot || ''),
        contactPhone: String(v.contactPhone || ''),
        notes: String(v.notes || ''),
      });
    });

    const exp: ExpenseRecord[] = [];
    expensesSnap.forEach((docSnap) => {
      const e = docSnap.data();
      exp.push({
        id: docSnap.id,
        month: String(e.month || ''),
        title: String(e.title || ''),
        amt: Number(e.amt) || 0,
      });
    });

    const reps: Record<string, ReportSnapshotMeta> = {};
    reportsSnap.forEach((docSnap) => {
      const r = docSnap.data();
      reps[String(r.month || docSnap.id)] = {
        amt: Number(r.amt) || 0,
        saved: String(r.saved || ''),
        sig: String(r.sig || ''),
      };
    });

    const assembled = sanitizeState({
      set: {
        society: socData.society,
        amt: socData.amt,
        col: socData.col,
        month: socData.month,
        lang: socData.lang,
        pen: socData.pen,
        pdy: socData.pdy,
        v: 3,
        floor: socData.floor,
        instMode: socData.instMode,
        groupName: socData.groupName || '',
      },
      rc: socData.rc,
      exp,
      flats: flatEntries.map((x) => x.flat),
      vehicles,
      reps,
    });

    return { exists: true, state: assembled };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, basePath);
  }
}

export async function pushFullWorkspaceToCloud(uid: string, state: AppState): Promise<void> {
  const basePath = `users/${uid}/societies/${DEFAULT_SOCIETY_ID}`;
  const clean = sanitizeState(state);

  try {
    const existingSoc = await getDoc(societyDocRef(uid));
    const batch = writeBatch(db);

    const socPayload = {
      ownerId: uid,
      society: clean.set.society.slice(0, SCHEMA_LIMITS.SOCIETY_NAME_MAX) || 'E Block',
      amt: Number(clean.set.amt) || 0,
      col: (clean.set.col || '').slice(0, SCHEMA_LIMITS.COLLECTOR_NAME_MAX),
      month: clean.set.month,
      lang: clean.set.lang || 'en',
      pen: getPen(clean),
      pdy: getPdy(clean),
      rc: Number(clean.rc) || 0,
      floor: Number(clean.set.floor ?? 0),
      instMode: getInstMode(clean),
      groupName: (clean.set.groupName || '').slice(0, SCHEMA_LIMITS.GROUP_NAME_MAX),
      updatedAt: serverTimestamp(),
    };

    if (existingSoc.exists()) {
      batch.update(societyDocRef(uid), {
        society: socPayload.society,
        amt: socPayload.amt,
        col: socPayload.col,
        month: socPayload.month,
        lang: socPayload.lang,
        pen: socPayload.pen,
        pdy: socPayload.pdy,
        rc: socPayload.rc,
        floor: socPayload.floor,
        instMode: socPayload.instMode,
        groupName: socPayload.groupName,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(societyDocRef(uid), {
        ...socPayload,
        createdAt: serverTimestamp(),
      });
    }

    const existingFlatIds = new Set<string>();
    const existingVehIds: string[] = [];
    const existingPayIds: string[] = [];
    const existingExpIds: string[] = [];
    const existingRepIds = new Set<string>();

    if (existingSoc.exists()) {
      const [flSnap, vhSnap, pySnap, exSnap, rpSnap] = await Promise.all([
        getDocs(query(collection(db, `${basePath}/flats`), where('ownerId', '==', uid), limit(200))),
        getDocs(query(collection(db, `${basePath}/vehicles`), where('ownerId', '==', uid), limit(500))),
        getDocs(query(collection(db, `${basePath}/payments`), where('ownerId', '==', uid), limit(2000))),
        getDocs(query(collection(db, `${basePath}/expenses`), where('ownerId', '==', uid), limit(500))),
        getDocs(query(collection(db, `${basePath}/reports`), where('ownerId', '==', uid), limit(120))),
      ]);
      flSnap.forEach((d) => existingFlatIds.add(d.id));
      vhSnap.forEach((d) => existingVehIds.push(d.id));
      pySnap.forEach((d) => existingPayIds.push(d.id));
      exSnap.forEach((d) => existingExpIds.push(d.id));
      rpSnap.forEach((d) => existingRepIds.add(d.id));
    }

    const activeFlatIds = new Set<string>();
    clean.flats.forEach((f, idx) => {
      const fId = flatDocId(f.no);
      activeFlatIds.add(fId);
      const ref = doc(db, `${basePath}/flats`, fId);
      if (existingFlatIds.has(fId)) {
        batch.update(ref, {
          order: idx,
          floor: Math.max(1, Math.min(50, Number(f.floor) || 1)),
          no: f.no.slice(0, SCHEMA_LIMITS.FLAT_NO_MAX),
          name: (f.name || '').slice(0, SCHEMA_LIMITS.PERSON_NAME_MAX),
          ph: (f.ph || '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
          type: f.type === 'Rented' ? 'Rented' : 'Owner',
          tn: (f.tn || '').slice(0, SCHEMA_LIMITS.PERSON_NAME_MAX),
          tp: (f.tp || '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
          advRem: (f.advRem || '').slice(0, 10),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          ownerId: uid,
          order: idx,
          floor: Math.max(1, Math.min(50, Number(f.floor) || 1)),
          no: f.no.slice(0, SCHEMA_LIMITS.FLAT_NO_MAX),
          name: (f.name || '').slice(0, SCHEMA_LIMITS.PERSON_NAME_MAX),
          ph: (f.ph || '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
          type: f.type === 'Rented' ? 'Rented' : 'Owner',
          tn: (f.tn || '').slice(0, SCHEMA_LIMITS.PERSON_NAME_MAX),
          tp: (f.tp || '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
          advRem: (f.advRem || '').slice(0, 10),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    // Remove flats that no longer exist
    existingFlatIds.forEach((oldFId) => {
      if (!activeFlatIds.has(oldFId)) {
        batch.delete(doc(db, `${basePath}/flats`, oldFId));
      }
    });

    await batch.commit();

    const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];

    for (const oldVid of existingVehIds) {
      ops.push((b) => b.delete(doc(db, `${basePath}/vehicles`, oldVid)));
    }
    for (const oldPid of existingPayIds) {
      ops.push((b) => b.delete(doc(db, `${basePath}/payments`, oldPid)));
    }
    for (const oldEid of existingExpIds) {
      ops.push((b) => b.delete(doc(db, `${basePath}/expenses`, oldEid)));
    }

    clean.vehicles.forEach((v, vIdx) => {
      const vId = safeDocId(v.id || vIdx, 'veh');
      ops.push((b) =>
        b.set(doc(db, `${basePath}/vehicles`, vId), {
          ownerId: uid,
          flatNo: v.flatNo.slice(0, SCHEMA_LIMITS.FLAT_NO_MAX),
          regNo: v.regNo.slice(0, SCHEMA_LIMITS.VEHICLE_REG_MAX),
          vehicleType: (v.vehicleType || '4-Wheeler').slice(0, SCHEMA_LIMITS.VEHICLE_TYPE_MAX),
          model: (v.model || '').slice(0, SCHEMA_LIMITS.VEHICLE_MODEL_MAX),
          slot: (v.slot || '').slice(0, SCHEMA_LIMITS.VEHICLE_SLOT_MAX),
          contactPhone: (v.contactPhone || '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
          notes: (v.notes || '').slice(0, SCHEMA_LIMITS.VEHICLE_NOTES_MAX),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    clean.flats.forEach((f) => {
      f.pays.forEach((p, pIdx) => {
        const pId = safeDocId(`${p.id}_${pIdx}`, 'pay');
        ops.push((b) =>
          b.set(doc(db, `${basePath}/payments`, pId), {
            ownerId: uid,
            flatNo: f.no.slice(0, SCHEMA_LIMITS.FLAT_NO_MAX),
            rc: (p.rc || 'EB').slice(0, SCHEMA_LIMITS.RECEIPT_NO_MAX),
            month: p.month,
            amt: Number(p.amt) || 0,
            tot: Number(p.tot != null ? p.tot : p.amt) || 0,
            adv: Boolean(p.adv),
            advMonths: encodeAdvMonths(p.al),
            extra: Number(p.extra) || 0,
            pen: Number(p.pen) || 0,
            mode: p.mode,
            date: p.date,
            remark: (p.remark || '').slice(0, SCHEMA_LIMITS.REMARK_MAX),
            createdAt: serverTimestamp(),
          })
        );
      });
    });

    clean.exp.forEach((e, eIdx) => {
      const eId = safeDocId(`${e.id}_${eIdx}`, 'exp');
      ops.push((b) =>
        b.set(doc(db, `${basePath}/expenses`, eId), {
          ownerId: uid,
          month: e.month,
          title: e.title.slice(0, SCHEMA_LIMITS.EXPENSE_TITLE_MAX) || 'Expense',
          amt: Math.max(1, Number(e.amt) || 1),
          createdAt: serverTimestamp(),
        })
      );
    });

    Object.entries(clean.reps || {}).forEach(([monthKey, rep]) => {
      if (!SCHEMA_LIMITS.MONTH_PATTERN.test(monthKey)) return;
      const ref = doc(db, `${basePath}/reports`, monthKey);
      if (existingRepIds.has(monthKey)) {
        ops.push((b) =>
          b.update(ref, {
            amt: Number(rep.amt) || 0,
            saved: (rep.saved || new Date().toISOString()).slice(0, 40),
            sig: (rep.sig || '').slice(0, SCHEMA_LIMITS.SIG_MAX),
            updatedAt: serverTimestamp(),
          })
        );
      } else {
        ops.push((b) =>
          b.set(ref, {
            ownerId: uid,
            month: monthKey,
            amt: Number(rep.amt) || 0,
            saved: (rep.saved || new Date().toISOString()).slice(0, 40),
            sig: (rep.sig || '').slice(0, SCHEMA_LIMITS.SIG_MAX),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
    });

    for (let i = 0; i < ops.length; i += 400) {
      const chunkBatch = writeBatch(db);
      ops.slice(i, i + 400).forEach((fn) => fn(chunkBatch));
      await chunkBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, basePath);
  }
}

export async function syncSocietySettings(uid: string, state: AppState): Promise<void> {
  const path = `users/${uid}/societies/${DEFAULT_SOCIETY_ID}`;
  try {
    await updateDoc(societyDocRef(uid), {
      society: (state.set.society || 'E Block').slice(0, SCHEMA_LIMITS.SOCIETY_NAME_MAX),
      amt: Math.max(0, Math.min(1000000, Number(state.set.amt) || 0)),
      col: (state.set.col || '').slice(0, SCHEMA_LIMITS.COLLECTOR_NAME_MAX),
      month: state.set.month,
      lang: state.set.lang || 'en',
      pen: getPen(state),
      pdy: getPdy(state),
      floor: Math.max(0, Math.min(50, Number(state.set.floor ?? 0))),
      instMode: getInstMode(state),
      groupName: (state.set.groupName || '').slice(0, SCHEMA_LIMITS.GROUP_NAME_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncAddFlats(
  uid: string,
  newFlats: FlatRecord[],
  startOrder: number
): Promise<void> {
  const basePath = `users/${uid}/societies/${DEFAULT_SOCIETY_ID}/flats`;
  try {
    const batch = writeBatch(db);
    newFlats.forEach((f, idx) => {
      const fId = flatDocId(f.no);
      batch.set(doc(db, basePath, fId), {
        ownerId: uid,
        order: startOrder + idx,
        floor: Math.max(1, Math.min(50, Number(f.floor) || 1)),
        no: f.no.slice(0, SCHEMA_LIMITS.FLAT_NO_MAX),
        name: (f.name || '').slice(0, SCHEMA_LIMITS.PERSON_NAME_MAX),
        ph: (f.ph || '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
        type: f.type === 'Rented' ? 'Rented' : 'Owner',
        tn: (f.tn || '').slice(0, SCHEMA_LIMITS.PERSON_NAME_MAX),
        tp: (f.tp || '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
        advRem: (f.advRem || '').slice(0, 10),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, basePath);
  }
}

export async function syncFlatDetails(uid: string, flat: FlatRecord): Promise<void> {
  const fId = flatDocId(flat.no);
  const path = `users/${uid}/societies/${DEFAULT_SOCIETY_ID}/flats/${fId}`;
  try {
    await updateDoc(doc(db, path), {
      floor: Math.max(1, Math.min(50, Number(flat.floor) || 1)),
      no: flat.no.slice(0, SCHEMA_LIMITS.FLAT_NO_MAX),
      name: (flat.name || '').slice(0, SCHEMA_LIMITS.PERSON_NAME_MAX),
      ph: (flat.ph || '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
      type: flat.type === 'Rented' ? 'Rented' : 'Owner',
      tn: (flat.tn || '').slice(0, SCHEMA_LIMITS.PERSON_NAME_MAX),
      tp: (flat.tp || '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncDeleteFlat(uid: string, flatNo: string): Promise<void> {
  const fId = flatDocId(flatNo);
  const path = `users/${uid}/societies/${DEFAULT_SOCIETY_ID}/flats/${fId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncFlatAdvRem(uid: string, flatNo: string, advRem: string): Promise<void> {
  const fId = flatDocId(flatNo);
  const path = `users/${uid}/societies/${DEFAULT_SOCIETY_ID}/flats/${fId}`;
  try {
    await updateDoc(doc(db, path), {
      advRem: advRem.slice(0, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncUpsertVehicle(uid: string, vehicle: VehicleRecord): Promise<void> {
  const vId = safeDocId(vehicle.id, 'veh');
  const path = `users/${uid}/societies/${DEFAULT_SOCIETY_ID}/vehicles/${vId}`;
  try {
    const ref = doc(db, path);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        flatNo: vehicle.flatNo.slice(0, SCHEMA_LIMITS.FLAT_NO_MAX),
        regNo: vehicle.regNo.slice(0, SCHEMA_LIMITS.VEHICLE_REG_MAX),
        vehicleType: (vehicle.vehicleType || '4-Wheeler').slice(0, SCHEMA_LIMITS.VEHICLE_TYPE_MAX),
        model: (vehicle.model || '').slice(0, SCHEMA_LIMITS.VEHICLE_MODEL_MAX),
        slot: (vehicle.slot || '').slice(0, SCHEMA_LIMITS.VEHICLE_SLOT_MAX),
        contactPhone: (vehicle.contactPhone || '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
        notes: (vehicle.notes || '').slice(0, SCHEMA_LIMITS.VEHICLE_NOTES_MAX),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        flatNo: vehicle.flatNo.slice(0, SCHEMA_LIMITS.FLAT_NO_MAX),
        regNo: vehicle.regNo.slice(0, SCHEMA_LIMITS.VEHICLE_REG_MAX),
        vehicleType: (vehicle.vehicleType || '4-Wheeler').slice(0, SCHEMA_LIMITS.VEHICLE_TYPE_MAX),
        model: (vehicle.model || '').slice(0, SCHEMA_LIMITS.VEHICLE_MODEL_MAX),
        slot: (vehicle.slot || '').slice(0, SCHEMA_LIMITS.VEHICLE_SLOT_MAX),
        contactPhone: (vehicle.contactPhone || '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
        notes: (vehicle.notes || '').slice(0, SCHEMA_LIMITS.VEHICLE_NOTES_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncDeleteVehicle(uid: string, vehicleId: string): Promise<void> {
  const vId = safeDocId(vehicleId, 'veh');
  const path = `users/${uid}/societies/${DEFAULT_SOCIETY_ID}/vehicles/${vId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncPaymentEntries(
  uid: string,
  newRc: number,
  flatNo: string,
  entries: PaymentRecord[]
): Promise<void> {
  const basePath = `users/${uid}/societies/${DEFAULT_SOCIETY_ID}`;
  try {
    const batch = writeBatch(db);
    batch.update(societyDocRef(uid), {
      rc: newRc,
      updatedAt: serverTimestamp(),
    });

    for (const p of entries) {
      const pId = safeDocId(p.id, 'pay');
      batch.set(doc(db, `${basePath}/payments`, pId), {
        ownerId: uid,
        flatNo: flatNo.slice(0, SCHEMA_LIMITS.FLAT_NO_MAX),
        rc: p.rc.slice(0, SCHEMA_LIMITS.RECEIPT_NO_MAX),
        month: p.month,
        amt: Number(p.amt) || 0,
        tot: Number(p.tot != null ? p.tot : p.amt) || 0,
        adv: Boolean(p.adv),
        advMonths: encodeAdvMonths(p.al),
        extra: Number(p.extra) || 0,
        pen: Number(p.pen) || 0,
        mode: p.mode,
        date: p.date,
        remark: (p.remark || '').slice(0, SCHEMA_LIMITS.REMARK_MAX),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${basePath}/payments`);
  }
}

export async function syncDeleteReceipt(uid: string, rc: string): Promise<void> {
  const paymentsPath = `users/${uid}/societies/${DEFAULT_SOCIETY_ID}/payments`;
  try {
    const snap = await getDocs(
      query(
        collection(db, paymentsPath),
        where('ownerId', '==', uid),
        where('rc', '==', rc),
        limit(50)
      )
    );
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.forEach((docSnap) => batch.delete(docSnap.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, paymentsPath);
  }
}

export async function syncAddExpense(uid: string, expense: ExpenseRecord): Promise<void> {
  const eId = safeDocId(expense.id, 'exp');
  const path = `users/${uid}/societies/${DEFAULT_SOCIETY_ID}/expenses/${eId}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      month: expense.month,
      title: expense.title.slice(0, SCHEMA_LIMITS.EXPENSE_TITLE_MAX),
      amt: Math.max(1, Number(expense.amt) || 1),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncDeleteExpense(uid: string, expenseId: string | number): Promise<void> {
  const eId = safeDocId(expenseId, 'exp');
  const path = `users/${uid}/societies/${DEFAULT_SOCIETY_ID}/expenses/${eId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncSaveReport(
  uid: string,
  month: string,
  snap: ReportSnapshotMeta
): Promise<void> {
  const path = `users/${uid}/societies/${DEFAULT_SOCIETY_ID}/reports/${month}`;
  try {
    const ref = doc(db, path);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        amt: Number(snap.amt) || 0,
        saved: snap.saved.slice(0, 40),
        sig: snap.sig.slice(0, SCHEMA_LIMITS.SIG_MAX),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        month,
        amt: Number(snap.amt) || 0,
        saved: snap.saved.slice(0, 40),
        sig: snap.sig.slice(0, SCHEMA_LIMITS.SIG_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
