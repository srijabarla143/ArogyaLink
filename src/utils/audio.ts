// Web Audio API and Speech Synthesis utilities for elderly accessibility

let audioCtx: AudioContext | null = null;
let sirenOscillator: OscillatorNode | null = null;
let sirenGainNode: GainNode | null = null;
let sirenInterval: any = null;

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

/**
 * Text-To-Speech with pleasant, elder-friendly pacing
 */
export function speakText(text: string, lang: string = 'en-US'): void {
  if (!('speechSynthesis' in window)) {
    console.warn('Speech synthesis not supported in this browser.');
    return;
  }

  // Cancel any ongoing speech
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.rate = 0.85; // Slightly slower pacing for senior comprehension
  utterance.pitch = 1.0;

  // Prefer natural sounding English or Indian-English voices if available
  const voices = window.speechSynthesis.getVoices();
  const preferredVoice = voices.find(
    (v) => (v.lang.includes('en') || v.lang.includes('hi')) && (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha') || v.name.includes('Karen'))
  );
  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }

  window.speechSynthesis.speak(utterance);
}

export function stopSpeech(): void {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Plays a pleasant chime sound when medicine is taken
 */
export function playSuccessChime(): void {
  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(523.25, now); // C5
    osc1.frequency.exponentialRampToValueAtTime(659.25, now + 0.15); // E5

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(659.25, now + 0.15); // E5
    osc2.frequency.exponentialRampToValueAtTime(783.99, now + 0.35); // G5

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc1.stop(now + 0.2);
    osc2.start(now + 0.15);
    osc2.stop(now + 0.6);
  } catch (e) {
    console.warn('Audio chime failed:', e);
  }
}

let alarmInterval: any = null;

/**
 * Start repeating pleasant alarm tone for medicine reminder
 */
export function startMedicineAlarm(): void {
  stopMedicineAlarm();
  try {
    const playTone = () => {
      try {
        const ctx = getAudioContext();
        const now = ctx.currentTime;

        // Two-tone reminder chime (D5 -> A5)
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(587.33, now); // D5
        osc1.frequency.exponentialRampToValueAtTime(880.00, now + 0.2); // A5

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(880.00, now + 0.2); // A5
        osc2.frequency.exponentialRampToValueAtTime(1046.50, now + 0.5); // C6

        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(now);
        osc1.stop(now + 0.25);
        osc2.start(now + 0.2);
        osc2.stop(now + 0.9);
      } catch (err) {
        console.warn('Reminder chime error:', err);
      }
    };

    // Play immediately, then repeat every 2.5 seconds
    playTone();
    alarmInterval = setInterval(playTone, 2500);
  } catch (e) {
    console.warn('Failed to start medicine alarm:', e);
  }
}

/**
 * Stop medicine reminder alarm
 */
export function stopMedicineAlarm(): void {
  if (alarmInterval) {
    clearInterval(alarmInterval);
    alarmInterval = null;
  }
}

/**
 * Start loud, pulsating emergency SOS alarm
 */
export function startEmergencySiren(): void {
  stopEmergencySiren();
  try {
    const ctx = getAudioContext();
    sirenOscillator = ctx.createOscillator();
    sirenGainNode = ctx.createGain();

    sirenOscillator.type = 'sawtooth';
    sirenGainNode.gain.setValueAtTime(0.3, ctx.currentTime);

    sirenOscillator.connect(sirenGainNode);
    sirenGainNode.connect(ctx.destination);

    sirenOscillator.start();

    let high = false;
    sirenInterval = setInterval(() => {
      if (sirenOscillator && ctx.state === 'running') {
        const freq = high ? 960 : 720;
        sirenOscillator.frequency.setTargetAtTime(freq, ctx.currentTime, 0.05);
        high = !high;
      }
    }, 400);
  } catch (e) {
    console.warn('Siren failed to start:', e);
  }
}

/**
 * Stop emergency siren
 */
export function stopEmergencySiren(): void {
  if (sirenInterval) {
    clearInterval(sirenInterval);
    sirenInterval = null;
  }
  if (sirenOscillator) {
    try {
      sirenOscillator.stop();
      sirenOscillator.disconnect();
    } catch {}
    sirenOscillator = null;
  }
  if (sirenGainNode) {
    try {
      sirenGainNode.disconnect();
    } catch {}
    sirenGainNode = null;
  }
}
