import type { ReceiptItemTag } from '../types';

const IGNORE_PATTERNS = [
  /^(total|subtotal|sub total|tax|gst|cgst|sgst|discount|cash|upi|card|change|balance|date|time|invoice|bill|receipt|thank|welcome|qty|rate|amount|mrp)/i,
  /^[\d\s.,:/-]+$/,
  /^₹?\s*\d+(\.\d{1,2})?$/
];

export function extractItemTagsFromText(rawText: string): ReceiptItemTag[] {
  if (!rawText.trim()) return [];
  const lines = rawText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.length >= 3 && l.length <= 45);

  const seen = new Set<string>();
  const items: ReceiptItemTag[] = [];

  for (const line of lines) {
    // Strip trailing prices/numbers like "Tomato 40.00" -> "Tomato"
    const cleaned = line
      .replace(/₹?\s*\d+(?:[.,]\d{1,2})?\s*$/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (cleaned.length < 3) continue;
    if (IGNORE_PATTERNS.some(rx => rx.test(cleaned))) continue;

    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    items.push({
      id: `item-${Date.now()}-${items.length}`,
      label: cleaned
    });

    if (items.length >= 12) break;
  }

  return items;
}

export function formatItemTagsForNotes(items: ReceiptItemTag[]): string {
  if (!items.length) return '';
  const formatted = items
    .map(i => {
      const parts = [i.quantity, i.label, i.amount ? `₹${i.amount}` : ''].filter(Boolean);
      return parts.join(' ');
    })
    .join(', ');
  return `[Items: ${formatted}]`;
}

const GEMINI_KEY_STORAGE = 'scorpio_gemini_api_key';

export function getGeminiApiKey(): string {
  try {
    return localStorage.getItem(GEMINI_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setGeminiApiKey(key: string): void {
  try {
    localStorage.setItem(GEMINI_KEY_STORAGE, key.trim());
  } catch {
    // ignore storage errors
  }
}

export function suggestItemTypesFromText(rawText: string): string[] {
  const suggestions = new Set<string>();
  for (const item of extractItemTagsFromText(rawText || '')) {
    const generic = item.label
      .replace(/\b\d+\s*(g|gm|gms|grams|kg|kgs|ml|l|ltr|litre|pcs|pc|pack|pkt)\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (generic.length >= 3) {
      suggestions.add(generic);
    }
  }
  return Array.from(suggestions).slice(0, 15);
}

export async function recognizeProductTypesFromImage(
  dataUrl: string,
  ocrText?: string
): Promise<{ types: string[]; error?: string }> {
  const apiKey = getGeminiApiKey();
  const ocrSuggestions = suggestItemTypesFromText(ocrText || '');
  if (!apiKey) {
    return { types: ocrSuggestions };
  }

  try {
    const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,([\s\S]+)$/);
    if (!match) return { types: ocrSuggestions, error: 'Unsupported image format.' };
    const mimeType = match[1];
    const base64Data = match[2].replace(/\s+/g, '');

    let models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
    let res: Response | null = null;
    let lastErrBody = '';

    const callModel = (modelName: string) => {
      const cleanName = modelName.replace(/^models\//, '');
      return fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${cleanName}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: 'Identify the product(s) shown in this image. Return ONLY a comma-separated list of generic product types (for example: Egg, Tomato, Diaper, Namkeen, Milk). Do NOT include brand names, sizes, weights, quantities, or prices.'
                  },
                  {
                    inlineData: {
                      mimeType,
                      data: base64Data
                    }
                  }
                ]
              }
            ]
          })
        }
      );
    };

    for (const model of models) {
      const attempt = await callModel(model);
      if (attempt.ok) {
        res = attempt;
        break;
      }
      lastErrBody = await attempt.text().catch(() => '');
      if (attempt.status !== 404) {
        return {
          types: ocrSuggestions,
          error: `Gemini API error (${attempt.status}): ${lastErrBody.slice(0, 120) || attempt.statusText}`
        };
      }
    }

    if (!res) {
      // Dynamically list available models for this API key
      const listRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
      );
      if (listRes.ok) {
        const listJson = await listRes.json();
        const available: string[] = (listJson?.models || [])
          .filter((m: any) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
          .map((m: any) => String(m.name || ''))
          .filter((n: string) => n.toLowerCase().includes('gemini'));

        // Prefer flash models first
        available.sort((a, b) => (b.includes('flash') ? 1 : 0) - (a.includes('flash') ? 1 : 0));

        for (const model of available.slice(0, 4)) {
          const attempt = await callModel(model);
          if (attempt.ok) {
            res = attempt;
            break;
          }
          lastErrBody = await attempt.text().catch(() => '');
        }
      }
    }

    if (!res) {
      return {
        types: ocrSuggestions,
        error: `Gemini API error (404): ${lastErrBody.slice(0, 120) || 'No supported vision model found'}`
      };
    }
    const json = await res.json();
    const text: string = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const aiTypes = text
      .split(/[,\n]/)
      .map(s => s.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter(s => s.length >= 2 && s.length <= 40);

    const merged = new Set<string>([...aiTypes, ...ocrSuggestions]);
    return { types: Array.from(merged).slice(0, 15) };
  } catch (err) {
    return {
      types: ocrSuggestions,
      error: err instanceof Error ? err.message : 'Failed to reach Gemini Vision.'
    };
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export async function identifyNonReceiptItem(file: File, ocrText: string): Promise<string> {
  const ocrFallback = extractItemTagsFromText(ocrText)
    .slice(0, 3)
    .map(i => i.label)
    .join(', ');

  const apiKey = getGeminiApiKey().trim();
  if (!apiKey) {
    return ocrFallback;
  }

  try {
    const dataUrl = await fileToDataUrl(file);
    const result = await recognizeProductTypesFromImage(dataUrl, ocrText);
    if (result.types.length > 0) {
      return result.types.slice(0, 3).join(', ');
    }
    return ocrFallback;
  } catch {
    return ocrFallback;
  }
}
