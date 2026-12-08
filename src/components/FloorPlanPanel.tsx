import React, { useRef, useState } from 'react';
import { FloorLevel, UnitItem } from '../types';
import { extractAr1FloorPlansFromPdf } from '../utils/pdfFloorPlanExtractor';
import {
  Download,
  ImagePlus,
  Layers,
  MapPin,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface FloorPlanPanelProps {
  houseCode: string;
  floorPlan1F?: string;
  floorPlan2F?: string;
  units: UnitItem[];
  selectedUnitId: string | null;
  onSelectUnit: (id: string) => void;
  onUpdatePin: (unitId: string, x: number, y: number) => void;
  onUploadFloorPlan: (floor: FloorLevel, dataUrl: string) => void;
}

export const FloorPlanPanel: React.FC<FloorPlanPanelProps> = ({
  houseCode,
  floorPlan1F,
  floorPlan2F,
  units,
  selectedUnitId,
  onSelectUnit,
  onUpdatePin,
  onUploadFloorPlan,
}) => {
  const [activeFloor, setActiveFloor] = useState<FloorLevel>('1F');
  const [showUnit, setShowUnit] = useState(true);
  const [showSeq, setShowSeq] = useState(true);
  const [pinningMode, setPinningMode] = useState(false);
  const [draggingUnitId, setDraggingUnitId] = useState<string | null>(null);

  // Zoom & Pan state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const imgContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentImage = activeFloor === '1F' ? floorPlan1F : floorPlan2F;
  const floorUnits = units.filter((u) => u.floor === activeFloor);

  const calcPercentCoords = (clientX: number, clientY: number) => {
    if (!imgContainerRef.current) return null;
    const rect = imgContainerRef.current.getBoundingClientRect();
    const x = Math.round(((clientX - rect.left) / rect.width) * 1000) / 10;
    const y = Math.round(((clientY - rect.top) / rect.height) * 1000) / 10;
    return {
      x: Math.max(2, Math.min(98, x)),
      y: Math.max(2, Math.min(98, y)),
    };
  };

  const handlePlanClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pinningMode || !selectedUnitId) return;
    const coords = calcPercentCoords(e.clientX, e.clientY);
    if (coords) onUpdatePin(selectedUnitId, coords.x, coords.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingUnitId) {
      const coords = calcPercentCoords(e.clientX, e.clientY);
      if (coords) onUpdatePin(draggingUnitId, coords.x, coords.y);
      return;
    }
    if (isPanning) {
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      setPan({ x: panStartRef.current.panX + dx, y: panStartRef.current.panY + dy });
    }
  };

  const handlePointerUp = () => {
    if (draggingUnitId) setDraggingUnitId(null);
    if (isPanning) setIsPanning(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!currentImage) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setZoom((z) => Math.max(0.8, Math.min(3.5, Math.round((z + delta) * 100) / 100)));
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      const res = await extractAr1FloorPlansFromPdf(file);
      if (res.image1F) onUploadFloorPlan('1F', res.image1F);
      if (res.image2F) onUploadFloorPlan('2F', res.image2F);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadFloorPlan(activeFloor, reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExportPng = () => {
    if (!currentImage) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      if (showUnit || showSeq) {
        const scaleFactor = Math.max(1, canvas.width / 1000);
        floorUnits.forEach((u) => {
          if (u.pinX == null || u.pinY == null) return;
          const cx = (u.pinX / 100) * canvas.width;
          const cy = (u.pinY / 100) * canvas.height;

          const unitLabel =
            u.unitHeight && u.unitHeight !== '-' ? `${u.unitHeight}${u.unitNo}` : `U${u.unitNo}`;
          const seqLabel = `S${u.seqNo}`;
          const text =
            showUnit && showSeq ? `${unitLabel}→${seqLabel}` : showSeq ? seqLabel : unitLabel;

          ctx.font = `bold ${Math.round(13 * scaleFactor)}px Inter, sans-serif`;
          const textWidth = ctx.measureText(text).width;
          const padX = Math.round(10 * scaleFactor);
          const pillW = Math.max(Math.round(28 * scaleFactor), textWidth + padX * 2);
          const pillH = Math.round(24 * scaleFactor);
          const radius = pillH / 2;

          ctx.save();
          ctx.beginPath();
          ctx.roundRect(cx - pillW / 2, cy - pillH / 2, pillW, pillH, radius);
          ctx.fillStyle = u.checked ? '#4A6155' : '#2C2A27';
          ctx.fill();
          ctx.lineWidth = Math.max(2, 2 * scaleFactor);
          ctx.strokeStyle = '#FFFFFF';
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, cx, cy + 1);
          ctx.restore();
        });
      }

      const safeCode = houseCode.replace(/[^a-zA-Z0-9_-]/g, '_');
      const link = document.createElement('a');
      link.download = `${safeCode}_${activeFloor}_SEQ.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    img.src = currentImage;
  };

  return (
    <div className="bg-[#FCFBF8] rounded-2xl border border-[#E5E0D8] flex flex-col overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[#E5E0D8] bg-[#F5F2EB] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#4A6155]" />
          <span className="font-semibold text-sm text-[#2C2A27]">Floor Plan</span>
          <div className="ml-1 inline-flex rounded-xl bg-[#E8E3D9] p-0.5">
            {(['1F', '2F'] as FloorLevel[]).map((fl) => (
              <button
                key={fl}
                onClick={() => setActiveFloor(fl)}
                className={`px-3 py-1 text-xs font-medium rounded-lg transition ${
                  activeFloor === fl
                    ? 'bg-[#FCFBF8] text-[#2C2A27] shadow-sm'
                    : 'text-[#78736A] hover:text-[#2C2A27]'
                }`}
              >
                {fl === '1F' ? '1st Floor' : '2nd Floor'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Unit / SEQ Toggles */}
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl border border-[#DDD7CC] bg-[#FCFBF8] text-xs text-[#4A463F]">
            <label className="inline-flex items-center gap-1 cursor-pointer select-none font-medium">
              <input
                type="checkbox"
                checked={showUnit}
                onChange={(e) => setShowUnit(e.target.checked)}
                className="accent-[#4A6155] rounded cursor-pointer"
              />
              <span>Unit</span>
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer select-none font-medium">
              <input
                type="checkbox"
                checked={showSeq}
                onChange={(e) => setShowSeq(e.target.checked)}
                className="accent-[#4A6155] rounded cursor-pointer"
              />
              <span>SEQ</span>
            </label>
          </div>

          {/* Zoom Controls */}
          <div className="inline-flex items-center rounded-xl border border-[#DDD7CC] bg-[#FCFBF8] px-1 py-0.5 text-xs">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.8, Math.round((z - 0.25) * 100) / 100))}
              className="p-1 text-[#4A463F] hover:text-[#2C2A27]"
              title="ซูมออก"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 font-mono text-[11px] text-[#666159]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3.5, Math.round((z + 0.25) * 100) / 100))}
              className="p-1 text-[#4A463F] hover:text-[#2C2A27]"
              title="ซูมเข้า"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="p-1 text-[#B57C4A] hover:text-[#8C5A2E]"
                title="รีเซ็ตมุมมอง"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            onClick={() => setPinningMode((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition ${
              pinningMode
                ? 'bg-[#F5E8DC] border-[#B57C4A] text-[#8C5A2E]'
                : 'bg-[#FCFBF8] border-[#DDD7CC] text-[#4A463F] hover:bg-[#EFECE5]'
            }`}
            title="เลือก Unit ในตาราง แล้วคลิกบนแปลนเพื่อย้ายตำแหน่งหมุด"
          >
            <MapPin className="w-3.5 h-3.5" />
            {pinningMode ? 'คลิกบนแปลน' : 'ปักหมุด'}
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-[#FCFBF8] border border-[#DDD7CC] text-[#4A463F] hover:bg-[#EFECE5]"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            เปลี่ยนรูป/PDF
          </button>

          {currentImage && (
            <button
              type="button"
              onClick={handleExportPng}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[#4A6155] text-white hover:bg-[#3D5247] transition"
              title="บันทึกรูปแปลนพร้อมหมุดเป็นไฟล์ .PNG"
            >
              <Download className="w-3.5 h-3.5" />
              บันทึก .PNG
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,application/pdf,.pdf"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>
      </div>

      <div
        onWheel={handleWheel}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onPointerDown={(e) => {
          if (pinningMode || draggingUnitId || !currentImage) return;
          setIsPanning(true);
          panStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
        }}
        className={`p-3 bg-[#EFECE5] flex-1 flex items-center justify-center min-h-[460px] overflow-hidden ${
          isPanning ? 'cursor-grabbing' : currentImage && !pinningMode ? 'cursor-grab' : ''
        }`}
      >
        {currentImage ? (
          <div
            ref={imgContainerRef}
            onClick={handlePlanClick}
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
            }}
            className={`relative inline-block max-w-full select-none rounded-lg overflow-hidden border border-[#DDD7CC] bg-white touch-none transition-transform duration-75 ${
              pinningMode ? 'cursor-crosshair' : ''
            }`}
          >
            <img
              src={currentImage}
              alt={`${activeFloor} Floor Plan`}
              className="max-h-[680px] w-full object-contain block"
              draggable={false}
            />

            {(showUnit || showSeq) &&
              floorUnits.map((u) => {
                if (u.pinX == null || u.pinY == null) return null;
                const isSelected = u.id === selectedUnitId;
                const isDragging = u.id === draggingUnitId;
                const unitLabel =
                  u.unitHeight && u.unitHeight !== '-' ? `${u.unitHeight}${u.unitNo}` : `U${u.unitNo}`;
                const seqLabel = `S${u.seqNo}`;
                const badgeText =
                  showUnit && showSeq
                    ? `${unitLabel}→${seqLabel}`
                    : showSeq
                    ? seqLabel
                    : unitLabel;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSelectUnit(u.id);
                      if (!u.checked) setDraggingUnitId(u.id);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectUnit(u.id);
                    }}
                    style={{ left: `${u.pinX}%`, top: `${u.pinY}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full shadow-md transition-transform flex items-center justify-center font-bold border-2 ${
                      u.checked ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
                    } ${
                      isDragging
                        ? 'scale-125 ring-4 ring-[#B57C4A]/40 bg-[#B57C4A] text-white border-white z-30'
                        : isSelected
                        ? 'scale-110 ring-4 ring-[#B57C4A]/40 bg-[#3A3834] text-white border-white z-20'
                        : u.checked
                        ? 'bg-[#4A6155] text-white border-white z-10 hover:scale-105'
                        : 'bg-[#2C2A27]/85 text-[#F7F5F0] border-white z-10 hover:scale-105'
                    } ${showUnit && showSeq ? 'px-2 py-0.5 text-[11px] rounded-full' : 'w-7 h-7 text-xs'}`}
                    title={`ลากเพื่อย้ายตำแหน่ง — Unit ${u.unitHeight && u.unitHeight !== '-' ? `${u.unitHeight}${u.unitNo}` : u.unitNo} → SEQ ${u.seqNo} (${u.roomZone})`}
                  >
                    {badgeText}
                  </button>
                );
              })}
          </div>
        ) : (
          <div className="text-center text-[#8A847B] text-sm py-16">
            ยังไม่มีรูปแปลนสำหรับชั้น {activeFloor} — กด "เปลี่ยนรูป/PDF" เพื่ออัปโหลด
          </div>
        )}
      </div>
    </div>
  );
};
