// app/(protected)/track/_lib/api.ts
import type { ApiUnitResponse, ApiUnitDetailResponse } from "../_components/types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

/**
 * 재시도 로직을 포함한 fetch 래퍼
 */
async function fetchWithRetry<T>(
  url: string,
  options: RequestInit,
  maxRetries: number = 24
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, options);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      lastError = error as Error;

      // 마지막 시도가 아니면 재시도
      if (attempt < maxRetries) {
        // 지수 백오프: Math.min(1000 * 2^attempt, 30000)
        const delay = Math.min(1000 * Math.pow(2, attempt), 30000);
        console.log(`Retry attempt ${attempt + 1}/${maxRetries} after ${delay}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError || new Error("Failed to fetch after retries");
}

/**
 * 호기(모델) 리스트 조회
 */
export async function fetchUnits(): Promise<ApiUnitResponse> {
  return fetchWithRetry<ApiUnitResponse>(
    `${API_BASE_URL}/api/cp/assembly/monitoring/units`,
    {
      method: "GET",
      cache: "no-store",
    }
  );
}

/**
 * 호기(모델) 세부 작업 진행사항 조회
 */
export async function fetchUnitDetail(params: {
  modelSeq: number;
  prodPlanSeq: number;
  serialNo: string;
}): Promise<ApiUnitDetailResponse> {
  const queryParams = new URLSearchParams({
    modelSeq: params.modelSeq.toString(),
    prodPlanSeq: params.prodPlanSeq.toString(),
    serialNo: params.serialNo,
  });

  return fetchWithRetry<ApiUnitDetailResponse>(
    `${API_BASE_URL}/api/cp/assembly/monitoring/units/detail?${queryParams}`,
    {
      method: "GET",
      cache: "no-store",
    }
  );
}
