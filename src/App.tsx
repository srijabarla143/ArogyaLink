/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Pill,
  Activity,
  Sparkles,
  MapPin,
  ShieldCheck,
  ShieldAlert,
  Heart,
  CheckCircle2,
  XCircle,
  X,
  Loader2,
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
import { AuthPage } from './components/AuthPage';
import { MEDICAL_FACILITIES } from './data/facilities';
import {
  Medicine,
  VitalRecord,
  CaregiverContact,
  MedicalFacility,
  SeniorProfile,
  FontSizeSetting,
  ActiveReminder,
  MedicineHistoryRecord,
  CaregiverAlert,
  AuthUser,
} from './types';
import { playSuccessChime, speakText, stopMedicineAlarm } from './utils/audio';
import { apiRequest, getAuthToken, setAuthToken } from './utils/api';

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

interface DashboardStateResponse {
  patientId: string;
  patientProfile: SeniorProfile;
  medicines: Medicine[];
  medicineHistory: MedicineHistoryRecord[];
  caregiverAlerts: CaregiverAlert[];
  vitals: VitalRecord[];
  caregivers: CaregiverContact[];
}

export default function App() {
  // Authentication State
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [isLoadingDashboard, setIsLoadingDashboard] = useState<boolean>(false);

  // Clinical & Database-backed State
  const [profile, setProfile] = useState<SeniorProfile>({
    name: 'Senior Patient',
    age: 70,
    gender: 'Male',
    bloodGroup: 'B Positive (B+)',
    primaryCondition: 'General Wellness',
    allergies: ['None recorded'],
    doctorName: 'Dr. Anita Roy, MD',
    doctorPhone: '+91 98765 43210',
    hospitalName: 'Apollo City Multispecialty Hospital',
    homeAddress: 'New Delhi',
  });
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [vitals, setVitals] = useState<VitalRecord[]>([]);
  const [medicineHistory, setMedicineHistory] = useState<MedicineHistoryRecord[]>([]);
  const [caregiverAlerts, setCaregiverAlerts] = useState<CaregiverAlert[]>([]);
  const [caregivers, setCaregivers] = useState<CaregiverContact[]>([]);
  const [facilities] = useState<MedicalFacility[]>(MEDICAL_FACILITIES);

  // Accessibility State
  const [fontSize, setFontSize] = useState<FontSizeSetting>('normal');
  const [highContrast, setHighContrast] = useState<boolean>(false);

  // Active Tab
  const [activeTab, setActiveTab] = useState<
    'today' | 'vitals' | 'ai' | 'map' | 'caregiver'
  >('today');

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

  // Real-time WebSocket state & notification tracking
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const triggeredSetRef = useRef<Set<string>>(new Set());
  const knownAlertIdsRef = useRef<Set<string>>(new Set());
  const alertsInitializedRef = useRef<boolean>(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showTimedToast = useCallback(
    (nextToast: { message: string; subMessage?: string; type: 'success' | 'missed' }, durationMs = 6000) => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      setToast(nextToast);
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, durationMs);
    },
    []
  );

  const loadDashboardState = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) {
      setIsLoadingDashboard(true);
    }
    try {
      const data = await apiRequest<DashboardStateResponse>('/api/dashboard/state');
      setProfile(data.patientProfile);
      setMedicines(data.medicines);
      setMedicineHistory(data.medicineHistory);
      setCaregiverAlerts(data.caregiverAlerts);
      data.caregiverAlerts.forEach((a) => knownAlertIdsRef.current.add(a.id));
      alertsInitializedRef.current = true;
      setVitals(data.vitals);
      setCaregivers(data.caregivers);
    } catch (err) {
      console.error('Failed to load dashboard state:', err);
    } finally {
      if (!options?.silent) {
        setIsLoadingDashboard(false);
      }
    }
  }, []);

  // Verify active cookie session on initial load
  useEffect(() => {
    let mounted = true;
    const verifySession = async () => {
      try {
        const res = await apiRequest<{ user: AuthUser }>('/api/auth/me');
        if (!mounted) return;
        setCurrentUser(res.user);
        setActiveTab(res.user.role === 'Caregiver' ? 'caregiver' : 'today');
        await loadDashboardState();
      } catch {
        if (mounted) {
          setCurrentUser(null);
        }
      } finally {
        if (mounted) {
          setIsCheckingAuth(false);
        }
      }
    };
    verifySession();
    return () => {
      mounted = false;
    };
  }, [loadDashboardState]);

  // Role-based redirection upon Login / Registration
  const handleAuthSuccess = async (user: AuthUser) => {
    setCurrentUser(user);
    setActiveTab(user.role === 'Caregiver' ? 'caregiver' : 'today');
    await loadDashboardState();
  };

  // Logout
  const handleLogout = async () => {
    stopMedicineAlarm();
    setActiveReminder(null);
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed clearing client state even if request fails
    }
    setAuthToken(null);
    setCurrentUser(null);
    setWsConnected(false);
    knownAlertIdsRef.current.clear();
    alertsInitializedRef.current = false;
    setMedicines([]);
    setMedicineHistory([]);
    setCaregiverAlerts([]);
    setVitals([]);
    setCaregivers([]);
    setToast(null);
  };

  // Caregiver profile updated callback
  const handleCaregiverProfileUpdated = (updated: AuthUser) => {
    setCurrentUser(updated);
    loadDashboardState({ silent: true });
  };

  // Handle incoming real-time or polled missed medicine alert idempotently
  const handleIncomingCaregiverAlert = useCallback(
    (incoming: CaregiverAlert) => {
      const isBrandNew =
        alertsInitializedRef.current && !knownAlertIdsRef.current.has(incoming.id) && !incoming.read;
      knownAlertIdsRef.current.add(incoming.id);

      setCaregiverAlerts((prev) => {
        if (prev.some((a) => a.id === incoming.id)) {
          return prev.map((a) => (a.id === incoming.id ? incoming : a));
        }
        return [incoming, ...prev];
      });

      if (incoming.medicineId) {
        setMedicines((prev) =>
          prev.map((m) =>
            m.id === incoming.medicineId
              ? { ...m, status: 'Missed', takenToday: false, missedAt: incoming.missedTime }
              : m
          )
        );
      }

      if (isBrandNew) {
        playSuccessChime();
        showTimedToast(
          {
            message: 'Medicine Missed Alert!',
            subMessage: incoming.message,
            type: 'missed',
          },
          8000
        );
      }
    },
    [showTimedToast]
  );

  // Fetch notifications specifically for the authenticated Caregiver
  const fetchCaregiverNotifications = useCallback(
    async (caregiverId: string) => {
      try {
        const res = await apiRequest<{ notifications: CaregiverAlert[]; unreadCount: number }>(
          `/api/notifications/caregiver/${encodeURIComponent(caregiverId)}`
        );

        let detectedNewUnread = false;
        const freshUnread: CaregiverAlert[] = [];

        for (const n of res.notifications) {
          if (alertsInitializedRef.current && !knownAlertIdsRef.current.has(n.id) && !n.read) {
            detectedNewUnread = true;
            freshUnread.push(n);
          }
          knownAlertIdsRef.current.add(n.id);
        }

        alertsInitializedRef.current = true;
        setCaregiverAlerts(res.notifications);

        if (detectedNewUnread && freshUnread.length > 0) {
          playSuccessChime();
          showTimedToast(
            {
              message: 'Medicine Missed Alert!',
              subMessage: freshUnread[0].message,
              type: 'missed',
            },
            8000
          );
          loadDashboardState({ silent: true });
        }
      } catch (err) {
        console.error('Failed to sync caregiver notifications:', err);
      }
    },
    [loadDashboardState, showTimedToast]
  );

  // Mark a missed medicine notification as read
  const handleMarkNotificationRead = useCallback(async (notificationId: string) => {
    const res = await apiRequest<{ notification: CaregiverAlert }>(
      `/api/notifications/${encodeURIComponent(notificationId)}/read`,
      { method: 'PUT' }
    );
    setCaregiverAlerts((prev) =>
      prev.map((a) => (a.id === notificationId ? res.notification : a))
    );
  }, []);

  // Real-time WebSocket + automatic polling fallback for Caregiver notifications
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'Caregiver') {
      setWsConnected(false);
      return;
    }

    let isDisposed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempt = 0;

    // Immediate fetch on login/mount
    fetchCaregiverNotifications(currentUser.id);

    const connectWebSocket = () => {
      if (isDisposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const token = getAuthToken();
      const wsUrl = `${protocol}//${window.location.host}/ws${
        token ? `?token=${encodeURIComponent(token)}` : ''
      }`;

      try {
        ws = new WebSocket(wsUrl);
      } catch {
        setWsConnected(false);
        return;
      }

      ws.onopen = () => {
        if (isDisposed) return;
        reconnectAttempt = 0;
        setWsConnected(true);
      };

      ws.onmessage = (event) => {
        if (isDisposed) return;
        try {
          const payload = JSON.parse(event.data);
          if (payload?.type === 'notification:missed_medicine' && payload.notification) {
            handleIncomingCaregiverAlert(payload.notification);
          } else if (payload?.type === 'notification:read' && payload.notificationId) {
            setCaregiverAlerts((prev) =>
              prev.map((a) =>
                a.id === payload.notificationId
                  ? { ...a, read: true, readAt: payload.readAt || new Date().toISOString() }
                  : a
              )
            );
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (isDisposed) return;
        setWsConnected(false);
        const delay = Math.min(15000, 3000 * Math.pow(1.5, reconnectAttempt));
        reconnectAttempt += 1;
        reconnectTimer = setTimeout(connectWebSocket, delay);
      };

      ws.onerror = () => {
        setWsConnected(false);
      };
    };

    connectWebSocket();

    // Resilient API polling fallback every 8 seconds so notifications arrive even if WS drops
    const pollInterval = setInterval(() => {
      if (!isDisposed) {
        fetchCaregiverNotifications(currentUser.id);
      }
    }, 8000);

    return () => {
      isDisposed = true;
      setWsConnected(false);
      clearInterval(pollInterval);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [currentUser, fetchCaregiverNotifications, handleIncomingCaregiverAlert]);

  // Request browser notification permission if available when authenticated
  useEffect(() => {
    if (currentUser && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }, [currentUser]);

  // Scheduled Reminder Clock Tick (runs every 1 second while authenticated)
  useEffect(() => {
    if (!currentUser) return;

    const clockInterval = setInterval(() => {
      const now = new Date();
      const currentMinuteKey = `${now.getHours()}:${now.getMinutes()}`;

      if (activeReminder) return;

      for (const med of medicines) {
        if (med.status === 'Pending') {
          const reminderKey = `${med.id}-${currentMinuteKey}`;

          if (checkTimeMatchesNow(med.exactTime, now)) {
            if (!triggeredSetRef.current.has(reminderKey)) {
              triggeredSetRef.current.add(reminderKey);
              triggerMedicineAlarm(med);
              break;
            }
          }
        }
      }
    }, 1000);

    return () => clearInterval(clockInterval);
  }, [currentUser, medicines, activeReminder]);

  // Trigger Active Reminder Alarm
  const triggerMedicineAlarm = (med: Medicine) => {
    setActiveReminder({
      medicineId: med.id,
      medicineName: med.name,
      dosage: med.dosage,
      scheduledTime: med.exactTime,
      instructions: med.instructions,
      pillColor: med.pillColor,
      remainingSeconds: 300,
    });

    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('Time to take your medicine!', {
          body: `Please take ${med.name} (${med.dosage}) - ${med.exactTime}`,
          icon: '/favicon.ico',
        });
      } catch {
        // Ignore notification errors in sandboxed iframes
      }
    }
  };

  // When User Clicks "Taken"
  const handleMarkTaken = async (medicineId: string) => {
    stopMedicineAlarm();
    setActiveReminder(null);

    const targetMed = medicines.find((m) => m.id === medicineId);
    const targetedMedName = targetMed?.name || 'Medicine';

    try {
      const res = await apiRequest<{
        status: 'Taken';
        takenAt: string;
        remainingStock: number;
        historyEntry: MedicineHistoryRecord;
      }>(`/api/medicines/${encodeURIComponent(medicineId)}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: 'Taken' }),
      });

      setMedicines((prev) =>
        prev.map((med) =>
          med.id === medicineId
            ? {
                ...med,
                status: 'Taken',
                takenToday: true,
                takenAt: res.takenAt,
                missedAt: undefined,
                remainingStock: res.remainingStock,
              }
            : med
        )
      );
      setMedicineHistory((prev) => [res.historyEntry, ...prev]);

      playSuccessChime();
      speakText('Medicine taken successfully. Great job!');

      setToast({
        message: 'Medicine taken successfully.',
        subMessage: `${targetedMedName} recorded as taken at ${res.takenAt}.`,
        type: 'success',
      });
      setTimeout(() => setToast(null), 5000);
    } catch (err: any) {
      setToast({
        message: 'Unable to record taken medicine.',
        subMessage: err.message,
        type: 'missed',
      });
      setTimeout(() => setToast(null), 5000);
    }
  };

  // When User Clicks "Missed" or 5-Minute Window Expires
  const handleMarkMissed = async (medicineId: string) => {
    stopMedicineAlarm();
    setActiveReminder(null);

    try {
      const res = await apiRequest<{
        status: 'Missed';
        missedAt: string;
        historyEntry: MedicineHistoryRecord;
        alert: CaregiverAlert;
      }>(`/api/medicines/${encodeURIComponent(medicineId)}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: 'Missed' }),
      });

      setMedicines((prev) =>
        prev.map((med) =>
          med.id === medicineId
            ? {
                ...med,
                status: 'Missed',
                takenToday: false,
                missedAt: res.missedAt,
              }
            : med
        )
      );
      setMedicineHistory((prev) =>
        prev.some((h) => h.id === res.historyEntry.id) ? prev : [res.historyEntry, ...prev]
      );
      knownAlertIdsRef.current.add(res.alert.id);
      setCaregiverAlerts((prev) =>
        prev.some((a) => a.id === res.alert.id) ? prev : [res.alert, ...prev]
      );

      speakText('Medicine marked as missed. Caregiver alert has been sent.');

      showTimedToast(
        {
          message: 'Medicine marked as missed.',
          subMessage: `Alert sent to caregiver: "${res.alert.message}"`,
          type: 'missed',
        },
        6000
      );
    } catch (err: any) {
      showTimedToast(
        {
          message: 'Unable to update missed status.',
          subMessage: err.message,
          type: 'missed',
        },
        5000
      );
    }
  };

  // Toggle take for standard list
  const handleToggleTake = async (id: string) => {
    const med = medicines.find((m) => m.id === id);
    if (!med) return;

    if (med.status === 'Taken') {
      try {
        await apiRequest(`/api/medicines/${encodeURIComponent(id)}/status`, {
          method: 'POST',
          body: JSON.stringify({ status: 'Pending' }),
        });
        setMedicines((prev) =>
          prev.map((m) =>
            m.id === id ? { ...m, status: 'Pending', takenToday: false, takenAt: undefined } : m
          )
        );
      } catch (err) {
        console.error(err);
      }
    } else {
      await handleMarkTaken(id);
    }
  };

  // Add new medicine with scheduled time (persisted in SQLite)
  const handleAddMedicine = async (
    newMedData: Omit<Medicine, 'id' | 'takenToday' | 'status'>
  ) => {
    try {
      const res = await apiRequest<{ medicine: Medicine }>('/api/medicines', {
        method: 'POST',
        body: JSON.stringify(newMedData),
      });
      setMedicines((prev) => [res.medicine, ...prev]);
      playSuccessChime();
      speakText(
        `Scheduled reminder set for ${res.medicine.name} at ${res.medicine.exactTime}.`
      );
    } catch (err: any) {
      setToast({
        message: 'Failed to save medicine schedule.',
        subMessage: err.message,
        type: 'missed',
      });
      setTimeout(() => setToast(null), 5000);
    }
  };

  // Add new vital reading (persisted in SQLite)
  const handleAddVital = async (newVitalData: Omit<VitalRecord, 'id'>) => {
    try {
      const res = await apiRequest<{ vital: VitalRecord }>('/api/vitals', {
        method: 'POST',
        body: JSON.stringify(newVitalData),
      });
      setVitals((prev) => [res.vital, ...prev]);
    } catch (err: any) {
      setToast({
        message: 'Failed to save vital reading.',
        subMessage: err.message,
        type: 'missed',
      });
      setTimeout(() => setToast(null), 5000);
    }
  };

  // Open Gemini AI explainer for specific pill
  const handleOpenExplain = (med: Medicine) => {
    setMedicineToExplain(med);
    setActiveTab('ai');
  };

  // Calculate adherence percentage & unread notification count
  const totalMeds = medicines.length;
  const takenMeds = medicines.filter((m) => m.status === 'Taken').length;
  const adherencePercentage = totalMeds > 0 ? Math.round((takenMeds / totalMeds) * 100) : 100;
  const unreadAlertCount = caregiverAlerts.filter((a) => !a.read).length;

  const fontSizeWrapperClass =
    fontSize === 'jumbo' ? 'text-lg' : fontSize === 'large' ? 'text-base' : 'text-sm';

  // Loading Screen while verifying session cookie
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen w-full bg-gradient-to-br from-slate-50 via-blue-50 to-purple-50 flex flex-col items-center justify-center gap-4 font-['Plus_Jakarta_Sans',sans-serif]">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-purple-600 to-blue-600 flex items-center justify-center text-white shadow-lg">
          <Heart className="w-7 h-7 fill-white" />
        </div>
        <div className="flex items-center gap-2 text-slate-700 font-bold text-sm">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
          <span>Connecting to ArogyaLink...</span>
        </div>
      </div>
    );
  }

  // Unauthenticated -> Show Login / Registration / Forgot Password
  if (!currentUser) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />;
  }

  return (
    <div
      className={`min-h-screen flex flex-col font-['Plus_Jakarta_Sans',sans-serif] transition-colors ${
        highContrast ? 'bg-black text-white' : 'bg-slate-50 text-slate-800'
      } ${fontSizeWrapperClass}`}
    >
      {/* Top Header & Accessibility Bar */}
      <Header
        currentUser={currentUser}
        onLogout={handleLogout}
        fontSize={fontSize}
        setFontSize={setFontSize}
        highContrast={highContrast}
        setHighContrast={setHighContrast}
        profile={profile}
        onTriggerSos={() => setIsSosOpen(true)}
        adherencePercentage={adherencePercentage}
      />

      {/* Main Navigation Bar */}
      <nav
        className={`w-full border-b sticky top-[104px] z-20 transition ${
          highContrast ? 'bg-zinc-950 border-yellow-500/50' : 'bg-white/90 backdrop-blur-md border-slate-200'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 flex items-center justify-between overflow-x-auto scrollbar-none py-2 gap-1 sm:gap-2">
          {[
            {
              id: 'today',
              label: "Today's Schedule & Reminders",
              icon: <Pill className="w-4 h-4" />,
              count: medicines.filter((m) => m.status === 'Pending').length,
            },
            { id: 'vitals', label: 'Vitals & BP Log', icon: <Activity className="w-4 h-4" /> },
            { id: 'ai', label: 'Arogya AI Guide', icon: <Sparkles className="w-4 h-4 text-teal-500" /> },
            { id: 'map', label: 'Nearby Hospitals & Care', icon: <MapPin className="w-4 h-4" /> },
            {
              id: 'caregiver',
              label: 'Caregiver Portal',
              icon: <ShieldCheck className="w-4 h-4 text-indigo-500" />,
              alertCount: unreadAlertCount,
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
                    ? tab.id === 'caregiver'
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                      : 'bg-teal-700 text-white shadow-sm shadow-teal-700/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.count !== undefined && tab.count > 0 && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold tabular-nums ${
                      isActive ? 'bg-teal-900 text-teal-200' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {tab.count} due
                  </span>
                )}
                {tab.alertCount !== undefined && tab.alertCount > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full font-black bg-rose-600 text-white tabular-nums">
                    {tab.alertCount} alert{tab.alertCount > 1 ? 's' : ''}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Floating Confirmation / Alert Toast */}
      {toast && (
        <div className="fixed top-28 right-4 z-50 max-w-md w-full animate-in slide-in-from-top duration-300">
          <div
            className={`p-4 sm:p-5 rounded-2xl shadow-xl border-2 flex items-start gap-3 ${
              toast.type === 'success'
                ? 'bg-emerald-50 text-emerald-950 border-emerald-400'
                : 'bg-rose-50 text-rose-950 border-rose-400'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 ${
                toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
              }`}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-6 h-6" />
              ) : (
                <XCircle className="w-6 h-6" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="font-black text-base font-['Outfit']">{toast.message}</h4>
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
        {isLoadingDashboard && medicines.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
            <span className="text-sm font-semibold">Loading your health records...</span>
          </div>
        ) : (
          <>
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
                adherencePercentage={adherencePercentage}
                missedMeds={medicines
                  .filter((m) => m.status === 'Missed')
                  .map((m) => ({
                    name: m.name,
                    dosage: m.dosage,
                    scheduledTime: m.exactTime,
                  }))}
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
                currentUser={currentUser}
                profile={profile}
                medicines={medicines}
                caregivers={caregivers}
                vitals={vitals}
                caregiverAlerts={caregiverAlerts}
                adherencePercentage={adherencePercentage}
                highContrast={highContrast}
                wsConnected={wsConnected}
                onCaregiverProfileUpdated={handleCaregiverProfileUpdated}
                onMarkNotificationRead={handleMarkNotificationRead}
                onPatientLinked={() => loadDashboardState({ silent: true })}
              />
            )}
          </>
        )}
      </main>

      {/* Fixed Bottom Floating Quick SOS Button */}
      <div className="fixed bottom-5 right-5 z-40">
        <button
          onClick={() => setIsSosOpen(true)}
          className="group relative flex items-center gap-2.5 px-5 py-3.5 rounded-full bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white font-black text-sm sm:text-base shadow-2xl shadow-red-600/50 border-2 border-white ring-4 ring-red-400/40 transition transform active:scale-95 cursor-pointer"
        >
          <ShieldAlert className="w-6 h-6" />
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

      {/* 5-Minute Medicine Reminder Modal */}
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
