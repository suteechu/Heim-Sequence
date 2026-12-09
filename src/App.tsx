import { useEffect, useState } from 'react';
import { FloorLevel, HouseProject, SequenceMode, SequenceRule, UnitItem, UpdateSeqLog } from './types';
import { getRulesByMode } from './data/defaultRules';
import { INITIAL_UPDATE_LOGS, SAMPLE_PROJECTS } from './data/sampleProjects';
import { calculateAutoSequence } from './utils/sequenceEngine';
import { exportSequenceWorkbook } from './utils/excelHelper';
import { SequenceHouseView } from './components/SequenceHouseView';
import { UpdateSeqView } from './components/UpdateSeqView';
import { RulesView } from './components/RulesView';
import { TrainingVideoView } from './components/TrainingVideoView';
import { AiImportModal } from './components/AiImportModal';
import {
  Building2,
  ClipboardEdit,
  Download,
  FileSpreadsheet,
  Film,
  PlusCircle,
  Save,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

type ActiveTab = 'sequence' | 'update' | 'rules' | 'vdo';

const STORAGE_KEY = 'heim_sequence_app_v6';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('sequence');
  const [projects, setProjects] = useState<HouseProject[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.projects) && parsed.projects.length > 0) {
          const existingIds = new Set(parsed.projects.map((p: HouseProject) => p.id));
          const missingSamples = SAMPLE_PROJECTS.filter((sp) => !existingIds.has(sp.id));
          return [...parsed.projects, ...missingSamples];
        }
      }
    } catch {
      // ignore storage errors
    }
    return SAMPLE_PROJECTS;
  });

  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    projects[0]?.id ?? SAMPLE_PROJECTS[0].id
  );

  const [updateLogs, setUpdateLogs] = useState<UpdateSeqLog[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.updateLogs)) {
          return parsed.updateLogs;
        }
      }
    } catch {
      // ignore
    }
    return INITIAL_UPDATE_LOGS;
  });

  const [seqMode, setSeqMode] = useState<SequenceMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.seqMode === 'standard' || parsed.seqMode === 'bathroom_first') {
          return parsed.seqMode;
        }
      }
    } catch {
      // ignore
    }
    return 'bathroom_first';
  });
  const [rules, setRules] = useState<SequenceRule[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.rules) && parsed.rules.length > 0) {
          return parsed.rules;
        }
      }
    } catch {
      // ignore
    }
    return getRulesByMode('bathroom_first');
  });
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  const handleManualSave = () => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ projects, updateLogs, rules, seqMode })
      );
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      setSavedFeedback(`บันทึกแล้ว ✔ (${hhmm})`);
      window.setTimeout(() => setSavedFeedback(null), 2500);
    } catch {
      setSavedFeedback('บันทึกไม่สำเร็จ (พื้นที่จัดเก็บเต็ม)');
      window.setTimeout(() => setSavedFeedback(null), 3000);
    }
  };

  const handleChangeSeqMode = (nextMode: SequenceMode) => {
    setSeqMode(nextMode);
    setRules(getRulesByMode(nextMode));
  };

  useEffect(() => {
    setProjects((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      const missing = SAMPLE_PROJECTS.filter((sp) => !existingIds.has(sp.id));
      return missing.length > 0 ? [...prev, ...missing] : prev;
    });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ projects, updateLogs, rules, seqMode })
      );
    } catch {
      // ignore quota errors
    }
  }, [projects, updateLogs, rules, seqMode]);

  const currentProject =
    projects.find((p) => p.id === selectedProjectId) ?? projects[0];

  const handleUpdateProject = (updated: HouseProject) => {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const handleAutoSequence = () => {
    if (!currentProject) return;
    const nextUnits = calculateAutoSequence(currentProject.units, rules, true);
    handleUpdateProject({ ...currentProject, units: nextUnits });
  };

  const handleSeqManualChange = (unit: UnitItem, newSeq: number) => {
    if (!currentProject || unit.seqNo === newSeq) return;
    const oldSeq = unit.seqNo;
    const nextUnits = currentProject.units.map((u) =>
      u.id === unit.id ? { ...u, seqNo: newSeq, status: 'Updated' as const } : u
    );
    handleUpdateProject({ ...currentProject, units: nextUnits });

    const now = new Date();
    const formatted = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')} ${String(
      now.getHours()
    ).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const log: UpdateSeqLog = {
      id: `log-${Date.now()}`,
      houseCode: currentProject.houseCode,
      unitNo: unit.unitNo,
      floor: unit.floor,
      roomZone: unit.roomZone,
      oldSeq,
      newSeq,
      status: 'Updated',
      updatedBy: 'User',
      updatedAt: formatted,
      remark: `ปรับ SEQ จาก ${oldSeq} → ${newSeq}`,
    };
    setUpdateLogs((prev) => [log, ...prev]);
  };

  const handleUpdatePin = (unitId: string, x: number, y: number) => {
    if (!currentProject) return;
    const nextUnits = currentProject.units.map((u) =>
      u.id === unitId ? { ...u, pinX: x, pinY: y } : u
    );
    handleUpdateProject({ ...currentProject, units: nextUnits });
  };

  const handleUploadFloorPlan = (floor: FloorLevel, dataUrl: string) => {
    if (!currentProject) return;
    handleUpdateProject({
      ...currentProject,
      floorPlan1F: floor === '1F' ? dataUrl : currentProject.floorPlan1F,
      floorPlan2F: floor === '2F' ? dataUrl : currentProject.floorPlan2F,
    });
  };

  const handleCreateProject = () => {
    const code = window.prompt('ระบุรหัสบ้าน / โปรเจกต์ (เช่น S22B12A-Somchai_K):');
    if (!code || !code.trim()) return;
    const newProj: HouseProject = {
      id: `proj-${Date.now()}`,
      houseCode: code.trim(),
      customerName: code.trim(),
      modelType: 'HEIM Standard',
      updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      units: [
        {
          id: `u-${Date.now()}-1`,
          unitNo: 1,
          floor: '1F',
          roomZone: 'ENTRANCE / LIVING',
          unitKind: 'Full Unit',
          size: 'U54',
          category: 'Entrance',
          autoSeq: 1,
          seqNo: 1,
          checked: false,
          status: 'Pending',
          note: '',
          pinX: 50,
          pinY: 50,
        },
      ],
    };
    setProjects((prev) => [...prev, newProj]);
    setSelectedProjectId(newProj.id);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F5F0] text-[#2C2A27]">
      {/* Top Navbar — Japandi Warm Linen */}
      <header className="bg-[#FCFBF8] text-[#2C2A27] border-b border-[#E5E0D8] sticky top-0 z-30">
        <div className="max-w-[1600px] mx-auto px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#4A6155] flex items-center justify-center">
              <Building2 className="w-5 h-5 text-[#F7F5F0]" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight leading-tight text-[#2C2A27]">
                HEIM Sequence 2026
              </h1>
              <p className="text-[11px] text-[#78736A]">
                Unit Sequencing & Update SEQ
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={currentProject?.id}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="bg-[#F7F5F0] border border-[#DDD7CC] text-[#2C2A27] text-xs font-medium rounded-xl px-3 py-2 focus:outline-none focus:border-[#4A6155]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  🏠 {p.houseCode}
                </option>
              ))}
            </select>

            <button
              onClick={() => setAiModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#B57C4A] hover:bg-[#A36D3E] text-white transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              นำเข้าแปลน / AI
            </button>

            <button
              onClick={handleCreateProject}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-[#F7F5F0] hover:bg-[#EFECE5] border border-[#DDD7CC] text-[#4A463F] transition"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              เพิ่มหลังใหม่
            </button>

            <button
              onClick={handleManualSave}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#EBF1ED] hover:bg-[#DCE7E0] border border-[#B8CEC1] text-[#354E41] transition"
              title="บันทึกข้อมูลทั้งหมด (โปรเจกต์, SEQ, หมุดแปลน, กฎ Rule)"
            >
              <Save className="w-3.5 h-3.5" />
              {savedFeedback ?? 'บันทึก'}
            </button>

            <button
              onClick={() => currentProject && exportSequenceWorkbook(currentProject, updateLogs)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-[#4A6155] hover:bg-[#3D5247] text-white transition"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-[1600px] mx-auto px-5 flex gap-2 border-t border-[#EFECE5]">
          <button
            onClick={() => setActiveTab('sequence')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
              activeTab === 'sequence'
                ? 'border-[#4A6155] text-[#2C2A27]'
                : 'border-transparent text-[#8A847B] hover:text-[#2C2A27]'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Sequence_House 2026
          </button>

          <button
            onClick={() => setActiveTab('update')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
              activeTab === 'update'
                ? 'border-[#4A6155] text-[#2C2A27]'
                : 'border-transparent text-[#8A847B] hover:text-[#2C2A27]'
            }`}
          >
            <ClipboardEdit className="w-4 h-4" />
            Update SEQ
            <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-[#E8E3D9] text-[#4A463F]">
              {updateLogs.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('rules')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
              activeTab === 'rules'
                ? 'border-[#4A6155] text-[#2C2A27]'
                : 'border-transparent text-[#8A847B] hover:text-[#2C2A27]'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Rule.(กฏ) & เงื่อนไข
          </button>

          <button
            onClick={() => setActiveTab('vdo')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
              activeTab === 'vdo'
                ? 'border-[#4A6155] text-[#2C2A27]'
                : 'border-transparent text-[#8A847B] hover:text-[#2C2A27]'
            }`}
          >
            <Film className="w-4 h-4" />
            VDO หลักการ (EP1)
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-4">
        {activeTab === 'sequence' && currentProject && (
          <SequenceHouseView
            project={currentProject}
            seqMode={seqMode}
            onChangeSeqMode={handleChangeSeqMode}
            onUpdateProject={handleUpdateProject}
            onAutoSequence={handleAutoSequence}
            onSeqManualChange={handleSeqManualChange}
            onUpdatePin={handleUpdatePin}
            onUploadFloorPlan={handleUploadFloorPlan}
          />
        )}

        {activeTab === 'update' && currentProject && (
          <UpdateSeqView
            logs={updateLogs}
            houseCode={currentProject.houseCode}
            onUpdateLogs={setUpdateLogs}
          />
        )}

        {activeTab === 'rules' && currentProject && (
          <RulesView
            mode={seqMode}
            rules={rules}
            units={currentProject.units}
            houseCode={currentProject.houseCode}
            onChangeMode={handleChangeSeqMode}
            onChangeRules={setRules}
            onResetRules={() => setRules(getRulesByMode(seqMode))}
          />
        )}

        {activeTab === 'vdo' && currentProject && (
          <TrainingVideoView project={currentProject} rules={rules} />
        )}
      </main>

      <AiImportModal
        isOpen={aiModalOpen}
        rules={rules}
        onClose={() => setAiModalOpen(false)}
        onCreateProject={(newProj) => {
          setProjects((prev) => [newProj, ...prev]);
          setSelectedProjectId(newProj.id);
          setActiveTab('sequence');
        }}
      />
    </div>
  );
}

export default App;
