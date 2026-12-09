export type UnitKind = 'Full Unit' | 'Sub Unit';
export type UnitSize = 'U36' | 'U45' | 'U54' | 'U59' | 'U63';
export type UnitCategory = 'Entrance' | 'Void' | 'Stairs' | 'Bathroom' | 'Standard';
export type FloorLevel = '1F' | '2F';
export type SeqStatus = 'Pending' | 'Updated' | 'Verified';
export type SequenceMode = 'standard' | 'bathroom_first';
export type UnitHeight = '-' | 'H' | 'L';

export interface SequenceRule {
  id: string;
  priority: number;
  unitKind: UnitKind;
  category: UnitCategory | 'ALL';
  size: UnitSize | 'ALL';
  label: string;
  description: string;
}

export interface UnitItem {
  id: string;
  unitNo: number;
  floor: FloorLevel;
  roomZone: string;
  unitKind: UnitKind;
  size: UnitSize;
  unitHeight?: UnitHeight;
  upper?: 'X' | '/';
  category: UnitCategory;
  autoSeq: number;
  seqNo: number;
  checked: boolean;
  status: SeqStatus;
  note: string;
  pinX?: number; // percentage 0-100 on floor plan
  pinY?: number; // percentage 0-100 on floor plan
}

export interface HouseProject {
  id: string;
  houseCode: string;
  customerName: string;
  modelType: string;
  platform?: string;
  location?: string;
  updatedAt: string;
  floorPlan1F?: string;
  floorPlan2F?: string;
  units: UnitItem[];
}

export interface UpdateSeqLog {
  id: string;
  houseCode: string;
  unitNo: number;
  floor: FloorLevel;
  roomZone: string;
  oldSeq: number;
  newSeq: number;
  status: SeqStatus;
  updatedBy: string;
  updatedAt: string;
  remark: string;
}
