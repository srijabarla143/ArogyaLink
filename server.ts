import express, { Request, Response } from 'express';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Type } from '@google/genai';
import { db, DbUserRow, sanitizeUser, seedPatientClinicalData } from './server/db.js';
import {
  AuthenticatedRequest,
  clearSessionCookie,
  hashPassword,
  isValidEmail,
  isValidMobile,
  isValidProfilePicture,
  normalizeMobile,
  parseCookies,
  requireAuth,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './server/auth.js';

dotenv.config();

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ==========================================
// REAL-TIME WEBSOCKET REGISTRY & HELPERS
// ==========================================
const wsClientsByUserId = new Map<string, Set<WebSocket>>();

function pushRealtimeEvent(userId: string, payload: Record<string, any>): void {
  const clients = wsClientsByUserId.get(userId);
  if (!clients || clients.size === 0) return;
  const serialized = JSON.stringify(payload);
  for (const ws of clients) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(serialized);
      } catch {
        // Ignore broken socket send errors
      }
    }
  }
}

function formatNotificationRow(row: any) {
  let allergies: string[] = [];
  try {
    allergies = JSON.parse(row.patient_allergies || '[]');
  } catch {
    allergies = [];
  }

  const dt = new Date(row.notification_timestamp);
  const formattedDateTime = Number.isNaN(dt.getTime())
    ? row.notification_timestamp
    : dt.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });

  return {
    id: row.id,
    caregiverId: row.caregiver_id,
    patientId: row.patient_id,
    patientName: row.patient_name,
    patientProfile: {
      age: Number(row.patient_age) || 70,
      gender: row.patient_gender || 'Male',
      bloodGroup: row.patient_blood_group || 'B Positive (B+)',
      primaryCondition: row.patient_condition || 'General Health Monitoring',
      allergies,
    },
    medicineId: row.medicine_id,
    medicineName: row.medicine_name,
    dosage: row.dosage,
    scheduledTime: row.scheduled_time,
    missedDate: row.missed_date,
    missedTime: row.missed_time,
    status: (row.status || 'MISSED') as 'MISSED',
    notificationDateTime: formattedDateTime,
    createdAt: row.notification_timestamp,
    timestamp: `${row.missed_time}, ${row.missed_date}`,
    message: row.message,
    read: Boolean(row.is_read),
    readAt: row.read_at || null,
    severity: 'urgent' as const,
  };
}

function findLinkedCaregiversForPatient(patientId: string): DbUserRow[] {
  let caregivers = db
    .prepare("SELECT * FROM users WHERE role = 'Caregiver' AND linked_patient_id = ? ORDER BY created_at ASC")
    .all(patientId) as unknown as DbUserRow[];

  if (caregivers.length === 0) {
    caregivers = db
      .prepare(
        "SELECT * FROM users WHERE role = 'Caregiver' AND (linked_patient_id = 'patient-default' OR linked_patient_id IS NULL) ORDER BY created_at ASC"
      )
      .all() as unknown as DbUserRow[];

    if (caregivers.length > 0 && patientId !== 'patient-default') {
      db.prepare(
        "UPDATE users SET linked_patient_id = ? WHERE role = 'Caregiver' AND (linked_patient_id = 'patient-default' OR linked_patient_id IS NULL)"
      ).run(patientId);
    }
  }

  return caregivers;
}

function recordMissedMedicineAndNotify(params: {
  actingUser: DbUserRow;
  medicineId?: string;
  medicineName?: string;
  dosage?: string;
  scheduledTime?: string;
  missedDate?: string;
  missedTime?: string;
}) {
  const { patientId, patientName, patientRecord } = resolvePatientContext(params.actingUser);
  const now = new Date();
  const nowIso = now.toISOString();
  const missedDate = (params.missedDate || nowIso.split('T')[0]).trim();
  const missedTime = (
    params.missedTime ||
    now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })
  ).trim();

  let med: any = null;
  if (params.medicineId) {
    med = db
      .prepare('SELECT * FROM medicines WHERE id = ? AND patient_id = ?')
      .get(params.medicineId, patientId);
  }

  const effectiveMedId = med?.id || params.medicineId || `med-${crypto.randomUUID()}`;
  const effectiveMedName = (med?.name || params.medicineName || 'Scheduled Medicine').trim();
  const effectiveDosage = (med?.dosage || params.dosage || '1 Dose').trim();
  const effectiveScheduledTime = (med?.exact_time || params.scheduledTime || missedTime).trim();

  if (med) {
    db.prepare('UPDATE medicines SET status = ?, taken_today = 0, missed_at = ? WHERE id = ?').run(
      'Missed',
      missedTime,
      med.id
    );
  }

  // Deduplicate medicine history entry for this dose today
  const existingHist = db
    .prepare(
      "SELECT * FROM medicine_history WHERE patient_id = ? AND medicine_id = ? AND status = 'Missed' AND scheduled_time = ? AND substr(recorded_at, 1, 10) = ? LIMIT 1"
    )
    .get(patientId, effectiveMedId, effectiveScheduledTime, missedDate) as any;

  let historyEntry: any;
  if (existingHist) {
    historyEntry = {
      id: existingHist.id,
      medicineId: existingHist.medicine_id,
      medicineName: existingHist.medicine_name,
      dosage: existingHist.dosage,
      scheduledTime: existingHist.scheduled_time,
      status: 'Missed',
      recordedAt: existingHist.recorded_at,
      timeString: existingHist.time_string,
      notes: existingHist.notes,
    };
  } else {
    const histId = `hist-${crypto.randomUUID()}`;
    db.prepare(`
      INSERT INTO medicine_history (
        id, patient_id, medicine_id, medicine_name, dosage, scheduled_time, status, recorded_at, time_string, notes
      ) VALUES (?, ?, ?, ?, ?, ?, 'Missed', ?, ?, ?)
    `).run(
      histId,
      patientId,
      effectiveMedId,
      effectiveMedName,
      effectiveDosage,
      effectiveScheduledTime,
      nowIso,
      `${missedTime}, Today`,
      'Missed dose - Registered caregiver notified'
    );
    historyEntry = {
      id: histId,
      medicineId: effectiveMedId,
      medicineName: effectiveMedName,
      dosage: effectiveDosage,
      scheduledTime: effectiveScheduledTime,
      status: 'Missed',
      recordedAt: nowIso,
      timeString: `${missedTime}, Today`,
      notes: 'Missed dose - Registered caregiver notified',
    };
  }

  const alertMessage = `⚠️ Medicine Missed Alert! ${patientName} has missed the scheduled dose of ${effectiveMedName} (${effectiveDosage}) at ${effectiveScheduledTime}. Please check with the patient.`;

  const linkedCaregivers = findLinkedCaregiversForPatient(patientId);
  const createdNotifications: any[] = [];
  const allDoseNotifications: any[] = [];

  for (const cg of linkedCaregivers) {
    const doseKey = `${cg.id}::${patientId}::${effectiveMedId}::${missedDate}::${effectiveScheduledTime}`;
    const existing = db
      .prepare('SELECT * FROM missed_medicine_notifications WHERE dose_key = ? LIMIT 1')
      .get(doseKey) as any;

    if (existing) {
      allDoseNotifications.push(formatNotificationRow(existing));
      continue;
    }

    const notifId = `notif-${crypto.randomUUID()}`;
    db.prepare(`
      INSERT INTO missed_medicine_notifications (
        id, caregiver_id, patient_id, patient_name, patient_age, patient_gender,
        patient_blood_group, patient_condition, patient_allergies,
        medicine_id, medicine_name, dosage, scheduled_time, missed_date, missed_time,
        status, message, notification_timestamp, is_read, read_at, dose_key
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MISSED', ?, ?, 0, NULL, ?)
    `).run(
      notifId,
      cg.id,
      patientId,
      patientName,
      Number(patientRecord.age) || 70,
      patientRecord.gender || 'Male',
      patientRecord.bloodGroup || 'B Positive (B+)',
      patientRecord.primaryCondition || 'General Health Monitoring',
      JSON.stringify(patientRecord.allergies || []),
      effectiveMedId,
      effectiveMedName,
      effectiveDosage,
      effectiveScheduledTime,
      missedDate,
      missedTime,
      alertMessage,
      nowIso,
      doseKey
    );

    const inserted = db
      .prepare('SELECT * FROM missed_medicine_notifications WHERE id = ?')
      .get(notifId);
    const formatted = formatNotificationRow(inserted);
    createdNotifications.push(formatted);
    allDoseNotifications.push(formatted);

    pushRealtimeEvent(cg.id, {
      type: 'notification:missed_medicine',
      notification: formatted,
    });
  }

  // Also ensure a patient-scoped mirror exists for patient view if no caregivers are linked yet
  const fallbackAlert = allDoseNotifications[0] || {
    id: `alert-${crypto.randomUUID()}`,
    patientId,
    patientName,
    patientProfile: {
      age: Number(patientRecord.age) || 70,
      gender: patientRecord.gender || 'Male',
      bloodGroup: patientRecord.bloodGroup || 'B Positive (B+)',
      primaryCondition: patientRecord.primaryCondition || 'General Health Monitoring',
      allergies: patientRecord.allergies || [],
    },
    medicineId: effectiveMedId,
    medicineName: effectiveMedName,
    dosage: effectiveDosage,
    scheduledTime: effectiveScheduledTime,
    missedDate,
    missedTime,
    status: 'MISSED' as const,
    notificationDateTime: now.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }),
    createdAt: nowIso,
    timestamp: `${missedTime}, ${missedDate}`,
    message: alertMessage,
    read: false,
    readAt: null,
    severity: 'urgent' as const,
  };

  return {
    patientId,
    patientName,
    missedDate,
    missedTime,
    historyEntry,
    createdNotifications,
    allDoseNotifications,
    primaryNotification: fallbackAlert,
  };
}

