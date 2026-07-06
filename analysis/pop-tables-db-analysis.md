# POP 공정 테이블 DB 분석 결과

> 생성일: 2026-01-24T11:06:32.065Z
> 데이터베이스: evdm

---

## 1. 발견된 테이블 목록

| # | 스키마 | 테이블명 | 컬럼 수 |
|---|--------|----------|---------|
| 1 | dbo | _TACAsstAllocProc | 13 |
| 2 | dbo | _TACAsstAllocProcLog | 18 |
| 3 | dbo | _TACAsstAllocProcRev | 7 |
| 4 | dbo | _TACAsstAllocProcRevLog | 12 |
| 5 | dbo | _TACCFSExtractProc | 13 |
| 6 | dbo | _TACCFSExtractProcLog | 18 |
| 7 | dbo | _TBSCBKPITemplate | 15 |
| 8 | dbo | _TBSCBKPITemplateLog | 20 |
| 9 | dbo | _TCACodeHelpOption | 10 |
| 10 | dbo | _TCACodeHelpOptionLog | 14 |
| 11 | dbo | _TCACodeHelpOptionSite | 9 |
| 12 | dbo | _TCACodeHelpOptionSiteLog | 14 |
| 13 | dbo | _TCALicenseProcessMenu | 8 |
| 14 | dbo | _TCAMenuProcess | 11 |
| 15 | dbo | _TCAMenuProcess_20110414 | 10 |
| 16 | dbo | _TCAMenuProcess_M | 12 |
| 17 | dbo | _TCAMenuProcessLog | 15 |
| 18 | dbo | _TCAMenuProcessSecu | 9 |
| 19 | dbo | _TCAMessageTemplate | 8 |
| 20 | dbo | _TCASecuMessageTemplate | 11 |
| 21 | dbo | _TCASecuMessageTemplateLog | 16 |
| 22 | dbo | _TCASetupMessageTemplate | 5 |
| 23 | dbo | _TCASetupMessageTemplateLog | 10 |
| 24 | dbo | _TCFSCollectProc | 10 |
| 25 | dbo | _TCFSCollectProcLog | 15 |
| 26 | dbo | _TCFSDataCopyProc | 15 |
| 27 | dbo | _TCFSDataCopyProcLog | 19 |
| 28 | dbo | _TCFSMatchKindExtractProc | 12 |
| 29 | dbo | _TCFSMatchKindExtractProcLog | 17 |
| 30 | dbo | _TCFSSttlProc | 13 |
| 31 | dbo | _TCFSSttlProcLog | 18 |
| 32 | dbo | _TCOMMileageProcMethod | 7 |
| 33 | dbo | _TCOMMileageProcMethodLog | 12 |
| 34 | dbo | _TESMBStdProcAsItem | 8 |
| 35 | dbo | _TESMBStdProcAsItemLog | 13 |
| 36 | dbo | _TESMCProdFProcStock | 13 |
| 37 | dbo | _TESMCProdFProcStockAmt | 14 |
| 38 | dbo | _TESMCProdFProcStockAmtLog | 17 |
| 39 | dbo | _TESMCProdFProcStockLog | 16 |
| 40 | dbo | _TESMCProdProcCostRate | 11 |
| 41 | dbo | _TESMCProdProcCostRlt | 9 |
| 42 | dbo | _TESMCProdProcCostTgtAmt | 6 |
| 43 | dbo | _TESMCSttlProc | 15 |
| 44 | dbo | _TFTACostProc | 10 |
| 45 | dbo | _TFTACostProcAccStock | 11 |
| 46 | dbo | _TFTACostProcLog | 15 |
| 47 | dbo | _TFTACostProcQty | 11 |
| 48 | dbo | _TFTACostProcStock | 10 |
| 49 | dbo | _TFTAHUBCOConfirmProcLog | 13 |
| 50 | dbo | _TFTAIFBaseProc | 3 |
| 51 | dbo | _TFTAIFCostProcQty | 11 |
| 52 | dbo | _TFTASpecificProc | 6 |
| 53 | dbo | _TFTASpecificProcLog | 11 |
| 54 | dbo | _TFTASpecificProcSub | 5 |
| 55 | dbo | _TFTASpecificProcSubLog | 9 |
| 56 | dbo | _TFTASttlProc | 15 |
| 57 | dbo | _TIFRSConWorkProc | 13 |
| 58 | dbo | _TIFRSConWorkProcLog | 18 |
| 59 | dbo | _TPDBaseDailyWorkcenterWorkEmp | 7 |
| 60 | dbo | _TPDBaseDailyWorkcenterWorkEmpLog | 12 |
| 61 | dbo | _TPDBaseItemProcMethod | 14 |
| 62 | dbo | _TPDBaseItemProcMethodLog | 19 |
| 63 | dbo | _TPDBaseProcess | 8 |
| 64 | dbo | _TPDBaseProcessLog | 13 |
| 65 | dbo | _TPDBOMECOApplyProcMat | 7 |
| 66 | dbo | _TPDBOMECOApplyProcMatLog | 11 |
| 67 | dbo | _TPDBOMECOProcApply | 13 |
| 68 | dbo | _TPDBOMECOProcApplyLog | 18 |
| 69 | dbo | _TPDBOMProc | 13 |
| 70 | dbo | _TPDBOMProcLog | 18 |
| 71 | dbo | _TPDDailyProdPlanSemiPlan | 6 |
| 72 | dbo | _TPDMPSDailyProdPlan | 42 |
| 73 | dbo | _TPDMPSDailyProdPlan_Confirm | 12 |
| 74 | dbo | _TPDMPSDailyProdPlan_ConfirmLog | 17 |
| 75 | dbo | _TPDMPSDailyProdPlan_Prog | 18 |
| 76 | dbo | _TPDMPSDailyProdPlan_Source | 16 |
| 77 | dbo | _TPDMPSDailyProdPlanExcel | 15 |
| 78 | dbo | _TPDMPSDailyProdPlanExcelLog | 20 |
| 79 | dbo | _TPDMPSDailyProdPlanLog | 43 |
| 80 | dbo | _TPDMPSProdPlanProcMat | 21 |
| 81 | dbo | _TPDMPSProdPlanProcMatLog | 26 |
| 82 | dbo | _TPDMPSProdReqItemProcMat | 24 |
| 83 | dbo | _TPDProcType | 8 |
| 84 | dbo | _TPDProcTypeItem | 17 |
| 85 | dbo | _TPDProcTypeItemLog | 22 |
| 86 | dbo | _TPDProcTypeLog | 13 |
| 87 | dbo | _TPDQAProcQcTitle | 10 |
| 88 | dbo | _TPDQAProcQcTitleLog | 15 |
| 89 | dbo | _TPDQCLastProcBad | 7 |
| 90 | dbo | _TPDQCLastProcBad_Prog | 18 |
| 91 | dbo | _TPDQCLastProcBad_Source | 16 |
| 92 | dbo | _TPDROUItemProc | 17 |
| 93 | dbo | _TPDROUItemProcLog | 22 |
| 94 | dbo | _TPDROUItemProcMat | 27 |
| 95 | dbo | _TPDROUItemProcMat_20110126 | 27 |
| 96 | dbo | _TPDROUItemProcMat_AB044_0051 | 27 |
| 97 | dbo | _TPDROUItemProcMatAdd | 25 |
| 98 | dbo | _TPDROUItemProcMatAddLog | 30 |
| 99 | dbo | _TPDROUItemProcMatLog | 32 |
| 100 | dbo | _TPDROUItemProcQC | 7 |
| 101 | dbo | _TPDROUItemProcQCLog | 12 |
| 102 | dbo | _TPDROUItemProcRev | 8 |
| 103 | dbo | _TPDROUItemProcRevFactUnit | 10 |
| 104 | dbo | _TPDROUItemProcRevFactUnit_20110117 | 10 |
| 105 | dbo | _TPDROUItemProcRevFactUnitLog | 15 |
| 106 | dbo | _TPDROUItemProcRevLog | 13 |
| 107 | dbo | _TPDROUItemProcType | 6 |
| 108 | dbo | _TPDROUItemProcTypeLog | 11 |
| 109 | dbo | _TPDROUItemProcWC | 26 |
| 110 | dbo | _TPDROUItemProcWC_20110117 | 20 |
| 111 | dbo | _TPDROUItemProcWC_4764_00 | 26 |
| 112 | dbo | _TPDROUItemProcWC20111031 | 20 |
| 113 | dbo | _TPDROUItemProcWC20150616 | 26 |
| 114 | dbo | _TPDROUItemProcWCEquip | 21 |
| 115 | dbo | _TPDROUItemProcWCEquipLog | 26 |
| 116 | dbo | _TPDROUItemProcWCLog | 31 |
| 117 | dbo | _TPJTERPWorkKindProc | 7 |
| 118 | dbo | _TPJTERPWorkKindProcLog | 12 |
| 119 | dbo | _TPJTWBSProc | 14 |
| 120 | dbo | _TPJTWBSProcDetail | 19 |
| 121 | dbo | _TPJTWBSProcDetail_Prog | 18 |
| 122 | dbo | _TPJTWBSProcDetail_Source | 16 |
| 123 | dbo | _TPJTWBSProcDetailLog | 20 |
| 124 | dbo | _TPJTWBSProcLog | 19 |
| 125 | dbo | _TPMProcess | 11 |
| 126 | dbo | _TPNGROUItemProcWC | 24 |
| 127 | dbo | _TPNItemProcMat | 23 |
| 128 | dbo | _TPNItemProcMatLog | 28 |
| 129 | dbo | _TPNProdPlanProcItem | 17 |
| 130 | dbo | _TPNProdPlanProcItemLog | 19 |
| 131 | dbo | _TPNProdPlanProcItemMat | 14 |
| 132 | dbo | _TPNProdPlanProcItemMatLog | 19 |
| 133 | dbo | _TPNROUItemProcRevFactUnit | 11 |
| 134 | dbo | _TPNROUItemProcRevFactUnitLog | 16 |
| 135 | dbo | _TPNSttlProc | 15 |
| 136 | dbo | _TPNSttlProcLog | 20 |
| 137 | dbo | _TPRAdjIncomeDeducProcHist | 9 |
| 138 | dbo | _TPRAdjIncomeDeducProcHistLog | 14 |
| 139 | dbo | _TPRAdjProcErrCheck | 6 |
| 140 | dbo | _TPRAdjProcErrCheckLog | 11 |
| 141 | dbo | _TPRAdjProcInfoHist | 8 |
| 142 | dbo | _TPRAdjProcInfoHistLog | 13 |
| 143 | dbo | _TPRAdjProcOrder | 7 |
| 144 | dbo | _TPRAdjProcOrderLog | 12 |
| 145 | dbo | _TPRAdjTotProcErrCheck | 6 |
| 146 | dbo | _TPRAdjTotProcErrCheckLog | 11 |
| 147 | dbo | _TPRAdjTotProcOrder | 7 |
| 148 | dbo | _TPRAdjTotProcOrderLog | 12 |
| 149 | dbo | _TPRAdjTotRevProcErrCheck | 6 |
| 150 | dbo | _TPRAdjTotRevProcErrCheckLog | 11 |
| 151 | dbo | _TPRAdjTotRevProcOrder | 7 |
| 152 | dbo | _TPRAdjTotRevProcOrderLog | 12 |
| 153 | dbo | _TPRProcErr | 11 |
| 154 | dbo | _TPRRetroPayProcHist | 16 |
| 155 | dbo | _TPRRetroPayProcHistLog | 21 |
| 156 | dbo | _TPSProcessAttachFile | 7 |
| 157 | dbo | _TSIASCustProc | 28 |
| 158 | dbo | _TSIASCustProc_20111103 | 27 |
| 159 | dbo | _TSIASCustProc_Confirm | 12 |
| 160 | dbo | _TSIASCustProc_ConfirmLog | 17 |
| 161 | dbo | _TSIASCustProcItem | 26 |
| 162 | dbo | _TSIASCustProcItem_20111103 | 24 |
| 163 | dbo | _TSIASCustProcItem_Prog | 18 |
| 164 | dbo | _TSIASCustProcItem_Source | 16 |
| 165 | dbo | _TSIASCustProcItemLog | 31 |
| 166 | dbo | _TSIASCustProcLog | 33 |
| 167 | dbo | _TSIASCustProcWork | 13 |
| 168 | dbo | _TSIASCustProcWorkLog | 18 |
| 169 | dbo | _TSIASServiceProc | 41 |
| 170 | dbo | _TSIASServiceProcItem | 21 |
| 171 | dbo | _TSIASServiceProcItemLog | 26 |
| 172 | dbo | _TSIASServiceProcLog | 46 |
| 173 | dbo | _TSLTaskProcEmp | 7 |
| 174 | dbo | _TSLTaskProcEmpLog | 12 |
| 175 | dbo | _TWCNFBMProcess | 11 |
| 176 | dbo | _TWCNFBMProcessRequirement | 5 |
| 177 | dbo | _TWCNFProcess | 31 |
| 178 | dbo | _TWCNFProcessFunction | 10 |
| 179 | dbo | _TWCNFProcessFunctionPGM | 13 |
| 180 | dbo | _TWCNFProcessFunctionPGMAdditionalInfo | 5 |
| 181 | dbo | _TWCNFProcessMenu | 26 |
| 182 | dbo | _TWCNFProcessMenuBM | 7 |
| 183 | dbo | _TWCNFProcessMenuItem | 31 |
| 184 | dbo | _TWCNFProcessMenuItemLanguage | 10 |
| 185 | dbo | _TWCNFProcessMenuLanguage | 15 |
| 186 | dbo | _TWPRAdjTotItemProcGrp | 8 |
| 187 | dbo | _TWPRAdjTotItemProcGrpBIT | 7 |
| 188 | dbo | _TWPRAdjTotItemProcGrpCBI | 7 |
| 189 | dbo | _TWPRAdjTotProcErrCheck | 6 |
| 190 | dbo | _TWPRAdjTotProcOrder | 11 |
| 191 | dbo | _TWPRAdjTotProcOrderBIT | 9 |
| 192 | dbo | _TWPRAdjTotProcOrderCBI | 9 |
| 193 | dbo | BACKevdm_TPDIndivisualDailyWork | 18 |
| 194 | dbo | BK20131120_TPDBOMProc | 13 |
| 195 | dbo | BK20131120_TPDROUItemProcMat | 27 |
| 196 | dbo | BK20131120_TPDROUItemProcRevFactUnit | 10 |
| 197 | dbo | EVDM_PBOMProcTypeSeq | 6 |
| 198 | dbo | EVDM_PBOMProcTypeSeqLog | 11 |
| 199 | dbo | evdm_TLGGoodProc | 11 |
| 200 | dbo | evdm_TLGGoodProcItem | 15 |
| 201 | dbo | evdm_TLGGoodProcItemLog | 19 |
| 202 | dbo | evdm_TLGGoodProcItemMat | 13 |
| 203 | dbo | evdm_TLGGoodProcItemMatLog | 17 |
| 204 | dbo | evdm_TLGGoodProcLog | 15 |
| 205 | dbo | evdm_TPDDailyWorkSerialProcInfo | 6 |
| 206 | dbo | evdm_TPDDetailProcWorkReport | 11 |
| 207 | dbo | evdm_TPDDetailProcWorkReportLog | 15 |
| 208 | dbo | evdm_TPDIndivisualDailyPOPWork | 25 |
| 209 | dbo | evdm_TPDIndivisualDailyPOPWork_250527 | 25 |
| 210 | dbo | evdm_TPDIndivisualDailyPOPWork250523 | 25 |
| 211 | dbo | evdm_TPDIndivisualDailyPOPWorkLog | 29 |
| 212 | dbo | evdm_TPDIndivisualDailyWork | 20 |
| 213 | dbo | evdm_TPDIndivisualDailyWork_20161122 | 20 |
| 214 | dbo | evdm_TPDIndivisualDailyWork_temp | 19 |
| 215 | dbo | evdm_TPDIndivisualDailyWorkLog | 24 |
| 216 | dbo | evdm_TPDIndivisualDailyWorkLog_temp | 23 |
| 217 | dbo | evdm_TPDIndivisualDailyWorkNew | 20 |
| 218 | dbo | EVDM_TPDPOPAttendance | 9 |
| 219 | dbo | EVDM_TPDPOPAttendanceLog | 13 |
| 220 | dbo | EVDM_TPDPOPBaseProcess | 8 |
| 221 | dbo | EVDM_TPDPOPBaseProcessLog | 13 |
| 222 | dbo | EVDM_TPDPOPDailyDispWorker | 9 |
| 223 | dbo | EVDM_TPDPOPDailyMultiWorkProc | 20 |
| 224 | dbo | EVDM_TPDPOPDailyProdPlan | 24 |
| 225 | dbo | EVDM_TPDPOPDailyProdPlan_BACKUP20240802 | 23 |
| 226 | dbo | EVDM_TPDPOPDailyProdPlan_BACKUP20241108 | 23 |
| 227 | dbo | EVDM_TPDPOPDailyProdPlanChange | 25 |
| 228 | dbo | EVDM_TPDPOPDailyProdPlanChangeLog | 30 |
| 229 | dbo | EVDM_TPDPOPDailyProdPlanLog | 29 |
| 230 | dbo | EVDM_TPDPOPDailyWork | 20 |
| 231 | dbo | EVDM_TPDPOPDailyWork_20250515 | 20 |
| 232 | dbo | EVDM_TPDPOPDailyWork_250527 | 20 |
| 233 | dbo | EVDM_TPDPOPDailyWork_Back_20241114 | 20 |
| 234 | dbo | EVDM_TPDPOPDailyWork_backup | 19 |
| 235 | dbo | EVDM_TPDPOPDailyWork_Backup_20241114 | 20 |
| 236 | dbo | EVDM_TPDPOPDailyWork202411 | 19 |
| 237 | dbo | EVDM_TPDPOPDailyWork250523 | 20 |
| 238 | dbo | EVDM_TPDPOPDailyWorker | 19 |
| 239 | dbo | EVDM_TPDPOPDailyWorker_20250515 | 17 |
| 240 | dbo | EVDM_TPDPOPDailyWorker_250527 | 17 |
| 241 | dbo | EVDM_TPDPOPDailyWorker_Back_20241114 | 17 |
| 242 | dbo | EVDM_TPDPOPDailyWorker_backup | 16 |
| 243 | dbo | EVDM_TPDPOPDailyWorker250523 | 17 |
| 244 | dbo | EVDM_TPDPOPDailyWorkerLog | 23 |
| 245 | dbo | EVDM_TPDPOPDailyWorkLog | 25 |
| 246 | dbo | EVDM_TPDPOPDailyWorkSub | 10 |
| 247 | dbo | EVDM_TPDPOPDailyWorkSub_250527 | 10 |
| 248 | dbo | EVDM_TPDPOPDailyWorksub_Back_20241114 | 10 |
| 249 | dbo | EVDM_TPDPOPDailyWorkSub_backup | 10 |
| 250 | dbo | EVDM_TPDPOPDailyWorksub_Backup_EndNull | 10 |
| 251 | dbo | EVDM_TPDPOPDailyWorkSub250523 | 10 |
| 252 | dbo | EVDM_TPDPOPDailyWorkSubLog | 15 |
| 253 | dbo | EVDM_TPDPOPInRate | 19 |
| 254 | dbo | EVDM_TPDPOPLocation | 6 |
| 255 | dbo | EVDM_TPDPOPLocationLog | 11 |
| 256 | dbo | EVDM_TPDPOPLocationProc | 8 |
| 257 | dbo | EVDM_TPDPOPLocationProcLog | 13 |
| 258 | dbo | EVDM_TPDPOPProcErrorInfo | 17 |
| 259 | dbo | EVDM_TPDPOPProcErrorInfoLog | 21 |
| 260 | dbo | EVDM_TPDPOPProcErrorResult | 22 |
| 261 | dbo | EVDM_TPDPOPProcErrorResultLog | 25 |
| 262 | dbo | EVDM_TPDPOPProcSpec | 14 |
| 263 | dbo | EVDM_TPDPOPProcSpecLog | 19 |
| 264 | dbo | EVDM_TPDPOPProcType | 6 |
| 265 | dbo | EVDM_TPDPOPProcTypeChkInfo | 12 |
| 266 | dbo | EVDM_TPDPOPProcTypeItem | 26 |
| 267 | dbo | EVDM_TPDPOPProcTypeItemLog | 31 |
| 268 | dbo | EVDM_TPDPOPProcTypeItemSub | 10 |
| 269 | dbo | EVDM_TPDPOPProcTypeItemSubLog | 15 |
| 270 | dbo | EVDM_TPDPOPProcTypeLog | 11 |
| 271 | dbo | EVDM_TPDPOPTemplate | 7 |
| 272 | dbo | EVDM_TPDPOPTemplateItem | 9 |
| 273 | dbo | EVDM_TPDPOPTemplateItemLog | 14 |
| 274 | dbo | EVDM_TPDPOPTemplateLog | 12 |
| 275 | dbo | EVDM_TPDPOPTemplatePlan | 14 |
| 276 | dbo | EVDM_TPDPOPTemplatePlanLog | 19 |
| 277 | dbo | EVDM_TPDPOPWorkHistory | 16 |
| 278 | dbo | Evdm_TPDProcItemAutoSetD | 12 |
| 279 | dbo | Evdm_TPDProcItemAutoSetM | 6 |
| 280 | dbo | evdm_TPDProcTypeItemSub | 11 |
| 281 | dbo | evdm_TPDProcTypeItemSubLog | 13 |
| 282 | dbo | EVDM_TPDSFCItemProcInfoItem | 16 |
| 283 | dbo | EVDM_TPDSFCItemProcInfoItemLog | 18 |
| 284 | dbo | evdm_TPDUnsuitabilityProcType | 6 |
| 285 | dbo | evdm_TPDUnsuitabilityProcTypeLog | 10 |
| 286 | dbo | evdm_TPLMROUItemProcMat | 12 |
| 287 | dbo | evdm_TPLMROUItemProcMat_temp | 10 |
| 288 | dbo | EVDM_TSIASCustProc | 11 |
| 289 | dbo | EVDM_TSIASCustProcItem | 6 |
| 290 | dbo | EVDM_TSIASCustProcItemBuy | 25 |
| 291 | dbo | EVDM_TSIASCustProcItemBuyLog | 29 |
| 292 | dbo | EVDM_TSIASCustProcItemLog | 10 |
| 293 | dbo | EVDM_TSIASCustProcLog | 13 |
| 294 | dbo | evdm_TSIASCustProcQc | 15 |
| 295 | dbo | evdm_TSIASCustProcQc_20110421 | 13 |
| 296 | dbo | evdm_TSIASCustProcQcLog | 19 |
| 297 | dbo | EVDM_TSIASCustProcWorkExtraData | 6 |
| 298 | dbo | EVDM_TSIASCustProcWorkExtraDataLog | 10 |
| 299 | dbo | fine_ops_exceed_templates | 3 |
| 300 | dbo | fine_param_template | 5 |
| 301 | dbo | fine_process_expand | 2 |
| 302 | dbo | fine_process_message | 5 |
| 303 | dbo | INI_TCAMenuProcess | 9 |
| 304 | dbo | OTCAKumsTemplatePgm | 31 |
| 305 | dbo | TMP__TPDProcTypeItemRT20210630 | 17 |
| 306 | dbo | TMP__TPDProcTypeItemTC20210630 | 17 |
| 307 | dbo | Tmp_TPDBaseProcessRT20210630 | 9 |
| 308 | dbo | Tmp_TPDBaseProcessTC20210630 | 9 |
| 309 | dbo | Tmp_TPDProcTypeRT20210630 | 9 |
| 310 | dbo | Tmp_TPDProcTypeTC20210630 | 9 |
| 311 | dbo | Tmp_TPDROUItemProcWCRT | 27 |
| 312 | dbo | Tmp_TPDROUItemProcWCTC | 27 |

