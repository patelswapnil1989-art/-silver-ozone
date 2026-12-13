import React, { useMemo, useState } from 'react';
import {
  Bike,
  Car,
  Copy,
  Edit3,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AppState,
  FlatRecord,
  ParkingScenario,
  PRESET_VEHICLE_TYPES,
  SCHEMA_LIMITS,
  VehicleRecord,
} from '../types';
import {
  buildParkingMessage,
  displayResidentName,
  getVehicleDialPhone,
  getVehicleWhatsAppPhone,
  openWhatsAppDirectMessage,
  openWhatsAppGroupMessage,
  PARKING_SCENARIO_LABELS,
} from '../lib/maintenance';

interface VehicleDirectoryProps {
  state: AppState;
  onSaveVehicle: (vehicle: VehicleRecord) => void;
  onDeleteVehicle: (vehicleId: string) => void;
  onManageFlats: () => void;
  onToast: (msg: string) => void;
}

const SCENARIOS: ParkingScenario[] = [
  'move_car',
  'wrong_slot',
  'lights_window',
  'cleaning_shift',
  'adjust_parking',
  'custom',
];

export const VehicleDirectory: React.FC<VehicleDirectoryProps> = ({
  state,
  onSaveVehicle,
  onDeleteVehicle,
  onManageFlats,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [editingVehicle, setEditingVehicle] = useState<VehicleRecord | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Polite Parking Message Composer state
  const [msgTarget, setMsgTarget] = useState<{
    vehicle: VehicleRecord;
    defaultMode: 'direct' | 'group';
  } | null>(null);

  const flatByNo = useMemo(() => {
    const map: Record<string, FlatRecord> = {};
    for (const f of state.flats) map[f.no] = f;
    return map;
  }, [state.flats]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(['2-Wheeler', '4-Wheeler']);
    for (const v of state.vehicles) {
      if (v.vehicleType) set.add(v.vehicleType);
    }
    return ['All', ...Array.from(set)];
  }, [state.vehicles]);

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.vehicles.filter((v) => {
      if (typeFilter !== 'All' && v.vehicleType !== typeFilter) return false;
      if (!q) return true;
      const flat = flatByNo[v.flatNo];
      const resident = flat ? displayResidentName(flat) : '';
      const haystack = [
        v.regNo,
        v.flatNo,
        v.vehicleType,
        v.model,
        v.slot,
        v.contactPhone,
        v.notes,
        resident,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [state.vehicles, search, typeFilter, flatByNo]);

  const openAdd = () => {
    setEditingVehicle(null);
    setShowAddForm(true);
  };

  const openEdit = (v: VehicleRecord) => {
    setEditingVehicle(v);
    setShowAddForm(true);
  };

  const isTwoWheeler = (vt: string) =>
    /2-?wheel|bike|scoot|cycle|activa|moto/i.test(vt);

  return (
    <div className="space-y-4">
      {/* Header + Add Vehicle Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            Vehicle &amp; Parking Directory
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track 2-wheelers, 4-wheelers, and extra vehicles · Call or send polite parking
            requests via Direct WhatsApp or WhatsApp Group
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Vehicle
        </button>
      </div>

      {/* Search & Vehicle Type Filter */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 sm:p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by plate number (e.g. 1234), flat, model, slot, or resident…"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {availableCategories.map((cat) => {
            const active = typeFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setTypeFilter(cat)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-800 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Vehicle List or Empty State */}
      {state.vehicles.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 py-12 px-5 text-center">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
            <Car className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            No vehicles added yet
          </h3>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Add resident 2-wheelers, 4-wheelers, or custom vehicle types manually so you
            can quickly call owners or send polite move-car &amp; parking notices to Direct
            WhatsApp or the Society WhatsApp Group.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {state.flats.length === 0 && (
              <button
                type="button"
                onClick={onManageFlats}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Add Floors &amp; Flats First
              </button>
            )}
            <button
              type="button"
              onClick={openAdd}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add First Vehicle
            </button>
          </div>
        </div>
      ) : filteredVehicles.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 py-10 px-4 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No vehicles matched &ldquo;{search}&rdquo;.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredVehicles.map((v) => {
            const flat = flatByNo[v.flatNo];
            const resident = flat ? displayResidentName(flat) : '';
            const dialPhone = getVehicleDialPhone(v, flat);
            const twoW = isTwoWheeler(v.vehicleType);

            return (
              <div
                key={v.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-blue-800 dark:text-blue-400 flex items-center justify-center shrink-0">
                      {twoW ? <Bike className="w-5 h-5" /> : <Car className="w-5 h-5" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-num font-bold text-base text-slate-900 dark:text-white tracking-tight">
                          {v.regNo}
                        </span>
                        <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                          Flat {v.flatNo}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        <span>{v.vehicleType}</span>
                        {v.model && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{v.model}</span>
                          </>
                        )}
                        {v.slot && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-medium">Slot {v.slot}</span>
                          </>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {resident ? resident : 'Resident name not added'}
                        {dialPhone && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-num">{dialPhone}</span>
                          </>
                        )}
                      </div>
                      {v.notes && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          Note: {v.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      aria-label={`Edit ${v.regNo}`}
                      className="min-w-[34px] min-h-[34px] rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirmDeleteId !== v.id) {
                          setConfirmDeleteId(v.id);
                          return;
                        }
                        onDeleteVehicle(v.id);
                        setConfirmDeleteId(null);
                      }}
                      aria-label={`Delete ${v.regNo}`}
                      className="min-w-[34px] min-h-[34px] px-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50 flex items-center justify-center text-xs font-semibold cursor-pointer"
                    >
                      {confirmDeleteId === v.id ? 'Sure?' : <Trash2 className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Quick Call + Direct WhatsApp + WhatsApp Group Actions */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {dialPhone ? (
                    <a
                      href={`tel:${dialPhone}`}
                      className="min-h-[40px] px-2.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-blue-800 dark:text-blue-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      Call
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onToast('Add mobile number in Vehicle Edit or Flat Details to call');
                        openEdit(v);
                      }}
                      className="min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      Add Phone
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setMsgTarget({ vehicle: v, defaultMode: 'direct' })}
                    className="min-h-[40px] px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    Direct WA
                  </button>

                  <button
                    type="button"
                    onClick={() => setMsgTarget({ vehicle: v, defaultMode: 'group' })}
                    className="min-h-[40px] px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    WA Group
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Vehicle Modal */}
      {showAddForm && (
        <VehicleFormModal
          flats={state.flats}
          initial={editingVehicle}
          onClose={() => {
            setShowAddForm(false);
            setEditingVehicle(null);
          }}
          onSave={(veh) => {
            onSaveVehicle(veh);
            setShowAddForm(false);
            setEditingVehicle(null);
          }}
          onToast={onToast}
        />
      )}

      {/* Polite Parking Message Composer Modal */}
      {msgTarget && (
        <ParkingMessageModal
          state={state}
          vehicle={msgTarget.vehicle}
          flat={flatByNo[msgTarget.vehicle.flatNo]}
          defaultMode={msgTarget.defaultMode}
          onClose={() => setMsgTarget(null)}
          onToast={onToast}
        />
      )}
    </div>
  );
};

/* ==================== Add / Edit Vehicle Modal ==================== */
interface VehicleFormModalProps {
  flats: FlatRecord[];
  initial: VehicleRecord | null;
  onClose: () => void;
  onSave: (v: VehicleRecord) => void;
  onToast: (msg: string) => void;
}

const VehicleFormModal: React.FC<VehicleFormModalProps> = ({
  flats,
  initial,
  onClose,
  onSave,
  onToast,
}) => {
  const initialIsPreset = initial
    ? (PRESET_VEHICLE_TYPES as readonly string[]).includes(initial.vehicleType)
    : true;

  const [flatNo, setFlatNo] = useState(initial?.flatNo || flats[0]?.no || '');
  const [regNo, setRegNo] = useState(initial?.regNo || '');
  const [selectedPreset, setSelectedPreset] = useState<string>(
    initial ? (initialIsPreset ? initial.vehicleType : '__custom__') : '4-Wheeler'
  );
  const [customType, setCustomType] = useState(
    initial && !initialIsPreset ? initial.vehicleType : ''
  );
  const [model, setModel] = useState(initial?.model || '');
  const [slot, setSlot] = useState(initial?.slot || '');
  const [contactPhone, setContactPhone] = useState(initial?.contactPhone || '');
  const [notes, setNotes] = useState(initial?.notes || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedFlat = flatNo.trim().slice(0, SCHEMA_LIMITS.FLAT_NO_MAX);
    const cleanedReg = regNo.trim().toUpperCase().slice(0, SCHEMA_LIMITS.VEHICLE_REG_MAX);
    const finalType =
      selectedPreset === '__custom__'
        ? customType.trim().slice(0, SCHEMA_LIMITS.VEHICLE_TYPE_MAX)
        : selectedPreset;

    if (!cleanedFlat) {
      onToast('Enter or select a flat number');
      return;
    }
    if (!cleanedReg) {
      onToast('Enter vehicle registration / plate number');
      return;
    }
    if (!finalType) {
      onToast('Enter custom vehicle type');
      return;
    }

    onSave({
      id: initial?.id || `veh_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      flatNo: cleanedFlat,
      regNo: cleanedReg,
      vehicleType: finalType,
      model: model.trim().slice(0, SCHEMA_LIMITS.VEHICLE_MODEL_MAX),
      slot: slot.trim().slice(0, SCHEMA_LIMITS.VEHICLE_SLOT_MAX),
      contactPhone: contactPhone.trim().slice(0, SCHEMA_LIMITS.PHONE_MAX),
      notes: notes.trim().slice(0, SCHEMA_LIMITS.VEHICLE_NOTES_MAX),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {initial ? `Edit Vehicle · ${initial.regNo}` : 'Add Vehicle Details'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select 2-Wheeler, 4-Wheeler, EV, or enter a custom type manually
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Flat number
              </label>
              {flats.length > 0 ? (
                <select
                  value={flatNo}
                  onChange={(e) => setFlatNo(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {flats.map((f) => (
                    <option key={f.no} value={f.no}>
                      {f.no}
                      {f.name ? ` · ${f.name}` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.FLAT_NO_MAX}
                  value={flatNo}
                  onChange={(e) => setFlatNo(e.target.value)}
                  placeholder="e.g. E 101"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Vehicle number plate
              </label>
              <input
                type="text"
                required
                maxLength={SCHEMA_LIMITS.VEHICLE_REG_MAX}
                value={regNo}
                onChange={(e) => setRegNo(e.target.value.toUpperCase())}
                placeholder="e.g. GJ-01-AB-1234"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-num uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Vehicle Category Presets + Custom Manual Option */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Vehicle type (2-Wheeler / 4-Wheeler / Manual)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_VEHICLE_TYPES.map((vt) => (
                <button
                  key={vt}
                  type="button"
                  onClick={() => setSelectedPreset(vt)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    selectedPreset === vt
                      ? 'bg-blue-800 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {vt}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSelectedPreset('__custom__')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selectedPreset === '__custom__'
                    ? 'bg-blue-800 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                + Custom Manual
              </button>
            </div>

            {selectedPreset === '__custom__' && (
              <input
                type="text"
                required
                maxLength={SCHEMA_LIMITS.VEHICLE_TYPE_MAX}
                value={customType}
                onChange={(e) => setCustomType(e.target.value)}
                placeholder="Type custom vehicle category (e.g. 3-Wheeler, SUV, Tempo, Guest Car)"
                className="mt-2 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Model &amp; color (optional)
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.VEHICLE_MODEL_MAX}
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="e.g. White Swift, Black Activa"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Parking slot (optional)
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.VEHICLE_SLOT_MAX}
                value={slot}
                onChange={(e) => setSlot(e.target.value)}
                placeholder="e.g. P-12, Basement B1"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Contact mobile for Call / WA (optional)
              </label>
              <input
                type="tel"
                inputMode="tel"
                maxLength={SCHEMA_LIMITS.PHONE_MAX}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Defaults to flat mobile"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Notes / sticker no (optional)
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.VEHICLE_NOTES_MAX}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Sticker #08, Extra vehicle"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
            >
              {initial ? 'Save Changes' : 'Save Vehicle'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ==================== Polite Parking Message Composer Modal ==================== */
interface ParkingMessageModalProps {
  state: AppState;
  vehicle: VehicleRecord;
  flat?: FlatRecord;
  defaultMode: 'direct' | 'group';
  onClose: () => void;
  onToast: (msg: string) => void;
}

const ParkingMessageModal: React.FC<ParkingMessageModalProps> = ({
  state,
  vehicle,
  flat,
  defaultMode,
  onClose,
  onToast,
}) => {
  const [scenario, setScenario] = useState<ParkingScenario>('move_car');
  const [targetMode, setTargetMode] = useState<'direct' | 'group'>(defaultMode);
  const [customText, setCustomText] = useState('');

  const dialPhone = getVehicleDialPhone(vehicle, flat);
  const waPhone = getVehicleWhatsAppPhone(vehicle, flat);

  const generatedMessage = useMemo(
    () =>
      buildParkingMessage(
        state,
        vehicle,
        flat,
        scenario,
        targetMode === 'group',
        customText
      ),
    [state, vehicle, flat, scenario, targetMode, customText]
  );

  const [editedMessage, setEditedMessage] = useState<string | null>(null);
  const finalMessage = editedMessage !== null ? editedMessage : generatedMessage;

  const handleSelectScenario = (sc: ParkingScenario) => {
    setScenario(sc);
    setEditedMessage(null);
  };

  const handleSelectTarget = (mode: 'direct' | 'group') => {
    setTargetMode(mode);
    setEditedMessage(null);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(finalMessage);
      onToast('Polite message copied');
    } catch {
      onToast('Could not copy automatically');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Polite Vehicle Message · {vehicle.regNo}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Flat {vehicle.flatNo} · {vehicle.vehicleType}
              {vehicle.model ? ` (${vehicle.model})` : ''}
              {dialPhone ? ` · ${dialPhone}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-4">
          {/* Recipient Mode Switch */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => handleSelectTarget('direct')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                targetMode === 'direct'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Direct WhatsApp
            </button>
            <button
              type="button"
              onClick={() => handleSelectTarget('group')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                targetMode === 'group'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Society WhatsApp Group
            </button>
          </div>

          {/* Preset Polite Scenarios */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Select polite situation
            </label>
            <div className="grid grid-cols-2 gap-2">
              {SCENARIOS.map((sc) => {
                const active = scenario === sc;
                return (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => handleSelectScenario(sc)}
                    className={`text-left rounded-xl p-2.5 border text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 text-blue-900 dark:text-blue-200 font-semibold'
                        : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    {PARKING_SCENARIO_LABELS[sc].label}
                  </button>
                );
              })}
            </div>
          </div>

          {scenario === 'custom' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Custom note
              </label>
              <input
                type="text"
                value={customText}
                onChange={(e) => {
                  setCustomText(e.target.value);
                  setEditedMessage(null);
                }}
                placeholder="Type your polite request here…"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          {/* Editable Polite Message Preview */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Message preview (editable)
              </label>
              <button
                type="button"
                onClick={handleCopy}
                className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy
              </button>
            </div>
            <textarea
              rows={7}
              value={finalMessage}
              onChange={(e) => setEditedMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {/* Action Buttons: Call, Direct WhatsApp, WhatsApp Group */}
          <div className="flex flex-wrap gap-2 pt-1">
            {dialPhone && (
              <a
                href={`tel:${dialPhone}`}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Phone className="w-4 h-4" />
                Call
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                if (!waPhone) {
                  onToast('No phone saved — opening WhatsApp contact picker');
                }
                const directText =
                  targetMode === 'direct'
                    ? finalMessage
                    : buildParkingMessage(state, vehicle, flat, scenario, false, customText);
                openWhatsAppDirectMessage(waPhone, directText);
              }}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              Direct WhatsApp
            </button>
            <button
              type="button"
              onClick={() => {
                const groupText =
                  targetMode === 'group'
                    ? finalMessage
                    : buildParkingMessage(state, vehicle, flat, scenario, true, customText);
                openWhatsAppGroupMessage(groupText);
              }}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4" />
              WhatsApp Group
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