// Helper to resolve effective patient ID for either Patient or Caregiver
function resolvePatientContext(user: DbUserRow): {
  patientId: string;
  patientName: string;
  patientRecord: any;
} {
  if (user.role === 'Patient') {
    const p = sanitizeUser(user);
    return {
      patientId: user.id,
      patientName: user.full_name,
      patientRecord: {
        name: p.fullName,
        age: p.age,
        gender: p.gender,
        bloodGroup: p.bloodGroup || 'B Positive (B+)',
        primaryCondition: p.primaryCondition || 'Hypertension & Mild Type-2 Diabetes',
        allergies: p.allergies.length > 0 ? p.allergies : ['Penicillin', 'Sulfa Antibiotics'],
        doctorName: p.doctorName || 'Dr. Anita Roy, MD',
        doctorPhone: p.doctorPhone || '+91 98765 43210',
        hospitalName: p.hospitalName || 'Apollo City Multispecialty Hospital',
        homeAddress: p.address || 'Apt 402, Shanti Vihar, Green Glen Park, New Delhi',
      },
    };
  }

  // Caregiver: look up linked patient in users table
  let linkedPatient: DbUserRow | undefined;
  if (user.linked_patient_id && user.linked_patient_id !== 'patient-default') {
    linkedPatient = db
      .prepare("SELECT * FROM users WHERE id = ? AND role = 'Patient'")
      .get(user.linked_patient_id) as DbUserRow | undefined;
  }

  if (!linkedPatient) {
    linkedPatient = db
      .prepare("SELECT * FROM users WHERE role = 'Patient' ORDER BY created_at DESC LIMIT 1")
      .get() as DbUserRow | undefined;
  }

  if (linkedPatient) {
    const p = sanitizeUser(linkedPatient);
    return {
      patientId: linkedPatient.id,
      patientName: linkedPatient.full_name,
      patientRecord: {
        name: p.fullName,
        age: p.age,
        gender: p.gender,
        bloodGroup: p.bloodGroup || 'B Positive (B+)',
        primaryCondition: p.primaryCondition || 'Hypertension & Mild Type-2 Diabetes',
        allergies: p.allergies.length > 0 ? p.allergies : ['Penicillin', 'Sulfa Antibiotics'],
        doctorName: p.doctorName || 'Dr. Anita Roy, MD',
        doctorPhone: p.doctorPhone || '+91 98765 43210',
        hospitalName: p.hospitalName || 'Apollo City Multispecialty Hospital',
        homeAddress: p.address || 'Apt 402, Shanti Vihar, Green Glen Park, New Delhi',
      },
    };
  }

  return {
    patientId: 'patient-default',
    patientName: 'Devraj Sharma',
    patientRecord: {
      name: 'Devraj Sharma',
      age: 73,
      gender: 'Male',
      bloodGroup: 'B Positive (B+)',
      primaryCondition: 'Hypertension & Mild Type-2 Diabetes',
      allergies: ['Penicillin', 'Sulfa Antibiotics'],
      doctorName: 'Dr. Anita Roy, MD',
      doctorPhone: '+91 98765 43210',
      hospitalName: 'Apollo City Multispecialty Hospital',
      homeAddress: 'Apt 402, Shanti Vihar, Green Glen Park, New Delhi',
    },
  };
}

// ==========================================
// AUTHENTICATION API ROUTES
// ==========================================

