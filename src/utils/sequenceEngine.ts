import { SequenceRule, UnitItem } from '../types';

const SIZE_RANK: Record<string, number> = {
  U63: 1,
  U59: 2,
  U54: 3,
  U45: 4,
  U36: 5,
};

/**
 * Matches a unit against the ordered SequenceRule list and returns the best priority score.
 * Lower priority number = earlier in SEQ order.
 */
export function getUnitRuleMatch(
  unit: UnitItem,
  rules: SequenceRule[]
): { ruleId: string; priority: number; ruleLabel: string } {
  const sortedRules = [...rules].sort((a, b) => a.priority - b.priority);

  for (const rule of sortedRules) {
    const kindMatch = rule.unitKind === unit.unitKind;
    const catMatch = rule.category === 'ALL' || rule.category === unit.category;
    const sizeMatch = rule.size === 'ALL' || rule.size === unit.size;

    if (kindMatch && catMatch && sizeMatch) {
      return { ruleId: rule.id, priority: rule.priority, ruleLabel: rule.label };
    }
  }

  const base = unit.unitKind === 'Full Unit' ? 500 : 900;
  return {
    ruleId: 'fallback',
    priority: base + (SIZE_RANK[unit.size] ?? 9),
    ruleLabel: 'Default Fallback',
  };
}

/**
 * Recalculates autoSeq (and optionally seqNo) for all units in a project based on rules.
 * Ties are broken by Size (U63 > U59 > U54 > U45 > U36), then Floor (1F before 2F), then Unit No.
 */
export function calculateAutoSequence(
  units: UnitItem[],
  rules: SequenceRule[],
  overwriteManualSeq = true
): UnitItem[] {
  const ranked = units.map((u) => ({
    unit: u,
    match: getUnitRuleMatch(u, rules),
  }));

  ranked.sort((a, b) => {
    // Group Sub Units by Floor (1F before 2F) first, then Standard before Stairs/Entrance/Void
    if (a.unit.unitKind === 'Sub Unit' && b.unit.unitKind === 'Sub Unit') {
      const sizeA = SIZE_RANK[a.unit.size] ?? 9;
      const sizeB = SIZE_RANK[b.unit.size] ?? 9;
      if (sizeA !== sizeB) return sizeA - sizeB;
      if (a.unit.floor !== b.unit.floor) {
        return a.unit.floor === '1F' ? -1 : 1;
      }
      if (a.match.priority !== b.match.priority) {
        return a.match.priority - b.match.priority;
      }
      return a.unit.unitNo - b.unit.unitNo;
    }

    if (a.match.priority !== b.match.priority) {
      return a.match.priority - b.match.priority;
    }
    const sizeA = SIZE_RANK[a.unit.size] ?? 9;
    const sizeB = SIZE_RANK[b.unit.size] ?? 9;
    if (sizeA !== sizeB) {
      return sizeA - sizeB;
    }
    if (a.unit.floor !== b.unit.floor) {
      return a.unit.floor === '1F' ? -1 : 1;
    }
    return a.unit.unitNo - b.unit.unitNo;
  });

  const seqById = new Map<string, number>();
  ranked.forEach((item, index) => {
    seqById.set(item.unit.id, index + 1);
  });

  return units.map((u) => {
    const nextAuto = seqById.get(u.id) ?? u.autoSeq;
    return {
      ...u,
      autoSeq: nextAuto,
      seqNo: overwriteManualSeq ? nextAuto : u.seqNo,
    };
  });
}
