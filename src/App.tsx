/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Pill, 
  Activity, 
  Sparkles, 
  MapPin, 
  ShieldCheck, 
  ShieldAlert, 
  Volume2, 
  PhoneCall, 
  Heart, 
  Calendar, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  Bell, 
  X 
} from 'lucide-react';
import { Header } from './components/Header';
import { TodaySchedule } from './components/TodaySchedule';
import { VitalsTracker } from './components/VitalsTracker';
import { ArogyaAiAssistant } from './components/ArogyaAiAssistant';
import { NearbyHospitalsMap } from './components/NearbyHospitalsMap';
import { CaregiverPortal } from './components/CaregiverPortal';
import { SosModal } from './components/SosModal';
import { AddMedicineModal } from './components/AddMedicineModal';
import { MedicineReminderModal } from './components/MedicineReminderModal';
import { 
  initialMedicines, 
  initialVitals, 
  initialCaregivers, 
  initialFacilities, 
  initialSeniorProfile,
  initialMedicineHistory,
  initialCaregiverAlerts
} from './data/mockData';
import { 
  Medicine, 
  VitalRecord, 
  CaregiverContact, 
  MedicalFacility, 
  SeniorProfile, 
  FontSizeSetting, 
  AppMode, 
  ActiveReminder, 
  MedicineHistoryRecord, 
  CaregiverAlert 
} from './types';
import { playSuccessChime, speakText, stopMedicineAlarm } from './utils/audio';

// Helper to check if a scheduled time string matches current hour and minute
function checkTimeMatchesNow(timeStr: string, now: Date): boolean {
  if (!timeStr) return false;
  const cleaned = timeStr.trim().toUpperCase();
  const isPM = cleaned.includes('PM');
  const isAM = cleaned.includes('AM');
  const timeOnly = cleaned.replace(/[^\d:]/g, '');
  const parts = timeOnly.split(':');
  if (parts.length < 2) return false;

  let targetHour = parseInt(parts[0], 10);
  const targetMinute = parseInt(parts[1], 10);

  if (isPM && targetHour < 12) targetHour += 12;
  if (isAM && targetHour === 12) targetHour = 0;

  return now.getHours() === targetHour && now.getMinutes() === targetMinute;
}

