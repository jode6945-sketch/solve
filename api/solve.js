const crypto = require('node:crypto');

const MAX_IMAGE_BYTES = 2_800_000;
const REQUEST_TIMEOUT_MS = 50_000;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function send(res, statusCode, payload) {
  if (typeof res.status === 'function') res.status(statusCode);
  else res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  return res.end(JSON.stringify(payload));
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''), 'utf8');
  const right = Buffer.from(String(b || ''), 'utf8');
  if (left.length === 0 || left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function parseRequestBody(body) {
  if (body && typeof body === 'object' && !Buffer.isBuffer(body)) return body;
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      return null;
    }
  }
  return null;
}

function decodeImage(base64) {
  if (typeof base64 !== 'string' || !base64 || base64.length > Math.ceil(MAX_IMAGE_BYTES * 4 / 3) + 8) {
    throw new Error('حجم الصورة غير صالح أو أكبر من الحد المسموح.');
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new Error('صيغة بيانات الصورة غير صحيحة.');
  }
  const bytes = Buffer.from(base64, 'base64');
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) {
    throw new Error('حجم الصورة بعد فك الترميز أكبر من 2.8MB.');
  }
  return bytes;
}

function buildPrompt(mode) {
  const outputMode = mode === 'steps'
    ? 'اعرض الحل بخطوات مرتبة ثم النتيجة النهائية.'
    : mode === 'both'
      ? 'ابدأ بالنتيجة النهائية بوضوح، ثم اعرض خطوات الحل والتحقق.'
      : 'اعرض النتيجة النهائية فقط، مع المعادلات الأساسية والوحدات الضرورية دون شرح مطول.';

  return `أنت مساعد متخصص في Engineering Mechanics وStatics. حل المسألة الظاهرة في الصورة باللغة العربية الواضحة.

منهج التحليل الإلزامي:
1) اقرأ نص المسألة وكل القيم والوحدات والرموز الظاهرة.
2) حلّل الرسم الهندسي: الأجسام، نقاط الارتكاز، اتجاهات الأسهم، القوى، الزوايا، الأبعاد، المحاور، وردود الأفعال.
3) ميّز بين المركبات الأفقية والرأسية. عند وجود زاوية أو مثلث اتجاه، استخرج النسب من الرسم فقط ولا تفترضها.
4) طبّق القوانين المناسبة مثل ΣFx=0 وΣFy=0 وΣM=0، وعزم القوة M = F × d_perpendicular، ومبرهنة فارينيون عند الحاجة.
5) اذكر اتفاقية الإشارة بوضوح عند حساب العزوم (عكس عقارب الساعة موجب ما لم يذكر السؤال خلاف ذلك).
6) لا تخترع أي قيمة أو اتجاه أو بُعد غير واضح. إذا تعذرت قراءة معلومة مؤثرة، اذكرها وحدد ما الذي يمنع الوصول إلى جواب موثوق.
7) راجع الوحدات والإشارات والنتيجة عددياً، ولا تخلط بين المسافة العمودية وذراع العزم.

تنسيق الإجابة: ${outputMode}
قواعد تنسيق مهمة جداً:
- اكتب Markdown القياسي مباشرة: **للعريض**، # للعناوين، و - للقوائم، و --- للفاصل الأفقي. لا تضع backslash قبل رموز Markdown (اكتب ** وليس \*\*).
- اكتب المعادلات الرياضية بصيغة LaTeX باستخدام \\( ... \\) للمعادلات داخل السطر و\\[ ... \\] أو $$ ... $$ للمعادلات المنفصلة.
- لا تضع معادلات LaTeX داخل علامات code إلا إذا كان المطلوب عرض الكود نفسه.
- افصل العناوين والفقرات والقوائم بأسطر فارغة، واستخدم الوحدات بشكل واضح.
اكتب النتيجة مع الوحدة. لا تدّعِ أن الرسم واضح إذا لم يكن كذلك.`;
}

function cleanModel(value, provider) {
  const model = String(value || '').trim();
  const pattern = provider === 'gemini' ? /^[A-Za-z0-9._-]{1,120}$/ : /^[A-Za-z0-9._:/-]{1,180}$/;
  if (!pattern.test(model)) throw new Error('اسم النموذج غير صالح. اكتب Model ID صحيحاً.');
  return model;
}

function customChatCompletionsUrl(raw) {
  let url;
  try {
    url = new URL(String(raw || '').trim());
  } catch {
    throw new Error('اكتب عنوان API صحيحاً لمزوّد متوافق مع OpenAI.');
  }
  if (url.protocol !== 'https:') throw new Error('عنوان المزوّد المخصص يجب أن يستخدم HTTPS.');
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('احذف اسم المستخدم أو كلمة المرور أو Query أو Fragment من عنوان API.');
  }
  const host = url.hostname.toLowerCase();
  const blockedHosts = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0', 'metadata.google.internal']);
  if (blockedHosts.has(host) || host.endsWith('.localhost') || host.endsWith('.local') || !host.includes('.')) {
    throw new Error('عنوان المضيف المحلي أو الداخلي غير مسموح به.');
  }
  url.pathname = url.pathname.replace(/\/+$/, '');
  if (!url.pathname.endsWith('/chat/completions')) {
    url.pathname += '/chat/completions';
  }
  return url.toString();
}

function extractOpenAIText(data) {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content.map((part) => typeof part?.text === 'string' ? part.text : '').join('\n').trim();
  }
  return '';
}

