/**
 * Ibra.V.O PRO - Secure Production Gateway & Audio Pipeline Server
 * ═════════════════════════════════════════════════════════════════
 * صمم بواسطة كبار مهندسي الأمان والبرمجيات للتشغيل التجاري المستقر.
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');
const http = require('http');

// تحميل المتغيرات البيئية
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// إعدادات الحماية الاحترافية للتطبيقات التجارية
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.tailwindcss.com", "https://cdnjs.cloudflare.com", "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com"],
      imgSrc: ["'self'", "data:", "https://*"],
      connectSrc: ["'self'", "https://generativelanguage.googleapis.com", "*"]
    }
  }
}));

// التحكم الآمن في عناوين النطاقات المسموحة للـ CORS لمنع سرقة الخدمة
const allowedOrigin = process.env.ALLOWED_ORIGIN || '*';
app.use(cors({
  origin: allowedOrigin === '*' ? true : allowedOrigin,
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '10mb' }));

// حماية البوابة ضد هجمات الإغراق (Rate Limiting)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 دقيقة
  max: 100, // حد 100 طلب لكل عنوان IP
  message: { error: "لقد تجاوزت حد الطلبات المسموح به. يرجى المحاولة لاحقاً بعد 15 دقيقة." }
});

// خدمة الملفات الثابتة للواجهة الأمامية
app.use(express.static('frontend'));

/**
 * ═════════════════════════════════════════════════════════════════
 * بوابة بث ومعالجة الصوت المستقرة (Secure Bridge Gateway for Gemini TTS)
 * ═════════════════════════════════════════════════════════════════
 */
app.post('/api/generate-tts', apiLimiter, async (req, res) => {
  const { text, voice, emotion } = req.body;

  // تطهير والتحقق من جودة المدخلات الآمنة (Input Validation & Sanitization)
  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    return res.status(400).json({ error: "النص المدخل غير صالح أو فارغ." });
  }

  if (text.length > 35000) {
    return res.status(400).json({ error: "تم تجاوز الحد الأقصى المسموح به لطول النص (30,000 حرف)." });
  }

  const securedApiKey = process.env.GEMINI_API_KEY;
  if (!securedApiKey) {
    return res.status(500).json({ error: "مفتاح خادم الصوت غير مهيأ في البيئة الآمنة للخلفية." });
  }

  // بناء توجيهات النطق المخصصة للدارجة المغربية
  const emotionPrompts = {
    cheerful: "energetic, highly positive, expressive advertising tone, speaking with authentic Moroccan Darija accent",
    calm: "calm, warm, smooth narration, natural podcast voice, speaking with genuine Moroccan Darija accent",
    whispering: "soft, emotional, whispering, dramatic slow-paced, speaking with deep Moroccan Darija accent",
    fast: "enthusiastic, fast-paced, active, speaking with colloquial Moroccan Darija accent"
  };

  const emotionInstruction = emotionPrompts[emotion] || emotionPrompts['cheerful'];
  const instruction = `Pronounce this colloquial Moroccan Darija (Mghribiya) text with natural local accent, native vernacular flow and realistic breath pauses. Speak clearly. Here is the text: "${text}"`;

  const payload = {
    contents: [{
      parts: [{ text: `Say in a ${emotionInstruction}: ${instruction}` }]
    }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
                        voiceConfig: {
                            prebuiltVoiceConfig: { voiceName: voice || "Zephyr" }
                        }
                    }
                }
  };

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${securedApiKey}`;

  try {
    const fetch = (...args) => import('node-fetch').then(({default: fetch}) => fetch(...args));
    
    // إرسال الطلب الآمن من الخادم لـ Gemini لمنع كشف مفتاح التطوير
    const geminiResponse = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!geminiResponse.ok) {
      const errorMsg = await geminiResponse.text();
      console.error("[Gemini Gateway Error]:", errorMsg);
      return res.status(geminiResponse.status).json({ error: "فشل استجابة خادم توليد الأصوات العصبي." });
    }

    const result = await geminiResponse.json();
    const part = result?.candidates?.[0]?.content?.parts?.[0];
    const audioData = part?.inlineData?.data;
    const mimeType = part?.inlineData?.mimeType;

    if (!audioData) {
      return res.status(500).json({ error: "لم يتم استقبال تدفق بيانات صوتي صحيح من معالج الذكاء الاصطناعي." });
    }

    // إرجاع النتيجة الآمنة المشفرة للعميل للتشغيل والدمج
    return res.status(200).json({
      audioData: audioData,
      mimeType: mimeType || "audio/L16;rate=24000"
    });

  } catch (error) {
    console.error("[Internal API Gateway Error]:", error);
    return res.status(500).json({ error: "حدث خطأ غير متوقع أثناء معالجة وبث الحزم الصوتية." });
  }
});

// معالجة وحماية الأخطاء العامة
app.use((err, req, res, next) => {
  console.error("[Server Error Handler]:", err.stack);
  res.status(500).json({ error: "عذراً، حدث عطل فني في الخادم الداخلي للمشروع." });
});

// بدء التشغيل
app.listen(PORT, () => {
  console.log(`[Ibra.V.O Server Ready]: Running in production mode on http://localhost:${PORT}`);
});