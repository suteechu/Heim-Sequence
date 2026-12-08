import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HouseProject, SequenceRule } from '../types';
import {
  Film,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Upload,
  Link as LinkIcon,
} from 'lucide-react';

interface TrainingVideoViewProps {
  project: HouseProject;
  rules: SequenceRule[];
}

type SceneId = 'intro' | 'rules' | 'demo';

const BUILTIN_CLIPS = [
  { id: 'p1', title: 'ตอนที่ 1 (00:00 – 00:56)', src: './videos/ep1_part1.mp4' },
  { id: 'p2', title: 'ตอนที่ 2 (00:56 – 01:52)', src: './videos/ep1_part2.mp4' },
  { id: 'p3', title: 'ตอนที่ 3 (01:52 – 02:47)', src: './videos/ep1_part3.mp4' },
];

export const TrainingVideoView: React.FC<TrainingVideoViewProps> = ({
  project,
  rules,
}) => {
  const [mode, setMode] = useState<'interactive' | 'custom_vdo'>('custom_vdo');
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(1400);
  const [stepIndex, setStepIndex] = useState(0); // 0 = intro, 1 = rules, 2..21 = SEQ 1..20

  // Built-in 3-part playlist + Custom VDO upload or URL
  const [activeClipIdx, setActiveClipIdx] = useState<number>(0);
  const [videoSrc, setVideoSrc] = useState<string>(BUILTIN_CLIPS[0].src);
  const [videoUrlInput, setVideoUrlInput] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoElRef = useRef<HTMLVideoElement>(null);

  const unitsBySeq = useMemo(
    () => [...project.units].sort((a, b) => a.seqNo - b.seqNo),
    [project.units]
  );

  const totalSteps = 2 + unitsBySeq.length; // intro + rules + N units

  useEffect(() => {
    if (!isPlaying || mode !== 'interactive') return;
    const timer = window.setInterval(() => {
      setStepIndex((prev) => {
        if (prev >= totalSteps - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, speedMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, speedMs, totalSteps, mode]);

  const currentScene: SceneId =
    stepIndex === 0 ? 'intro' : stepIndex === 1 ? 'rules' : 'demo';
  const demoSeqIdx = stepIndex - 2;
  const activeUnit = currentScene === 'demo' ? unitsBySeq[demoSeqIdx] : undefined;
  const completedUnits =
    currentScene === 'demo' ? unitsBySeq.slice(0, demoSeqIdx + 1) : [];

  const handleVideoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setVideoSrc(url);
    setMode('custom_vdo');
  };

  const handleApplyUrl = () => {
    if (!videoUrlInput.trim()) return;
    setVideoSrc(videoUrlInput.trim());
    setMode('custom_vdo');
  };

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Film className="w-5 h-5 text-indigo-600" />
          <div>
            <h2 className="text-sm font-semibold text-slate-800">
              VDO หลักการ การจัดลำดับ (Sequence) Unit — EP1
            </h2>
            <p className="text-xs text-slate-500">
              Interactive Walkthrough อธิบายประเภท Unit, Rule.(กฏ) และตัวอย่างการเรียง SEQ 1–{unitsBySeq.length}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            <button
              onClick={() => setMode('interactive')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
                mode === 'interactive'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Interactive VDO (EP1)
            </button>
            <button
              onClick={() => setMode('custom_vdo')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
                mode === 'custom_vdo'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ไฟล์ VDO / ลิงก์วิดีโอ
            </button>
          </div>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          >
            <Upload className="w-3.5 h-3.5" />
            อัปโหลด .MP4
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={handleVideoFile}
          />
        </div>
      </div>

      {mode === 'custom_vdo' ? (
        <div className="bg-[#FCFBF8] rounded-2xl border border-[#E5E0D8] p-4 space-y-4">
          {/* 3-Part Built-in Video Playlist */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {BUILTIN_CLIPS.map((clip, idx) => (
                <button
                  key={clip.id}
                  type="button"
                  onClick={() => {
                    setActiveClipIdx(idx);
                    setVideoSrc(clip.src);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                    videoSrc === clip.src
                      ? 'bg-[#4A6155] text-white'
                      : 'bg-[#EFECE5] text-[#4A463F] hover:bg-[#E5E0D8]'
                  }`}
                >
                  ▶ {clip.title}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative min-w-[200px]">
                <LinkIcon className="w-3.5 h-3.5 text-[#8A847B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={videoUrlInput}
                  onChange={(e) => setVideoUrlInput(e.target.value)}
                  placeholder="หรือวางลิงก์วิดีโอ (.mp4)..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#DDD7CC] rounded-xl bg-white focus:outline-none focus:border-[#4A6155]"
                />
              </div>
              <button
                onClick={handleApplyUrl}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[#3A3834] text-white hover:bg-[#2C2A27]"
              >
                โหลด
              </button>
            </div>
          </div>

          {videoSrc ? (
            <div className="rounded-xl overflow-hidden bg-black aspect-video max-h-[560px] mx-auto">
              <video
                ref={videoElRef}
                key={videoSrc}
                src={videoSrc}
                controls
                onEnded={() => {
                  const nextIdx = activeClipIdx + 1;
                  if (videoSrc === BUILTIN_CLIPS[activeClipIdx]?.src && nextIdx < BUILTIN_CLIPS.length) {
                    setActiveClipIdx(nextIdx);
                    setVideoSrc(BUILTIN_CLIPS[nextIdx].src);
                    window.setTimeout(() => videoElRef.current?.play().catch(() => {}), 150);
                  }
                }}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="border-2 border-dashed border-slate-300 rounded-xl py-20 text-center text-slate-500 text-sm space-y-2">
              <Film className="w-10 h-10 mx-auto text-slate-300" />
              <div>ยังไม่ได้เลือกไฟล์ VDO — กด "อัปโหลด .MP4" หรือวางลิงก์ด้านบน</div>
              <div className="text-xs text-slate-400">
                หรือสลับกลับไปที่แท็บ "Interactive VDO (EP1)" เพื่อดูแอนิเมชันสอนจัดลำดับ Unit
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-slate-950 rounded-2xl border border-slate-800 shadow-xl overflow-hidden text-white">
          {/* Video Stage */}
          <div className="p-5 min-h-[520px] flex flex-col justify-between bg-gradient-to-br from-slate-900 via-slate-950 to-indigo-950">
            {/* Top Scene Badge */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-600 text-white">
                  EP1
                </span>
                <span className="text-sm font-semibold text-slate-100">
                  {currentScene === 'intro' && '1. ประเภท Unit & ขนาดมาตรฐาน (U36–U63)'}
                  {currentScene === 'rules' && '2. Rule.(กฏ) & เงื่อนไขการจัดลำดับ SEQ'}
                  {currentScene === 'demo' &&
                    `3. ตัวอย่าง ${project.houseCode} — ลำดับ SEQ ${activeUnit?.seqNo} (Unit ${activeUnit?.unitNo})`}
                </span>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                Scene {stepIndex + 1} / {totalSteps}
              </span>
            </div>

            {/* Scene Body */}
            <div className="my-4 flex-1 flex items-center justify-center">
              {currentScene === 'intro' && (
                <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                  <div className="space-y-4">
                    <div className="inline-block px-3 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-semibold">
                      (Sequence) Unit การจัดลำดับ
                    </div>
                    <h3 className="text-2xl font-bold leading-snug">
                      รู้จักประเภท Unit ก่อนจัดลำดับ
                    </h3>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      การจัดลำดับการผลิตและติดตั้งบ้าน HEIM จะแบ่ง Unit ออกเป็น{' '}
                      <span className="text-white font-semibold">Full Unit</span> และ{' '}
                      <span className="text-amber-300 font-semibold">Sub Unit</span>{' '}
                      โดยพิจารณาร่วมกับขนาด (U36, U45, U54, U59, U63) และฟังก์ชันห้อง
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { title: 'Entrance', desc: 'ทางเข้า / Tataki', color: 'border-indigo-500/50 bg-indigo-500/10' },
                      { title: 'Stairs / Void', desc: 'บันได / โถงสูง', color: 'border-cyan-500/50 bg-cyan-500/10' },
                      { title: 'Bathroom', desc: 'ห้องน้ำ (U63 / U59 / U45 / U54)', color: 'border-emerald-500/50 bg-emerald-500/10' },
                      { title: 'Standard (โล่ง)', desc: 'ห้องโล่ง / นอน / นั่งเล่น', color: 'border-amber-500/50 bg-amber-500/10' },
                    ].map((card) => (
                      <div
                        key={card.title}
                        className={`rounded-xl border p-4 ${card.color}`}
                      >
                        <div className="font-bold text-sm text-white">{card.title}</div>
                        <div className="text-xs text-slate-300 mt-1">{card.desc}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {currentScene === 'rules' && (
                <div className="w-full max-w-4xl space-y-3">
                  <div className="text-center mb-2">
                    <h3 className="text-lg font-bold text-white">
                      ลำดับความสำคัญ (Priority Rule)
                    </h3>
                    <p className="text-xs text-slate-400">
                      เรียงจาก Full Unit (Entrance → Void → Stairs → ห้องน้ำ/โล่ง ตามขนาดใหญ่ไปเล็ก) แล้วปิดท้ายด้วย Sub Unit
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {rules.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-2.5 flex items-center gap-2.5"
                      >
                        <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {r.priority}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {r.label}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {r.unitKind} • {r.size}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {currentScene === 'demo' && activeUnit && (
                <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                  {/* Left: Floor Plan with active highlight */}
                  <div className="lg:col-span-7 bg-white rounded-xl p-2 relative overflow-hidden">
                    <div className="text-[11px] font-bold text-slate-700 px-2 pb-1 flex justify-between">
                      <span>
                        {activeUnit.floor === '1F' ? '1st Floor Plan' : '2nd Floor Plan'}
                      </span>
                      <span className="text-indigo-600">
                        กำลังชี้: Unit {activeUnit.unitNo} → SEQ {activeUnit.seqNo}
                      </span>
                    </div>
                    <div className="relative inline-block w-full">
                      <img
                        src={
                          activeUnit.floor === '1F'
                            ? project.floorPlan1F
                            : project.floorPlan2F
                        }
                        alt={activeUnit.floor}
                        className="w-full max-h-[390px] object-contain rounded"
                      />
                      {project.units
                        .filter((u) => u.floor === activeUnit.floor)
                        .map((u) => {
                          if (u.pinX == null || u.pinY == null) return null;
                          const isCurrent = u.id === activeUnit.id;
                          const isDone = completedUnits.some((c) => c.id === u.id);
                          return (
                            <div
                              key={u.id}
                              style={{ left: `${u.pinX}%`, top: `${u.pinY}%` }}
                              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full font-bold border-2 border-white shadow transition-all flex items-center justify-center ${
                                isCurrent
                                  ? 'px-2.5 py-1 text-xs bg-rose-600 text-white scale-125 ring-4 ring-amber-400 z-20 animate-pulse'
                                  : isDone
                                  ? 'px-2 py-0.5 text-[10px] bg-emerald-600 text-white z-10'
                                  : 'w-6 h-6 text-[10px] bg-slate-800/75 text-slate-200 z-0'
                              }`}
                            >
                              {isCurrent
                                ? `U${u.unitNo}→S${u.seqNo}`
                                : isDone
                                ? `S${u.seqNo}`
                                : u.unitNo}
                            </div>
                          );
                        })}
                    </div>
                  </div>

                  {/* Right: Step Detail + Mini Progress Table */}
                  <div className="lg:col-span-5 space-y-3">
                    <div className="rounded-xl bg-slate-900 border border-indigo-500/40 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-indigo-300">
                          กำลังจัดลำดับ SEQ #{activeUnit.seqNo}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-xs font-mono text-amber-300">
                          {activeUnit.floor} • {activeUnit.size}
                        </span>
                      </div>
                      <div className="text-lg font-bold text-white">
                        Unit {activeUnit.unitNo} — {activeUnit.roomZone}
                      </div>
                      <div className="text-xs text-slate-300">
                        ประเภท: <span className="text-white font-medium">{activeUnit.unitKind}</span>{' '}
                        | หมวดหมู่:{' '}
                        <span className="text-white font-medium">{activeUnit.category}</span>
                      </div>
                      {activeUnit.note && (
                        <div className="text-xs text-rose-300 font-medium">
                          หมายเหตุ: {activeUnit.note}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 max-h-[230px] overflow-y-auto">
                      <div className="text-[11px] font-semibold text-slate-400 mb-2">
                        ลำดับ SEQ ที่จัดแล้ว ({completedUnits.length} / {unitsBySeq.length})
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {completedUnits.map((cu) => (
                          <div
                            key={cu.id}
                            onClick={() =>
                              setStepIndex(
                                2 + unitsBySeq.findIndex((x) => x.id === cu.id)
                              )
                            }
                            className={`cursor-pointer rounded px-2 py-1 text-[11px] flex items-center justify-between border ${
                              cu.id === activeUnit.id
                                ? 'bg-indigo-600/30 border-indigo-400 text-white font-bold'
                                : 'bg-slate-800/70 border-slate-700 text-slate-300'
                            }`}
                          >
                            <span>SEQ {cu.seqNo}</span>
                            <span>Unit {cu.unitNo} ✔</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Video Player Controls Bar */}
            <div className="pt-3 border-t border-slate-800 space-y-2.5">
              <input
                type="range"
                min={0}
                max={totalSteps - 1}
                value={stepIndex}
                onChange={(e) => {
                  setIsPlaying(false);
                  setStepIndex(Number(e.target.value));
                }}
                className="w-full accent-indigo-500 cursor-pointer"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setIsPlaying(false);
                      setStepIndex(0);
                    }}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                    title="เริ่มใหม่"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      setIsPlaying(false);
                      setStepIndex((p) => Math.max(0, p - 1));
                    }}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                    title="ย้อนกลับ"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      if (stepIndex >= totalSteps - 1) setStepIndex(0);
                      setIsPlaying((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-4 h-4" /> หยุดชั่วคราว
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" /> เล่น VDO หลักการ
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => {
                      setIsPlaying(false);
                      setStepIndex((p) => Math.min(totalSteps - 1, p + 1));
                    }}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                    title="ถัดไป"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <span>ความเร็ว:</span>
                  {[
                    { label: '0.75x', ms: 2000 },
                    { label: '1x', ms: 1400 },
                    { label: '1.5x', ms: 900 },
                    { label: '2x', ms: 550 },
                  ].map((sp) => (
                    <button
                      key={sp.label}
                      onClick={() => setSpeedMs(sp.ms)}
                      className={`px-2 py-1 rounded text-xs font-medium ${
                        speedMs === sp.ms
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
