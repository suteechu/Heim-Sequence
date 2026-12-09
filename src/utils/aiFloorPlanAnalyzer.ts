import { FloorLevel, HouseProject, SequenceRule, UnitCategory, UnitItem, UnitKind, UnitSize } from '../types';
import { calculateAutoSequence } from './sequenceEngine';

export interface AiAnalysisResult {
  houseCode: string;
  customerName: string;
  modelType: string;
  platform: string;
  location: string;
  units: UnitItem[];
}

function fileToBase64(dataUrl: string): { mimeType: string; data: string } {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:(.*?);base64/);
  return {
    mimeType: mimeMatch ? mimeMatch[1] : 'image/jpeg',
    data: base64 || '',
  };
}

const VALID_SIZES: UnitSize[] = ['U36', 'U45', 'U54', 'U59', 'U63'];
const VALID_CATEGORIES: UnitCategory[] = ['Entrance', 'Void', 'Stairs', 'Bathroom', 'Standard'];

function normalizeSize(raw?: string): UnitSize {
  if (!raw) return 'U54';
  const upper = raw.toUpperCase().replace(/\s+/g, '');
  if (upper.includes('63')) return 'U63';
  if (upper.includes('59')) return 'U59';
  if (upper.includes('54')) return 'U54';
  if (upper.includes('45')) return 'U45';
  if (upper.includes('36')) return 'U36';
  return VALID_SIZES.includes(upper as UnitSize) ? (upper as UnitSize) : 'U54';
}

function normalizeKind(raw?: string): UnitKind {
  if (!raw) return 'Full Unit';
  return raw.toLowerCase().includes('sub') ? 'Sub Unit' : 'Full Unit';
}

function normalizeCategory(raw?: string): UnitCategory {
  if (!raw) return 'Standard';
  const lower = raw.toLowerCase();
  if (lower.includes('ent') || lower.includes('tataki')) return 'Entrance';
  if (lower.includes('void') || lower.includes('af')) return 'Void';
  if (lower.includes('stair') || lower.includes('บันได') || lower.includes('stc')) return 'Stairs';
  if (lower.includes('bath') || lower.includes('wc') || lower.includes('ห้องน้ำ')) return 'Bathroom';
  return VALID_CATEGORIES.includes(raw as UnitCategory) ? (raw as UnitCategory) : 'Standard';
}

/**
 * Sends 1F and/or 2F floor plan images to Gemini Vision API to extract project metadata,
 * unit list, unit types/sizes/categories, and pin coordinates, then auto-calculates SEQ.
 */