async function callGemini({ apiKey, model, imageBase64, mimeType, prompt }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [
          { inline_data: { mime_type: mimeType, data: imageBase64 } },
          { text: prompt },
        ],
      }],
      generationConfig: { temperature: 0.15, maxOutputTokens: 8192 },
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || `Gemini API returned HTTP ${response.status}.`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((part) => typeof part.text === 'string' ? part.text : '')
    .filter(Boolean)
    .join('\n\n')
    .trim();
  if (!text) {
    const reason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason;
    throw new Error(reason ? `لم يرجع Gemini حلاً نصياً. سبب الإنهاء: ${reason}` : 'لم يرجع Gemini أي نص. جرّب صورة أوضح أو نموذجاً آخر.');
  }
  return text;
}

async function callOpenAICompatible({ apiKey, model, imageBase64, mimeType, prompt, endpoint, referer }) {
  const dataUrl = `data:${mimeType};base64,${imageBase64}`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (referer) headers['HTTP-Referer'] = referer;
  if (referer) headers['X-Title'] = 'AI Mechanics Solver';

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      }],
      temperature: 0.15,
      max_tokens: 8192,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || data?.message || `Provider returned HTTP ${response.status}.`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  const text = extractOpenAIText(data);
  if (!text) throw new Error('لم يرجع المزوّد إجابة نصية. تأكد أن النموذج يدعم إدخال الصور (Vision).');
  return text;
}

function publicError(error) {
  const status = Number(error?.status) || 502;
  let message = String(error?.message || 'حدث خطأ غير معروف.');
  if (/API.?key|api key|unauthorized|invalid key|authentication/i.test(message)) {
    message = 'مفتاح API غير صحيح أو لا يملك صلاحية استخدام هذا النموذج. تحقق من المفتاح والمزوّد.';
  } else if (/insufficient|quota|billing|payment|credit|balance/i.test(message)) {
    message = 'رصيد المزوّد غير كافٍ أو تم تجاوز الحصة. تحقق من الفوترة وحدود الاستخدام لدى المزوّد.';
  } else if (/rate.?limit|too many requests/i.test(message)) {
    message = 'تم تجاوز حد الطلبات مؤقتاً. انتظر قليلاً أو جرّب نموذجاً/مزوّداً آخر.';
  } else if (/timed? ?out|abort/i.test(message)) {
    message = 'انتهت مهلة الاتصال بالمزوّد. جرّب صورة أصغر أو أعد المحاولة.';
  }
  return { status: status >= 400 && status <= 599 ? status : 502, message: message.slice(0, 900) };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(res, 405, { error: 'Method not allowed.' });
  }

  const configuredPassword = process.env.APP_PASSWORD;
  if (!configuredPassword) {
    return send(res, 503, { error: 'إعداد APP_PASSWORD مفقود في Vercel Environment Variables. أضفه ثم أعد النشر.' });
  }

  const body = parseRequestBody(req.body);
  if (!body) return send(res, 400, { error: 'بيانات الطلب غير صالحة.' });

  const suppliedPassword = req.headers['x-app-password'] || '';
  if (!safeEqual(suppliedPassword, configuredPassword)) {
    return send(res, 401, { error: 'كلمة مرور التطبيق غير صحيحة.' });
  }

  const provider = String(body.provider || '').toLowerCase();
  if (!['gemini', 'openrouter', 'custom'].includes(provider)) {
    return send(res, 400, { error: 'اختر Gemini أو OpenRouter أو مزوّداً مخصصاً.' });
  }

  const mimeType = String(body.mimeType || '');
  if (!ALLOWED_MIME_TYPES.has(mimeType)) return send(res, 400, { error: 'نوع الصورة غير مدعوم. استخدم JPG أو PNG أو WEBP.' });

  let imageBytes;
  try {
    imageBytes = decodeImage(body.imageBase64);
  } catch (error) {
    return send(res, 400, { error: error.message });
  }

  let prompt;
  try {
    prompt = buildPrompt(body.mode);
  } catch {
    return send(res, 400, { error: 'تعذر تجهيز تعليمات الحل.' });
  }

  try {
    const overrideKey = String(body.apiKey || '').trim();
    let answer;

    if (provider === 'gemini') {
      const apiKey = overrideKey || process.env.GEMINI_API_KEY;
      if (!apiKey) return send(res, 400, { error: 'لم يتم العثور على مفتاح Gemini. أضف GEMINI_API_KEY في Vercel أو اكتب مفتاحاً بديلاً.' });
      const model = cleanModel(body.model || 'gemini-3.8-flash', 'gemini');
      answer = await callGemini({ apiKey, model, imageBase64: body.imageBase64, mimeType, prompt });
    } else if (provider === 'openrouter') {
      const apiKey = overrideKey || process.env.OPENROUTER_API_KEY;
      if (!apiKey) return send(res, 400, { error: 'لم يتم العثور على مفتاح OpenRouter. أضف OPENROUTER_API_KEY في Vercel أو اكتب مفتاحاً بديلاً.' });
      const model = cleanModel(body.model || 'google/gemini-3.8-flash', 'openrouter');
      answer = await callOpenAICompatible({
        apiKey,
        model,
        imageBase64: body.imageBase64,
        mimeType,
        prompt,
        endpoint: 'https://openrouter.ai/api/v1/chat/completions',
        referer: process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
      });
    } else {
      const apiKey = overrideKey;
      if (!apiKey) return send(res, 400, { error: 'أدخل مفتاح API للمزوّد المخصص.' });
      const model = cleanModel(body.model, 'custom');
      const endpoint = customChatCompletionsUrl(body.customEndpoint);
      answer = await callOpenAICompatible({
        apiKey,
        model,
        imageBase64: body.imageBase64,
        mimeType,
        prompt,
        endpoint,
      });
    }

    return send(res, 200, { answer, provider });
  } catch (error) {
    const result = publicError(error);
    return send(res, result.status, { error: result.message });
  }
};