app.post('/api/auth/register', (req: Request, res: Response) => {
  try {
    const {
      fullName,
      email,
      mobile,
      age,
      gender,
      password,
      confirmPassword,
      role,
      relationship,
      address,
    } = req.body || {};

    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    }
    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!mobile || typeof mobile !== 'string' || !isValidMobile(mobile)) {
      return res.status(400).json({ error: 'Please enter a valid 10 to 15 digit mobile number.' });
    }
    const parsedAge = Number(age);
    if (!Number.isInteger(parsedAge) || parsedAge < 1 || parsedAge > 120) {
      return res.status(400).json({ error: 'Please enter a valid age between 1 and 120.' });
    }
    if (!gender || typeof gender !== 'string' || gender.trim() === '') {
      return res.status(400).json({ error: 'Please select a gender.' });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }
    if (role !== 'Patient' && role !== 'Caregiver') {
      return res.status(400).json({ error: 'Role must be either Patient or Caregiver.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = normalizeMobile(mobile);

    const existingEmail = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(cleanEmail);
    if (existingEmail) {
      return res.status(409).json({ error: 'An account with this email address already exists.' });
    }

    const existingMobile = db.prepare('SELECT id FROM users WHERE mobile = ?').get(cleanMobile);
    if (existingMobile) {
      return res.status(409).json({ error: 'An account with this mobile number already exists.' });
    }

    const userId = `usr-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    let linkedPatientId: string | null = null;
    if (role === 'Caregiver') {
      const latestPatient = db
        .prepare("SELECT id FROM users WHERE role = 'Patient' ORDER BY created_at DESC LIMIT 1")
        .get() as { id: string } | undefined;
      linkedPatientId = latestPatient ? latestPatient.id : 'patient-default';
    }

    db.prepare(`
      INSERT INTO users (
        id, full_name, email, mobile, age, gender, role, password_hash,
        relationship, address, profile_picture, linked_patient_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      userId,
      fullName.trim(),
      cleanEmail,
      cleanMobile,
      parsedAge,
      gender.trim(),
      role,
      passwordHash,
      role === 'Caregiver' ? (typeof relationship === 'string' && relationship.trim() ? relationship.trim() : 'Family Caregiver') : '',
      typeof address === 'string' ? address.trim() : '',
      '',
      linkedPatientId,
      now,
      now
    );

    if (role === 'Patient') {
      seedPatientClinicalData(userId);
      // Link any caregivers currently attached to patient-default to this patient
      db.prepare("UPDATE users SET linked_patient_id = ? WHERE role = 'Caregiver' AND linked_patient_id = 'patient-default'").run(
        userId
      );
    }

    const createdUser = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow;
    const token = signSessionToken(createdUser.id, createdUser.role, 7 * 24 * 3600);
    setSessionCookie(req, res, token, true);

    return res.status(201).json({
      message: 'Account registered successfully.',
      token,
      user: sanitizeUser(createdUser),
    });
  } catch (error: any) {
    console.error('Error in /api/auth/register:', error);
    return res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  try {
    const { identifier, password, rememberMe = false } = req.body || {};

    if (!identifier || typeof identifier !== 'string' || identifier.trim() === '') {
      return res.status(400).json({ error: 'Please enter your email address or mobile number.' });
    }
    if (!password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Please enter your password.' });
    }

    const trimmed = identifier.trim();
    const cleanEmail = trimmed.toLowerCase();
    const cleanMobile = normalizeMobile(trimmed);

    const user = db
      .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR mobile = ? LIMIT 1')
      .get(cleanEmail, cleanMobile) as DbUserRow | undefined;

    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({
        error: 'Invalid email/mobile number or password. Please try again.',
      });
    }

    const ttlSeconds = rememberMe ? 30 * 24 * 3600 : 24 * 3600;
    const token = signSessionToken(user.id, user.role, ttlSeconds);
    setSessionCookie(req, res, token, Boolean(rememberMe));

    return res.json({
      message: 'Login successful.',
      token,
      user: sanitizeUser(user),
    });
  } catch (error: any) {
    console.error('Error in /api/auth/login:', error);
    return res.status(500).json({ error: 'Login failed due to a server error.' });
  }
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  clearSessionCookie(req, res);
  return res.json({ message: 'Logged out successfully.' });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  return res.json({
    user: sanitizeUser(req.user!),
  });
});

app.post('/api/auth/forgot-password', (req: Request, res: Response) => {
  try {
    const { identifier } = req.body || {};
    if (!identifier || typeof identifier !== 'string' || identifier.trim() === '') {
      return res.status(400).json({ error: 'Please enter your registered email address or mobile number.' });
    }

    const trimmed = identifier.trim();
    const user = db
      .prepare('SELECT id, email, mobile FROM users WHERE LOWER(email) = ? OR mobile = ? LIMIT 1')
      .get(trimmed.toLowerCase(), normalizeMobile(trimmed)) as { id: string; email: string; mobile: string } | undefined;

    if (!user) {
      return res.status(404).json({ error: 'No account found matching that email address or mobile number.' });
    }

    return res.json({
      message: 'Account verified. Confirm both your registered email address and mobile number to set a new password.',
      verified: true,
    });
  } catch (error: any) {
    console.error('Error in /api/auth/forgot-password:', error);
    return res.status(500).json({ error: 'Could not process password reset request.' });
  }
});

app.post('/api/auth/reset-password', (req: Request, res: Response) => {
  try {
    const { email, mobile, newPassword, confirmPassword } = req.body || {};

    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter your registered email address.' });
    }
    if (!mobile || typeof mobile !== 'string' || !isValidMobile(mobile)) {
      return res.status(400).json({ error: 'Please enter your registered mobile number.' });
    }
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New passwords do not match.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = normalizeMobile(mobile);

    const user = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ? AND mobile = ? LIMIT 1')
      .get(cleanEmail, cleanMobile) as { id: string } | undefined;

    if (!user) {
      return res.status(400).json({
        error: 'The email address and mobile number do not match any registered account.',
      });
    }

    const newHash = hashPassword(newPassword);
    const now = new Date().toISOString();
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(newHash, now, user.id);

    return res.json({
      message: 'Password updated successfully. Please log in with your new password.',
    });
  } catch (error: any) {
    console.error('Error in /api/auth/reset-password:', error);
    return res.status(500).json({ error: 'Failed to reset password.' });
  }
});

// ==========================================
// CAREGIVER PROFILE API ROUTES
// ==========================================

