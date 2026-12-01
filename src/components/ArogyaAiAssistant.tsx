import React, { useState, useRef } from 'react';
import {
  Sparkles,
  Send,
  Volume2,
  Mic,
  MicOff,
  Pill,
  ShieldAlert,
  MessageSquare,
  AlertCircle,
  HelpCircle,
  Info,
  Heart,
  Activity,
  Clock,
  Utensils,
  PhoneCall,
  RotateCcw,
  X,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { Medicine, SeniorProfile, AiChatMessage, PillExplanation } from '../types';
import { speakText, stopSpeech } from '../utils/audio';

interface ArogyaAiAssistantProps {
  profile: SeniorProfile;
  medicines: Medicine[];
  selectedMedicineToExplain?: Medicine | null;
  onClearSelectedMedicine?: () => void;
  onTriggerSos: () => void;
  highContrast: boolean;
}

const FRIENDLY_UNAVAILABLE_MSG =
  'Sorry! Arogya AI Guide is temporarily unavailable. Please check your internet connection and try again.';

async function parseSafeJsonResponse(
  res: Response
): Promise<{ ok: boolean; status: number; data: any }> {
  const contentType = res.headers.get('content-type') || '';
  const rawText = await res.text();
  const trimmed = rawText.trim();

  if (
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<html') ||
    (!contentType.includes('application/json') && trimmed.startsWith('<'))
  ) {
    throw new Error(FRIENDLY_UNAVAILABLE_MSG);
  }

  let data: any = {};
  if (trimmed) {
    try {
      data = JSON.parse(trimmed);
    } catch {
      throw new Error(FRIENDLY_UNAVAILABLE_MSG);
    }
  }

  return { ok: res.ok, status: res.status, data };
}

export const ArogyaAiAssistant: React.FC<ArogyaAiAssistantProps> = ({
  profile,
  medicines,
  selectedMedicineToExplain,
  onClearSelectedMedicine,
  onTriggerSos,
  highContrast,
}) => {
  const [activeMode, setActiveMode] = useState<'pill-guide' | 'health-chat'>('pill-guide');

  // Pill Guide State
  const [medQuery, setMedQuery] = useState<string>(selectedMedicineToExplain?.name || '');
  const [medDosage, setMedDosage] = useState<string>(selectedMedicineToExplain?.dosage || '');
  const [medNotes, setMedNotes] = useState<string>(selectedMedicineToExplain?.instructions || '');
  const [isLoadingPill, setIsLoadingPill] = useState<boolean>(false);
  const [pillResult, setPillResult] = useState<PillExplanation | null>(null);
  const [pillError, setPillError] = useState<string | null>(null);
  const pillRequestIdRef = useRef<number>(0);

  // Health Chat State
  const [chatInput, setChatInput] = useState<string>('');
  const [isChatLoading, setIsChatLoading] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      id: 'msg-1',
      sender: 'assistant',
      text: `Namaste ${profile.name}! I am your ArogyaLink Health Companion. You can ask me any question about your daily medicines, food guidelines, or mild symptoms. How can I help you feel comfortable today?`,
      urgency: 'routine',
      timestamp: 'Just now',
      comfortTip: 'Remember to drink a warm glass of water every morning.',
    },
  ]);

  const handleExplainPill = async (
    nameToQuery?: string,
    dosageToQuery?: string,
    notesToQuery?: string
  ) => {
    const med = (nameToQuery !== undefined ? nameToQuery : medQuery).trim();
    const dosageVal = (dosageToQuery !== undefined ? dosageToQuery : medDosage).trim();
    const notesVal = (notesToQuery !== undefined ? notesToQuery : medNotes).trim();

    if (!med) {
      setPillError('Please select or enter a medicine name first.');
      return;
    }

    const requestId = ++pillRequestIdRef.current;
    stopSpeech();
    setIsLoadingPill(true);
    setPillResult(null);
    setPillError(null);

    try {
      const res = await fetch('/api/ai/explain-medicine', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          medicineName: med,
          dosage: dosageVal,
          notes: notesVal,
          language: 'English',
        }),
      });

      const { ok, data } = await parseSafeJsonResponse(res);

      // Ignore stale response if user switched to another medicine while waiting
      if (requestId !== pillRequestIdRef.current) return;

      if (!ok) {
        setPillError(data?.error || FRIENDLY_UNAVAILABLE_MSG);
        return;
      }

      const normalized: PillExplanation = {
        medicineName: data.medicineName || med,
        dosage: data.dosage || dosageVal || undefined,
        whatIsIt:
          data.whatIsIt ||
          'General educational summary is currently available through your pharmacist or prescribing leaflet.',
        whyPrescribed:
          data.whyPrescribed || 'Prescribed by a doctor based on individual health needs.',
        howItWorks:
          data.howItWorks || 'Works according to its clinical class as directed by your doctor.',
        howAndWhenToTake:
          data.howAndWhenToTake || 'Take exactly as directed on your prescription label.',
        commonSideEffects:
          data.commonSideEffects ||
          'Ask your doctor or pharmacist about possible common side effects.',
        precautions: Array.isArray(data.precautions)
          ? data.precautions
          : ['Follow your doctor’s instructions carefully.'],
        interactions:
          data.interactions ||
          'Confirm all food, beverage, and medicine interactions with your doctor or pharmacist.',
        missedDoseGuidance:
          data.missedDoseGuidance ||
          'Contact your doctor or pharmacist for missed-dose guidance and never double a dose unless advised.',
        whenToContactDoctor:
          data.whenToContactDoctor ||
          'Contact your doctor promptly if you experience severe symptoms or an allergic reaction.',
        safetyDisclaimer:
          data.safetyDisclaimer ||
          'Educational information only. Do not stop or change your dose without consulting your doctor.',
      };

      setPillResult(normalized);
      speakText(
        `${normalized.medicineName}${normalized.dosage ? ` ${normalized.dosage}` : ''}. ${normalized.whatIsIt} ${normalized.howAndWhenToTake}`
      );
    } catch (err: any) {
      if (requestId !== pillRequestIdRef.current) return;
      setPillError(err?.message || FRIENDLY_UNAVAILABLE_MSG);
    } finally {
      if (requestId === pillRequestIdRef.current) {
        setIsLoadingPill(false);
      }
    }
  };

  // If a medicine was passed in from Today's Schedule card
  React.useEffect(() => {
    if (selectedMedicineToExplain) {
      setPillResult(null);
      setPillError(null);
      setMedQuery(selectedMedicineToExplain.name);
      setMedDosage(selectedMedicineToExplain.dosage || '');
      setMedNotes(selectedMedicineToExplain.instructions || '');
      setActiveMode('pill-guide');
      handleExplainPill(
        selectedMedicineToExplain.name,
        selectedMedicineToExplain.dosage,
        selectedMedicineToExplain.instructions
      );
    }
  }, [selectedMedicineToExplain]);

  const handleSelectQuickMedicine = (m: Medicine) => {
    pillRequestIdRef.current += 1; // invalidate any in-flight request
    stopSpeech();
    setPillResult(null);
    setPillError(null);
    setMedQuery(m.name);
    setMedDosage(m.dosage || '');
    setMedNotes(m.instructions || '');
    handleExplainPill(m.name, m.dosage, m.instructions);
  };

  const handleClearPillResponse = () => {
    pillRequestIdRef.current += 1;
    stopSpeech();
    setPillResult(null);
    setPillError(null);
    setIsLoadingPill(false);
    onClearSelectedMedicine?.();
  };

  const handleSendChat = async (queryText?: string) => {
    const q = queryText || chatInput;
    if (!q.trim()) return;

    const userMsg: AiChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'elder',
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    setIsChatLoading(true);

    try {
      const res = await fetch('/api/ai/health-assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          question: q,
          conversationHistory: messages.map((m) => ({ role: m.sender, content: m.text })),
          seniorProfile: profile,
        }),
      });

      const { ok, data } = await parseSafeJsonResponse(res);
      if (!ok) {
        const errMsg: AiChatMessage = {
          id: `ai-err-${Date.now()}`,
          sender: 'assistant',
          text:
            data?.error ||
            'I could not process that request right now. Please try again shortly.',
          urgency: 'routine',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, errMsg]);
        return;
      }

      const aiMsg: AiChatMessage = {
        id: `ai-${Date.now()}`,
        sender: 'assistant',
        text:
          data.reply ||
          'Thank you for asking. Please consult with your physician for customized advice.',
        urgency: data.urgency || 'routine',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        actionSteps: data.actionSteps,
        comfortTip: data.comfortTip,
      };

      setMessages((prev) => [...prev, aiMsg]);
      speakText(aiMsg.text);
    } catch (err: any) {
      const errMsg: AiChatMessage = {
        id: `ai-err-${Date.now()}`,
        sender: 'assistant',
        text:
          err?.message ||
          'Unable to reach the AI assistant right now. Please try again shortly.',
        urgency: 'routine',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // Web Speech Recognition for Senior Voice Input
  const toggleSpeechRecognition = () => {
    const SpeechRecognitionClass =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionClass) {
      setVoiceNotice(
        'Speech-to-text is not supported in this browser. You can type your question directly below.'
      );
      setTimeout(() => setVoiceNotice(null), 5000);
      return;
    }

    if (isListening) {
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognitionClass();
      recognition.lang = 'en-US';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setChatInput(transcript);
        setIsListening(false);
        handleSendChat(transcript);
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div
        className={`p-6 sm:p-7 rounded-3xl border transition shadow-sm ${
          highContrast
            ? 'bg-black text-yellow-300 border-yellow-400'
            : 'bg-gradient-to-r from-teal-900 via-teal-800 to-indigo-950 text-white border-teal-700/50'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 text-xs font-bold uppercase tracking-wider border border-teal-400/30">
              <Sparkles className="w-3.5 h-3.5 text-teal-300" />
              <span>Arogya AI Guide</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black font-['Outfit'] tracking-tight">
              Explain My Pill &amp; Elder Voice Companion
            </h2>
            <p className="text-teal-100/80 text-sm max-w-xl">
              Understand your medicines in plain, simple elder-friendly terms without confusing medical jargon.
            </p>
          </div>

          {/* Mode Switcher */}
          <div className="flex items-center bg-teal-950/80 p-1 rounded-2xl border border-teal-700/50 shrink-0">
            <button
              type="button"
              onClick={() => setActiveMode('pill-guide')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeMode === 'pill-guide'
                  ? 'bg-teal-500 text-slate-950 shadow-sm'
                  : 'text-teal-200 hover:text-white'
              }`}
            >
              <Pill className="w-4 h-4" />
              <span>Explain My Pill</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveMode('health-chat')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeMode === 'health-chat'
                  ? 'bg-teal-500 text-slate-950 shadow-sm'
                  : 'text-teal-200 hover:text-white'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Voice Health Q&amp;A</span>
            </button>
          </div>
        </div>
      </div>

      {/* MODE 1: EXPLAIN MY PILL */}
      {activeMode === 'pill-guide' && (
        <div className="space-y-6">
          {/* Search Box / Medicine Picker */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-slate-900 font-['Outfit']">
                Which medicine would you like explained?
              </h3>
              {(pillResult || pillError) && (
                <button
                  type="button"
                  onClick={handleClearPillResponse}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Clear Response</span>
                </button>
              )}
            </div>

            {/* Quick Picker Pills from Prescriptions */}
            <div className="flex flex-wrap gap-2">
              {medicines.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelectQuickMedicine(m)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
                    medQuery === m.name && medDosage === m.dosage
                      ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  💊 {m.name} ({m.dosage})
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <input
                type="text"
                aria-label="Medicine Name"
                placeholder="Type medicine name e.g., Amlodipine Besylate, Metformin Hydrochloride..."
                value={medQuery}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setMedQuery(nextVal);
                  setMedDosage('');
                  setMedNotes('');
                  if (pillResult || pillError) {
                    setPillResult(null);
                    setPillError(null);
                  }
                }}
                onKeyDown={(e) => e.key === 'Enter' && !isLoadingPill && handleExplainPill()}
                className="sm:col-span-6 w-full px-4 py-3 rounded-2xl border border-slate-300 text-sm sm:text-base font-bold text-slate-900 bg-white focus:ring-2 focus:ring-teal-500"
              />
              <input
                type="text"
                aria-label="Dosage (optional)"
                placeholder="Dosage (e.g., 5 mg)"
                value={medDosage}
                onChange={(e) => setMedDosage(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !isLoadingPill && handleExplainPill()}
                className="sm:col-span-3 w-full px-4 py-3 rounded-2xl border border-slate-300 text-sm font-semibold text-slate-800 bg-white focus:ring-2 focus:ring-teal-500"
              />
              <button
                type="button"
                onClick={() => handleExplainPill()}
                disabled={isLoadingPill || !medQuery.trim()}
                className="sm:col-span-3 w-full px-5 py-3 rounded-2xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold text-sm sm:text-base shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoadingPill ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Sparkles className="w-5 h-5" />
                )}
                <span>{isLoadingPill ? 'Loading...' : 'Explain My Pill'}</span>
              </button>
            </div>
          </div>

          {/* Loading Animation Card */}
          {isLoadingPill && (
            <div
              role="status"
              aria-live="polite"
              className="p-8 rounded-3xl bg-gradient-to-br from-teal-50 via-white to-indigo-50 border-2 border-teal-200 shadow-sm flex flex-col items-center justify-center text-center gap-4"
            >
              <div className="w-14 h-14 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-md animate-pulse">
                <Loader2 className="w-7 h-7 animate-spin" />
              </div>
              <div className="space-y-1">
                <p className="text-base sm:text-lg font-black text-teal-950 font-['Outfit']">
                  Arogya AI is preparing your medicine explanation...
                </p>
                <p className="text-xs text-slate-600 font-medium">
                  Gathering clear, elder-friendly guidance for{' '}
                  <strong>{medQuery}</strong>
                  {medDosage ? ` (${medDosage})` : ''}.
                </p>
              </div>
            </div>
          )}

          {/* Friendly Error Banner with Retry */}
          {pillError && !isLoadingPill && (
            <div
              role="alert"
              className="p-5 rounded-2xl bg-rose-50 border-2 border-rose-200 text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-bold">{pillError}</p>
                  <p className="text-xs text-rose-700">
                    You can retry generating this explanation or clear the selection.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleExplainPill()}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearPillResponse}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold transition cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Structured 10-Section Pill Explanation Card */}
          {pillResult && !isLoadingPill && (
            <div className="bg-white rounded-3xl border-2 border-teal-500 shadow-lg p-6 sm:p-8 space-y-6 animate-in fade-in">
              {/* Section 1 Header: Medicine Name */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs uppercase font-extrabold text-teal-700 tracking-wider">
                    <Pill className="w-3.5 h-3.5" />
                    <span>1. Medicine Name</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-2xl sm:text-3xl font-black text-slate-900 font-['Outfit']">
                      {pillResult.medicineName}
                    </h3>
                    {pillResult.dosage && (
                      <span className="px-3 py-1 rounded-full bg-teal-100 text-teal-900 text-xs font-extrabold border border-teal-200">
                        {pillResult.dosage}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() =>
                      speakText(
                        `${pillResult.medicineName}. ${pillResult.whatIsIt} ${pillResult.whyPrescribed} ${pillResult.howAndWhenToTake}`
                      )
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-100 hover:bg-teal-200 text-teal-800 text-xs sm:text-sm font-bold transition cursor-pointer"
                    title="Read explanation aloud"
                  >
                    <Volume2 className="w-4 h-4 text-teal-700" />
                    <span>Listen Aloud</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearPillResponse}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-bold transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    <span>Clear Response</span>
                  </button>
                </div>
              </div>

              {/* 10 Structured Healthcare Info Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 2. What is this medicine? */}
                <div className="p-5 rounded-2xl bg-teal-50/80 border border-teal-200 space-y-2">
                  <h4 className="text-xs font-extrabold text-teal-900 uppercase tracking-wide flex items-center gap-2">
                    <Info className="w-4 h-4 text-teal-700" />
                    <span>2. What is this medicine?</span>
                  </h4>
                  <p className="text-sm sm:text-base font-semibold text-teal-950 leading-relaxed">
                    {pillResult.whatIsIt}
                  </p>
                </div>

                {/* 3. Why is it commonly prescribed? */}
                <div className="p-5 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                  <h4 className="text-xs font-extrabold text-indigo-900 uppercase tracking-wide flex items-center gap-2">
                    <Heart className="w-4 h-4 text-indigo-700" />
                    <span>3. Why is it commonly prescribed?</span>
                  </h4>
                  <p className="text-sm sm:text-base font-semibold text-indigo-950 leading-relaxed">
                    {pillResult.whyPrescribed}
                  </p>
                </div>

                {/* 4. How does it work? */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-2">
                    <Activity className="w-4 h-4 text-teal-600" />
                    <span>4. How does it work?</span>
                  </h4>
                  <p className="text-sm sm:text-base font-medium text-slate-800 leading-relaxed">
                    {pillResult.howItWorks}
                  </p>
                </div>

                {/* 5. How and when is it generally taken? */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-2">
                    <Clock className="w-4 h-4 text-teal-600" />
                    <span>5. How and when is it generally taken?</span>
                  </h4>
                  <p className="text-sm sm:text-base font-medium text-slate-800 leading-relaxed">
                    {pillResult.howAndWhenToTake}
                  </p>
                </div>

                {/* 6. Common side effects */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                    <span>6. Common side effects</span>
                  </h4>
                  <p className="text-sm sm:text-base font-medium text-slate-800 leading-relaxed">
                    {pillResult.commonSideEffects}
                  </p>
                </div>

                {/* 7. Important precautions */}
                <div className="p-5 rounded-2xl bg-amber-50/75 border border-amber-200 space-y-2">
                  <h4 className="text-xs font-extrabold text-amber-900 uppercase tracking-wide flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-700" />
                    <span>7. Important precautions</span>
                  </h4>
                  <ul className="space-y-1.5 text-sm font-medium text-amber-950 list-disc list-inside leading-relaxed">
                    {pillResult.precautions.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                {/* 8. Food or medicine interactions */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-2">
                    <Utensils className="w-4 h-4 text-indigo-600" />
                    <span>8. Food or medicine interactions</span>
                  </h4>
                  <p className="text-sm sm:text-base font-medium text-slate-800 leading-relaxed">
                    {pillResult.interactions}
                  </p>
                </div>

                {/* 9. What to do if a dose is missed */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-teal-600" />
                    <span>9. What to do if a dose is missed</span>
                  </h4>
                  <p className="text-sm sm:text-base font-medium text-slate-800 leading-relaxed">
                    {pillResult.missedDoseGuidance}
                  </p>
                </div>
              </div>

              {/* 10. When to contact a doctor */}
              <div className="p-5 rounded-2xl bg-rose-50/80 border border-rose-200 space-y-2">
                <h4 className="text-xs font-extrabold text-rose-900 uppercase tracking-wide flex items-center gap-2">
                  <PhoneCall className="w-4 h-4 text-rose-600" />
                  <span>10. When to contact a doctor</span>
                </h4>
                <p className="text-sm sm:text-base font-semibold text-rose-950 leading-relaxed">
                  {pillResult.whenToContactDoctor}
                </p>
              </div>

              {/* Dedicated Medical Safety Notice */}
              <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-start gap-3 text-xs sm:text-sm text-indigo-950">
                <ShieldCheck className="w-5 h-5 text-indigo-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="font-black uppercase text-xs tracking-wide block text-indigo-900">
                    Medical Safety Notice
                  </span>
                  <p className="font-medium leading-relaxed">
                    {pillResult.safetyDisclaimer ||
                      'This explanation provides general educational information only and is not a medical prescription.'}{' '}
                    Never start, stop, or change your dosage on your own—always follow your doctor’s instructions and confirm side effects or interactions with a doctor or pharmacist.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 2: HEALTH CHAT & VOICE COMPANION */}
      {activeMode === 'health-chat' && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden flex flex-col min-h-[550px]">
          {/* Chat Messages Log */}
          <div className="p-5 sm:p-6 flex-1 overflow-y-auto space-y-4 max-h-[480px]">
            {messages.map((msg) => {
              const isAssistant = msg.sender === 'assistant';
              const isUrgent = msg.urgency === 'emergency';

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isAssistant ? 'items-start' : 'items-end'}`}
                >
                  <div
                    className={`max-w-[88%] sm:max-w-[75%] p-4 sm:p-5 rounded-3xl text-sm sm:text-base leading-relaxed ${
                      isAssistant
                        ? isUrgent
                          ? 'bg-red-50 text-red-950 border-2 border-red-500 shadow-md'
                          : 'bg-slate-100 text-slate-900 border border-slate-200/80'
                        : 'bg-teal-600 text-white font-medium shadow-xs'
                    }`}
                  >
                    <p className="whitespace-pre-line">{msg.text}</p>

                    {msg.comfortTip && (
                      <p className="text-xs text-teal-800 bg-teal-50 p-2.5 rounded-xl border border-teal-200 mt-3 font-semibold">
                        💡 {msg.comfortTip}
                      </p>
                    )}

                    {msg.actionSteps && msg.actionSteps.length > 0 && (
                      <ul className="mt-2 text-xs space-y-1 list-disc list-inside text-slate-700">
                        {msg.actionSteps.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ul>
                    )}

                    {isUrgent && (
                      <div className="mt-4 pt-3 border-t border-red-200">
                        <button
                          onClick={onTriggerSos}
                          className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer animate-pulse"
                        >
                          <ShieldAlert className="w-4 h-4" />
                          <span>Trigger SOS Help Immediately</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 mt-1 px-2 text-[11px] text-slate-400">
                    <span>{msg.timestamp}</span>
                    {isAssistant && (
                      <button
                        onClick={() => speakText(msg.text)}
                        className="text-teal-600 hover:text-teal-800 font-semibold cursor-pointer"
                      >
                        🔊 Listen
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {isChatLoading && (
              <div className="flex items-center gap-2 p-4 bg-slate-50 text-slate-500 rounded-2xl w-fit text-xs font-semibold animate-pulse">
                <Sparkles className="w-4 h-4 text-teal-600" />
                <span>ArogyaCare AI is thinking with care...</span>
              </div>
            )}
          </div>

          {/* Quick Prompts Bar */}
          <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center gap-2 overflow-x-auto scrollbar-none">
            <span className="text-xs font-bold text-slate-400 shrink-0">Elder Prompts:</span>
            {[
              'Can I drink tea with my blood pressure tablet?',
              'I feel slightly dizzy after waking up.',
              'What should I eat if my sugar feels low?',
              'Is it okay to take calcium and multivitamin together?',
            ].map((prompt, idx) => (
              <button
                key={idx}
                onClick={() => handleSendChat(prompt)}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-teal-50 hover:text-teal-800 text-xs font-semibold whitespace-nowrap transition cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          {voiceNotice && (
            <div className="px-4 py-2 bg-amber-50 border-t border-amber-200 text-amber-800 text-xs font-semibold">
              {voiceNotice}
            </div>
          )}

          {/* Chat Input Bar */}
          <div className="p-4 bg-white border-t border-slate-200 flex items-center gap-2">
            <button
              onClick={toggleSpeechRecognition}
              className={`p-3 rounded-2xl transition cursor-pointer shrink-0 ${
                isListening
                  ? 'bg-red-600 text-white animate-pulse'
                  : 'bg-teal-100 hover:bg-teal-200 text-teal-800'
              }`}
              title={isListening ? 'Listening... click to stop' : 'Click and speak with voice'}
            >
              {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <input
              type="text"
              placeholder={
                isListening
                  ? 'Listening to your voice...'
                  : 'Type or speak your healthcare question...'
              }
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
              className="flex-1 px-4 py-3 rounded-2xl border border-slate-300 text-sm sm:text-base font-semibold text-slate-900 bg-white focus:ring-2 focus:ring-teal-500"
            />

            <button
              onClick={() => handleSendChat()}
              disabled={isChatLoading || !chatInput.trim()}
              className="p-3 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white transition disabled:opacity-40 cursor-pointer shrink-0"
            >
              <Send className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
