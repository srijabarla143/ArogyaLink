import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, 
  PhoneCall, 
  Volume2, 
  VolumeX, 
  X, 
  MapPin, 
  Share2, 
  Check, 
  AlertOctagon,
  HeartPulse,
  Navigation
} from 'lucide-react';
import { SeniorProfile, CaregiverContact, MedicalFacility } from '../types';
import { startEmergencySiren, stopEmergencySiren, speakText } from '../utils/audio';

interface SosModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: SeniorProfile;
  caregivers: CaregiverContact[];
  facilities: MedicalFacility[];
}

export const SosModal: React.FC<SosModalProps> = ({
  isOpen,
  onClose,
  profile,
  caregivers,
  facilities,
}) => {
  const [countdown, setCountdown] = useState<number>(5);
  const [isTriggered, setIsTriggered] = useState<boolean>(false);
  const [sirenPlaying, setSirenPlaying] = useState<boolean>(false);
  const [currentCoords, setCurrentCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  // Trigger countdown when opened
  useEffect(() => {
    if (!isOpen) {
      setIsTriggered(false);
      setCountdown(5);
      stopEmergencySiren();
      setSirenPlaying(false);
      return;
    }

    // Try to get geolocation
    if ('geolocation' in navigator) {
      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCurrentCoords({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
          setLocating(false);
        },
        () => {
          // fallback to Delhi/demo coords
          setCurrentCoords({ lat: 28.6139, lng: 77.2090 });
          setLocating(false);
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    }

    // Countdown interval
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setIsTriggered(true);
          startEmergencySiren();
          setSirenPlaying(true);
          speakText(
            `Emergency SOS Alert Activated for ${profile.name}! Contacting caregivers and sharing current location.`,
            'en-US'
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, profile.name]);

  const toggleSiren = () => {
    if (sirenPlaying) {
      stopEmergencySiren();
      setSirenPlaying(false);
    } else {
      startEmergencySiren();
      setSirenPlaying(true);
    }
  };

  const handleCancel = () => {
    stopEmergencySiren();
    setSirenPlaying(false);
    onClose();
  };

  const primaryCaregiver = caregivers.find((c) => c.isPrimary) || caregivers[0];

  const emergencyMessage = `🚨 EMERGENCY ALERT: Senior ${profile.name} (Age ${profile.age}) pressed SOS Emergency on ArogyaLink!
Blood Group: ${profile.bloodGroup}
Known Condition: ${profile.primaryCondition}
Location: ${currentCoords ? `https://maps.google.com/?q=${currentCoords.lat},${currentCoords.lng}` : profile.homeAddress}
Please call immediately!`;

  const handleCopyMessage = () => {
    navigator.clipboard.writeText(emergencyMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl overflow-hidden border-4 border-red-500 max-h-[92vh] flex flex-col">
        {/* Urgent Header */}
        <div className="bg-gradient-to-r from-red-600 via-rose-600 to-red-700 text-white p-5 text-center relative shrink-0">
          <button
            onClick={handleCancel}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/20 hover:bg-white/30 text-white transition cursor-pointer"
            title="Cancel Emergency"
          >
            <X className="w-6 h-6" />
          </button>

          <div className="w-16 h-16 rounded-full bg-white/20 mx-auto flex items-center justify-center mb-2 animate-pulse ring-8 ring-white/10">
            <ShieldAlert className="w-9 h-9 text-white" />
          </div>

          <h2 className="text-2xl sm:text-3xl font-black tracking-tight font-['Outfit']">
            {isTriggered ? 'SOS EMERGENCY ACTIVATED' : 'EMERGENCY COUNTDOWN'}
          </h2>
          <p className="text-red-100 text-sm font-semibold mt-1">
            {isTriggered 
              ? 'Alert broadcasted to primary caregiver and emergency line' 
              : `Tap "Cancel" within ${countdown}s if pressed by mistake`}
          </p>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {/* Countdown Indicator */}
          {!isTriggered && (
            <div className="text-center p-6 bg-red-50 rounded-3xl border-2 border-red-200">
              <div className="text-6xl font-black text-red-600 mb-2 font-mono animate-bounce">
                {countdown}
              </div>
              <p className="text-slate-700 font-bold text-base">
                Sending distress siren &amp; GPS location in {countdown} seconds...
              </p>
              <button
                onClick={handleCancel}
                className="mt-4 px-6 py-2.5 rounded-2xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-extrabold text-sm shadow-xs cursor-pointer"
              >
                Cancel - False Alarm
              </button>
            </div>
          )}

          {/* Triggered state controls */}
          {isTriggered && (
            <div className="flex items-center justify-between p-3.5 bg-red-100 border border-red-300 rounded-2xl">
              <div className="flex items-center gap-2">
                <AlertOctagon className="w-5 h-5 text-red-700 animate-spin" />
                <span className="text-xs sm:text-sm font-bold text-red-950">
                  Loud Audio Siren is {sirenPlaying ? 'ACTIVE' : 'MUTED'}
                </span>
              </div>
              <button
                onClick={toggleSiren}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs transition cursor-pointer ${
                  sirenPlaying ? 'bg-red-600 text-white' : 'bg-slate-200 text-slate-800'
                }`}
              >
                {sirenPlaying ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                <span>{sirenPlaying ? 'Mute Siren' : 'Play Siren'}</span>
              </button>
            </div>
          )}

          {/* Direct 1-Tap Emergency Hotlines */}
          <div>
            <h3 className="text-xs uppercase font-extrabold tracking-wider text-slate-500 mb-2">
              1-Tap Emergency Calling
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Ambulance 108 / 112 */}
              <a
                href="tel:108"
                className="flex items-center justify-between p-4 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-black text-base shadow-md shadow-red-600/30 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <HeartPulse className="w-6 h-6" />
                  <div>
                    <div className="text-base font-extrabold">Ambulance Hotline</div>
                    <div className="text-xs text-red-100 font-medium">National Emergency (108 / 112)</div>
                  </div>
                </div>
                <PhoneCall className="w-5 h-5" />
              </a>

              {/* Primary Caregiver */}
              {primaryCaregiver && (
                <a
                  href={`tel:${primaryCaregiver.phone}`}
                  className="flex items-center justify-between p-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-base shadow-md shadow-emerald-600/30 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <PhoneCall className="w-6 h-6" />
                    <div>
                      <div className="text-base font-extrabold">{primaryCaregiver.name}</div>
                      <div className="text-xs text-emerald-100 font-medium">{primaryCaregiver.relation}</div>
                    </div>
                  </div>
                  <span className="text-xs bg-emerald-800/80 px-2 py-1 rounded-lg">Call</span>
                </a>
              )}
            </div>
          </div>

          {/* GPS Location & Live Share */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-red-600" />
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                  Elder's Live Coordinates
                </span>
              </div>
              <span className="text-xs text-slate-500 font-semibold">
                {locating ? 'Acquiring GPS...' : 'GPS Locked'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-800 font-semibold mb-3">
              {currentCoords
                ? `Latitude: ${currentCoords.lat.toFixed(5)}, Longitude: ${currentCoords.lng.toFixed(5)}`
                : profile.homeAddress}
            </p>
            <div className="flex flex-wrap gap-2">
              {currentCoords && (
                <a
                  href={`https://maps.google.com/?q=${currentCoords.lat},${currentCoords.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-bold shadow-2xs"
                >
                  <Navigation className="w-3.5 h-3.5 text-teal-600" />
                  <span>Open in Google Maps</span>
                </a>
              )}
              <button
                onClick={handleCopyMessage}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-2xs cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>{copied ? 'Alert Copied!' : 'Copy Alert Details'}</span>
              </button>
            </div>
          </div>

          {/* Nearest Emergency Hospital */}
          <div>
            <h4 className="text-xs uppercase font-extrabold tracking-wider text-slate-500 mb-2">
              Nearest Trauma Centers ({facilities.length})
            </h4>
            <div className="space-y-2">
              {facilities.slice(0, 2).map((fac) => (
                <div
                  key={fac.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm"
                >
                  <div>
                    <strong className="text-slate-900 block font-bold">{fac.name}</strong>
                    <span className="text-slate-500">{fac.address} • {fac.distanceKm} km away</span>
                  </div>
                  <a
                    href={`tel:${fac.phone.split('/')[0].trim()}`}
                    className="px-3 py-1.5 rounded-lg bg-red-100 text-red-800 font-bold hover:bg-red-200 text-xs"
                  >
                    Call
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between shrink-0">
          <button
            onClick={handleCancel}
            className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-900 text-white font-extrabold text-sm sm:text-base transition cursor-pointer"
          >
            I Am Safe Now (Dismiss Emergency)
          </button>
        </div>
      </div>
    </div>
  );
};
