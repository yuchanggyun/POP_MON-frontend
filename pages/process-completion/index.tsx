import React, { useEffect, useMemo, useState } from "react";

interface ProcessColumn {
    id: number;
    name: string;
}

interface ProcessInfo {
    colId: number;
    columnName: string;
    status: string;
    date: string;
    process: string;
}

interface ProductionPlan {
    rowIdx: number;
    prodPlanSeq: number;
    modelSeq: number;
    modelName: string;
    serialNo: string;
    prodPlanNo: string;
    totalWorkTime: string;
    processes: ProcessInfo[];
}

type ApiSuccess = {
    success: true;
    columns: ProcessColumn[];
    data: ProductionPlan[];
};

type ApiFail = {
    success: false;
    error: string;
};

type ApiResult = ApiSuccess | ApiFail;

// 공정명 매핑
const getProcessDisplayName = (columnName: string, processName: string): string => {
    if (processName) {
        return processName.replace(/^BP_/, "");
    }

    const match = columnName.match(/제(\d+)/);
    if (!match) return columnName;

    const processMap: Record<number, string> = {
        1: "드라이브유닛조립",
        2: "코어펌프조립",
        3: "레그조립",
        4: "샤시개조",
        5: "메인조립",
        6: "샤시탑재",
        7: "붐탑재",
        8: "시험",
        9: "도장",
        10: "액세서리",
        11: "완성검사",
        12: "확인검사",
        13: "비가동",
        14: "붐조립",
    };

    return processMap[parseInt(match[1])] || columnName;
};

// SVG 아이콘 컴포넌트
const SearchIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="11" cy="11" r="8"></circle>
        <path d="m21 21-4.35-4.35"></path>
    </svg>
);

const DownloadIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
        <polyline points="7 10 12 15 17 10"></polyline>
        <line x1="12" y1="15" x2="12" y2="3"></line>
    </svg>
);

const LoaderIcon = () => (
    <svg className="spinner" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
    </svg>
);

const AlertIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="10"></circle>
        <line x1="12" y1="8" x2="12" y2="12"></line>
        <line x1="12" y1="16" x2="12.01" y2="16"></line>
    </svg>
);

const RefreshIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2"></path>
    </svg>
);