export async function analyzeFloorPlansWithGemini(params: {
  apiKey: string;
  image1F?: string;
  image2F?: string;
  rules: SequenceRule[];
}): Promise<AiAnalysisResult> {
  const { apiKey, image1F, image2F, rules } = params;
  if (!image1F && !image2F) {
    throw new Error('กรุณาอัปโหลดรูปแปลนอย่างน้อย 1 รูป (1st Floor หรือ 2nd Floor)');
  }

  const parts: Array<{ text?: string; inline_data?: { mime_type: string; data: string } }> = [];

  const promptText = `You are an expert SCG HEIM modular house CAD/floor-plan analyzer.
Analyze the uploaded floor plan image(s) (${image1F ? 'Image 1 = 1st Floor Plan' : ''}${image1F && image2F ? ', ' : ''}${image2F ? (image1F ? 'Image 2 = 2nd Floor Plan' : 'Image 1 = 2nd Floor Plan') : ''}).

Extract:
1. Project metadata from the Title Block (if visible):
   - houseCode (e.g. "S26F05A - PIMRAPEE T.")
   - customerName
   - modelType (e.g. "S630A (MODIFIED)")
   - platform (e.g. "SMART")
   - location (e.g. "BANG BUA THONG , NONTHABURI")
2. Every circled Unit number (1, 2, 3, ...) visible on each floor plan:
   - unitNo (integer)
   - floor ("1F" or "2F")
   - roomZone (room names inside that unit, e.g. "KITCHEN / PANTRY", "WC11 (CUSTOMIZED-BD)", "STAIRS UP / STORAGE 1", "LIVING ROOM / ENTRANCE")
   - unitKind ("Full Unit" or "Sub Unit")
   - size ("U36", "U45", "U54", "U59", or "U63" — ALWAYS read the exact unit sizes from the Key Diagram grid under the Title Block on the right side of the drawing, e.g., 54U / 45U / 63U / 59U / 36U / 45 SUB)
   - upper ("X" if that unit's box in the Key Diagram has an X cross mark meaning another unit is stacked on top of it, or "/" if there is no X cross mark such as 2nd floor units or 1st floor units without a 2nd floor above them)
   - unitHeight ("H" if unit number has H prefix like H1, "L" if L prefix like L3, otherwise "-")
   - category ("Entrance", "Void", "Stairs", "Bathroom", or "Standard")
   - note (any "OUT OF P-RULE ..." callouts or special notes pointing to that unit, otherwise "")
   - pinX (horizontal position 0-100 percentage of the circled unit number on the image)
   - pinY (vertical position 0-100 percentage of the circled unit number on the image)

Return ONLY valid JSON with this exact schema:
{
  "houseCode": "string",
  "customerName": "string",
  "modelType": "string",
  "platform": "string",
  "location": "string",
  "units": [
    {
      "unitNo": 1,
      "floor": "1F",
      "roomZone": "string",
      "unitKind": "Full Unit",
      "size": "U45",
      "unitHeight": "-",
      "upper": "X",
      "category": "Standard",
      "note": "string",
      "pinX": 30,
      "pinY": 25
    }
  ]
}`;

  parts.push({ text: promptText });

  if (image1F) {
    const b1 = fileToBase64(image1F);
    parts.push({ inline_data: { mime_type: b1.mimeType, data: b1.data } });
  }
  if (image2F) {
    const b2 = fileToBase64(image2F);
    parts.push({ inline_data: { mime_type: b2.mimeType, data: b2.data } });
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    apiKey.trim()
  )}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API Error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const json = await response.json();
  const rawText: string | undefined =
    json?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    throw new Error('ไม่ได้รับผลลัพธ์จาก AI กรุณาลองใหม่อีกครั้ง');
  }

  const parsed = JSON.parse(rawText);
  const rawUnits: Array<Record<string, unknown>> = Array.isArray(parsed.units)
    ? parsed.units
    : [];

  const mappedUnits: UnitItem[] = rawUnits.map((u, idx) => {
    const floorVal: FloorLevel = u.floor === '2F' ? '2F' : '1F';
    const noteStr = typeof u.note === 'string' ? u.note : '';
    const rawHeight = String(u.unitHeight ?? '-').trim().toUpperCase();
    const unitHeight = rawHeight === 'H' ? 'H' : rawHeight === 'L' ? 'L' : '-';
    const rawUpper = String(u.upper ?? '').trim().toUpperCase();
    const upper: 'X' | '/' =
      rawUpper === 'X' || rawUpper === '/' ? rawUpper : floorVal === '2F' ? '/' : 'X';
    return {
      id: `ai-u-${Date.now()}-${idx}`,
      unitNo: Number(u.unitNo) || idx + 1,
      floor: floorVal,
      roomZone: typeof u.roomZone === 'string' && u.roomZone ? u.roomZone : `Unit ${idx + 1}`,
      unitKind: normalizeKind(typeof u.unitKind === 'string' ? u.unitKind : undefined),
      size: normalizeSize(typeof u.size === 'string' ? u.size : undefined),
      unitHeight,
      upper,
      category: normalizeCategory(typeof u.category === 'string' ? u.category : undefined),
      autoSeq: idx + 1,
      seqNo: idx + 1,
      checked: false,
      status: 'Pending',
      note: noteStr,
      pinX: typeof u.pinX === 'number' ? Math.max(2, Math.min(98, u.pinX)) : 50,
      pinY: typeof u.pinY === 'number' ? Math.max(2, Math.min(98, u.pinY)) : 50,
    };
  });

  const sequencedUnits = calculateAutoSequence(mappedUnits, rules, true);

  return {
    houseCode:
      typeof parsed.houseCode === 'string' && parsed.houseCode.trim()
        ? parsed.houseCode.trim()
        : `HEIM-${new Date().toISOString().slice(0, 10)}`,
    customerName:
      typeof parsed.customerName === 'string' ? parsed.customerName : '',
    modelType:
      typeof parsed.modelType === 'string' && parsed.modelType
        ? parsed.modelType
        : 'HEIM Standard',
    platform: typeof parsed.platform === 'string' ? parsed.platform : '',
    location: typeof parsed.location === 'string' ? parsed.location : '',
    units: sequencedUnits,
  };
}

