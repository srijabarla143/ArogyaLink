import React, { useState } from 'react';
import { 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Volume2, 
  Sparkles, 
  AlertTriangle, 
  Sun, 
  Sunset, 
  Moon, 
  Plus, 
  Undo2, 
  Utensils, 
  Pill, 
  BellRing, 
  History, 
  Check, 
  Calendar 
} from 'lucide-react';
import { Medicine, MedicineHistoryRecord } from '../types';
import { speakText, playSuccessChime } from '../utils/audio';

interface TodayScheduleProps {
  medicines: Medicine[];
  medicineHistory: MedicineHistoryRecord[];
  onToggleTake: (id: string) => void;
  onMarkTaken: (id: string) => void;
  onMarkMissed: (id: string) => void;
  onTriggerAlarm: (medicine: Medicine) => void;
  onOpenExplain: (medicine: Medicine) => void;
  onOpenAddModal: () => void;
  fontSize: 'normal' | 'large' | 'jumbo';
  highContrast: boolean;
}

export const TodaySchedule: React.FC<TodayScheduleProps> = ({
  medicines,
  medicineHistory,
  onToggleTake,
  onMarkTaken,
  onMarkMissed,
  onTriggerAlarm,
  onOpenExplain,
  onOpenAddModal,
  fontSize,
  highContrast,
}) => {
  const [selectedSlot, setSelectedSlot] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'schedule' | 'history'>('schedule');

  const slots = [
    { id: 'all', label: 'All Day', icon: <Clock className="w-4 h-4" />, count: medicines.length },
    { 
      id: 'Morning', 
      label: 'Morning', 
      icon: <Sun className="w-4 h-4 text-amber-500" />, 
      count: medicines.filter(m => m.timing === 'Morning').length 
    },
    { 
      id: 'Afternoon', 
      label: 'Afternoon', 
      icon: <Sun className="w-4 h-4 text-orange-500" />, 
      count: medicines.filter(m => m.timing === 'Afternoon').length 
    },
    { 
      id: 'Evening', 
      label: 'Evening', 
      icon: <Sunset className="w-4 h-4 text-purple-500" />, 
      count: medicines.filter(m => m.timing === 'Evening').length 
    },
    { 
      id: 'Bedtime', 
      label: 'Bedtime', 
      icon: <Moon className="w-4 h-4 text-indigo-500" />, 
      count: medicines.filter(m => m.timing === 'Bedtime').length 
    },
  ];

  const filteredMeds = selectedSlot === 'all' 
    ? medicines 
    : medicines.filter(m => m.timing === selectedSlot);

  const completedCount = medicines.filter(m => m.status === 'Taken').length;
  const missedCount = medicines.filter(m => m.status === 'Missed').length;
  const pendingCount = medicines.filter(m => m.status === 'Pending').length;

  const handleSpeakMed = (med: Medicine, e: React.MouseEvent) => {
    e.stopPropagation();
    let status = '';
    if (med.status === 'Taken') {
      status = `You have taken ${med.name} at ${med.takenAt || 'scheduled time'}.`;
    } else if (med.status === 'Missed') {
      status = `${med.name} was marked as missed. Caregiver was alerted.`;
    } else {
      status = `It is time for ${med.name}, dosage ${med.dosage}. Scheduled for ${med.exactTime}. ${med.instructions}.`;
    }
    speakText(status);
  };

  // Senior sizing classes
  const titleClass = fontSize === 'jumbo' ? 'text-2xl sm:text-3xl' : fontSize === 'large' ? 'text-xl sm:text-2xl' : 'text-lg sm:text-xl';
  const descClass = fontSize === 'jumbo' ? 'text-lg' : fontSize === 'large' ? 'text-base' : 'text-sm';
  const buttonTextClass = fontSize === 'jumbo' ? 'text-lg py-3.5' : fontSize === 'large' ? 'text-base py-3' : 'text-sm py-2.5';

  return (
    <div className="space-y-6">
      {/* Banner Card */}
      <div className={`rounded-3xl p-6 transition shadow-sm border ${
        highContrast 
          ? 'bg-zinc-900 border-yellow-400 text-yellow-300' 
          : 'bg-gradient-to-r from-teal-900 via-teal-800 to-slate-900 text-white border-teal-700/50'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 text-xs font-bold uppercase tracking-wider border border-teal-400/30">
              <Pill className="w-3.5 h-3.5" />
              <span>Smart Medicine Reminder System</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black font-['Outfit'] tracking-tight">
              {pendingCount === 0 && missedCount === 0 
                ? "You're All Caught Up For Today! 🎉" 
                : `${pendingCount} Pending • ${completedCount} Taken • ${missedCount} Missed`}
            </h2>
            <p className="text-teal-100/80 text-sm sm:text-base leading-relaxed">
              At scheduled times, an alarm sounds for 5 minutes with <strong>Taken</strong> and <strong>Missed</strong> actions. Test any alarm anytime with the test button.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="bg-white/10 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/15 text-center min-w-[100px]">
              <div className="text-2xl font-black text-emerald-400">{completedCount}</div>
              <div className="text-[11px] text-teal-200 font-semibold uppercase tracking-wider">Taken</div>
            </div>
            <div className="bg-white/10 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/15 text-center min-w-[100px]">
              <div className="text-2xl font-black text-rose-300">{missedCount}</div>
              <div className="text-[11px] text-rose-200 font-semibold uppercase tracking-wider">Missed</div>
            </div>
            <button
              onClick={onOpenAddModal}
              className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-extrabold text-sm shadow-md transition cursor-pointer"
            >
              <Plus className="w-5 h-5 stroke-[2.5]" />
              <span>Add Medicine</span>
            </button>
          </div>
        </div>
      </div>

      {/* View Switcher: Today's Schedule vs Medicine History Log */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        {/* Sub-view toggle */}
        <div className="flex items-center bg-slate-100 p-1 rounded-2xl">
          <button
            onClick={() => setViewMode('schedule')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              viewMode === 'schedule' ? 'bg-white text-teal-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4 text-teal-600" />
            <span>Today's Schedule ({medicines.length})</span>
          </button>
          <button
            onClick={() => setViewMode('history')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              viewMode === 'history' ? 'bg-white text-teal-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-4 h-4 text-indigo-600" />
            <span>Medicine History Log ({medicineHistory.length})</span>
          </button>
        </div>

        {/* System Time Indicator */}
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 bg-white px-3 py-1.5 rounded-xl border border-slate-200">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Active Clock Monitoring Scheduled Times</span>
        </div>
      </div>

      {/* VIEW 1: TODAY'S SCHEDULE CARDS */}
      {viewMode === 'schedule' && (
        <div className="space-y-6">
          {/* Filter Tabs by Time of Day */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
            {slots.map((slot) => {
              const isActive = selectedSlot === slot.id;
              return (
                <button
                  key={slot.id}
                  onClick={() => setSelectedSlot(slot.id)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl font-bold text-sm sm:text-base whitespace-nowrap transition cursor-pointer ${
                    isActive
                      ? 'bg-teal-700 text-white shadow-md shadow-teal-700/20'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {slot.icon}
                  <span>{slot.label}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-extrabold ${
                    isActive ? 'bg-teal-900 text-teal-200' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {slot.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Medicine Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {filteredMeds.map((med) => {
              const isTaken = med.status === 'Taken';
              const isMissed = med.status === 'Missed';
              const isLowStock = med.remainingStock <= 5;

              return (
                <div
                  key={med.id}
                  className={`relative rounded-3xl p-5 sm:p-6 transition-all border flex flex-col justify-between ${
                    highContrast
                      ? isTaken
                        ? 'bg-zinc-950 border-emerald-500 text-white'
                        : isMissed
                        ? 'bg-zinc-950 border-rose-500 text-yellow-300'
                        : 'bg-black border-yellow-400 text-yellow-300'
                      : isTaken
                      ? 'bg-emerald-50/70 border-emerald-300 shadow-xs'
                      : isMissed
                      ? 'bg-rose-50/70 border-rose-300 shadow-xs'
                      : 'bg-white border-slate-200 shadow-sm hover:shadow-md'
                  }`}
                >
                  {/* Card Header */}
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3">
                        <div className={`w-12 h-12 rounded-2xl ${med.pillColor} text-white flex items-center justify-center shadow-sm shrink-0`}>
                          <Pill className="w-6 h-6 transform rotate-45" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-bold tracking-wide uppercase bg-slate-100 text-slate-700 border border-slate-200">
                              <Clock className="w-3 h-3 text-teal-600" />
                              {med.timing} • {med.exactTime}
                            </span>

                            {/* Status Badge */}
                            {isTaken && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                Taken ({med.takenAt || 'Today'})
                              </span>
                            )}
                            {isMissed && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-black bg-rose-100 text-rose-800 border border-rose-300">
                                <XCircle className="w-3.5 h-3.5 text-rose-600" />
                                Missed • Caregiver Alerted
                              </span>
                            )}
                          </div>

                          <h3 className={`font-black text-slate-900 mt-1 font-['Outfit'] ${titleClass}`}>
                            {med.name}
                          </h3>
                          <div className="text-xs sm:text-sm font-bold text-teal-700">
                            {med.dosage} • <span className="text-slate-500 font-semibold">{med.category}</span>
                          </div>
                        </div>
                      </div>

                      {/* Top Action Icons: Listen & Test Alarm */}
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => onTriggerAlarm(med)}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-extrabold flex items-center gap-1 transition cursor-pointer border border-amber-300"
                          title="Trigger 5-minute reminder alarm for this medicine"
                        >
                          <BellRing className="w-3.5 h-3.5 text-amber-700 animate-bounce" />
                          <span className="hidden sm:inline">Test Alarm</span>
                        </button>

                        <button
                          onClick={(e) => handleSpeakMed(med, e)}
                          className="p-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 transition cursor-pointer border border-teal-200"
                          title="Read Instructions Aloud"
                        >
                          <Volume2 className="w-4 h-4 text-teal-700" />
                        </button>
                      </div>
                    </div>

                    {/* Instructions & Food condition */}
                    <div className="my-4 space-y-2">
                      <div className="flex items-start gap-2 text-slate-700 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                        <Utensils className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                        <p className={`font-medium leading-relaxed ${descClass}`}>
                          {med.instructions}
                        </p>
                      </div>

                      {med.purposeSummary && (
                        <p className="text-xs sm:text-sm text-slate-500 italic pl-1">
                          💡 {med.purposeSummary}
                        </p>
                      )}
                    </div>

                    {/* Badges: Low Stock Alert & Doctor */}
                    <div className="flex flex-wrap items-center gap-2 mb-4">
                      {isLowStock && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          Refill Soon: Only {med.remainingStock} tablets left!
                        </span>
                      )}

                      <span className="text-[11px] text-slate-500 font-medium">
                        Prescribed by: {med.prescribedBy}
                      </span>
                    </div>
                  </div>

                  {/* Primary Response Buttons: Taken & Missed */}
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      {/* Taken Button */}
                      <button
                        onClick={() => onMarkTaken(med.id)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl font-black transition cursor-pointer ${buttonTextClass} ${
                          isTaken
                            ? 'bg-emerald-700 text-white shadow-xs'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{isTaken ? 'Taken ✓' : 'Taken'}</span>
                      </button>

                      {/* Missed Button */}
                      <button
                        onClick={() => onMarkMissed(med.id)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl font-black transition cursor-pointer ${buttonTextClass} ${
                          isMissed
                            ? 'bg-rose-700 text-white shadow-xs'
                            : 'bg-slate-100 hover:bg-rose-100 text-slate-700 hover:text-rose-800 border border-slate-200'
                        }`}
                      >
                        <XCircle className="w-4 h-4 text-rose-600" />
                        <span>{isMissed ? 'Marked Missed' : 'Missed'}</span>
                      </button>
                    </div>

                    {/* AI Pill Guide Trigger */}
                    <button
                      onClick={() => onOpenExplain(med)}
                      className="w-full py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                      <span>Ask AI Pill Guide</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 2: MEDICINE HISTORY LOG */}
      {viewMode === 'history' && (
        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs space-y-4 p-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-lg font-black text-slate-900 font-['Outfit']">
                Medicine Intake &amp; Adherence History Log
              </h3>
              <p className="text-xs text-slate-500">
                Detailed record of doses taken and missed with timestamps
              </p>
            </div>
            <span className="text-xs font-bold text-teal-800 bg-teal-50 px-3 py-1 rounded-xl border border-teal-200">
              {medicineHistory.length} Total Records
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[11px] border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3">Medicine &amp; Dosage</th>
                  <th className="px-4 py-3">Scheduled Time</th>
                  <th className="px-4 py-3">Outcome Status</th>
                  <th className="px-4 py-3">Recorded At</th>
                  <th className="px-4 py-3">Notes / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {medicineHistory.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-3.5 font-bold text-slate-900">
                      {rec.medicineName}
                      <span className="block text-xs font-normal text-slate-500">{rec.dosage}</span>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-600">
                      {rec.scheduledTime}
                    </td>
                    <td className="px-4 py-3.5">
                      {rec.status === 'Taken' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          Medicine Taken
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-rose-100 text-rose-800 border border-rose-300">
                          <XCircle className="w-3.5 h-3.5 text-rose-600" />
                          Missed (Caregiver Alerted)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-600 whitespace-nowrap">
                      {rec.timeString}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {rec.notes || (rec.status === 'Taken' ? 'Confirmed by senior user' : 'Alert dispatched')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
