import React from 'react';
import { 
  Heart, 
  ShieldAlert, 
  Volume2, 
  Eye, 
  UserCheck, 
  Users, 
  PhoneCall, 
  Sparkles,
  Activity
} from 'lucide-react';
import { FontSizeSetting, AppMode, SeniorProfile } from '../types';
import { speakText } from '../utils/audio';

interface HeaderProps {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  fontSize: FontSizeSetting;
  setFontSize: (size: FontSizeSetting) => void;
  highContrast: boolean;
  setHighContrast: (val: boolean) => void;
  profile: SeniorProfile;
  onTriggerSos: () => void;
  adherencePercentage: number;
}

export const Header: React.FC<HeaderProps> = ({
  mode,
  setMode,
  fontSize,
  setFontSize,
  highContrast,
  setHighContrast,
  profile,
  onTriggerSos,
  adherencePercentage,
}) => {
  const currentDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const handleVoiceGreeting = () => {
    speakText(
      `Hello ${profile.name}. Welcome to ArogyaLink. Today is ${currentDate}. You have taken your morning medicines and your health adherence is ${adherencePercentage} percent. Stay hydrated and have a blessed day!`
    );
  };

  return (
    <header className={`w-full border-b transition-colors ${
      highContrast 
        ? 'bg-black text-yellow-300 border-yellow-400' 
        : 'bg-white/95 backdrop-blur-md text-slate-800 border-slate-200'
    } sticky top-0 z-30 shadow-xs`}>
      {/* Top Accessibility Bar */}
      <div className={`px-4 py-2 flex flex-wrap items-center justify-between text-xs sm:text-sm border-b ${
        highContrast ? 'border-yellow-500/40 bg-zinc-900' : 'border-slate-100 bg-slate-50/80'
      }`}>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="hidden sm:inline">Elder Monitored:</span>
            <strong className="text-emerald-700 font-bold">{profile.name}</strong>
          </span>
          <span className="hidden md:inline text-slate-400">|</span>
          <span className="hidden md:inline font-medium text-slate-600">
            {currentDate}
          </span>
        </div>

        {/* Accessibility Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Read aloud greeting button */}
          <button
            onClick={handleVoiceGreeting}
            title="Read Day Status Aloud"
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-100 text-teal-800 hover:bg-teal-200 transition font-medium cursor-pointer"
          >
            <Volume2 className="w-4 h-4 text-teal-700" />
            <span className="hidden sm:inline">Voice Assistant</span>
          </button>

          {/* Font Size Selector */}
          <div className="flex items-center rounded-md border border-slate-300 overflow-hidden bg-white text-slate-700">
            <button
              onClick={() => setFontSize('normal')}
              className={`px-2 py-1 text-xs font-semibold cursor-pointer ${fontSize === 'normal' ? 'bg-teal-600 text-white' : 'hover:bg-slate-100'}`}
              title="Standard Text Size"
            >
              A
            </button>
            <button
              onClick={() => setFontSize('large')}
              className={`px-2 py-1 text-xs font-bold cursor-pointer ${fontSize === 'large' ? 'bg-teal-600 text-white' : 'hover:bg-slate-100'}`}
              title="Large Text Size"
            >
              A+
            </button>
            <button
              onClick={() => setFontSize('jumbo')}
              className={`px-2 py-1 text-sm font-extrabold cursor-pointer ${fontSize === 'jumbo' ? 'bg-teal-600 text-white' : 'hover:bg-slate-100'}`}
              title="Extra-Large Jumbo Size"
            >
              A++
            </button>
          </div>

          {/* High Contrast Toggle */}
          <button
            onClick={() => setHighContrast(!highContrast)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer transition ${
              highContrast 
                ? 'bg-yellow-400 text-black border-yellow-300' 
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
            title="Toggle High Contrast for Senior Vision"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Contrast</span>
          </button>

          {/* Caregiver vs Elder View Switcher */}
          <div className="flex items-center bg-slate-200 p-0.5 rounded-lg">
            <button
              onClick={() => setMode('elder')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                mode === 'elder' ? 'bg-teal-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Elder</span>
            </button>
            <button
              onClick={() => setMode('caregiver')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                mode === 'caregiver' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Caregiver</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Nav Bar */}
      <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-teal-600 to-emerald-400 flex items-center justify-center text-white shadow-md shadow-teal-500/20">
            <Heart className="w-6 h-6 fill-white stroke-teal-700 stroke-1" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-teal-950 flex items-center gap-1.5 font-['Outfit']">
                Arogya<span className="text-teal-600">Link</span>
              </h1>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-200">
                Senior Care
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium">
              Elderly Health &amp; Medication Assistant
            </p>
          </div>
        </div>

        {/* Right side: Vitals badge & Big SOS Emergency Button */}
        <div className="flex items-center gap-2 sm:gap-4">
          <div className="hidden lg:flex items-center gap-3 bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 rounded-xl">
            <div className="w-8 h-8 rounded-lg bg-emerald-500 text-white flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] text-emerald-800 font-semibold uppercase tracking-wide">
                Today's Adherence
              </div>
              <div className="text-sm font-extrabold text-emerald-900">
                {adherencePercentage}% On-Track
              </div>
            </div>
          </div>

          {/* Quick Doctor / Hotline Call */}
          <a
            href={`tel:${profile.doctorPhone}`}
            className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold shadow-xs transition"
          >
            <PhoneCall className="w-4 h-4 text-emerald-600" />
            <span>Call Doctor</span>
          </a>

          {/* SOS Emergency Trigger Button */}
          <button
            onClick={onTriggerSos}
            className="group relative flex items-center gap-2 px-4 py-2 sm:py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white font-extrabold text-sm sm:text-base shadow-lg shadow-red-500/30 transition transform active:scale-95 cursor-pointer ring-4 ring-red-100"
          >
            <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-red-500"></span>
            </span>
            <ShieldAlert className="w-5 h-5 text-white animate-bounce" />
            <span className="tracking-wide">SOS HELP</span>
          </button>
        </div>
      </div>
    </header>
  );
};
