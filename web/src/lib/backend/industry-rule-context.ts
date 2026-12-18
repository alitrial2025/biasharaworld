import type { IndustryRecord } from "../industries";

export type IndustryRuleContext = {
  record: IndustryRecord;
  records: IndustryRecord[];
  now: Date;
  actor: string;
  role: string;
  reviewerId?: string;
  nextStatus?: string;
  reference?: string;
  get(record: IndustryRecord, field: string): IndustryRecord | undefined;
  requireRule(valid: unknown, message: string): asserts valid;
};
