import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../infra/mssql/mssql.service';

export interface AuthUserRow {
  userSeq: number;
  empSeq: number;
  companySeq: number;
  userId: string;
  userName: string;
  userType: string | null;
  loginStatus: number | null;
  userlimitDate: string;
  loginPwd: string;
}

const U = 'EVDMCommon.dbo._TCAUser';

@Injectable()
export class AuthRepository {
  constructor(private readonly mssql: MssqlService) {}

  async findUser(companySeq: number, userId: string): Promise<AuthUserRow | null> {
    const rs = await this.mssql
      .request()
      .input('c', sql.Int, companySeq)
      .input('u', sql.NVarChar(50), userId)
      .query(`
        SELECT UserSeq, EmpSeq, CompanySeq, UserId, UserName, UserType,
               LoginStatus, UserlimitDate, LoginPwd
          FROM ${U}
         WHERE CompanySeq = @c AND UserId = @u`);
    const r = rs.recordset[0];
    if (!r) return null;
    return {
      userSeq: Number(r.UserSeq),
      // empSeq는 세션에 opaque하게만 실림(이 기능은 조인 미사용) → NULL은 0 센티널 허용.
      empSeq: r.EmpSeq == null ? 0 : Number(r.EmpSeq),
      companySeq: Number(r.CompanySeq),
      userId: (r.UserId ?? '').trim(),
      userName: (r.UserName ?? '').trim(),
      userType: r.UserType == null ? null : String(r.UserType).trim(),
      loginStatus: r.LoginStatus == null ? null : Number(r.LoginStatus),
      // UserlimitDate: 운영 스키마는 YYYYMMDD 문자열이나, 드라이버가 Date를 줄 가능성까지 방어(그 경우 만료체크 정규식 미스매치 = fail-open, 안전).
      userlimitDate: r.UserlimitDate == null ? '' : String(r.UserlimitDate).trim(),
      loginPwd: (r.LoginPwd ?? '').trim(),
    };
  }
}
