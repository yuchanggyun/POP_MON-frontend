// app/(protected)/pop/meta/hub/_lib/api.ts
// 허브 전용 zod 경계 스키마 — hub.repository.ts HubSummary 실측 필드 미러(Task 3).
// GET은 화면5/스튜디오 공용 _meta-crud/api.ts의 getObject를 그대로 재사용한다(단일 객체 응답).

import { z } from "zod";

export const hubStepsSchema = z.object({
  locations: z.number(),
  processes: z.number(),
  procTypes: z.number(),
  procTypesWithoutItems: z.number(),
  mappings: z.number(),
  templates: z.number(),
  templatesWithoutItems: z.number(),
  schedules: z.number(),
});

export const hubViolationSchema = z.object({
  templateSeq: z.number(),
  templateName: z.string(),
  rule: z.enum(["R1", "R2"]),
  count: z.number(),
});

export const hubUsageSchema = z.object({
  templateSeq: z.number(),
  templateName: z.string(),
  planCount: z.number(),
  startedPlanCount: z.number(),
  // EVDM_TPDPOPTemplateVer는 DDL 게이트 대기 중이라 부재 시 백엔드가 null을 반환한다(hub.repository.ts 주석).
  version: z.number().nullable(),
  status: z.string().nullable(),
});

export const hubSummarySchema = z.object({
  steps: hubStepsSchema,
  violations: z.array(hubViolationSchema),
  usage: z.array(hubUsageSchema),
});

export type HubStepsCounts = z.infer<typeof hubStepsSchema>;
export type HubViolationEntry = z.infer<typeof hubViolationSchema>;
export type HubUsageEntry = z.infer<typeof hubUsageSchema>;
export type HubSummary = z.infer<typeof hubSummarySchema>;