app.get('/api/caregiver/profile/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const caregiver = db
      .prepare("SELECT * FROM users WHERE id = ? AND role = 'Caregiver' LIMIT 1")
      .get(id) as DbUserRow | undefined;

    if (!caregiver) {
      return res.status(404).json({ error: 'Caregiver profile not found.' });
    }

    // Only allow the caregiver themselves or a linked patient to view
    if (req.user!.id !== caregiver.id && req.user!.role !== 'Patient') {
      return res.status(403).json({ error: 'Access denied.' });
    }

    return res.json({ caregiver: sanitizeUser(caregiver) });
  } catch (error: any) {
    console.error('Error in GET /api/caregiver/profile/:id:', error);
    return res.status(500).json({ error: 'Failed to load caregiver profile.' });
  }
});

app.put('/api/caregiver/profile/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;

    // Authorization: only the authenticated caregiver can update their own profile
    if (req.user!.role !== 'Caregiver' || req.user!.id !== id) {
      return res.status(403).json({
        error: 'Forbidden: Only the authenticated caregiver can update their own profile.',
      });
    }

    const { fullName, mobile, email, age, gender, relationship, address, profilePicture } = req.body || {};

    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      return res.status(400).json({ error: 'Full Name must be at least 2 characters.' });
    }
    if (!mobile || typeof mobile !== 'string' || !isValidMobile(mobile)) {
      return res.status(400).json({ error: 'Please enter a valid 10 to 15 digit mobile number.' });
    }
    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const parsedAge = Number(age);
    if (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 120) {
      return res.status(400).json({ error: 'Caregiver age must be a whole number between 18 and 120.' });
    }
    if (!gender || typeof gender !== 'string' || gender.trim() === '') {
      return res.status(400).json({ error: 'Please select a gender.' });
    }
    if (!relationship || typeof relationship !== 'string' || relationship.trim().length < 2) {
      return res.status(400).json({ error: 'Please specify your relationship with the patient.' });
    }
    if (!address || typeof address !== 'string' || address.trim().length < 3) {
      return res.status(400).json({ error: 'Please enter a valid address.' });
    }
    if (!isValidProfilePicture(profilePicture)) {
      return res.status(400).json({ error: 'Invalid profile picture format. Please upload a PNG, JPG, WEBP, or GIF under 2MB.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = normalizeMobile(mobile);

    const dupEmail = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?')
      .get(cleanEmail, id);
    if (dupEmail) {
      return res.status(409).json({ error: 'Another account is already using this email address.' });
    }

    const dupMobile = db
      .prepare('SELECT id FROM users WHERE mobile = ? AND id != ?')
      .get(cleanMobile, id);
    if (dupMobile) {
      return res.status(409).json({ error: 'Another account is already using this mobile number.' });
    }

    const now = new Date().toISOString();
    const cleanPicture = typeof profilePicture === 'string' ? profilePicture.trim() : '';

    db.prepare(`
      UPDATE users
      SET full_name = ?, mobile = ?, email = ?, age = ?, gender = ?,
          relationship = ?, address = ?, profile_picture = ?, updated_at = ?
      WHERE id = ? AND role = 'Caregiver'
    `).run(
      fullName.trim(),
      cleanMobile,
      cleanEmail,
      parsedAge,
      gender.trim(),
      relationship.trim(),
      address.trim(),
      cleanPicture,
      now,
      id
    );

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUserRow;

    return res.json({
      message: 'Profile updated successfully.',
      caregiver: sanitizeUser(updated),
    });
  } catch (error: any) {
    console.error('Error in PUT /api/caregiver/profile/:id:', error);
    return res.status(500).json({ error: 'Failed to update caregiver profile.' });
  }
});

// ==========================================
// SHARED PATIENT-CAREGIVER CLINICAL DATA ROUTES
// ==========================================

app.get('/api/dashboard/state', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { patientId, patientRecord } = resolvePatientContext(req.user!);
    seedPatientClinicalData(patientId);

    const medRows = db
      .prepare('SELECT * FROM medicines WHERE patient_id = ? ORDER BY created_at DESC')
      .all(patientId) as any[];

    const medicines = medRows.map((m) => ({
      id: m.id,
      name: m.name,
      dosage: m.dosage,
      category: m.category,
      timing: m.timing,
      exactTime: m.exact_time,
      instructions: m.instructions,
      withFood: m.with_food,
      pillColor: m.pill_color,
      pillShape: m.pill_shape,
      remainingStock: m.remaining_stock,
      totalStock: m.total_stock,
      status: m.status,
      takenToday: Boolean(m.taken_today),
      takenAt: m.taken_at || undefined,
      missedAt: m.missed_at || undefined,
      prescribedBy: m.prescribed_by,
      purposeSummary: m.purpose_summary || undefined,
    }));

    const historyRows = db
      .prepare('SELECT * FROM medicine_history WHERE patient_id = ? ORDER BY recorded_at DESC LIMIT 50')
      .all(patientId) as any[];

    const medicineHistory = historyRows.map((h) => ({
      id: h.id,
      medicineId: h.medicine_id,
      medicineName: h.medicine_name,
      dosage: h.dosage,
      scheduledTime: h.scheduled_time,
      status: h.status,
      recordedAt: h.recorded_at,
      timeString: h.time_string,
      notes: h.notes || undefined,
    }));

    let caregiverAlerts: any[] = [];
    if (req.user!.role === 'Caregiver') {
      const notifRows = db
        .prepare(
          'SELECT * FROM missed_medicine_notifications WHERE caregiver_id = ? ORDER BY notification_timestamp DESC LIMIT 100'
        )
        .all(req.user!.id) as any[];
      caregiverAlerts = notifRows.map(formatNotificationRow);
    } else {
      const notifRows = db
        .prepare(
          `SELECT * FROM missed_medicine_notifications
           WHERE patient_id = ?
           GROUP BY medicine_id, missed_date, scheduled_time
           ORDER BY notification_timestamp DESC LIMIT 50`
        )
        .all(patientId) as any[];
      caregiverAlerts = notifRows.map(formatNotificationRow);
    }

    const vitalRows = db
      .prepare('SELECT * FROM vitals WHERE patient_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(patientId) as any[];

    const vitals = vitalRows.map((v) => ({
      id: v.id,
      date: v.date,
      time: v.time,
      systolicBP: v.systolic_bp,
      diastolicBP: v.diastolic_bp,
      heartRate: v.heart_rate,
      bloodSugar: v.blood_sugar || undefined,
      sugarType: v.sugar_type || undefined,
      waterGlasses: v.water_glasses,
      mood: v.mood,
      notes: v.notes || undefined,
    }));

    const caregiverRows = db
      .prepare("SELECT * FROM users WHERE role = 'Caregiver' ORDER BY created_at ASC")
      .all() as unknown as DbUserRow[];

    const avatarColors = ['bg-indigo-600', 'bg-blue-600', 'bg-purple-600', 'bg-teal-600'];
    const caregivers = caregiverRows.map((c, idx) => ({
      id: c.id,
      name: c.full_name,
      relation: c.relationship || 'Family Caregiver',
      phone: c.mobile,
      isPrimary: idx === 0,
      email: c.email,
      avatarColor: avatarColors[idx % avatarColors.length],
      profilePicture: c.profile_picture || undefined,
    }));

    const nudges = db
      .prepare('SELECT * FROM caregiver_nudges WHERE patient_id = ? ORDER BY created_at DESC LIMIT 10')
      .all(patientId);

    return res.json({
      patientId,
      patientProfile: patientRecord,
      medicines,
      medicineHistory,
      caregiverAlerts,
      vitals,
      caregivers,
      nudges,
    });
  } catch (error: any) {
    console.error('Error in GET /api/dashboard/state:', error);
    return res.status(500).json({ error: 'Failed to load dashboard data.' });
  }
});

