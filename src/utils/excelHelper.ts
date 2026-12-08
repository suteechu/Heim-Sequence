import * as XLSX from 'xlsx';
import { FloorLevel, HouseProject, UnitHeight, UnitItem, UnitSize, UpdateSeqLog } from '../types';

/**
 * Exports both `Sequence_House 2026` and `Update SEQ` sheets into a single .xlsx workbook.
 */
export function exportSequenceWorkbook(project: HouseProject, logs: UpdateSeqLog[]): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Sequence_House 2026
  const houseRows = project.units
    .slice()
    .sort((a, b) => a.unitNo - b.unitNo)
    .map((u) => ({
      'House Code': project.houseCode,
      'Customer': project.customerName,
      'Type': project.modelType,
      'Platform': project.platform ?? '',
      'Location': project.location ?? '',
      'Floor': u.floor,
      'ลำดับ Unit': u.unitNo,
      'Room / Zone': u.roomZone,
      'ประเภท Unit': u.unitKind,
      'ขนาด (U)': u.size,
      'Unit Height': u.unitHeight ?? '-',
      'หมวดหมู่': u.category,
      'Auto SEQ': u.autoSeq,
      'ลำดับ SEQ': u.seqNo,
      'ตรวจเช็ค': u.checked ? '✔' : '',
      'สถานะ': u.status,
      'หมายเหตุ': u.note,
    }));

  const wsHouse = XLSX.utils.json_to_sheet(houseRows);
  XLSX.utils.book_append_sheet(wb, wsHouse, 'Sequence_House 2026');

  // Sheet 2: Update SEQ
  const updateRows = logs.map((l) => ({
    'House Code': l.houseCode,
    'Floor': l.floor,
    'ลำดับ Unit': l.unitNo,
    'Room / Zone': l.roomZone,
    'SEQ เดิม': l.oldSeq,
    'SEQ ใหม่': l.newSeq,
    'สถานะ': l.status,
    'ผู้แก้ไข': l.updatedBy,
    'วันที่อัปเดต': l.updatedAt,
    'หมายเหตุ': l.remark,
  }));

  const wsUpdate = XLSX.utils.json_to_sheet(updateRows);
  XLSX.utils.book_append_sheet(wb, wsUpdate, 'Update SEQ');

  const safeName = project.houseCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `Sequence_${safeName}_2026.xlsx`);
}

function normalizeUnitSize(raw: unknown): UnitSize {
  const s = String(raw ?? '').toUpperCase().replace(/[^0-9]/g, '');
  if (s === '63') return 'U63';
  if (s === '59') return 'U59';
  if (s === '54') return 'U54';
  if (s === '36') return 'U36';
  return 'U45';
}

function normalizeHeight(raw: unknown): UnitHeight {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s === 'H') return 'H';
  if (s === 'L') return 'L';
  return '-';
}

/**
 * Imports an Excel/CSV file (Sequence_House 2026 or 7-column A-G format)
 * and merges/updates the current project's units.
 */
export async function importUnitsFromExcelFile(
  file: File,
  existingUnits: UnitItem[]
): Promise<{ units: UnitItem[]; houseIdFound?: string }> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const targetSheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes('sequence_house')) ?? wb.SheetNames[0];
  const ws = wb.Sheets[targetSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

  if (rows.length === 0) {
    throw new Error('ไม่พบข้อมูลในไฟล์ Excel');
  }

  const existingByUnitNo = new Map(existingUnits.map((u) => [u.unitNo, u]));
  let houseIdFound: string | undefined;
  const importedUnits: UnitItem[] = [];

  rows.forEach((row, idx) => {
    const rawHouse = row['HOUSE ID'] ?? row['House Code'] ?? '';
    if (!houseIdFound && String(rawHouse).trim()) {
      houseIdFound = String(rawHouse).trim();
    }

    const unitNo = Number(row['Unit'] ?? row['ลำดับ Unit'] ?? idx + 1) || idx + 1;
    const seqNo = Number(row['SEQ'] ?? row['ลำดับ SEQ'] ?? idx + 1) || idx + 1;
    const rawFloor = String(row['Full/Sub'] ?? row['Floor'] ?? row['ชั้น'] ?? '').toUpperCase();
    const rawUpper = String(row['Upper'] ?? '').trim();
    const floor: FloorLevel =
      rawFloor.includes('2') || rawUpper === '/' ? '2F' : '1F';

    const size = normalizeUnitSize(row['Unit Size'] ?? row['ขนาด (U)'] ?? row['ขนาด']);
    const unitHeight = normalizeHeight(row['Unit Height'] ?? row['สูง']);
    const prev = existingByUnitNo.get(unitNo);

    importedUnits.push({
      id: prev?.id ?? `imp-u-${Date.now()}-${idx}`,
      unitNo,
      floor,
      roomZone: String(row['Room / Zone'] ?? prev?.roomZone ?? `Unit ${unitNo}`),
      unitKind:
        String(row['ประเภท Unit'] ?? prev?.unitKind ?? '').toLowerCase().includes('sub')
          ? 'Sub Unit'
          : 'Full Unit',
      size,
      unitHeight,
      category: prev?.category ?? 'Standard',
      autoSeq: seqNo,
      seqNo,
      checked: String(row['ตรวจเช็ค'] ?? '').includes('✔') || (prev?.checked ?? false),
      status: prev?.status ?? 'Updated',
      note: String(row['หมายเหตุ'] ?? prev?.note ?? ''),
      pinX: prev?.pinX ?? 24 + (idx % 3) * 22,
      pinY: prev?.pinY ?? 28 + (Math.floor(idx / 3) % 4) * 18,
    });
  });

  return { units: importedUnits, houseIdFound };
}
