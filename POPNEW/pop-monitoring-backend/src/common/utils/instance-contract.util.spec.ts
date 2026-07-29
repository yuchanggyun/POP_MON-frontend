import {
  assertInstanceContract,
  checkInstanceContract,
  listEnabledWriteGates,
} from './instance-contract.util';

const PROD = '172.18.100.206';
const DEV = '172.18.100.71';

describe('instance-contract 가드 (G4: 정탐/오탐 양방향)', () => {
  describe('막아야 하는 쪽 (정탐)', () => {
    it(':3009 사고 재현 — 운영DB + 계약 밖 포트 + 쓰기게이트 ON → 중단', () => {
      const env = {
        PORT: '3009',
        MSSQL_HOST: PROD,
        POP_WORKENTRY_WRITE_ENABLED: 'true',
        POP_VIRT_WORKENTRY_WRITE_ENABLED: 'true',
      };
      const v = checkInstanceContract(env);
      expect(v).not.toBeNull();
      expect(v?.enabledWriteGates).toHaveLength(2);
      expect(() => assertInstanceContract(env)).toThrow(/instance-contract/);
    });

    it('PORT 미지정 + 운영DB + 쓰기게이트 ON → 중단', () => {
      expect(() =>
        assertInstanceContract({
          MSSQL_HOST: PROD,
          PARTS_CATEGORY_WRITE_ENABLED: 'true',
        }),
      ).toThrow(/기동 중단/);
    });

    it('격리 포트 :3015 라도 쓰기게이트가 켜져 있으면 중단', () => {
      expect(() =>
        assertInstanceContract({
          PORT: '3015',
          MSSQL_HOST: PROD,
          CP_TEMPLATE_VERSION_WRITE_ENABLED: 'true',
        }),
      ).toThrow();
    });
  });

  describe('통과해야 하는 쪽 (오탐 방지)', () => {
    it('운영 인스턴스 PORT=3003 은 쓰기게이트 9개가 켜져 있어도 통과', () => {
      const env: Record<string, string> = { PORT: '3003', MSSQL_HOST: PROD };
      for (let i = 0; i < 9; i++) env[`GATE_${i}_WRITE_ENABLED`] = 'true';
      expect(checkInstanceContract(env)).toBeNull();
      expect(() => assertInstanceContract(env)).not.toThrow();
    });

    it('개발DB(.71) 는 포트·게이트 무관 통과 (:3014 개발 기동)', () => {
      expect(
        checkInstanceContract({
          PORT: '3014',
          MSSQL_HOST: DEV,
          POP_WORKENTRY_WRITE_ENABLED: 'true',
        }),
      ).toBeNull();
    });

    it('운영DB 격리 READ-ONLY 검증 기동(:3015, 게이트 전부 OFF)은 통과', () => {
      expect(
        checkInstanceContract({
          PORT: '3015',
          MSSQL_HOST: PROD,
          POP_WORKENTRY_WRITE_ENABLED: 'false',
          POP_VIRT_MAPPING_WRITE_ENABLED: '',
        }),
      ).toBeNull();
    });

    it('MSSQL_HOST 미지정(테스트 컨텍스트)은 통과', () => {
      expect(checkInstanceContract({ PORT: '3009' })).toBeNull();
    });
  });

  describe('게이트 판정 값', () => {
    it("여는 값은 정확히 'true' 뿐 — 1·yes·TRUE 는 켜진 것으로 세지 않는다", () => {
      expect(
        listEnabledWriteGates({
          A_WRITE_ENABLED: '1',
          B_WRITE_ENABLED: 'yes',
          C_WRITE_ENABLED: 'TRUE',
          D_WRITE_ENABLED: ' true ',
          E_WRITE_ENABLED: 'true',
        }),
      ).toEqual(['D_WRITE_ENABLED', 'E_WRITE_ENABLED']);
    });
  });
});
