import React, { useMemo, useRef, useState } from 'react';
import {
  FloorLevel,
  HouseProject,
  SequenceMode,
  UnitCategory,
  UnitHeight,
  UnitItem,
  UnitKind,
  UnitSize,
} from '../types';
import { FloorPlanPanel } from './FloorPlanPanel';
import { importUnitsFromExcelFile } from '../utils/excelHelper';
import {
  AlertTriangle,
  Check,
  Copy,
  Database,
  FileCode2,
  FileUp,
  GripVertical,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Eye,
  EyeOff,
} from 'lucide-react';

interface SequenceHouseViewProps {
  project: HouseProject;
  seqMode: SequenceMode;
  onChangeSeqMode: (mode: SequenceMode) => void;
  onUpdateProject: (updated: HouseProject) => void;
  onAutoSequence: () => void;
  onSeqManualChange: (unit: UnitItem, newSeq: number) => void;
  onUpdatePin: (unitId: string, x: number, y: number) => void;
  onUploadFloorPlan: (floor: FloorLevel, dataUrl: string) => void;
}

const SIZES: UnitSize[] = ['U36', 'U45', 'U54', 'U59', 'U63'];
const HEIGHTS: Array<{ value: UnitHeight; label: string }> = [
  { value: '-', label: '-' },
  { value: 'H', label: 'H' },
  { value: 'L', label: 'L' },
];
const KINDS: UnitKind[] = ['Full Unit', 'Sub Unit'];
const CATEGORIES: UnitCategory[] = ['Entrance', 'Void', 'Stairs', 'Bathroom', 'Standard'];

