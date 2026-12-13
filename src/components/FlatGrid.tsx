import React, { useRef } from 'react';
import { SlidersHorizontal, CheckCircle2, Clock, Plus, Building2 } from 'lucide-react';
import { AppState, FlatRecord } from '../types';
import {
  calc,
  floorOrdinal,
  floorShortLabel,
  fmt,
  getUniqueFloors,
  mshort,
  shortFlatName,
} from '../lib/maintenance';

interface FlatGridProps {
  state: AppState;
  totalPaidCount: number;
  onSelectFloor: (floor: number, scrollTop?: boolean) => void;
  onFlatTap: (index: number) => void;
  onFlatDetails: (index: number) => void;
  onManageFlats: () => void;
}

export const FlatGrid: React.FC<FlatGridProps> = ({
  state,
  totalPaidCount,
  onSelectFloor,
  onFlatTap,
  onFlatDetails,
  onManageFlats,
}) => {
  const m = state.set.month;
  const floors = getUniqueFloors(state.flats);
  const rawFloor = state.set.floor ?? 0;
  const curF = rawFloor !== 0 && floors.includes(rawFloor) ? rawFloor : 0;

  const floorBarRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const didLongPressRef = useRef(false);

  const vehicleCountByFlat = React.useMemo(() => {
    const map: Record<string, number> = {};
    for (const v of state.vehicles) {
      map[v.flatNo] = (map[v.flatNo] || 0) + 1;
    }
    return map;
  }, [state.vehicles]);

  const getFlatsOnFloor = (fl: number) => {
    const items: { flat: FlatRecord; index: number }[] = [];
    state.flats.forEach((flat, index) => {
      if ((flat.floor || 1) === fl) items.push({ flat, index });
    });
    return items;
  };

  const getFloorStats = (fl: number) => {
    const items = getFlatsOnFloor(fl);
    let np = 0;
    let col = 0;
    for (const { flat } of items) {
      const c = calc(state, flat, m);
      if (c.st === 'p' || c.st === 'a') np++;
      col += c.cash + c.extra + c.pen;
    }
    return { np, total: items.length, col, items };
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handlePointerDown = (index: number) => {
    didLongPressRef.current = false;
    clearLongPress();
    longPressTimerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      if (navigator.vibrate) {
        try {
          navigator.vibrate(30);
        } catch {
          // ignore
        }
      }
      onFlatDetails(index);
    }, 550);
  };

  const handleTileClick = (index: number) => {
    clearLongPress();
    if (didLongPressRef.current) {
      didLongPressRef.current = false;
      return;
    }
    onFlatTap(index);
  };

  const handleFloorChange = (fl: number, scroll = false) => {
    onSelectFloor(fl, scroll);
    if (scroll && floorBarRef.current) {
      floorBarRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const getTileClasses = (st: string, isRented: boolean) => {
    if (st === 'a') {
      return 'bg-gradient-to-b from-violet-50 to-violet-100/95 dark:from-violet-950/90 dark:to-violet-900/75 border-violet-400 dark:border-violet-500/70 border-b-violet-700 dark:border-b-violet-400 text-slate-900 dark:text-violet-50 shadow-sm';
    }
    if (st === 'p') {
      return 'bg-gradient-to-b from-emerald-50 to-emerald-100/95 dark:from-emerald-950/90 dark:to-emerald-900/75 border-emerald-400 dark:border-emerald-500/70 border-b-emerald-700 dark:border-b-emerald-400 text-slate-900 dark:text-emerald-50 shadow-sm';
    }
    if (st === 'h') {
      return 'bg-gradient-to-b from-amber-50 to-amber-100/95 dark:from-amber-950/85 dark:to-amber-900/70 border-amber-400 dark:border-amber-500/70 border-b-amber-700 dark:border-b-amber-400 text-slate-900 dark:text-amber-50 shadow-sm';
    }
    if (isRented) {
      return 'bg-gradient-to-b from-sky-50 to-sky-100/95 dark:from-sky-950/90 dark:to-sky-900/75 border-sky-400 dark:border-sky-500/70 border-b-sky-700 dark:border-b-sky-400 text-slate-900 dark:text-sky-50 shadow-sm';
    }
    return 'bg-gradient-to-b from-rose-50 to-rose-100/95 dark:from-rose-950/85 dark:to-rose-900/70 border-rose-400 dark:border-rose-500/70 border-b-rose-700 dark:border-b-rose-400 text-slate-900 dark:text-rose-50 shadow-sm';
  };

  const getStatusTextClasses = (st: string, isRented: boolean) => {
    if (st === 'a') return 'text-violet-700 dark:text-violet-200';
    if (st === 'p') return 'text-emerald-700 dark:text-emerald-200';
    if (st === 'h') return 'text-amber-800 dark:text-amber-200';
    if (isRented) return 'text-sky-800 dark:text-sky-200';
    return 'text-rose-700 dark:text-rose-200';
  };

  if (state.flats.length === 0) {
    return (
      <div className="py-10 px-4 text-center">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
          <Building2 className="w-6 h-6" />
        </div>
        <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
          Add Your Floors &amp; Flat Numbers
        </h3>
        <p className="mt-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          No pre-filled names or numbers are stored. Create your society&apos;s floors and
          flat numbers manually, then optionally add owner, tenant, or vehicle info anytime.
        </p>
        <button
          type="button"
          onClick={onManageFlats}
          className="mt-5 min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Floor &amp; Flats
        </button>
      </div>
    );
  }

  const renderFlatBox = (f: FlatRecord, idx: number, enlarged: boolean) => {
    const c = calc(state, f, m);
    const isRented = f.type === 'Rented';
    const vehCount = vehicleCountByFlat[f.no] || 0;
    const statusLabel =
      c.st === 'a'
        ? `Adv${c.ahead ? ` → ${mshort(c.ahead)}` : ''}`
        : c.st === 'p'
          ? c.adv
            ? `Adv ${fmt(c.adv)}`
            : `✓ ${fmt(c.paid)}`
          : c.st === 'h'
            ? `Due ${fmt(c.due)}`
            : `Due ${fmt(state.set.amt)}`;

    const displayName = enlarged ? f.name.trim() : shortFlatName(f.name);

    return (
      <div
        key={`${f.floor}_${f.no}_${idx}`}
        role="button"
        tabIndex={0}
        onPointerDown={() => handlePointerDown(idx)}
        onPointerUp={clearLongPress}
        onPointerLeave={clearLongPress}
        onPointerCancel={clearLongPress}
        onClick={() => handleTileClick(idx)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onFlatTap(idx);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onFlatDetails(idx);
        }}
        className={`flat-tile relative overflow-hidden rounded-2xl border border-b-4 text-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${getTileClasses(
          c.st,
          isRented
        )} ${
          enlarged
            ? isRented
              ? 'min-h-[132px] pt-7 pb-3.5 px-3'
              : 'min-h-[132px] py-4 px-3'
            : isRented
              ? 'min-h-[108px] pt-6 pb-2.5 px-1.5 sm:px-2.5'
              : 'min-h-[108px] py-3 px-1.5 sm:px-2.5'
        }`}
      >
        {isRented && (
          <div className="absolute top-0 inset-x-0 bg-sky-600 dark:bg-sky-500 text-white text-[9px] font-bold tracking-wider py-0.5 text-center">
            RENTED
          </div>
        )}

        <button
          type="button"
          title={`${f.no} details`}
          aria-label={`Edit details for ${f.no}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            clearLongPress();
            onFlatDetails(idx);
          }}
          className={`absolute right-1.5 ${
            isRented ? 'top-5' : 'top-1.5'
          } w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-black/5 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
        </button>

        <div className="flex flex-col items-center justify-center h-full">
          <span
            className={`font-display font-bold tracking-tight block ${
              enlarged ? 'text-xl sm:text-2xl' : 'text-base sm:text-[17px]'
            }`}
          >
            {f.no}
          </span>
          {displayName ? (
            <span
              className={`block w-full truncate text-slate-600 dark:text-slate-300 mt-0.5 ${
                enlarged ? 'text-xs sm:text-sm font-medium' : 'text-[10.5px] sm:text-xs'
              }`}
            >
              {displayName}
            </span>
          ) : (
            <span className="block text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
              {floorShortLabel(f.floor)} Flr
            </span>
          )}
          <span
            className={`block text-slate-500 dark:text-slate-400 truncate max-w-full ${
              enlarged ? 'text-xs mt-0.5' : 'text-[10px]'
            }`}
          >
            {isRented ? (f.tn ? `Tenant: ${shortFlatName(f.tn)}` : 'Rented') : 'Owner'}
            {vehCount > 0 ? ` · ${vehCount} veh` : ''}
            {c.pen > 0 ? ` · +₹${c.pen}` : ''}
          </span>
          <span
            className={`font-num font-semibold block mt-1.5 ${getStatusTextClasses(
              c.st,
              isRented
            )} ${enlarged ? 'text-sm sm:text-base' : 'text-[11.5px] sm:text-xs'}`}
          >
            {statusLabel}
          </span>
        </div>
      </div>
    );
  };

  const floorList = curF ? [curF] : floors;

  return (
    <div className="space-y-4">
      {/* Dynamic Floor Selector Bar + Add Floor/Flat Trigger */}
      <div
        ref={floorBarRef}
        className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-xl"
      >
        {floors.map((fl) => {
          const st = getFloorStats(fl);
          const active = curF === fl;
          return (
            <button
              key={fl}
              type="button"
              onClick={() => handleFloorChange(fl)}
              className={`flex-1 min-w-[54px] min-h-[44px] rounded-lg px-2 py-1.5 flex flex-col items-center justify-center transition-colors cursor-pointer ${
                active
                  ? 'bg-blue-800 text-white shadow-sm'
                  : 'bg-white/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900'
              }`}
            >
              <span className="text-xs sm:text-sm font-bold whitespace-nowrap">
                {floorShortLabel(fl)}
              </span>
              <span
                className={`text-[10px] font-num ${
                  active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {st.np}/{st.total}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => handleFloorChange(0)}
          className={`flex-1 min-w-[56px] min-h-[44px] rounded-lg px-2 py-1.5 flex flex-col items-center justify-center transition-colors cursor-pointer ${
            curF === 0
              ? 'bg-blue-800 text-white shadow-sm'
              : 'bg-white/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900'
          }`}
        >
          <span className="text-xs sm:text-sm font-bold whitespace-nowrap">All</span>
          <span
            className={`text-[10px] font-num ${
              curF === 0 ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {totalPaidCount}/{state.flats.length}
          </span>
        </button>

        <button
          type="button"
          onClick={onManageFlats}
          title="Add or manage floors and flat numbers"
          className="min-h-[44px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Floor/Flat
        </button>
      </div>

      {/* Legend + Interaction Hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 font-medium">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" aria-hidden="true" />
            Paid
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" aria-hidden="true" />
            Due
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" aria-hidden="true" />
            Partial
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-violet-500" aria-hidden="true" />
            Advance
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" aria-hidden="true" />
            Rented
          </span>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Tap = payment · Hold or icon = details
        </span>
      </div>

      {/* Floor Sections & Flat Grid */}
      <div className="space-y-4">
        {floorList.map((fl, idx) => {
          const st = getFloorStats(fl);
          if (st.items.length === 0) return null;
          const isSingle = curF !== 0;

          return (
            <div key={fl}>
              {idx > 0 && (
                <div className="h-px bg-slate-200 dark:bg-slate-800 mb-4" />
              )}
              <div className="flex items-center justify-between mb-2.5 px-1">
                <button
                  type="button"
                  onClick={() => handleFloorChange(isSingle ? 0 : fl)}
                  className="flex items-center gap-2 text-left group cursor-pointer"
                >
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                    {floorOrdinal(fl)}
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-num">
                    {st.items[0].flat.no}
                    {st.items.length > 1
                      ? ` – ${st.items[st.items.length - 1].flat.no}`
                      : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleFloorChange(isSingle ? 0 : fl)}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  <span className="font-num">
                    {st.np}/{st.total}
                  </span>{' '}
                  paid · {isSingle ? 'Show All' : 'Zoom 2×2'}
                </button>
              </div>

              <div
                className={
                  isSingle
                    ? 'grid grid-cols-2 gap-3 sm:gap-4'
                    : 'grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3'
                }
              >
                {st.items.map(({ flat, index }) => renderFlatBox(flat, index, isSingle))}
              </div>
            </div>
          );
        })}
      </div>

      {/* All Floors Summary Panel */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            All Floors Summary
          </h3>
          <button
            type="button"
            onClick={() => handleFloorChange(0, true)}
            className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            {curF === 0 ? `Showing All (${state.flats.length})` : `Show All (${state.flats.length})`}
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {floors.map((fl) => {
            const st = getFloorStats(fl);
            const firstNo = st.items[0]?.flat.no || '';
            const lastNo = st.items[st.items.length - 1]?.flat.no || '';
            const active = curF === fl;
            const complete = st.total > 0 && st.np === st.total;

            return (
              <button
                key={fl}
                type="button"
                onClick={() => handleFloorChange(fl, true)}
                className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50/90 dark:bg-blue-950/50 border-blue-500 dark:border-blue-500'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {floorOrdinal(fl)}
                  </span>
                  {complete ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-num mt-0.5">
                  {firstNo}
                  {st.items.length > 1 ? ` – ${lastNo}` : ''}
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-1">
                  <span className="text-xs font-semibold font-num text-emerald-700 dark:text-emerald-400">
                    {fmt(st.col)}
                  </span>
                  <span className="text-[11px] font-num text-slate-600 dark:text-slate-400">
                    {st.np}/{st.total}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
