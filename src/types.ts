export type TimingCategory = 'Morning' | 'Afternoon' | 'Evening' | 'Bedtime';

export type MedicineStatus = 'Pending' | 'Taken' | 'Missed';

export interface Medicine {
  id: string;
  name: string;
  dosage: string;
  category: string;
  timing: TimingCategory;
  exactTime: string; // e.g. "08:00 AM" or "08:30"
  instructions: string; // e.g. "Take after warm breakfast with water"
  withFood: 'before' | 'after' | 'with' | 'any';
  pillColor: string; // e.g. "bg-emerald-500", "bg-sky-500", "bg-amber-500", "bg-rose-500"
  pillShape: 'round' | 'oval' | 'capsule' | 'tablet';
  remainingStock: number;
  totalStock: number;
  status: MedicineStatus;
  takenToday: boolean;
  takenAt?: string;
  missedAt?: string;
  prescribedBy: string;
  purposeSummary?: string;
}

export interface MedicineHistoryRecord {
  id: string;
  medicineId: string;
  medicineName: string;
  dosage: string;
  scheduledTime: string;
  status: 'Taken' | 'Missed';
  recordedAt: string;
  timeString: string;
  notes?: string;
}

export interface CaregiverAlert {
  id: string;
  caregiverId?: string;
  patientId?: string;
  patientName: string;
  patientProfile?: {
    age: number;
    gender: string;
    bloodGroup: string;
    primaryCondition: string;
    allergies: string[];
  };
  medicineId?: string;
  medicineName: string;
  dosage: string;
  scheduledTime: string;
  missedDate: string;
  missedTime: string;
  status: 'MISSED';
  notificationDateTime: string;
  createdAt: string;
  timestamp: string;
  message: string;
  read: boolean;
  readAt?: string | null;
  severity: 'urgent' | 'warning' | 'info';
}

export interface PillExplanation {
  medicineName: string;
  dosage?: string;
  whatIsIt: string;
  whyPrescribed: string;
  howItWorks: string;
  howAndWhenToTake: string;
  commonSideEffects: string;
  precautions: string[];
  interactions: string;
  missedDoseGuidance: string;
  whenToContactDoctor: string;
  safetyDisclaimer?: string;
}

export interface ActiveReminder {
  medicineId: string;
  medicineName: string;
  dosage: string;
  scheduledTime: string;
  instructions: string;
  pillColor: string;
  remainingSeconds: number; // Starts at 300 (5 minutes)
}

export interface VitalRecord {
  id: string;
  date: string;
  time: string;
  systolicBP: number;
  diastolicBP: number;
  heartRate: number;
  bloodSugar?: number; // mg/dL
  sugarType?: 'Fasting' | 'Post-Meal' | 'Random';
  waterGlasses: number;
  mood: 'good' | 'normal' | 'tired' | 'unwell';
  notes?: string;
}

export interface CaregiverContact {
  id: string;
  name: string;
  relation: string;
  phone: string;
  isPrimary: boolean;
  email?: string;
  avatarColor: string;
  profilePicture?: string;
}

export type UserRole = 'Patient' | 'Caregiver';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  age: number;
  gender: string;
  role: UserRole;
  relationship: string;
  address: string;
  profilePicture: string;
  bloodGroup?: string;
  primaryCondition?: string;
  allergies?: string[];
  doctorName?: string;
  doctorPhone?: string;
  hospitalName?: string;
  linkedPatientId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface MedicalFacility {
  id: string;
  name: string;
  type: 'Hospital' | 'Emergency Clinic' | '24/7 Pharmacy' | 'Ambulance Unit';
  address: string;
  phone: string;
  distanceKm: number;
  lat: number;
  lng: number;
  isOpen24Hours: boolean;
  rating: number;
}

export interface SeniorProfile {
  name: string;
  age: number;
  gender: string;
  bloodGroup: string;
  primaryCondition: string;
  allergies: string[];
  doctorName: string;
  doctorPhone: string;
  hospitalName: string;
  homeAddress: string;
}

export interface AiChatMessage {
  id: string;
  sender: 'elder' | 'assistant';
  text: string;
  urgency?: 'routine' | 'moderate' | 'emergency';
  timestamp: string;
  actionSteps?: string[];
  comfortTip?: string;
}

export type FontSizeSetting = 'normal' | 'large' | 'jumbo';
export type AppMode = 'elder' | 'caregiver';

