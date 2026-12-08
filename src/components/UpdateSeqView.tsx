import React, { useState } from 'react';
import { SeqStatus, UpdateSeqLog } from '../types';
import { ArrowRight, CheckCircle2, Plus, Search, Trash2 } from 'lucide-react';

interface UpdateSeqViewProps {
  logs: UpdateSeqLog[];
  houseCode: string;
  onUpdateLogs: (next: UpdateSeqLog[]) => void;
}

const STATUS_OPTIONS: SeqStatus[] = ['Pending', 'Updated', 'Verified'];

export const UpdateSeqView: React.FC<UpdateSeqViewProps> = ({
  logs,
  houseCode,
  onUpdateLogs,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | SeqStatus>('ALL');

  const filtered = logs.filter((log) => {
    const matchStatus = statusFilter === 'ALL' || log.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchQuery =
      !q ||
      log.houseCode.toLowerCase().includes(q) ||
      log.roomZone.toLowerCase().includes(q) ||
      String(log.unitNo).includes(q) ||
      log.remark.toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });

  const handleFieldChange = <K extends keyof UpdateSeqLog>(
    id: string,
    field: K,
    value: UpdateSeqLog[K]
  ) => {
    onUpdateLogs(logs.map((l) => (l.id === id ? { ...l, [field]: value } : l)));
  };

  const handleAddLog = () => {
    const now = new Date();
    const formatted = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    const newLog: UpdateSeqLog = {
      id: `log-${Date.now()}`,
      houseCode,
      unitNo: 1,
      floor: '1F',
      roomZone: 'ระบุโซนห้อง',
      oldSeq: 1,
      newSeq: 1,
      status: 'Updated',
      updatedBy: 'Admin',
      updatedAt: formatted,
      remark: '',
    };
    onUpdateLogs([newLog, ...logs]);
  };

  const handleVerifyAll = () => {
    onUpdateLogs(logs.map((l) => ({ ...l, status: 'Verified' })));
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-semibold text-slate-800">Sheet: Update SEQ</span>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหา House / Unit / หมายเหตุ..."
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-60 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | SeqStatus)}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
          >
            <option value="ALL">ทุกสถานะ ({logs.length})</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleVerifyAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Verify ทั้งหมด
          </button>
          <button
            onClick={handleAddLog}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            เพิ่มรายการ Update SEQ
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-800 text-white">
              <tr>
                <th className="px-3 py-2.5 font-semibold">House Code</th>
                <th className="px-3 py-2.5 font-semibold text-center">ชั้น</th>
                <th className="px-3 py-2.5 font-semibold text-center">Unit</th>
                <th className="px-3 py-2.5 font-semibold">Room / Zone</th>
                <th className="px-3 py-2.5 font-semibold text-center">SEQ เดิม → ใหม่</th>
                <th className="px-3 py-2.5 font-semibold">สถานะ</th>
                <th className="px-3 py-2.5 font-semibold">ผู้แก้ไข</th>
                <th className="px-3 py-2.5 font-semibold">วันที่อัปเดต</th>
                <th className="px-3 py-2.5 font-semibold min-w-[200px]">หมายเหตุ</th>
                <th className="px-3 py-2.5 font-semibold text-center w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    ไม่พบรายการ Update SEQ
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-medium text-slate-900">{log.houseCode}</td>
                    <td className="px-3 py-2 text-center">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                        {log.floor}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-center font-bold text-slate-900">
                      {log.unitNo}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{log.roomZone}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-center gap-1.5 font-bold">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-500 line-through">
                          {log.oldSeq}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-indigo-500" />
                        <input
                          type="number"
                          min={1}
                          value={log.newSeq}
                          onChange={(e) =>
                            handleFieldChange(log.id, 'newSeq', Number(e.target.value) || 1)
                          }
                          className="w-12 text-center px-1 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200"
                        />
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={log.status}
                        onChange={(e) =>
                          handleFieldChange(log.id, 'status', e.target.value as SeqStatus)
                        }
                        className={`border rounded px-2 py-1 font-medium ${
                          log.status === 'Verified'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : log.status === 'Updated'
                            ? 'bg-amber-50 border-amber-200 text-amber-700'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={log.updatedBy}
                        onChange={(e) => handleFieldChange(log.id, 'updatedBy', e.target.value)}
                        className="w-24 border border-transparent hover:border-slate-300 focus:border-indigo-500 rounded px-1.5 py-1 outline-none"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-500 whitespace-nowrap">{log.updatedAt}</td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={log.remark}
                        placeholder="เพิ่มหมายเหตุ..."
                        onChange={(e) => handleFieldChange(log.id, 'remark', e.target.value)}
                        className="w-full border border-transparent hover:border-slate-300 focus:border-indigo-500 rounded px-1.5 py-1 outline-none"
                      />
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => onUpdateLogs(logs.filter((l) => l.id !== log.id))}
                        className="text-slate-400 hover:text-rose-600 p-1"
                        title="ลบรายการ"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