export default function ProcessCompletionPage() {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [columns, setColumns] = useState<ProcessColumn[]>([]);
    const [data, setData] = useState<ProductionPlan[]>([]);

    const [searchParams, setSearchParams] = useState({
        factUnit: "2",
        modelSeq: "",
        serialNo: "",
        specSeq: "",
        workingEndDate: "202601",
    });

    const monthValue = useMemo(() => {
        const y = searchParams.workingEndDate?.slice(0, 4) || "";
        const m = searchParams.workingEndDate?.slice(4, 6) || "";
        if (!y || !m) return "";
        return `${y}-${m}`;
    }, [searchParams.workingEndDate]);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);
        setError(null);

        try {
            const payload = {
                factUnit: searchParams.factUnit ? parseInt(searchParams.factUnit, 10) : 0,
                modelSeq: searchParams.modelSeq ? parseInt(searchParams.modelSeq, 10) : 0,
                serialNo: searchParams.serialNo || "",
                specSeq: searchParams.specSeq ? parseInt(searchParams.specSeq, 10) : 0,
                workingEndDate: searchParams.workingEndDate || "",
            };

            const response = await fetch("/api/process-completion", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            let result: ApiResult;
            try {
                result = await response.json();
            } catch (parseError) {
                throw new Error("서버 응답 형식이 올바르지 않습니다.");
            }

            if (!response.ok) {
                const msg = (result as ApiFail)?.error || `서버 오류 (HTTP ${response.status})`;
                throw new Error(msg);
            }

            if (!result || typeof result.success !== "boolean") {
                throw new Error("서버 응답 형식이 올바르지 않습니다.");
            }

            if (!result.success) {
                throw new Error((result as ApiFail).error || "데이터 조회 실패");
            }

            const successResult = result as ApiSuccess;
            if (!Array.isArray(successResult.columns) || !Array.isArray(successResult.data)) {
                throw new Error("올바른 형식의 데이터를 받지 못했습니다.");
            }

            setColumns(successResult.columns);
            setData(successResult.data);
            setError(null);
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : "알 수 없는 오류";
            setError(errorMessage);
            console.error("Fetch error:", err);
            setColumns([]);
            setData([]);
        } finally {
            setLoading(false);
        }
    };

    const handleSearch = () => fetchData();

    const formatDate = (dateStr: string) => {
        if (!dateStr) return "";
        const s = String(dateStr).trim();
        if (s.length !== 8) return s;
        return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
    };

    const csvEscape = (v: any) => {
        const s = String(v ?? "");
        return `"${s.replace(/"/g, '""')}"`;
    };

    const handleExcelDownload = () => {
        if (data.length === 0) return;

        const headers = ["기종", "호기", "생산계획번호", "총공수", ...columns.map((c) => getProcessDisplayName(c.name, ""))];
        const rows = data.map((plan) => [
            plan.modelName,
            plan.serialNo,
            plan.prodPlanNo,
            plan.totalWorkTime,
            ...plan.processes.map((p) => `${p.status} / ${formatDate(p.date)}\n${p.process}`),
        ]);

        const csvContent = [
            headers.map(csvEscape).join(","),
            ...rows.map((r) => r.map(csvEscape).join(",")),
        ].join("\n");

        const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);

        link.href = url;
        link.download = `공정완료현황_${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    return (
        <div className="container">
            {/* 헤더 */}
            <header className="header">
                <div className="headerContent">
                    <div className="headerLeft">
                        <div>
                            <h1 className="title">공정 완료 현황 조회</h1>
                            <p className="subtitle">Process Completion Status</p>
                        </div>
                        <div className="buttonGroup">
                            <button
                                onClick={handleSearch}
                                disabled={loading}
                                className={`btn btnPrimary`}
                            >
                                {loading ? <LoaderIcon /> : <SearchIcon />}
                                <span>{loading ? "조회중..." : "조회"}</span>
                            </button>

                            <button
                                onClick={handleExcelDownload}
                                disabled={data.length === 0}
                                className={`btn btnSuccess`}
                            >
                                <DownloadIcon />
                                <span>Excel 다운로드</span>
                            </button>
                        </div>
                    </div>
                    <div className="badge">KSYSTEM</div>
                </div>
            </header>

            {/* 검색 조건 */}
            <div className="searchSection">
                <div className="searchContent">

                    {/*<div className="formGrid">
                        <div className="formGroup">
                            <label className="label">생산사업장</label>
                            <select
                                value={searchParams.factUnit}
                                onChange={(e) => setSearchParams((prev) => ({ ...prev, factUnit: e.target.value }))}
                                className="input"
                            >
                                <option value="0">전체</option>
                                <option value="2">사업장2</option>
                            </select>
                        </div>

                        <div className="formGroup">
                            <label className="label">기종</label>
                            <input
                                type="text"
                                value={searchParams.modelSeq}
                                onChange={(e) => setSearchParams((prev) => ({ ...prev, modelSeq: e.target.value }))}
                                placeholder="기종코드 입력"
                                className="input"
                            />
                        </div>

                        <div className="formGroup">
                            <label className="label">호기</label>
                            <input
                                type="text"
                                value={searchParams.serialNo}
                                onChange={(e) => setSearchParams((prev) => ({ ...prev, serialNo: e.target.value }))}
                                placeholder="호기 입력"
                                className="input"
                            />
                        </div>

                        <div className="formGroup formGroupWide">
                            <label className="label">작업완료월</label>
                            <input
                                type="month"
                                value={monthValue}
                                onChange={(e) => {
                                    const v = e.target.value;
                                    if (!v) {
                                        setSearchParams((prev) => ({ ...prev, workingEndDate: "" }));
                                        return;
                                    }
                                    const [year, month] = v.split("-");
                                    setSearchParams((prev) => ({ ...prev, workingEndDate: `${year}${month}` }));
                                }}
                                className="input"
                            />
                        </div>
                    </div>*/}
                </div>
            </div>

            {/* 에러 메시지 */}
            {error && (
                <div className="errorContainer">
                    <div className="errorBox">
                        <div className="errorContent">
                            <AlertIcon />
                            <div>
                                <p className="errorTitle">오류가 발생했습니다</p>
                                <p className="errorMessage">{error}</p>
                            </div>
                        </div>
                        <button
                            onClick={fetchData}
                            disabled={loading}
                            className="retryBtn"
                        >
                            <RefreshIcon />
                            재시도
                        </button>
                    </div>
                </div>
            )}

            {/* 테이블 영역 */}
            <div className="tableContainer">
                {loading ? (
                    <div className="loadingBox">
                        <LoaderIcon />
                        <p className="loadingText">데이터를 불러오는 중...</p>
                    </div>
                ) : (
                    <div className="tableWrapper">
                        <div className="tableScroll">
                            <table className="table">
                                <thead>
                                <tr className="headerRow">
                                    <th className="th stickyCol1">기종</th>
                                    <th className="th stickyCol2">호기</th>
                                    <th className="th stickyCol3">생산완료여부 및 옵션정보</th>
                                    <th className="th stickyCol4">총공수</th>
                                    {columns.map((col, idx) => {
                                        const firstProcessName = data[0]?.processes[idx]?.process || "";
                                        const displayName = getProcessDisplayName(col.name, firstProcessName);

                                        // 비가동 컬럼 제외
                                        if (displayName === "비가동") return null;

                                        return (
                                            <th key={col.id} className="th">
                                                <span>{displayName}</span>
                                            </th>
                                        );
                                    })}
                                </tr>
                                </thead>

                                <tbody>
                                {data.length === 0 ? (
                                    <tr>
                                        <td colSpan={4 + columns.length} className="noData">
                                            <div className="noDataContent">
                                                <AlertIcon />
                                                <div>
                                                    <p className="noDataTitle">조회된 데이터가 없습니다</p>
                                                    <p className="noDataText">검색 조건을 변경하여 다시 시도해주세요</p>
                                                </div>
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    data.map((plan, rowIdx) => (
                                        <tr key={plan.rowIdx ?? rowIdx} className={rowIdx % 2 === 0 ? "rowEven" : "rowOdd"}>
                                            <td className="td stickyCol1">
                                                <span className="badgeBlue">{plan.modelName}</span>
                                            </td>
                                            <td className="td stickyCol2">
                                                <span className="badgeGray">{plan.serialNo}</span>
                                            </td>
                                            <td className="td stickyCol3 mono">
                                                {plan.prodPlanNo}
                                            </td>
                                            <td className="td stickyCol4">
                                                <span className="badgeTotal">{plan.totalWorkTime}</span>
                                            </td>

                                            {plan.processes.map((process) => {
                                                const isCompleted = process.status === "완료";
                                                const processDisplayName = process.process ? process.process.replace(/^BP_/, "") : "";

                                                // 비가동 컬럼 제외
                                                if (processDisplayName === "비가동") return null;

                                                return (
                                                    <td
                                                        key={process.colId}
                                                        className={`td ${isCompleted ? "processCompleted" : "processIncomplete"}`}
                                                    >
                                                        {process.process ? (
                                                            <div className="processCell">
                                                                <div className={isCompleted ? "dateCompleted" : "dateIncomplete"}>
                                                                    {formatDate(process.date)}
                                                                </div>
                                                            </div>
                                                        ) : null}
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))
                                )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* 하단 정보 */}
            <div className="footer">
                <div className="footerContent">
                    <div className="footerLeft">
                        총 <span className="count">{data.length}</span>건
                    </div>
                    <div className="footerRight">
                        마지막 업데이트: {new Date().toLocaleString("ko-KR")}
                    </div>
                </div>
            </div>

            <style jsx>{`
                /* 컨테이너 */
                .container {
                    display: flex;
                    flex-direction: column;
                    min-height: 100vh;
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    width: 100%;
                    margin: 0;
                    padding: 0;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans KR', sans-serif;
                }

                /* 헤더 */
                .header {
                    background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%);
                    border-bottom: none;
                    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
                    position: relative;
                }

                .header::after {
                    content: '';
                    position: absolute;
                    bottom: 0;
                    left: 0;
                    right: 0;
                    height: 4px;
                    background: linear-gradient(90deg, #fbbf24, #f59e0b, #fbbf24);
                }

                .headerContent {
                    width: 100%;
                    margin: 0;
                    padding: 1.75rem 2rem;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                }

                .headerLeft {
                    display: flex;
                    align-items: center;
                    gap: 2rem;
                    flex-wrap: wrap;
                }

                .title {
                    font-size: 2rem;
                    font-weight: 900;
                    color: #ffffff;
                    margin: 0;
                    text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.3);
                    letter-spacing: -0.5px;
                }

                .subtitle {
                    font-size: 1rem;
                    color: #dbeafe;
                    margin: 0.5rem 0 0 0;
                    font-weight: 500;
                    letter-spacing: 0.5px;
                }

                .badge {
                    font-size: 1rem;
                    background: linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%);
                    color: #1e3a8a;
                    padding: 0.75rem 1.5rem;
                    border-radius: 2rem;
                    font-weight: 800;
                    box-shadow: 0 4px 15px rgba(251, 191, 36, 0.4);
                    border: 2px solid rgba(255, 255, 255, 0.3);
                }

                /* 검색 섹션 */
                .searchSection {
                    background: rgba(255, 255, 255, 0.95);
                    border-bottom: none;
                    backdrop-filter: blur(10px);
                    box-shadow: 0 4px 15px rgba(0, 0, 0, 0.1);
                    display: none;
                }

                .searchContent {
                    width: 100%;
                    margin: 0;
                    padding: 0;
                }

                .buttonGroup {
                    display: flex;
                    align-items: center;
                    gap: 1rem;
                }

                .btn {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    padding: 0.875rem 1.75rem;
                    border: none;
                    border-radius: 0.75rem;
                    font-weight: 700;
                    font-size: 1rem;
                    cursor: pointer;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                    box-shadow: 0 4px 15px rgba(0, 0, 0, 0.15);
                    position: relative;
                    overflow: hidden;
                }

                .btn::before {
                    content: '';
                    position: absolute;
                    top: 50%;
                    left: 50%;
                    width: 0;
                    height: 0;
                    border-radius: 50%;
                    background: rgba(255, 255, 255, 0.3);
                    transform: translate(-50%, -50%);
                    transition: width 0.6s, height 0.6s;
                }

                .btn:hover::before {
                    width: 300px;
                    height: 300px;
                }

                .btn:disabled {
                    opacity: 0.6;
                    cursor: not-allowed;
                    transform: none;
                }

                .btnPrimary {
                    background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
                    color: white;
                }

                .btnPrimary:hover:not(:disabled) {
                    transform: translateY(-2px);
                    box-shadow: 0 6px 20px rgba(37, 99, 235, 0.4);
                }

                .btnPrimary:active:not(:disabled) {
                    transform: translateY(0);
                }

                .btnSuccess {
                    background: linear-gradient(135deg, #10b981 0%, #059669 100%);
                    color: white;
                }

                .btnSuccess:hover:not(:disabled) {
                    transform: translateY(-2px);
                    box-shadow: 0 6px 20px rgba(16, 185, 129, 0.4);
                }

                .btnSuccess:active:not(:disabled) {
                    transform: translateY(0);
                }

                .formGrid {
                    display: grid;
                    grid-template-columns: repeat(1, 1fr);
                    gap: 1rem;
                }

                @media (min-width: 768px) {
                    .formGrid {
                        grid-template-columns: repeat(2, 1fr);
                    }
                }

                @media (min-width: 1024px) {
                    .formGrid {
                        grid-template-columns: repeat(5, 1fr);
                    }

                    .formGroupWide {
                        grid-column: span 2;
                    }
                }

                .formGroup {
                    display: flex;
                    flex-direction: column;
                }

                .label {
                    display: block;
                    font-size: 1rem;
                    font-weight: 700;
                    color: #1f2937;
                    margin-bottom: 0.5rem;
                    letter-spacing: 0.25px;
                }

                .input {
                    width: 100%;
                    padding: 0.875rem 1rem;
                    border: 2px solid #d1d5db;
                    border-radius: 0.75rem;
                    font-size: 1rem;
                    font-weight: 600;
                    transition: all 0.3s;
                    background-color: white;
                    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
                }

                .input:focus {
                    outline: none;
                    border-color: #3b82f6;
                    box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.2);
                    transform: translateY(-2px);
                }

                /* 에러 */
                .errorContainer {
                    width: 100%;
                    margin: 1.5rem 0 0;
                    padding: 0 2rem;
                }

                .errorBox {
                    background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);
                    border-left: 6px solid #ef4444;
                    border-radius: 1rem;
                    padding: 1.5rem;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    box-shadow: 0 8px 25px rgba(239, 68, 68, 0.3);
                    border: 2px solid rgba(239, 68, 68, 0.3);
                }

                .errorContent {
                    display: flex;
                    align-items: center;
                    flex: 1;
                    gap: 1rem;
                }

                .errorContent :global(svg) {
                    color: #dc2626;
                    flex-shrink: 0;
                    width: 32px;
                    height: 32px;
                }

                .errorTitle {
                    color: #991b1b;
                    font-weight: 800;
                    font-size: 1.125rem;
                    margin: 0;
                }

                .errorMessage {
                    color: #dc2626;
                    font-size: 1rem;
                    font-weight: 600;
                    margin: 0.375rem 0 0 0;
                }

                .retryBtn {
                    display: flex;
                    align-items: center;
                    gap: 0.625rem;
                    margin-left: 1rem;
                    padding: 0.875rem 1.5rem;
                    background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
                    color: white;
                    border: none;
                    border-radius: 0.75rem;
                    font-weight: 800;
                    font-size: 1rem;
                    cursor: pointer;
                    transition: all 0.3s;
                    box-shadow: 0 4px 15px rgba(239, 68, 68, 0.3);
                }

                .retryBtn:hover:not(:disabled) {
                    transform: translateY(-2px);
                    box-shadow: 0 6px 20px rgba(239, 68, 68, 0.4);
                }

                .retryBtn:disabled {
                    opacity: 0.6;
                    cursor: not-allowed;
                }

                /* 테이블 컨테이너 */
                .tableContainer {
                    flex: 1;
                    width: 100%;
                    margin: 0;
                    padding: 2rem;
                }

                .loadingBox {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    height: 24rem;
                    background: rgba(255, 255, 255, 0.95);
                    border-radius: 1.5rem;
                    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
                    backdrop-filter: blur(10px);
                }

                .loadingBox :global(svg) {
                    color: #3b82f6;
                    width: 64px;
                    height: 64px;
                    margin-bottom: 1.5rem;
                    filter: drop-shadow(0 4px 8px rgba(59, 130, 246, 0.3));
                }

                .loadingText {
                    color: #1f2937;
                    font-weight: 700;
                    font-size: 1.25rem;
                    margin: 0;
                }

                .tableWrapper {
                    background: rgba(255, 255, 255, 0.95);
                    border-radius: 1.5rem;
                    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
                    overflow: hidden;
                    backdrop-filter: blur(10px);
                    border: 1px solid rgba(255, 255, 255, 0.5);
                }

                .tableScroll {
                    overflow-x: auto;
                    width: 100%;
                    position: relative;
                }

                .table {
                    width: 100%;
                    border-collapse: collapse;
                }

                /* 테이블 헤더 */
                .headerRow {
                    background: linear-gradient(135deg, #1e293b 0%, #334155 100%);
                    color: white;
                    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.2);
                }

                .th {
                    padding: 1.25rem 1rem;
                    text-align: center;
                    font-size: 1rem;
                    font-weight: 800;
                    letter-spacing: 0.5px;
                    border-right: 1px solid rgba(255, 255, 255, 0.15);
                    min-width: 140px;
                    width: 140px;
                    white-space: nowrap;
                    text-transform: uppercase;
                    text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.3);
                }

                .thContent {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                }

                /* Sticky 컬럼 */
                .stickyCol1 {
                    position: sticky;
                    left: 0;
                    z-index: 20;
                    background: linear-gradient(135deg, #1e293b 0%, #334155 100%);
                    min-width: 120px;
                    box-shadow: 3px 0 8px rgba(0, 0, 0, 0.15);
                }

                .stickyCol2 {
                    position: sticky;
                    left: 120px;
                    z-index: 20;
                    background: linear-gradient(135deg, #1e293b 0%, #334155 100%);
                    min-width: 100px;
                    box-shadow: 3px 0 8px rgba(0, 0, 0, 0.15);
                }

                .stickyCol3 {
                    position: sticky;
                    left: 220px;
                    z-index: 20;
                    background: linear-gradient(135deg, #1e293b 0%, #334155 100%);
                    min-width: 380px;
                    box-shadow: 3px 0 8px rgba(0, 0, 0, 0.15);
                }

                /* 헤더는 중앙 정렬 */
                .th.stickyCol3 {
                    text-align: center;
                }

                /* 데이터 셀은 왼쪽 정렬 */
                .td.stickyCol3 {
                    text-align: left;
                }

                .stickyCol4 {
                    position: sticky;
                    left: 600px;
                    z-index: 20;
                    background: linear-gradient(135deg, #1e293b 0%, #334155 100%);
                    min-width: 120px;
                    border-right: 3px solid #475569;
                    box-shadow: 3px 0 8px rgba(0, 0, 0, 0.15);
                }

                /* 테이블 바디 */
                .td {
                    padding: 1.25rem 0.5rem;
                    font-size: 1rem;
                    font-weight: 600;
                    border-right: 1px solid rgba(229, 231, 235, 0.5);
                    border-bottom: 1px solid rgba(229, 231, 235, 0.5);
                    text-align: center;
                    transition: all 0.3s ease;
                }

                .rowEven {
                    background-color: rgba(255, 255, 255, 0.8);
                }

                .rowOdd {
                    background-color: rgba(249, 250, 251, 0.8);
                }

                .rowEven:hover,
                .rowOdd:hover {
                    background: #eff6ff;
                    box-shadow: 0 2px 8px rgba(59, 130, 246, 0.1);
                }

                .rowEven :global(.stickyCol1),
                .rowEven :global(.stickyCol2),
                .rowEven :global(.stickyCol3),
                .rowEven :global(.stickyCol4) {
                    background-color: rgba(255, 255, 255, 0.95);
                }

                .rowOdd :global(.stickyCol1),
                .rowOdd :global(.stickyCol2),
                .rowOdd :global(.stickyCol3),
                .rowOdd :global(.stickyCol4) {
                    background-color: rgba(249, 250, 251, 0.95);
                }

                .rowEven:hover :global(.stickyCol1),
                .rowEven:hover :global(.stickyCol2),
                .rowEven:hover :global(.stickyCol3),
                .rowEven:hover :global(.stickyCol4),
                .rowOdd:hover :global(.stickyCol1),
                .rowOdd:hover :global(.stickyCol2),
                .rowOdd:hover :global(.stickyCol3),
                .rowOdd:hover :global(.stickyCol4) {
                    background: #eff6ff;
                }

                /* 배지 */
                .badgeBlue {
                    display: inline-block;
                    background: #3b82f6;
                    color: #ffffff;
                    font-weight: 700;
                    font-size: 1rem;
                    padding: 0.5rem 1rem;
                    border-radius: 0.5rem;
                    box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2);
                    border: 1px solid rgba(59, 130, 246, 0.3);
                }

                .badgeGray {
                    display: inline-block;
                    background: #64748b;
                    color: #ffffff;
                    font-weight: 700;
                    font-size: 1rem;
                    padding: 0.5rem 1rem;
                    border-radius: 0.5rem;
                    box-shadow: 0 2px 4px rgba(71, 85, 105, 0.2);
                    border: 1px solid rgba(100, 116, 139, 0.3);
                }

                .badgeTotal {
                    display: inline-block;
                    background: #f59e0b;
                    color: #ffffff;
                    font-weight: 700;
                    font-size: 1rem;
                    padding: 0.5rem 1rem;
                    border-radius: 0.5rem;
                    box-shadow: 0 2px 4px rgba(245, 158, 11, 0.2);
                    border: 1px solid rgba(245, 158, 11, 0.3);
                }

                .mono {
                    font-family: 'Courier New', Courier, monospace;
                    font-size: 0.95rem;
                    color: #1f2937;
                    font-weight: 600;
                    letter-spacing: 0.25px;
                }

                /* 공정 셀 */
                .processCell {
                    text-align: center;
                    display: flex;
                    flex-direction: column;
                    gap: 0.25rem;
                    padding: 0.75rem;
                    width: 65%;
                    margin: 0 auto;
                    border-radius: 0.5rem;
                }

                .processCompleted {
                    background: #10b981;
                    box-shadow: 0 2px 8px rgba(16, 185, 129, 0.2);
                    border: 1px solid rgba(16, 185, 129, 0.3);
                }

                .processIncomplete {
                    background: #f3f4f6;
                    border: 1px solid #d1d5db;
                }

                .dateCompleted {
                    color: #ffffff;
                    font-weight: 700;
                    font-size: 1rem;
                    letter-spacing: 0.25px;
                }

                .dateIncomplete {
                    color: #6b7280;
                    font-weight: 600;
                    font-size: 0.95rem;
                }

                /* 데이터 없음 */
                .noData {
                    text-align: center;
                    padding: 6rem 1rem;
                    color: #6b7280;
                    background: linear-gradient(135deg, #f9fafb 0%, #f3f4f6 100%);
                }

                .noDataContent {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 1.5rem;
                }

                .noDataContent :global(svg) {
                    color: #9ca3af;
                    width: 64px;
                    height: 64px;
                    filter: drop-shadow(0 4px 8px rgba(156, 163, 175, 0.3));
                }

                .noDataTitle {
                    font-size: 1.5rem;
                    font-weight: 800;
                    color: #374151;
                    margin: 0;
                    text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.1);
                }

                .noDataText {
                    font-size: 1.0625rem;
                    font-weight: 600;
                    color: #6b7280;
                    margin: 0.5rem 0 0 0;
                }

                /* 푸터 */
                .footer {
                    background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%);
                    border-top: 4px solid #fbbf24;
                    box-shadow: 0 -8px 25px rgba(0, 0, 0, 0.3);
                }

                .footerContent {
                    width: 100%;
                    margin: 0;
                    padding: 1rem 2rem;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                }

                .footerLeft {
                    font-size: 1.125rem;
                    font-weight: 700;
                    color: #dbeafe;
                }

                .count {
                    font-weight: 800;
                    color: #fbbf24;
                    font-size: 1.5rem;
                    margin: 0 0.5rem;
                    text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.2);
                    display: inline-block;
                }

                .footerRight {
                    font-size: 0.9375rem;
                    font-weight: 600;
                    color: #bfdbfe;
                }

                /* 스피너 애니메이션 */
                @keyframes spin {
                    from {
                        transform: rotate(0deg);
                    }
                    to {
                        transform: rotate(360deg);
                    }
                }

                :global(.spinner) {
                    animation: spin 1s linear infinite;
                }
            `}</style>
        </div>
    );
}
}
