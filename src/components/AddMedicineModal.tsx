import React, { useState } from 'react';
import { X, Pill, Plus } from 'lucide-react';
import { Medicine, TimingCategory } from '../types';
import { playSuccessChime } from '../utils/audio';

interface AddMedicineModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddMedicine: (med: Omit<Medicine, 'id' | 'takenToday' | 'status'>) => void;
}

export const AddMedicineModal: React.FC<AddMedicineModalProps> = ({
  isOpen,
  onClose,
  onAddMedicine,
}) => {
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('1 Tablet');
  const [category, setCategory] = useState('General Health');
  const [timing, setTiming] = useState<TimingCategory>('Morning');
  const [exactTime, setExactTime] = useState('08:00 AM');
  const [instructions, setInstructions] = useState('Take with warm water after breakfast');
  const [withFood, setWithFood] = useState<'before' | 'after' | 'with' | 'any'>('after');
  const [pillColor, setPillColor] = useState('bg-teal-500');
  const [pillShape, setPillShape] = useState<'round' | 'oval' | 'capsule' | 'tablet'>('round');
  const [remainingStock, setRemainingStock] = useState(30);
  const [totalStock, setTotalStock] = useState(30);
  const [prescribedBy, setPrescribedBy] = useState('Dr. Anita Roy');
  const [purposeSummary, setPurposeSummary] = useState('');

  if (!isOpen) return null;

  const handleSetTimeOffset = (minutesAhead: number) => {
    const target = new Date(Date.now() + minutesAhead * 60 * 1000);
    const timeStr = target.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    setExactTime(timeStr);
  };

  const handleTimePickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value; // "HH:MM" (24h)
    if (!val) return;
    const [hours, minutes] = val.split(':').map(Number);
    const period = hours >= 12 ? 'PM' : 'AM';
    const hours12 = hours % 12 === 0 ? 12 : hours % 12;
    setExactTime(`${String(hours12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${period}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    onAddMedicine({
      name: name.trim(),
      dosage,
      category,
      timing,
      exactTime,
      instructions,
      withFood,
      pillColor,
      pillShape,
      remainingStock: Number(remainingStock),
      totalStock: Number(totalStock),
      prescribedBy: prescribedBy.trim() || 'Attending Physician',
      purposeSummary: purposeSummary.trim(),
    });

    playSuccessChime();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-teal-600 text-white flex items-center justify-center">
              <Pill className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900 text-lg font-['Outfit']">
                Add New Prescription
              </h3>
              <p className="text-xs text-slate-500">Configure daily senior reminders &amp; refill alerts</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Medicine / Tablet Name *
            </label>
            <input
              type="text"
              placeholder="e.g., Telmisartan 40mg, Glimepiride, Vitamin C..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Dosage Form
              </label>
              <input
                type="text"
                placeholder="e.g. 1 Tablet, 500mg, 1 Capsule"
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Health Category
              </label>
              <input
                type="text"
                placeholder="e.g. Blood Pressure, Heart, Digestion"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Daily Time Slot
              </label>
              <select
                value={timing}
                onChange={(e: any) => setTiming(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-teal-500"
              >
                <option value="Morning">Morning</option>
                <option value="Afternoon">Afternoon</option>
                <option value="Evening">Evening</option>
                <option value="Bedtime">Bedtime</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                <span>Scheduled Clock Time *</span>
                <span className="text-[10px] text-teal-600 font-semibold">Alarm triggers at this time</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  onChange={handleTimePickerChange}
                  className="px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 bg-slate-50 focus:ring-2 focus:ring-teal-500 cursor-pointer"
                  title="Pick clock time"
                />
                <input
                  type="text"
                  value={exactTime}
                  onChange={(e) => setExactTime(e.target.value)}
                  placeholder="e.g. 08:00 AM"
                  required
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:ring-2 focus:ring-teal-500"
                />
              </div>

              {/* Quick Set Presets for Easy Alarm Testing */}
              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                <span className="text-[10px] font-bold text-slate-400">Quick Test:</span>
                <button
                  type="button"
                  onClick={() => handleSetTimeOffset(1)}
                  className="px-2 py-0.5 rounded-lg bg-teal-100 hover:bg-teal-200 text-teal-800 text-[10px] font-extrabold cursor-pointer transition"
                >
                  ⚡ Next Minute (+1 min)
                </button>
                <button
                  type="button"
                  onClick={() => handleSetTimeOffset(0)}
                  className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer transition"
                >
                  Right Now
                </button>
                <button
                  type="button"
                  onClick={() => setExactTime('08:00 AM')}
                  className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer transition"
                >
                  8:00 AM
                </button>
                <button
                  type="button"
                  onClick={() => setExactTime('08:30 PM')}
                  className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer transition"
                >
                  8:30 PM
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Instructions for Senior
            </label>
            <input
              type="text"
              placeholder="e.g. Take with warm water right after breakfast"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Current Stock (Pills left)
              </label>
              <input
                type="number"
                min="1"
                max="300"
                value={remainingStock}
                onChange={(e) => setRemainingStock(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Prescribing Doctor
              </label>
              <input
                type="text"
                value={prescribedBy}
                onChange={(e) => setPrescribedBy(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          {/* Color tag picker for visually impaired seniors */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Pill Visual Color Badge
            </label>
            <div className="flex items-center gap-3">
              {[
                { label: 'Teal', class: 'bg-teal-500' },
                { label: 'Emerald', class: 'bg-emerald-500' },
                { label: 'Blue', class: 'bg-sky-500' },
                { label: 'Amber', class: 'bg-amber-500' },
                { label: 'Rose', class: 'bg-rose-500' },
                { label: 'Purple', class: 'bg-purple-500' },
              ].map((c) => (
                <button
                  key={c.class}
                  type="button"
                  onClick={() => setPillColor(c.class)}
                  className={`w-7 h-7 rounded-full ${c.class} cursor-pointer transition ring-offset-2 ${
                    pillColor === c.class ? 'ring-2 ring-slate-800 scale-110' : ''
                  }`}
                  title={c.label}
                />
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-sm cursor-pointer"
            >
              Add to Schedule
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