app.post('/api/medicines', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { patientId } = resolvePatientContext(req.user!);
    const {
      name,
      dosage,
      category,
      timing,
      exactTime,
      instructions,
      withFood = 'after',
      pillColor = 'bg-teal-500',
      pillShape = 'round',
      remainingStock = 30,
      totalStock = 30,
      prescribedBy = 'Dr. Anita Roy',
      purposeSummary = '',
    } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Medicine name is required.' });
    }
    if (!exactTime || typeof exactTime !== 'string' || !exactTime.trim()) {
      return res.status(400).json({ error: 'Scheduled time is required.' });
    }

    const id = `med-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO medicines (
        id, patient_id, name, dosage, category, timing, exact_time, instructions,
        with_food, pill_color, pill_shape, remaining_stock, total_stock, status,
        taken_today, prescribed_by, purpose_summary, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 0, ?, ?, ?)
    `).run(
      id,
      patientId,
      name.trim(),
      (dosage || '1 Tablet').trim(),
      (category || 'General Health').trim(),
      (timing || 'Morning').trim(),
      exactTime.trim(),
      (instructions || 'Take with warm water').trim(),
      withFood,
      pillColor,
      pillShape,
      Number(remainingStock) || 30,
      Number(totalStock) || 30,
      (prescribedBy || 'Dr. Anita Roy').trim(),
      (purposeSummary || '').trim(),
      now
    );

    return res.status(201).json({
      medicine: {
        id,
        name: name.trim(),
        dosage: (dosage || '1 Tablet').trim(),
        category: (category || 'General Health').trim(),
        timing: (timing || 'Morning').trim(),
        exactTime: exactTime.trim(),
        instructions: (instructions || 'Take with warm water').trim(),
        withFood,
        pillColor,
        pillShape,
        remainingStock: Number(remainingStock) || 30,
        totalStock: Number(totalStock) || 30,
        status: 'Pending',
        takenToday: false,
        prescribedBy: (prescribedBy || 'Dr. Anita Roy').trim(),
        purposeSummary: (purposeSummary || '').trim(),
      },
    });
  } catch (error: any) {
    console.error('Error in POST /api/medicines:', error);
    return res.status(500).json({ error: 'Failed to add medicine.' });
  }
});

app.post('/api/medicines/:id/status', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};
    const { patientId, patientName } = resolvePatientContext(req.user!);

    if (status !== 'Taken' && status !== 'Missed' && status !== 'Pending') {
      return res.status(400).json({ error: 'Invalid status.' });
    }

    const med = db
      .prepare('SELECT * FROM medicines WHERE id = ? AND patient_id = ?')
      .get(id, patientId) as any;

    if (!med) {
      return res.status(404).json({ error: 'Medicine not found.' });
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const timeFormatted = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

    if (status === 'Pending') {
      db.prepare('UPDATE medicines SET status = ?, taken_today = 0, taken_at = NULL, missed_at = NULL WHERE id = ?').run(
        'Pending',
        id
      );
      return res.json({ status: 'Pending' });
    }

    if (status === 'Taken') {
      const nextStock = Math.max(0, Number(med.remaining_stock) - 1);
      db.prepare(
        'UPDATE medicines SET status = ?, taken_today = 1, taken_at = ?, missed_at = NULL, remaining_stock = ? WHERE id = ?'
      ).run('Taken', timeFormatted, nextStock, id);

      const histId = `hist-${crypto.randomUUID()}`;
      db.prepare(`
        INSERT INTO medicine_history (
          id, patient_id, medicine_id, medicine_name, dosage, scheduled_time, status, recorded_at, time_string, notes
        ) VALUES (?, ?, ?, ?, ?, ?, 'Taken', ?, ?, ?)
      `).run(
        histId,
        patientId,
        id,
        med.name,
        med.dosage,
        med.exact_time,
        nowIso,
        `${timeFormatted}, Today`,
        'Medicine taken successfully on schedule'
      );

      return res.json({
        status: 'Taken',
        takenAt: timeFormatted,
        remainingStock: nextStock,
        historyEntry: {
          id: histId,
          medicineId: id,
          medicineName: med.name,
          dosage: med.dosage,
          scheduledTime: med.exact_time,
          status: 'Taken',
          recordedAt: nowIso,
          timeString: `${timeFormatted}, Today`,
          notes: 'Medicine taken successfully on schedule',
        },
      });
    }

    // Missed
    const result = recordMissedMedicineAndNotify({
      actingUser: req.user!,
      medicineId: id,
    });

    return res.json({
      status: 'Missed',
      missedAt: result.missedTime,
      historyEntry: result.historyEntry,
      alert: result.primaryNotification,
      notificationsCreated: result.createdNotifications.length,
    });
  } catch (error: any) {
    console.error('Error in POST /api/medicines/:id/status:', error);
    return res.status(500).json({ error: 'Failed to update medicine status.' });
  }
});

// ==========================================
// MISSED MEDICINE NOTIFICATION API ROUTES
// ==========================================

app.post('/api/notifications/missed-medicine', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { medicineId, medicineName, dosage, scheduledTime, missedDate, missedTime } = req.body || {};

    if (!medicineId && (!medicineName || !scheduledTime)) {
      return res.status(400).json({
        error: 'Medicine ID or medicine name and scheduled time are required.',
      });
    }

    const result = recordMissedMedicineAndNotify({
      actingUser: req.user!,
      medicineId,
      medicineName,
      dosage,
      scheduledTime,
      missedDate,
      missedTime,
    });

    return res.status(201).json({
      message: 'Missed medicine notification recorded and sent to linked caregiver.',
      notifications: result.allDoseNotifications,
      createdCount: result.createdNotifications.length,
      alert: result.primaryNotification,
    });
  } catch (error: any) {
    console.error('Error in POST /api/notifications/missed-medicine:', error);
    return res.status(500).json({ error: 'Failed to create missed medicine notification.' });
  }
});