---

## 2. 테이블 상세 구조

### _TACAsstAllocProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| AccYM | nchar(6) | YES | NO |
| AsstSeq | int | YES | NO |
| IsProc | nchar(1) | NO | NO |
| Remark | nvarchar(200) | NO | NO |
| GainAmt | decimal | NO | NO |
| DepreAmt | decimal | NO | NO |
| ImpairAmt | decimal | NO | NO |
| BookAmt | decimal | NO | NO |
| IsCoAsst | nchar(1) | NO | NO |
| IsGoodWill | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TACAsstAllocProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| AccYM | nchar(6) | NO | NO |
| AsstSeq | int | NO | NO |
| IsProc | nchar(1) | NO | NO |
| Remark | nvarchar(200) | NO | NO |
| GainAmt | decimal | NO | NO |
| DepreAmt | decimal | NO | NO |
| ImpairAmt | decimal | NO | NO |
| BookAmt | decimal | NO | NO |
| IsCoAsst | nchar(1) | NO | NO |
| IsGoodWill | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TACAsstAllocProcRev

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| AccYM | nchar(6) | YES | NO |
| AsstSeq | int | YES | NO |
| CGUnit | int | YES | NO |
| RevBookAmt | decimal | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TACAsstAllocProcRevLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| AccYM | nchar(6) | NO | NO |
| AsstSeq | int | NO | NO |
| CGUnit | int | NO | NO |
| RevBookAmt | decimal | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TACCFSExtractProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| CFSCoUnit | int | NO | NO |
| AccYM | nchar(6) | NO | NO |
| TargetSeq | int | NO | NO |
| SMAccStd | int | NO | NO |
| IsEnd | nchar(1) | NO | YES |
| ProcResult | nvarchar(100) | NO | YES |
| ResultDesc | nvarchar(40) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| StartTime | datetime | NO | YES |
| EndTime | datetime | NO | YES |
| IsError | nchar(1) | NO | YES |

### _TACCFSExtractProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| CFSCoUnit | int | NO | NO |
| AccYM | nchar(6) | NO | YES |
| TargetSeq | int | NO | YES |
| SMAccStd | int | NO | NO |
| IsEnd | nchar(1) | NO | YES |
| ProcResult | nvarchar(100) | NO | YES |
| ResultDesc | nvarchar(40) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| StartTime | datetime | NO | YES |
| EndTime | datetime | NO | YES |
| IsError | nchar(1) | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TBSCBKPITemplate

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| KPISeq | int | YES | NO |
| KPIName | nvarchar(100) | NO | NO |
| SMKPIPattern | int | NO | NO |
| KPIDefine | nvarchar(200) | NO | NO |
| EvalFormula | nvarchar(200) | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| EvalGradeSeq | int | NO | NO |
| CycleSeq | int | NO | NO |
| UMKPIUnit | int | NO | NO |
| SMPlanInputKind | int | NO | NO |
| SMResultInputKind | int | NO | NO |
| IsKPIUse | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TBSCBKPITemplateLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| KPISeq | int | NO | NO |
| KPIName | nvarchar(100) | NO | NO |
| SMKPIPattern | int | NO | NO |
| KPIDefine | nvarchar(200) | NO | NO |
| EvalFormula | nvarchar(200) | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| EvalGradeSeq | int | NO | NO |
| CycleSeq | int | NO | NO |
| UMKPIUnit | int | NO | NO |
| SMPlanInputKind | int | NO | NO |
| SMResultInputKind | int | NO | NO |
| IsKPIUse | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TCACodeHelpOption

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| Seq | int | NO | NO |
| CompanySeq | int | YES | NO |
| CodeHelpSeq | int | YES | NO |
| OptionSeq | int | YES | NO |
| OptionName | nvarchar(100) | NO | NO |
| FieldName | nvarchar(256) | NO | NO |
| IsVisible | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| WordSeq | int | NO | YES |

### _TCACodeHelpOptionLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | YES |
| CodeHelpSeq | int | NO | YES |
| OptionSeq | int | NO | YES |
| Seq | int | NO | YES |
| OptionName | nvarchar(100) | NO | NO |
| FieldName | nvarchar(256) | NO | NO |
| IsVisible | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TCACodeHelpOptionSite

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| Seq | int | NO | YES |
| CompanySeq | int | NO | NO |
| CodeHelpSeq | int | NO | NO |
| OptionSeq | int | NO | NO |
| OptionName | nvarchar(100) | NO | NO |
| IsVisible | nchar(1) | NO | NO |
| WordSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TCACodeHelpOptionSiteLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| Seq | int | NO | YES |
| CompanySeq | int | NO | YES |
| CodeHelpSeq | int | NO | YES |
| OptionSeq | int | NO | YES |
| OptionName | nvarchar(100) | NO | YES |
| WordSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| IsVisible | nchar(1) | NO | YES |

### _TCALicenseProcessMenu

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LicenseSeq | int | YES | NO |
| ProcessMenuSeq | int | YES | NO |
| No | int | NO | NO |
| Remark | nvarchar(400) | NO | NO |
| RegUserSeq | int | NO | NO |
| RegDateTime | datetime | NO | NO |
| LastDateTime | datetime | NO | NO |
| LastUserSeq | int | NO | NO |

### _TCAMenuProcess

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | YES |
| MenuFunctionSeq | int | NO | YES |
| MenuProcessSeq | int | NO | YES |
| MenuProcessName | nvarchar(255) | NO | YES |
| ParentMenuProcessSeq | int | NO | YES |
| ProcessSort | int | NO | YES |
| WordSeq | int | NO | YES |
| DefPgmSeq | int | NO | YES |
| Remark | nvarchar(255) | NO | YES |
| SMUserType | int | NO | YES |
| MenuProcessImg | nvarchar(30) | NO | YES |

### _TCAMenuProcess_20110414

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | YES |
| MenuFunctionSeq | int | NO | YES |
| MenuProcessSeq | int | NO | YES |
| MenuProcessName | nvarchar(255) | NO | YES |
| ParentMenuProcessSeq | int | NO | YES |
| ProcessSort | int | NO | YES |
| WordSeq | int | NO | YES |
| DefPgmSeq | int | NO | YES |
| Remark | nvarchar(255) | NO | YES |
| SMUserType | int | NO | YES |

### _TCAMenuProcess_M

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | YES |
| MenuFunctionSeq | int | NO | YES |
| MenuProcessSeq | int | NO | YES |
| UserSeq | int | NO | YES |
| MenuProcessName | nvarchar(255) | NO | YES |
| ParentMenuProcessSeq | int | NO | YES |
| ProcessSort | int | NO | YES |
| WordSeq | int | NO | YES |
| DefPgmSeq | int | NO | YES |
| Remark | nvarchar(255) | NO | YES |
| SMUserType | int | NO | YES |
| MenuProcessImg | nvarchar(30) | NO | YES |

### _TCAMenuProcessLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | YES |
| MenuFunctionSeq | int | NO | YES |
| MenuProcessSeq | int | NO | YES |
| MenuProcessName | nvarchar(255) | NO | YES |
| ParentMenuProcessSeq | int | NO | YES |
| ProcessSort | int | NO | YES |
| WordSeq | int | NO | YES |
| DefPgmSeq | int | NO | YES |
| Remark | nvarchar(255) | NO | YES |
| SMUserType | int | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TCAMenuProcessSecu

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| UserSeq | int | NO | YES |
| MenuFunctionSeq | int | NO | YES |
| MenuProcessSeq | int | NO | YES |
| Secu | nchar(1) | NO | NO |
| SecuLevel | int | NO | NO |
| UnitSecu | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TCAMessageTemplate

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| TemplateSeq | int | NO | NO |
| TemplateName | nvarchar(512) | NO | NO |
| MessageType | int | NO | NO |
| Content | nvarchar(-1) | NO | NO |
| GenerateSPId | nvarchar(200) | NO | YES |
| CrUserSeq | int | NO | NO |
| CrDateTime | datetime | NO | NO |

### _TCASecuMessageTemplate

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| LanguageSeq | int | NO | NO |
| MessageType | int | NO | NO |
| ImagePath | nvarchar(200) | NO | YES |
| SecuMessage | nvarchar(-1) | NO | YES |
| SecuPasswordType | int | NO | YES |
| Param1 | nvarchar(100) | NO | YES |
| Param2 | nvarchar(100) | NO | YES |
| ServerUrl | nvarchar(200) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TCASecuMessageTemplateLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| LanguageSeq | int | NO | NO |
| MessageType | int | NO | NO |
| ImagePath | nvarchar(200) | NO | YES |
| SecuMessage | nvarchar(-1) | NO | YES |
| SecuPasswordType | int | NO | YES |
| Param1 | nvarchar(100) | NO | YES |
| Param2 | nvarchar(100) | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ServerUrl | nvarchar(200) | NO | YES |

### _TCASetupMessageTemplate

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| LanguageSeq | int | NO | NO |
| ImagePath | nvarchar(200) | NO | YES |
| Message | nvarchar(-1) | NO | YES |
| SetupGuid | nvarchar(100) | NO | YES |

### _TCASetupMessageTemplateLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| LanguageSeq | int | NO | NO |
| ImagePath | nvarchar(200) | NO | YES |
| Message | nvarchar(-1) | NO | YES |
| SetupGuid | nvarchar(100) | NO | YES |

### _TCFSCollectProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| CFSSttlSeq | int | NO | NO |
| CoUnit | int | NO | NO |
| TargetSeq | int | NO | NO |
| ProcDate | nchar(8) | NO | NO |
| IsEnd | nchar(1) | NO | NO |
| Result | nchar(1) | NO | NO |
| ResultDesc | nvarchar(40) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TCFSCollectProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| CFSSttlSeq | int | NO | NO |
| CoUnit | int | NO | NO |
| TargetSeq | int | NO | NO |
| ProcDate | nchar(8) | NO | NO |
| IsEnd | nchar(1) | NO | NO |
| Result | nchar(1) | NO | NO |
| ResultDesc | nvarchar(40) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TCFSDataCopyProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| CFSSttlSeq | int | NO | NO |
| TgCFSSttlSeq | int | NO | NO |
| CoUnit | int | NO | NO |
| CFSUnit | int | NO | NO |
| TargetSeq | int | NO | NO |
| Serl | int | NO | NO |
| SMInputType | int | NO | NO |
| IsEnd | nchar(1) | NO | NO |
| IsError | nchar(1) | NO | NO |
| ProcResult | nvarchar(100) | NO | NO |
| StartTime | datetime | NO | NO |
| EndTime | datetime | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TCFSDataCopyProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| CFSSttlSeq | int | NO | NO |
| TgCFSSttlSeq | int | NO | NO |
| CoUnit | int | NO | NO |
| CFSUnit | int | NO | NO |
| TargetSeq | int | NO | NO |
| Serl | int | NO | NO |
| SMInputType | int | NO | NO |
| IsEnd | nchar(1) | NO | NO |
| IsError | nchar(1) | NO | NO |
| ProcResult | nvarchar(100) | NO | NO |
| StartTime | datetime | NO | NO |
| EndTime | datetime | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TCFSMatchKindExtractProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| MatchKind | int | NO | NO |
| CFSSttlSeq | int | NO | NO |
| CoUnit | int | NO | NO |
| IsEnd | nchar(1) | NO | NO |
| IsError | nchar(1) | NO | NO |
| ProcResult | nvarchar(100) | NO | NO |
| ResultDesc | nvarchar(40) | NO | NO |
| StartTime | datetime | NO | NO |
| EndTime | datetime | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TCFSMatchKindExtractProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| MatchKind | int | NO | NO |
| CFSSttlSeq | int | NO | NO |
| CoUnit | int | NO | NO |
| IsEnd | nchar(1) | NO | NO |
| IsError | nchar(1) | NO | NO |
| ProcResult | nvarchar(100) | NO | NO |
| ResultDesc | nvarchar(40) | NO | NO |
| StartTime | datetime | NO | NO |
| EndTime | datetime | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TCFSSttlProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| AccYear | nchar(4) | YES | NO |
| Amd | int | YES | NO |
| WorkSeq | int | YES | NO |
| WorkCont | nvarchar(100) | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| StartTime | datetime | NO | NO |
| EndTime | datetime | NO | NO |
| IsEnd | nchar(1) | NO | NO |
| IsError | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| UserName | nvarchar(100) | NO | NO |

### _TCFSSttlProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| AccYear | nchar(4) | NO | NO |
| Amd | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkCont | nvarchar(100) | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| StartTime | datetime | NO | NO |
| EndTime | datetime | NO | NO |
| IsEnd | nchar(1) | NO | NO |
| IsError | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| UserName | nvarchar(100) | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TCOMMileageProcMethod

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcMethodSerl | int | YES | NO |
| SMMileageDiv | int | NO | NO |
| ProcMethodName | nvarchar(100) | NO | NO |
| ProcSPName | nvarchar(100) | NO | NO |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TCOMMileageProcMethodLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcMethodSerl | int | NO | NO |
| SMMileageDiv | int | NO | NO |
| ProcMethodName | nvarchar(100) | NO | NO |
| ProcSPName | nvarchar(100) | NO | NO |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TESMBStdProcAsItem

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| StdCostYM | nchar(6) | NO | NO |
| SMRegType | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TESMBStdProcAsItemLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| StdCostYM | nchar(6) | NO | NO |
| SMRegType | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TESMCProdFProcStock

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| CostKeySeq | int | NO | NO |
| CostUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| WorkOrderSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| InOutKind | int | NO | NO |
| InOut | int | NO | NO |
| Qty | decimal | NO | NO |
| Amt | decimal | NO | NO |
| DisUseQty | decimal | NO | YES |
| DisUseCost | decimal | NO | YES |

### _TESMCProdFProcStockAmt

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| CostKeySeq | int | NO | NO |
| CostUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| WorkOrderSeq | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| CostAccSeq | int | NO | NO |
| InOutKind | int | NO | NO |
| InOut | int | NO | NO |
| Qty | decimal | NO | NO |
| Amt | decimal | NO | NO |
| DisUseQty | decimal | NO | YES |
| DisUseCost | decimal | NO | YES |

### _TESMCProdFProcStockAmtLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| CostKeySeq | int | NO | NO |
| CostUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| WorkOrderSeq | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| CostAccSeq | int | NO | NO |
| InOutKind | int | NO | NO |
| InOut | int | NO | NO |
| Qty | decimal | NO | NO |
| Amt | decimal | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TESMCProdFProcStockLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| CostKeySeq | int | NO | NO |
| CostUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| WorkOrderSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| InOutKind | int | NO | NO |
| InOut | int | NO | NO |
| Qty | decimal | NO | NO |
| Amt | decimal | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TESMCProdProcCostRate

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| CostUnit | int | NO | NO |
| CostKeySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| WorkOrderSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| AssySeq | int | NO | NO |
| CostAccSeq | int | NO | NO |
| DriverSeq | int | NO | NO |
| DriverValue | decimal | NO | NO |
| DriverRate | decimal | NO | NO |

### _TESMCProdProcCostRlt

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| CostUnit | int | NO | NO |
| CostKeySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| WorkOrderSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| AssySeq | int | NO | NO |
| CostAccSeq | int | NO | NO |
| Amt | decimal | NO | NO |

### _TESMCProdProcCostTgtAmt

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| CostUnit | int | NO | NO |
| CostKeySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| CostAccSeq | int | NO | NO |
| Amt | decimal | NO | NO |

### _TESMCSttlProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| CostKeySeq | int | NO | NO |
| SttlProcSeq | int | NO | NO |
| CostUnit | int | NO | NO |
| WorkCont | nvarchar(100) | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| StartTime | datetime | NO | NO |
| EndTime | datetime | NO | NO |
| IsEnd | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| IsError | nchar(1) | NO | NO |
| AccUnit | int | NO | NO |
| ProfCostUnit | int | NO | YES |

### _TFTACostProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| CostUnit | int | YES | NO |
| CostMonth | nchar(6) | YES | NO |
| FTASeq | int | YES | NO |
| BatchSeq | int | NO | YES |
| IsCompleted | nchar(1) | NO | YES |
| StartTime | datetime | NO | YES |
| EndTime | datetime | NO | YES |
| Remark | nvarchar(500) | NO | YES |
| RegUserSeq | int | NO | YES |

### _TFTACostProcAccStock

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| CostYM | nchar(6) | YES | NO |
| CostUnit | int | YES | NO |
| FTASeq | int | YES | NO |
| GoodItemCd | nchar(10) | YES | NO |
| AssyItemCd | nchar(10) | YES | NO |
| ProcCd | nchar(5) | YES | NO |
| SMCostKind | int | YES | NO |
| IsCO | nchar(1) | YES | NO |
| Qty | decimal | NO | NO |
| Amt | decimal | NO | NO |

### _TFTACostProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | YES |
| LogDateTime | datetime | NO | YES |
| LogType | nchar(1) | NO | YES |
| CompanySeq | int | NO | YES |
| CostUnit | int | NO | YES |
| CostMonth | nchar(6) | NO | YES |
| FTASeq | int | NO | YES |
| BatchSeq | int | NO | YES |
| IsCompleted | nchar(1) | NO | YES |
| StartTime | datetime | NO | YES |
| EndTime | datetime | NO | YES |
| Remark | nvarchar(500) | NO | YES |
| RegUserSeq | int | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TFTACostProcQty

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| CostUnit | int | YES | NO |
| CostYM | nchar(6) | YES | NO |
| GoodItemCd | nchar(10) | YES | NO |
| AssyItemCd | nchar(10) | YES | NO |
| MatQty | decimal | NO | NO |
| LaborQty | decimal | NO | NO |
| ExpQty | decimal | NO | NO |
| ProcQty | decimal | NO | NO |
| COMatQty | decimal | NO | YES |
| NCOMatQty | decimal | NO | YES |

### _TFTACostProcStock

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| CostYM | nchar(6) | YES | NO |
| CostUnit | int | YES | NO |
| FTASeq | int | YES | NO |
| GoodItemCd | nchar(10) | YES | NO |
| AssyItemCd | nchar(10) | YES | NO |
| ProcCd | nchar(5) | YES | NO |
| IsCO | nchar(1) | YES | NO |
| Qty | decimal | NO | NO |
| Amt | decimal | NO | NO |

### _TFTAHUBCOConfirmProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcContent | nvarchar(100) | NO | NO |
| CODocNo | nchar(25) | NO | NO |
| CODocSerl | int | NO | NO |
| RegUserSeq | int | NO | NO |
| RegDateTime | datetime | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TFTAIFBaseProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcCd | nchar(5) | YES | NO |
| ProcName | nvarchar(50) | NO | NO |

### _TFTAIFCostProcQty

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| CostUnit | int | YES | NO |
| CostYM | nchar(6) | YES | NO |
| DeptCd | nchar(10) | YES | NO |
| GoodItemCd | nchar(10) | YES | NO |
| AssyItemCd | nchar(10) | YES | NO |
| ProcCd | nchar(5) | YES | NO |
| MatQty | decimal | NO | NO |
| LaborQty | decimal | NO | NO |
| ExpQty | decimal | NO | NO |
| ProcQty | decimal | NO | NO |

### _TFTASpecificProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| SMSpProcTypeSeq | int | YES | NO |
| Remark | nvarchar(100) | NO | NO |
| SMApplyStd | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LastUserSeq | int | NO | NO |

### _TFTASpecificProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| SMSpProcTypeSeq | int | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| SMApplyStd | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LastUserSeq | int | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TFTASpecificProcSub

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| SMSpProcTypeSeq | int | YES | NO |
| ProcCd | nchar(10) | YES | NO |
| LastDateTime | datetime | NO | NO |
| LastUserSeq | int | NO | NO |

### _TFTASpecificProcSubLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| SMSpProcTypeSeq | int | NO | NO |
| ProcCd | nchar(10) | NO | NO |
| LastDateTime | datetime | NO | NO |
| LastUserSeq | int | NO | NO |