export const SequenceHouseView: React.FC<SequenceHouseViewProps> = ({
  project,
  seqMode,
  onChangeSeqMode,
  onUpdateProject,
  onAutoSequence,
  onSeqManualChange,
  onUpdatePin,
  onUploadFloorPlan,
}) => {
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(
    project.units[0]?.id ?? null
  );
  const [showFloorPlan, setShowFloorPlan] = useState(true);
  const [viewMode, setViewMode] = useState<'plan' | 'excel' | 'summary'>('plan');
  const [compactTable, setCompactTable] = useState(true);
  const [sortBy, setSortBy] = useState<'unitNo' | 'seqNo'>('seqNo');
  const [copiedType, setCopiedType] = useState<'header' | 'data' | 'sql' | 'summary' | 'summary_dl' | null>(null);
  const [draggedUnitId, setDraggedUnitId] = useState<string | null>(null);
  const [dragOverUnitId, setDragOverUnitId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [bomLoading, setBomLoading] = useState(false);
  const [bomNotice, setBomNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);

  // Check duplicate & missing SEQ numbers (1..N)
  const { duplicateSeqSet, duplicateSeqs, missingSeqs } = useMemo(() => {
    const counts = new Map<number, number>();
    for (const u of project.units) {
      counts.set(u.seqNo, (counts.get(u.seqNo) ?? 0) + 1);
    }
    const dups: number[] = [];
    const dupSet = new Set<number>();
    counts.forEach((cnt, seq) => {
      if (cnt > 1) {
        dups.push(seq);
        dupSet.add(seq);
      }
    });
    const missing: number[] = [];
    for (let i = 1; i <= project.units.length; i++) {
      if (!counts.has(i)) missing.push(i);
    }
    dups.sort((a, b) => a - b);
    return { duplicateSeqSet: dupSet, duplicateSeqs: dups, missingSeqs: missing };
  }, [project.units]);

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      const { units, houseIdFound } = await importUnitsFromExcelFile(file, project.units);
      onUpdateProject({
        ...project,
        houseCode: houseIdFound ? houseIdFound : project.houseCode,
        units,
      });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'ไม่สามารถนำเข้าไฟล์ Excel ได้');
    }
  };

  const extractHouseId = (code: string): string => {
    const firstToken = code.trim().split(/[\s-]+/)[0];
    return firstToken || code.trim();
  };

  const copyTextToClipboard = async (
    text: string,
    type: 'header' | 'data' | 'sql' | 'summary'
  ) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedType(type);
    window.setTimeout(() => setCopiedType(null), 2000);
  };

  const handleCopyForExcel = async (includeHeader: boolean) => {
    const houseId = extractHouseId(project.houseCode);
    const rowsBySeq = [...project.units].sort((a, b) => a.seqNo - b.seqNo);
    const lines = rowsBySeq.map((u) => {
      const unitSizeNum = u.size.replace(/^U/i, '');
      const floorNum = u.floor === '2F' ? '2' : '1';
      const kindChar = u.unitKind === 'Sub Unit' ? 'S' : 'F';
      const fullSubCode = `${floorNum}${kindChar}`;
      const unitHeightVal = u.unitHeight ?? '-';
      const upperMark = u.upper ?? (u.floor === '2F' ? '/' : 'X');
      return `${houseId}\t${u.seqNo}\t${u.unitNo}\t${unitSizeNum}\t${fullSubCode}\t${unitHeightVal}\t${upperMark}`;
    });
    if (includeHeader) {
      lines.unshift('HOUSE ID\tSEQ\tUnit\tUnit Size\tFull/Sub\tUnit Height\tUpper');
    }
    await copyTextToClipboard(lines.join('\n'), includeHeader ? 'header' : 'data');
  };

  const handleCopySql = async () => {
    const houseId = extractHouseId(project.houseCode);
    const rowsBySeq = [...project.units].sort((a, b) => a.seqNo - b.seqNo);
    const statements = rowsBySeq.map((u) => {
      const unitNoStr = String(u.unitNo).padStart(2, '0');
      const ketaSize = u.size.replace(/^U/i, '');
      const tumaSize = u.unitKind === 'Sub Unit' ? 'S' : 'F';
      return `UPDATE unit_info SET seqno = ${u.seqNo}, keta_size = ${ketaSize}, tuma_size = '${tumaSize}' WHERE house_id = '${houseId}' AND unit_no = '${unitNoStr}';`;
    });
    await copyTextToClipboard(statements.join('\n'), 'sql');
  };

  const renderSummary4RowsCanvas = (): HTMLCanvasElement => {
    const rowsBySeq = [...project.units].sort((a, b) => a.seqNo - b.seqNo);
    const totalGroups = Math.max(1, Math.ceil(rowsBySeq.length / 5));
    const totalSlots = totalGroups * 5;
    const houseId = extractHouseId(project.houseCode);
    const displayLabel = project.customerName
      ? `${project.customerName}-${houseId}`
      : project.houseCode;

    const scale = 3; // 3x HiDPI crisp PNG
    const rowH = 26;
    const cellW = 32;
    const padOuter = 4;

    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');
    let labelColW = 240;
    if (mCtx) {
      mCtx.font = 'bold 12px "Consolas", "Courier New", monospace';
      const w1 = mCtx.measureText(displayLabel).width;
      mCtx.font = '12px "Consolas", "Courier New", monospace';
      const w2 = mCtx.measureText('Upper -> X=Cancel : /=Install>').width;
      labelColW = Math.max(220, Math.ceil(Math.max(w1, w2)) + 24);
    }

    const tableW = labelColW + totalSlots * cellW;
    const tableH = rowH * 4;
    const canvas = document.createElement('canvas');
    canvas.width = (tableW + padOuter * 2) * scale;
    canvas.height = (tableH + padOuter * 2) * scale;

    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    ctx.scale(scale, scale);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, tableW + padOuter * 2, tableH + padOuter * 2);

    const ox = padOuter;
    const oy = padOuter;

    const labels = [
      displayLabel,
      'Size Unit ------------------>',
      'Size Full/Sub -------------->',
      'Upper -> X=Cancel : /=Install>',
    ];

    // Draw cells & text
    for (let r = 0; r < 4; r++) {
      const y = oy + r * rowH;
      // Label cell
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(ox, y, labelColW, rowH);
      ctx.fillStyle = '#111111';
      ctx.font =
        r === 0
          ? 'bold 12px "Consolas", "Courier New", monospace'
          : '12px "Consolas", "Courier New", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(labels[r], ox + labelColW - 8, y + rowH / 2 + 0.5);

      // Value cells
      for (let c = 0; c < totalSlots; c++) {
        const x = ox + labelColW + c * cellW;
        const u = rowsBySeq[c];
        if (!u) {
          ctx.fillStyle = '#808080';
          ctx.fillRect(x, y, cellW, rowH);
          continue;
        }
        let val = '';
        if (r === 0) {
          val = u.unitHeight && u.unitHeight !== '-' ? `${u.unitHeight}${u.unitNo}` : String(u.unitNo);
        } else if (r === 1) {
          val = u.size.replace(/^U/i, '');
        } else if (r === 2) {
          const floorNum = u.floor === '2F' ? '2' : '1';
          const kindChar = u.unitKind === 'Sub Unit' ? 'S' : 'F';
          val = `${floorNum}${kindChar}`;
        } else {
          val = u.upper ?? (u.floor === '2F' ? '/' : 'X');
        }
        ctx.fillStyle = '#111111';
        ctx.font =
          r === 0
            ? 'bold 12px "Consolas", "Courier New", monospace'
            : '12px "Consolas", "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(val, x + cellW / 2, y + rowH / 2 + 0.5);
      }
    }

    // Inner grid lines
    ctx.strokeStyle = '#666666';
    ctx.lineWidth = 1;
    for (let r = 1; r < 4; r++) {
      ctx.beginPath();
      ctx.moveTo(ox, oy + r * rowH);
      ctx.lineTo(ox + tableW, oy + r * rowH);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(ox + labelColW, oy);
    ctx.lineTo(ox + labelColW, oy + tableH);
    ctx.stroke();
    for (let c = 1; c < totalSlots; c++) {
      const x = ox + labelColW + c * cellW;
      ctx.beginPath();
      ctx.moveTo(x, oy);
      ctx.lineTo(x, oy + tableH);
      ctx.stroke();
    }

    // Thick black outer border around the 4 rows
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(ox, oy, tableW, tableH);

    return canvas;
  };

  const handleCopySummaryPng = async (downloadOnly = false) => {
    const canvas = renderSummary4RowsCanvas();
    const safeCode = extractHouseId(project.houseCode).replace(/[^a-zA-Z0-9_-]/g, '_');

    const triggerDownload = () => {
      const link = document.createElement('a');
      link.download = `${safeCode}_Summary_4Rows.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      setCopiedType('summary_dl');
      window.setTimeout(() => setCopiedType(null), 2200);
    };

    if (downloadOnly) {
      triggerDownload();
      return;
    }

    canvas.toBlob(async (blob) => {
      if (!blob) {
        triggerDownload();
        return;
      }
      try {
        if (navigator.clipboard && 'ClipboardItem' in window) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          setCopiedType('summary');
          window.setTimeout(() => setCopiedType(null), 2200);
          return;
        }
      } catch {
        // Fallback to download if clipboard image write is unavailable
      }
      triggerDownload();
    }, 'image/png');
  };

  const handleUpdateBomSql = async () => {
    const houseId = extractHouseId(project.houseCode);
    const rowsBySeq = [...project.units].sort((a, b) => a.seqNo - b.seqNo);
    if (duplicateSeqs.length > 0 || missingSeqs.length > 0) {
      const proceedWithWarn = window.confirm(
        `พบเลข SEQ ผิดปกติ (ซ้ำ: ${duplicateSeqs.join(', ') || '-'} / ข้าม: ${missingSeqs.join(', ') || '-'})\nยังต้องการอัปเดตเข้า BOM (ssic) หรือไม่?`
      );
      if (!proceedWithWarn) return;
    } else {
      const ok = window.confirm(
        `ยืนยัน Update SEQ TO BOM V.2?\nHouse ID: ${houseId}\nจำนวน: ${rowsBySeq.length} Units`
      );
      if (!ok) return;
    }

    setBomNotice(null);
    setBomLoading(true);
    try {
      const payload = {
        houseId,
        units: rowsBySeq.map((u) => ({
          seqNo: u.seqNo,
          unitNo: u.unitNo,
          ketaSize: Number(u.size.replace(/^U/i, '')),
          tumaSize: u.unitKind === 'Sub Unit' ? 'S' : 'F',
        })),
      };
      const res = await fetch('http://localhost:3001/api/update-seq-bom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setBomNotice({
        ok: true,
        text: `อัปเดต BOM สำเร็จ! (${data.houseId}: ส่ง ${data.totalUnits} Units, อัปเดตใน DB ${data.updatedRows} แถว)`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อ Local BOM API';
      setBomNotice({
        ok: false,
        text: `เชื่อมต่อ Local BOM API (localhost:3001) ไม่สำเร็จ: ${msg} — กรุณารัน "npm run api" ในเครื่อง หรือใช้ปุ่ม "Copy SQL"`,
      });
    } finally {
      setBomLoading(false);
    }
  };

  const sortedUnits = [...project.units].sort((a, b) =>
    sortBy === 'unitNo' ? a.unitNo - b.unitNo : a.seqNo - b.seqNo
  );

  const totalUnits = project.units.length;
  const verifiedCount = project.units.filter((u) => u.checked).length;

  const updateUnitField = <K extends keyof UnitItem>(
    unitId: string,
    field: K,
    value: UnitItem[K]
  ) => {
    const nextUnits = project.units.map((u) =>
      u.id === unitId ? { ...u, [field]: value } : u
    );
    onUpdateProject({ ...project, units: nextUnits });
  };

  const handleAddUnit = () => {
    const maxNo = project.units.reduce((m, u) => Math.max(m, u.unitNo), 0);
    const nextNo = maxNo + 1;
    const newUnit: UnitItem = {
      id: `u-${Date.now()}`,
      unitNo: nextNo,
      floor: nextNo <= 10 ? '1F' : '2F',
      roomZone: 'New Room / Zone',
      unitKind: 'Full Unit',
      size: 'U54',
      category: 'Standard',
      autoSeq: nextNo,
      seqNo: nextNo,
      checked: false,
      status: 'Pending',
      note: '',
      pinX: 50,
      pinY: 50,
    };
    onUpdateProject({ ...project, units: [...project.units, newUnit] });
    setSelectedUnitId(newUnit.id);
  };

  const handleDeleteUnit = (unitId: string) => {
    onUpdateProject({
      ...project,
      units: project.units.filter((u) => u.id !== unitId),
    });
  };

  const handleRowDrop = (targetUnitId: string) => {
    if (!draggedUnitId || draggedUnitId === targetUnitId) {
      setDraggedUnitId(null);
      setDragOverUnitId(null);
      return;
    }
    const seqOrdered = [...project.units].sort((a, b) => a.seqNo - b.seqNo);
    const draggedUnit = seqOrdered.find((u) => u.id === draggedUnitId);
    const targetUnit = seqOrdered.find((u) => u.id === targetUnitId);
    if (!draggedUnit || !targetUnit || draggedUnit.checked || targetUnit.checked) {
      setDraggedUnitId(null);
      setDragOverUnitId(null);
      return;
    }

    // Only reorder unlocked (unchecked) units while keeping checked units fixed in place
    const unlockedSlots: number[] = [];
    const unlockedUnits: UnitItem[] = [];
    seqOrdered.forEach((u, idx) => {
      if (!u.checked) {
        unlockedSlots.push(idx);
        unlockedUnits.push(u);
      }
    });

    const fromUnlockedIdx = unlockedUnits.findIndex((u) => u.id === draggedUnitId);
    const toUnlockedIdx = unlockedUnits.findIndex((u) => u.id === targetUnitId);
    if (fromUnlockedIdx === -1 || toUnlockedIdx === -1) return;

    const [moved] = unlockedUnits.splice(fromUnlockedIdx, 1);
    unlockedUnits.splice(toUnlockedIdx, 0, moved);

    const nextOrder = [...seqOrdered];
    unlockedSlots.forEach((slotIdx, i) => {
      nextOrder[slotIdx] = unlockedUnits[i];
    });

    const newSeqById = new Map<string, number>();
    nextOrder.forEach((item, idx) => newSeqById.set(item.id, idx + 1));

    const nextUnits = project.units.map((u) => ({
      ...u,
      seqNo: u.checked ? u.seqNo : (newSeqById.get(u.id) ?? u.seqNo),
      status: u.id === draggedUnitId ? ('Updated' as const) : u.status,
    }));

    onUpdateProject({ ...project, units: nextUnits });
    setDraggedUnitId(null);
    setDragOverUnitId(null);
  };

  return (
    <div className="space-y-3">
      {/* Compact Action Bar — Japandi */}
      <div className="bg-[#FCFBF8] rounded-2xl border border-[#E5E0D8] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <span className="text-sm font-bold text-[#2C2A27]">{project.houseCode}</span>
            <span className="ml-2 text-xs text-[#8A847B]">
              {totalUnits} Units • เช็คแล้ว {verifiedCount}/{totalUnits}
            </span>
          </div>

          <div className="inline-flex rounded-xl bg-[#EFECE5] p-0.5 text-xs">
            <button
              onClick={() => setViewMode('plan')}
              className={`px-2.5 py-1 font-medium rounded-lg transition ${
                viewMode === 'plan' ? 'bg-[#FCFBF8] text-[#2C2A27] shadow-sm' : 'text-[#78736A]'
              }`}
            >
              แปลน + ตาราง
            </button>
            <button
              onClick={() => setViewMode('excel')}
              className={`px-2.5 py-1 font-medium rounded-lg transition ${
                viewMode === 'excel' ? 'bg-[#4A6155] text-white shadow-sm' : 'text-[#78736A]'
              }`}
            >
              โหมด Excel (A–G)
            </button>
            <button
              onClick={() => setViewMode('summary')}
              className={`px-2.5 py-1 font-medium rounded-lg transition ${
                viewMode === 'summary' ? 'bg-[#B57C4A] text-white shadow-sm' : 'text-[#78736A]'
              }`}
            >
              สรุป 4 แถว (Group)
            </button>
          </div>

          <div className="inline-flex rounded-xl bg-[#EFECE5] p-0.5 text-xs">
            <button
              onClick={() => setSortBy('unitNo')}
              className={`px-2.5 py-1 font-medium rounded-lg transition ${
                sortBy === 'unitNo' ? 'bg-[#FCFBF8] text-[#2C2A27] shadow-sm' : 'text-[#78736A]'
              }`}
            >
              เรียง Unit
            </button>
            <button
              onClick={() => setSortBy('seqNo')}
              className={`px-2.5 py-1 font-medium rounded-lg transition ${
                sortBy === 'seqNo' ? 'bg-[#FCFBF8] text-[#2C2A27] shadow-sm' : 'text-[#78736A]'
              }`}
            >
              เรียง SEQ
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mode + Auto Sequence */}
          <div className="inline-flex items-center rounded-xl border border-[#DDD7CC] bg-[#F7F5F0] p-0.5">
            <button
              onClick={() => onChangeSeqMode('standard')}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition ${
                seqMode === 'standard'
                  ? 'bg-[#FCFBF8] text-[#2C2A27] shadow-sm'
                  : 'text-[#78736A] hover:text-[#2C2A27]'
              }`}
            >
              มาตรฐาน
            </button>
            <button
              onClick={() => onChangeSeqMode('bathroom_first')}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition ${
                seqMode === 'bathroom_first'
                  ? 'bg-[#4A6155] text-white shadow-sm'
                  : 'text-[#78736A] hover:text-[#2C2A27]'
              }`}
            >
              ห้องน้ำก่อน
            </button>
            <button
              onClick={onAutoSequence}
              className="ml-1 inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-[#3A3834] text-[#F7F5F0] hover:bg-[#2C2A27] transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              จัด SEQ
            </button>
          </div>

          {/* Primary Copy Excel */}
          <button
            onClick={() => handleCopyForExcel(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#4A6155] text-white hover:bg-[#3D5247] transition"
            title="คัดลอก 7 คอลัมน์ (HOUSE ID | SEQ | Unit | Size | Floor | Height | Upper) ไปวางใน Excel"
          >
            <Copy className="w-3.5 h-3.5" />
            {copiedType === 'data' ? 'คัดลอกแล้ว ✔' : 'Copy ลง Excel'}
          </button>

          <button
            onClick={() => handleCopyForExcel(true)}
            className="px-2.5 py-1.5 rounded-xl text-xs font-medium border border-[#DDD7CC] bg-[#FCFBF8] text-[#666159] hover:bg-[#F3EFE8] transition"
            title="คัดลอกพร้อมแถวหัวตาราง"
          >
            {copiedType === 'header' ? '✔' : '+ หัวตาราง'}
          </button>

          <button
            onClick={handleCopySql}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-[#DDD7CC] bg-[#FCFBF8] text-[#4A463F] hover:bg-[#F3EFE8] transition"
            title="คัดลอกคำสั่ง SQL UPDATE unit_info สำหรับฐานข้อมูล ssic"
          >
            <FileCode2 className="w-3.5 h-3.5 text-[#4A6155]" />
            {copiedType === 'sql' ? 'คัดลอก SQL ✔' : 'Copy SQL'}
          </button>

          <button
            onClick={handleUpdateBomSql}
            disabled={bomLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#B57C4A] text-white hover:bg-[#A36D3E] disabled:opacity-60 transition"
            title="อัปเดต SEQ เข้า SQL Server (ssic.dbo.unit_info) ผ่าน Local BOM API"
          >
            {bomLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Database className="w-3.5 h-3.5" />
            )}
            Update BOM
          </button>

          <button
            onClick={() => excelInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-[#DDD7CC] bg-[#FCFBF8] text-[#4A463F] hover:bg-[#F3EFE8] transition"
            title="นำเข้าข้อมูลจากไฟล์ Excel (.xlsx / .csv) กลับเข้าเว็บ"
          >
            <FileUp className="w-3.5 h-3.5 text-[#B57C4A]" />
            Import Excel
          </button>
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={handleImportExcel}
          />

          <button
            onClick={handleAddUnit}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-[#DDD7CC] bg-[#FCFBF8] text-[#4A463F] hover:bg-[#F3EFE8] transition"
            title="เพิ่ม Unit ใหม่"
          >
            <Plus className="w-3.5 h-3.5" />
            Unit
          </button>

          <button
            onClick={() => setCompactTable((v) => !v)}
            className="px-2.5 py-1.5 rounded-xl text-xs font-medium border border-[#DDD7CC] bg-[#FCFBF8] text-[#666159] hover:bg-[#F3EFE8] transition"
            title={compactTable ? 'แสดงคอลัมน์เต็ม' : 'ย่อตาราง'}
          >
            {compactTable ? 'คอลัมน์เต็ม' : 'ย่อตาราง'}
          </button>

          <button
            onClick={() => setShowFloorPlan((v) => !v)}
            className="p-1.5 rounded-xl border border-[#DDD7CC] bg-[#FCFBF8] text-[#666159] hover:bg-[#F3EFE8] transition"
            title={showFloorPlan ? 'ซ่อนแปลน' : 'แสดงแปลน'}
          >
            {showFloorPlan ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* SEQ Validation / Import Error Banner */}
      {(duplicateSeqs.length > 0 || missingSeqs.length > 0) && (
        <div className="rounded-2xl border border-[#D99B66] bg-[#FDF5EC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#8C4A1C]">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-[#C26A2B] shrink-0" />
            <span>
              พบความผิดปกติของลำดับ SEQ:
              {duplicateSeqs.length > 0 && (
                <span className="ml-2 font-bold">
                  SEQ ซ้ำ ({duplicateSeqs.join(', ')})
                </span>
              )}
              {missingSeqs.length > 0 && (
                <span className="ml-2 font-bold">
                  เลขกระโดด/ข้าม ({missingSeqs.join(', ')})
                </span>
              )}
            </span>
          </div>
          <span className="text-[11px] text-[#9E5B2B]">
            กรุณาตรวจสอบก่อนกด Copy ลง Excel
          </span>
        </div>
      )}

      {importError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          {importError}
        </div>
      )}

      {bomNotice && (
        <div
          className={`rounded-2xl border px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2 ${
            bomNotice.ok
              ? 'border-[#B8CEC1] bg-[#EBF1ED] text-[#354E41]'
              : 'border-[#D99B66] bg-[#FDF5EC] text-[#8C4A1C]'
          }`}
        >
          <span>{bomNotice.text}</span>
          <button
            type="button"
            onClick={() => setBomNotice(null)}
            className="text-xs underline opacity-75 hover:opacity-100"
          >
            ปิด
          </button>
        </div>
      )}

      {/* Main Content: Summary Tab OR Excel A-G Tab OR Plan + Table Split View */}
      {viewMode === 'summary' ? (
        (() => {
          const rowsBySeq = [...project.units].sort((a, b) => a.seqNo - b.seqNo);
          const totalGroups = Math.max(1, Math.ceil(rowsBySeq.length / 5));
          const totalSlots = totalGroups * 5;
          const houseId = extractHouseId(project.houseCode);
          const displayLabel = project.customerName
            ? `${project.customerName}-${houseId}`
            : project.houseCode;

          return (
            <div className="bg-[#FCFBF8] rounded-2xl border border-[#E5E0D8] overflow-hidden">
              <div className="px-4 py-2.5 bg-[#F5F2EB] border-b border-[#E5E0D8] flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#2C2A27]">
                  ตารางสรุปแนวนอน (Group-1 ถึง Group-{totalGroups} • ช่องไฟแบบ Excel แถว 446–449)
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopySummaryPng(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#4A6155] text-white hover:bg-[#3D5247] transition"
                    title="คัดลอกตารางสรุป 4 แถว (กรอบหนา) เป็นรูปภาพ PNG ลง Clipboard"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedType === 'summary' ? 'คัดลอกรูป PNG แล้ว ✔' : 'Copy สรุป 4 แถว (PNG)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopySummaryPng(true)}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-medium border border-[#DDD7CC] bg-[#FCFBF8] text-[#4A463F] hover:bg-[#EFECE5] transition"
                    title="ดาวน์โหลดไฟล์รูปภาพ .PNG"
                  >
                    {copiedType === 'summary_dl' ? 'บันทึกแล้ว ✔' : 'บันทึก .PNG'}
                  </button>
                </div>
              </div>

              <div className="p-4 overflow-x-auto bg-white">
                <table className="w-auto text-[11px] leading-tight text-center border-collapse font-mono">
                  <thead>
                    {/* Group Header Row */}
                    <tr className="bg-[#D9D9D9] text-slate-900">
                      <th className="px-2 py-1 border border-slate-500 text-left"></th>
                      {Array.from({ length: totalGroups }, (_, gIdx) => (
                        <th
                          key={gIdx}
                          colSpan={5}
                          className="px-1 py-1 border border-slate-500 font-bold"
                        >
                          Group-{gIdx + 1}
                        </th>
                      ))}
                    </tr>
                    {/* Sequence Number Row */}
                    <tr>
                      <th className="px-2 py-1 border border-slate-500 bg-[#FFFFCC] text-[#0000CC] font-bold text-left whitespace-nowrap">
                        House Name -&gt;NO.Sequence
                      </th>
                      {Array.from({ length: totalSlots }, (_, idx) => {
                        const groupIdx = Math.floor(idx / 5);
                        const isEvenGroup = groupIdx % 2 === 0;
                        return (
                          <th
                            key={idx}
                            className={`px-1.5 py-1 border border-slate-500 font-bold text-[#0000CC] w-7 min-w-[28px] ${
                              isEvenGroup ? 'bg-[#00B0F0]' : 'bg-[#FFFF00]'
                            }`}
                          >
                            {idx + 1}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="bg-white text-slate-900 border-[2.5px] border-black">
                    {/* Row 1: House Name + Unit No */}
                    <tr>
                      <td className="px-2 py-1 border border-slate-500 font-bold text-right whitespace-nowrap">
                        {displayLabel}
                      </td>
                      {Array.from({ length: totalSlots }, (_, idx) => {
                        const u = rowsBySeq[idx];
                        if (!u) {
                          return (
                            <td
                              key={idx}
                              className="px-1 py-1 border border-slate-500 bg-[#808080]"
                            />
                          );
                        }
                        return (
                          <td key={u.id} className="px-1 py-1 border border-slate-500 font-bold">
                            {u.unitHeight && u.unitHeight !== '-'
                              ? `${u.unitHeight}${u.unitNo}`
                              : u.unitNo}
                          </td>
                        );
                      })}
                    </tr>
                    {/* Row 2: Size Unit */}
                    <tr>
                      <td className="px-2 py-1 border border-slate-500 text-right whitespace-nowrap">
                        Size Unit ------------------&gt;
                      </td>
                      {Array.from({ length: totalSlots }, (_, idx) => {
                        const u = rowsBySeq[idx];
                        if (!u) {
                          return (
                            <td
                              key={idx}
                              className="px-1 py-1 border border-slate-500 bg-[#808080]"
                            />
                          );
                        }
                        return (
                          <td key={u.id} className="px-1 py-1 border border-slate-500">
                            {u.size.replace(/^U/i, '')}
                          </td>
                        );
                      })}
                    </tr>
                    {/* Row 3: Size Full/Sub */}
                    <tr>
                      <td className="px-2 py-1 border border-slate-500 text-right whitespace-nowrap">
                        Size Full/Sub --------------&gt;
                      </td>
                      {Array.from({ length: totalSlots }, (_, idx) => {
                        const u = rowsBySeq[idx];
                        if (!u) {
                          return (
                            <td
                              key={idx}
                              className="px-1 py-1 border border-slate-500 bg-[#808080]"
                            />
                          );
                        }
                        const floorNum = u.floor === '2F' ? '2' : '1';
                        const kindChar = u.unitKind === 'Sub Unit' ? 'S' : 'F';
                        return (
                          <td key={u.id} className="px-1 py-1 border border-slate-500">
                            {floorNum}
                            {kindChar}
                          </td>
                        );
                      })}
                    </tr>
                    {/* Row 4: Upper */}
                    <tr>
                      <td className="px-2 py-1 border border-slate-500 text-right whitespace-nowrap">
                        Upper -&gt; X=Cancel : /=Install&gt;
                      </td>
                      {Array.from({ length: totalSlots }, (_, idx) => {
                        const u = rowsBySeq[idx];
                        if (!u) {
                          return (
                            <td
                              key={idx}
                              className="px-1 py-1 border border-slate-500 bg-[#808080]"
                            />
                          );
                        }
                        return (
                          <td key={u.id} className="px-1 py-1 border border-slate-500">
                            {u.upper ?? (u.floor === '2F' ? '/' : 'X')}
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()
      ) : viewMode === 'excel' ? (
        <div className="bg-[#FCFBF8] rounded-2xl border border-[#E5E0D8] overflow-hidden">
          <div className="overflow-x-auto max-h-[700px]">
            <table className="w-full text-xs text-center border-collapse">
              <thead className="bg-[#6B6B6B] text-white sticky top-0 z-10">
                <tr>
                  <th className="w-8 px-1 py-2.5 border-r border-white/20"></th>
                  <th className="px-3 py-2.5 font-semibold border-r border-white/20">HOUSE ID</th>
                  <th className="px-3 py-2.5 font-semibold border-r border-white/20 w-20">SEQ</th>
                  <th className="px-3 py-2.5 font-semibold border-r border-white/20 w-20">Unit</th>
                  <th className="px-3 py-2.5 font-semibold border-r border-white/20 w-28">Unit Size</th>
                  <th className="px-3 py-2.5 font-semibold border-r border-white/20 w-28">Full/Sub</th>
                  <th className="px-3 py-2.5 font-semibold border-r border-white/20 w-28">Unit Height</th>
                  <th className="px-3 py-2.5 font-semibold border-r border-white/20 w-24">Upper</th>
                  <th className="px-3 py-2.5 font-semibold bg-[#4A463F] text-[#F7F5F0] w-32">
                    หมวดหมู่
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E0D8] bg-white">
                {[...project.units]
                  .sort((a, b) => a.seqNo - b.seqNo)
                  .map((u) => {
                    const houseId = extractHouseId(project.houseCode);
                    const sizeNum = u.size.replace(/^U/i, '');
                    const sizeBg =
                      sizeNum === '63'
                        ? 'bg-[#FFC000] text-slate-900'
                        : sizeNum === '59'
                        ? 'bg-[#F4B084] text-slate-900'
                        : sizeNum === '54'
                        ? 'bg-[#A9D08E] text-slate-900'
                        : sizeNum === '45'
                        ? 'bg-[#00B050] text-slate-900'
                        : 'bg-[#00B0F0] text-slate-900';
                    const floorNum = u.floor === '2F' ? '2' : '1';
                    const kindChar = u.unitKind === 'Sub Unit' ? 'S' : 'F';
                    const fullSubCode = `${floorNum}${kindChar}`;
                    const upperMark = u.upper ?? (u.floor === '2F' ? '/' : 'X');
                    const isDragOver =
                      u.id === dragOverUnitId && draggedUnitId !== u.id && !u.checked;

                    return (
                      <tr
                        key={u.id}
                        draggable={!u.checked}
                        onDragStart={() => {
                          if (!u.checked) setDraggedUnitId(u.id);
                        }}
                        onDragOver={(e) => {
                          if (u.checked) return;
                          e.preventDefault();
                          setDragOverUnitId(u.id);
                        }}
                        onDragLeave={() => {
                          if (dragOverUnitId === u.id) setDragOverUnitId(null);
                        }}
                        onDrop={(e) => {
                          if (u.checked) return;
                          e.preventDefault();
                          handleRowDrop(u.id);
                        }}
                        onDragEnd={() => {
                          setDraggedUnitId(null);
                          setDragOverUnitId(null);
                        }}
                        className={`transition-colors ${
                          isDragOver
                            ? 'border-t-2 border-t-[#4A6155] bg-[#EBF1ED]'
                            : u.checked
                            ? 'bg-emerald-50/30'
                            : 'hover:bg-[#F7F5F0]'
                        }`}
                      >
                        <td
                          className={`px-1 py-1.5 border-r border-[#E5E0D8] text-center ${
                            u.checked
                              ? 'text-[#4A6155] cursor-not-allowed'
                              : 'text-slate-400 hover:text-[#4A6155] cursor-grab active:cursor-grabbing'
                          }`}
                          title={
                            u.checked
                              ? 'ล็อกแล้ว (เช็ค ✔ แล้ว ย้ายไม่ได้)'
                              : 'ลากขึ้น-ลงเพื่อสลับลำดับ SEQ'
                          }
                        >
                          {u.checked ? (
                            <Lock className="w-3.5 h-3.5 mx-auto" />
                          ) : (
                            <GripVertical className="w-3.5 h-3.5 mx-auto" />
                          )}
                        </td>
                        <td className="px-3 py-1.5 font-medium text-slate-800 border-r border-[#E5E0D8] text-left">
                          {houseId}
                        </td>
                        <td className="px-2 py-1 border-r border-[#E5E0D8]">
                          <input
                            type="number"
                            min={1}
                            disabled={u.checked}
                            value={u.seqNo}
                            onChange={(e) => onSeqManualChange(u, Number(e.target.value) || 1)}
                            className={`w-12 text-center font-semibold rounded py-0.5 outline-none ${
                              duplicateSeqSet.has(u.seqNo)
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-transparent focus:bg-[#F7F5F0]'
                            }`}
                          />
                        </td>
                        <td className="px-3 py-1.5 font-semibold text-slate-900 border-r border-[#E5E0D8]">
                          {u.unitNo}
                        </td>
                        <td className={`px-2 py-1 font-bold border-r border-[#E5E0D8] ${sizeBg}`}>
                          <select
                            value={u.size}
                            onChange={(e) =>
                              updateUnitField(u.id, 'size', e.target.value as UnitSize)
                            }
                            className="bg-transparent font-bold text-center outline-none cursor-pointer w-full"
                          >
                            {SIZES.map((s) => (
                              <option key={s} value={s} className="bg-white text-slate-900">
                                {s.replace(/^U/i, '')}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-1 font-bold text-[#7030A0] border-r border-[#E5E0D8]">
                          <select
                            value={fullSubCode}
                            onChange={(e) => {
                              const val = e.target.value;
                              const nextFloor: FloorLevel = val.startsWith('2') ? '2F' : '1F';
                              const nextKind: UnitKind = val.endsWith('S')
                                ? 'Sub Unit'
                                : 'Full Unit';
                              const nextUnits = project.units.map((item) =>
                                item.id === u.id
                                  ? { ...item, floor: nextFloor, unitKind: nextKind }
                                  : item
                              );
                              onUpdateProject({ ...project, units: nextUnits });
                            }}
                            className="bg-transparent font-bold text-[#7030A0] text-center outline-none cursor-pointer"
                          >
                            <option value="1F">1F</option>
                            <option value="2F">2F</option>
                            <option value="1S">1S</option>
                            <option value="2S">2S</option>
                          </select>
                        </td>
                        <td className="px-2 py-1 border-r border-[#E5E0D8]">
                          <select
                            value={u.unitHeight ?? '-'}
                            onChange={(e) =>
                              updateUnitField(u.id, 'unitHeight', e.target.value as UnitHeight)
                            }
                            className="bg-transparent font-medium text-slate-800 text-center outline-none cursor-pointer"
                          >
                            {HEIGHTS.map((h) => (
                              <option key={h.value} value={h.value}>
                                {h.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-1 font-semibold text-slate-800 border-r border-[#E5E0D8]">
                          <select
                            value={upperMark}
                            onChange={(e) =>
                              updateUnitField(u.id, 'upper', e.target.value as 'X' | '/')
                            }
                            className="bg-transparent font-semibold text-slate-800 text-center outline-none cursor-pointer"
                            title="X = มี Unit ชั้นบนทับ (มีกากบาทในผัง) | / = ไม่มี Unit ทับ"
                          >
                            <option value="X">X</option>
                            <option value="/">/</option>
                          </select>
                        </td>
                        <td className="px-2 py-1 bg-[#F7F5F0]">
                          <select
                            value={u.category}
                            onChange={(e) =>
                              updateUnitField(u.id, 'category', e.target.value as UnitCategory)
                            }
                            className="w-full bg-transparent text-xs font-medium text-[#4A463F] text-center outline-none cursor-pointer"
                            title="แสดงเพื่อตรวจสอบเท่านั้น (ไม่ติดไปตอน Copy ลง Excel)"
                          >
                            {CATEGORIES.map((c) => (
                              <option key={c} value={c} className="bg-white text-slate-900">
                                {c}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className={`grid gap-4 ${showFloorPlan ? 'grid-cols-1 xl:grid-cols-12' : 'grid-cols-1'}`}>
        {/* Unit Table */}
        <div
          className={`bg-[#FCFBF8] rounded-2xl border border-[#E5E0D8] overflow-hidden ${
            showFloorPlan ? (compactTable ? 'xl:col-span-4' : 'xl:col-span-7') : ''
          }`}
        >
          <div className="overflow-x-auto max-h-[680px]">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-[#3A3834] text-[#F7F5F0] sticky top-0 z-10">
                <tr>
                  {sortBy === 'seqNo' && <th className="w-7 px-1 py-2.5"></th>}
                  <th className="px-2.5 py-2.5 font-semibold text-center w-14">Unit</th>
                  {!compactTable && <th className="px-2 py-2.5 font-semibold w-16">ชั้น</th>}
                  {!compactTable && (
                    <th className="px-2.5 py-2.5 font-semibold min-w-[150px]">Room / Zone</th>
                  )}
                  {!compactTable && <th className="px-2 py-2.5 font-semibold w-24">ประเภท</th>}
                  <th className="px-1.5 py-2.5 font-semibold w-16">ขนาด</th>
                  <th className="px-1 py-2.5 font-semibold w-12 text-center">สูง</th>
                  <th className="px-1.5 py-2.5 font-semibold w-24">หมวดหมู่</th>
                  <th className="px-1 py-2.5 font-semibold text-center w-11">SEQ</th>
                  <th className="px-1 py-2.5 font-semibold text-center w-9">✔</th>
                  <th className="px-1 py-2.5 font-semibold text-center w-8"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sortedUnits.map((u) => {
                  const isSelected = u.id === selectedUnitId;
                  const isDragOver = u.id === dragOverUnitId && draggedUnitId !== u.id && !u.checked;
                  const canDrag = sortBy === 'seqNo' && !u.checked;
                  return (
                    <tr
                      key={u.id}
                      draggable={canDrag}
                      onDragStart={() => {
                        if (!canDrag) return;
                        setDraggedUnitId(u.id);
                      }}
                      onDragOver={(e) => {
                        if (sortBy !== 'seqNo' || u.checked) return;
                        e.preventDefault();
                        setDragOverUnitId(u.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverUnitId === u.id) setDragOverUnitId(null);
                      }}
                      onDrop={(e) => {
                        if (sortBy !== 'seqNo' || u.checked) return;
                        e.preventDefault();
                        handleRowDrop(u.id);
                      }}
                      onDragEnd={() => {
                        setDraggedUnitId(null);
                        setDragOverUnitId(null);
                      }}
                      onClick={() => setSelectedUnitId(u.id)}
                      className={`cursor-pointer transition-colors ${
                        isDragOver
                          ? 'border-t-2 border-t-indigo-600 bg-indigo-100/70'
                          : isSelected
                          ? 'bg-indigo-50/80'
                          : u.checked
                          ? 'bg-emerald-50/30 hover:bg-emerald-50/50'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      {sortBy === 'seqNo' && (
                        <td
                          className={`px-1 py-2 text-center ${
                            u.checked
                              ? 'text-emerald-600 cursor-not-allowed'
                              : 'text-slate-400 hover:text-indigo-600 cursor-grab active:cursor-grabbing'
                          }`}
                          title={
                            u.checked
                              ? 'ล็อกแล้ว (เช็ค ✔ แล้ว ย้ายไม่ได้)'
                              : 'ลากขึ้น-ลงเพื่อสลับลำดับ SEQ'
                          }
                        >
                          {u.checked ? (
                            <Lock className="w-3.5 h-3.5 mx-auto" />
                          ) : (
                            <GripVertical className="w-3.5 h-3.5 mx-auto" />
                          )}
                        </td>
                      )}
                      <td className="px-2.5 py-2 text-center font-bold text-slate-900">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-200 text-slate-800">
                          {u.unitHeight && u.unitHeight !== '-' ? `${u.unitHeight}${u.unitNo}` : u.unitNo}
                        </span>
                      </td>
                      {!compactTable && (
                        <td className="px-2 py-2">
                          <select
                            value={u.floor}
                            onChange={(e) =>
                              updateUnitField(u.id, 'floor', e.target.value as FloorLevel)
                            }
                            className="w-full border border-slate-300 rounded px-1.5 py-1 bg-white"
                          >
                            <option value="1F">1F</option>
                            <option value="2F">2F</option>
                          </select>
                        </td>
                      )}
                      {!compactTable && (
                        <td className="px-2.5 py-2">
                          <input
                            type="text"
                            value={u.roomZone}
                            onChange={(e) => updateUnitField(u.id, 'roomZone', e.target.value)}
                            className="w-full border border-transparent hover:border-slate-300 focus:border-indigo-500 rounded px-1.5 py-1 bg-transparent focus:bg-white outline-none"
                          />
                        </td>
                      )}
                      {!compactTable && (
                        <td className="px-2 py-2">
                          <select
                            value={u.unitKind}
                            onChange={(e) =>
                              updateUnitField(u.id, 'unitKind', e.target.value as UnitKind)
                            }
                            className="w-full border border-slate-300 rounded px-1.5 py-1 bg-white"
                          >
                            {KINDS.map((k) => (
                              <option key={k} value={k}>
                                {k}
                              </option>
                            ))}
                          </select>
                        </td>
                      )}
                      <td className="px-2 py-2">
                        <select
                          value={u.size}
                          onChange={(e) =>
                            updateUnitField(u.id, 'size', e.target.value as UnitSize)
                          }
                          className="w-full border border-slate-300 rounded px-1.5 py-1 bg-white font-medium"
                        >
                          {SIZES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2">
                        <select
                          value={u.unitHeight ?? '-'}
                          onChange={(e) =>
                            updateUnitField(u.id, 'unitHeight', e.target.value as UnitHeight)
                          }
                          className={`w-full border rounded px-1.5 py-1 font-semibold ${
                            u.unitHeight === 'H'
                              ? 'bg-amber-50 border-amber-300 text-amber-800'
                              : u.unitHeight === 'L'
                              ? 'bg-cyan-50 border-cyan-300 text-cyan-800'
                              : 'bg-white border-slate-300 text-slate-700'
                          }`}
                        >
                          {HEIGHTS.map((h) => (
                            <option key={h.value} value={h.value}>
                              {h.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2">
                        <select
                          value={u.category}
                          onChange={(e) =>
                            updateUnitField(u.id, 'category', e.target.value as UnitCategory)
                          }
                          className="w-full border border-slate-300 rounded px-1.5 py-1 bg-white"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-1 py-1.5 text-center">
                        <input
                          type="number"
                          min={1}
                          disabled={u.checked}
                          value={u.seqNo}
                          onChange={(e) => onSeqManualChange(u, Number(e.target.value) || 1)}
                          className={`w-9 text-center font-bold border rounded px-0.5 py-1 outline-none ${
                            duplicateSeqSet.has(u.seqNo)
                              ? 'text-rose-700 border-rose-400 bg-rose-50'
                              : u.checked
                              ? 'text-emerald-700 border-emerald-200 bg-emerald-50/70 cursor-not-allowed'
                              : 'text-indigo-700 border-indigo-200 bg-indigo-50/50 focus:bg-white focus:border-indigo-500'
                          }`}
                        />
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateUnitField(u.id, 'checked', !u.checked);
                          }}
                          className={`w-6 h-6 rounded inline-flex items-center justify-center border transition ${
                            u.checked
                              ? 'bg-emerald-500 border-emerald-600 text-white'
                              : 'bg-white border-slate-300 text-transparent hover:border-slate-400'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteUnit(u.id);
                          }}
                          className="text-slate-400 hover:text-rose-600 p-1"
                          title="ลบ Unit"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Floor Plan Overlay */}
        {showFloorPlan && (
          <div className={compactTable ? 'xl:col-span-8' : 'xl:col-span-5'}>
            <FloorPlanPanel
              houseCode={project.houseCode}
              floorPlan1F={project.floorPlan1F}
              floorPlan2F={project.floorPlan2F}
              units={project.units}
              selectedUnitId={selectedUnitId}
              onSelectUnit={setSelectedUnitId}
              onUpdatePin={onUpdatePin}
              onUploadFloorPlan={onUploadFloorPlan}
            />
          </div>
        )}
        </div>
      )}
    </div>
  );
};