app.get('/api/notifications/caregiver/:caregiverId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { caregiverId } = req.params;

    if (req.user!.role !== 'Caregiver' || req.user!.id !== caregiverId) {
      return res.status(403).json({
        error: 'Forbidden: Caregivers can only access notifications intended for them.',
      });
    }

    const rows = db
      .prepare(
        'SELECT * FROM missed_medicine_notifications WHERE caregiver_id = ? ORDER BY notification_timestamp DESC LIMIT 100'
      )
      .all(caregiverId) as any[];

    const notifications = rows.map(formatNotificationRow);
    const unreadCount = notifications.filter((n) => !n.read).length;

    return res.json({
      notifications,
      unreadCount,
    });
  } catch (error: any) {
    console.error('Error in GET /api/notifications/caregiver/:caregiverId:', error);
    return res.status(500).json({ error: 'Failed to load caregiver notifications.' });
  }
});

app.put('/api/notifications/:notificationId/read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { notificationId } = req.params;

    const existing = db
      .prepare('SELECT * FROM missed_medicine_notifications WHERE id = ? LIMIT 1')
      .get(notificationId) as any;

    if (!existing) {
      return res.status(404).json({ error: 'Notification not found.' });
    }

    if (req.user!.role !== 'Caregiver' || existing.caregiver_id !== req.user!.id) {
      return res.status(403).json({
        error: 'Forbidden: You can only mark your own notifications as read.',
      });
    }

    const nowIso = new Date().toISOString();
    db.prepare('UPDATE missed_medicine_notifications SET is_read = 1, read_at = ? WHERE id = ?').run(
      nowIso,
      notificationId
    );

    const updated = db
      .prepare('SELECT * FROM missed_medicine_notifications WHERE id = ?')
      .get(notificationId);
    const formatted = formatNotificationRow(updated);

    pushRealtimeEvent(req.user!.id, {
      type: 'notification:read',
      notificationId,
      readAt: nowIso,
    });

    return res.json({
      message: 'Notification marked as read.',
      notification: formatted,
    });
  } catch (error: any) {
    console.error('Error in PUT /api/notifications/:notificationId/read:', error);
    return res.status(500).json({ error: 'Failed to update notification status.' });
  }
});

app.post('/api/caregiver/link-patient', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (req.user!.role !== 'Caregiver') {
      return res.status(403).json({ error: 'Only caregiver accounts can link to a patient.' });
    }
    const { identifier } = req.body || {};
    if (!identifier || typeof identifier !== 'string' || !identifier.trim()) {
      return res.status(400).json({ error: 'Please enter the patient email address or mobile number.' });
    }

    const cleanEmail = identifier.trim().toLowerCase();
    const cleanMobile = normalizeMobile(identifier);

    const patient = db
      .prepare("SELECT * FROM users WHERE role = 'Patient' AND (LOWER(email) = ? OR mobile = ?) LIMIT 1")
      .get(cleanEmail, cleanMobile) as unknown as DbUserRow | undefined;

    if (!patient) {
      return res.status(404).json({ error: 'No registered patient found matching that email or mobile number.' });
    }

    const nowIso = new Date().toISOString();
    db.prepare('UPDATE users SET linked_patient_id = ?, updated_at = ? WHERE id = ?').run(
      patient.id,
      nowIso,
      req.user!.id
    );

    const updatedCaregiver = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(req.user!.id) as unknown as DbUserRow;

    return res.json({
      message: `Linked to patient ${patient.full_name} successfully.`,
      caregiver: sanitizeUser(updatedCaregiver),
      patientName: patient.full_name,
    });
  } catch (error: any) {
    console.error('Error in POST /api/caregiver/link-patient:', error);
    return res.status(500).json({ error: 'Failed to link patient.' });
  }
});

app.post('/api/vitals', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { patientId } = resolvePatientContext(req.user!);
    const {
      date,
      time,
      systolicBP,
      diastolicBP,
      heartRate,
      bloodSugar,
      sugarType = 'Fasting',
      waterGlasses = 4,
      mood = 'good',
      notes = '',
    } = req.body || {};

    const id = `vit-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO vitals (
        id, patient_id, date, time, systolic_bp, diastolic_bp, heart_rate,
        blood_sugar, sugar_type, water_glasses, mood, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      patientId,
      date || now.split('T')[0],
      time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      Number(systolicBP),
      Number(diastolicBP),
      Number(heartRate),
      bloodSugar ? Number(bloodSugar) : null,
      sugarType,
      Number(waterGlasses) || 0,
      mood,
      notes || '',
      now
    );

    return res.status(201).json({
      vital: {
        id,
        date: date || now.split('T')[0],
        time: time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        systolicBP: Number(systolicBP),
        diastolicBP: Number(diastolicBP),
        heartRate: Number(heartRate),
        bloodSugar: bloodSugar ? Number(bloodSugar) : undefined,
        sugarType,
        waterGlasses: Number(waterGlasses) || 0,
        mood,
        notes: notes || undefined,
      },
    });
  } catch (error: any) {
    console.error('Error in POST /api/vitals:', error);
    return res.status(500).json({ error: 'Failed to save vital reading.' });
  }
});

app.post('/api/caregiver/nudge', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { patientId } = resolvePatientContext(req.user!);
    const { message } = req.body || {};
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const id = `nudge-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO caregiver_nudges (id, patient_id, caregiver_id, caregiver_name, message, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, patientId, req.user!.id, req.user!.full_name, message.trim(), now);

    return res.status(201).json({
      message: 'Nudge sent successfully.',
      nudge: {
        id,
        caregiverName: req.user!.full_name,
        message: message.trim(),
        createdAt: now,
      },
    });
  } catch (error: any) {
    console.error('Error in POST /api/caregiver/nudge:', error);
    return res.status(500).json({ error: 'Failed to send nudge.' });
  }
});

// ==========================================
// GEMINI AI ROUTES
// ==========================================

function getAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getGeminiStatusAndMessage(error: any): { status: number; message: string } {
  const rawMessage = String(error?.message || '');
  const status = Number(error?.status || error?.statusCode || 0);
  if (
    status === 429 ||
    rawMessage.includes('429') ||
    rawMessage.includes('RESOURCE_EXHAUSTED') ||
    rawMessage.toLowerCase().includes('quota')
  ) {
    return {
      status: 429,
      message: 'AI usage limit reached for now. Please wait a moment and try again, or check your plan in Settings > Secrets.',
    };
  }
  if (
    status === 503 ||
    rawMessage.includes('503') ||
    rawMessage.includes('UNAVAILABLE') ||
    rawMessage.toLowerCase().includes('high demand')
  ) {
    return {
      status: 503,
      message: 'The AI service is temporarily busy due to high demand. Please try again in a few moments.',
    };
  }
  if (status === 403 || status === 400 || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: status || 400,
      message: 'Please check your Gemini API key in Settings > Secrets.',
    };
  }
  return {
    status: 502,
    message: 'Unable to reach the AI service right now. Please try again shortly.',
  };
}

function safeParseJson<T = any>(rawText: string, fallback: T): T {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const modelQuotaCooldownUntil = new Map<string, number>();

async function generateJsonWithFallback(
  ai: GoogleGenAI,
  contents: string,
  systemInstruction?: string,
  responseSchema?: Record<string, any>
): Promise<string> {
  const config: Record<string, any> = {
    responseMimeType: 'application/json',
  };
  if (systemInstruction) {
    config.systemInstruction = systemInstruction;
  }
  if (responseSchema) {
    config.responseSchema = responseSchema;
  }

  const now = Date.now();
  const hydrogenInCooldown = (modelQuotaCooldownUntil.get('gemini-4-hydrogen') || 0) > now;

  const attempts: Array<{ model: string; delayMs: number }> = hydrogenInCooldown
    ? [
        { model: 'gemini-3.1-flash-lite', delayMs: 0 },
        { model: 'gemini-3.1-flash-lite', delayMs: 600 },
        { model: 'gemini-3.1-flash-lite', delayMs: 1400 },
      ]
    : [
        { model: 'gemini-4-hydrogen', delayMs: 0 },
        { model: 'gemini-3.1-flash-lite', delayMs: 350 },
        { model: 'gemini-3.1-flash-lite', delayMs: 1100 },
        { model: 'gemini-3.1-flash-lite', delayMs: 2200 },
      ];

  let lastError: any;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await sleep(attempt.delayMs);
    }
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents,
        config,
      });
      return response.text || '{}';
    } catch (err: any) {
      lastError = err;
      const { status } = getGeminiStatusAndMessage(err);
      if (status === 429 && attempt.model === 'gemini-4-hydrogen') {
        // Put quota-exhausted model in temporary cooldown so subsequent requests route straight to flash-lite
        modelQuotaCooldownUntil.set('gemini-4-hydrogen', Date.now() + 120_000);
      }
      if (status !== 429 && status !== 503 && status !== 404) {
        throw err;
      }
    }
  }
  throw lastError;
}

// 1. Medicine Explainer API (Arogya AI Guide - Explain My Pill)
app.post('/api/ai/explain-medicine', async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  try {
    const { medicineName, dosage = '', notes = '', language = 'English' } = req.body || {};

    if (!medicineName || typeof medicineName !== 'string' || !medicineName.trim()) {
      return res.status(400).json({ error: 'Please select or enter a medicine name first.' });
    }

    const ai = getAIClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Sorry! Arogya AI Guide is not configured yet. Please check your Gemini API key in Settings > Secrets.',
      });
    }

    const cleanName = medicineName.trim();
    const cleanDosage = typeof dosage === 'string' ? dosage.trim() : '';

    const systemInstruction = `You are "Arogya AI Guide", a warm, compassionate, elder-friendly healthcare educator for senior citizens and caregivers.
Provide clear, simple, non-jargon educational information about the requested medication.
MEDICAL SAFETY RULES (MANDATORY):
1. Provide general educational information only.
2. NEVER prescribe medicines, recommend changing dosages, or suggest stopping any prescribed medicine.
3. Explicitly remind the user to follow their doctor's instructions and confirm side effects and interactions with a doctor or pharmacist.
4. Do not invent speculative or uncertain medical claims. If a detail varies by patient, clearly state that their doctor or pharmacist guides that decision.
Language requested: ${language}.`;

    const prompt = `Explain this medicine clearly for a senior citizen:
- Medicine Name: "${cleanName}"
- Dosage: "${cleanDosage || 'As prescribed'}"
- Patient Notes: "${typeof notes === 'string' && notes.trim() ? notes.trim() : 'None'}"

Provide all 10 educational sections in clear, simple sentences.`;

    const pillSchema = {
      type: Type.OBJECT,
      properties: {
        medicineName: { type: Type.STRING },
        whatIsIt: { type: Type.STRING },
        whyPrescribed: { type: Type.STRING },
        howItWorks: { type: Type.STRING },
        howAndWhenToTake: { type: Type.STRING },
        commonSideEffects: { type: Type.STRING },
        precautions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        interactions: { type: Type.STRING },
        missedDoseGuidance: { type: Type.STRING },
        whenToContactDoctor: { type: Type.STRING },
        safetyDisclaimer: { type: Type.STRING },
      },
      required: [
        'medicineName',
        'whatIsIt',
        'whyPrescribed',
        'howItWorks',
        'howAndWhenToTake',
        'commonSideEffects',
        'precautions',
        'interactions',
        'missedDoseGuidance',
        'whenToContactDoctor',
        'safetyDisclaimer',
      ],
    };

    const text = await generateJsonWithFallback(ai, prompt, systemInstruction, pillSchema);
    const data = safeParseJson(text, {
      medicineName: cleanName,
      whatIsIt: text,
      whyPrescribed: 'Commonly prescribed by a physician based on individual health needs.',
      howItWorks: 'Please review the prescribing leaflet or ask your pharmacist how this tablet supports your health.',
      howAndWhenToTake: 'Follow your prescription label and take exactly as directed by your doctor.',
      commonSideEffects: 'Discuss potential side effects with your doctor or pharmacist.',
      precautions: ['Follow your doctor’s instructions carefully', 'Do not change your dose without medical advice'],
      interactions: 'Confirm all food, drink, and medicine interactions with your healthcare professional.',
      missedDoseGuidance: 'Follow your doctor’s missed-dose advice and never double a dose without medical guidance.',
      whenToContactDoctor: 'Contact your doctor or seek care right away if you feel unwell or notice severe reactions.',
      safetyDisclaimer:
        'General educational information only. Always follow your doctor’s instructions and confirm side effects or interactions with a healthcare professional.',
    });

    return res.json({
      ...data,
      medicineName: data.medicineName || cleanName,
      dosage: cleanDosage || undefined,
      source: 'gemini',
    });
  } catch (error: any) {
    console.error('Error in /api/ai/explain-medicine:', error);
    const { status, message } = getGeminiStatusAndMessage(error);
    return res.status(status).json({ error: message });
  }
});

