import React, { useEffect, useRef, useState } from 'react';
import { FloorLevel, HouseProject, SequenceRule, UnitSize } from '../types';
import {
  analyzeFloorPlansWithGemini,
  buildProjectFromAiResult,
  generateLocalSequenceProject,
} from '../utils/aiFloorPlanAnalyzer';
import {
  extractAr1FloorPlansFromPdf,
  PdfPageThumbnail,
  renderSinglePdfPage,
} from '../utils/pdfFloorPlanExtractor';
import { ClipboardPaste, FileText, ImagePlus, KeyRound, Loader2, Sparkles, Trash2, X } from 'lucide-react';

interface AiImportModalProps {
  isOpen: boolean;
  rules: SequenceRule[];
  onClose: () => void;
  onCreateProject: (project: HouseProject) => void;
}

const API_KEY_STORAGE = 'heim_sequence_gemini_api_key';

export const AiImportModal: React.FC<AiImportModalProps> = ({
  isOpen,
  rules,
  onClose,
  onCreateProject,
}) => {
  const [apiKey, setApiKey] = useState<string>(() => {
    try {
      return localStorage.getItem(API_KEY_STORAGE) ?? '';
    } catch {
      return '';
    }
  });
  const [image1F, setImage1F] = useState<string | undefined>();
  const [image2F, setImage2F] = useState<string | undefined>();
  const [activePasteSlot, setActivePasteSlot] = useState<FloorLevel>('1F');
  const [houseCodeInput, setHouseCodeInput] = useState('');
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [unitsPerFloor, setUnitsPerFloor] = useState(9);
  const [defaultSize, setDefaultSize] = useState<UnitSize>('U45');
  const [loading, setLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfTotalPages, setPdfTotalPages] = useState<number>(0);
  const [pdfThumbnails, setPdfThumbnails] = useState<PdfPageThumbnail[]>([]);
  const [page1FInput, setPage1FInput] = useState<string>('');
  const [page2FInput, setPage2FInput] = useState<string>('');
  const [pdfInfo, setPdfInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const input1FRef = useRef<HTMLInputElement>(null);
  const input2FRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const runPdfExtract = async (file: File, useManual: boolean) => {
    setError(null);
    setPdfInfo(null);
    setPdfLoading(true);
    try {
      const p1 = page1FInput.trim() ? Number(page1FInput.trim()) : null;
      const p2 = page2FInput.trim() ? Number(page2FInput.trim()) : null;
      const res = await extractAr1FloorPlansFromPdf(
        file,
        useManual ? { page1F: p1, page2F: p2 } : undefined
      );
      setPdfTotalPages(res.totalPages);
      setPdfThumbnails(res.thumbnails);
      setImage1F(res.image1F);
      setImage2F(res.image2F);
      setPage1FInput(res.page1FUsed ? String(res.page1FUsed) : '');
      setPage2FInput(res.page2FUsed ? String(res.page2FUsed) : '');
      if (res.detectedHouseCode) {
        const parts = res.detectedHouseCode.split(/\s*[-–]\s*/);
        if (parts.length >= 2) {
          setHouseCodeInput(parts[0].trim());
          setCustomerNameInput(parts.slice(1).join(' - ').trim());
        } else {
          setHouseCodeInput(res.detectedHouseCode);
        }
      }
      setPdfInfo(
        res.matchedPages.length > 0
          ? `อ่าน PDF (${res.totalPages} หน้า) → ดึง ${res.matchedPages.join(' และ ')}`
          : `อ่าน PDF (${res.totalPages} หน้า) แล้ว — กรุณาคลิกเลือกหน้า 1F / 2F จากภาพตัวอย่างด้านล่าง`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ PDF ได้');
    } finally {
      setPdfLoading(false);
    }
  };

  const handlePickThumbnailPage = async (pageNum: number, slot: FloorLevel) => {
    if (!pdfFile) return;
    setPdfLoading(true);
    try {
      const img = await renderSinglePdfPage(pdfFile, pageNum);
      if (slot === '1F') {
        setImage1F(img);
        setPage1FInput(String(pageNum));
      } else {
        setImage2F(img);
        setPage2FInput(String(pageNum));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดหน้า PDF ไม่สำเร็จ');
    } finally {
      setPdfLoading(false);
    }
  };

  const handlePdfUpload = async (file: File) => {
    setPdfFile(file);
    await runPdfExtract(file, false);
  };

  const readFile = (file: File, slot: FloorLevel) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (slot === '1F') {
          setImage1F(reader.result);
          if (!image2F) setActivePasteSlot('2F');
        } else {
          setImage2F(reader.result);
        }
      }
    };
    reader.readAsDataURL(file);
  };

  // Support Ctrl+V pasting of cropped screenshots directly into the active floor slot
  useEffect(() => {
    if (!isOpen) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            setError(null);
            readFile(blob, activePasteSlot);
            break;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen, activePasteSlot, image2F]);

  if (!isOpen) return null;

  const handleDrop = (e: React.DragEvent<HTMLDivElement>, slot: FloorLevel) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      readFile(file, slot);
    }
  };

  const handleAnalyze = async () => {
    setError(null);
    if (!image1F && !image2F) {
      setError('กรุณาวางรูปครอป (Ctrl+V) หรืออัปโหลดรูปแปลนอย่างน้อย 1 รูป');
      return;
    }

    // If no API key is provided, run immediately using Local Smart Sequence Generator
    if (!apiKey.trim()) {
      const localProject = generateLocalSequenceProject({
        houseCode: houseCodeInput || `HEIM-${new Date().toISOString().slice(0, 10)}`,
        customerName: customerNameInput,
        unitsPerFloor,
        defaultSize,
        image1F,
        image2F,
        rules,
      });
      onCreateProject(localProject);
      onClose();
      return;
    }

    try {
      localStorage.setItem(API_KEY_STORAGE, apiKey.trim());
    } catch {
      // ignore
    }

    setLoading(true);
    try {
      const result = await analyzeFloorPlansWithGemini({
        apiKey,
        image1F,
        image2F,
        rules,
      });
      const newProject = buildProjectFromAiResult(result, image1F, image2F);
      onCreateProject(newProject);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการวิเคราะห์รูป');
    } finally {
      setLoading(false);
    }
  };

  const renderSlot = (
    slot: FloorLevel,
    title: string,
    imageSrc: string | undefined,
    setImageSrc: (v: string | undefined) => void,
    inputRef: React.RefObject<HTMLInputElement>
  ) => {
    const isActive = activePasteSlot === slot;
    return (
      <div
        onClick={() => setActivePasteSlot(slot)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => handleDrop(e, slot)}
        className={`rounded-xl p-3 text-center transition border-2 ${
          isActive
            ? 'border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-200'
            : 'border-dashed border-slate-300 bg-slate-50 hover:border-indigo-300'
        }`}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-700">{title}</span>
          {isActive ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-600 text-white">
              <ClipboardPaste className="w-3 h-3" />
              พร้อมรับ Ctrl+V
            </span>
          ) : (
            <span className="text-[10px] text-slate-400">คลิกเพื่อเลือกช่องวาง</span>
          )}
        </div>

        {imageSrc ? (
          <div className="relative group">
            <img
              src={imageSrc}
              alt={title}
              className="max-h-40 mx-auto rounded object-contain bg-white border border-slate-200"
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setImageSrc(undefined);
                setActivePasteSlot(slot);
              }}
              className="absolute top-1 right-1 p-1 rounded-full bg-rose-600 text-white shadow opacity-90 hover:opacity-100"
              title="ลบรูป"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="py-6 text-slate-400 flex flex-col items-center gap-2">
            <ClipboardPaste className={`w-7 h-7 ${isActive ? 'text-indigo-500' : ''}`} />
            <div className="text-xs text-slate-600 font-medium">
              กด <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-[11px]">Ctrl+V</kbd> วางรูปครอปได้เลย
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActivePasteSlot(slot);
                inputRef.current?.click();
              }}
              className="inline-flex items-center gap-1 text-[11px] text-indigo-600 hover:underline font-medium"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              หรือเลือกไฟล์จากเครื่อง
            </button>
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) readFile(f, slot);
          }}
        />
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold">
                AI วิเคราะห์รูปแปลน & จัด Sequence อัตโนมัติ
              </h3>
              <p className="text-[11px] text-slate-300">
                ครอปรูปแล้วกด Ctrl+V วางได้ทันที → AI อ่าน Title Block, Unit, ขนาด, หมวดหมู่ และจัด SEQ ให้
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* PDF Direct Import (AR1 Only: 1st & 2nd Floor Plan + Manual Page Override) */}
          <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl px-3.5 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-indigo-900">
                <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                <div>
                  <span className="font-semibold">นำเข้าไฟล์ PDF แบบแปลน:</span>{' '}
                  <span className="text-indigo-700">
                    สแกนหน้า <b>1st / 2nd FLOOR PLAN</b> อัตโนมัติ หรือระบุเลขหน้าเองได้
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={pdfLoading}
                onClick={() => pdfInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-60"
              >
                {pdfLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    กำลังอ่าน PDF...
                  </>
                ) : (
                  <>
                    <FileText className="w-3.5 h-3.5" />
                    เลือกไฟล์ PDF
                  </>
                )}
              </button>
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handlePdfUpload(f);
                  e.target.value = '';
                }}
              />
            </div>

            {pdfFile && (
              <div className="space-y-2 pt-2 border-t border-indigo-200/70 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-indigo-800 font-medium">
                    เลือกหน้า ({pdfTotalPages} หน้า):
                  </span>
                  <label className="inline-flex items-center gap-1 text-slate-700">
                    <span>ชั้น 1:</span>
                    <input
                      type="number"
                      min={1}
                      max={pdfTotalPages || 999}
                      value={page1FInput}
                      onChange={(e) => setPage1FInput(e.target.value)}
                      placeholder="-"
                      className="w-14 px-2 py-1 border border-indigo-300 rounded bg-white text-center font-semibold"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1 text-slate-700">
                    <span>ชั้น 2:</span>
                    <input
                      type="number"
                      min={1}
                      max={pdfTotalPages || 999}
                      value={page2FInput}
                      onChange={(e) => setPage2FInput(e.target.value)}
                      placeholder="ไม่มี"
                      className="w-14 px-2 py-1 border border-indigo-300 rounded bg-white text-center font-semibold"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={pdfLoading}
                    onClick={() => runPdfExtract(pdfFile, true)}
                    className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold"
                  >
                    ดึงหน้าตามระบุ
                  </button>
                </div>

                {pdfThumbnails.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {pdfThumbnails.map((t) => {
                      const is1F = page1FInput === String(t.pageNum);
                      const is2F = page2FInput === String(t.pageNum);
                      return (
                        <div
                          key={t.pageNum}
                          className={`shrink-0 w-24 rounded-lg border p-1 bg-white text-center ${
                            is1F || is2F
                              ? 'border-indigo-500 ring-2 ring-indigo-200'
                              : 'border-slate-200'
                          }`}
                        >
                          <img
                            src={t.thumbUrl}
                            alt={`Page ${t.pageNum}`}
                            className="h-14 w-full object-contain bg-slate-50 rounded"
                          />
                          <div className="text-[10px] font-semibold text-slate-600 mt-1">
                            หน้า {t.pageNum}
                          </div>
                          <div className="flex gap-1 mt-1">
                            <button
                              type="button"
                              onClick={() => handlePickThumbnailPage(t.pageNum, '1F')}
                              className={`flex-1 py-0.5 rounded text-[10px] font-bold ${
                                is1F
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-100 text-slate-700 hover:bg-indigo-100'
                              }`}
                            >
                              1F
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePickThumbnailPage(t.pageNum, '2F')}
                              className={`flex-1 py-0.5 rounded text-[10px] font-bold ${
                                is2F
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-100 text-slate-700 hover:bg-emerald-100'
                              }`}
                            >
                              2F
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {pdfInfo && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 font-medium">
              ✔ {pdfInfo}
            </div>
          )}

          {/* Quick Project Settings (Works even without API Key) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                รหัสบ้าน (HOUSE ID)
              </label>
              <input
                type="text"
                value={houseCodeInput}
                onChange={(e) => setHouseCodeInput(e.target.value)}
                placeholder="เช่น S23B08A"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                ชื่อลูกค้า / ชื่อบ้าน
              </label>
              <input
                type="text"
                value={customerNameInput}
                onChange={(e) => setCustomerNameInput(e.target.value)}
                placeholder="เช่น Apiwat P. #1"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                จำนวน Unit ต่อชั้น
              </label>
              <select
                value={unitsPerFloor}
                onChange={(e) => setUnitsPerFloor(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value={6}>6 Units / ชั้น</option>
                <option value={8}>8 Units / ชั้น</option>
                <option value={9}>9 Units / ชั้น (3x3)</option>
                <option value={10}>10 Units / ชั้น</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                ขนาด Unit หลัก
              </label>
              <select
                value={defaultSize}
                onChange={(e) => setDefaultSize(e.target.value as UnitSize)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-mono"
              >
                <option value="U45">45U (U45)</option>
                <option value="U54">54U (U54)</option>
                <option value="U59">59U (U59)</option>
                <option value="U63">63U (U63)</option>
                <option value="U36">36U (U36)</option>
              </select>
            </div>
          </div>

          {/* API Key Input (Collapsed by default so modal stays simple) */}
          <div>
            <button
              type="button"
              onClick={() => setShowApiKey((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-600 font-medium"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {showApiKey ? 'ซ่อนตั้งค่า Gemini API Key' : 'ตั้งค่า Gemini API Key (ไม่บังคับ)'}
            </button>
            {showApiKey && (
              <div className="relative mt-2">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="AIza... (ใส่เฉพาะกรณีต้องการให้ AI Vision อ่านข้อความในภาพ)"
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}
          </div>

          {/* Floor Plan Uploads / Paste */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {renderSlot('1F', '1st Floor Plan (ชั้น 1)', image1F, setImage1F, input1FRef)}
            {renderSlot('2F', '2nd Floor Plan (ชั้น 2)', image2F, setImage2F, input2FRef)}
          </div>

          {error && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={handleAnalyze}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  กำลังให้ AI อ่านแปลน & จัด SEQ...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  วิเคราะห์แปลน & สร้าง Sequence อัตโนมัติ
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
