import type { Metadata } from "next";
import Client from "./Client";
import { columnsFromConfig } from "../../_shared/columns";
import config from "../../../../../screen-config/pd-meta/pd-base-proc-type-evdm.json";

export const metadata: Metadata = { title: "공정흐름유형등록_evdm (조회)" };

/**
 * 공정흐름유형등록_evdm (2002658) — 마스터-디테일 조회.
 *
 * config 의 그리드 이름이 곧 역할이다: `SS1` = 유형 마스터, `SS2` = 유형별 공정 순서.
 * 디테일 SS2 는 표준 145 보다 5컬럼 많다(BizUnit·WCName·TimeUnit·StdWorkTime·WC).
 * 그 컬럼들은 `evdm_TPDProcTypeItemSub` LEFT JOIN 에서 오며 **마스터 조회 SP는 주지 않는다**.
 *
 * 컬럼 캡션은 운영 메타DB 추출본에서 가져온다(손으로 짜면 원본과 어긋난다).
 */
export default function Page() {
  return (
    <Client
      masterColumns={columnsFromConfig(config, "SS1")}
      detailColumns={columnsFromConfig(config, "SS2")}
    />
  );
}
