import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Volume2, 
  VolumeX, 
  Pill, 
  AlertTriangle,
  UserCheck
} from 'lucide-react';
import { ActiveReminder, SeniorProfile } from '../types';
import { startMedicineAlarm, stopMedicineAlarm, speakText } from '../utils/audio';

interface MedicineReminderModalProps {
  reminder: ActiveReminder | null;
  profile: SeniorProfile;
  onTake: (medicineId: string) => void;
  onMiss: (medicineId: string) => void;
  highContrast: boolean;
}

export const MedicineReminderModal: React.FC<MedicineReminderModalProps> = ({
  reminder,
  profile,
  onTake,
  onMiss,
  highContrast,
}) => {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(300); // 5 minutes = 300 seconds
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(false);

  useEffect(() => {
    if (!reminder) {
      stopMedicineAlarm();
      return;
    }

    // Reset 5-minute countdown (300 seconds)
    setRemainingSeconds(300);
    setIsAudioMuted(false);

    // Start repeating alarm chime
    startMedicineAlarm();

    // Voice announcement for elderly user
    speakText(
      `Time to take your medicine! Please take ${reminder.medicineName}, dosage ${reminder.dosage}.`,
      'en-US'
    );

    // 5-minute timer countdown
    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          stopMedicineAlarm();
          // Auto-trigger missed when 5 minutes expire with no response
          onMiss(reminder.medicineId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      clearInterval(interval);
      stopMedicineAlarm();
    };
  }, [reminder?.medicineId]);

  if (!reminder) return null;

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const timeFormatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const toggleMute = () => {
    if (isAudioMuted) {
      startMedicineAlarm();
      setIsAudioMuted(false);
    } else {
      stopMedicineAlarm();
      setIsAudioMuted(true);
    }
  };

  const handleTakenClick = () => {
    stopMedicineAlarm();
    onTake(reminder.medicineId);
  };

  const handleMissedClick = () => {
    stopMedicineAlarm();
    onMiss(reminder.medicineId);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className={`relative w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden border-4 flex flex-col ${
          highContrast 
            ? 'bg-black text-yellow-300 border-yellow-400' 
            : 'bg-white text-slate-900 border-teal-500 ring-8 ring-teal-500/20'
        }`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="reminder-title"
      >
        {/* Animated Top Alarm Banner */}
        <div className="bg-gradient-to-r from-teal-600 via-emerald-600 to-teal-700 text-white p-6 text-center relative overflow-hidden">
          {/* Audio Mute/Unmute Quick Toggle */}
          <button
            onClick={toggleMute}
            className="absolute top-4 right-4 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white text-xs font-bold transition cursor-pointer"
            title={isAudioMuted ? 'Turn Alarm Sound ON' : 'Silence Audio Alarm'}
          >
            {isAudioMuted ? <VolumeX className="w-4 h-4 text-amber-300" /> : <Volume2 className="w-4 h-4 animate-bounce" />}
            <span>{isAudioMuted ? 'Unmute' : 'Silence Sound'}</span>
          </button>

          {/* Alarm Icon */}
          <div className="w-20 h-20 rounded-3xl bg-white/20 mx-auto flex items-center justify-center mb-3 animate-pulse ring-8 ring-white/10 shadow-lg">
            <Bell className="w-10 h-10 text-white animate-bounce" />
          </div>

          {/* Explicit User Requirement: "Time to take your medicine!" */}
          <h2 id="reminder-title" className="text-2xl sm:text-3xl font-black tracking-tight font-['Outfit']">
            Time to take your medicine!
          </h2>

          <p className="text-teal-100 text-sm font-semibold mt-1">
            Scheduled for {profile.name} • {reminder.scheduledTime}
          </p>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-8 space-y-6 flex-1 overflow-y-auto">
          {/* Medicine Card Detail */}
          <div className="flex items-center gap-4 p-5 rounded-2xl bg-slate-50 border border-slate-200">
            <div className={`w-14 h-14 rounded-2xl ${reminder.pillColor} text-white flex items-center justify-center shadow-md shrink-0`}>
              <Pill className="w-8 h-8 transform rotate-45" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-teal-100 text-teal-800 uppercase tracking-wide">
                <Clock className="w-3.5 h-3.5" />
                {reminder.scheduledTime} Dose
              </span>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5 font-['Outfit'] truncate">
                {reminder.medicineName}
              </h3>
              <p className="text-sm font-bold text-teal-700">
                Dosage: {reminder.dosage}
              </p>
            </div>
          </div>

          {/* Senior Instructions */}
          {reminder.instructions && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950 font-semibold flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
              <div>
                <span className="font-extrabold block text-amber-900 mb-0.5">Instructions:</span>
                <p>{reminder.instructions}</p>
              </div>
            </div>
          )}

          {/* 5-Minute Reminder Window Countdown Indicator */}
          <div className="p-4 rounded-2xl bg-teal-50/80 border border-teal-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
            <div>
              <span className="text-xs uppercase font-extrabold tracking-wider text-teal-900 block">
                5-Minute Response Window
              </span>
              <p className="text-xs text-teal-700 font-medium">
                Active alarm will alert caregiver if unconfirmed within:
              </p>
            </div>
            <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-xl border border-teal-300 shadow-2xs font-mono">
              <Clock className="w-4 h-4 text-teal-700 animate-spin" />
              <span className="text-2xl font-black text-teal-900 font-mono tracking-wider">
                {timeFormatted}
              </span>
            </div>
          </div>

          {/* Two Required Action Buttons: Taken & Missed */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            {/* Button 1: Taken */}
            <button
              onClick={handleTakenClick}
              className="group flex items-center justify-center gap-3 px-6 py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-lg sm:text-xl shadow-lg shadow-emerald-600/30 transition transform active:scale-95 cursor-pointer ring-4 ring-emerald-100"
            >
              <CheckCircle2 className="w-7 h-7 stroke-[2.5]" />
              <span>Taken</span>
            </button>

            {/* Button 2: Missed */}
            <button
              onClick={handleMissedClick}
              className="group flex items-center justify-center gap-3 px-6 py-4 rounded-2xl bg-slate-200 hover:bg-rose-100 text-slate-800 hover:text-rose-800 font-black text-lg sm:text-xl border-2 border-slate-300 hover:border-rose-300 transition transform active:scale-95 cursor-pointer"
            >
              <XCircle className="w-7 h-7 stroke-[2.5] text-rose-600" />
              <span>Missed</span>
            </button>
          </div>

          <p className="text-center text-xs text-slate-400 font-medium">
            Clicking <strong>Taken</strong> marks medicine in history. Clicking <strong>Missed</strong> notifies caregiver immediately.
          </p>
        </div>
      </div>
    </div>
  );
};