// 2. Health & Symptom Q&A Companion
app.post('/api/ai/health-assistant', async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  try {
    const { question, conversationHistory = [], language = 'English', seniorProfile } = req.body || {};

    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'Question is required' });
    }

    const ai = getAIClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Please add it in Settings > Secrets.',
      });
    }

    const systemInstruction = `You are "ArogyaCare AI", a patient, reassuring, and gentle AI healthcare assistant for senior citizens (elderly individuals) and their caregivers.
Guidelines:
1. Speak with warmth, respect ("grandparent/elder friendly"), and utmost clarity.
2. Use short, legible sentences. Break explanations into easy bullet points.
3. Classify urgency:
   - "emergency" if symptoms indicate stroke (FAST), heart attack, severe breathlessness, sudden fall with head injury.
   - "moderate" if requires calling their doctor or clinic within 24 hours.
   - "routine" if normal wellness, diet, water intake, or mild inquiry.
4. Always remind them that while you are their AI assistant, your advice supports but never replaces their personal doctor.
Language: ${language}.
Senior details: ${seniorProfile ? JSON.stringify(seniorProfile) : 'Senior elder'}`;

    const prompt = `The elder says: "${question.trim()}".
Recent chat context: ${JSON.stringify(Array.isArray(conversationHistory) ? conversationHistory.slice(-4) : [])}
Provide a warm response addressing their concern, plus an urgency rating ("emergency", "moderate", or "routine"), practical actionSteps, and a comfortTip.`;

    const chatSchema = {
      type: Type.OBJECT,
      properties: {
        reply: { type: Type.STRING },
        urgency: { type: Type.STRING },
        actionSteps: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        comfortTip: { type: Type.STRING },
      },
      required: ['reply', 'urgency', 'actionSteps', 'comfortTip'],
    };

    const text = await generateJsonWithFallback(ai, prompt, systemInstruction, chatSchema);
    const parsed = safeParseJson(text, {
      reply: text,
      urgency: 'routine',
      actionSteps: [],
      comfortTip: '',
    });

    const rawUrgency = String(parsed.urgency || 'routine').toLowerCase();
    const urgency =
      rawUrgency === 'emergency' || rawUrgency === 'moderate' ? rawUrgency : 'routine';

    return res.json({
      reply:
        typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply
          : 'Thank you for asking. Please consult your doctor for guidance tailored to your health.',
      urgency,
      actionSteps: Array.isArray(parsed.actionSteps) ? parsed.actionSteps : [],
      comfortTip: typeof parsed.comfortTip === 'string' ? parsed.comfortTip : '',
    });
  } catch (error: any) {
    console.error('Error in /api/ai/health-assistant:', error);
    const { status, message } = getGeminiStatusAndMessage(error);
    return res.status(status).json({ error: message });
  }
});

// 3. Generate Doctor / Caregiver Summary
app.post('/api/ai/generate-summary', async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  try {
    const { adherenceRate = 100, missedMeds = [], vitals = [], timeRange = 'Past 7 Days' } = req.body || {};

    const ai = getAIClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Please add it in Settings > Secrets.',
      });
    }

    const systemInstruction = `You are a clinical summary assistant preparing clear, accurate, concise doctor-visit briefings for senior patients and family caregivers. Do not diagnose or prescribe; summarize recorded adherence and vitals clearly.`;

    const prompt = `Generate a concise, professional healthcare summary for a senior's upcoming doctor visit.
Data:
- Period: ${timeRange}
- Adherence Rate: ${adherenceRate}%
- Missed or Delayed Medications: ${JSON.stringify(missedMeds || [])}
- Recent Vitals (BP, Blood Sugar, Heart Rate): ${JSON.stringify(vitals || [])}

Provide a 3-4 sentence summary, 3 specific doctorNotes talking points, and a 1-2 sentence caregiverAction tip.`;

    const summarySchema = {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        doctorNotes: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        caregiverAction: { type: Type.STRING },
      },
      required: ['summary', 'doctorNotes', 'caregiverAction'],
    };

    const text = await generateJsonWithFallback(ai, prompt, systemInstruction, summarySchema);
    const parsed = safeParseJson(text, {
      summary: text,
      doctorNotes: [],
      caregiverAction: '',
    });
    return res.json({
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      doctorNotes: Array.isArray(parsed.doctorNotes) ? parsed.doctorNotes : [],
      caregiverAction: typeof parsed.caregiverAction === 'string' ? parsed.caregiverAction : '',
    });
  } catch (error: any) {
    console.error('Error in /api/ai/generate-summary:', error);
    const { status, message } = getGeminiStatusAndMessage(error);
    return res.status(status).json({ error: message });
  }
});

// Health check endpoint for Cloud Run
app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

// Return JSON 404 for unknown API routes
app.use('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Setup Vite or static serving + WebSocket Server
async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const requestUrl = request.url || '';
    if (!requestUrl.startsWith('/ws')) {
      return;
    }

    // Authenticate WebSocket via session cookie or token query parameter
    const urlObj = new URL(requestUrl, 'http://localhost');
    const queryToken = urlObj.searchParams.get('token') || '';
    const cookies = parseCookies(request.headers.cookie);
    const token = queryToken || cookies[SESSION_COOKIE_NAME] || '';
    const decoded = verifySessionToken(token);

    if (!decoded) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request, decoded);
    });
  });

  wss.on('connection', (ws: WebSocket, _request: http.IncomingMessage, decoded: { uid: string; role: string }) => {
    const userId = decoded.uid;
    let set = wsClientsByUserId.get(userId);
    if (!set) {
      set = new Set();
      wsClientsByUserId.set(userId, set);
    }
    set.add(ws);

    try {
      ws.send(JSON.stringify({ type: 'ws:connected', userId, role: decoded.role }));
    } catch {
      // ignore
    }

    ws.on('close', () => {
      const existing = wsClientsByUserId.get(userId);
      if (existing) {
        existing.delete(ws);
        if (existing.size === 0) {
          wsClientsByUserId.delete(userId);
        }
      }
    });
  });

  const isCjsBundle = typeof __filename !== 'undefined' && __filename.endsWith('.cjs');
  const isProduction = process.env.NODE_ENV === 'production' || isCjsBundle;

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const currentDir = typeof __dirname !== 'undefined' ? __dirname : process.cwd();
    const distPath = fs.existsSync(path.join(currentDir, 'index.html'))
      ? currentDir
      : path.resolve(process.cwd(), 'dist');

    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ArogyaLink Server running on port ${PORT} (isProduction: ${isProduction})`);
  });
}

startServer();
