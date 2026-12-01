import React, { useState } from 'react';
import { 
  Activity, 
  Droplet, 
  Heart, 
  Plus, 
  TrendingUp, 
  Calendar, 
  FileText, 
  Sparkles, 
  Check, 
  Smile, 
  Meh, 
  Frown, 
  AlertCircle 
} from 'lucide-react';
import { VitalRecord, SeniorProfile } from '../types';
import { playSuccessChime, speakText } from '../utils/audio';
import { apiRequest } from '../utils/api';

interface MissedMedSummary {
  name: string;
  dosage: string;
  scheduledTime: string;
}

interface VitalsTrackerProps {
  vitals: VitalRecord[];
  onAddVital: (vital: Omit<VitalRecord, 'id'>) => void;
  profile: SeniorProfile;
  highContrast: boolean;
  adherencePercentage?: number;
  missedMeds?: MissedMedSummary[];
}

export const VitalsTracker: React.FC<VitalsTrackerProps> = ({
  vitals,
  onAddVital,
  profile,
  highContrast,
  adherencePercentage = 100,
  missedMeds = [],
}) => {
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [systolic, setSystolic] = useState<number>(120);
  const [diastolic, setDiastolic] = useState<number>(80);
  const [heartRate, setHeartRate] = useState<number>(72);
  const [bloodSugar, setBloodSugar] = useState<number>(110);
  const [sugarType, setSugarType] = useState<'Fasting' | 'Post-Meal' | 'Random'>('Fasting');
  const [waterGlasses, setWaterGlasses] = useState<number>(5);
  const [mood, setMood] = useState<'good' | 'normal' | 'tired' | 'unwell'>('good');
  const [notes, setNotes] = useState<string>('');

  const [aiReport, setAiReport] = useState<any | null>(null);
  const [aiReportError, setAiReportError] = useState<string | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState<boolean>(false);

  const latestVital = vitals[0] || null;

  // Evaluate BP status
  const getBpStatus = (sys: number, dia: number) => {
    if (sys < 120 && dia < 80) {
      return { text: 'Optimal BP', color: 'text-emerald-700 bg-emerald-100 border-emerald-300' };
    } else if (sys <= 135 && dia <= 88) {
      return { text: 'Healthy Senior Range', color: 'text-teal-700 bg-teal-100 border-teal-300' };
    } else if (sys <= 145 && dia <= 92) {
      return { text: 'Borderline High', color: 'text-amber-800 bg-amber-100 border-amber-300' };
    } else {
      return { text: 'Elevated - Notify Caregiver', color: 'text-red-800 bg-red-100 border-red-300' };
    }
  };

  const handleSaveVital = (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date();
    onAddVital({
      date: now.toISOString().split('T')[0],
      time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      systolicBP: Number(systolic),
      diastolicBP: Number(diastolic),
      heartRate: Number(heartRate),
      bloodSugar: Number(bloodSugar),
      sugarType,
      waterGlasses,
      mood,
      notes: notes.trim(),
    });
    playSuccessChime();
    speakText(`Health vitals saved! Blood pressure is ${systolic} over ${diastolic}.`);
    setShowAddForm(false);
    setNotes('');
  };

  // Generate Doctor Summary with Gemini
  const handleGenerateSummary = async () => {
    setIsGeneratingReport(true);
    setAiReportError(null);
    setAiReport(null);
    try {
      const data = await apiRequest('/api/ai/generate-summary', {
        method: 'POST',
        body: JSON.stringify({
          adherenceRate: adherencePercentage,
          missedMeds,
          vitals: vitals.slice(0, 5),
          timeRange: 'Past 7 Days',
        }),
      });
      setAiReport(data);
    } catch (err: any) {
      setAiReportError(err?.message || 'Unable to generate report right now.');
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const bpStatus = latestVital ? getBpStatus(latestVital.systolicBP, latestVital.diastolicBP) : null;

  return (
    <div className="space-y-6">
      {/* Vitals Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Blood Pressure Card */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Blood Pressure
            </span>
            <div className="w-8 h-8 rounded-xl bg-red-100 text-red-600 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-black text-slate-900 font-['Outfit']">
              {latestVital ? `${latestVital.systolicBP}/${latestVital.diastolicBP}` : '124/82'}
            </span>
            <span className="text-xs font-bold text-slate-500">mmHg</span>
          </div>
          {bpStatus && (
            <div className={`mt-3 inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-bold border ${bpStatus.color}`}>
              {bpStatus.text}
            </div>
          )}
        </div>

        {/* Blood Glucose */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Blood Glucose
            </span>
            <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-black text-slate-900 font-['Outfit']">
              {latestVital?.bloodSugar || 112}
            </span>
            <span className="text-xs font-bold text-slate-500">mg/dL</span>
          </div>
          <div className="mt-3 inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-bold bg-sky-50 text-sky-800 border border-sky-200">
            {latestVital?.sugarType || 'Fasting'} • Normal
          </div>
        </div>

        {/* Heart Rate */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Pulse / Heart Rate
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
              <Heart className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-black text-slate-900 font-['Outfit']">
              {latestVital?.heartRate || 72}
            </span>
            <span className="text-xs font-bold text-slate-500">bpm</span>
          </div>
          <div className="mt-3 inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
            Steady Rhythm
          </div>
        </div>

        {/* Daily Hydration Target */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Water Intake
            </span>
            <div className="w-8 h-8 rounded-xl bg-teal-100 text-teal-600 flex items-center justify-center">
              <Droplet className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-black text-teal-800 font-['Outfit']">
              {waterGlasses}/8
            </span>
            <span className="text-xs font-bold text-slate-500">Glasses</span>
          </div>
          <div className="mt-3 flex items-center gap-1">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => {
                  setWaterGlasses(g);
                  playSuccessChime();
                  speakText(`${g} glasses of water drunk today.`);
                }}
                className={`flex-1 h-5 rounded-md transition cursor-pointer ${
                  g <= waterGlasses ? 'bg-teal-500' : 'bg-slate-200 hover:bg-teal-200'
                }`}
                title={`Mark ${g} glasses`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Action Bar: Log New Reading & AI Doctor Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-3xl border border-slate-200 shadow-xs">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 font-['Outfit']">
            Senior Health Log &amp; Vitals History
          </h3>
          <p className="text-xs text-slate-500">
            Keep track of morning and evening readings to share with Dr. {profile.doctorName}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleGenerateSummary}
            disabled={isGeneratingReport}
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs sm:text-sm font-bold transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span>{isGeneratingReport ? 'Analyzing...' : 'Generate Doctor Report'}</span>
          </button>

          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-extrabold shadow-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>{showAddForm ? 'Cancel Entry' : 'Log New Reading'}</span>
          </button>
        </div>
      </div>

      {/* AI Doctor Visit Error */}
      {aiReportError && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{aiReportError}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleGenerateSummary}
              disabled={isGeneratingReport}
              className="px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => setAiReportError(null)}
              className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* AI Doctor Visit Report Card if generated */}
      {aiReport && (
        <div className="p-6 rounded-3xl bg-gradient-to-br from-indigo-900 via-slate-900 to-indigo-950 text-white shadow-lg border border-indigo-700/50 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-400" />
              <h4 className="font-extrabold text-lg font-['Outfit']">
                AI Clinical Consultation Summary
              </h4>
            </div>
            <button
              onClick={() => setAiReport(null)}
              className="text-xs text-indigo-200 hover:text-white px-2 py-1 rounded-lg bg-white/10"
            >
              Close
            </button>
          </div>

          <p className="text-indigo-100/90 text-sm leading-relaxed">
            {aiReport.summary}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="bg-white/10 p-4 rounded-2xl border border-white/10">
              <h5 className="text-xs uppercase font-extrabold tracking-wider text-indigo-300 mb-2">
                Questions for Dr. {profile.doctorName}:
              </h5>
              <ul className="space-y-1.5 text-xs text-indigo-100 list-disc list-inside">
                {aiReport.doctorNotes?.map((note: string, idx: number) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>

            <div className="bg-white/10 p-4 rounded-2xl border border-white/10">
              <h5 className="text-xs uppercase font-extrabold tracking-wider text-teal-300 mb-2">
                Tip for Caregivers:
              </h5>
              <p className="text-xs text-teal-100 leading-relaxed">
                {aiReport.caregiverAction}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Log New Vital Form */}
      {showAddForm && (
        <form onSubmit={handleSaveVital} className="p-6 rounded-3xl bg-slate-50 border border-slate-300 shadow-md space-y-5 animate-in fade-in">
          <h4 className="text-lg font-black text-slate-900 font-['Outfit']">
            Enter Today's Measurement
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Systolic (Upper BP)
              </label>
              <input
                type="number"
                min="70"
                max="240"
                value={systolic}
                onChange={(e) => setSystolic(Number(e.target.value))}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900 focus:ring-2 focus:ring-teal-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Diastolic (Lower BP)
              </label>
              <input
                type="number"
                min="40"
                max="140"
                value={diastolic}
                onChange={(e) => setDiastolic(Number(e.target.value))}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900 focus:ring-2 focus:ring-teal-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Heart Rate (BPM)
              </label>
              <input
                type="number"
                min="40"
                max="180"
                value={heartRate}
                onChange={(e) => setHeartRate(Number(e.target.value))}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900 focus:ring-2 focus:ring-teal-500"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Blood Sugar (mg/dL)
              </label>
              <input
                type="number"
                min="50"
                max="400"
                value={bloodSugar}
                onChange={(e) => setBloodSugar(Number(e.target.value))}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900 focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Sugar Test Timing
              </label>
              <select
                value={sugarType}
                onChange={(e: any) => setSugarType(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900 focus:ring-2 focus:ring-teal-500"
              >
                <option value="Fasting">Fasting (Before Breakfast)</option>
                <option value="Post-Meal">Post-Meal (2 hrs after food)</option>
                <option value="Random">Random / Afternoon</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              How are you feeling today?
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: 'good', label: 'Good & Fresh', icon: <Smile className="w-4 h-4 text-emerald-600" /> },
                { id: 'normal', label: 'Normal', icon: <Smile className="w-4 h-4 text-teal-600" /> },
                { id: 'tired', label: 'A Bit Tired', icon: <Meh className="w-4 h-4 text-amber-600" /> },
                { id: 'unwell', label: 'Dizzy / Low', icon: <Frown className="w-4 h-4 text-rose-600" /> },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMood(m.id as any)}
                  className={`flex flex-col items-center gap-1 p-2.5 rounded-2xl border text-xs font-bold transition cursor-pointer ${
                    mood === m.id
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {m.icon}
                  <span className="text-[11px]">{m.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Additional Notes or Doctor's Comments
            </label>
            <input
              type="text"
              placeholder="e.g., Felt mild headache after walk, took warm soup"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-sm shadow-md cursor-pointer"
            >
              Save Vital Record
            </button>
          </div>
        </form>
      )}

      {/* History Log Table */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h4 className="font-extrabold text-slate-900 text-base font-['Outfit']">
            Recorded Vitals Log
          </h4>
          <span className="text-xs font-semibold text-slate-500">
            {vitals.length} records available
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[11px] border-b border-slate-100">
              <tr>
                <th className="px-6 py-3">Date &amp; Time</th>
                <th className="px-6 py-3">Blood Pressure</th>
                <th className="px-6 py-3">Sugar</th>
                <th className="px-6 py-3">Pulse</th>
                <th className="px-6 py-3">Hydration</th>
                <th className="px-6 py-3">Feeling</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {vitals.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/80 transition">
                  <td className="px-6 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                    {v.date} <span className="text-slate-400 font-normal">({v.time})</span>
                  </td>
                  <td className="px-6 py-3.5 font-bold">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-900">
                      {v.systolicBP}/{v.diastolicBP} mmHg
                    </span>
                  </td>
                  <td className="px-6 py-3.5">
                    {v.bloodSugar ? `${v.bloodSugar} mg/dL (${v.sugarType})` : '-'}
                  </td>
                  <td className="px-6 py-3.5 font-semibold">
                    {v.heartRate} bpm
                  </td>
                  <td className="px-6 py-3.5">
                    {v.waterGlasses} glasses
                  </td>
                  <td className="px-6 py-3.5 capitalize font-medium">
                    {v.mood}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
