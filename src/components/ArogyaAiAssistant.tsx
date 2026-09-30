import React, { useState } from 'react';
import { 
  Sparkles, 
  Send, 
  Volume2, 
  VolumeX, 
  Mic, 
  MicOff, 
  Pill, 
  ShieldAlert, 
  MessageSquare, 
  CheckCircle2, 
  AlertCircle, 
  Heart,
  HelpCircle,
  RotateCcw
} from 'lucide-react';
import { Medicine, SeniorProfile, AiChatMessage } from '../types';
import { speakText, stopSpeech } from '../utils/audio';

interface ArogyaAiAssistantProps {
  profile: SeniorProfile;
  medicines: Medicine[];
  selectedMedicineToExplain?: Medicine | null;
  onClearSelectedMedicine?: () => void;
  onTriggerSos: () => void;
  highContrast: boolean;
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
  const [medNotes, setMedNotes] = useState<string>('');
  const [isLoadingPill, setIsLoadingPill] = useState<boolean>(false);
  const [pillResult, setPillResult] = useState<any | null>(null);

  // Health Chat State
  const [chatInput, setChatInput] = useState<string>('');
  const [isChatLoading, setIsChatLoading] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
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

  // If a medicine was passed in from schedule card
  React.useEffect(() => {
    if (selectedMedicineToExplain) {
      setMedQuery(selectedMedicineToExplain.name);
      setActiveMode('pill-guide');
      handleExplainPill(selectedMedicineToExplain.name, selectedMedicineToExplain.instructions);
    }
  }, [selectedMedicineToExplain]);