export default function App() {
  // App State with localStorage persistence
  const [profile, setProfile] = useState<SeniorProfile>(() => {
    const saved = localStorage.getItem('arogya_profile');
    return saved ? JSON.parse(saved) : initialSeniorProfile;
  });

  const [medicines, setMedicines] = useState<Medicine[]>(() => {
    const saved = localStorage.getItem('arogya_medicines');
    return saved ? JSON.parse(saved) : initialMedicines;
  });

  const [vitals, setVitals] = useState<VitalRecord[]>(() => {
    const saved = localStorage.getItem('arogya_vitals');
    return saved ? JSON.parse(saved) : initialVitals;
  });

  const [medicineHistory, setMedicineHistory] = useState<MedicineHistoryRecord[]>(() => {
    const saved = localStorage.getItem('arogya_med_history');
    return saved ? JSON.parse(saved) : initialMedicineHistory;
  });

  const [caregiverAlerts, setCaregiverAlerts] = useState<CaregiverAlert[]>(() => {
    const saved = localStorage.getItem('arogya_caregiver_alerts');
    return saved ? JSON.parse(saved) : initialCaregiverAlerts;
  });

  const [caregivers] = useState<CaregiverContact[]>(initialCaregivers);
  const [facilities] = useState<MedicalFacility[]>(initialFacilities);

  // Accessibility State
  const [mode, setMode] = useState<AppMode>('elder');
  const [fontSize, setFontSize] = useState<FontSizeSetting>('normal');
  const [highContrast, setHighContrast] = useState<boolean>(false);

  // Active Tab
  const [activeTab, setActiveTab] = useState<'today' | 'vitals' | 'ai' | 'map' | 'caregiver'>('today');

  // Modals & Reminders
  const [isSosOpen, setIsSosOpen] = useState<boolean>(false);
  const [isAddMedOpen, setIsAddMedOpen] = useState<boolean>(false);
  const [medicineToExplain, setMedicineToExplain] = useState<Medicine | null>(null);
  const [activeReminder, setActiveReminder] = useState<ActiveReminder | null>(null);

  // Confirmation & Alert Toast
  const [toast, setToast] = useState<{
    message: string;
    subMessage?: string;
    type: 'success' | 'missed';
  } | null>(null);

  // Track triggered reminder keys to prevent multi-fire in same minute
  const triggeredSetRef = useRef<Set<string>>(new Set());

  // Save state to localStorage
  useEffect(() => {
    localStorage.setItem('arogya_profile', JSON.stringify(profile));
  }, [profile]);

  useEffect(() => {
    localStorage.setItem('arogya_medicines', JSON.stringify(medicines));
  }, [medicines]);

  useEffect(() => {
    localStorage.setItem('arogya_vitals', JSON.stringify(vitals));
  }, [vitals]);

  useEffect(() => {
    localStorage.setItem('arogya_med_history', JSON.stringify(medicineHistory));
  }, [medicineHistory]);

  useEffect(() => {
    localStorage.setItem('arogya_caregiver_alerts', JSON.stringify(caregiverAlerts));
  }, [caregiverAlerts]);

  // Request browser notification permission if available
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }, []);

  // Scheduled Reminder Clock Tick (runs every 1 second)
  useEffect(() => {
    const clockInterval = setInterval(() => {
      const now = new Date();
      const currentMinuteKey = `${now.getHours()}:${now.getMinutes()}`;

      // If an active reminder is already open, do not open another simultaneously
      if (activeReminder) return;

      // Check each medicine that is still 'Pending'
      for (const med of medicines) {
        if (med.status === 'Pending') {
          const reminderKey = `${med.id}-${currentMinuteKey}`;

          if (checkTimeMatchesNow(med.exactTime, now)) {
            if (!triggeredSetRef.current.has(reminderKey)) {
              triggeredSetRef.current.add(reminderKey);

              // Trigger scheduled alarm
              triggerMedicineAlarm(med);
              break;
            }
          }
        }
      }
    }, 1000);

    return () => clearInterval(clockInterval);
  }, [medicines, activeReminder]);

  // Trigger Active Reminder Alarm
  const triggerMedicineAlarm = (med: Medicine) => {
    setActiveReminder({
      medicineId: med.id,
      medicineName: med.name,
      dosage: med.dosage,
      scheduledTime: med.exactTime,
      instructions: med.instructions,
      pillColor: med.pillColor,
      remainingSeconds: 300, // 5-minute active window
    });

    // Native browser notification if supported
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(`Time to take your medicine!`, {
          body: `Please take ${med.name} (${med.dosage}) - ${med.exactTime}`,
          icon: '/favicon.ico',
        });
      } catch (e) {}
    }
  };

  // Requirement 3: When User Clicks "Taken"
  const handleMarkTaken = (medicineId: string) => {
    // 1. Immediately stop the alarm
    stopMedicineAlarm();
    setActiveReminder(null);

    const now = new Date();
    const timeFormatted = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

    let targetedMedName = 'Medicine';
    let targetedMedDosage = '';
    let targetedScheduledTime = '';

    // 2. Mark the medicine status as "Taken"
    setMedicines((prev) =>
      prev.map((med) => {
        if (med.id === medicineId) {
          targetedMedName = med.name;
          targetedMedDosage = med.dosage;
          targetedScheduledTime = med.exactTime;
          return {
            ...med,
            status: 'Taken',
            takenToday: true,
            takenAt: timeFormatted,
            remainingStock: Math.max(0, med.remainingStock - 1),
          };
        }
        return med;
      })
    );

    // 3. Save the taken time in the medicine history
    const historyEntry: MedicineHistoryRecord = {
      id: `hist-${Date.now()}`,
      medicineId,
      medicineName: targetedMedName,
      dosage: targetedMedDosage,
      scheduledTime: targetedScheduledTime || timeFormatted,
      status: 'Taken',
      recordedAt: now.toISOString(),
      timeString: `${timeFormatted}, Today`,
      notes: 'Medicine taken successfully on schedule',
    };
    setMedicineHistory((prev) => [historyEntry, ...prev]);

    // 4. Audio confirmation & Toast: "Medicine taken successfully."
    playSuccessChime();
    speakText('Medicine taken successfully. Great job!');

    setToast({
      message: 'Medicine taken successfully.',
      subMessage: `${targetedMedName} recorded as taken at ${timeFormatted}.`,
      type: 'success',
    });
    setTimeout(() => setToast(null), 5000);
  };

  // Requirement 4: When User Clicks "Missed"
  const handleMarkMissed = (medicineId: string) => {
    // 1. Immediately stop the alarm
    stopMedicineAlarm();
    setActiveReminder(null);

    const now = new Date();
    const timeFormatted = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

    let targetedMedName = 'Medicine';
    let targetedMedDosage = '';
    let targetedScheduledTime = timeFormatted;

    // 2. Mark the medicine status as "Missed"
    setMedicines((prev) =>
      prev.map((med) => {
        if (med.id === medicineId) {
          targetedMedName = med.name;
          targetedMedDosage = med.dosage;
          targetedScheduledTime = med.exactTime;
          return {
            ...med,
            status: 'Missed',
            takenToday: false,
            missedAt: timeFormatted,
          };
        }
        return med;
      })
    );

    // 3. Save in medicine history
    const historyEntry: MedicineHistoryRecord = {
      id: `hist-${Date.now()}`,
      medicineId,
      medicineName: targetedMedName,
      dosage: targetedMedDosage,
      scheduledTime: targetedScheduledTime,
      status: 'Missed',
      recordedAt: now.toISOString(),
      timeString: `${timeFormatted}, Today`,
      notes: 'Missed dose - Registered caregiver notified',
    };
    setMedicineHistory((prev) => [historyEntry, ...prev]);

    // 4. Send alert/notification to the registered caregiver:
    // "[Patient Name] missed the scheduled dose of [Medicine Name] at [Scheduled Time]."
    const alertMessage = `${profile.name} missed the scheduled dose of ${targetedMedName} at ${targetedScheduledTime}.`;

    const newAlert: CaregiverAlert = {
      id: `alert-${Date.now()}`,
      patientName: profile.name,
      medicineName: targetedMedName,
      scheduledTime: targetedScheduledTime,
      timestamp: `${timeFormatted}, Today`,
      message: alertMessage,
      read: false,
      severity: 'urgent',
    };
    setCaregiverAlerts((prev) => [newAlert, ...prev]);

    // 5. Spoken feedback & Toast: "Medicine marked as missed."
    speakText('Medicine marked as missed. Caregiver alert has been sent.');

    setToast({
      message: 'Medicine marked as missed.',
      subMessage: `Alert sent to caregiver: "${alertMessage}"`,
      type: 'missed',
    });
    setTimeout(() => setToast(null), 6000);
  };

  // Toggle take for standard list
  const handleToggleTake = (id: string) => {
    const med = medicines.find((m) => m.id === id);
    if (!med) return;
    if (med.status === 'Taken') {
      // Undo
      setMedicines((prev) =>
        prev.map((m) => (m.id === id ? { ...m, status: 'Pending', takenToday: false, takenAt: undefined } : m))
      );
    } else {
      handleMarkTaken(id);
    }
  };

  // Add new medicine with scheduled time
  const handleAddMedicine = (newMedData: Omit<Medicine, 'id' | 'takenToday' | 'status'>) => {
    const newMed: Medicine = {
      ...newMedData,
      id: `med-${Date.now()}`,
      status: 'Pending',
      takenToday: false,
    };
    setMedicines((prev) => [newMed, ...prev]);
    playSuccessChime();
    speakText(`Scheduled reminder set for ${newMed.name} at ${newMed.exactTime}.`);
  };

  // Add new vital reading
  const handleAddVital = (newVitalData: Omit<VitalRecord, 'id'>) => {
    const newVital: VitalRecord = {
      ...newVitalData,
      id: `vit-${Date.now()}`,
    };
    setVitals((prev) => [newVital, ...prev]);
  };

  // Open Gemini AI explainer for specific pill
  const handleOpenExplain = (med: Medicine) => {
    setMedicineToExplain(med);
    setActiveTab('ai');
  };

  // Calculate adherence percentage
  const totalMeds = medicines.length;
  const takenMeds = medicines.filter((m) => m.status === 'Taken').length;
  const adherencePercentage = totalMeds > 0 ? Math.round((takenMeds / totalMeds) * 100) : 100;

  // Font size scale class on outer wrapper
  const fontSizeWrapperClass =
    fontSize === 'jumbo' ? 'text-lg' : fontSize === 'large' ? 'text-base' : 'text-sm';

  return (
    <div
      className={`min-h-screen flex flex-col font-['Plus_Jakarta_Sans',sans-serif] transition-colors ${
        highContrast ? 'bg-black text-white' : 'bg-slate-50 text-slate-800'
      } ${fontSizeWrapperClass}`}
    >
      {/* Top Header & Accessibility Bar */}
      <Header
        mode={mode}
        setMode={setMode}
        fontSize={fontSize}
        setFontSize={setFontSize}
        highContrast={highContrast}
        setHighContrast={setHighContrast}
        profile={profile}
        onTriggerSos={() => setIsSosOpen(true)}
        adherencePercentage={adherencePercentage}
      />

      {/* Main Navigation Bar */}
      <nav className={`w-full border-b sticky top-[108px] z-20 transition ${
        highContrast ? 'bg-zinc-950 border-yellow-500/50' : 'bg-white/90 backdrop-blur-md border-slate-200'
      }`}>
        <div className="max-w-7xl mx-auto px-4 flex items-center justify-between overflow-x-auto scrollbar-none py-2 gap-1 sm:gap-2">
          {[
            { 
              id: 'today', 
              label: "Today's Schedule & Reminders", 
              icon: <Pill className="w-4 h-4" />, 
              count: medicines.filter(m => m.status === 'Pending').length 
            },
            { id: 'vitals', label: 'Vitals & BP Log', icon: <Activity className="w-4 h-4" /> },
            { id: 'ai', label: 'Arogya AI Guide', icon: <Sparkles className="w-4 h-4 text-teal-500" /> },
            { id: 'map', label: 'Nearby Hospitals & Care', icon: <MapPin className="w-4 h-4" /> },
            { 
              id: 'caregiver', 
              label: 'Caregiver Portal', 
              icon: <ShieldCheck className="w-4 h-4 text-indigo-500" />,
              alertCount: caregiverAlerts.length
            },
          ].map((tab: any) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id !== 'ai') setMedicineToExplain(null);
                }}
                className={`flex items-center gap-2 px-3 sm:px-4 py-2.5 rounded-2xl font-extrabold text-xs sm:text-sm whitespace-nowrap transition cursor-pointer ${
                  isActive
                    ? 'bg-teal-700 text-white shadow-sm shadow-teal-700/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.count !== undefined && tab.count > 0 && (
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${
                    isActive ? 'bg-teal-900 text-teal-200' : 'bg-amber-100 text-amber-800'
                  }`}>
                    {tab.count} due
                  </span>
                )}
                {tab.alertCount !== undefined && tab.alertCount > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full font-black bg-rose-600 text-white animate-pulse">
                    {tab.alertCount} alert{tab.alertCount > 1 ? 's' : ''}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Floating Confirmation / Alert Toast (Requirements 3 & 4) */}
      {toast && (
        <div className="fixed top-28 right-4 z-50 max-w-md w-full animate-in slide-in-from-top duration-300">
          <div className={`p-4 sm:p-5 rounded-2xl shadow-xl border-2 flex items-start gap-3 ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-950 border-emerald-400'
              : 'bg-rose-50 text-rose-950 border-rose-400'
          }`}>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 ${
              toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
            }`}>
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-6 h-6" />
              ) : (
                <XCircle className="w-6 h-6" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="font-black text-base font-['Outfit']">
                {toast.message}
              </h4>
              {toast.subMessage && (
                <p className="text-xs font-semibold mt-0.5 leading-relaxed opacity-90">
                  {toast.subMessage}
                </p>
              )}
            </div>
            <button
              onClick={() => setToast(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 sm:py-8">
        {activeTab === 'today' && (
          <TodaySchedule
            medicines={medicines}
            medicineHistory={medicineHistory}
            onToggleTake={handleToggleTake}
            onMarkTaken={handleMarkTaken}
            onMarkMissed={handleMarkMissed}
            onTriggerAlarm={triggerMedicineAlarm}
            onOpenExplain={handleOpenExplain}
            onOpenAddModal={() => setIsAddMedOpen(true)}
            fontSize={fontSize}
            highContrast={highContrast}
          />
        )}

        {activeTab === 'vitals' && (
          <VitalsTracker
            vitals={vitals}
            onAddVital={handleAddVital}
            profile={profile}
            highContrast={highContrast}
          />
        )}

        {activeTab === 'ai' && (
          <ArogyaAiAssistant
            profile={profile}
            medicines={medicines}
            selectedMedicineToExplain={medicineToExplain}
            onClearSelectedMedicine={() => setMedicineToExplain(null)}
            onTriggerSos={() => setIsSosOpen(true)}
            highContrast={highContrast}
          />
        )}

        {activeTab === 'map' && (
          <NearbyHospitalsMap
            facilities={facilities}
            profile={profile}
            highContrast={highContrast}
          />
        )}

        {activeTab === 'caregiver' && (
          <CaregiverPortal
            profile={profile}
            medicines={medicines}
            caregivers={caregivers}
            vitals={vitals}
            caregiverAlerts={caregiverAlerts}
            adherencePercentage={adherencePercentage}
            highContrast={highContrast}
          />
        )}
      </main>

      {/* Fixed Bottom Floating Quick SOS Button */}
      <div className="fixed bottom-5 right-5 z-40">
        <button
          onClick={() => setIsSosOpen(true)}
          className="group relative flex items-center gap-2.5 px-5 py-3.5 rounded-full bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white font-black text-sm sm:text-base shadow-2xl shadow-red-600/50 border-2 border-white ring-4 ring-red-400/40 transition transform active:scale-95 cursor-pointer"
        >
          <ShieldAlert className="w-6 h-6 animate-pulse" />
          <span className="tracking-wide">SOS EMERGENCY</span>
        </button>
      </div>

      {/* Footer */}
      <footer className="w-full border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-bold text-slate-700">
            <Heart className="w-4 h-4 text-teal-600 fill-teal-600" />
            <span>ArogyaLink • Dedicated to Senior Dignity &amp; Care</span>
          </div>
          <p className="text-slate-400">
            Designed for senior citizens &amp; family caregivers. In extreme medical distress, always dial 108 / 911 / 112 directly.
          </p>
        </div>
      </footer>

      {/* 5-Minute Medicine Reminder Modal (Requirements 1, 2, 3, 4) */}
      <MedicineReminderModal
        reminder={activeReminder}
        profile={profile}
        onTake={handleMarkTaken}
        onMiss={handleMarkMissed}
        highContrast={highContrast}
      />

      {/* Emergency SOS Modal */}
      <SosModal
        isOpen={isSosOpen}
        onClose={() => setIsSosOpen(false)}
        profile={profile}
        caregivers={caregivers}
        facilities={facilities}
      />

      {/* Add Medicine Modal */}
      <AddMedicineModal
        isOpen={isAddMedOpen}
        onClose={() => setIsAddMedOpen(false)}
        onAddMedicine={handleAddMedicine}
      />
    </div>
  );
}
