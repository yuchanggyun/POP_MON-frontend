/**
 * 템플릿 버전 관리 API
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '';

// ============================================================================
// Types
// ============================================================================

export interface TemplateVersion {
  companySeq: number;
  templateSeq: number;
  versionNo: number;
  versionName: string | null;
  effectiveDate: string;
  status: 'A' | 'I' | 'D';
  statusName: string;
  createUserSeq: number;
  createDateTime: string;
  approveUserSeq: number | null;
  approveDateTime: string | null;
  remark: string | null;
  itemCount: number;
  usedInProdPlanCount: number;
}

export interface TemplateItem {
  companySeq: number;
  templateSeq: number;
  versionNo: number;
  serl: number;
  procTypeSeq: number;
  procTypeName: string | null;
  procNo: number;
  isLastProc: string;
  toProcNo: number;
  versionName: string | null;
  effectiveDate: string;
}

export interface CreateVersionParams {
  versionName?: string;
  effectiveDate?: string;
  createUserSeq: number;
  remark?: string;
  companySeq?: number;
}

export interface ActivateVersionParams {
  approveUserSeq: number;
  companySeq?: number;
}

export interface VersionComparison {
  added: TemplateItem[];
  removed: TemplateItem[];
  modified: Array<{
    from: TemplateItem;
    to: TemplateItem;
  }>;
}

// ============================================================================
// API Functions
// ============================================================================

/**
 * 템플릿 버전 목록 조회
 */
export async function fetchTemplateVersions(
  templateSeq: number,
  companySeq?: number,
): Promise<TemplateVersion[]> {
  const params = new URLSearchParams();
  if (companySeq) params.set('companySeq', String(companySeq));

  const url = `${API_BASE}/api/cp/assembly/template-version/${templateSeq}/versions?${params}`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch template versions: ${response.statusText}`);
  }

  const data = await response.json();
  return data.data ?? data;
}

/**
 * 템플릿 항목 조회 (버전별)
 */
export async function fetchTemplateItems(
  templateSeq: number,
  versionNo?: number,
  companySeq?: number,
): Promise<TemplateItem[]> {
  const params = new URLSearchParams();
  if (versionNo) params.set('versionNo', String(versionNo));
  if (companySeq) params.set('companySeq', String(companySeq));

  const url = `${API_BASE}/api/cp/assembly/template-version/${templateSeq}/items?${params}`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch template items: ${response.statusText}`);
  }

  const data = await response.json();
  return data.data ?? data;
}

/**
 * 현재 활성 버전 번호 조회
 */
export async function fetchActiveVersion(
  templateSeq: number,
  referenceDate?: string,
  companySeq?: number,
): Promise<number> {
  const params = new URLSearchParams();
  if (referenceDate) params.set('referenceDate', referenceDate);
  if (companySeq) params.set('companySeq', String(companySeq));

  const url = `${API_BASE}/api/cp/assembly/template-version/${templateSeq}/active-version?${params}`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch active version: ${response.statusText}`);
  }

  const data = await response.json();
  return data.data?.versionNo ?? data.versionNo;
}

/**
 * 새 버전 생성
 */
export async function createTemplateVersion(
  templateSeq: number,
  params: CreateVersionParams,
): Promise<{ success: boolean; newVersionNo: number; message: string }> {
  const url = `${API_BASE}/api/cp/assembly/template-version/${templateSeq}/versions`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    // 총괄 9회차(R-26) S-13 선행 — NEXT_PUBLIC_API_URL이 절대 URL이라 교차 출처다.
    // 이 옵션이 없으면 pop_sess 쿠키가 안 실려 백엔드 PopSessionGuard가 401을 던진다.
    credentials: 'include',
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    throw new Error(`Failed to create version: ${response.statusText}`);
  }

  const data = await response.json();
  return data.data ?? data;
}

/**
 * 버전 활성화
 */
export async function activateTemplateVersion(
  templateSeq: number,
  versionNo: number,
  params: ActivateVersionParams,
): Promise<{ success: boolean; message: string }> {
  const url = `${API_BASE}/api/cp/assembly/template-version/${templateSeq}/versions/${versionNo}/activate`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    // 총괄 9회차(R-26) S-13 선행 — 교차 출처 pop_sess 쿠키 전송(PopSessionGuard 통과).
    credentials: 'include',
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    throw new Error(`Failed to activate version: ${response.statusText}`);
  }

  const data = await response.json();
  return data.data ?? data;
}

/**
 * 버전 비교
 */
export async function compareVersions(
  templateSeq: number,
  fromVersion: number,
  toVersion: number,
  companySeq?: number,
): Promise<VersionComparison> {
  const params = new URLSearchParams();
  params.set('fromVersion', String(fromVersion));
  params.set('toVersion', String(toVersion));
  if (companySeq) params.set('companySeq', String(companySeq));

  const url = `${API_BASE}/api/cp/assembly/template-version/${templateSeq}/compare?${params}`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to compare versions: ${response.statusText}`);
  }

  const data = await response.json();
  return data.data ?? data;
}
