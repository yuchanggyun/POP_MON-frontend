import { Injectable } from '@nestjs/common';
import { SvcShipmentRepository } from './shipment.repository';
import { ShipmentQueryDto } from './dto/request';

/**
 * SP 원 컬럼(PascalCase) → 화면 표시용 camelCase 매핑.
 * 76개 출력 컬럼 중 그리드에 실제로 표시하는 핵심 컬럼만 명시 매핑하고,
 * 나머지(예: RecvEmpName/RecvDeptName/BuyerSeq/CountryName 등)는 원본 키 그대로
 * spread 하여 유실 없이 passthrough 한다 — report에 매핑/생략 목록 기재.
 */
function mapRow(r: Record<string, unknown>): Record<string, unknown> {
  const num = (v: unknown): number | null => (v == null ? null : Number(v));
  const str = (v: unknown): string | null => (v == null ? null : String(v).trim());

  return {
    ...r, // 원본 PascalCase 컬럼 보존 (passthrough)
    bizUnitName: str(r.BizUnitName),
    invoiceSeq: num(r.InvoiceSeq),
    invoiceDate: str(r.InvoiceDate),
    invoiceSerl: num(r.InvoiceSerl),
    invoiceNo: str(r.InvoiceNo),
    smExpKindName: str(r.SMExpKindName),
    umOutKindName: str(r.UMOutKindName),
    custName: str(r.CustName),
    custNo: str(r.CustNo),
    custSeq: num(r.CustSeq),
    itemName: str(r.ItemName),
    itemNo: str(r.ItemNo),
    itemSeq: num(r.ItemSeq),
    spec: str(r.Spec),
    unitName: str(r.UnitName),
    qty: num(r.Qty),
    price: num(r.Price),
    currName: str(r.CurrName),
    curAmt: num(r.CurAmt),
    curVAT: num(r.CurVAT),
    totCurAmt: num(r.TotCurAmt),
    domAmt: num(r.DomAmt),
    domVAT: num(r.DomVAT),
    totDomAmt: num(r.TotDomAmt),
    whName: str(r.WHName),
    remarkI: str(r.RemarkI),
    empName: str(r.EmpName),
    deptName: str(r.DeptName),
    isDelvCfm: str(r.IsDelvCfm),
    serialNo: str(r.SerialNo),
    lotNo: str(r.LotNo),
    owner: str(r.Owner),
    dvPlaceName: str(r.DVPlaceName),
    assureDateFr: str(r.AssureDateFr),
    assureDateTo: str(r.AssureDateTo),
    umGuarantType: num(r.UMGuarantType),
    excavatorNo: str(r.ExcavatorNo),
    excavatorHogi: str(r.ExcavatorHogi),
    orderNo: str(r.OrderNo),
    orderSeq: num(r.OrderSeq),
    buyer: str(r.Buyer),
    countryName: str(r.CountryName),
  };
}

@Injectable()
export class SvcShipmentService {
  constructor(private readonly repo: SvcShipmentRepository) {}

  async list(query: ShipmentQueryDto): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const rows = await this.repo.query(query);
    const mapped = rows.map(mapRow);
    return { total: mapped.length, rows: mapped };
  }
}
