import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'arogyalink.db');
export const db = new DatabaseSync(dbPath);

// Configure SQLite pragmas
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    mobile TEXT UNIQUE NOT NULL,
    age INTEGER NOT NULL,
    gender TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('Patient', 'Caregiver')),
    password_hash TEXT NOT NULL,
    relationship TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    profile_picture TEXT NOT NULL DEFAULT '',
    blood_group TEXT NOT NULL DEFAULT 'B Positive (B+)',
    primary_condition TEXT NOT NULL DEFAULT 'Hypertension & Mild Type-2 Diabetes',
    allergies TEXT NOT NULL DEFAULT '["Penicillin","Sulfa Antibiotics"]',
    doctor_name TEXT NOT NULL DEFAULT 'Dr. Anita Roy, MD',
    doctor_phone TEXT NOT NULL DEFAULT '+91 98765 43210',
    hospital_name TEXT NOT NULL DEFAULT 'Apollo City Multispecialty Hospital',
    linked_patient_id TEXT DEFAULT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS medicines (
    id TEXT PRIMARY KEY,
    patient_id TEXT NOT NULL,
    name TEXT NOT NULL,
    dosage TEXT NOT NULL,
    category TEXT NOT NULL,
    timing TEXT NOT NULL,
    exact_time TEXT NOT NULL,
    instructions TEXT NOT NULL,
    with_food TEXT NOT NULL DEFAULT 'after',
    pill_color TEXT NOT NULL DEFAULT 'bg-teal-500',
    pill_shape TEXT NOT NULL DEFAULT 'round',
    remaining_stock INTEGER NOT NULL DEFAULT 30,
    total_stock INTEGER NOT NULL DEFAULT 30,
    status TEXT NOT NULL DEFAULT 'Pending',
    taken_today INTEGER NOT NULL DEFAULT 0,
    taken_at TEXT,
    missed_at TEXT,
    prescribed_by TEXT NOT NULL DEFAULT 'Dr. Anita Roy',
    purpose_summary TEXT DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS medicine_history (
    id TEXT PRIMARY KEY,
    patient_id TEXT NOT NULL,
    medicine_id TEXT NOT NULL,
    medicine_name TEXT NOT NULL,
    dosage TEXT NOT NULL,
    scheduled_time TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('Taken', 'Missed')),
    recorded_at TEXT NOT NULL,
    time_string TEXT NOT NULL,
    notes TEXT DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS caregiver_alerts (
    id TEXT PRIMARY KEY,
    patient_id TEXT NOT NULL,
    patient_name TEXT NOT NULL,
    medicine_name TEXT NOT NULL,
    scheduled_time TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    message TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    severity TEXT NOT NULL DEFAULT 'urgent',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS vitals (
    id TEXT PRIMARY KEY,
    patient_id TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    systolic_bp INTEGER NOT NULL,
    diastolic_bp INTEGER NOT NULL,
    heart_rate INTEGER NOT NULL,
    blood_sugar INTEGER,
    sugar_type TEXT DEFAULT 'Fasting',
    water_glasses INTEGER NOT NULL DEFAULT 4,
    mood TEXT NOT NULL DEFAULT 'good',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS caregiver_nudges (
    id TEXT PRIMARY KEY,
    patient_id TEXT NOT NULL,
    caregiver_id TEXT NOT NULL,
    caregiver_name TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS missed_medicine_notifications (
    id TEXT PRIMARY KEY,
    caregiver_id TEXT NOT NULL,
    patient_id TEXT NOT NULL,
    patient_name TEXT NOT NULL,
    patient_age INTEGER NOT NULL DEFAULT 70,
    patient_gender TEXT NOT NULL DEFAULT 'Male',
    patient_blood_group TEXT NOT NULL DEFAULT 'B Positive (B+)',
    patient_condition TEXT NOT NULL DEFAULT '',
    patient_allergies TEXT NOT NULL DEFAULT '[]',
    medicine_id TEXT NOT NULL,
    medicine_name TEXT NOT NULL,
    dosage TEXT NOT NULL,
    scheduled_time TEXT NOT NULL,
    missed_date TEXT NOT NULL,
    missed_time TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'MISSED',
    message TEXT NOT NULL,
    notification_timestamp TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    read_at TEXT DEFAULT NULL,
    dose_key TEXT UNIQUE NOT NULL
  );
`);

export interface DbUserRow {
  id: string;
  full_name: string;
  email: string;
  mobile: string;
  age: number;
  gender: string;
  role: 'Patient' | 'Caregiver';
  password_hash: string;
  relationship: string;
  address: string;
  profile_picture: string;
  blood_group: string;
  primary_condition: string;
  allergies: string;
  doctor_name: string;
  doctor_phone: string;
  hospital_name: string;
  linked_patient_id: string | null;
  created_at: string;
  updated_at: string;
}

export function sanitizeUser(row: DbUserRow) {
  let parsedAllergies: string[] = [];
  try {
    parsedAllergies = JSON.parse(row.allergies || '[]');
  } catch {
    parsedAllergies = [];
  }

  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    mobile: row.mobile,
    age: row.age,
    gender: row.gender,
    role: row.role,
    relationship: row.relationship,
    address: row.address,
    profilePicture: row.profile_picture,
    bloodGroup: row.blood_group,
    primaryCondition: row.primary_condition,
    allergies: parsedAllergies,
    doctorName: row.doctor_name,
    doctorPhone: row.doctor_phone,
    hospitalName: row.hospital_name,
    linkedPatientId: row.linked_patient_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Seeds starter medicines and vitals for a patient if they have none yet.
 */
export function seedPatientClinicalData(patientId: string): void {
  const existingCount = db
    .prepare('SELECT COUNT(*) as cnt FROM medicines WHERE patient_id = ?')
    .get(patientId) as { cnt: number };

  if (existingCount.cnt > 0) return;

  const now = new Date().toISOString();

  const starterMedicines = [
    {
      id: `med-1-${patientId}`,
      name: 'Amlodipine Besylate',
      dosage: '5 mg (1 Tablet)',
      category: 'Blood Pressure',
      timing: 'Morning',
      exactTime: '08:00 AM',
      instructions: 'Take with a glass of warm water after breakfast',
      withFood: 'after',
      pillColor: 'bg-emerald-500',
      pillShape: 'round',
      remainingStock: 18,
      totalStock: 30,
      status: 'Taken',
      takenToday: 1,
      takenAt: '08:14 AM',
      prescribedBy: 'Dr. Anita Roy',
      purposeSummary: 'Relaxes blood vessels to keep morning blood pressure smooth and steady.',
    },
    {
      id: `med-2-${patientId}`,
      name: 'Metformin Hydrochloride',
      dosage: '500 mg (1 Tablet)',
      category: 'Blood Sugar',
      timing: 'Morning',
      exactTime: '08:30 AM',
      instructions: 'Take halfway through breakfast with plenty of water',
      withFood: 'with',
      pillColor: 'bg-sky-500',
      pillShape: 'oval',
      remainingStock: 5,
      totalStock: 30,
      status: 'Taken',
      takenToday: 1,
      takenAt: '08:35 AM',
      prescribedBy: 'Dr. Anita Roy',
      purposeSummary: 'Controls morning glucose levels and aids insulin sensitivity.',
    },
    {
      id: `med-3-${patientId}`,
      name: 'Multivitamin & Calcium D3',
      dosage: '1 Softgel',
      category: 'Bone & Joints',
      timing: 'Afternoon',
      exactTime: '01:30 PM',
      instructions: 'Take 20 minutes after afternoon lunch',
      withFood: 'after',
      pillColor: 'bg-amber-500',
      pillShape: 'capsule',
      remainingStock: 22,
      totalStock: 30,
      status: 'Pending',
      takenToday: 0,
      takenAt: null,
      prescribedBy: 'Dr. Anita Roy',
      purposeSummary: 'Strengthens knee joints and replenishes essential vitamins.',
    },
    {
      id: `med-4-${patientId}`,
      name: 'Atorvastatin',
      dosage: '10 mg (1 Tablet)',
      category: 'Cholesterol & Heart',
      timing: 'Bedtime',
      exactTime: '09:30 PM',
      instructions: 'Take just before going to sleep at night',
      withFood: 'after',
      pillColor: 'bg-rose-500',
      pillShape: 'round',
      remainingStock: 14,
      totalStock: 30,
      status: 'Pending',
      takenToday: 0,
      takenAt: null,
      prescribedBy: 'Dr. Anita Roy',
      purposeSummary: 'Keeps heart arteries clear and regulates nighttime lipid balance.',
    },
  ];

  const insertMed = db.prepare(`
    INSERT INTO medicines (
      id, patient_id, name, dosage, category, timing, exact_time, instructions,
      with_food, pill_color, pill_shape, remaining_stock, total_stock, status,
      taken_today, taken_at, prescribed_by, purpose_summary, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const m of starterMedicines) {
    insertMed.run(
      m.id,
      patientId,
      m.name,
      m.dosage,
      m.category,
      m.timing,
      m.exactTime,
      m.instructions,
      m.withFood,
      m.pillColor,
      m.pillShape,
      m.remainingStock,
      m.totalStock,
      m.status,
      m.takenToday,
      m.takenAt,
      m.prescribedBy,
      m.purposeSummary,
      now
    );
  }

  const insertHist = db.prepare(`
    INSERT INTO medicine_history (
      id, patient_id, medicine_id, medicine_name, dosage, scheduled_time, status, recorded_at, time_string, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertHist.run(
    `hist-1-${patientId}`,
    patientId,
    `med-1-${patientId}`,
    'Amlodipine Besylate',
    '5 mg (1 Tablet)',
    '08:00 AM',
    'Taken',
    now,
    '08:14 AM, Today',
    'Taken on schedule with warm water'
  );
  insertHist.run(
    `hist-2-${patientId}`,
    patientId,
    `med-2-${patientId}`,
    'Metformin Hydrochloride',
    '500 mg (1 Tablet)',
    '08:30 AM',
    'Taken',
    now,
    '08:35 AM, Today',
    'Taken halfway through breakfast'
  );

  const insertVital = db.prepare(`
    INSERT INTO vitals (
      id, patient_id, date, time, systolic_bp, diastolic_bp, heart_rate, blood_sugar, sugar_type, water_glasses, mood, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const todayStr = now.split('T')[0];
  insertVital.run(
    `vit-1-${patientId}`,
    patientId,
    todayStr,
    '08:10 AM',
    124,
    82,
    72,
    112,
    'Fasting',
    4,
    'good',
    'Feeling energetic after morning walk',
    now
  );
}

// Seed default patient clinical data on boot so caregiver accounts always have a linked baseline patient if no patient has registered yet
seedPatientClinicalData('patient-default');
