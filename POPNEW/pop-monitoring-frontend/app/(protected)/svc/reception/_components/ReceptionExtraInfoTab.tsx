"use client";
// app/(protected)/svc/reception/_components/ReceptionExtraInfoTab.tsx
// 서비스접수(2000040) 하단 "추가정보" 탭 — R3. 호기/사양 **단건 폼**(그리드 아님).
//
// 저장경로(운영 .206 실측, 2026-08-05 READ-ONLY):
//   이 필드들은 evdm_SSIASCustRecvItemQuery(DataBlock2) 출력필드와 1:1이지만, 실제 저장은
//   ItemSave(DataBlock2)가 아니라 **마스터 Save(evdm_SSIASCustRecvSave)가 DataBlock1에서 직접**
//   EVDM_TSIASCustRecv 에 INSERT/UPDATE 한다(Save SP 본문 A/U 분기 모두 SuffName/Hogi/… 포함).
//   → R5 저장 배선에서 이 값들은 마스터폼 상태(DataBlock1)에 실려 함께 저장된다. 별도 EXEC 없음.
//
// ⚠ 부모장비기종(SuffSeq2): DataBlock1 스키마엔 SuffSeq2 가 있으나 **어느 테이블에도 저장되지 않고**
//   (EVDM_TSIASCustRecv·_TSIASCustRecv 둘 다 SuffSeq2 컬럼 없음, 실측), 저장되는 값은 SuffName(표시명)
//   뿐이다. 어느 CODEHELP 가 SuffSeq2→SuffName 을 해석하는지 확정 못해(추측 배선 금지 원칙)
//   여기서는 SuffName 을 **텍스트 입력**으로 둔다. CODEHELP 승격은 lookup 종류 확정 후 후속.
//
// 값은 상위 폼 상태로 controlled. 컬럼 max_chars(운영 sys.columns 실측): SuffName 10, Hogi 50,
//   UseTime 4, ZipCD 8. 숫자 7종 = decimal(19,5).

// 폼 상태 key = EVDM_TSIASCustRecv 컬럼명(camel). 라벨 = 화면 표기(설계 §1.2 + 브리프).
export interface ExtraInfoValues {
  suffName: string;
  hogi: string;
  workOilCapa1: string;
  workOilCapa2: string;
  workPress: string;
  accGasPress: string;
  bhCasPress1: string;
  bhCasPress2: string;
  reliefPress: string;
  useTime: string;
  zipCD: string;
}

interface Props {
  values: ExtraInfoValues;
  onChange: (key: keyof ExtraInfoValues, value: string) => void;
}

const LABEL_CLS = "text-[11px] font-bold text-[#5b6b7c]";
const INPUT_CLS =
  "h-[30px] w-[150px] rounded-[3px] border border-[#c3cedb] bg-white px-2 text-[13px] text-[#1c2b3a] outline-none focus:border-[#1e5fb4] focus:ring-2 focus:ring-[#1e5fb4]/15";

// decimal(19,5): 정수부 최대 14자리 + 소수부 5자리(선택 부호). 초과 입력만 차단(빈값 허용).
const DEC_RE = /^-?\d{0,14}(\.\d{0,5})?$/;

function TextField({
  label,
  value,
  maxLength,
  onChange,
  title,
}: {
  label: string;
  value: string;
  maxLength: number;
  onChange: (v: string) => void;
  title?: string;
}) {
  return (
    <label className="flex flex-col gap-1" title={title}>
      <span className={LABEL_CLS}>{label}</span>
      <input
        className={INPUT_CLS}
        value={value}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function DecimalField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className={LABEL_CLS}>{label}</span>
      <input
        className={INPUT_CLS}
        value={value}
        inputMode="decimal"
        onChange={(e) => {
          const v = e.target.value;
          // decimal(19,5) 상한 초과·비수치 입력은 무시(기존 값 유지). 빈값은 통과.
          if (v === "" || DEC_RE.test(v)) onChange(v);
        }}
      />
    </label>
  );
}

export default function ReceptionExtraInfoTab({ values, onChange }: Props) {
  return (
    <div>
      <p className="mb-3 text-[11px] text-[#7c8b9c]">
        호기/사양 (단건). 저장 시 마스터폼과 함께 저장됩니다(DataBlock1).
      </p>
      <div className="flex flex-wrap gap-x-4 gap-y-3">
        <TextField
          label="부모장비기종"
          value={values.suffName}
          maxLength={10}
          onChange={(v) => onChange("suffName", v)}
          title="SuffName(표시명)만 저장 — SuffSeq2 CODEHELP 는 lookup 종류 확정 후 후속(추측 배선 금지)"
        />
        <TextField label="호기" value={values.hogi} maxLength={50} onChange={(v) => onChange("hogi", v)} />
        <DecimalField label="작동유량" value={values.workOilCapa1} onChange={(v) => onChange("workOilCapa1", v)} />
        <DecimalField label="작동압력1" value={values.workOilCapa2} onChange={(v) => onChange("workOilCapa2", v)} />
        <DecimalField label="작동압력2" value={values.workPress} onChange={(v) => onChange("workPress", v)} />
        <DecimalField label="ACC가스압력" value={values.accGasPress} onChange={(v) => onChange("accGasPress", v)} />
        <DecimalField label="BH가스압력1" value={values.bhCasPress1} onChange={(v) => onChange("bhCasPress1", v)} />
        <DecimalField label="BH가스압력2" value={values.bhCasPress2} onChange={(v) => onChange("bhCasPress2", v)} />
        <DecimalField label="릴리프압력" value={values.reliefPress} onChange={(v) => onChange("reliefPress", v)} />
        <TextField label="사용시간" value={values.useTime} maxLength={4} onChange={(v) => onChange("useTime", v)} />
        <TextField label="ZipCD" value={values.zipCD} maxLength={8} onChange={(v) => onChange("zipCD", v)} />
      </div>
    </div>
  );
}
