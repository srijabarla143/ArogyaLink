import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  ShieldCheck,
  Bell,
  Phone,
  Send,
  Pill,
  CheckCircle2,
  Clock,
  UserCheck,
  Heart,
  AlertOctagon,
  Pencil,
  Save,
  X,
  Camera,
  Trash2,
  Mail,
  MapPin,
  Calendar,
  User,
  Loader2,
  AlertCircle,
  Eye,
  Check,
  Wifi,
  Link2,
} from 'lucide-react';
import {
  Medicine,
  CaregiverContact,
  SeniorProfile,
  VitalRecord,
  CaregiverAlert,
  AuthUser,
} from '../types';
import { playSuccessChime, speakText } from '../utils/audio';
import { apiRequest } from '../utils/api';

interface CaregiverPortalProps {
  currentUser: AuthUser;
  profile: SeniorProfile;
  medicines: Medicine[];
  caregivers: CaregiverContact[];
  vitals: VitalRecord[];
  caregiverAlerts: CaregiverAlert[];
  adherencePercentage: number;
  highContrast: boolean;
  wsConnected?: boolean;
  onCaregiverProfileUpdated: (updated: AuthUser) => void;
  onMarkNotificationRead: (notificationId: string) => Promise<void>;
  onPatientLinked?: () => void;
}

interface CaregiverProfileForm {
  fullName: string;
  mobile: string;
  email: string;
  age: string;
  gender: string;
  relationship: string;
  address: string;
  profilePicture: string;
}

