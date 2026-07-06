# POP 공정 템플릿 버전 관리 구현 가이드

> 작성일: 2026-01-24
> 버전: 1.0

---

## 개요

이 문서는 POP 공정 템플릿 버전 관리 시스템의 전체 구현 가이드입니다.

### 프로젝트 구조

```
E:\spring-evdm-track-with-frontend\
├── frontend\
│   └── analysis\
│       ├── pop-template-current.md      # 현황 분석
│       ├── pop-template-design.md       # 설계 문서
│       ├── pop-tables-db-analysis.md    # DB 분석 결과
│       ├── IMPLEMENTATION_GUIDE.md      # 이 문서
│       └── migrations\
│           ├── 001_create_template_version_tables.sql
│           ├── 002_migrate_existing_data.sql
│           ├── 003_update_stored_procedures.sql
│           └── 004_rollback_script.sql
│
└── POPNEW\
    ├── pop-monitoring-backend\
    │   └── src\api\cp\assembly\template-version\  # 신규 모듈
    │       ├── dto\template-version.dto.ts
    │       ├── template-version.repository.ts
    │       ├── template-version.service.ts
    │       ├── template-version.controller.ts
    │       ├── template-version.module.ts
    │       └── index.ts
    │
    └── pop-monitoring-frontend\
        └── app\(protected)\template-version\_lib\
            ├── api.ts
            └── useTemplateVersion.ts
```

---

## 1단계: DB 마이그레이션

### 실행 순서

1. **백업 생성**
   ```sql
   BACKUP DATABASE evdm TO DISK = 'D:\backup\evdm_before_version_migration.bak'
   ```

2. **테이블 및 컬럼 생성**
   ```
   실행: migrations/001_create_template_version_tables.sql
   ```
   - `EVDM_TPDPOPTemplateVersion` 테이블 생성
   - `EVDM_TPDPOPTemplateChangeHistory` 테이블 생성
   - 기존 테이블에 `VersionNo`, `TemplateVersionNo` 컬럼 추가

3. **데이터 마이그레이션**
   ```
   실행: migrations/002_migrate_existing_data.sql
   ```
   - 기존 템플릿에 버전 1 레코드 생성
   - 기존 작업지시에 `TemplateVersionNo = 1` 설정
   - 데이터 정합성 검증

4. **SP 및 함수 생성**
   ```
   실행: migrations/003_update_stored_procedures.sql
   ```
   - `fn_GetActiveTemplateVersion` 함수 생성
   - `sp_CreateTemplateVersion` SP 생성
   - `sp_ActivateTemplateVersion` SP 생성
   - `vw_TPDPOPTemplateItemWithVersion` 뷰 생성

### 검증

```sql
-- 버전 레코드 확인
SELECT COUNT(*) FROM EVDM_TPDPOPTemplateVersion;

-- 작업지시 버전 설정 확인
SELECT COUNT(*) FROM EVDM_TPDPOPDailyProdPlan WHERE TemplateVersionNo IS NOT NULL;

-- 함수 테스트
SELECT dbo.fn_GetActiveTemplateVersion(1, 1, NULL);
```

---

## 2단계: Backend 배포 (NestJS)

### 새 모듈 추가

파일 위치: `POPNEW/pop-monitoring-backend/src/api/cp/assembly/template-version/`

| 파일 | 설명 |
|------|------|
| `dto/template-version.dto.ts` | Request/Response DTO |
| `template-version.repository.ts` | DB 액세스 레이어 |
| `template-version.service.ts` | 비즈니스 로직 |
| `template-version.controller.ts` | REST API 엔드포인트 |
| `template-version.module.ts` | NestJS 모듈 |

### API 엔드포인트

| 메서드 | 엔드포인트 | 설명 |
|--------|------------|------|
| GET | `/api/cp/assembly/template-version/:templateSeq/versions` | 버전 목록 |
| GET | `/api/cp/assembly/template-version/:templateSeq/items` | 템플릿 항목 |
| GET | `/api/cp/assembly/template-version/:templateSeq/active-version` | 활성 버전 |
| POST | `/api/cp/assembly/template-version/:templateSeq/versions` | 버전 생성 |
| POST | `/api/cp/assembly/template-version/:templateSeq/versions/:versionNo/activate` | 버전 활성화 |
| GET | `/api/cp/assembly/template-version/:templateSeq/compare` | 버전 비교 |

### 배포

```bash
cd POPNEW/pop-monitoring-backend
npm run build
npm run start:prod
```

---

## 3단계: Frontend 배포 (Next.js)

### 새 파일

파일 위치: `POPNEW/pop-monitoring-frontend/app/(protected)/template-version/_lib/`

| 파일 | 설명 |
|------|------|
| `api.ts` | API 클라이언트 함수 |
| `useTemplateVersion.ts` | React 훅 |

### 사용 예시

