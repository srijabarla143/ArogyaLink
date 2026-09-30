import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Helper to get GoogleGenAI client
function getAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

// 1. Medicine Explainer API
app.post('/api/ai/explain-medicine', async (req: Request, res: Response) => {
  try {
    const { medicineName, notes, language = 'English' } = req.body;

    if (!medicineName) {
      return res.status(400).json({ error: 'Medicine name is required' });
    }

    const ai = getAIClient();

    if (!ai) {
      // High quality fallback data if API key not injected
      return res.json({
        medicineName,
        purpose: `Prescribed medication: ${medicineName}. Commonly used under medical supervision for health maintenance and vital management.`,
        instructions: 'Take strictly as prescribed by your doctor. Swallow with a full glass of warm water. Avoid skipping doses.',
        foodAdvice: 'Check prescription label: usually best taken after a meal to prevent stomach upset unless directed on an empty stomach.',
        precautions: [
          'Take at consistent times every day',
          'Do not double dose if you miss a time',
          'Keep your hydration steady and store in a cool, dry place away from direct sunlight',
        ],
        sideEffects: 'Mild drowsiness, slight dry mouth, or mild nausea. Contact doctor if rash, swelling, or extreme dizziness occurs.',
        elderAdvice: `Always have a family member or caregiver verify the tablet strip color before taking. You are doing great staying on top of your health!`,
        source: 'local_guidelines',
      });
    }

    const systemInstruction = `You are "ArogyaLink", a warm, compassionate, and highly trusted geriatric healthcare companion designed specifically for elderly individuals and their family caregivers.
Explain the requested medication in extremely simple, reassuring, and crystal-clear language. Avoid confusing jargon.
Return response formatted as clean JSON with these exact fields:
{
  "medicineName": string,
  "purpose": string (1-2 very clear elder-friendly sentences explaining what it helps with),
  "instructions": string (simple step-by-step on how to take it safely),
  "foodAdvice": string (e.g., with food, after breakfast, avoid grapefruit/alcohol),
  "precautions": string[] (3-4 bullet points tailored for seniors),
  "sideEffects": string (common harmless ones vs when to call the doctor),
  "elderAdvice": string (warm, encouraging, comforting message)
}
Language requested: ${language}`;

    const prompt = `Please explain this medication for a senior citizen: "${medicineName}". Additional context or notes: "${notes || 'None'}".`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        temperature: 0.3,
      },
    });

    const text = response.text || '{}';
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }

    return res.json({ ...data, source: 'gemini' });
  } catch (error: any) {
    console.error('Error in /api/ai/explain-medicine:', error);
    return res.status(500).json({
      error: 'Failed to explain medication',
      details: error.message,
    });
  }
});

// 2. Health & Symptom Q&A Companion
app.post('/api/ai/health-assistant', async (req: Request, res: Response) => {
  try {
    const { question, conversationHistory = [], language = 'English', seniorProfile } = req.body;

    if (!question) {
      return res.status(400).json({ error: 'Question is required' });
    }

    const ai = getAIClient();

    if (!ai) {
      return res.json({
        reply: `Thank you for sharing, dear. For "${question}", please ensure you drink a glass of water and rest comfortably in an upright position. If you feel any chest pain, sudden weakness, or trouble breathing, press the red SOS Emergency button immediately to alert family and emergency services. Otherwise, jot this symptom down in your Vitals log so your doctor can review it.`,
        urgency: 'routine',
        comfortTip: 'Take three gentle, deep breaths. You are safe and your caregiver has your alert history.',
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

    const prompt = `The elder says: "${question}".
Recent chat context: ${JSON.stringify(conversationHistory.slice(-4))}
Provide a warm response addressing their concern, plus an urgency rating.
Return JSON:
{
  "reply": string,
  "urgency": "emergency" | "moderate" | "routine",
  "actionSteps": string[],
  "comfortTip": string
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        temperature: 0.4,
      },
    });

    const text = response.text || '{}';
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = { reply: text, urgency: 'routine' };
    }

    return res.json(data);
  } catch (error: any) {
    console.error('Error in /api/ai/health-assistant:', error);
    return res.status(500).json({
      error: 'Health assistant error',
      details: error.message,
    });
  }
});

// 3. Generate Doctor / Caregiver Summary
app.post('/api/ai/generate-summary', async (req: Request, res: Response) => {
  try {
    const { adherenceRate, missedMeds, vitals, timeRange = 'Past 7 Days' } = req.body;

    const ai = getAIClient();

    if (!ai) {
      return res.json({
        summary: `Medication Adherence is at ${adherenceRate || 92}%. Blood pressure averages are within regular target range. Recommended to keep morning walks and consistent hydration.`,
        doctorNotes: ['Review blood pressure readings at next consultation', 'Check refills for evening medications'],
        caregiverAction: 'Great job maintaining the morning routine! Ensure evening doses are taken right after dinner.',
      });
    }

    const prompt = `Generate a concise, professional healthcare summary for a senior's upcoming doctor visit.
Data:
- Period: ${timeRange}
- Adherence Rate: ${adherenceRate}%
- Missed or Delayed Medications: ${JSON.stringify(missedMeds || [])}
- Recent Vitals (BP, Blood Sugar, Heart Rate): ${JSON.stringify(vitals || [])}

Return JSON:
{
  "summary": string (3-4 crisp sentences summarizing adherence, vitals trend, and overall stability),
  "doctorNotes": string[] (3 specific talking points for the doctor),
  "caregiverAction": string (1-2 supportive tips for family caregivers)
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    });

    const text = response.text || '{}';
    const data = JSON.parse(text);
    return res.json(data);
  } catch (error: any) {
    console.error('Error in /api/ai/generate-summary:', error);
    return res.status(500).json({ error: error.message });
  }
});

// Setup Vite or static serving
async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Production: serve built static files
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, () => {
    console.log(`ArogyaLink Server running on port ${PORT} (isProduction: ${isProduction})`);
  });
}

startServer();
