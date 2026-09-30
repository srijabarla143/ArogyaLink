import React, { useState } from 'react';
import { 
  Users, 
  ShieldCheck, 
  Bell, 
  Phone, 
  Send, 
  AlertTriangle, 
  Pill, 
  CheckCircle2, 
  Clock, 
  MapPin, 
  UserCheck, 
  Heart,
  Share2,
  XCircle,
  AlertOctagon,
  Check
} from 'lucide-react';
import { Medicine, CaregiverContact, SeniorProfile, VitalRecord, CaregiverAlert } from '../types';
import { playSuccessChime, speakText } from '../utils/audio';

interface CaregiverPortalProps {
  profile: SeniorProfile;
  medicines: Medicine[];
  caregivers: CaregiverContact[];
  vitals: VitalRecord[];
  caregiverAlerts: CaregiverAlert[];
  adherencePercentage: number;
  highContrast: boolean;
}

export const CaregiverPortal: React.FC<CaregiverPortalProps> = ({
  profile,
  medicines,
  caregivers,
  vitals,
  caregiverAlerts,
  adherencePercentage,
  highContrast,
}) => {
  const [customNudge, setCustomNudge] = useState<string>('');
  const [nudgeSent, setNudgeSent] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'alerts' | 'contacts' | 'profile'>('overview');

  const lowStockMeds = medicines.filter((m) => m.remainingStock <= 5);
  const takenCount = medicines.filter((m) => m.status === 'Taken').length;
  const missedCount = medicines.filter((m) => m.status === 'Missed').length;

  const handleSendNudge = (presetText?: string) => {
    const message = presetText || customNudge;
    if (!message) return;

    playSuccessChime();
    speakText(`Notification from family: ${message}`);
    setNudgeSent(true);
    setCustomNudge('');
    setTimeout(() => setNudgeSent(false), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Caregiver Welcome Banner */}
      <div className={`p-6 sm:p-8 rounded-3xl border transition shadow-sm ${
        highContrast 
          ? 'bg-black text-yellow-300 border-yellow-400' 
          : 'bg-gradient-to-r from-indigo-900 via-slate-900 to-teal-950 text-white border-indigo-700/50'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-bold uppercase tracking-wider border border-indigo-400/30">
              <ShieldCheck className="w-4 h-4" />
              <span>Family &amp; Caregiver Supervisory Hub</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black font-['Outfit'] tracking-tight">
              Monitoring {profile.name} (Age {profile.age})
            </h2>
            <p className="text-indigo-100/80 text-sm sm:text-base leading-relaxed">
              Real-time synchronization of medicine intake, vital logs, and instant missed-dose alerts. You receive an alert immediately when any scheduled dose is marked missed.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="bg-white/10 backdrop-blur-md px-5 py-3 rounded-2xl border border-white/15 text-center min-w-[130px]">
              <div className="text-3xl font-black text-emerald-400">{adherencePercentage}%</div>
              <div className="text-xs text-indigo-200 font-bold uppercase tracking-wider">Adherence Rate</div>
            </div>
            <div className="bg-white/10 backdrop-blur-md px-5 py-3 rounded-2xl border border-white/15 text-center min-w-[130px]">
              <div className="text-3xl font-black text-white">{takenCount}/{medicines.length}</div>
              <div className="text-xs text-indigo-200 font-bold uppercase tracking-wider">Pills Taken Today</div>
            </div>
            {missedCount > 0 && (
              <div className="bg-rose-500/20 border border-rose-400/40 px-4 py-3 rounded-2xl text-center min-w-[110px]">
                <div className="text-3xl font-black text-rose-300">{missedCount}</div>
                <div className="text-xs text-rose-200 font-bold uppercase tracking-wider">Missed Doses</div>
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
            activeTab === 'overview' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Caregiver Overview
        </button>
        <button
          onClick={() => setActiveTab('alerts')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === 'alerts' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Bell className="w-4 h-4 text-rose-500" />
          <span>Caregiver Alerts</span>
          {caregiverAlerts.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-xs font-black">
              {caregiverAlerts.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('contacts')}
          className={`px-4 py-2 rounded-xl text-sm font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === 'contacts' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Emergency Contacts ({caregivers.length})
        </button>
        <button
          onClick={() => setActiveTab('profile')}
          className={`px-4 py-2 rounded-xl text-sm font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === 'profile' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Senior Medical Profile
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Urgent Missed Dose Alerts Banner */}
          {caregiverAlerts.length > 0 && (
            <div className="p-5 rounded-3xl bg-rose-50 border-2 border-rose-400 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-rose-900 font-extrabold text-sm sm:text-base font-['Outfit']">
                  <AlertOctagon className="w-5 h-5 text-rose-600 animate-bounce" />
                  <span>URGENT: Caregiver Missed Dose Alerts ({caregiverAlerts.length})</span>
                </div>
                <button
                  onClick={() => setActiveTab('alerts')}
                  className="text-xs font-extrabold text-rose-700 hover:text-rose-900 underline cursor-pointer"
                >
                  View All Alerts →
                </button>
              </div>

              <div className="space-y-2">
                {caregiverAlerts.slice(0, 2).map((alert) => (
                  <div
                    key={alert.id}
                    className="p-3.5 rounded-2xl bg-white border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                  >
                    <div>
                      <p className="text-sm font-extrabold text-rose-950">
                        {alert.message}
                      </p>
                      <span className="text-xs text-slate-500 font-medium">{alert.timestamp}</span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={`tel:${caregivers[0]?.phone || ''}`}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1 transition"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call Elder</span>
                      </a>
                    </div>
                  </div>
                ))}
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
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  Active Online
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs sm:text-sm">
                <div>
                  <span className="text-slate-500 block text-xs font-semibold">Last Recorded Action</span>
                  <strong className="text-slate-900 font-bold">
                    {medicines.find(m => m.takenToday)?.name || 'Morning BP Check'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-xs font-semibold">Home Location</span>
                  <strong className="text-slate-900 font-bold truncate block">
                    {profile.homeAddress}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-xs font-semibold">Primary Physician</span>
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
                    "Good morning Dad! Don't forget your warm water.",
                    'Great job taking your morning tablets!',
                    'Please remember your afternoon multivitamin after lunch.',
                    'Calling you this evening, love you!',
                  ].map((preset, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSendNudge(preset)}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 hover:text-indigo-800 text-slate-700 text-xs font-bold transition border border-slate-200 cursor-pointer text-left"
                    >
                      💬 "{preset}"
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
                  <p className="text-xs font-bold text-emerald-600 mt-2 flex items-center gap-1 animate-in fade-in">
                    <CheckCircle2 className="w-4 h-4" />
                    Encouragement sent to {profile.name}'s screen and spoken aloud!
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
                      <div className={`w-3.5 h-3.5 rounded-full ${med.takenToday ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                      <div>
                        <strong className="text-slate-900 font-bold block">{med.name} ({med.dosage})</strong>
                        <span className="text-slate-500">{med.timing} • {med.exactTime}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {med.takenToday ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold text-xs">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Taken at {med.takenAt}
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

              {lowStockMeds.length === 0 ? (
                <p className="text-xs text-slate-500">All prescription stocks are healthy (&gt; 5 doses).</p>
              ) : (
                <div className="space-y-3">
                  {lowStockMeds.map((med) => (
                    <div
                      key={med.id}
                      className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-xs sm:text-sm"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <strong className="text-slate-900 font-bold">{med.name}</strong>
                        <span className="text-amber-800 font-extrabold">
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
                          alert(`Simulated 1-tap refill order dispatched to MedPlus 24/7 Pharmacy for ${med.name}!`);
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
                  <span>Cardiologist Dr. Anita Roy on hotline</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Audible Siren &amp; Alert tested</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* TAB: ALERTS */}
      {activeTab === 'alerts' && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-xl font-black text-slate-900 font-['Outfit'] flex items-center gap-2">
                <Bell className="w-6 h-6 text-rose-600" />
                <span>Missed Dose Caregiver Alerts ({caregiverAlerts.length})</span>
              </h3>
              <p className="text-xs text-slate-500">
                Automatic notifications sent to caregiver when scheduled doses are marked missed or unconfirmed
              </p>
            </div>
          </div>

          {caregiverAlerts.length === 0 ? (
            <div className="text-center py-12 px-4 rounded-2xl bg-emerald-50/50 border border-emerald-100 space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="font-extrabold text-slate-900 text-base">No Missed Doses!</h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {profile.name} is on track with scheduled doses. Any missed medicine alarms will appear here instantly.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {caregiverAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="p-5 rounded-2xl border-2 border-rose-300 bg-rose-50/40 flex flex-col md:flex-row md:items-center justify-between gap-4 transition hover:shadow-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-rose-600 text-white font-extrabold text-[11px] uppercase tracking-wider">
                        MISSED DOSE ALERT
                      </span>
                      <span className="text-xs text-slate-500 font-semibold">{alert.timestamp}</span>
                    </div>

                    {/* Exact text required by prompt */}
                    <p className="text-base font-extrabold text-slate-950 font-['Outfit'] pt-1">
                      {alert.message}
                    </p>

                    <p className="text-xs text-slate-600">
                      Scheduled Time: <strong className="text-slate-800">{alert.scheduledTime}</strong> • Senior: <strong className="text-slate-800">{alert.patientName}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`tel:${caregivers[0]?.phone || ''}`}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
                    >
                      <Phone className="w-4 h-4" />
                      <span>Call {alert.patientName}</span>
                    </a>
                    <button
                      onClick={() => handleSendNudge(`Hi ${profile.name}, please remember your scheduled dose of ${alert.medicineName}!`)}
                      className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Send className="w-4 h-4 text-indigo-600" />
                      <span>Send Nudge</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CONTACTS */}
      {activeTab === 'contacts' && (
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-black text-slate-900 font-['Outfit']">
                Designated Caregivers &amp; Family
              </h3>
              <p className="text-xs text-slate-500">
                These individuals receive instant notifications if elder triggers SOS or misses vital medication.
              </p>
            </div>
          </div>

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
                  <div className={`w-11 h-11 rounded-2xl ${cg.avatarColor} text-white font-extrabold text-base flex items-center justify-center`}>
                    {cg.name.charAt(0)}
                  </div>
                  <div>
                    <h4 className="font-extrabold text-slate-900 text-sm font-['Outfit']">
                      {cg.name}
                    </h4>
                    <span className="text-xs text-slate-500 font-medium">{cg.relation}</span>
                  </div>
                </div>

                <div className="text-xs text-slate-700 font-semibold">
                  📞 {cg.phone}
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
        </div>
      )}

      {/* TAB 3: MEDICAL PROFILE */}
      {activeTab === 'profile' && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xs space-y-6">
          <h3 className="text-xl font-black text-slate-900 font-['Outfit']">
            Senior Citizen Medical Card
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5 text-sm">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-xs text-slate-500 font-semibold block">Full Name</span>
              <strong className="text-base text-slate-900 font-bold">{profile.name}</strong>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-xs text-slate-500 font-semibold block">Age &amp; Gender</span>
              <strong className="text-base text-slate-900 font-bold">{profile.age} Years • {profile.gender}</strong>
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
              <span className="text-xs text-slate-500 font-semibold block">Documented Allergies</span>
              <strong className="text-rose-700 font-bold">{profile.allergies.join(', ')}</strong>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-xs text-slate-500 font-semibold block">Primary Hospital</span>
              <strong className="text-slate-900 font-bold">{profile.hospitalName}</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