```typescript
// 버전 목록 조회
import { useTemplateVersions } from './_lib/useTemplateVersion';

function VersionList({ templateSeq }) {
  const { versions, loading, error, refresh } = useTemplateVersions(templateSeq);

  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;

  return (
    <ul>
      {versions.map((v) => (
        <li key={v.versionNo}>
          {v.versionName} ({v.statusName}) - {v.itemCount}개 공정
        </li>
      ))}
    </ul>
  );
}
```

```typescript
// 버전 생성
import { useTemplateVersionMutations } from './_lib/useTemplateVersion';

function CreateVersion({ templateSeq }) {
  const { create, creating } = useTemplateVersionMutations(templateSeq);

  const handleCreate = async () => {
    const result = await create({
      versionName: '2026년 2월 개정',
      createUserSeq: 603,
      remark: '공정 C 추가',
    });

    if (result.success) {
      alert(`버전 ${result.newVersionNo} 생성 완료`);
    }
  };

  return (
    <button onClick={handleCreate} disabled={creating}>
      {creating ? '생성 중...' : '새 버전 생성'}
    </button>
  );
}
```

---

## 4단계: 기존 SP 수정

### 수정 패턴

기존 SP에서 `EVDM_TPDPOPTemplateItem`을 JOIN하는 부분을 찾아 버전 조건 추가:

**수정 전:**
```sql
JOIN EVDM_TPDPOPTemplateItem AS TI
  ON POP.CompanySeq = TI.CompanySeq
  AND POP.TemplateSeq = TI.TemplateSeq
  AND POP.TemplatProcNo = TI.ProcNo
```

**수정 후:**
```sql
JOIN EVDM_TPDPOPTemplateItem AS TI
  ON POP.CompanySeq = TI.CompanySeq
  AND POP.TemplateSeq = TI.TemplateSeq
  AND ISNULL(POP.TemplateVersionNo, 1) = TI.VersionNo  -- 버전 조건 추가
  AND POP.TemplatProcNo = TI.ProcNo
```

### 수정 대상 SP

| SP명 | 우선순위 |
|------|----------|
| `evdm_TPDPOPLiveWorkStatusQuery` | 높음 |
| `evdm_TPDPOPDailyWorkProcDailyWorkingQuery` | 높음 |
| `evdm_TPDPOPUnitWorkStatusMonQuery` | 중간 |
| `evdm_TPDPOPUnitWorkDelayMonQuery` | 중간 |
| `evdm_SPDPOPModelSerialProcTrackQuery` | 중간 |

---

## 5단계: 테스트

### 단위 테스트

```bash
# Backend 테스트
cd POPNEW/pop-monitoring-backend
npm run test

# Frontend 테스트
cd POPNEW/pop-monitoring-frontend
npm run test
```

### 통합 테스트 시나리오

1. **버전 조회 테스트**
   - 템플릿 버전 목록 조회
   - 특정 버전의 항목 조회
   - 활성 버전 조회

2. **버전 생성 테스트**
   - 새 버전 생성
   - 이전 버전 항목 복사 확인
   - 초안(Draft) 상태 확인

3. **버전 활성화 테스트**
   - 버전 활성화
   - 상태 변경 확인

4. **기존 작업 영향 테스트**
   - 템플릿 변경 후 기존 작업 데이터 확인
   - 새 작업 생성 후 버전 참조 확인

### API 테스트 (cURL)

```bash
# 버전 목록 조회
curl http://localhost:3000/api/cp/assembly/template-version/1/versions

# 템플릿 항목 조회 (버전 1)
curl "http://localhost:3000/api/cp/assembly/template-version/1/items?versionNo=1"

# 활성 버전 조회
curl http://localhost:3000/api/cp/assembly/template-version/1/active-version

# 새 버전 생성
curl -X POST http://localhost:3000/api/cp/assembly/template-version/1/versions \
  -H "Content-Type: application/json" \
  -d '{"createUserSeq": 603, "versionName": "테스트 버전"}'

# 버전 비교
curl "http://localhost:3000/api/cp/assembly/template-version/1/compare?fromVersion=1&toVersion=2"
```

---

## 6단계: 롤백

문제 발생 시 롤백 절차:

1. **DB 롤백**
   ```
   실행: migrations/004_rollback_script.sql
   ```
   또는
   ```sql
   RESTORE DATABASE evdm FROM DISK = 'D:\backup\evdm_before_version_migration.bak'
   ```

2. **Backend 롤백**
   - `cp.module.ts`에서 `TemplateVersionModule` import 제거
   - 이전 버전 배포

3. **Frontend 롤백**
   - 이전 버전 배포

---

## 체크리스트

### 마이그레이션 전

- [ ] 운영 DB 백업 완료
- [ ] 테스트 환경에서 전체 마이그레이션 검증 완료
- [ ] 롤백 절차 검토 완료
- [ ] 관련 담당자 공유 완료

### 마이그레이션 후

- [ ] 신규 테이블 생성 확인
- [ ] 기존 데이터 버전 설정 확인
- [ ] SP/함수 생성 확인
- [ ] Backend API 동작 확인
- [ ] Frontend 동작 확인
- [ ] 기존 기능 정상 동작 확인

---

## 문의

기술 문의: 개발팀

---

*문서 작성일: 2026-01-24*