  const handleExplainPill = async (nameToQuery?: string, notesToQuery?: string) => {
    const med = nameToQuery || medQuery;
    if (!med.trim()) return;

    setIsLoadingPill(true);
    setPillResult(null);

    try {
      const res = await fetch('/api/ai/explain-medicine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          medicineName: med,
          notes: notesToQuery || medNotes,
          language: 'English',
        }),
      });

      const data = await res.json();
      setPillResult(data);
      // Read brief summary aloud
      speakText(`${data.medicineName}. ${data.purpose}. ${data.instructions}.`);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoadingPill(false);
    }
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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          conversationHistory: messages.map((m) => ({ role: m.sender, content: m.text })),
          seniorProfile: profile,
        }),
      });

      const data = await res.json();

      const aiMsg: AiChatMessage = {
        id: `ai-${Date.now()}`,
        sender: 'assistant',
        text: data.reply || 'Thank you for asking. Please consult with your physician for customized advice.',
        urgency: data.urgency || 'routine',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        actionSteps: data.actionSteps,
        comfortTip: data.comfortTip,
      };

      setMessages((prev) => [...prev, aiMsg]);
      speakText(aiMsg.text);
    } catch (err) {
      console.error(err);
    } finally {
      setIsChatLoading(false);
    }
  };

  // Web Speech Recognition for Senior Voice Input
  const toggleSpeechRecognition = () => {
    const SpeechRecognitionClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionClass) {
      alert('Speech-to-text is not supported on this browser. You can type your question directly!');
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
    } catch (e) {
      setIsListening(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className={`p-6 sm:p-7 rounded-3xl border transition shadow-sm ${
        highContrast
          ? 'bg-black text-yellow-300 border-yellow-400'
          : 'bg-gradient-to-r from-teal-900 via-teal-800 to-indigo-950 text-white border-teal-700/50'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 text-xs font-bold uppercase tracking-wider border border-teal-400/30">
              <Sparkles className="w-3.5 h-3.5 text-teal-300" />
              <span>Arogya AI Clinical Guide (Gemini 3.8 Flash)</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black font-['Outfit'] tracking-tight">
              Friendly Medicine Guide &amp; Elder Voice Companion
            </h2>
            <p className="text-teal-100/80 text-sm max-w-xl">
              Understand your tablets in plain, simple elder terms without confusing medical jargon. Ask any health question with voice or text.
            </p>
          </div>

          {/* Mode Switcher */}
          <div className="flex items-center bg-teal-950/80 p-1 rounded-2xl border border-teal-700/50 shrink-0">
            <button
              onClick={() => setActiveMode('pill-guide')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeMode === 'pill-guide' ? 'bg-teal-500 text-slate-950 shadow-sm' : 'text-teal-200 hover:text-white'
              }`}
            >
              <Pill className="w-4 h-4" />
              <span>Pill Explainer</span>
            </button>
            <button
              onClick={() => setActiveMode('health-chat')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeMode === 'health-chat' ? 'bg-teal-500 text-slate-950 shadow-sm' : 'text-teal-200 hover:text-white'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Voice Health Q&amp;A</span>
            </button>
          </div>
        </div>
      </div>

      {/* MODE 1: PILL EXPLAINER */}
      {activeMode === 'pill-guide' && (
        <div className="space-y-6">
          {/* Search Box / Medicine Picker */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-base font-extrabold text-slate-900 font-['Outfit']">
              Which medicine would you like explained?
            </h3>

            {/* Quick Picker Pills from Prescriptions */}
            <div className="flex flex-wrap gap-2">
              {medicines.map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    setMedQuery(m.name);
                    handleExplainPill(m.name, m.instructions);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
                    medQuery === m.name
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  💊 {m.name} ({m.dosage})
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <input
                type="text"
                placeholder="Or type any pill name e.g., Metformin, Amlodipine, Paracetamol..."
                value={medQuery}
                onChange={(e) => setMedQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleExplainPill()}
                className="flex-1 w-full px-4 py-3 rounded-2xl border border-slate-300 text-sm sm:text-base font-bold text-slate-900 bg-white focus:ring-2 focus:ring-teal-500"
              />
              <button
                onClick={() => handleExplainPill()}
                disabled={isLoadingPill}
                className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-sm sm:text-base shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-5 h-5" />
                <span>{isLoadingPill ? 'Translating...' : 'Explain My Pill'}</span>
              </button>
            </div>
          </div>

          {/* Explanation Output Result Card */}
          {pillResult && (
            <div className="bg-white rounded-3xl border-2 border-teal-500 shadow-lg p-6 sm:p-8 space-y-6 animate-in fade-in">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-xs uppercase font-extrabold text-teal-700 tracking-wider">
                    Elder-Friendly Medication Breakdown
                  </span>
                  <h3 className="text-2xl sm:text-3xl font-black text-slate-900 font-['Outfit'] mt-0.5">
                    {pillResult.medicineName}
                  </h3>
                </div>

                <button
                  onClick={() => speakText(`${pillResult.medicineName}. Purpose: ${pillResult.purpose}. Instructions: ${pillResult.instructions}. Food Advice: ${pillResult.foodAdvice}.`)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-100 hover:bg-teal-200 text-teal-800 text-xs sm:text-sm font-bold transition cursor-pointer self-start"
                  title="Read full explanation aloud"
                >
                  <Volume2 className="w-4 h-4 text-teal-700" />
                  <span>Listen Aloud</span>
                </button>
              </div>

              {/* Purpose & Warm Elder Reassurance */}
              <div className="p-4 rounded-2xl bg-teal-50 border border-teal-200">
                <h4 className="text-xs font-extrabold text-teal-900 uppercase tracking-wide mb-1">
                  What this medicine does for you:
                </h4>
                <p className="text-base sm:text-lg font-bold text-teal-950 leading-relaxed">
                  {pillResult.purpose}
                </p>
                {pillResult.elderAdvice && (
                  <p className="text-xs sm:text-sm text-teal-800 italic mt-2">
                    ❤️ {pillResult.elderAdvice}
                  </p>
                )}
              </div>

              {/* 2-Column Info Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Instructions */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wide">
                    How to take it safely:
                  </h4>
                  <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed">
                    {pillResult.instructions}
                  </p>
                </div>

                {/* Food & Drink Advice */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wide">
                    Meal &amp; Drink Advice:
                  </h4>
                  <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed">
                    {pillResult.foodAdvice}
                  </p>
                </div>
              </div>

              {/* Precautions for Seniors */}
              {pillResult.precautions && pillResult.precautions.length > 0 && (
                <div className="p-5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2">
                  <h4 className="text-xs font-extrabold text-amber-900 uppercase tracking-wide">
                    Important Elder Precautions:
                  </h4>
                  <ul className="space-y-1.5 text-xs sm:text-sm font-medium text-amber-950 list-disc list-inside">
                    {pillResult.precautions.map((p: string, i: number) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Side Effects Guidance */}
              <div className="p-4 rounded-2xl bg-slate-100 border border-slate-200 text-xs sm:text-sm text-slate-700">
                <span className="font-bold text-slate-900 block mb-1">Side Effects &amp; When to Call Doctor:</span>
                <p>{pillResult.sideEffects}</p>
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

                    {/* Comfort tip */}
                    {msg.comfortTip && (
                      <p className="text-xs text-teal-800 bg-teal-50 p-2.5 rounded-xl border border-teal-200 mt-3 font-semibold">
                        💡 {msg.comfortTip}
                      </p>
                    )}

                    {/* Action steps */}
                    {msg.actionSteps && msg.actionSteps.length > 0 && (
                      <ul className="mt-2 text-xs space-y-1 list-disc list-inside text-slate-700">
                        {msg.actionSteps.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ul>
                    )}

                    {/* If emergency, show big SOS button */}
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
              placeholder={isListening ? 'Listening to your voice...' : 'Type or speak your healthcare question...'}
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
