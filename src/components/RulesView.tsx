import React from 'react';
import {
  SequenceMode,
  SequenceRule,
  UnitCategory,
  UnitItem,
  UnitKind,
  UnitSize,
} from '../types';
import { getUnitRuleMatch } from '../utils/sequenceEngine';
import { ArrowDown, ArrowUp, Plus, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';

interface RulesViewProps {
  mode: SequenceMode;
  rules: SequenceRule[];
  units: UnitItem[];
  houseCode: string;
  onChangeMode: (mode: SequenceMode) => void;
  onChangeRules: (next: SequenceRule[]) => void;
  onResetRules: () => void;
}

const KINDS: UnitKind[] = ['Full Unit', 'Sub Unit'];
const CATEGORIES: Array<UnitCategory | 'ALL'> = [
  'Entrance',
  'Void',
  'Stairs',
  'Bathroom',
  'Standard',
  'ALL',
];
const SIZES: Array<UnitSize | 'ALL'> = ['U63', 'U59', 'U54', 'U45', 'U36', 'ALL'];

export const RulesView: React.FC<RulesViewProps> = ({
  mode,
  rules,
  units,
  houseCode,
  onChangeMode,
  onChangeRules,
  onResetRules,
}) => {
  const sorted = [...rules].sort((a, b) => a.priority - b.priority);

  // Map each ruleId -> list of matching unit numbers in current project
  const matchedUnitsByRule = new Map<string, number[]>();
  for (const u of units) {
    const m = getUnitRuleMatch(u, sorted);
    const list = matchedUnitsByRule.get(m.ruleId) ?? [];
    list.push(u.unitNo);
    matchedUnitsByRule.set(m.ruleId, list);
  }

  const moveRule = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= sorted.length) return;
    const copy = [...sorted];
    const temp = copy[index];
    copy[index] = copy[target];
    copy[target] = temp;
    const reindexed = copy.map((r, i) => ({ ...r, priority: i + 1 }));
    onChangeRules(reindexed);
  };

  const updateRuleField = <K extends keyof SequenceRule>(
    id: string,
    field: K,
    value: SequenceRule[K]
  ) => {
    onChangeRules(rules.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
  };

  const handleAddRule = () => {
    const nextPriority = sorted.length + 1;
    const newRule: SequenceRule = {
      id: `rule-${Date.now()}`,
      priority: nextPriority,
      unitKind: 'Full Unit',
      category: 'Standard',
      size: 'ALL',
      label: 'New Custom Rule',
      description: 'เงื่อนไขเพิ่มเติม',
    };
    onChangeRules([...sorted, newRule]);
  };

  const handleDeleteRule = (id: string) => {
    const filtered = sorted
      .filter((r) => r.id !== id)
      .map((r, i) => ({ ...r, priority: i + 1 }));
    onChangeRules(filtered);
  };

  return (
    <div className="space-y-4">
      {/* Unit Numbering Principle Reference Card */}
      <div className="bg-[#FCFBF8] rounded-2xl border border-[#E5E0D8] p-4 flex flex-col md:flex-row items-center gap-4">
        <img
          src="./floorplans/unit_numbering_rule.png"
          alt="หลักการเรียงเลข Unit"
          className="h-32 w-auto object-contain rounded-xl border border-[#E5E0D8] bg-white p-1.5"
        />
        <div className="space-y-1 text-xs text-[#4A463F]">
          <div className="text-sm font-bold text-[#2C2A27]">
            หลักการเรียงเลข Unit (Column-by-Column)
          </div>
          <p>
            เรียงทีละคอลัมน์จาก <b>ซ้ายไปขวา</b> และในแต่ละคอลัมน์เรียงจาก <b>บนลงล่าง</b>{' '}
            (เช่น คอลัมน์ที่มี 1 แถว ไล่ <code>1 → 2 → 3 → 4</code>, คอลัมน์ที่มี 2 แถว{' '}
            <code>63U + 36U</code> ไล่ลงล่างก่อนแล้วขึ้นคอลัมน์ถัดไป{' '}
            <code>5 → 6 ↗ 7 → 8 ↗ 9 → 10 ↗ 11 → 12</code>)
          </p>
        </div>
      </div>

      <div className="bg-[#FCFBF8] rounded-2xl border border-[#E5E0D8] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-indigo-600" />
          <div>
            <h2 className="text-sm font-semibold text-slate-800">
              Rule.(กฏ) & เงื่อนไขการจัดลำดับ Unit (EP1)
            </h2>
            <p className="text-xs text-slate-500">
              เลือกโหมด หรือปรับลำดับ/แก้ไขเงื่อนไขได้ — แสดงผลจับคู่กับหลัง{' '}
              <span className="font-semibold text-indigo-700">{houseCode}</span> แบบเรียลไทม์
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            <button
              onClick={() => onChangeMode('standard')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${
                mode === 'standard'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              โหมดมาตรฐาน (EP1)
            </button>
            <button
              onClick={() => onChangeMode('bathroom_first')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${
                mode === 'bathroom_first'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              โหมดห้องน้ำก่อน
            </button>
          </div>

          <button
            onClick={handleAddRule}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700"
          >
            <Plus className="w-3.5 h-3.5" />
            เพิ่ม Rule
          </button>

          <button
            onClick={onResetRules}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            รีเซ็ตโหมดนี้
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-800 text-white">
              <tr>
                <th className="px-3 py-2.5 font-semibold text-center w-16">ลำดับ</th>
                <th className="px-3 py-2.5 font-semibold min-w-[190px]">เงื่อนไข (Condition)</th>
                <th className="px-2 py-2.5 font-semibold w-28">ประเภท Unit</th>
                <th className="px-2 py-2.5 font-semibold w-28">หมวดหมู่</th>
                <th className="px-2 py-2.5 font-semibold w-24 text-center">ขนาด (U)</th>
                <th className="px-3 py-2.5 font-semibold min-w-[140px]">Unit ที่เข้าเงื่อนไข</th>
                <th className="px-3 py-2.5 font-semibold text-center w-24">ปรับลำดับ</th>
                <th className="px-2 py-2.5 font-semibold text-center w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sorted.map((rule, idx) => {
                const matchedNos = matchedUnitsByRule.get(rule.id) ?? [];
                return (
                  <tr key={rule.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-center font-bold text-indigo-700">
                      #{rule.priority}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={rule.label}
                        onChange={(e) => updateRuleField(rule.id, 'label', e.target.value)}
                        className="w-full font-semibold text-slate-900 border border-transparent hover:border-slate-300 focus:border-indigo-500 rounded px-1.5 py-1 bg-transparent focus:bg-white outline-none"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        value={rule.unitKind}
                        onChange={(e) =>
                          updateRuleField(rule.id, 'unitKind', e.target.value as UnitKind)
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
                    <td className="px-2 py-2">
                      <select
                        value={rule.category}
                        onChange={(e) =>
                          updateRuleField(
                            rule.id,
                            'category',
                            e.target.value as UnitCategory | 'ALL'
                          )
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
                    <td className="px-2 py-2">
                      <select
                        value={rule.size}
                        onChange={(e) =>
                          updateRuleField(rule.id, 'size', e.target.value as UnitSize | 'ALL')
                        }
                        className="w-full border border-slate-300 rounded px-1.5 py-1 bg-white font-mono font-semibold text-center"
                      >
                        {SIZES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      {matchedNos.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {matchedNos.sort((a, b) => a - b).map((n) => (
                            <span
                              key={n}
                              className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold text-[11px]"
                            >
                              U{n}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveRule(idx, -1)}
                          className="p-1 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sorted.length - 1}
                          onClick={() => moveRule(idx, 1)}
                          className="p-1 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteRule(rule.id)}
                        className="text-slate-400 hover:text-rose-600 p-1"
                        title="ลบ Rule"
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
    </div>
  );
};