export const CaregiverPortal: React.FC<CaregiverPortalProps> = ({
  currentUser,
  profile,
  medicines,
  caregivers,
  caregiverAlerts,
  adherencePercentage,
  highContrast,
  wsConnected = false,
  onCaregiverProfileUpdated,
  onMarkNotificationRead,
  onPatientLinked,
}) => {
  const isCaregiverUser = currentUser.role === 'Caregiver';

  const [customNudge, setCustomNudge] = useState<string>('');
  const [nudgeSent, setNudgeSent] = useState<boolean>(false);
  const [nudgeError, setNudgeError] = useState<string | null>(null);
  const [refillStatus, setRefillStatus] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'caregiver-profile' | 'alerts' | 'contacts' | 'profile'
  >('overview');

  // Missed Medicine Alerts & Notification History State
  const [alertFilter, setAlertFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [markingReadId, setMarkingReadId] = useState<string | null>(null);
  const [markReadError, setMarkReadError] = useState<string | null>(null);
  const [selectedAlertDetails, setSelectedAlertDetails] = useState<CaregiverAlert | null>(null);

  // Patient Link State (for Caregivers)
  const [showLinkPatientBox, setShowLinkPatientBox] = useState<boolean>(false);
  const [linkIdentifier, setLinkIdentifier] = useState<string>('');
  const [isLinkingPatient, setIsLinkingPatient] = useState<boolean>(false);
  const [linkFeedback, setLinkFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Caregiver DB Profile State
  const [savedCaregiver, setSavedCaregiver] = useState<AuthUser | null>(
    isCaregiverUser ? currentUser : null
  );
  const [isLoadingProfile, setIsLoadingProfile] = useState<boolean>(false);
  const [profileLoadError, setProfileLoadError] = useState<string | null>(null);

  // Edit Mode State
  const [isEditingProfile, setIsEditingProfile] = useState<boolean>(false);
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const toFormState = (u: AuthUser): CaregiverProfileForm => ({
    fullName: u.fullName || '',
    mobile: u.mobile || '',
    email: u.email || '',
    age: u.age ? String(u.age) : '',
    gender: u.gender || 'Female',
    relationship: u.relationship || 'Family Caregiver',
    address: u.address || '',
    profilePicture: u.profilePicture || '',
  });

  const [formState, setFormState] = useState<CaregiverProfileForm>(() =>
    toFormState(currentUser)
  );

  // Fetch latest caregiver profile from database
  const fetchCaregiverProfile = async (targetId: string) => {
    setIsLoadingProfile(true);
    setProfileLoadError(null);
    try {
      const res = await apiRequest<{ caregiver: AuthUser }>(
        `/api/caregiver/profile/${encodeURIComponent(targetId)}`
      );
      setSavedCaregiver(res.caregiver);
      setFormState(toFormState(res.caregiver));
    } catch (err: any) {
      setProfileLoadError(err.message || 'Unable to load caregiver profile from database.');
    } finally {
      setIsLoadingProfile(false);
    }
  };

  const primaryCaregiverId = caregivers[0]?.id;

  useEffect(() => {
    if (isCaregiverUser) {
      fetchCaregiverProfile(currentUser.id);
    } else if (primaryCaregiverId) {
      // Patient viewing primary caregiver's saved DB profile (read-only)
      fetchCaregiverProfile(primaryCaregiverId);
    } else {
      setSavedCaregiver(null);
    }
  }, [currentUser.id, isCaregiverUser, primaryCaregiverId]);

  const lowStockMeds = medicines.filter((m) => m.remainingStock <= 5);
  const takenCount = medicines.filter((m) => m.status === 'Taken').length;
  const missedCount = medicines.filter((m) => m.status === 'Missed').length;

  const sortedAlerts = [...caregiverAlerts].sort((a, b) => {
    const tA = new Date(a.createdAt || 0).getTime();
    const tB = new Date(b.createdAt || 0).getTime();
    return tB - tA;
  });
  const unreadAlerts = sortedAlerts.filter((a) => !a.read);
  const unreadCount = unreadAlerts.length;
  const filteredAlerts =
    alertFilter === 'unread'
      ? sortedAlerts.filter((a) => !a.read)
      : alertFilter === 'read'
      ? sortedAlerts.filter((a) => a.read)
      : sortedAlerts;

  const handleMarkAsReadClick = async (notificationId: string) => {
    setMarkReadError(null);
    setMarkingReadId(notificationId);
    try {
      await onMarkNotificationRead(notificationId);
      if (selectedAlertDetails?.id === notificationId) {
        setSelectedAlertDetails((prev) =>
          prev ? { ...prev, read: true, readAt: new Date().toISOString() } : prev
        );
      }
    } catch (err: any) {
      setMarkReadError(err.message || 'Unable to mark notification as read.');
    } finally {
      setMarkingReadId(null);
    }
  };

  const handleLinkPatientSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkIdentifier.trim()) return;
    setIsLinkingPatient(true);
    setLinkFeedback(null);
    try {
      const res = await apiRequest<{ message: string; caregiver: AuthUser }>(
        '/api/caregiver/link-patient',
        {
          method: 'POST',
          body: JSON.stringify({ identifier: linkIdentifier.trim() }),
        }
      );
      setLinkFeedback({ type: 'success', text: res.message });
      setLinkIdentifier('');
      onCaregiverProfileUpdated(res.caregiver);
      onPatientLinked?.();
    } catch (err: any) {
      setLinkFeedback({
        type: 'error',
        text: err.message || 'Could not find a patient with that email or mobile number.',
      });
    } finally {
      setIsLinkingPatient(false);
    }
  };

  const handleSendNudge = async (presetText?: string) => {
    const message = (presetText || customNudge).trim();
    if (!message) return;
    setNudgeError(null);

    try {
      await apiRequest('/api/caregiver/nudge', {
        method: 'POST',
        body: JSON.stringify({ message }),
      });
      playSuccessChime();
      speakText(`Notification from family: ${message}`);
      setNudgeSent(true);
      setCustomNudge('');
      setTimeout(() => setNudgeSent(false), 3500);
    } catch (err: any) {
      setNudgeError(err.message || 'Could not send encouragement message.');
    }
  };

  const handleStartEdit = () => {
    if (!savedCaregiver) return;
    setFormState(toFormState(savedCaregiver));
    setFieldErrors({});
    setSaveErrorMsg(null);
    setSaveSuccessMsg(null);
    setIsEditingProfile(true);
  };

  const handleCancelEdit = () => {
    if (savedCaregiver) {
      setFormState(toFormState(savedCaregiver));
    }
    setFieldErrors({});
    setSaveErrorMsg(null);
    setIsEditingProfile(false);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      setFieldErrors((prev) => ({
        ...prev,
        profilePicture: 'Please choose a PNG, JPG, WEBP, or GIF image.',
      }));
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setFieldErrors((prev) => ({
        ...prev,
        profilePicture: 'Profile picture must be smaller than 2MB.',
      }));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormState((prev) => ({ ...prev, profilePicture: reader.result as string }));
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next.profilePicture;
          return next;
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const validateProfileForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!formState.fullName.trim() || formState.fullName.trim().length < 2) {
      errors.fullName = 'Full Name must be at least 2 characters.';
    }

    const cleanedMobile = formState.mobile.replace(/[\s\-()]/g, '').trim();
    if (!/^\+?\d{10,15}$/.test(cleanedMobile)) {
      errors.mobile = 'Please enter a valid 10 to 15 digit mobile number.';
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(formState.email.trim())) {
      errors.email = 'Please enter a valid email address.';
    }

    const parsedAge = Number(formState.age);
    if (!formState.age.trim() || !Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 120) {
      errors.age = 'Age must be a whole number between 18 and 120.';
    }

    if (!formState.gender.trim()) {
      errors.gender = 'Please select a gender.';
    }

    if (!formState.relationship.trim() || formState.relationship.trim().length < 2) {
      errors.relationship = 'Please specify your relationship with the patient.';
    }

    if (!formState.address.trim() || formState.address.trim().length < 3) {
      errors.address = 'Please enter a valid address (at least 3 characters).';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveErrorMsg(null);
    setSaveSuccessMsg(null);

    if (!savedCaregiver || !isCaregiverUser) return;
    if (!validateProfileForm()) {
      setSaveErrorMsg('Please fix the highlighted fields before saving.');
      return;
    }

    setIsSavingProfile(true);
    try {
      const res = await apiRequest<{ message: string; caregiver: AuthUser }>(
        `/api/caregiver/profile/${encodeURIComponent(savedCaregiver.id)}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            fullName: formState.fullName.trim(),
            mobile: formState.mobile.trim(),
            email: formState.email.trim(),
            age: Number(formState.age),
            gender: formState.gender.trim(),
            relationship: formState.relationship.trim(),
            address: formState.address.trim(),
            profilePicture: formState.profilePicture,
          }),
        }
      );

      setSavedCaregiver(res.caregiver);
      setFormState(toFormState(res.caregiver));
      setIsEditingProfile(false);
      setFieldErrors({});
      setSaveSuccessMsg(res.message || 'Profile updated successfully.');
      onCaregiverProfileUpdated(res.caregiver);
      playSuccessChime();

      setTimeout(() => {
        setSaveSuccessMsg(null);
      }, 5000);
    } catch (err: any) {
      setSaveErrorMsg(err.message || 'Failed to update caregiver profile. Please try again.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const displayedCaregiver = savedCaregiver;

  return (
    <div className="space-y-6">
      {/* Caregiver Welcome Banner */}
      <div
        className={`p-6 sm:p-8 rounded-3xl border transition shadow-sm ${
          highContrast
            ? 'bg-black text-yellow-300 border-yellow-400'
            : 'bg-gradient-to-r from-indigo-900 via-purple-900 to-blue-900 text-white border-indigo-700/50'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-indigo-100 text-xs font-bold uppercase tracking-wider border border-white/20">
              <ShieldCheck className="w-4 h-4" />
              <span>Family &amp; Caregiver Supervisory Hub</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black font-['Outfit'] tracking-tight">
              Monitoring {profile.name} (Age {profile.age})
            </h2>
            <p className="text-indigo-100/85 text-sm sm:text-base leading-relaxed">
              Real-time synchronization of medicine intake, vital logs, and instant missed-dose alerts.
              {isCaregiverUser && displayedCaregiver ? (
                <>
                  {' '}
                  Signed in as <strong className="text-white">{displayedCaregiver.fullName}</strong>.
                </>
              ) : null}
            </p>
            {isCaregiverUser && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('caregiver-profile');
                    if (savedCaregiver) {
                      handleStartEdit();
                    }
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-indigo-900 hover:bg-indigo-50 text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit My Caregiver Profile</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="bg-white/10 backdrop-blur-md px-5 py-3 rounded-2xl border border-white/15 text-center min-w-[130px]">
              <div className="text-3xl font-black text-emerald-300 tabular-nums">
                {adherencePercentage}%
              </div>
              <div className="text-xs text-indigo-100 font-bold uppercase tracking-wider">
                Adherence Rate
              </div>
            </div>
            <div className="bg-white/10 backdrop-blur-md px-5 py-3 rounded-2xl border border-white/15 text-center min-w-[130px]">
              <div className="text-3xl font-black text-white tabular-nums">
                {takenCount}/{medicines.length}
              </div>
              <div className="text-xs text-indigo-100 font-bold uppercase tracking-wider">
                Pills Taken Today
              </div>
            </div>
            {missedCount > 0 && (
              <div className="bg-rose-500/20 border border-rose-400/40 px-4 py-3 rounded-2xl text-center min-w-[110px]">
                <div className="text-3xl font-black text-rose-200 tabular-nums">{missedCount}</div>
                <div className="text-xs text-rose-100 font-bold uppercase tracking-wider">
                  Missed Doses
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Navigation sub-tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 rounded-xl text-sm font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === 'overview'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Caregiver Overview
        </button>
        <button
          onClick={() => setActiveTab('caregiver-profile')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === 'caregiver-profile'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <User className="w-4 h-4" />
          <span>Caregiver Profile</span>
        </button>
        <button
          onClick={() => setActiveTab('alerts')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === 'alerts'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Bell className={`w-4 h-4 ${activeTab === 'alerts' ? 'text-white' : 'text-rose-500'}`} />
          <span>Missed Medicine Alerts</span>
          {unreadCount > 0 ? (
            <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-xs font-black tabular-nums">
              {unreadCount} new
            </span>
          ) : caregiverAlerts.length > 0 ? (
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                activeTab === 'alerts' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {caregiverAlerts.length}
            </span>
          ) : null}
        </button>
        <button
          onClick={() => setActiveTab('contacts')}
          className={`px-4 py-2 rounded-xl text-sm font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === 'contacts'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Emergency Contacts ({caregivers.length})
        </button>
        <button
          onClick={() => setActiveTab('profile')}
          className={`px-4 py-2 rounded-xl text-sm font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === 'profile'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Senior Medical Profile
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Urgent Missed Medicine Alerts Banner */}
          {sortedAlerts.length > 0 && (
            <div
              className={`p-5 rounded-3xl border-2 shadow-sm space-y-3 ${
                unreadCount > 0
                  ? 'bg-rose-50 border-rose-400'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className={`flex items-center gap-2 font-extrabold text-sm sm:text-base font-['Outfit'] ${
                    unreadCount > 0 ? 'text-rose-900' : 'text-slate-800'
                  }`}
                >
                  <AlertOctagon
                    className={`w-5 h-5 ${unreadCount > 0 ? 'text-rose-600 animate-pulse' : 'text-slate-500'}`}
                  />
                  <span>
                    Missed Medicine Alerts ({unreadCount} Unread / {sortedAlerts.length} Total)
                  </span>
                </div>
                <button
                  onClick={() => setActiveTab('alerts')}
                  className={`text-xs font-extrabold underline cursor-pointer ${
                    unreadCount > 0
                      ? 'text-rose-700 hover:text-rose-900'
                      : 'text-indigo-700 hover:text-indigo-900'
                  }`}
                >
                  Open Notification History →
                </button>
              </div>

              <div className="space-y-2">
                {(unreadAlerts.length > 0 ? unreadAlerts : sortedAlerts).slice(0, 2).map((alert) => (
                  <div
                    key={alert.id}
                    className="p-4 rounded-2xl bg-white border border-rose-200 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-2xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black uppercase">
                          Status: {alert.status || 'MISSED'}
                        </span>
                        {!alert.read && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase">
                            Unread
                          </span>
                        )}
                        <span className="text-xs text-slate-500 font-semibold">
                          {alert.notificationDateTime || alert.timestamp}
                        </span>
                      </div>
                      <p className="text-sm font-extrabold text-rose-950">{alert.message}</p>
                      <div className="text-xs text-slate-600 font-medium">
                        Patient: <strong>{alert.patientName}</strong> • Medicine:{' '}
                        <strong>
                          {alert.medicineName} ({alert.dosage})
                        </strong>{' '}
                        • Scheduled: <strong>{alert.scheduledTime}</strong> • Missed:{' '}
                        <strong>
                          {alert.missedDate} at {alert.missedTime}
                        </strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedAlertDetails(alert)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1 transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Details</span>
                      </button>
                      {!alert.read && isCaregiverUser && (
                        <button
                          type="button"
                          onClick={() => handleMarkAsReadClick(alert.id)}
                          disabled={markingReadId === alert.id}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{markingReadId === alert.id ? 'Updating...' : 'Mark as Read'}</span>
                        </button>
                      )}
                      <a
                        href={`tel:${caregivers[0]?.phone || ''}`}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1 transition"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call Patient</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick Caregiver Profile Summary Card */}
          {isCaregiverUser && displayedCaregiver && (
            <div className="bg-white p-5 sm:p-6 rounded-3xl border border-indigo-100 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                {displayedCaregiver.profilePicture ? (
                  <img
                    src={displayedCaregiver.profilePicture}
                    alt={displayedCaregiver.fullName}
                    className="w-14 h-14 rounded-2xl object-cover border border-indigo-200 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-600 to-blue-600 text-white font-black text-xl flex items-center justify-center shrink-0">
                    {displayedCaregiver.fullName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base sm:text-lg font-extrabold text-slate-900 font-['Outfit']">
                      {displayedCaregiver.fullName}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-200">
                      {displayedCaregiver.relationship || 'Caregiver'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    {displayedCaregiver.email} • {displayedCaregiver.mobile}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('caregiver-profile')}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs sm:text-sm font-bold transition cursor-pointer"
                >
                  View Profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('caregiver-profile');
                    handleStartEdit();
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Profile</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Column: Live Status & Nudge Dispatch */}
            <div className="lg:col-span-2 space-y-6">
              {/* Live Elder Status Card */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-slate-900 font-['Outfit'] flex items-center gap-2">
                    <UserCheck className="w-5 h-5 text-emerald-600" />
                    <span>Elder's Real-time Check-In Status</span>
                  </h3>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Synced Live
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs sm:text-sm">
                  <div>
                    <span className="text-slate-500 block text-xs font-semibold">
                      Last Recorded Action
                    </span>
                    <strong className="text-slate-900 font-bold">
                      {medicines.find((m) => m.takenToday)?.name || 'Pending Morning Check'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-xs font-semibold">Home Location</span>
                    <strong className="text-slate-900 font-bold truncate block">
                      {profile.homeAddress}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-xs font-semibold">
                      Primary Physician
                    </span>
                    <strong className="text-slate-900 font-bold">{profile.doctorName}</strong>
                  </div>
                </div>

                {/* Send Remote Nudge / Voice Reminder */}
                <div className="pt-2">
                  <h4 className="text-xs uppercase font-extrabold tracking-wider text-slate-500 mb-2">
                    Send Voice Encouragement to Elder's Phone
                  </h4>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {[
                      "Good morning! Don't forget your warm water.",
                      'Great job taking your morning tablets!',
                      'Please remember your afternoon multivitamin after lunch.',
                      'Calling you this evening, take care!',
                    ].map((preset, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleSendNudge(preset)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 hover:text-indigo-800 text-slate-700 text-xs font-bold transition border border-slate-200 cursor-pointer text-left"
                      >
                        "{preset}"
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Type custom note for senior screen..."
                      value={customNudge}
                      onChange={(e) => setCustomNudge(e.target.value)}
                      className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 bg-white"
                    />
                    <button
                      onClick={() => handleSendNudge()}
                      className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center gap-1.5 shadow-xs cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>Send</span>
                    </button>
                  </div>
                  {nudgeSent && (
                    <p className="text-xs font-bold text-emerald-600 mt-2 flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      Encouragement sent to {profile.name}'s screen and spoken aloud!
                    </p>
                  )}
                  {nudgeError && (
                    <p className="text-xs font-bold text-rose-600 mt-2 flex items-center gap-1">
                      <AlertCircle className="w-4 h-4" />
                      {nudgeError}
                    </p>
                  )}
                </div>
              </div>

              {/* Today's Prescriptions Overview for Caregiver */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
                <h3 className="text-base font-extrabold text-slate-900 font-['Outfit']">
                  Today's Medication Adherence Status
                </h3>
                <div className="space-y-3">
                  {medicines.map((med) => (
                    <div
                      key={med.id}
                      className="flex items-center justify-between p-3.5 rounded-2xl border border-slate-100 bg-slate-50 text-xs sm:text-sm"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-3.5 h-3.5 rounded-full ${
                            med.status === 'Taken'
                              ? 'bg-emerald-500'
                              : med.status === 'Missed'
                              ? 'bg-rose-500'
                              : 'bg-amber-400'
                          }`}
                        />
                        <div>
                          <strong className="text-slate-900 font-bold block">
                            {med.name} ({med.dosage})
                          </strong>
                          <span className="text-slate-500">
                            {med.timing} • {med.exactTime}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {med.status === 'Taken' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold text-xs">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Taken at {med.takenAt}
                          </span>
                        ) : med.status === 'Missed' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 font-bold text-xs">
                            <AlertOctagon className="w-3.5 h-3.5" />
                            Missed ({med.missedAt || med.exactTime})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold text-xs">
                            <Clock className="w-3.5 h-3.5" />
                            Scheduled for {med.timing}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: Refill Inventory & Emergency Readiness */}
            <div className="space-y-6">
              {/* Pill Refill Alerts */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-slate-900 font-['Outfit'] flex items-center gap-2">
                    <Pill className="w-5 h-5 text-amber-600" />
                    <span>Refill Inventory</span>
                  </h3>
                  {lowStockMeds.length > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 font-bold text-xs">
                      {lowStockMeds.length} Urgent
                    </span>
                  )}
                </div>

                {refillStatus && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{refillStatus}</span>
                  </div>
                )}

                {lowStockMeds.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    All prescription stocks are healthy (&gt; 5 doses).
                  </p>
                ) : (
                  <div className="space-y-3">
                    {lowStockMeds.map((med) => (
                      <div
                        key={med.id}
                        className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-xs sm:text-sm"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <strong className="text-slate-900 font-bold">{med.name}</strong>
                          <span className="text-amber-800 font-extrabold tabular-nums">
                            {med.remainingStock} left
                          </span>
                        </div>
                        <p className="text-slate-600 text-xs mb-2">
                          Only {med.remainingStock} days of doses remaining.
                        </p>
                        <button
                          onClick={() => {
                            playSuccessChime();
                            speakText(`Refill order placed for ${med.name}`);
                            setRefillStatus(
                              `Refill request dispatched to MedPlus 24/7 Pharmacy for ${med.name}.`
                            );
                            setTimeout(() => setRefillStatus(null), 5000);
                          }}
                          className="w-full py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition cursor-pointer"
                        >
                          Order 1-Tap Pharmacy Refill
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Emergency Readiness Checklist */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-3">
                <h3 className="text-base font-extrabold text-slate-900 font-['Outfit'] flex items-center gap-2">
                  <Heart className="w-5 h-5 text-red-600" />
                  <span>Emergency Readiness</span>
                </h3>
                <ul className="space-y-2 text-xs text-slate-600">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>GPS Geolocation link configured</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Ambulance 108 / 112 direct speed-dial ready</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Physician {profile.doctorName} on hotline</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Audible Siren &amp; Alert ready</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CAREGIVER PROFILE (EDITABLE & PERSISTED IN DB) */}
      {activeTab === 'caregiver-profile' && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xs space-y-6">
          {/* Heading with Edit Icon & Edit Profile Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700 shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-black text-slate-900 font-['Outfit'] flex items-center gap-2">
                  <span>Caregiver Profile</span>
                  {isCaregiverUser && !isEditingProfile && displayedCaregiver && (
                    <button
                      type="button"
                      onClick={handleStartEdit}
                      title="Edit Caregiver Profile"
                      aria-label="Edit Caregiver Profile"
                      className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500">
                  {isCaregiverUser
                    ? 'Manage your contact details, relationship, and address synced across ArogyaLink.'
                    : 'Registered family caregiver details fetched live from the ArogyaLink database.'}
                </p>
              </div>
            </div>

            {isCaregiverUser && displayedCaregiver && !isEditingProfile && (
              <button
                type="button"
                onClick={handleStartEdit}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold text-sm shadow-sm transition cursor-pointer self-start sm:self-auto"
              >
                <Pencil className="w-4 h-4" />
                <span>Edit Profile</span>
              </button>
            )}
          </div>

          {/* Success & Error Notifications */}
          {saveSuccessMsg && (
            <div
              role="status"
              className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm font-bold flex items-center gap-2.5"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{saveSuccessMsg}</span>
            </div>
          )}

          {(saveErrorMsg || profileLoadError) && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 text-sm font-semibold flex items-center gap-2.5"
            >
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{saveErrorMsg || profileLoadError}</span>
            </div>
          )}

          {isLoadingProfile ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
              <span className="text-sm font-semibold">Loading caregiver profile...</span>
            </div>
          ) : !displayedCaregiver ? (
            <div className="py-10 px-4 text-center rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <Users className="w-8 h-8 text-slate-400 mx-auto" />
              <h4 className="font-extrabold text-slate-900 text-base">
                No Caregiver Registered Yet
              </h4>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                Register a Caregiver account to manage caregiver contact information and receive missed-dose alerts.
              </p>
            </div>
          ) : isEditingProfile ? (
            /* EDIT MODE FORM */
            <form onSubmit={handleSaveProfile} className="space-y-6" noValidate>
              {/* Profile Picture Upload */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-5">
                <div className="relative w-20 h-20 rounded-2xl overflow-hidden bg-gradient-to-br from-purple-600 to-blue-600 text-white flex items-center justify-center font-black text-2xl shrink-0 border-2 border-white shadow-sm">
                  {formState.profilePicture ? (
                    <img
                      src={formState.profilePicture}
                      alt="Caregiver preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{(formState.fullName || 'C').charAt(0).toUpperCase()}</span>
                  )}
                </div>

                <div className="space-y-2 flex-1">
                  <div className="text-sm font-bold text-slate-900">
                    Profile Picture <span className="text-xs font-medium text-slate-500">(Optional)</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleImageChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5 text-indigo-600" />
                      <span>{formState.profilePicture ? 'Change Photo' : 'Upload Photo'}</span>
                    </button>
                    {formState.profilePicture && (
                      <button
                        type="button"
                        onClick={() => setFormState((prev) => ({ ...prev, profilePicture: '' }))}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 text-xs font-bold transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">PNG, JPG, WEBP, or GIF up to 2MB.</p>
                  {fieldErrors.profilePicture && (
                    <p className="text-xs font-semibold text-rose-600">
                      {fieldErrors.profilePicture}
                    </p>
                  )}
                </div>
              </div>

              {/* Editable Profile Fields Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="cg-fullname" className="block text-xs font-bold text-slate-700 mb-1.5">
                    Full Name *
                  </label>
                  <input
                    id="cg-fullname"
                    type="text"
                    value={formState.fullName}
                    onChange={(e) => setFormState((p) => ({ ...p, fullName: e.target.value }))}
                    className={`w-full px-4 py-2.5 rounded-xl border text-sm font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                      fieldErrors.fullName ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  />
                  {fieldErrors.fullName && (
                    <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.fullName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="cg-mobile" className="block text-xs font-bold text-slate-700 mb-1.5">
                    Mobile Number *
                  </label>
                  <input
                    id="cg-mobile"
                    type="tel"
                    value={formState.mobile}
                    onChange={(e) => setFormState((p) => ({ ...p, mobile: e.target.value }))}
                    className={`w-full px-4 py-2.5 rounded-xl border text-sm font-medium text-slate-900 tabular-nums bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                      fieldErrors.mobile ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  />
                  {fieldErrors.mobile && (
                    <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.mobile}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="cg-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                    Email Address *
                  </label>
                  <input
                    id="cg-email"
                    type="email"
                    value={formState.email}
                    onChange={(e) => setFormState((p) => ({ ...p, email: e.target.value }))}
                    className={`w-full px-4 py-2.5 rounded-xl border text-sm font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                      fieldErrors.email ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  />
                  {fieldErrors.email && (
                    <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.email}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cg-age" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Age *
                    </label>
                    <input
                      id="cg-age"
                      type="number"
                      min={18}
                      max={120}
                      value={formState.age}
                      onChange={(e) => setFormState((p) => ({ ...p, age: e.target.value }))}
                      className={`w-full px-4 py-2.5 rounded-xl border text-sm font-medium text-slate-900 tabular-nums bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                        fieldErrors.age ? 'border-rose-400' : 'border-slate-300'
                      }`}
                    />
                    {fieldErrors.age && (
                      <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.age}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="cg-gender" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Gender *
                    </label>
                    <select
                      id="cg-gender"
                      value={formState.gender}
                      onChange={(e) => setFormState((p) => ({ ...p, gender: e.target.value }))}
                      className={`w-full px-3 py-2.5 rounded-xl border text-sm font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                        fieldErrors.gender ? 'border-rose-400' : 'border-slate-300'
                      }`}
                    >
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                    {fieldErrors.gender && (
                      <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.gender}</p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cg-relationship"
                    className="block text-xs font-bold text-slate-700 mb-1.5"
                  >
                    Relationship with Patient *
                  </label>
                  <input
                    id="cg-relationship"
                    type="text"
                    placeholder="e.g., Daughter, Son, Spouse, Nurse"
                    value={formState.relationship}
                    onChange={(e) => setFormState((p) => ({ ...p, relationship: e.target.value }))}
                    className={`w-full px-4 py-2.5 rounded-xl border text-sm font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                      fieldErrors.relationship ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  />
                  {fieldErrors.relationship && (
                    <p className="text-xs font-semibold text-rose-600 mt-1">
                      {fieldErrors.relationship}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="cg-address" className="block text-xs font-bold text-slate-700 mb-1.5">
                    Address *
                  </label>
                  <textarea
                    id="cg-address"
                    rows={2}
                    placeholder="Enter street address, apartment, city..."
                    value={formState.address}
                    onChange={(e) => setFormState((p) => ({ ...p, address: e.target.value }))}
                    className={`w-full px-4 py-2.5 rounded-xl border text-sm font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                      fieldErrors.address ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  />
                  {fieldErrors.address && (
                    <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.address}</p>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  disabled={isSavingProfile}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                  <span>Cancel</span>
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-bold text-sm shadow-sm flex items-center gap-2 transition cursor-pointer disabled:opacity-60"
                >
                  {isSavingProfile ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* READ-ONLY DISPLAY MODE */
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5 p-5 rounded-2xl bg-gradient-to-r from-indigo-50/70 via-blue-50/50 to-purple-50/70 border border-indigo-100">
                <div className="w-20 h-20 rounded-2xl overflow-hidden bg-gradient-to-br from-purple-600 to-blue-600 text-white flex items-center justify-center font-black text-2xl shrink-0 border-2 border-white shadow-sm">
                  {displayedCaregiver.profilePicture ? (
                    <img
                      src={displayedCaregiver.profilePicture}
                      alt={displayedCaregiver.fullName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{displayedCaregiver.fullName.charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-xl font-black text-slate-900 font-['Outfit']">
                      {displayedCaregiver.fullName}
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 text-xs font-bold border border-purple-200">
                      {displayedCaregiver.relationship || 'Caregiver'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 font-medium">
                    Linked to Patient: <strong className="text-slate-900">{profile.name}</strong>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                  <span className="text-xs text-slate-500 font-semibold flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Full Name</span>
                  </span>
                  <strong className="text-slate-900 font-bold block text-base">
                    {displayedCaregiver.fullName}
                  </strong>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                  <span className="text-xs text-slate-500 font-semibold flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Mobile Number</span>
                  </span>
                  <strong className="text-slate-900 font-bold block text-base tabular-nums">
                    {displayedCaregiver.mobile}
                  </strong>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                  <span className="text-xs text-slate-500 font-semibold flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Email Address</span>
                  </span>
                  <strong className="text-slate-900 font-bold block text-base break-all">
                    {displayedCaregiver.email}
                  </strong>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                  <span className="text-xs text-slate-500 font-semibold flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Age</span>
                  </span>
                  <strong className="text-slate-900 font-bold block text-base tabular-nums">
                    {displayedCaregiver.age} Years
                  </strong>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                  <span className="text-xs text-slate-500 font-semibold flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Gender</span>
                  </span>
                  <strong className="text-slate-900 font-bold block text-base">
                    {displayedCaregiver.gender}
                  </strong>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                  <span className="text-xs text-slate-500 font-semibold flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Relationship with Patient</span>
                  </span>
                  <strong className="text-slate-900 font-bold block text-base">
                    {displayedCaregiver.relationship || 'Family Caregiver'}
                  </strong>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1 sm:col-span-2 lg:col-span-3">
                  <span className="text-xs text-slate-500 font-semibold flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Address</span>
                  </span>
                  <strong className="text-slate-900 font-bold block text-base">
                    {displayedCaregiver.address || 'Not added yet — click Edit Profile to add your address'}
                  </strong>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MISSED MEDICINE ALERTS & NOTIFICATION HISTORY */}
      {activeTab === 'alerts' && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xs space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-xl font-black text-slate-900 font-['Outfit'] flex items-center gap-2">
                  <Bell className="w-6 h-6 text-rose-600" />
                  <span>Missed Medicine Alerts</span>
                </h3>
                {unreadCount > 0 ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-xs font-black tabular-nums">
                    {unreadCount} Unread
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                    All Caught Up
                  </span>
                )}
                {isCaregiverUser && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                      wsConnected
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    }`}
                  >
                    <Wifi className="w-3 h-3" />
                    <span>{wsConnected ? 'Live Real-Time Sync' : 'Auto-Sync Active'}</span>
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-500">
                Notification history for missed doses (sorted newest first and preserved across sessions).
              </p>
            </div>

            {/* Notification History Filter Controls */}
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl self-start">
              {(
                [
                  { id: 'all', label: `All (${sortedAlerts.length})` },
                  { id: 'unread', label: `Unread (${unreadCount})` },
                  { id: 'read', label: `Read (${sortedAlerts.length - unreadCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAlertFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    alertFilter === tab.id
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {markReadError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{markReadError}</span>
            </div>
          )}

          {filteredAlerts.length === 0 ? (
            <div className="text-center py-12 px-4 rounded-2xl bg-emerald-50/50 border border-emerald-100 space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="font-extrabold text-slate-900 text-base">
                {alertFilter === 'unread'
                  ? 'No Unread Missed Medicine Alerts'
                  : alertFilter === 'read'
                  ? 'No Read Notifications Yet'
                  : 'No Missed Medicine Alerts!'}
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {profile.name} is on track with scheduled doses. When a patient misses a dose or does not respond within 5 minutes, the alert will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredAlerts.map((alert) => {
                const patientAge = alert.patientProfile?.age ?? profile.age;
                const patientGender = alert.patientProfile?.gender ?? profile.gender;
                const patientBlood = alert.patientProfile?.bloodGroup ?? profile.bloodGroup;
                const patientCondition =
                  alert.patientProfile?.primaryCondition ?? profile.primaryCondition;

                return (
                  <div
                    key={alert.id}
                    className={`p-5 rounded-2xl border-2 transition space-y-4 ${
                      alert.read
                        ? 'border-slate-200 bg-slate-50/60'
                        : 'border-rose-300 bg-rose-50/50 shadow-xs'
                    }`}
                  >
                    {/* Top Meta Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-md bg-rose-600 text-white font-black text-[11px] uppercase tracking-wider">
                          Status: {alert.status || 'MISSED'}
                        </span>
                        {!alert.read ? (
                          <span className="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-900 font-extrabold text-[11px] uppercase tracking-wider border border-amber-300">
                            New Alert
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                            <CheckCircle2 className="w-3 h-3" />
                            Read
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-500 font-semibold">
                        Notification Date &amp; Time: {alert.notificationDateTime || alert.timestamp}
                      </span>
                    </div>

                    {/* Alert Message */}
                    <p className="text-base font-extrabold text-slate-950 font-['Outfit'] leading-snug">
                      {alert.message}
                    </p>

                    {/* Structured Notification Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs bg-white/90 p-3.5 rounded-xl border border-slate-200/80">
                      <div>
                        <span className="text-slate-500 font-semibold block">Patient Name</span>
                        <strong className="text-slate-900 font-bold text-sm">
                          {alert.patientName}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block">Patient Profile</span>
                        <strong className="text-slate-900 font-bold">
                          {patientAge} yrs • {patientGender} • {patientBlood}
                        </strong>
                        <span className="text-[11px] text-slate-500 block truncate">
                          {patientCondition}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block">
                          Medicine &amp; Dosage
                        </span>
                        <strong className="text-slate-900 font-bold text-sm">
                          {alert.medicineName} ({alert.dosage})
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block">
                          Scheduled &amp; Missed Time
                        </span>
                        <strong className="text-slate-900 font-bold block">
                          Scheduled: {alert.scheduledTime}
                        </strong>
                        <span className="text-rose-700 font-bold block">
                          Missed: {alert.missedDate} at {alert.missedTime}
                        </span>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {!alert.read && isCaregiverUser && (
                          <button
                            type="button"
                            onClick={() => handleMarkAsReadClick(alert.id)}
                            disabled={markingReadId === alert.id}
                            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer disabled:opacity-50"
                          >
                            {markingReadId === alert.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            <span>Mark as Read</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedAlertDetails(alert)}
                          className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-indigo-600" />
                          <span>View Details</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={`tel:${caregivers[0]?.phone || ''}`}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call {alert.patientName}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            handleSendNudge(
                              `Hi ${alert.patientName}, please remember your scheduled dose of ${alert.medicineName} (${alert.dosage})!`
                            )
                          }
                          className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Send Nudge</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CONTACTS */}
      {activeTab === 'contacts' && (
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-black text-slate-900 font-['Outfit']">
                Designated Caregivers &amp; Family
              </h3>
              <p className="text-xs text-slate-500">
                Registered family caregivers synced from the database who receive SOS and missed-dose alerts.
              </p>
            </div>
          </div>

          {caregivers.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-500">
              No caregivers registered yet. Caregiver accounts appear here automatically upon registration.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              {caregivers.map((cg) => (
                <div
                  key={cg.id}
                  className="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3 relative"
                >
                  {cg.isPrimary && (
                    <span className="absolute top-4 right-4 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 uppercase">
                      Primary
                    </span>
                  )}
                  <div className="flex items-center gap-3">
                    {cg.profilePicture ? (
                      <img
                        src={cg.profilePicture}
                        alt={cg.name}
                        className="w-11 h-11 rounded-2xl object-cover border border-slate-200"
                      />
                    ) : (
                      <div
                        className={`w-11 h-11 rounded-2xl ${cg.avatarColor} text-white font-extrabold text-base flex items-center justify-center`}
                      >
                        {cg.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-sm font-['Outfit']">
                        {cg.name}
                      </h4>
                      <span className="text-xs text-slate-500 font-medium">{cg.relation}</span>
                    </div>
                  </div>

                  <div className="text-xs text-slate-700 font-semibold space-y-1">
                    <div className="tabular-nums">{cg.phone}</div>
                    {cg.email && <div className="text-slate-500 break-all">{cg.email}</div>}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-200/60">
                    <a
                      href={`tel:${cg.phone}`}
                      className="flex-1 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call Now</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: SENIOR MEDICAL PROFILE */}
      {activeTab === 'profile' && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-xl font-black text-slate-900 font-['Outfit']">
              Senior Citizen Medical Card
            </h3>
            {isCaregiverUser && (
              <button
                type="button"
                onClick={() => {
                  setShowLinkPatientBox((v) => !v);
                  setLinkFeedback(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition cursor-pointer self-start"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>{showLinkPatientBox ? 'Close Patient Linker' : 'Link Patient by Email/Mobile'}</span>
              </button>
            )}
          </div>

          {isCaregiverUser && showLinkPatientBox && (
            <form
              onSubmit={handleLinkPatientSubmit}
              className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200 space-y-3"
            >
              <label
                htmlFor="link-patient-input"
                className="block text-xs font-bold text-indigo-950"
              >
                Enter Registered Patient Email Address or Mobile Number
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="link-patient-input"
                  type="text"
                  placeholder="patient@example.com or 9876543210"
                  value={linkIdentifier}
                  onChange={(e) => setLinkIdentifier(e.target.value)}
                  className="flex-1 px-4 py-2 rounded-xl border border-indigo-200 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="submit"
                  disabled={isLinkingPatient || !linkIdentifier.trim()}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  {isLinkingPatient ? 'Linking...' : 'Link Patient'}
                </button>
              </div>
              {linkFeedback && (
                <p
                  className={`text-xs font-semibold ${
                    linkFeedback.type === 'success' ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {linkFeedback.text}
                </p>
              )}
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5 text-sm">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-xs text-slate-500 font-semibold block">Full Name</span>
              <strong className="text-base text-slate-900 font-bold">{profile.name}</strong>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-xs text-slate-500 font-semibold block">Age &amp; Gender</span>
              <strong className="text-base text-slate-900 font-bold">
                {profile.age} Years • {profile.gender}
              </strong>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-xs text-slate-500 font-semibold block">Blood Group</span>
              <strong className="text-base text-red-600 font-black">{profile.bloodGroup}</strong>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-xs text-slate-500 font-semibold block">Known Conditions</span>
              <strong className="text-slate-900 font-bold">{profile.primaryCondition}</strong>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-xs text-slate-500 font-semibold block">
                Documented Allergies
              </span>
              <strong className="text-rose-700 font-bold">{profile.allergies.join(', ')}</strong>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-xs text-slate-500 font-semibold block">Primary Hospital</span>
              <strong className="text-slate-900 font-bold">{profile.hospitalName}</strong>
            </div>
          </div>
        </div>
      )}

      {/* VIEW DETAILS MODAL FOR MISSED MEDICINE NOTIFICATION */}
      {selectedAlertDetails && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="missed-alert-detail-title"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-rose-600 to-purple-700 text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertOctagon className="w-6 h-6" />
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-rose-100 block">
                    Missed Medicine Notification Details
                  </span>
                  <h4 id="missed-alert-detail-title" className="text-lg font-black font-['Outfit']">
                    {selectedAlertDetails.medicineName} ({selectedAlertDetails.dosage})
                  </h4>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAlertDetails(null)}
                className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
                aria-label="Close details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-bold text-rose-950">
                {selectedAlertDetails.message}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 text-xs block">Patient Name</span>
                  <strong className="text-slate-900">{selectedAlertDetails.patientName}</strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 text-xs block">Status</span>
                  <strong className="text-rose-700 uppercase">
                    {selectedAlertDetails.status || 'MISSED'}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 text-xs block">Medicine Name</span>
                  <strong className="text-slate-900">{selectedAlertDetails.medicineName}</strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 text-xs block">Dosage</span>
                  <strong className="text-slate-900">{selectedAlertDetails.dosage}</strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 text-xs block">Scheduled Time</span>
                  <strong className="text-slate-900">{selectedAlertDetails.scheduledTime}</strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 text-xs block">Missed Date &amp; Time</span>
                  <strong className="text-slate-900">
                    {selectedAlertDetails.missedDate} • {selectedAlertDetails.missedTime}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 col-span-2">
                  <span className="text-slate-500 text-xs block">Notification Date &amp; Time</span>
                  <strong className="text-slate-900">
                    {selectedAlertDetails.notificationDateTime || selectedAlertDetails.timestamp}
                  </strong>
                </div>
              </div>

              {/* Patient Profile Snapshot */}
              <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2 text-xs">
                <h5 className="font-extrabold text-indigo-950 uppercase tracking-wider">
                  Patient Profile
                </h5>
                <div className="grid grid-cols-2 gap-2 text-slate-700">
                  <div>
                    Age / Gender:{' '}
                    <strong className="text-slate-900">
                      {selectedAlertDetails.patientProfile?.age ?? profile.age} yrs •{' '}
                      {selectedAlertDetails.patientProfile?.gender ?? profile.gender}
                    </strong>
                  </div>
                  <div>
                    Blood Group:{' '}
                    <strong className="text-red-700">
                      {selectedAlertDetails.patientProfile?.bloodGroup ?? profile.bloodGroup}
                    </strong>
                  </div>
                  <div className="col-span-2">
                    Primary Condition:{' '}
                    <strong className="text-slate-900">
                      {selectedAlertDetails.patientProfile?.primaryCondition ??
                        profile.primaryCondition}
                    </strong>
                  </div>
                  <div className="col-span-2">
                    Allergies:{' '}
                    <strong className="text-rose-700">
                      {(
                        selectedAlertDetails.patientProfile?.allergies || profile.allergies
                      ).join(', ') || 'None recorded'}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                {!selectedAlertDetails.read && isCaregiverUser ? (
                  <button
                    type="button"
                    onClick={() => handleMarkAsReadClick(selectedAlertDetails.id)}
                    disabled={markingReadId === selectedAlertDetails.id}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {markingReadId === selectedAlertDetails.id ? 'Updating...' : 'Mark as Read'}
                    </span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    {selectedAlertDetails.read ? 'Notification Read' : 'Alert Active'}
                  </span>
                )}

                <div className="flex items-center gap-2">
                  <a
                    href={`tel:${caregivers[0]?.phone || ''}`}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 transition"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call Patient</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setSelectedAlertDetails(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
