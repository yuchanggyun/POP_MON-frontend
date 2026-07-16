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
      empSeq: r.EmpSeq == null ? 0 : Number(r.EmpSeq),
      companySeq: Number(r.CompanySeq),
      userId: (r.UserId ?? '').trim(),
      userName: (r.UserName ?? '').trim(),
      userType: r.UserType == null ? null : String(r.UserType).trim(),
      loginStatus: r.LoginStatus == null ? null : Number(r.LoginStatus),
      userlimitDate: (r.UserlimitDate ?? '').trim(),
      loginPwd: (r.LoginPwd ?? '').trim(),
    };
  }
}
