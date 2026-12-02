/**
 * Zyvora Tenant-Scoped Master Code Generator
 * Format: {PREFIX}{BUSINESS_CODE}-{SEQ} (e.g. LE001-01, BR001-01, BA001-01)
 */
export function formatMasterCode(
  prefix: string,
  businessCode: string,
  seq: number,
  seqPad = 2
): string {
  const cleanPrefix = prefix.trim().toUpperCase();
  const cleanBiz = businessCode.trim().padStart(3, '0');
  return `${cleanPrefix}${cleanBiz}-${String(seq).padStart(seqPad, '0')}`;
}

export function nextMasterCode(
  prefix: string,
  businessCode: string,
  existingCodes: string[],
  seqPad = 2
): string {
  const head = `${prefix.trim().toUpperCase()}${businessCode.trim().padStart(3, '0')}-`;
  let maxSeq = 0;
  for (const code of existingCodes) {
    if (code.startsWith(head)) {
      const num = parseInt(code.slice(head.length), 10);
      if (!Number.isNaN(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }
  return formatMasterCode(prefix, businessCode, maxSeq + 1, seqPad);
}