export function buildProjectFromAiResult(
  result: AiAnalysisResult,
  image1F?: string,
  image2F?: string
): HouseProject {
  return {
    id: `proj-${Date.now()}`,
    houseCode: result.houseCode,
    customerName: result.customerName,
    modelType: result.modelType,
    platform: result.platform,
    location: result.location,
    updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    floorPlan1F: image1F,
    floorPlan2F: image2F,
    units: result.units,
  };
}

/**
 * Local fallback generator when no Gemini API key is provided.
 * Creates a structured set of units mapped onto the uploaded 1F/2F images
 * and immediately runs the active Sequence Rule Engine.
 */
export function generateLocalSequenceProject(params: {
  houseCode: string;
  customerName?: string;
  unitsPerFloor: number;
  defaultSize: UnitSize;
  image1F?: string;
  image2F?: string;
  rules: SequenceRule[];
}): HouseProject {
  const { houseCode, customerName, unitsPerFloor, defaultSize, image1F, image2F, rules } = params;
  const rawUnits: UnitItem[] = [];
  let unitCounter = 1;

  const createFloorUnits = (floor: FloorLevel) => {
    const cols = 3;
    const rows = Math.ceil(unitsPerFloor / cols);
    for (let i = 0; i < unitsPerFloor; i++) {
      const col = Math.floor(i / rows);
      const row = i % rows;
      const pinX = Math.round(24 + col * 22);
      const pinY = Math.round(33 + row * 18);

      let category: UnitCategory = 'Standard';
      let roomZone = floor === '1F' ? `1F Zone ${i + 1}` : `2F Bedroom ${i + 1}`;
      if (floor === '1F' && i === unitsPerFloor - 1) {
        category = 'Entrance';
        roomZone = 'LIVING / ENTRANCE';
      } else if (floor === '1F' && i === Math.floor(unitsPerFloor / 2)) {
        category = 'Bathroom';
        roomZone = 'WC11 (Bathroom)';
      } else if (i === Math.floor(unitsPerFloor / 2) + 1) {
        category = 'Stairs';
        roomZone = floor === '1F' ? 'STAIRS UP' : 'STAIRS DN';
      } else if (floor === '2F' && i === Math.floor(unitsPerFloor / 2) - 1) {
        category = 'Bathroom';
        roomZone = 'WC21 / WC22 (Bathroom)';
      }

      rawUnits.push({
        id: `local-u-${Date.now()}-${unitCounter}`,
        unitNo: unitCounter,
        floor,
        roomZone,
        unitKind: 'Full Unit',
        size: defaultSize,
        category,
        autoSeq: unitCounter,
        seqNo: unitCounter,
        checked: false,
        status: 'Pending',
        note: '',
        pinX,
        pinY,
      });
      unitCounter++;
    }
  };

  if (image1F) createFloorUnits('1F');
  if (image2F) createFloorUnits('2F');

  const sequencedUnits = calculateAutoSequence(rawUnits, rules, true);

  const cleanCode = houseCode.trim() || `HEIM-${new Date().toISOString().slice(0, 10)}`;
  const cleanName = (customerName || '').trim();
  const displayHouseCode =
    cleanName && !cleanCode.includes(cleanName) ? `${cleanCode} - ${cleanName}` : cleanCode;

  return {
    id: `proj-${Date.now()}`,
    houseCode: displayHouseCode,
    customerName: cleanName || cleanCode,
    modelType: `SMART (${defaultSize})`,
    platform: 'SMART',
    location: '',
    updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    floorPlan1F: image1F,
    floorPlan2F: image2F,
    units: sequencedUnits,
  };
}