### _TFTASttlProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| WorkSeq | int | YES | NO |
| CostYM | nchar(6) | YES | NO |
| SttlProcSeq | int | YES | NO |
| AccUnit | int | NO | NO |
| FTASeq | int | NO | NO |
| WorkCont | nvarchar(100) | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| StartTime | datetime | NO | NO |
| EndTime | datetime | NO | NO |
| IsEnd | nchar(1) | NO | NO |
| IsError | nchar(1) | NO | NO |
| StdDate | nchar(8) | YES | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TIFRSConWorkProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkProcSeq | int | NO | NO |
| ProcYM | nchar(8) | NO | NO |
| RxTableSeq | int | NO | NO |
| WorkCont | nvarchar(100) | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| StartTime | datetime | NO | NO |
| EndTime | datetime | NO | NO |
| IsEnd | nchar(1) | NO | NO |
| IsError | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TIFRSConWorkProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkProcSeq | int | NO | NO |
| ProcYM | nchar(8) | NO | NO |
| RxTableSeq | int | NO | NO |
| WorkCont | nvarchar(200) | NO | NO |
| Remark | nvarchar(200) | NO | NO |
| StartTime | datetime | NO | NO |
| EndTime | datetime | NO | NO |
| IsEnd | nchar(2) | NO | NO |
| IsError | nchar(2) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPDBaseDailyWorkcenterWorkEmp

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| FactUnit | int | YES | NO |
| WorkDate | int | YES | NO |
| WorkcenterSeq | int | YES | NO |
| EmpNum | decimal | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDBaseDailyWorkcenterWorkEmpLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| WorkDate | int | NO | NO |
| WorkcenterSeq | int | NO | NO |
| EmpNum | decimal | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPDBaseItemProcMethod

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| FactUnit | int | YES | NO |
| ItemSeq | int | YES | NO |
| ProcRev | nchar(2) | YES | NO |
| ProcSeq | int | YES | NO |
| Serl | int | YES | NO |
| ProcMethod | nvarchar(-1) | NO | NO |
| SpecialSpec | nvarchar(-1) | NO | NO |
| AttentionSpec | nvarchar(-1) | NO | NO |
| ProcMethodText | nvarchar(-1) | NO | NO |
| SpecialSpecText | nvarchar(-1) | NO | NO |
| AttentionSpecText | nvarchar(-1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDBaseItemProcMethodLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| ProcMethod | nvarchar(-1) | NO | NO |
| SpecialSpec | nvarchar(-1) | NO | NO |
| AttentionSpec | nvarchar(-1) | NO | NO |
| ProcMethodText | nvarchar(-1) | NO | NO |
| SpecialSpecText | nvarchar(-1) | NO | NO |
| AttentionSpecText | nvarchar(-1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPDBaseProcess

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcSeq | int | YES | NO |
| ProcName | nvarchar(50) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| FileSeq | int | NO | YES |
| FileName | nvarchar(500) | NO | YES |
| Remark | nvarchar(1000) | NO | YES |

### _TPDBaseProcessLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcName | nvarchar(50) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |
| FileSeq | int | NO | YES |
| FileName | nvarchar(500) | NO | YES |
| Remark | nvarchar(1000) | NO | YES |

### _TPDBOMECOApplyProcMat

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ECOSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| ItemBomRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDBOMECOApplyProcMatLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ECOSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| ItemBomRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDBOMECOProcApply

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ECOSeq | int | YES | NO |
| ProcApplySerl | int | YES | NO |
| ItemSeq | int | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ChgProcRev | nchar(2) | NO | NO |
| IsRevUp | nchar(1) | NO | NO |
| ItemBomRev | nchar(2) | NO | NO |
| ChgItemBomRev | nchar(2) | NO | NO |
| IsApplied | nchar(1) | NO | NO |
| ProcRevName | nvarchar(100) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDBOMECOProcApplyLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ECOSeq | int | NO | NO |
| ProcApplySerl | int | NO | NO |
| ItemSeq | int | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ChgProcRev | nchar(2) | NO | NO |
| IsRevUp | nchar(1) | NO | NO |
| ItemBomRev | nchar(2) | NO | NO |
| ChgItemBomRev | nchar(2) | NO | NO |
| IsApplied | nchar(1) | NO | NO |
| ProcRevName | nvarchar(100) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPDBOMProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| GoodSeq | int | YES | NO |
| GoodBomRev | nchar(2) | YES | NO |
| ItemSeq | int | YES | NO |
| ItemBomRev | nchar(2) | YES | NO |
| SubItemSeq | int | YES | NO |
| SubItemBomRev | nchar(2) | YES | NO |
| ProcRev | nchar(2) | YES | NO |
| ProcSeq | int | NO | NO |
| WorkCenterSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ECOSeq | int | NO | YES |

### _TPDBOMProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| GoodSeq | int | NO | NO |
| GoodBomRev | nchar(2) | NO | NO |
| ItemSeq | int | NO | NO |
| ItemBomRev | nchar(2) | NO | NO |
| SubItemSeq | int | NO | NO |
| SubItemBomRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| WorkCenterSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ECOSeq | int | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TPDDailyProdPlanSemiPlan

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| FactUnit | int | YES | NO |
| ProdPlanSeq | int | YES | NO |
| SemiProdPlanSeq | int | YES | NO |
| ItemSeq | int | NO | YES |
| SemiItemSeq | int | NO | YES |

### _TPDMPSDailyProdPlan

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProdPlanSeq | int | YES | NO |
| FactUnit | int | NO | NO |
| ProdPlanNo | nvarchar(30) | NO | NO |
| SrtDate | nchar(8) | NO | NO |
| EndDate | nchar(8) | NO | NO |
| DeptSeq | int | NO | NO |
| WorkcenterSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| UnitSeq | int | NO | NO |
| BaseStkQty | decimal | NO | YES |
| PreSalesQty | decimal | NO | YES |
| SOQty | decimal | NO | YES |
| StkQty | decimal | NO | YES |
| PreInQty | decimal | NO | YES |
| ProdQty | decimal | NO | YES |
| StdProdQty | decimal | NO | YES |
| SMSource | int | NO | NO |
| SourceSeq | int | NO | NO |
| SourceSerl | int | NO | NO |
| Remark | nvarchar(200) | NO | NO |
| IsCfm | nchar(1) | NO | NO |
| CfmEmpSeq | int | NO | NO |
| CfmDate | nchar(8) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| BatchSeq | int | NO | YES |
| StdUnitSeq | int | NO | YES |
| StockInDate | nchar(8) | NO | YES |
| ProgFromSeq | int | NO | YES |
| ProgFromSerl | int | NO | YES |
| ProgFromSubSerl | int | NO | YES |
| ProgFromTableSeq | int | NO | YES |
| WorkCond1 | nvarchar(500) | NO | YES |
| WorkCond2 | nvarchar(500) | NO | YES |
| WorkCond3 | nvarchar(500) | NO | YES |
| WorkCond4 | decimal | NO | YES |
| WorkCond5 | decimal | NO | YES |
| WorkCond6 | decimal | NO | YES |
| WorkCond7 | decimal | NO | YES |

### _TPDMPSDailyProdPlan_Confirm

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | YES |
| CfmSeq | int | NO | YES |
| CfmSerl | int | NO | YES |
| CfmSubSerl | int | NO | YES |
| CfmSecuSeq | int | NO | YES |
| IsAuto | nchar(1) | NO | YES |
| CfmCode | int | NO | YES |
| CfmDate | nchar(8) | NO | YES |
| CfmEmpSeq | int | NO | YES |
| UMCfmReason | int | NO | YES |
| CfmReason | nvarchar(500) | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPDMPSDailyProdPlan_ConfirmLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | YES |
| LogDateTime | datetime | NO | YES |
| LogType | nchar(1) | NO | YES |
| CompanySeq | int | NO | YES |
| CfmSeq | int | NO | YES |
| CfmSerl | int | NO | YES |
| CfmSubSerl | int | NO | YES |
| CfmSecuSeq | int | NO | YES |
| IsAuto | nchar(1) | NO | YES |
| CfmCode | int | NO | YES |
| CfmDate | nchar(8) | NO | YES |
| CfmEmpSeq | int | NO | YES |
| UMCfmReason | int | NO | YES |
| CfmReason | nvarchar(500) | NO | YES |
| LastDateTime | datetime | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TPDMPSDailyProdPlan_Prog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | YES |
| FromSeq | int | NO | YES |
| FromSerl | int | NO | YES |
| FromSubSerl | int | NO | YES |
| ToTableSeq | int | NO | YES |
| ToSeq | int | NO | YES |
| ToSerl | int | NO | YES |
| ToSubSerl | int | NO | YES |
| FromQty | decimal | NO | YES |
| FromSTDQty | decimal | NO | YES |
| FromAmt | decimal | NO | YES |
| FromVAT | decimal | NO | YES |
| ToQty | decimal | NO | YES |
| ToSTDQty | decimal | NO | YES |
| ToAmt | decimal | NO | YES |
| ToVAT | decimal | NO | YES |
| IsNext | int | NO | YES |
| PrevFromTableSeq | int | NO | YES |

### _TPDMPSDailyProdPlan_Source

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ToSeq | int | NO | NO |
| ToSerl | int | NO | NO |
| ToSubSerl | int | NO | NO |
| FromTableSeq | int | NO | NO |
| FromSeq | int | NO | NO |
| FromSerl | int | NO | NO |
| FromSubSerl | int | NO | NO |
| ToQty | decimal | NO | NO |
| ToSTDQty | decimal | NO | NO |
| ToAmt | decimal | NO | NO |
| ToVAT | decimal | NO | NO |
| FromQty | decimal | NO | NO |
| FromSTDQty | decimal | NO | NO |
| FromAmt | decimal | NO | NO |
| FromVAT | decimal | NO | NO |

### _TPDMPSDailyProdPlanExcel

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| FactUnit | int | YES | NO |
| PlanYM | nchar(6) | YES | NO |
| ProdPlanDate | nchar(8) | YES | NO |
| PlanSeq | int | YES | NO |
| ItemSeq | int | YES | NO |
| ProdPlanQty | decimal | NO | NO |
| SalesQty | decimal | NO | NO |
| ProdPlanTime | decimal | NO | NO |
| EquipQty | decimal | NO | NO |
| ShiftQty | decimal | NO | NO |
| ProdPlanNo | nvarchar(30) | NO | NO |
| ProdPlanSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDMPSDailyProdPlanExcelLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| PlanYM | nchar(6) | NO | NO |
| ProdPlanDate | nchar(8) | NO | NO |
| PlanSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| ProdPlanQty | decimal | NO | NO |
| SalesQty | decimal | NO | NO |
| ProdPlanTime | decimal | NO | NO |
| EquipQty | decimal | NO | NO |
| ShiftQty | decimal | NO | NO |
| ProdPlanNo | nvarchar(30) | NO | NO |
| ProdPlanSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPDMPSDailyProdPlanLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ProdPlanNo | nvarchar(30) | NO | NO |
| SrtDate | nchar(8) | NO | NO |
| EndDate | nchar(8) | NO | NO |
| DeptSeq | int | NO | NO |
| WorkcenterSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| UnitSeq | int | NO | NO |
| BaseStkQty | decimal | NO | YES |
| PreSalesQty | decimal | NO | YES |
| SOQty | decimal | NO | YES |
| StkQty | decimal | NO | YES |
| PreInQty | decimal | NO | YES |
| ProdQty | decimal | NO | YES |
| StdProdQty | decimal | NO | YES |
| SMSource | int | NO | NO |
| SourceSeq | int | NO | NO |
| SourceSerl | int | NO | NO |
| Remark | nvarchar(200) | NO | NO |
| IsCfm | nchar(1) | NO | NO |
| CfmEmpSeq | int | NO | NO |
| CfmDate | nchar(8) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| BatchSeq | int | NO | YES |
| StdUnitSeq | int | NO | YES |
| StockInDate | nchar(8) | NO | YES |
| LogPgmSeq | int | NO | YES |
| WorkCond1 | nvarchar(500) | NO | YES |
| WorkCond2 | nvarchar(500) | NO | YES |
| WorkCond3 | nvarchar(500) | NO | YES |
| WorkCond4 | decimal | NO | YES |
| WorkCond5 | decimal | NO | YES |
| WorkCond6 | decimal | NO | YES |
| WorkCond7 | decimal | NO | YES |

### _TPDMPSProdPlanProcMat

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| IsMainMatYn | nchar(2) | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| AssyQtyNumerator | decimal | NO | NO |
| AssyQtyDenominator | decimal | NO | NO |
| MatItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| NeedQtyNumerator | decimal | NO | NO |
| NeedQtyDenominator | decimal | NO | NO |
| SMDelvType | int | NO | NO |
| InLossRate | decimal | NO | YES |
| OutLossRate | decimal | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDMPSProdPlanProcMatLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(2) | NO | NO |
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| IsMainMatYn | nchar(2) | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| AssyQtyNumerator | decimal | NO | NO |
| AssyQtyDenominator | decimal | NO | NO |
| MatItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| NeedQtyNumerator | decimal | NO | NO |
| NeedQtyDenominator | decimal | NO | NO |
| SMDelvType | int | NO | NO |
| InLossRate | decimal | NO | YES |
| OutLossRate | decimal | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPDMPSProdReqItemProcMat

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ProdReqSeq | int | NO | NO |
| ProdReqSerl | int | NO | NO |
| IsMainMatYn | nchar(2) | NO | NO |
| OrderSeq | int | NO | NO |
| OrderSerl | int | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| AssyQtyNumerator | decimal | NO | NO |
| AssyQtyDenominator | decimal | NO | NO |
| MatItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| NeedQtyNumerator | decimal | NO | NO |
| NeedQtyDenominator | decimal | NO | NO |
| SMDelvType | int | NO | NO |
| InLossRate | decimal | NO | YES |
| OutLossRate | decimal | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDProcType

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcTypeSeq | int | YES | NO |
| ProcTypeName | nvarchar(40) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| FileSeq | int | NO | YES |
| FileName | nvarchar(500) | NO | YES |
| Remark | nvarchar(1000) | NO | YES |

### _TPDProcTypeItem

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcTypeSeq | int | YES | NO |
| Serl | int | YES | NO |
| ProcSeq | int | NO | NO |
| ProcNo | int | NO | NO |
| IsProcQC | nchar(1) | NO | NO |
| IsLastProc | nchar(1) | NO | NO |
| IsBNProc | nchar(1) | NO | NO |
| OverLapRate | decimal | NO | NO |
| ToProcNo | int | NO | NO |
| SMToProcMovQty | int | NO | NO |
| IsCriticalPath | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| MatCostRate | decimal | NO | YES |
| LabCostRate | decimal | NO | YES |
| EtcCostRate | decimal | NO | YES |

### _TPDProcTypeItemLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| Serl | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcNo | int | NO | NO |
| IsProcQC | nchar(1) | NO | NO |
| IsLastProc | nchar(1) | NO | NO |
| IsBNProc | nchar(1) | NO | NO |
| OverLapRate | decimal | NO | NO |
| ToProcNo | int | NO | NO |
| SMToProcMovQty | int | NO | NO |
| IsCriticalPath | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| MatCostRate | decimal | NO | YES |
| LabCostRate | decimal | NO | YES |
| EtcCostRate | decimal | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TPDProcTypeLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcTypeName | nvarchar(40) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| FileSeq | int | NO | YES |
| FileName | nvarchar(500) | NO | YES |
| Remark | nvarchar(1000) | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TPDQAProcQcTitle

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcQCSeq | int | YES | NO |
| ProcSeq | int | NO | NO |
| UMQCTitleSeq | int | NO | NO |
| TestingCond | nvarchar(100) | NO | NO |
| SMInputTypeSeq | int | NO | NO |
| UpperLimit | nvarchar(100) | NO | NO |
| LowerLimit | nvarchar(100) | NO | NO |
| UMQCUnitSeq | int | NO | NO |
| Remark | nvarchar(100) | NO | NO |

### _TPDQAProcQcTitleLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcQCSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| UMQCTitleSeq | int | NO | NO |
| TestingCond | nvarchar(100) | NO | NO |
| SMInputTypeSeq | int | NO | NO |
| UpperLimit | nvarchar(100) | NO | NO |
| LowerLimit | nvarchar(100) | NO | NO |
| UMQCUnitSeq | int | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPDQCLastProcBad

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| QCSeq | int | YES | NO |
| BadQty | decimal | NO | NO |
| ProgFromSeq | int | NO | YES |
| ProgFromSerl | int | NO | YES |
| ProgFromSubSerl | int | NO | YES |
| ProgFromTableSeq | int | NO | YES |

### _TPDQCLastProcBad_Prog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| FromSeq | int | NO | NO |
| FromSerl | int | NO | NO |
| FromSubSerl | int | NO | NO |
| ToTableSeq | int | NO | NO |
| ToSeq | int | NO | NO |
| ToSerl | int | NO | NO |
| ToSubSerl | int | NO | NO |
| FromQty | decimal | NO | NO |
| FromSTDQty | decimal | NO | NO |
| FromAmt | decimal | NO | NO |
| FromVAT | decimal | NO | NO |
| ToQty | decimal | NO | NO |
| ToSTDQty | decimal | NO | NO |
| ToAmt | decimal | NO | NO |
| ToVAT | decimal | NO | NO |
| IsNext | int | NO | NO |
| PrevFromTableSeq | int | NO | NO |

### _TPDQCLastProcBad_Source

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | YES |
| ToSeq | int | NO | YES |
| ToSerl | int | NO | YES |
| ToSubSerl | int | NO | YES |
| FromTableSeq | int | NO | YES |
| FromSeq | int | NO | YES |
| FromSerl | int | NO | YES |
| FromSubSerl | int | NO | YES |
| ToQty | decimal | NO | YES |
| ToSTDQty | decimal | NO | YES |
| ToAmt | decimal | NO | YES |
| ToVAT | decimal | NO | YES |
| FromQty | decimal | NO | YES |
| FromSTDQty | decimal | NO | YES |
| FromAmt | decimal | NO | YES |
| FromVAT | decimal | NO | YES |

### _TPDROUItemProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ItemSeq | int | YES | NO |
| ProcRev | nchar(2) | YES | NO |
| Serl | int | YES | NO |
| ProcSeq | int | NO | NO |
| AssySeq | int | NO | NO |
| AssyQty | decimal | NO | NO |
| ProcNo | int | NO | NO |
| IsProcQC | nchar(1) | NO | NO |
| IsLastProc | nchar(1) | NO | NO |
| IsBNProc | nchar(1) | NO | NO |
| OverLapRate | decimal | NO | NO |
| ToProcNo | int | NO | NO |
| SMToProcMovType | int | NO | NO |
| IsCriticalPath | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDROUItemProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| Serl | int | NO | NO |
| ProcSeq | int | NO | NO |
| AssySeq | int | NO | NO |
| AssyQty | decimal | NO | NO |
| ProcNo | int | NO | NO |
| IsProcQC | nchar(1) | NO | NO |
| IsLastProc | nchar(1) | NO | NO |
| IsBNProc | nchar(1) | NO | NO |
| OverLapRate | decimal | NO | NO |
| ToProcNo | int | NO | NO |
| SMToProcMovType | int | NO | NO |
| IsCriticalPath | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPDROUItemProcMat

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ItemSeq | int | YES | NO |
| BOMRev | nchar(2) | YES | NO |
| ProcRev | nchar(2) | YES | NO |
| ProcSeq | int | YES | NO |
| Serl | int | YES | NO |
| AssyItemSeq | int | NO | NO |
| AssyQtyNumerator | decimal | NO | NO |
| AssyQtyDenominator | decimal | NO | NO |
| MatItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| NeedQtyNumerator | decimal | NO | NO |
| NeedQtyDenominator | decimal | NO | NO |
| SMDelvType | int | NO | NO |
| InLossRate | decimal | NO | YES |
| OutLossRate | decimal | NO | YES |
| Location | nvarchar(1000) | NO | NO |
| UpperItemSeq | int | NO | NO |
| UpperBOMRev | nchar(2) | NO | NO |
| BOMItemSerl | int | NO | NO |
| ECOSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| Remark | nvarchar(500) | NO | YES |
| Memo1 | nvarchar(100) | NO | YES |
| Memo2 | nvarchar(100) | NO | YES |
| Memo3 | nvarchar(100) | NO | YES |

### _TPDROUItemProcMat_20110126

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| AssyQtyNumerator | decimal | NO | NO |
| AssyQtyDenominator | decimal | NO | NO |
| MatItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| NeedQtyNumerator | decimal | NO | NO |
| NeedQtyDenominator | decimal | NO | NO |
| SMDelvType | int | NO | NO |
| InLossRate | decimal | NO | YES |
| OutLossRate | decimal | NO | YES |
| Location | nvarchar(1000) | NO | NO |
| UpperItemSeq | int | NO | NO |
| UpperBOMRev | nchar(2) | NO | NO |
| BOMItemSerl | int | NO | NO |
| ECOSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| Remark | nvarchar(500) | NO | YES |
| Memo1 | nvarchar(100) | NO | YES |
| Memo2 | nvarchar(100) | NO | YES |
| Memo3 | nvarchar(100) | NO | YES |

### _TPDROUItemProcMat_AB044_0051

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| AssyQtyNumerator | decimal | NO | NO |
| AssyQtyDenominator | decimal | NO | NO |
| MatItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| NeedQtyNumerator | decimal | NO | NO |
| NeedQtyDenominator | decimal | NO | NO |
| SMDelvType | int | NO | NO |
| InLossRate | decimal | NO | YES |
| OutLossRate | decimal | NO | YES |
| Location | nvarchar(1000) | NO | NO |
| UpperItemSeq | int | NO | NO |
| UpperBOMRev | nchar(2) | NO | NO |
| BOMItemSerl | int | NO | NO |
| ECOSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| Remark | nvarchar(500) | NO | YES |
| Memo1 | nvarchar(100) | NO | YES |
| Memo2 | nvarchar(100) | NO | YES |
| Memo3 | nvarchar(100) | NO | YES |

### _TPDROUItemProcMatAdd

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ItemSeq | int | YES | NO |
| ProcSeq | int | YES | NO |
| Serl | int | YES | NO |
| ProdReqSeq | int | NO | NO |
| ProdReqSerl | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| SMAddType | int | NO | NO |
| MatItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| NeedQtyNumerator | decimal | NO | NO |
| NeedQtyDenominator | decimal | NO | NO |
| SMDelvType | int | NO | NO |
| InLossRate | int | NO | NO |
| OutLossRate | int | NO | NO |
| Location | nvarchar(100) | NO | NO |
| ReqType | nchar(1) | NO | NO |
| SourceControlSeq | int | NO | NO |
| SourceControlSerl | int | NO | NO |
| PJTSeq | int | NO | NO |
| WBSSeq | int | NO | NO |
| WorkOrderSeq | int | NO | NO |
| WorkOrderSerl | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDROUItemProcMatAddLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| ProdReqSeq | int | NO | NO |
| ProdReqSerl | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| SMAddType | int | NO | NO |
| MatItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| NeedQtyNumerator | decimal | NO | NO |
| NeedQtyDenominator | decimal | NO | NO |
| SMDelvType | int | NO | NO |
| InLossRate | int | NO | NO |
| OutLossRate | int | NO | NO |
| Location | nvarchar(100) | NO | NO |
| ReqType | nchar(1) | NO | NO |
| SourceControlSeq | int | NO | NO |
| SourceControlSerl | int | NO | NO |
| PJTSeq | int | NO | NO |
| WBSSeq | int | NO | NO |
| WorkOrderSeq | int | NO | NO |
| WorkOrderSerl | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPDROUItemProcMatLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| AssyQtyNumerator | decimal | NO | NO |
| AssyQtyDenominator | decimal | NO | NO |
| MatItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| NeedQtyNumerator | decimal | NO | NO |
| NeedQtyDenominator | decimal | NO | NO |
| SMDelvType | int | NO | NO |
| InLossRate | int | NO | NO |
| OutLossRate | int | NO | NO |
| Location | nvarchar(1000) | NO | NO |
| UpperItemSeq | int | NO | NO |
| UpperBOMRev | nchar(2) | NO | NO |
| BOMItemSerl | int | NO | NO |
| ECOSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| Remark | nvarchar(500) | NO | YES |
| Memo1 | nvarchar(100) | NO | YES |
| Memo2 | nvarchar(100) | NO | YES |
| Memo3 | nvarchar(100) | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TPDROUItemProcQC

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ItemSeq | int | YES | NO |
| ProcRev | nchar(2) | YES | NO |
| ProcSeq | int | YES | NO |
| IsProcQC | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDROUItemProcQCLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| IsProcQC | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPDROUItemProcRev

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ItemSeq | int | YES | NO |
| ProcRev | nchar(2) | YES | NO |
| ProcTypeSeq | int | YES | NO |
| IsProcType | nchar(1) | NO | NO |
| ProcRevName | nvarchar(40) | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDROUItemProcRevFactUnit

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| FactUnit | int | YES | NO |
| ItemSeq | int | YES | NO |
| Serl | int | YES | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| FrDate | nchar(8) | NO | NO |
| ToDate | nchar(8) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDROUItemProcRevFactUnit_20110117

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| Serl | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| FrDate | nchar(8) | NO | NO |
| ToDate | nchar(8) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDROUItemProcRevFactUnitLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| Serl | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| FrDate | nchar(8) | NO | NO |
| ToDate | nchar(8) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPDROUItemProcRevLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcTypeSeq | int | NO | NO |
| IsProcType | nchar(1) | NO | NO |
| ProcRevName | nvarchar(40) | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPDROUItemProcType

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ItemSeq | int | YES | NO |
| ProcTypeSeq | int | YES | NO |
| Serl | int | YES | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDROUItemProcTypeLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| Serl | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPDROUItemProcWC

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| FactUnit | int | YES | NO |
| ItemSeq | int | YES | NO |
| BOMRev | nchar(2) | YES | NO |
| ProcRev | nchar(2) | YES | NO |
| ProcSeq | int | YES | NO |
| Serl | int | YES | NO |
| WorkcenterSeq | int | NO | NO |
| IsBatch | nchar(1) | NO | NO |
| BatchSize | decimal | NO | NO |
| TimeUnit | int | NO | NO |
| StdSetUpTime | decimal | NO | NO |
| StdWorkTime | decimal | NO | NO |
| StdReadyTime | decimal | NO | NO |
| StdMovTime | decimal | NO | NO |
| Ranking | int | NO | NO |
| WorkRate | int | NO | NO |
| IsQC | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| Dummy1 | decimal | NO | YES |
| Dummy2 | decimal | NO | YES |
| Dummy3 | decimal | NO | YES |
| Dummy4 | nvarchar(100) | NO | YES |
| Dummy5 | nvarchar(100) | NO | YES |
| Dummy6 | nvarchar(100) | NO | YES |

### _TPDROUItemProcWC_20110117

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| WorkcenterSeq | int | NO | NO |
| IsBatch | nchar(1) | NO | NO |
| BatchSize | decimal | NO | NO |
| TimeUnit | int | NO | NO |
| StdSetUpTime | decimal | NO | NO |
| StdWorkTime | decimal | NO | NO |
| StdReadyTime | decimal | NO | NO |
| StdMovTime | decimal | NO | NO |
| Ranking | int | NO | NO |
| WorkRate | int | NO | NO |
| IsQC | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDROUItemProcWC_4764_00

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| WorkcenterSeq | int | NO | NO |
| IsBatch | nchar(1) | NO | NO |
| BatchSize | decimal | NO | NO |
| TimeUnit | int | NO | NO |
| StdSetUpTime | decimal | NO | NO |
| StdWorkTime | decimal | NO | NO |
| StdReadyTime | decimal | NO | NO |
| StdMovTime | decimal | NO | NO |
| Ranking | int | NO | NO |
| WorkRate | int | NO | NO |
| IsQC | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| Dummy1 | decimal | NO | YES |
| Dummy2 | decimal | NO | YES |
| Dummy3 | decimal | NO | YES |
| Dummy4 | nvarchar(100) | NO | YES |
| Dummy5 | nvarchar(100) | NO | YES |
| Dummy6 | nvarchar(100) | NO | YES |

### _TPDROUItemProcWC20111031

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| WorkcenterSeq | int | NO | NO |
| IsBatch | nchar(1) | NO | NO |
| BatchSize | decimal | NO | NO |
| TimeUnit | int | NO | NO |
| StdSetUpTime | decimal | NO | NO |
| StdWorkTime | decimal | NO | NO |
| StdReadyTime | decimal | NO | NO |
| StdMovTime | decimal | NO | NO |
| Ranking | int | NO | NO |
| WorkRate | int | NO | NO |
| IsQC | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDROUItemProcWC20150616

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| WorkcenterSeq | int | NO | NO |
| IsBatch | nchar(1) | NO | NO |
| BatchSize | decimal | NO | NO |
| TimeUnit | int | NO | NO |
| StdSetUpTime | decimal | NO | NO |
| StdWorkTime | decimal | NO | NO |
| StdReadyTime | decimal | NO | NO |
| StdMovTime | decimal | NO | NO |
| Ranking | int | NO | NO |
| WorkRate | int | NO | NO |
| IsQC | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| Dummy1 | decimal | NO | YES |
| Dummy2 | decimal | NO | YES |
| Dummy3 | decimal | NO | YES |
| Dummy4 | nvarchar(100) | NO | YES |
| Dummy5 | nvarchar(100) | NO | YES |
| Dummy6 | nvarchar(100) | NO | YES |

### _TPDROUItemProcWCEquip

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ItemSeq | int | YES | NO |
| BOMRev | int | YES | NO |
| ProcRev | nchar(2) | YES | NO |
| ProcSeq | int | YES | NO |
| WorkCenterSeq | int | YES | NO |
| FactUnit | int | YES | NO |
| EquipSeq | int | YES | NO |
| BatchType | int | NO | NO |
| LotSize | decimal | NO | NO |
| TimeUnit | int | NO | NO |
| StdSetUpTime | decimal | NO | NO |
| StdWorkTime | decimal | NO | NO |
| StdReadyTime | decimal | NO | NO |
| StdMovTime | decimal | NO | NO |
| Rank | int | NO | NO |
| EquipType | int | NO | NO |
| IsLeadTime | nchar(1) | NO | NO |
| OverlapRate | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPDROUItemProcWCEquipLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | int | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| WorkCenterSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| EquipSeq | int | NO | NO |
| BatchType | int | NO | NO |
| LotSize | decimal | NO | NO |
| TimeUnit | int | NO | NO |
| StdSetUpTime | decimal | NO | NO |
| StdWorkTime | decimal | NO | NO |
| StdReadyTime | decimal | NO | NO |
| StdMovTime | decimal | NO | NO |
| Rank | int | NO | NO |
| EquipType | int | NO | NO |
| IsLeadTime | nchar(1) | NO | NO |
| OverlapRate | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPDROUItemProcWCLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| WorkcenterSeq | int | NO | NO |
| IsBatch | nchar(1) | NO | NO |
| BatchSize | decimal | NO | NO |
| TimeUnit | int | NO | NO |
| StdSetUpTime | decimal | NO | NO |
| StdWorkTime | decimal | NO | NO |
| StdReadyTime | decimal | NO | NO |
| StdMovTime | decimal | NO | NO |
| Ranking | int | NO | NO |
| WorkRate | int | NO | NO |
| IsQC | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |
| Dummy1 | decimal | NO | YES |
| Dummy2 | decimal | NO | YES |
| Dummy3 | decimal | NO | YES |
| Dummy4 | nvarchar(100) | NO | YES |
| Dummy5 | nvarchar(100) | NO | YES |
| Dummy6 | nvarchar(100) | NO | YES |

### _TPJTERPWorkKindProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ERPWorkKindSeq | int | YES | NO |
| ProcessSerl | int | YES | NO |
| ProcessSeq | int | NO | NO |
| QuerySort | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPJTERPWorkKindProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ERPWorkKindSeq | int | NO | NO |
| ProcessSerl | int | NO | NO |
| ProcessSeq | int | NO | NO |
| QuerySort | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPJTWBSProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| PJTSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| RptCycleSeq | int | NO | NO |
| ProcEmpSeq | int | NO | NO |
| ProcDate | nchar(8) | NO | NO |
| ProcContent | nvarchar(2000) | NO | YES |
| ProcDifference | nvarchar(2000) | NO | YES |
| FileSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| PlanRate | decimal | NO | YES |
| AchRate | decimal | NO | YES |
| PJTCompRate | decimal | NO | YES |

### _TPJTWBSProcDetail

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| PJTSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| RptCycleSeq | int | NO | NO |
| ProcDetailSeq | int | NO | NO |
| WBSSeq | int | NO | NO |
| FrProcDate | nchar(8) | NO | NO |
| ToProcDate | nchar(8) | NO | NO |
| CompRate | decimal | NO | NO |
| ISFinish | nchar(1) | NO | NO |
| Remark | nvarchar(200) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ProgFromSeq | int | NO | YES |
| ProgFromSerl | int | NO | YES |
| ProgFromSubSerl | int | NO | YES |
| ProgFromTableSeq | int | NO | YES |
| PlanRate | decimal | NO | YES |
| AchRate | decimal | NO | YES |

### _TPJTWBSProcDetail_Prog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | YES |
| FromSeq | int | NO | YES |
| FromSerl | int | NO | YES |
| FromSubSerl | int | NO | YES |
| ToTableSeq | int | NO | YES |
| ToSeq | int | NO | YES |
| ToSerl | int | NO | YES |
| ToSubSerl | int | NO | YES |
| FromQty | decimal | NO | YES |
| FromSTDQty | decimal | NO | YES |
| FromAmt | decimal | NO | YES |
| FromVAT | decimal | NO | YES |
| ToQty | decimal | NO | YES |
| ToSTDQty | decimal | NO | YES |
| ToAmt | decimal | NO | YES |
| ToVAT | decimal | NO | YES |
| IsNext | int | NO | YES |
| PrevFromTableSeq | int | NO | YES |

### _TPJTWBSProcDetail_Source

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | YES |
| ToSeq | int | NO | YES |
| ToSerl | int | NO | YES |
| ToSubSerl | int | NO | YES |
| FromTableSeq | int | NO | YES |
| FromSeq | int | NO | YES |
| FromSerl | int | NO | YES |
| FromSubSerl | int | NO | YES |
| ToQty | decimal | NO | YES |
| ToSTDQty | decimal | NO | YES |
| ToAmt | decimal | NO | YES |
| ToVAT | decimal | NO | YES |
| FromQty | decimal | NO | YES |
| FromSTDQty | decimal | NO | YES |
| FromAmt | decimal | NO | YES |
| FromVAT | decimal | NO | YES |

### _TPJTWBSProcDetailLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| PJTSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| RptCycleSeq | int | NO | NO |
| ProcDetailSeq | int | NO | NO |
| WBSSeq | int | NO | NO |
| FrProcDate | nchar(8) | NO | NO |
| ToProcDate | nchar(8) | NO | NO |
| CompRate | decimal | NO | NO |
| ISFinish | nchar(1) | NO | NO |
| Remark | nvarchar(200) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |
| PlanRate | decimal | NO | YES |
| AchRate | decimal | NO | YES |

### _TPJTWBSProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| PJTSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| RptCycleSeq | int | NO | NO |
| ProcEmpSeq | int | NO | NO |
| ProcDate | nchar(8) | NO | NO |
| ProcContent | nvarchar(2000) | NO | YES |
| ProcDifference | nvarchar(2000) | NO | YES |
| FileSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |
| PlanRate | decimal | NO | YES |
| AchRate | decimal | NO | YES |
| PJTCompRate | decimal | NO | YES |

### _TPMProcess

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| MenuFunctionSeq | int | YES | NO |
| MenuProcessSeq | int | YES | NO |
| MenuProcessName | nvarchar(255) | NO | YES |
| ParentMenuProcessSeq | int | NO | YES |
| ProcessSort | int | NO | YES |
| WordSeq | int | NO | YES |
| DefPgmSeq | int | NO | YES |
| Remark | nvarchar(255) | NO | YES |
| SMUserType | int | NO | YES |
| MenuProcessImg | nvarchar(30) | NO | YES |

### _TPNGROUItemProcWC

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| CostKeySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| AccUnit | int | NO | NO |
| BizUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| CCtrSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| WorkcenterSeq | int | NO | NO |
| IsBatch | nchar(1) | NO | NO |
| BatchSize | decimal | NO | NO |
| TimeUnit | int | NO | NO |
| StdSetUpTime | decimal | NO | NO |
| StdWorkTime | decimal | NO | NO |
| StdReadyTime | decimal | NO | NO |
| StdMovTime | decimal | NO | NO |
| Ranking | int | NO | NO |
| WorkRate | int | NO | NO |
| IsQC | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPNItemProcMat

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ItemSeq | int | YES | NO |
| BOMRev | nchar(2) | YES | NO |
| ProcRev | nchar(2) | YES | NO |
| ProcSeq | int | YES | NO |
| Serl | int | YES | NO |
| PlanYear | nchar(4) | YES | NO |
| AssyItemSeq | int | NO | NO |
| AssyQtyNumerator | decimal | NO | NO |
| AssyQtyDenominator | decimal | NO | NO |
| MatItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| NeedQtyNumerator | decimal | NO | NO |
| NeedQtyDenominator | decimal | NO | NO |
| SMDelvType | int | NO | NO |
| InLossRate | decimal | NO | YES |
| OutLossRate | decimal | NO | YES |
| Location | nvarchar(1000) | NO | NO |
| UpperItemSeq | int | NO | NO |
| UpperBOMRev | nchar(2) | NO | NO |
| BOMItemSerl | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPNItemProcMatLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| PlanYear | nchar(4) | NO | NO |
| AssyItemSeq | int | NO | NO |
| AssyQtyNumerator | decimal | NO | NO |
| AssyQtyDenominator | decimal | NO | NO |
| MatItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| NeedQtyNumerator | decimal | NO | NO |
| NeedQtyDenominator | decimal | NO | NO |
| SMDelvType | int | NO | NO |
| InLossRate | decimal | NO | YES |
| OutLossRate | decimal | NO | YES |
| Location | nvarchar(1000) | NO | NO |
| UpperItemSeq | int | NO | NO |
| UpperBOMRev | nchar(2) | NO | NO |
| BOMItemSerl | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPNProdPlanProcItem

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| PlanYear | nchar(4) | YES | NO |
| PlanKeySeq | int | YES | NO |
| FactUnit | int | YES | NO |
| PlanYM | nchar(6) | YES | NO |
| ItemSeq | int | YES | NO |
| ProcSeq | int | YES | NO |
| WorkcenterSeq | int | YES | NO |
| AssyItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| Qty | decimal | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| WorkHour | decimal | NO | YES |
| ProcHour | decimal | NO | YES |
| WorkerQty | decimal | NO | YES |
| WorkType | int | NO | YES |

### _TPNProdPlanProcItemLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| PlanYear | nchar(4) | NO | NO |
| PlanKeySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| PlanYM | nchar(6) | NO | NO |
| ItemSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| WorkcenterSeq | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| Qty | decimal | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| WorkHour | decimal | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TPNProdPlanProcItemMat

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| PlanYear | nchar(4) | YES | NO |
| PlanKeySeq | int | YES | NO |
| FactUnit | int | YES | NO |
| PlanYM | nchar(6) | YES | NO |
| ItemSeq | int | YES | NO |
| ProcSeq | int | YES | NO |
| MatItemSeq | int | YES | NO |
| AssyItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| Qty | decimal | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| SMDelvType | int | NO | YES |

### _TPNProdPlanProcItemMatLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| PlanYear | nchar(4) | NO | NO |
| PlanKeySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| PlanYM | nchar(6) | NO | NO |
| ItemSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| MatItemSeq | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| Qty | decimal | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| SMDelvType | int | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TPNROUItemProcRevFactUnit

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| FactUnit | int | YES | NO |
| ItemSeq | int | YES | NO |
| Serl | int | YES | NO |
| PlanYear | nchar(4) | YES | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| FrDate | nchar(8) | NO | NO |
| ToDate | nchar(8) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPNROUItemProcRevFactUnitLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| Serl | int | NO | NO |
| PlanYear | nchar(4) | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| FrDate | nchar(8) | NO | NO |
| ToDate | nchar(8) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPNSttlProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| SttlSeq | int | NO | NO |
| RxPlanYear | nchar(4) | NO | NO |
| RxPlanKeySeq | int | NO | NO |
| TxPlanYear | nchar(4) | NO | NO |
| TxPlanKeySeq | int | NO | NO |
| TxAccYM | nchar(6) | NO | NO |
| IsEnd | nchar(1) | NO | NO |
| IsError | nchar(1) | NO | NO |
| SrtTime | datetime | NO | NO |
| EndTime | datetime | NO | NO |
| Remark | nvarchar(200) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TPNSttlProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| SttlSeq | int | NO | NO |
| RxPlanYear | nchar(4) | NO | NO |
| RxPlanKeySeq | int | NO | NO |
| TxPlanYear | nchar(4) | NO | NO |
| TxPlanKeySeq | int | NO | NO |
| TxAccYM | nchar(6) | NO | NO |
| IsEnd | nchar(1) | NO | NO |
| IsError | nchar(1) | NO | NO |
| SrtTime | datetime | NO | NO |
| EndTime | datetime | NO | NO |
| Remark | nvarchar(200) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TPRAdjIncomeDeducProcHist

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| YY | nchar(4) | NO | NO |
| Serl | int | NO | NO |
| EmpSeq | int | NO | NO |
| Tag | nchar(1) | NO | YES |
| Tag2 | nchar(1) | NO | YES |
| PgmSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRAdjIncomeDeducProcHistLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| YY | nchar(4) | NO | NO |
| Serl | int | NO | NO |
| EmpSeq | int | NO | NO |
| Tag | nchar(1) | NO | YES |
| Tag2 | nchar(1) | NO | YES |
| PgmSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRAdjProcErrCheck

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| YY | nchar(4) | NO | NO |
| EmpSeq | int | NO | NO |
| IsErrChk | nchar(1) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTiem | datetime | NO | YES |

### _TPRAdjProcErrCheckLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| YY | nchar(4) | NO | NO |
| EmpSeq | int | NO | NO |
| IsErrChk | nchar(1) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTiem | datetime | NO | YES |

### _TPRAdjProcInfoHist

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| YY | nchar(4) | NO | NO |
| Serl | int | NO | NO |
| EmpSeq | int | NO | NO |
| Tag | nchar(1) | NO | YES |
| PgmSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRAdjProcInfoHistLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| YY | nchar(4) | NO | NO |
| Serl | int | NO | NO |
| EmpSeq | int | NO | NO |
| Tag | nchar(1) | NO | YES |
| PgmSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRAdjProcOrder

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| YY | nchar(4) | YES | NO |
| SMTaxAppType | int | YES | NO |
| AdjItemSeq | int | YES | NO |
| DispSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRAdjProcOrderLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| YY | nchar(4) | NO | NO |
| SMTaxAppType | int | NO | NO |
| AdjItemSeq | int | NO | NO |
| DispSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TPRAdjTotProcErrCheck

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| YY | nchar(4) | NO | NO |
| EmpSeq | int | NO | NO |
| IsErrChk | nchar(1) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRAdjTotProcErrCheckLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | YES |
| YY | nchar(4) | NO | YES |
| EmpSeq | int | NO | YES |
| IsErrChk | nchar(1) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRAdjTotProcOrder

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| YY | nchar(4) | NO | NO |
| SMTaxAppType | int | NO | NO |
| AdjItemSeq | int | NO | NO |
| DispSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRAdjTotProcOrderLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | YES |
| YY | nchar(4) | NO | YES |
| SMTaxAppType | int | NO | YES |
| AdjItemSeq | int | NO | YES |
| DispSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRAdjTotRevProcErrCheck

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| YY | nchar(4) | NO | NO |
| EmpSeq | int | NO | NO |
| IsErrChk | nchar(1) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRAdjTotRevProcErrCheckLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | YES |
| YY | nchar(4) | NO | YES |
| EmpSeq | int | NO | YES |
| IsErrChk | nchar(1) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRAdjTotRevProcOrder

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| YY | nchar(4) | NO | NO |
| SMTaxAppType | int | NO | NO |
| AdjItemSeq | int | NO | NO |
| DispSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRAdjTotRevProcOrderLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| YY | nchar(4) | NO | NO |
| SMTaxAppType | int | NO | NO |
| AdjItemSeq | int | NO | NO |
| DispSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRProcErr

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| Serl | int | NO | NO |
| CompanySeq | int | NO | NO |
| ProcType | nchar(1) | NO | YES |
| IsLast | nchar(1) | NO | YES |
| PuSeq | int | NO | YES |
| PbYm | nchar(6) | NO | YES |
| SerialNo | int | NO | YES |
| ProcTypeName | nvarchar(50) | NO | YES |
| ErrorText | nvarchar(1000) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRRetroPayProcHist

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| Serl | int | YES | NO |
| ProcDiv | nchar(1) | NO | YES |
| PuSeq | int | NO | YES |
| PbYm | nchar(6) | NO | YES |
| SerialNo | int | NO | YES |
| Tag | nchar(1) | NO | YES |
| SMObjSeq | int | NO | YES |
| SMProcType | int | NO | YES |
| RetroPbYm | nchar(6) | NO | YES |
| RetroSerialNo | int | NO | YES |
| EmpCnt | int | NO | YES |
| RetroEmpCnt | int | NO | YES |
| ProcEmpCnt | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TPRRetroPayProcHistLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| Serl | int | NO | NO |
| ProcDiv | nchar(1) | NO | YES |
| PuSeq | int | NO | YES |
| PbYm | nchar(6) | NO | YES |
| SerialNo | int | NO | YES |
| Tag | nchar(1) | NO | YES |
| SMObjSeq | int | NO | YES |
| SMProcType | int | NO | YES |
| RetroPbYm | nchar(6) | NO | YES |
| RetroSerialNo | int | NO | YES |
| EmpCnt | int | NO | YES |
| RetroEmpCnt | int | NO | YES |
| ProcEmpCnt | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TPSProcessAttachFile

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| ProcessSeq | int | NO | NO |
| FileType | int | NO | NO |
| FileName | nvarchar(50) | NO | NO |
| FileSize | int | NO | NO |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| FilePath | nvarchar(200) | NO | NO |

### _TSIASCustProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcSeq | int | YES | NO |
| ProcNo | nvarchar(20) | NO | NO |
| CustSeq | int | NO | NO |
| RecvSeq | int | NO | NO |
| ProcState | int | NO | NO |
| ProcDate | nchar(8) | NO | NO |
| ProcTitme | nchar(4) | NO | NO |
| ProcDeptSeq | int | NO | NO |
| ProcEmpSeq | int | NO | NO |
| PJTSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| SerialNo | nvarchar(20) | NO | NO |
| ASHClass | int | NO | NO |
| ASMClass | int | NO | NO |
| ASLClass | int | NO | NO |
| ErrHClass | int | NO | NO |
| ErrMClass | int | NO | NO |
| ErrLClass | int | NO | NO |
| Remark | nvarchar(-1) | NO | NO |
| ASState | nvarchar(-1) | NO | NO |
| ASCause | nvarchar(-1) | NO | NO |
| ASMeasure | nvarchar(-1) | NO | NO |
| ASWorkList | nvarchar(-1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LotNo | nvarchar(30) | NO | YES |
| ASChargeType | int | NO | YES |

### _TSIASCustProc_20111103

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcNo | nvarchar(20) | NO | NO |
| CustSeq | int | NO | NO |
| RecvSeq | int | NO | NO |
| ProcState | int | NO | NO |
| ProcDate | nchar(8) | NO | NO |
| ProcTitme | nchar(4) | NO | NO |
| ProcDeptSeq | int | NO | NO |
| ProcEmpSeq | int | NO | NO |
| PJTSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| SerialNo | nvarchar(20) | NO | NO |
| ASHClass | int | NO | NO |
| ASMClass | int | NO | NO |
| ASLClass | int | NO | NO |
| ErrHClass | int | NO | NO |
| ErrMClass | int | NO | NO |
| ErrLClass | int | NO | NO |
| Remark | nvarchar(-1) | NO | NO |
| ASState | nvarchar(-1) | NO | NO |
| ASCause | nvarchar(-1) | NO | NO |
| ASMeasure | nvarchar(-1) | NO | NO |
| ASWorkList | nvarchar(-1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LotNo | nvarchar(30) | NO | YES |

### _TSIASCustProc_Confirm

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | YES |
| CfmSeq | int | NO | YES |
| CfmSerl | int | NO | YES |
| CfmSubSerl | int | NO | YES |
| CfmSecuSeq | int | NO | YES |
| IsAuto | nchar(1) | NO | YES |
| CfmCode | int | NO | YES |
| CfmDate | nchar(8) | NO | YES |
| CfmEmpSeq | int | NO | YES |
| UMCfmReason | int | NO | YES |
| CfmReason | nvarchar(500) | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TSIASCustProc_ConfirmLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | YES |
| LogDateTime | datetime | NO | YES |
| LogType | nchar(1) | NO | YES |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | YES |
| CfmSeq | int | NO | YES |
| CfmSerl | int | NO | YES |
| CfmSubSerl | int | NO | YES |
| CfmSecuSeq | int | NO | YES |
| IsAuto | nchar(1) | NO | YES |
| CfmCode | int | NO | YES |
| CfmDate | nchar(8) | NO | YES |
| CfmEmpSeq | int | NO | YES |
| UMCfmReason | int | NO | YES |
| CfmReason | nvarchar(500) | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TSIASCustProcItem

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcItemSeq | int | NO | NO |
| CostType | int | NO | NO |
| ItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| Qty | decimal | NO | NO |
| ChargeType | int | NO | NO |
| CurrSeq | int | NO | NO |
| Price | decimal | NO | NO |
| CurAmt | decimal | NO | NO |
| CurVat | decimal | NO | NO |
| TotalAmt | decimal | NO | NO |
| UMOutType | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| IsInclusedVAT | nchar(1) | NO | YES |
| CCtrSeq | int | NO | YES |
| ProcNo | nvarchar(20) | NO | YES |
| ProcDate | nchar(8) | NO | YES |
| CustSeq | int | NO | YES |
| DomAmt | int | NO | YES |
| DomVat | int | NO | YES |
| VATRate | int | NO | YES |
| WHSeq | int | NO | YES |
| LotNo | nvarchar(30) | NO | YES |

### _TSIASCustProcItem_20111103

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcItemSeq | int | NO | NO |
| CostType | int | NO | NO |
| ItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| Qty | decimal | NO | NO |
| ChargeType | int | NO | NO |
| CurrSeq | int | NO | NO |
| Price | decimal | NO | NO |
| CurAmt | decimal | NO | NO |
| CurVat | decimal | NO | NO |
| TotalAmt | decimal | NO | NO |
| UMOutType | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| IsInclusedVAT | nchar(1) | NO | YES |
| CCtrSeq | int | NO | YES |
| ProcNo | nvarchar(20) | NO | YES |
| ProcDate | nchar(8) | NO | YES |
| CustSeq | int | NO | YES |
| DomAmt | int | NO | YES |
| DomVat | int | NO | YES |
| VATRate | int | NO | YES |

### _TSIASCustProcItem_Prog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| FromSeq | int | NO | NO |
| FromSerl | int | NO | NO |
| FromSubSerl | int | NO | NO |
| ToTableSeq | int | NO | NO |
| ToSeq | int | NO | NO |
| ToSerl | int | NO | NO |
| ToSubSerl | int | NO | NO |
| FromQty | decimal | NO | NO |
| FromSTDQty | decimal | NO | NO |
| FromAmt | decimal | NO | NO |
| FromVAT | decimal | NO | NO |
| ToQty | decimal | NO | NO |
| ToSTDQty | decimal | NO | NO |
| ToAmt | decimal | NO | NO |
| ToVAT | decimal | NO | NO |
| IsNext | int | NO | NO |
| PrevFromTableSeq | int | NO | NO |

### _TSIASCustProcItem_Source

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ToSeq | int | NO | NO |
| ToSerl | int | NO | NO |
| ToSubSerl | int | NO | NO |
| FromTableSeq | int | NO | NO |
| FromSeq | int | NO | NO |
| FromSerl | int | NO | NO |
| FromSubSerl | int | NO | NO |
| ToQty | decimal | NO | NO |
| ToSTDQty | decimal | NO | NO |
| ToAmt | decimal | NO | NO |
| ToVAT | decimal | NO | NO |
| FromQty | decimal | NO | NO |
| FromSTDQty | decimal | NO | NO |
| FromAmt | decimal | NO | NO |
| FromVAT | decimal | NO | NO |

### _TSIASCustProcItemLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcItemSeq | int | NO | NO |
| CostType | int | NO | NO |
| ItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| Qty | decimal | NO | NO |
| ChargeType | int | NO | NO |
| CurrSeq | int | NO | NO |
| Price | decimal | NO | NO |
| CurAmt | decimal | NO | NO |
| CurVat | decimal | NO | NO |
| TotalAmt | decimal | NO | NO |
| UMOutType | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| IsInclusedVAT | nchar(1) | NO | YES |
| CCtrSeq | int | NO | YES |
| ProcNo | nvarchar(20) | NO | YES |
| CustSeq | int | NO | YES |
| ProcDate | nchar(8) | NO | YES |
| DomAmt | int | NO | YES |
| DomVat | int | NO | YES |
| VATRate | int | NO | YES |
| LogPgmSeq | int | NO | YES |
| WHSeq | int | NO | YES |
| LotNo | nvarchar(30) | NO | YES |

### _TSIASCustProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcNo | nvarchar(20) | NO | NO |
| CustSeq | int | NO | NO |
| RecvSeq | int | NO | NO |
| ProcState | int | NO | NO |
| ProcDate | nchar(8) | NO | NO |
| ProcTitme | nchar(4) | NO | NO |
| ProcDeptSeq | int | NO | NO |
| ProcEmpSeq | int | NO | NO |
| PJTSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| SerialNo | nvarchar(20) | NO | NO |
| ASHClass | int | NO | NO |
| ASMClass | int | NO | NO |
| ASLClass | int | NO | NO |
| ErrHClass | int | NO | NO |
| ErrMClass | int | NO | NO |
| ErrLClass | int | NO | NO |
| Remark | nvarchar(-1) | NO | NO |
| ASState | nvarchar(-1) | NO | NO |
| ASCause | nvarchar(-1) | NO | NO |
| ASMeasure | nvarchar(-1) | NO | NO |
| ASWorkList | nvarchar(-1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LotNo | nvarchar(30) | NO | YES |
| LogPgmSeq | int | NO | YES |
| ASChargeType | int | NO | YES |

### _TSIASCustProcWork

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| Companyseq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcWorkSeq | int | NO | NO |
| WorkEmpSeq | int | NO | NO |
| WorkDateTo | nchar(8) | NO | NO |
| WorkDateFr | nchar(8) | NO | NO |
| WorkTimeTo | nchar(4) | NO | NO |
| WorkTimeFr | nchar(4) | NO | NO |
| ManWork | int | NO | NO |
| ManWorkUnit | int | NO | NO |
| Remark | nvarchar(1000) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### _TSIASCustProcWorkLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| Companyseq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcWorkSeq | int | NO | NO |
| WorkEmpSeq | int | NO | NO |
| WorkDateTo | nchar(8) | NO | NO |
| WorkDateFr | nchar(8) | NO | NO |
| WorkTimeTo | nchar(4) | NO | NO |
| WorkTimeFr | nchar(4) | NO | NO |
| ManWork | int | NO | NO |
| ManWorkUnit | int | NO | NO |
| Remark | nvarchar(1000) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| LogPgmSeq | int | NO | YES |

### _TSIASServiceProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcSeq | int | YES | NO |
| ReceiptSeq | int | NO | NO |
| ProcNo | nchar(12) | NO | NO |
| ProcDate | nchar(8) | NO | NO |
| DeptSeq | int | NO | NO |
| EmpSeq | int | NO | NO |
| ClientSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| SMProcType | int | NO | NO |
| PJTSeq | int | NO | NO |
| AsType | int | NO | NO |
| FinExpDate | nchar(8) | NO | NO |
| FinExpTime | nchar(4) | NO | NO |
| UMProcResultSeq | int | NO | NO |
| ProcDetail | nvarchar(-1) | NO | NO |
| CurrSeq | int | NO | NO |
| ExRate | decimal | NO | NO |
| FileSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ASNameSeq | int | NO | YES |
| ASSymptom | int | NO | YES |
| ASCause | nvarchar(1000) | NO | YES |
| ASResult | nvarchar(1000) | NO | YES |
| CustSeq | int | NO | YES |
| Remark | nvarchar(500) | NO | YES |
| UserConfigSeq1 | int | NO | YES |
| UserConfigSeq2 | int | NO | YES |
| UserConfigSeq3 | int | NO | YES |
| UserConfigSeq4 | int | NO | YES |
| UserConfigSeq5 | int | NO | YES |
| UserConfigText1 | nvarchar(100) | NO | YES |
| UserConfigText2 | nvarchar(100) | NO | YES |
| UserConfigText3 | nvarchar(100) | NO | YES |
| UserConfigText4 | nvarchar(100) | NO | YES |
| UserConfigText5 | nvarchar(100) | NO | YES |
| ServiceKind | int | NO | YES |
| ItemCost | decimal | NO | YES |
| OffTourCost | decimal | NO | YES |
| LaborCost | decimal | NO | YES |

### _TSIASServiceProcItem

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcSeq | int | YES | NO |
| ProcSerl | int | YES | NO |
| UMCostType | int | NO | NO |
| ItemSeq | int | NO | NO |
| SMChargeType | int | NO | NO |
| UnitSeq | int | NO | NO |
| Price | decimal | NO | NO |
| Qty | decimal | NO | NO |
| Amt | decimal | NO | NO |
| KorAmt | decimal | NO | NO |
| Vat | decimal | NO | NO |
| TotAmt | decimal | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| VATRate | decimal | NO | NO |
| IsInclusedVAT | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| SubItemSeq | int | NO | YES |
| AgentSupplyPrice | decimal | NO | YES |
| UserPrice | decimal | NO | YES |

### _TSIASServiceProcItemLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcSerl | int | NO | NO |
| UMCostType | int | NO | NO |
| ItemSeq | int | NO | NO |
| SMChargeType | int | NO | NO |
| UnitSeq | int | NO | NO |
| Price | decimal | NO | NO |
| Qty | decimal | NO | NO |
| Amt | decimal | NO | NO |
| KorAmt | decimal | NO | NO |
| Vat | decimal | NO | NO |
| TotAmt | decimal | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| VATRate | decimal | NO | NO |
| IsInclusedVAT | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| SubItemSeq | int | NO | YES |
| AgentSupplyPrice | decimal | NO | YES |
| UserPrice | decimal | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TSIASServiceProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ReceiptSeq | int | NO | NO |
| ProcNo | nchar(12) | NO | NO |
| ProcDate | nchar(8) | NO | NO |
| DeptSeq | int | NO | NO |
| EmpSeq | int | NO | NO |
| ClientSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| SMProcType | int | NO | NO |
| PJTSeq | int | NO | NO |
| AsType | int | NO | NO |
| FinExpDate | nchar(8) | NO | NO |
| FinExpTime | nchar(4) | NO | NO |
| UMProcResultSeq | int | NO | NO |
| ProcDetail | nvarchar(-1) | NO | NO |
| CurrSeq | int | NO | NO |
| ExRate | decimal | NO | NO |
| FileSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ASNameSeq | int | NO | YES |
| ASSymptom | int | NO | YES |
| ASCause | nvarchar(1000) | NO | YES |
| ASResult | nvarchar(1000) | NO | YES |
| CustSeq | int | NO | YES |
| Remark | nvarchar(500) | NO | YES |
| UserConfigSeq1 | int | NO | YES |
| UserConfigSeq2 | int | NO | YES |
| UserConfigSeq3 | int | NO | YES |
| UserConfigSeq4 | int | NO | YES |
| UserConfigSeq5 | int | NO | YES |
| UserConfigText1 | nvarchar(100) | NO | YES |
| UserConfigText2 | nvarchar(100) | NO | YES |
| UserConfigText3 | nvarchar(100) | NO | YES |
| UserConfigText4 | nvarchar(100) | NO | YES |
| UserConfigText5 | nvarchar(100) | NO | YES |
| ServiceKind | int | NO | YES |
| ItemCost | decimal | NO | YES |
| OffTourCost | decimal | NO | YES |
| LaborCost | decimal | NO | YES |
| LogPgmSeq | int | NO | YES |

### _TSLTaskProcEmp

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| SLTaskSeq | int | YES | NO |
| ProcEmpSeq | int | YES | NO |
| ProcDeptSeq | int | NO | YES |
| Remark | nvarchar(200) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TSLTaskProcEmpLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| SLTaskSeq | int | NO | NO |
| ProcEmpSeq | int | NO | NO |
| ProcDeptSeq | int | NO | YES |
| Remark | nvarchar(200) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TWCNFBMProcess

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| BMSeq | int | NO | NO |
| BusinessSeq | int | NO | NO |
| ProcessSerl | int | NO | NO |
| ProcessSeq | int | NO | YES |
| ProcessVer | int | NO | YES |
| ProcessOrder | int | NO | YES |
| ProcessRole | nvarchar(1000) | NO | YES |
| IsNecessary | nchar(1) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| UsingInModel | nchar(1) | NO | YES |

### _TWCNFBMProcessRequirement

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| BMSeq | int | YES | NO |
| ProcessSeq | int | YES | NO |
| RequirementSeq | int | YES | NO |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TWCNFProcess

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| ProcessSeq | int | YES | NO |
| ProcessVer | int | YES | NO |
| ProcessName | nvarchar(100) | NO | YES |
| ProcessID | nvarchar(50) | NO | YES |
| ProcessTypeSeq | int | NO | YES |
| PartnerSeq | int | NO | YES |
| CountrySeq | int | NO | YES |
| IndustrySeq | int | NO | YES |
| ProcessSpec | nvarchar(1000) | NO | YES |
| ProcessDescript | nvarchar(1000) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| ProcessKind | int | NO | YES |
| IsPgmComplete | nchar(1) | NO | YES |
| IsSvcComplete | nchar(1) | NO | YES |
| IsSPComplete | nchar(1) | NO | NO |
| WordSeq | int | NO | YES |
| ProcessMap | xml(-1) | NO | YES |
| CheckOutDateTime | datetime | NO | YES |
| CheckOutYN | bit | NO | YES |
| CheckOutUserSeq | int | NO | YES |
| ClientSeq | int | NO | YES |
| DevSystemSeq | int | NO | YES |
| RefProcessSeq | int | NO | YES |
| RefProcessName | nvarchar(100) | NO | YES |
| ERDiagram | xml(-1) | NO | YES |
| SystemChart | xml(-1) | NO | YES |
| ProcessMapImg | nvarchar(-1) | NO | YES |
| ERDiagramImg | nvarchar(-1) | NO | YES |
| SystemChartImg | nvarchar(-1) | NO | YES |
| PJTSeq | int | NO | YES |

### _TWCNFProcessFunction

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| ProcessSeq | int | YES | NO |
| ProcessVer | int | YES | NO |
| ProcessFunctionSerl | int | YES | NO |
| ProcessFunctionName | nvarchar(100) | NO | NO |
| ProcessFunctionOrder | int | NO | NO |
| ProcessFunctionRole | nvarchar(1000) | NO | NO |
| IsNecessary | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| WordSeq | int | NO | YES |

### _TWCNFProcessFunctionPGM

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| ProcessSeq | int | YES | NO |
| ProcessVer | int | YES | NO |
| ProcessFunctionSerl | int | YES | NO |
| PGMSeq | int | YES | NO |
| PGMOrder | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| IsExceptMenu | nchar(1) | NO | YES |
| SMUserType | int | NO | YES |
| Remark | nvarchar(1000) | NO | YES |
| IsGenius | nchar(1) | NO | YES |
| IsEver | nchar(1) | NO | YES |
| IsContents | nchar(1) | NO | YES |

### _TWCNFProcessFunctionPGMAdditionalInfo

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| ProcessSeq | int | YES | NO |
| ProcessVer | int | YES | NO |
| ProcessFunctionSerl | int | YES | NO |
| PGMSeq | int | YES | NO |
| CustReqMngNo | nvarchar(200) | NO | YES |

### _TWCNFProcessMenu

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcessMenuSeq | int | NO | NO |
| ProcessTypeSeq | int | NO | YES |
| SMProcType | int | NO | YES |
| SMIntervalSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| XMLDesigner | nvarchar(-1) | NO | YES |
| SortNo | int | NO | YES |
| IsUse | nchar(1) | NO | NO |
| ViewPortRect | nvarchar(100) | NO | YES |
| Photo | nvarchar(-1) | NO | YES |
| ProcessMenuID | nvarchar(50) | NO | YES |
| FxdPeriod | int | NO | YES |
| IsCon | nchar(1) | NO | YES |
| DevServerSeq | int | NO | YES |
| IsInvisible | nchar(1) | NO | YES |
| IsEss | nvarchar(1) | NO | YES |
| IsRet | nvarchar(1) | NO | YES |
| DevMode | int | NO | YES |
| IsConfigLock | nchar(1) | NO | YES |
| IsHomeProcessMenu | nchar(1) | NO | YES |
| IsVideoPlay | nchar(1) | NO | YES |
| MenuOpenType | int | NO | YES |
| IsChangeLock | nchar(1) | NO | YES |
| IsTooltipVisible | nchar(1) | NO | YES |

### _TWCNFProcessMenuBM

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcessMenuSeq | int | YES | NO |
| BMSeq | int | YES | NO |
| IsUse | nvarchar(1) | NO | NO |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| PgmSeq | int | NO | YES |

### _TWCNFProcessMenuItem

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcessMenuSeq | int | YES | NO |
| ProcessMenuSerl | int | YES | NO |
| SMActivityType | int | NO | YES |
| PgmSeq | int | NO | YES |
| SortNo | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| Bounds | nvarchar(60) | NO | YES |
| XMLDesigner | nvarchar(2000) | NO | YES |
| IsQuery | nchar(1) | NO | YES |
| SerlX | int | NO | YES |
| SerlY | int | NO | YES |
| SerlW | int | NO | YES |
| SerlH | int | NO | YES |
| SPName | nvarchar(100) | NO | YES |
| Link | int | NO | YES |
| ShowIcon | int | NO | YES |
| IsHelp | int | NO | YES |
| FileSeq | int | NO | YES |
| HyperLinkSeq | int | NO | YES |
| FileName | nvarchar(100) | NO | YES |
| IsBadge | nchar(1) | NO | YES |
| IsConfigLock | nchar(1) | NO | YES |
| ScenarioID | nvarchar(500) | NO | YES |
| ScenarioName | nvarchar(500) | NO | YES |
| IsUseAlimBadge | nchar(1) | NO | YES |
| AlimBadgeType | int | NO | YES |
| AlimBadgeContents | nvarchar(1000) | NO | YES |
| AlimBadgeSP | nvarchar(100) | NO | YES |
| AlimBadgeJumpInMethodSeq | int | NO | YES |

### _TWCNFProcessMenuItemLanguage

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcessMenuSeq | int | YES | NO |
| ProcessMenuSerl | int | YES | NO |
| LanguageSeq | int | YES | NO |
| ActivityName | nvarchar(200) | NO | YES |
| BalloonNote | nvarchar(1000) | NO | YES |
| Remark | nvarchar(1000) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| EduItemUrl | nvarchar(500) | NO | YES |

### _TWCNFProcessMenuLanguage

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcessMenuSeq | int | YES | NO |
| LanguageSeq | int | YES | NO |
| ProcessMenuName | nvarchar(500) | NO | YES |
| Purpose | nvarchar(1000) | NO | YES |
| Summary | nvarchar(1000) | NO | YES |
| Remark | nvarchar(1000) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| ItemPhoto | nvarchar(-1) | NO | YES |
| ItemFile | nvarchar(-1) | NO | YES |
| ItemPhotoImgURL | nvarchar(500) | NO | YES |
| ItemFileName | nvarchar(500) | NO | YES |
| ItemPhotoImgKey | nvarchar(16) | NO | YES |
| EduUrl | nvarchar(500) | NO | YES |

### _TWPRAdjTotItemProcGrp

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| YY | nchar(4) | YES | NO |
| AdjItemSeq | int | YES | NO |
| ProcGrpNo | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| IsNonResExcept | nchar(1) | NO | YES |
| SMLeaseTaxType | int | NO | YES |

### _TWPRAdjTotItemProcGrpBIT

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| YY | nchar(4) | YES | NO |
| AdjItemSeq | int | YES | NO |
| ProcGrpNo | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| IsNonResExcept | nchar(1) | NO | YES |

### _TWPRAdjTotItemProcGrpCBI

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| YY | nchar(4) | YES | NO |
| AdjItemSeq | int | YES | NO |
| ProcGrpNo | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| IsNonResExcept | nchar(1) | NO | YES |

### _TWPRAdjTotProcErrCheck

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| YY | nchar(4) | YES | NO |
| EmpSeq | int | YES | NO |
| IsErrChk | nchar(1) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TWPRAdjTotProcOrder

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| YY | nchar(4) | YES | NO |
| SMTaxAppType | int | YES | NO |
| AdjItemSeq | int | YES | NO |
| IsTaxAfter | nchar(1) | NO | YES |
| DispSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| IsTotIncomeExcept | nchar(1) | NO | YES |
| IsFinancialExcept | nchar(1) | NO | YES |
| Remark | nvarchar(200) | NO | YES |

### _TWPRAdjTotProcOrderBIT

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| YY | nchar(4) | YES | NO |
| SMTaxAppType | int | YES | NO |
| AdjItemSeq | int | YES | NO |
| IsTaxAfter | nchar(1) | NO | YES |
| DispSeq | int | NO | YES |
| Remark | nvarchar(200) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### _TWPRAdjTotProcOrderCBI

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| YY | nchar(4) | YES | NO |
| SMTaxAppType | int | YES | NO |
| AdjItemSeq | int | YES | NO |
| IsTaxAfter | nchar(1) | NO | YES |
| DispSeq | int | NO | YES |
| Remark | nvarchar(200) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### BACKevdm_TPDIndivisualDailyWork

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| Seq | int | NO | NO |
| EmpSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| WorkingDate | nchar(8) | NO | NO |
| ItemSSeq | int | NO | NO |
| WorkingHourFr | decimal | NO | NO |
| WorkingHourTo | decimal | NO | NO |
| WorkingIssue | nvarchar(200) | NO | NO |
| MaintainYN | nchar(1) | NO | YES |
| ProdPlanSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| CleanYN | nchar(1) | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ItemSName | nvarchar(100) | NO | YES |
| ModelNoFr | int | NO | YES |
| ModelNoTo | int | NO | YES |

### BK20131120_TPDBOMProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| GoodSeq | int | NO | NO |
| GoodBomRev | nchar(2) | NO | NO |
| ItemSeq | int | NO | NO |
| ItemBomRev | nchar(2) | NO | NO |
| SubItemSeq | int | NO | NO |
| SubItemBomRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| WorkCenterSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ECOSeq | int | NO | YES |

### BK20131120_TPDROUItemProcMat

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| AssyItemSeq | int | NO | NO |
| AssyQtyNumerator | decimal | NO | NO |
| AssyQtyDenominator | decimal | NO | NO |
| MatItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| NeedQtyNumerator | decimal | NO | NO |
| NeedQtyDenominator | decimal | NO | NO |
| SMDelvType | int | NO | NO |
| InLossRate | decimal | NO | YES |
| OutLossRate | decimal | NO | YES |
| Location | nvarchar(1000) | NO | NO |
| UpperItemSeq | int | NO | NO |
| UpperBOMRev | nchar(2) | NO | NO |
| BOMItemSerl | int | NO | NO |
| ECOSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| Remark | nvarchar(500) | NO | YES |
| Memo1 | nvarchar(100) | NO | YES |
| Memo2 | nvarchar(100) | NO | YES |
| Memo3 | nvarchar(100) | NO | YES |

### BK20131120_TPDROUItemProcRevFactUnit

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ItemSeq | int | NO | NO |
| Serl | int | NO | NO |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| FrDate | nchar(8) | NO | NO |
| ToDate | nchar(8) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### EVDM_PBOMProcTypeSeq

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| TemplateSeq | int | YES | NO |
| POPProcTypeSeq | int | YES | NO |
| POPProcTypeName | nvarchar(400) | NO | YES |
| ProcTypeSeq | int | YES | NO |
| ProcTypeName | nvarchar(400) | NO | YES |

### EVDM_PBOMProcTypeSeqLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| POPProcTypeSeq | int | NO | NO |
| CompanySeq | int | NO | NO |
| POPProcTypeName | nvarchar(400) | NO | YES |
| TemplateSeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcTypeName | nvarchar(400) | NO | YES |

### evdm_TLGGoodProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| InOutSeq | int | NO | NO |
| BizUnit | int | NO | NO |
| GoodDate | nchar(8) | NO | NO |
| GoodNo | nvarchar(100) | NO | NO |
| WHSeq | int | NO | NO |
| DeptSeq | int | NO | NO |
| EmpSeq | int | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### evdm_TLGGoodProcItem

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| InOutSeq | int | NO | NO |
| InOutSerl | int | NO | NO |
| ItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| GoodQty | decimal | NO | NO |
| GoodType | int | NO | NO |
| ChgItemSeq | int | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| MoveInOutSeq | int | NO | NO |
| ChgInOutSeq | int | NO | NO |
| MoveInOutType | int | NO | NO |
| ChgInOutType | int | NO | NO |

### evdm_TLGGoodProcItemLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| InOutSeq | int | NO | NO |
| InOutSerl | int | NO | NO |
| ItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| GoodQty | decimal | NO | NO |
| GoodType | int | NO | NO |
| ChgItemSeq | int | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| MoveInOutSeq | int | NO | NO |
| ChgInOutSeq | int | NO | NO |
| MoveInOutType | int | NO | NO |
| ChgInOutType | int | NO | NO |

### evdm_TLGGoodProcItemMat

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| InOutSeq | int | NO | NO |
| InOutSerl | int | NO | NO |
| InOutSubSerl | int | NO | NO |
| SubItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| Qty | decimal | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| InOutType | int | NO | NO |
| EctInOutType | int | NO | NO |
| EctInOutSeq | int | NO | NO |
| EctInOutSerl | int | NO | NO |

### evdm_TLGGoodProcItemMatLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| InOutSeq | int | NO | NO |
| InOutSerl | int | NO | NO |
| InOutSubSerl | int | NO | NO |
| SubItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| Qty | decimal | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| InOutType | int | NO | NO |
| EctInOutType | int | NO | NO |
| EctInOutSeq | int | NO | NO |
| EctInOutSerl | int | NO | NO |

### evdm_TLGGoodProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| InOutSeq | int | NO | NO |
| BizUnit | int | NO | NO |
| GoodDate | nchar(8) | NO | NO |
| GoodNo | nvarchar(100) | NO | NO |
| WHSeq | int | NO | NO |
| DeptSeq | int | NO | NO |
| EmpSeq | int | NO | NO |
| Remark | nvarchar(100) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### evdm_TPDDailyWorkSerialProcInfo

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| BizUnit | int | YES | NO |
| ItemClassSeq | int | YES | NO |
| SerialNo | nvarchar(20) | YES | NO |
| ProcSeq | int | YES | NO |
| ProcSerl | int | YES | NO |

### evdm_TPDDetailProcWorkReport

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkReportSeq | int | NO | NO |
| DetailProcSeq | int | NO | NO |
| DetailProcName | nvarchar(100) | NO | NO |
| StartDate | nchar(8) | NO | NO |
| EndDate | nchar(8) | NO | NO |
| DetailProdLine | nvarchar(100) | NO | NO |
| DetailColor | nvarchar(100) | NO | NO |
| Remark | nvarchar(200) | NO | YES |
| LastDateTime | datetime | NO | NO |
| LastUserSeq | int | NO | NO |

### evdm_TPDDetailProcWorkReportLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| WorkReportSeq | int | NO | NO |
| DetailProcSeq | int | NO | NO |
| DetailProcName | nvarchar(100) | NO | NO |
| StartDate | nchar(8) | NO | NO |
| EndDate | nchar(8) | NO | NO |
| DetailProdLine | nvarchar(100) | NO | NO |
| DetailColor | nvarchar(100) | NO | NO |
| Remark | nvarchar(200) | NO | YES |
| LastDateTime | datetime | NO | NO |
| LastUserSeq | int | NO | NO |

### evdm_TPDIndivisualDailyPOPWork

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| Seq | int | YES | NO |
| EmpSeq | int | YES | NO |
| FactUnit | int | YES | NO |
| WorkingDate | nchar(8) | NO | NO |
| ItemSSeq | int | NO | NO |
| WorkingHourFr | nchar(20) | NO | YES |
| WorkingHourTo | nchar(20) | NO | YES |
| WorkingIssue | nvarchar(200) | NO | NO |
| MaintainYN | int | NO | YES |
| ProdPlanSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| CleanYN | int | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ItemSName | nvarchar(100) | NO | YES |
| ModelNoFr | int | NO | YES |
| ModelNoTo | int | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| PDProcSeq | int | NO | YES |
| WorkSeq | int | YES | NO |
| WorkSerl | int | YES | NO |
| EmpSerl | int | YES | NO |
| ProcTypeSeq | int | NO | NO |
| ProcSeq | int | NO | NO |

### evdm_TPDIndivisualDailyPOPWork_250527

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| Seq | int | NO | NO |
| EmpSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| WorkingDate | nchar(8) | NO | NO |
| ItemSSeq | int | NO | NO |
| WorkingHourFr | nchar(20) | NO | YES |
| WorkingHourTo | nchar(20) | NO | YES |
| WorkingIssue | nvarchar(200) | NO | NO |
| MaintainYN | int | NO | YES |
| ProdPlanSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| CleanYN | int | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ItemSName | nvarchar(100) | NO | YES |
| ModelNoFr | int | NO | YES |
| ModelNoTo | int | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| PDProcSeq | int | NO | YES |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| EmpSerl | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcSeq | int | NO | NO |

### evdm_TPDIndivisualDailyPOPWork250523

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| Seq | int | NO | NO |
| EmpSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| WorkingDate | nchar(8) | NO | NO |
| ItemSSeq | int | NO | NO |
| WorkingHourFr | nchar(20) | NO | YES |
| WorkingHourTo | nchar(20) | NO | YES |
| WorkingIssue | nvarchar(200) | NO | NO |
| MaintainYN | int | NO | YES |
| ProdPlanSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| CleanYN | int | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ItemSName | nvarchar(100) | NO | YES |
| ModelNoFr | int | NO | YES |
| ModelNoTo | int | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| PDProcSeq | int | NO | YES |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| EmpSerl | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcSeq | int | NO | NO |

### evdm_TPDIndivisualDailyPOPWorkLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| Seq | int | NO | NO |
| EmpSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| WorkingDate | nchar(8) | NO | NO |
| ItemSSeq | int | NO | NO |
| WorkingHourFr | nchar(20) | NO | YES |
| WorkingHourTo | nchar(20) | NO | YES |
| WorkingIssue | nvarchar(200) | NO | NO |
| MaintainYN | int | NO | YES |
| ProdPlanSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| CleanYN | int | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ItemSName | nvarchar(100) | NO | YES |
| ModelNoFr | int | NO | YES |
| ModelNoTo | int | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| PDProcSeq | int | NO | YES |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| EmpSerl | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcSeq | int | NO | NO |

### evdm_TPDIndivisualDailyWork

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| Seq | int | NO | NO |
| EmpSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| WorkingDate | nchar(8) | NO | NO |
| ItemSSeq | int | NO | NO |
| WorkingHourFr | nchar(8) | NO | NO |
| WorkingHourTo | nchar(8) | NO | NO |
| WorkingIssue | nvarchar(200) | NO | NO |
| MaintainYN | int | NO | YES |
| ProdPlanSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| CleanYN | int | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ItemSName | nvarchar(100) | NO | YES |
| ModelNoFr | int | NO | YES |
| ModelNoTo | int | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| PDProcSeq | int | NO | YES |

### evdm_TPDIndivisualDailyWork_20161122

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| Seq | int | NO | NO |
| EmpSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| WorkingDate | nchar(8) | NO | NO |
| ItemSSeq | int | NO | NO |
| WorkingHourFr | decimal | NO | NO |
| WorkingHourTo | decimal | NO | NO |
| WorkingIssue | nvarchar(200) | NO | NO |
| MaintainYN | int | NO | YES |
| ProdPlanSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| CleanYN | int | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ItemSName | nvarchar(100) | NO | YES |
| ModelNoFr | int | NO | YES |
| ModelNoTo | int | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| PDProcSeq | int | NO | YES |

### evdm_TPDIndivisualDailyWork_temp

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| Seq | int | NO | NO |
| EmpSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| WorkingDate | nchar(8) | NO | NO |
| ItemSSeq | int | NO | NO |
| WorkingHourFr | nchar(4) | NO | YES |
| WorkingHourTo | nchar(4) | NO | YES |
| WorkingIssue | nvarchar(200) | NO | NO |
| MaintainYN | nchar(1) | NO | YES |
| ProdPlanSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| CleanYN | nchar(1) | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ItemSName | nvarchar(100) | NO | YES |
| ModelNoFr | int | NO | YES |
| ModelNoTo | int | NO | YES |
| TotalWorkingHour | nchar(4) | NO | YES |

### evdm_TPDIndivisualDailyWorkLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| Seq | int | NO | NO |
| EmpSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| WorkingDate | nchar(8) | NO | NO |
| ItemSSeq | int | NO | NO |
| WorkingHourFr | nchar(8) | NO | NO |
| WorkingHourTo | nchar(8) | NO | NO |
| WorkingIssue | nvarchar(200) | NO | NO |
| MaintainYN | int | NO | YES |
| ProdPlanSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| CleanYN | int | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ItemSName | nvarchar(100) | NO | YES |
| ModelNoFr | int | NO | YES |
| ModelNoTo | int | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| PDProcSeq | int | NO | YES |

### evdm_TPDIndivisualDailyWorkLog_temp

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| Seq | int | NO | NO |
| EmpSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| WorkingDate | nchar(8) | NO | NO |
| ItemSSeq | int | NO | NO |
| WorkingHourFr | nchar(4) | NO | YES |
| WorkingHourTo | nchar(4) | NO | YES |
| WorkingIssue | nvarchar(200) | NO | NO |
| MaintainYN | nchar(1) | NO | YES |
| ProdPlanSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| CleanYN | nchar(1) | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ItemSName | nvarchar(100) | NO | YES |
| ModelNoFr | int | NO | YES |
| ModelNoTo | int | NO | YES |
| TotalWorkingHour | nchar(4) | NO | YES |

### evdm_TPDIndivisualDailyWorkNew

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| Seq | int | NO | NO |
| EmpSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| WorkingDate | nchar(8) | NO | NO |
| ItemSSeq | int | NO | NO |
| WorkingHourFr | nchar(8) | NO | NO |
| WorkingHourTo | nchar(8) | NO | NO |
| WorkingIssue | nvarchar(200) | NO | NO |
| MaintainYN | int | NO | YES |
| ProdPlanSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| CleanYN | int | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ItemSName | nvarchar(100) | NO | YES |
| ModelNoFr | int | NO | YES |
| ModelNoTo | int | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| PDProcSeq | int | NO | YES |

### EVDM_TPDPOPAttendance

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| FactUnit | int | YES | NO |
| DeptSeq | int | YES | NO |
| ProcDate | nvarchar(8) | YES | NO |
| HRTotaWklHour | nvarchar(50) | NO | YES |
| POPTotaWklHour | nvarchar(50) | NO | YES |
| OffWkTime | nvarchar(100) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPAttendanceLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| FactUnit | int | NO | NO |
| DeptSeq | int | NO | NO |
| ProcDate | nvarchar(8) | NO | NO |
| HRTotaWklHour | nvarchar(50) | NO | YES |
| POPTotaWklHour | nvarchar(50) | NO | YES |
| OffWkTime | nvarchar(100) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPBaseProcess

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcSeq | int | YES | NO |
| ProcName | nvarchar(100) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| FileSeq | int | NO | YES |
| FileName | nvarchar(100) | NO | YES |
| Remark | nvarchar(100) | NO | YES |

### EVDM_TPDPOPBaseProcessLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcName | nvarchar(100) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| FileSeq | int | NO | YES |
| FileName | nvarchar(100) | NO | YES |
| Remark | nvarchar(100) | NO | YES |

### EVDM_TPDPOPDailyDispWorker

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| Seq | int | YES | NO |
| DeptSeq | int | NO | NO |
| DispDeptSeq | int | NO | NO |
| EmpSeq | int | NO | NO |
| StartDate | nchar(8) | NO | YES |
| EndDate | nchar(8) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyMultiWorkProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| FactUnit | int | YES | NO |
| MultiWorkSeq | int | YES | NO |
| MultiWorkSerl | int | YES | NO |
| PoPProcSeq | int | YES | NO |
| ProdPlanSeq | int | YES | NO |
| ProcTypeSeq | int | YES | NO |
| ProcSeq | int | YES | NO |
| DeptSeq | int | NO | YES |
| EmpSeq | int | YES | NO |
| WorkingDate | nchar(8) | NO | YES |
| WorkingHourFr | nchar(8) | NO | YES |
| WorkingHourTo | nchar(8) | NO | YES |
| ActualQty | decimal | NO | YES |
| MultiWorkEndYN | nchar(2) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| WorkSeq | int | NO | YES |
| WorkSerl | int | NO | YES |
| EmpSerl | int | NO | YES |

### EVDM_TPDPOPDailyProdPlan

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| PoPProcSeq | int | YES | NO |
| PoPProcSerl | int | YES | NO |
| ProdPlanSeq | int | YES | NO |
| ItemClassSeq | int | NO | YES |
| ModelSeq | int | NO | YES |
| SerialNo | nvarchar(200) | NO | YES |
| WorkOrderSeq | int | NO | YES |
| WorkOrderSerl | int | NO | YES |
| TemplateSeq | int | NO | NO |
| TemplatProcNo | nvarchar(50) | NO | YES |
| TemplatToProcNo | nvarchar(50) | NO | YES |
| ProcTypeSeq | int | NO | YES |
| ProcTypeProcNo | nvarchar(50) | NO | YES |
| ProcTypeToProcNo | nvarchar(50) | NO | YES |
| ProcSeq | int | NO | YES |
| ProcLocSeq | int | NO | YES |
| SrtDate | nchar(8) | NO | YES |
| SrtTime | nchar(8) | NO | YES |
| EndDate | nchar(8) | NO | YES |
| EndTime | nchar(8) | NO | YES |
| ShipDate | nchar(8) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyProdPlan_BACKUP20240802

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| PoPProcSeq | int | NO | NO |
| PoPProcSerl | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| ItemClassSeq | int | NO | YES |
| ModelSeq | int | NO | YES |
| SerialNo | nvarchar(200) | NO | YES |
| WorkOrderSeq | int | NO | YES |
| WorkOrderSerl | int | NO | YES |
| TemplateSeq | int | NO | NO |
| TemplatProcNo | nvarchar(50) | NO | YES |
| TemplatToProcNo | nvarchar(50) | NO | YES |
| ProcTypeSeq | int | NO | YES |
| ProcTypeProcNo | nvarchar(50) | NO | YES |
| ProcTypeToProcNo | nvarchar(50) | NO | YES |
| ProcSeq | int | NO | YES |
| ProcLocSeq | int | NO | YES |
| SrtDate | nchar(8) | NO | YES |
| SrtTime | nchar(8) | NO | YES |
| EndDate | nchar(8) | NO | YES |
| EndTime | nchar(8) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyProdPlan_BACKUP20241108

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| PoPProcSeq | int | NO | NO |
| PoPProcSerl | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| ItemClassSeq | int | NO | YES |
| ModelSeq | int | NO | YES |
| SerialNo | nvarchar(200) | NO | YES |
| WorkOrderSeq | int | NO | YES |
| WorkOrderSerl | int | NO | YES |
| TemplateSeq | int | NO | NO |
| TemplatProcNo | nvarchar(50) | NO | YES |
| TemplatToProcNo | nvarchar(50) | NO | YES |
| ProcTypeSeq | int | NO | YES |
| ProcTypeProcNo | nvarchar(50) | NO | YES |
| ProcTypeToProcNo | nvarchar(50) | NO | YES |
| ProcSeq | int | NO | YES |
| ProcLocSeq | int | NO | YES |
| SrtDate | nchar(8) | NO | YES |
| SrtTime | nchar(8) | NO | YES |
| EndDate | nchar(8) | NO | YES |
| EndTime | nchar(8) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyProdPlanChange

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ChangeSeq | int | YES | NO |
| ChangeSerl | int | YES | NO |
| PoPProcSeq | int | YES | NO |
| PoPProcSerl | int | YES | NO |
| ProdPlanSeq | int | NO | NO |
| TemplateSeq | int | NO | NO |
| TemplatProcNo | nvarchar(50) | NO | YES |
| TemplatToProcNo | nvarchar(50) | NO | YES |
| ProcTypeSeq | int | NO | YES |
| ProcTypeProcNo | nvarchar(50) | NO | YES |
| ProcTypeToProcNo | nvarchar(50) | NO | YES |
| ProcSeq | int | NO | YES |
| ProcLocSeq | int | NO | YES |
| Prev_ProcLocSeq | int | NO | YES |
| SrtDate | nchar(8) | NO | YES |
| SrtTime | nchar(8) | NO | YES |
| EndDate | nchar(8) | NO | YES |
| EndTime | nchar(8) | NO | YES |
| Prev_SrtDate | nchar(8) | NO | YES |
| Prev_SrtTime | nchar(8) | NO | YES |
| Prev_EndDate | nchar(8) | NO | YES |
| Prev_EndTime | nchar(8) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyProdPlanChangeLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| ChangeSeq | int | NO | NO |
| ChangeSerl | int | NO | NO |
| PoPProcSeq | int | NO | NO |
| PoPProcSerl | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| TemplateSeq | int | NO | NO |
| TemplatProcNo | nvarchar(50) | NO | YES |
| TemplatToProcNo | nvarchar(50) | NO | YES |
| ProcTypeSeq | int | NO | YES |
| ProcTypeProcNo | nvarchar(50) | NO | YES |
| ProcTypeToProcNo | nvarchar(50) | NO | YES |
| ProcSeq | int | NO | YES |
| ProcLocSeq | int | NO | YES |
| Prev_ProcLocSeq | int | NO | YES |
| SrtDate | nchar(8) | NO | YES |
| SrtTime | nchar(8) | NO | YES |
| EndDate | nchar(8) | NO | YES |
| EndTime | nchar(8) | NO | YES |
| Prev_SrtDate | nchar(8) | NO | YES |
| Prev_SrtTime | nchar(8) | NO | YES |
| Prev_EndDate | nchar(8) | NO | YES |
| Prev_EndTime | nchar(8) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyProdPlanLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| PoPProcSeq | int | NO | NO |
| PoPProcSerl | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| ItemClassSeq | int | NO | YES |
| ModelSeq | int | NO | YES |
| SerialNo | nvarchar(200) | NO | YES |
| WorkOrderSeq | int | NO | YES |
| WorkOrderSerl | int | NO | YES |
| TemplateSeq | int | NO | NO |
| TemplatProcNo | nvarchar(50) | NO | YES |
| TemplatToProcNo | nvarchar(50) | NO | YES |
| ProcTypeSeq | int | NO | YES |
| ProcTypeProcNo | nvarchar(50) | NO | YES |
| ProcTypeToProcNo | nvarchar(50) | NO | YES |
| ProcSeq | int | NO | YES |
| ProcLocSeq | int | NO | YES |
| SrtDate | nchar(8) | NO | YES |
| SrtTime | nchar(8) | NO | YES |
| EndDate | nchar(8) | NO | YES |
| EndTime | nchar(8) | NO | YES |
| ShipDate | nchar(8) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWork

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| WorkSeq | int | YES | NO |
| FactUnit | int | YES | NO |
| ProdPlanSeq | int | YES | NO |
| PoPProcSeq | int | YES | NO |
| ProcTypeSeq | int | YES | NO |
| ProcSeq | int | YES | NO |
| WorkType | int | NO | YES |
| WorkOutName | nvarchar(50) | NO | YES |
| WorkingSTDate | nvarchar(8) | NO | YES |
| WorkingSTTime | nvarchar(8) | NO | YES |
| WorkingENDDate | nvarchar(8) | NO | YES |
| WorkingENDTime | nvarchar(8) | NO | YES |
| ToTWorkTime | nvarchar(8) | NO | YES |
| ToTWorkerCNT | int | NO | YES |
| WorkStatus | int | NO | YES |
| EndYN | nchar(1) | NO | YES |
| StopType | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWork_20250515

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| PoPProcSeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| WorkType | int | NO | YES |
| WorkOutName | nvarchar(50) | NO | YES |
| WorkingSTDate | nvarchar(8) | NO | YES |
| WorkingSTTime | nvarchar(8) | NO | YES |
| WorkingENDDate | nvarchar(8) | NO | YES |
| WorkingENDTime | nvarchar(8) | NO | YES |
| ToTWorkTime | nvarchar(8) | NO | YES |
| ToTWorkerCNT | int | NO | YES |
| WorkStatus | int | NO | YES |
| EndYN | nchar(1) | NO | YES |
| StopType | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWork_250527

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| PoPProcSeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| WorkType | int | NO | YES |
| WorkOutName | nvarchar(50) | NO | YES |
| WorkingSTDate | nvarchar(8) | NO | YES |
| WorkingSTTime | nvarchar(8) | NO | YES |
| WorkingENDDate | nvarchar(8) | NO | YES |
| WorkingENDTime | nvarchar(8) | NO | YES |
| ToTWorkTime | nvarchar(8) | NO | YES |
| ToTWorkerCNT | int | NO | YES |
| WorkStatus | int | NO | YES |
| EndYN | nchar(1) | NO | YES |
| StopType | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWork_Back_20241114

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| PoPProcSeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| WorkType | int | NO | YES |
| WorkOutName | nvarchar(50) | NO | YES |
| WorkingSTDate | nvarchar(8) | NO | YES |
| WorkingSTTime | nvarchar(8) | NO | YES |
| WorkingENDDate | nvarchar(8) | NO | YES |
| WorkingENDTime | nvarchar(8) | NO | YES |
| ToTWorkTime | nvarchar(8) | NO | YES |
| ToTWorkerCNT | int | NO | YES |
| WorkStatus | int | NO | YES |
| EndYN | nchar(1) | NO | YES |
| StopType | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWork_backup

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| PoPProcSeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| WorkType | int | NO | YES |
| WorkOutName | nvarchar(50) | NO | YES |
| WorkingSTDate | nvarchar(8) | NO | YES |
| WorkingSTTime | nvarchar(8) | NO | YES |
| WorkingENDDate | nvarchar(8) | NO | YES |
| WorkingENDTime | nvarchar(8) | NO | YES |
| ToTWorkTime | nvarchar(8) | NO | YES |
| ToTWorkerCNT | int | NO | YES |
| WorkStatus | int | NO | YES |
| EndYN | nchar(1) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWork_Backup_20241114

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| PoPProcSeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| WorkType | int | NO | YES |
| WorkOutName | nvarchar(50) | NO | YES |
| WorkingSTDate | nvarchar(8) | NO | YES |
| WorkingSTTime | nvarchar(8) | NO | YES |
| WorkingENDDate | nvarchar(8) | NO | YES |
| WorkingENDTime | nvarchar(8) | NO | YES |
| ToTWorkTime | nvarchar(8) | NO | YES |
| ToTWorkerCNT | int | NO | YES |
| WorkStatus | int | NO | YES |
| EndYN | nchar(1) | NO | YES |
| StopType | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWork202411

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| PoPProcSeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| WorkType | int | NO | YES |
| WorkOutName | nvarchar(50) | NO | YES |
| WorkingSTDate | nvarchar(8) | NO | YES |
| WorkingSTTime | nvarchar(8) | NO | YES |
| WorkingENDDate | nvarchar(8) | NO | YES |
| WorkingENDTime | nvarchar(8) | NO | YES |
| ToTWorkTime | nvarchar(8) | NO | YES |
| ToTWorkerCNT | int | NO | YES |
| WorkStatus | int | NO | YES |
| EndYN | nchar(1) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWork250523

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| PoPProcSeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| WorkType | int | NO | YES |
| WorkOutName | nvarchar(50) | NO | YES |
| WorkingSTDate | nvarchar(8) | NO | YES |
| WorkingSTTime | nvarchar(8) | NO | YES |
| WorkingENDDate | nvarchar(8) | NO | YES |
| WorkingENDTime | nvarchar(8) | NO | YES |
| ToTWorkTime | nvarchar(8) | NO | YES |
| ToTWorkerCNT | int | NO | YES |
| WorkStatus | int | NO | YES |
| EndYN | nchar(1) | NO | YES |
| StopType | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWorker

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| WorkSeq | int | YES | NO |
| WorkSerl | int | YES | NO |
| DeptSeq | int | NO | YES |
| EmpSeq | int | YES | NO |
| EmpSerl | int | YES | NO |
| WorkingDate | nchar(8) | NO | YES |
| WorkingHourFr | nchar(8) | NO | YES |
| WorkingHourTo | nchar(8) | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| WorkingIssue | nvarchar(200) | NO | YES |
| WorkStatus | int | NO | YES |
| IsTrans | nchar(1) | NO | YES |
| Remark | nvarchar(300) | NO | YES |
| PgmSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| ActualQty | decimal | NO | YES |
| ProcErrorYN | nchar(2) | NO | YES |

### EVDM_TPDPOPDailyWorker_20250515

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| DeptSeq | int | NO | YES |
| EmpSeq | int | NO | NO |
| EmpSerl | int | NO | NO |
| WorkingDate | nchar(8) | NO | YES |
| WorkingHourFr | nchar(8) | NO | YES |
| WorkingHourTo | nchar(8) | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| WorkingIssue | nvarchar(200) | NO | YES |
| WorkStatus | int | NO | YES |
| IsTrans | nchar(1) | NO | YES |
| Remark | nvarchar(300) | NO | YES |
| PgmSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWorker_250527

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| DeptSeq | int | NO | YES |
| EmpSeq | int | NO | NO |
| EmpSerl | int | NO | NO |
| WorkingDate | nchar(8) | NO | YES |
| WorkingHourFr | nchar(8) | NO | YES |
| WorkingHourTo | nchar(8) | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| WorkingIssue | nvarchar(200) | NO | YES |
| WorkStatus | int | NO | YES |
| IsTrans | nchar(1) | NO | YES |
| Remark | nvarchar(300) | NO | YES |
| PgmSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWorker_Back_20241114

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| DeptSeq | int | NO | YES |
| EmpSeq | int | NO | NO |
| EmpSerl | int | NO | NO |
| WorkingDate | nchar(8) | NO | YES |
| WorkingHourFr | nchar(8) | NO | YES |
| WorkingHourTo | nchar(8) | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| WorkingIssue | nvarchar(200) | NO | YES |
| WorkStatus | int | NO | YES |
| IsTrans | nchar(1) | NO | YES |
| Remark | nvarchar(300) | NO | YES |
| PgmSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWorker_backup

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| DeptSeq | int | NO | YES |
| EmpSeq | int | NO | NO |
| EmpSerl | int | NO | NO |
| WorkingDate | nchar(8) | NO | YES |
| WorkingHourFr | nchar(8) | NO | YES |
| WorkingHourTo | nchar(8) | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| WorkingIssue | nvarchar(200) | NO | YES |
| WorkStatus | int | NO | YES |
| IsTrans | nchar(1) | NO | YES |
| Remark | nvarchar(300) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWorker250523

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| DeptSeq | int | NO | YES |
| EmpSeq | int | NO | NO |
| EmpSerl | int | NO | NO |
| WorkingDate | nchar(8) | NO | YES |
| WorkingHourFr | nchar(8) | NO | YES |
| WorkingHourTo | nchar(8) | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| WorkingIssue | nvarchar(200) | NO | YES |
| WorkStatus | int | NO | YES |
| IsTrans | nchar(1) | NO | YES |
| Remark | nvarchar(300) | NO | YES |
| PgmSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWorkerLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| DeptSeq | int | NO | YES |
| EmpSeq | int | NO | NO |
| EmpSerl | int | NO | NO |
| WorkingDate | nchar(8) | NO | YES |
| WorkingHourFr | nchar(8) | NO | YES |
| WorkingHourTo | nchar(8) | NO | YES |
| TotalWorkingHour | nchar(8) | NO | YES |
| WorkingIssue | nvarchar(200) | NO | YES |
| WorkStatus | int | NO | YES |
| IsTrans | nchar(1) | NO | YES |
| Remark | nvarchar(300) | NO | YES |
| PgmSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| ProcErrorYN | nchar(2) | NO | YES |

### EVDM_TPDPOPDailyWorkLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| FactUnit | int | NO | NO |
| ProdPlanSeq | int | NO | NO |
| PoPProcSeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| WorkType | int | NO | YES |
| WorkOutName | nvarchar(50) | NO | YES |
| WorkingSTDate | nvarchar(8) | NO | YES |
| WorkingSTTime | nvarchar(8) | NO | YES |
| WorkingENDDate | nvarchar(8) | NO | YES |
| WorkingENDTime | nvarchar(8) | NO | YES |
| ToTWorkTime | nvarchar(8) | NO | YES |
| ToTWorkerCNT | int | NO | YES |
| WorkStatus | int | NO | YES |
| EndYN | nchar(1) | NO | YES |
| StopType | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWorkSub

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| WorkSeq | int | YES | NO |
| WorkSerl | int | YES | NO |
| StartDate | nvarchar(8) | NO | YES |
| StartTime | nvarchar(8) | NO | YES |
| EndDate | nvarchar(8) | NO | YES |
| EndTime | nvarchar(8) | NO | YES |
| WorkStatus | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWorkSub_250527

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| StartDate | nvarchar(8) | NO | YES |
| StartTime | nvarchar(8) | NO | YES |
| EndDate | nvarchar(8) | NO | YES |
| EndTime | nvarchar(8) | NO | YES |
| WorkStatus | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWorksub_Back_20241114

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| StartDate | nvarchar(8) | NO | YES |
| StartTime | nvarchar(8) | NO | YES |
| EndDate | nvarchar(8) | NO | YES |
| EndTime | nvarchar(8) | NO | YES |
| WorkStatus | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWorkSub_backup

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| StartDate | nvarchar(8) | NO | YES |
| StartTime | nvarchar(8) | NO | YES |
| EndDate | nvarchar(8) | NO | YES |
| EndTime | nvarchar(8) | NO | YES |
| WorkStatus | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWorksub_Backup_EndNull

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| StartDate | nvarchar(8) | NO | YES |
| StartTime | nvarchar(8) | NO | YES |
| EndDate | nvarchar(8) | NO | YES |
| EndTime | nvarchar(8) | NO | YES |
| WorkStatus | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWorkSub250523

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| StartDate | nvarchar(8) | NO | YES |
| StartTime | nvarchar(8) | NO | YES |
| EndDate | nvarchar(8) | NO | YES |
| EndTime | nvarchar(8) | NO | YES |
| WorkStatus | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPDailyWorkSubLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| StartDate | nvarchar(8) | NO | YES |
| StartTime | nvarchar(8) | NO | YES |
| EndDate | nvarchar(8) | NO | YES |
| EndTime | nvarchar(8) | NO | YES |
| WorkStatus | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPInRate

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| BizUnit | int | NO | NO |
| SpecSeq | int | NO | NO |
| ModelSeq | int | NO | NO |
| SerialNo | nvarchar(100) | NO | NO |
| InRate1 | nvarchar(-1) | NO | YES |
| ProcTypeName1 | nvarchar(-1) | NO | YES |
| InQty1 | nvarchar(-1) | NO | YES |
| InRate2 | nvarchar(-1) | NO | YES |
| ProcTypeName2 | nvarchar(-1) | NO | YES |
| InQty2 | nvarchar(-1) | NO | YES |
| InRate3 | nvarchar(-1) | NO | YES |
| ProcTypeName3 | nvarchar(-1) | NO | YES |
| InQty3 | nvarchar(-1) | NO | YES |
| InRate4 | nvarchar(-1) | NO | YES |
| ProcTypeName4 | nvarchar(-1) | NO | YES |
| InQty4 | nvarchar(-1) | NO | YES |
| InRate5 | nvarchar(-1) | NO | YES |
| ProcTypeName5 | nvarchar(-1) | NO | YES |
| InQty5 | nvarchar(-1) | NO | YES |

### EVDM_TPDPOPLocation

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| BizUnit | int | YES | NO |
| ProcLocSeq | int | YES | NO |
| ProcLocName | nvarchar(100) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPLocationLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| BizUnit | int | NO | NO |
| ProcLocSeq | int | NO | NO |
| ProcLocName | nvarchar(100) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPLocationProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| LocSeq | int | YES | NO |
| ProcLocSeq | int | YES | NO |
| ProcTypeSeq | int | YES | NO |
| ProcSeq | nvarchar(200) | NO | YES |
| IsDefault | nchar(100) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPLocationProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| LocSeq | int | NO | NO |
| ProcLocSeq | int | NO | NO |
| ProcTypeSeq | int | NO | YES |
| ProcSeq | nvarchar(100) | NO | YES |
| IsDefault | nchar(100) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPProcErrorInfo

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| WorkSeq | int | YES | NO |
| WorkSerl | int | YES | NO |
| EmpSeq | int | YES | NO |
| EmpSerl | int | YES | NO |
| ProcStopSeq | int | YES | NO |
| StopType | int | NO | YES |
| StopDate | nchar(8) | NO | YES |
| StopTime | nchar(8) | NO | YES |
| ClosedDate | nchar(8) | NO | YES |
| ClosedTime | nchar(8) | NO | YES |
| StopRemark | nvarchar(-1) | NO | YES |
| Remark | nvarchar(-1) | NO | YES |
| PgmSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| FileSeq | int | NO | YES |

### EVDM_TPDPOPProcErrorInfoLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| EmpSeq | int | NO | NO |
| EmpSerl | int | NO | NO |
| ProcStopSeq | int | NO | NO |
| StopType | int | NO | YES |
| StopDate | nchar(8) | NO | YES |
| StopTime | nchar(8) | NO | YES |
| ClosedDate | nchar(8) | NO | YES |
| ClosedTime | nchar(8) | NO | YES |
| StopRemark | nvarchar(-1) | NO | YES |
| Remark | nvarchar(-1) | NO | YES |
| PgmSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| FileSeq | int | NO | YES |

### EVDM_TPDPOPProcErrorResult

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcStopSeq | int | YES | NO |
| ToDeptSeq | int | YES | NO |
| StopType | int | NO | YES |
| IsRelated | nchar(2) | NO | YES |
| ReceivedDate | nvarchar(8) | NO | YES |
| ReceivedTime | nvarchar(8) | NO | YES |
| ReceivedByEmpSeq | int | NO | YES |
| ReceivedRemark | nvarchar(-1) | NO | YES |
| CompletionDueDate | nchar(8) | NO | YES |
| CompletionDueAt | nchar(8) | NO | YES |
| DueRegEmpSeq | int | NO | YES |
| CompletionDueRemark | nvarchar(-1) | NO | YES |
| ClosedEmpSeq | int | NO | YES |
| ClosedDate | nchar(8) | NO | YES |
| ClosedTime | nchar(8) | NO | YES |
| ClosedRemark | nvarchar(-1) | NO | YES |
| ProcErrorYN | nchar(2) | NO | YES |
| PgmSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| FileSeq | int | NO | YES |

### EVDM_TPDPOPProcErrorResultLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | YES | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcStopSeq | int | NO | NO |
| ToDeptSeq | int | NO | NO |
| StopType | int | NO | YES |
| IsRelated | nchar(2) | NO | YES |
| ReceivedDate | nvarchar(8) | NO | YES |
| ReceivedByEmpSeq | int | NO | YES |
| ReceivedRemark | nvarchar(-1) | NO | YES |
| CompletionDueDate | nchar(8) | NO | YES |
| CompletionDueAt | nchar(8) | NO | YES |
| DueRegEmpSeq | int | NO | YES |
| CompletionDueRemark | nvarchar(-1) | NO | YES |
| ClosedEmpSeq | int | NO | YES |
| ClosedDate | nchar(8) | NO | YES |
| ClosedTime | nchar(8) | NO | YES |
| ClosedRemark | nvarchar(-1) | NO | YES |
| ProcErrorYN | nchar(2) | NO | YES |
| PgmSeq | int | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| FileSeq | int | NO | YES |

### EVDM_TPDPOPProcSpec

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| TemplateSeq | int | YES | NO |
| ProcTypeSeq | int | YES | NO |
| SpecSeq | int | YES | NO |
| SpecSerl | int | YES | NO |
| BizUnit | int | NO | NO |
| ControlNo | int | NO | NO |
| MinDate | int | NO | NO |
| ProcTypeName | nvarchar(400) | NO | NO |
| SpecDetailName | nvarchar(800) | NO | NO |
| SpecDetailNameK | nvarchar(800) | NO | NO |
| CHK_YN | int | NO | NO |
| Remark | nvarchar(800) | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### EVDM_TPDPOPProcSpecLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| TemplateSeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| SpecSeq | int | NO | NO |
| SpecSerl | int | NO | NO |
| BizUnit | int | NO | NO |
| ControlNo | int | NO | NO |
| MinDate | int | NO | NO |
| ProcTypeName | nvarchar(400) | NO | NO |
| SpecDetailName | nvarchar(800) | NO | NO |
| SpecDetailNameK | nvarchar(800) | NO | NO |
| CHK_YN | int | NO | NO |
| Remark | nvarchar(800) | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### EVDM_TPDPOPProcType

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcTypeSeq | int | YES | NO |
| ProcTypeName | nvarchar(100) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| Remark | nvarchar(100) | NO | NO |

### EVDM_TPDPOPProcTypeChkInfo

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProdPlanSeq | int | YES | NO |
| TemplateSeq | int | YES | NO |
| ProcTypeSeq | int | YES | NO |
| ModelSeq | int | NO | YES |
| SerialNo | nvarchar(200) | NO | YES |
| WorkingIssue | nvarchar(200) | NO | YES |
| Remark | nvarchar(200) | NO | YES |
| CompleteDate | nchar(8) | NO | YES |
| CompleteYN | nchar(1) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPProcTypeItem

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ProcTypeSeq | int | YES | NO |
| Serl | int | YES | NO |
| ProcSeq | int | NO | YES |
| ProcNo | int | NO | YES |
| IsProcQC | nchar(100) | NO | YES |
| IsLastProc | nchar(100) | NO | YES |
| IsBNProc | nchar(100) | NO | YES |
| OverLapRate | decimal | NO | YES |
| ToProcNo | int | NO | YES |
| SMToProcMovQty | int | NO | YES |
| IsCriticalPath | nchar(100) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| MatCostRate | decimal | NO | YES |
| LabCostRate | decimal | NO | YES |
| EtcCostRate | decimal | NO | YES |
| BizUnit | int | NO | NO |
| WC | int | NO | YES |
| TimeUnit | int | NO | NO |
| StdWorkTime | decimal | NO | YES |
| StdWorkMan | decimal | NO | YES |
| STWorkDay | int | NO | YES |
| WorkSerl | int | NO | YES |
| SpecSeq | int | NO | YES |
| SpecSerl | int | NO | YES |

### EVDM_TPDPOPProcTypeItemLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | YES |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | YES |
| ProcTypeSeq | int | NO | YES |
| Serl | int | NO | YES |
| ProcSeq | int | NO | YES |
| ProcNo | int | NO | YES |
| IsProcQC | nchar(100) | NO | YES |
| IsLastProc | nchar(100) | NO | YES |
| IsBNProc | nchar(100) | NO | YES |
| OverLapRate | decimal | NO | YES |
| ToProcNo | int | NO | YES |
| SMToProcMovQty | int | NO | YES |
| IsCriticalPath | nchar(100) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| MatCostRate | decimal | NO | YES |
| LabCostRate | decimal | NO | YES |
| EtcCostRate | decimal | NO | YES |
| BizUnit | int | NO | YES |
| WC | int | NO | YES |
| TimeUnit | int | NO | YES |
| StdWorkTime | decimal | NO | YES |
| StdWorkMan | decimal | NO | YES |
| STWorkDay | int | NO | YES |
| WorkSerl | int | NO | YES |
| SpecSeq | int | NO | YES |
| SpecSerl | int | NO | YES |

### EVDM_TPDPOPProcTypeItemSub

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | YES |
| ProcTypeSeq | int | NO | YES |
| Serl | int | NO | YES |
| BizUnit | int | NO | YES |
| WC | int | NO | YES |
| TimeUnit | int | NO | YES |
| StdWorkTime | decimal | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| STWorkDay | int | NO | YES |

### EVDM_TPDPOPProcTypeItemSubLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | YES |
| ProcTypeSeq | int | NO | YES |
| Serl | int | NO | YES |
| BizUnit | int | NO | YES |
| WC | int | NO | YES |
| TimeUnit | int | NO | YES |
| StdWorkTime | decimal | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| STWorkDay | int | NO | YES |

### EVDM_TPDPOPProcTypeLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcTypeName | nvarchar(100) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| Remark | nvarchar(100) | NO | NO |

### EVDM_TPDPOPTemplate

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| ClassSeq | int | YES | NO |
| TemplateSeq | int | YES | NO |
| TemplateName | nvarchar(100) | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| Remark | nvarchar(100) | NO | YES |

### EVDM_TPDPOPTemplateItem

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| TemplateSeq | int | YES | NO |
| Serl | int | YES | NO |
| ProcTypeSeq | int | NO | NO |
| ProcNo | int | NO | NO |
| IsLastProc | nchar(100) | NO | NO |
| ToProcNo | int | NO | NO |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPTemplateItemLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| TemplateSeq | int | NO | NO |
| Serl | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcNo | int | NO | NO |
| IsLastProc | nchar(100) | NO | NO |
| ToProcNo | int | NO | NO |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPTemplateLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| ClassSeq | int | NO | NO |
| TemplateSeq | int | NO | NO |
| TemplateName | nvarchar(300) | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| Remark | nvarchar(100) | NO | YES |

### EVDM_TPDPOPTemplatePlan

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| TemplateSeq | int | YES | NO |
| TemplatProcNo | nvarchar(100) | YES | NO |
| ProcTypeSeq | int | YES | NO |
| ProcTypeProcNo | nvarchar(100) | YES | NO |
| ProcSeq | int | YES | NO |
| ProcLocSeq | int | NO | YES |
| WorkStrDay | nvarchar(100) | NO | YES |
| WorkStrTime | nvarchar(100) | NO | YES |
| WorkEndDay | nvarchar(100) | NO | YES |
| WorkEndTime | nvarchar(100) | NO | YES |
| WorkerQty | decimal | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPTemplatePlanLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| TemplateSeq | int | NO | NO |
| TemplatProcNo | nvarchar(100) | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcTypeProcNo | nvarchar(100) | NO | NO |
| ProcSeq | int | NO | NO |
| ProcLocSeq | int | NO | YES |
| WorkStrDay | nvarchar(100) | NO | YES |
| WorkStrTime | nvarchar(100) | NO | YES |
| WorkEndDay | nvarchar(100) | NO | YES |
| WorkEndTime | nvarchar(100) | NO | YES |
| WorkerQty | decimal | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### EVDM_TPDPOPWorkHistory

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| WorkSeq | int | NO | NO |
| WorkSerl | int | NO | NO |
| DeptSeq | int | NO | YES |
| EmpSeq | int | NO | NO |
| EmpSerl | int | NO | NO |
| WorkingDate | nchar(16) | NO | YES |
| WorkingHourFr | nchar(16) | NO | YES |
| WorkingHourTo | nchar(16) | NO | YES |
| TotalWorkingHour | nchar(16) | NO | YES |
| WorkingIssue | nvarchar(400) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| ProdPlanSeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcSeq | int | NO | NO |

### Evdm_TPDProcItemAutoSetD

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| Seq | int | YES | NO |
| Serl | int | YES | NO |
| Sort | int | NO | YES |
| ItemSeq | int | YES | NO |
| ItemClassS | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcRev | nchar(20) | NO | NO |
| ProcRevName | nvarchar(200) | NO | NO |
| BOMRev | nchar(20) | NO | NO |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### Evdm_TPDProcItemAutoSetM

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| Seq | int | YES | NO |
| FactUnit | int | YES | NO |
| ModelSeq | int | YES | NO |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### evdm_TPDProcTypeItemSub

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| Serl | int | NO | NO |
| BizUnit | int | NO | NO |
| WC | int | NO | NO |
| TimeUnit | int | NO | NO |
| StdWorkTime | decimal | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| STWorkDay | int | NO | YES |
| WorkSerl | int | NO | YES |

### evdm_TPDProcTypeItemSubLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| Serl | int | NO | NO |
| BizUnit | int | NO | NO |
| WC | int | NO | NO |
| TimeUnit | int | NO | NO |
| StdWorkTime | decimal | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### EVDM_TPDSFCItemProcInfoItem

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| BizUnit | int | YES | NO |
| ProcSeq | int | YES | NO |
| ProcSerl | int | YES | NO |
| ItemSeq | int | NO | YES |
| ItemNo | nvarchar(200) | NO | YES |
| EmpName | nvarchar(200) | NO | YES |
| EmpSeq | int | NO | YES |
| CoatYN | int | NO | YES |
| ColorCode | int | NO | YES |
| ColorName | nvarchar(200) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |
| CustName | nvarchar(1000) | NO | YES |
| CustSeq | int | NO | YES |
| PItemNo | nvarchar(200) | NO | YES |

### EVDM_TPDSFCItemProcInfoItemLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| LogPgmSeq | int | NO | YES |
| CompanySeq | int | NO | NO |
| BizUnit | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcSerl | int | NO | NO |
| ItemSeq | int | NO | YES |
| ItemNo | nvarchar(200) | NO | YES |
| EmpName | nvarchar(200) | NO | YES |
| EmpSeq | int | NO | YES |
| CoatYN | int | NO | YES |
| ColorCode | int | NO | YES |
| ColorName | nvarchar(200) | NO | YES |
| LastUserSeq | int | NO | YES |
| LastDateTime | datetime | NO | YES |

### evdm_TPDUnsuitabilityProcType

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| UnsuitabilitySeq | int | NO | NO |
| UMProcType | int | NO | NO |
| Qty | decimal | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### evdm_TPDUnsuitabilityProcTypeLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| UnsuitabilitySeq | int | NO | NO |
| UMProcType | int | NO | NO |
| Qty | decimal | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### evdm_TPLMROUItemProcMat

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| ProcTypeSeq | int | NO | NO |
| ProcNo | int | NO | NO |
| UpperItemSeq | int | NO | NO |
| MatItemSeq | int | NO | NO |
| NeedQtyNum | decimal | NO | NO |
| AssetSeq | int | NO | NO |
| ERPProcYN | int | NO | NO |
| NewProcYN | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### evdm_TPLMROUItemProcMat_temp

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| UpperItemSeq | int | NO | NO |
| MatItemSeq | int | NO | NO |
| ProcNo | int | NO | NO |
| NeedQtyNum | decimal | NO | NO |
| AssetSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### EVDM_TSIASCustProc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcPhoto | nvarchar(-1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| FileSeq | int | NO | YES |
| RepairTime | decimal | NO | YES |
| InvoiceNoCom | nchar(20) | NO | YES |
| PartsShipDate | nchar(8) | NO | YES |
| IsProg | int | NO | YES |
| ASProcCd | int | NO | YES |

### EVDM_TSIASCustProcItem

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcItemSeq | int | NO | NO |
| VATRate | decimal | NO | NO |
| LastUserSeq | nvarchar(10) | NO | NO |
| LastDateTime | datetime | NO | NO |

### EVDM_TSIASCustProcItemBuy

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcItemSeq | int | NO | NO |
| CostType | int | NO | NO |
| ItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| Qty | decimal | NO | NO |
| ChargeType | int | NO | NO |
| CurrSeq | int | NO | NO |
| Price | decimal | NO | YES |
| CurAmt | decimal | NO | YES |
| CurVat | decimal | NO | YES |
| TotalAmt | decimal | NO | YES |
| UMOutType | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| IsInclusedVAT | nchar(1) | NO | YES |
| CCtrSeq | int | NO | NO |
| ProcNo | nvarchar(40) | NO | YES |
| ProcDate | nchar(8) | NO | YES |
| CustSeq | int | NO | YES |
| DomAmt | decimal | NO | YES |
| DomVat | decimal | NO | YES |
| VATRate | decimal | NO | YES |
| SlipSeq | int | NO | YES |

### EVDM_TSIASCustProcItemBuyLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcItemSeq | int | NO | NO |
| CostType | int | NO | NO |
| ItemSeq | int | NO | NO |
| UnitSeq | int | NO | NO |
| Qty | decimal | NO | NO |
| ChargeType | int | NO | NO |
| CurrSeq | int | NO | NO |
| Price | decimal | NO | YES |
| CurAmt | decimal | NO | YES |
| CurVat | decimal | NO | YES |
| TotalAmt | decimal | NO | YES |
| UMOutType | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| IsInclusedVAT | nchar(1) | NO | YES |
| CCtrSeq | int | NO | NO |
| ProcNo | nvarchar(40) | NO | YES |
| ProcDate | nchar(8) | NO | YES |
| CustSeq | int | NO | YES |
| DomAmt | decimal | NO | YES |
| DomVat | decimal | NO | YES |
| VATRate | decimal | NO | YES |
| SlipSeq | int | NO | YES |

### EVDM_TSIASCustProcItemLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcItemSeq | int | NO | NO |
| VATRate | decimal | NO | NO |
| LastUserSeq | nvarchar(10) | NO | NO |
| LastDateTime | datetime | NO | NO |

### EVDM_TSIASCustProcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcPhoto | nvarchar(-1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| FileSeq | int | NO | YES |
| RepairTime | decimal | NO | YES |
| InvoiceNoCom | nchar(20) | NO | YES |
| PartsShipDate | nchar(8) | NO | YES |

### evdm_TSIASCustProcQc

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcQcSeq | int | NO | NO |
| IsFin | int | NO | YES |
| WergAmt | decimal | NO | YES |
| LossCost | decimal | NO | YES |
| CustSeq | int | NO | YES |
| ClaimType | nvarchar(40) | NO | YES |
| ClaimContents | nvarchar(200) | NO | YES |
| CauseType | nvarchar(40) | NO | YES |
| Cause | nvarchar(200) | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ProcItemSeq | int | NO | YES |
| CauseDeptSeq | int | NO | YES |

### evdm_TSIASCustProcQc_20110421

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcQcSeq | int | NO | NO |
| IsFin | int | NO | NO |
| WergAmt | decimal | NO | NO |
| LossCost | decimal | NO | NO |
| CustSeq | int | NO | NO |
| ClaimType | nvarchar(40) | NO | NO |
| ClaimContents | nvarchar(200) | NO | NO |
| CauseType | nvarchar(40) | NO | NO |
| Cause | nvarchar(200) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### evdm_TSIASCustProcQcLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcQcSeq | int | NO | NO |
| IsFin | int | NO | YES |
| WergAmt | decimal | NO | YES |
| LossCost | decimal | NO | YES |
| CustSeq | int | NO | YES |
| ClaimType | nvarchar(40) | NO | YES |
| ClaimContents | nvarchar(200) | NO | YES |
| CauseType | nvarchar(40) | NO | YES |
| Cause | nvarchar(200) | NO | YES |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| ProcItemSeq | int | NO | YES |
| CauseDeptSeq | int | NO | YES |

### EVDM_TSIASCustProcWorkExtraData

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcWorkSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### EVDM_TSIASCustProcWorkExtraDataLog

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| LogSeq | int | NO | NO |
| LogUserSeq | int | NO | NO |
| LogDateTime | datetime | NO | NO |
| LogType | nchar(1) | NO | NO |
| CompanySeq | int | NO | NO |
| ProcSeq | int | NO | NO |
| ProcWorkSeq | int | NO | NO |
| ItemSeq | int | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |

### fine_ops_exceed_templates

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| id | varchar(255) | YES | NO |
| templateName | varchar(255) | NO | YES |
| templateType | varchar(255) | NO | YES |

### fine_param_template

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| id | varchar(255) | YES | NO |
| paramsGroup | varchar(-1) | NO | YES |
| templateid | varchar(255) | NO | YES |
| tpgroup | varchar(-1) | NO | YES |
| username | varchar(255) | NO | YES |

### fine_process_expand

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| id | varchar(255) | YES | NO |
| processType | int | NO | NO |

### fine_process_message

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| id | varchar(255) | YES | NO |
| allTaskId | varchar(255) | NO | YES |
| deadLine | datetime2 | NO | YES |
| processed | bit | NO | YES |
| taskId | varchar(255) | NO | YES |

### INI_TCAMenuProcess

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | YES |
| MenuFunctionSeq | int | NO | YES |
| MenuProcessSeq | int | NO | YES |
| MenuProcessName | nvarchar(255) | NO | YES |
| ParentMenuProcessSeq | int | NO | YES |
| ProcessSort | int | NO | YES |
| WordSeq | int | NO | YES |
| DefPgmSeq | int | NO | YES |
| Remark | nvarchar(255) | NO | YES |

### OTCAKumsTemplatePgm

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | YES | NO |
| PgmSeq | int | YES | NO |
| TemplateSeq | int | YES | NO |
| UsingCustSearch | int | NO | YES |
| UsingOrgSearch | int | NO | YES |
| AlimTalk_Toolbar | int | NO | YES |
| AlimTalk_TemplateCode | nvarchar(50) | NO | YES |
| AlimTalk_SpName | nvarchar(50) | NO | YES |
| Sms_Toolbar | int | NO | YES |
| Sms_TemplateCode | nvarchar(50) | NO | YES |
| Sms_SpName | nvarchar(50) | NO | YES |
| Mail_Toolbar | int | NO | YES |
| Mail_TemplateCode | nvarchar(50) | NO | YES |
| Mail_SpName | nvarchar(50) | NO | YES |
| ReportSpName | nvarchar(50) | NO | YES |
| ReportName | nvarchar(200) | NO | YES |
| WordSeq | int | NO | YES |
| ReportPgmId | nvarchar(100) | NO | YES |
| Fax_Toolbar | int | NO | YES |
| Fax_TemplateCode | nvarchar(50) | NO | YES |
| Fax_SpName | nvarchar(50) | NO | YES |
| SeqControlName | nvarchar(100) | NO | YES |
| SeqDataFieldName | nvarchar(100) | NO | YES |
| SerlControlName | nvarchar(100) | NO | YES |
| SerlDataFieldName | nvarchar(100) | NO | YES |
| SubSerlControlName | nvarchar(100) | NO | YES |
| SubSerlDataFieldName | nvarchar(100) | NO | YES |
| SheetSelectColumnName | nvarchar(100) | NO | YES |
| SheetKeyColumnName | nvarchar(100) | NO | YES |
| SheetGroupColumnName | nvarchar(100) | NO | YES |
| SheetSerlColumnName | nvarchar(100) | NO | YES |

### TMP__TPDProcTypeItemRT20210630

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcTypeSeq | bigint | NO | YES |
| Serl | int | NO | NO |
| ProcSeq | bigint | NO | YES |
| ProcNo | int | NO | NO |
| IsProcQC | nchar(1) | NO | NO |
| IsLastProc | nchar(1) | NO | NO |
| IsBNProc | nchar(1) | NO | NO |
| OverLapRate | decimal | NO | NO |
| ToProcNo | int | NO | NO |
| SMToProcMovQty | int | NO | NO |
| IsCriticalPath | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| MatCostRate | decimal | NO | YES |
| LabCostRate | decimal | NO | YES |
| EtcCostRate | decimal | NO | YES |

### TMP__TPDProcTypeItemTC20210630

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcTypeSeq | bigint | NO | YES |
| Serl | int | NO | NO |
| ProcSeq | bigint | NO | YES |
| ProcNo | int | NO | NO |
| IsProcQC | nchar(1) | NO | NO |
| IsLastProc | nchar(1) | NO | NO |
| IsBNProc | nchar(1) | NO | NO |
| OverLapRate | decimal | NO | NO |
| ToProcNo | int | NO | NO |
| SMToProcMovQty | int | NO | NO |
| IsCriticalPath | nchar(1) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| MatCostRate | decimal | NO | YES |
| LabCostRate | decimal | NO | YES |
| EtcCostRate | decimal | NO | YES |

### Tmp_TPDBaseProcessRT20210630

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcSeq | bigint | NO | YES |
| ProcName | nvarchar(53) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| FileSeq | int | NO | YES |
| FileName | nvarchar(500) | NO | YES |
| Remark | nvarchar(1000) | NO | YES |
| OldProcSeq | int | NO | NO |

### Tmp_TPDBaseProcessTC20210630

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcSeq | bigint | NO | YES |
| ProcName | nvarchar(53) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| FileSeq | int | NO | YES |
| FileName | nvarchar(500) | NO | YES |
| Remark | nvarchar(1000) | NO | YES |
| OldProcSeq | int | NO | NO |

### Tmp_TPDProcTypeRT20210630

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcTypeSeq | bigint | NO | YES |
| ProcTypeName | nvarchar(43) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| FileSeq | int | NO | YES |
| FileName | nvarchar(500) | NO | YES |
| Remark | nvarchar(1000) | NO | YES |
| OldProcTypeSeq | int | NO | NO |

### Tmp_TPDProcTypeTC20210630

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| CompanySeq | int | NO | NO |
| ProcTypeSeq | bigint | NO | YES |
| ProcTypeName | nvarchar(43) | NO | NO |
| LastUserSeq | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| FileSeq | int | NO | YES |
| FileName | nvarchar(500) | NO | YES |
| Remark | nvarchar(1000) | NO | YES |
| OldProcTypeSeq | int | NO | NO |

### Tmp_TPDROUItemProcWCRT

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| companyseq | int | NO | NO |
| FactUnit | int | NO | NO |
| ItemSeq | bigint | NO | YES |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| WorkCenterSeq | bigint | NO | YES |
| IsBatch | nchar(1) | NO | NO |
| BatchSize | decimal | NO | NO |
| TimeUnit | int | NO | NO |
| StdSetUpTime | decimal | NO | NO |
| StdWorkTime | decimal | NO | NO |
| StdReadyTime | decimal | NO | NO |
| StdMovTime | decimal | NO | NO |
| Ranking | int | NO | NO |
| WorkRate | int | NO | NO |
| IsQC | nchar(1) | NO | NO |
| aaaaa | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| Dummy1 | decimal | NO | YES |
| Dummy2 | decimal | NO | YES |
| Dummy3 | decimal | NO | YES |
| Dummy4 | nvarchar(100) | NO | YES |
| Dummy5 | nvarchar(100) | NO | YES |
| Dummy6 | nvarchar(100) | NO | YES |
| olditemseq | int | NO | NO |

### Tmp_TPDROUItemProcWCTC

| 컬럼명 | 타입 | PK | Nullable |
|--------|------|-----|----------|
| companyseq | int | NO | NO |
| FactUnit | int | NO | NO |
| ItemSeq | bigint | NO | YES |
| BOMRev | nchar(2) | NO | NO |
| ProcRev | nchar(2) | NO | NO |
| ProcSeq | int | NO | NO |
| Serl | int | NO | NO |
| WorkCenterSeq | bigint | NO | YES |
| IsBatch | nchar(1) | NO | NO |
| BatchSize | decimal | NO | NO |
| TimeUnit | int | NO | NO |
| StdSetUpTime | decimal | NO | NO |
| StdWorkTime | decimal | NO | NO |
| StdReadyTime | decimal | NO | NO |
| StdMovTime | decimal | NO | NO |
| Ranking | int | NO | NO |
| WorkRate | int | NO | NO |
| IsQC | nchar(1) | NO | NO |
| aaaaa | int | NO | NO |
| LastDateTime | datetime | NO | NO |
| Dummy1 | decimal | NO | YES |
| Dummy2 | decimal | NO | YES |
| Dummy3 | decimal | NO | YES |
| Dummy4 | nvarchar(100) | NO | YES |
| Dummy5 | nvarchar(100) | NO | YES |
| Dummy6 | nvarchar(100) | NO | YES |
| olditemseq | int | NO | NO |

---

## 3. FK 관계

명시적 FK 관계가 발견되지 않았습니다.
