import React from 'react';
import { Calendar } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PeriodPreset } from '../../types';

const PRESETS: { id: PeriodPreset; label: string }[] = [
  { id: 'today', label: 'Aujourd’hui' },
  { id: 'week', label: 'Cette semaine' },
  { id: 'month', label: 'Ce mois' },
  { id: 'quarter', label: 'Ce trimestre' },
  { id: 'year', label: 'Cette année' },
  { id: 'custom', label: 'Personnaliser' },
];

export const PeriodFilterBar: React.FC = () => {
  const {
    periodPreset,
    setPeriodPreset,
    customStart,
    setCustomStart,
    customEnd,
    setCustomEnd,
  } = useApp();

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 overflow-x-auto max-w-full">
        {PRESETS.map((preset) => {
          const active = periodPreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => setPeriodPreset(preset.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white dark:bg-[#2563EB] text-[#101B35] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#101B35] dark:hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {periodPreset === 'custom' && (
        <div className="flex items-center gap-2 text-xs">
          <Calendar className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
          <input
            type="date"
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
            aria-label="Date de début"
            className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#131F3B] border border-slate-300 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          />
          <span className="text-slate-400">au</span>
          <input
            type="date"
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
            aria-label="Date de fin"
            className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#131F3B] border border-slate-300 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      )}
    </div>
  );
};
