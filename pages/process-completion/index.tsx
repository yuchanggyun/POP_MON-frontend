import React, { useEffect, useMemo, useState } from "react";
import styles from "./ProcessCompletion.module.css";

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
    <svg className={styles.spinner} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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

const ChevronLeftIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polyline points="15 18 9 12 15 6"></polyline>
    </svg>
);

const ChevronRightIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polyline points="9 18 15 12 9 6"></polyline>
    </svg>
);

const PlayIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polygon points="5 3 19 12 5 21 5 3"></polygon>
    </svg>
);

const PauseIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="6" y="4" width="4" height="16"></rect>
        <rect x="14" y="4" width="4" height="16"></rect>
    </svg>
);

export default function ProcessCompletionPage() {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [columns, setColumns] = useState<ProcessColumn[]>([]);
    const [data, setData] = useState<ProductionPlan[]>([]);
    const [currentPage, setCurrentPage] = useState(1);
    const [isAutoRotate, setIsAutoRotate] = useState(true);
    const itemsPerPage = 27;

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

    // 자동 순환 기능
    useEffect(() => {
        if (!isAutoRotate || totalPages <= 1) return;

        const interval = setInterval(() => {
            setCurrentPage((prev) => {
                if (prev >= totalPages) {
                    return 1; // 마지막 페이지면 첫 페이지로
                }
                return prev + 1;
            });
        }, 5000); // 5초마다 페이지 전환

        return () => clearInterval(interval);
    }, [isAutoRotate, data.length]);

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
            setCurrentPage(1);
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

        const headers = ["기종", "호기", "생산완료여부 및 옵션정보 ★완료예상일★", "총공수", ...columns.map((c) => getProcessDisplayName(c.name, ""))];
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

    // 페이지네이션 계산
    const totalPages = Math.ceil(data.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const currentData = data.slice(startIndex, endIndex);

    const handlePageChange = (page: number) => {
        setCurrentPage(page);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const toggleAutoRotate = () => {
        setIsAutoRotate(!isAutoRotate);
    };

    return (
        <div className={styles.container}>
            {/* 헤더 */}
            <header className={styles.header}>
                <div className={styles.headerContent}>
                    <div className={styles.headerLeft}>
                        <div>
                            <h1 className={styles.title}>공정 완료 현황 조회</h1>
                            <p className={styles.subtitle}>Process Completion Status</p>
                        </div>
                    </div>
                    <div className={styles.headerRight}>
                        <button
                            onClick={handleSearch}
                            disabled={loading}
                            className={`${styles.btn} ${styles.btnPrimary}`}
                        >
                            {loading ? <LoaderIcon /> : <SearchIcon />}
                            <span>{loading ? "조회중..." : "조회"}</span>
                        </button>

                        <button
                            onClick={toggleAutoRotate}
                            disabled={totalPages <= 1}
                            className={`${styles.btn} ${isAutoRotate ? styles.btnWarning : styles.btnSecondary}`}
                        >
                            {isAutoRotate ? <PauseIcon /> : <PlayIcon />}
                            <span>{isAutoRotate ? "자동순환 중지" : "자동순환 시작"}</span>
                        </button>

                        <button
                            onClick={handleExcelDownload}
                            disabled={data.length === 0}
                            className={`${styles.btn} ${styles.btnSuccess}`}
                        >
                            <DownloadIcon />
                            <span>Excel 다운로드</span>
                        </button>
                        <div className={styles.badge}>KSYSTEM</div>
                    </div>
                </div>
            </header>

            {/* 에러 메시지 */}
            {error && (
                <div className={styles.errorContainer}>
                    <div className={styles.errorBox}>
                        <div className={styles.errorContent}>
                            <AlertIcon />
                            <div>
                                <p className={styles.errorTitle}>오류가 발생했습니다</p>
                                <p className={styles.errorMessage}>{error}</p>
                            </div>
                        </div>
                        <button
                            onClick={fetchData}
                            disabled={loading}
                            className={styles.retryBtn}
                        >
                            <RefreshIcon />
                            재시도
                        </button>
                    </div>
                </div>
            )}

            {/* 테이블 영역 */}
            <div className={styles.tableContainer}>
                {loading ? (
                    <div className={styles.loadingBox}>
                        <LoaderIcon />
                        <p className={styles.loadingText}>데이터를 불러오는 중...</p>
                    </div>
                ) : (
                    <>
                        <div className={styles.tableWrapper}>
                            <div className={styles.tableScroll}>
                                <table className={styles.table}>
                                    <thead>
                                    <tr className={styles.headerRow}>
                                        <th className={`${styles.th} ${styles.stickyCol1}`}>기종</th>
                                        <th className={`${styles.th} ${styles.stickyCol2}`}>호기</th>
                                        <th className={`${styles.th} ${styles.stickyCol3}`}>생산완료여부 및 옵션정보 ★완료예상일★</th>
                                        <th className={`${styles.th} ${styles.stickyCol4}`}>총공수</th>
                                        {columns.map((col, idx) => {
                                            const firstProcessName = data[0]?.processes[idx]?.process || "";
                                            const displayName = getProcessDisplayName(col.name, firstProcessName);

                                            if (displayName === "비가동") return null;

                                            return (
                                                <th key={col.id} className={styles.th}>
                                                    <span>{displayName}</span>
                                                </th>
                                            );
                                        })}
                                    </tr>
                                    </thead>

                                    <tbody>
                                    {currentData.length === 0 ? (
                                        <tr>
                                            <td colSpan={4 + columns.length} className={styles.noData}>
                                                <div className={styles.noDataContent}>
                                                    <AlertIcon />
                                                    <div>
                                                        <p className={styles.noDataTitle}>조회된 데이터가 없습니다</p>
                                                        <p className={styles.noDataText}>검색 조건을 변경하여 다시 시도해주세요</p>
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    ) : (
                                        currentData.map((plan, rowIdx) => {
                                            // 생산완료여부 판별
                                            const isProduction = plan.prodPlanNo.startsWith("1. ");
                                            const isCompleted = plan.prodPlanNo.startsWith("2. ");

                                            return (
                                                <tr key={plan.rowIdx ?? rowIdx} className={rowIdx % 2 === 0 ? styles.rowEven : styles.rowOdd}>
                                                    <td className={`${styles.td} ${styles.stickyCol1} ${isProduction ? styles.production : ''} ${isCompleted ? styles.completed : ''}`}>
                                                        {plan.modelName}
                                                    </td>
                                                    <td className={`${styles.td} ${styles.stickyCol2} ${isProduction ? styles.production : ''} ${isCompleted ? styles.completed : ''}`}>
                                                        {plan.serialNo}
                                                    </td>
                                                    <td className={`${styles.td} ${styles.stickyCol3} ${isProduction ? styles.production : ''} ${isCompleted ? styles.completed : ''}`}>
                                                        {plan.prodPlanNo}
                                                    </td>
                                                    <td className={`${styles.td} ${styles.stickyCol4}`}>
                                                        {plan.totalWorkTime}
                                                    </td>

                                                    {plan.processes.map((process) => {
                                                        const isProcessCompleted = process.status === "완료";
                                                        const processDisplayName = process.process ? process.process.replace(/^BP_/, "") : "";

                                                        if (processDisplayName === "비가동") return null;

                                                        return (
                                                            <td
                                                                key={process.colId}
                                                                className={`${styles.td} ${isProcessCompleted ? styles.processCompleted : styles.processIncomplete}`}
                                                            >
                                                                {process.process && formatDate(process.date)}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            );
                                        })
                                    )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* 페이지네이션 */}
                        {totalPages > 1 && (
                            <div className={styles.pagination}>
                                <div className={styles.paginationInfo}>
                                    Displaying {startIndex + 1} to {Math.min(endIndex, data.length)} of {data.length}
                                </div>
                                <div className={styles.paginationControls}>
                                    <button
                                        onClick={() => handlePageChange(currentPage - 1)}
                                        disabled={currentPage === 1}
                                        className={styles.paginationBtn}
                                    >
                                        <ChevronLeftIcon />
                                    </button>
                                    <span className={styles.pageInfo}>
                                        {currentPage} / {totalPages}
                                    </span>
                                    <button
                                        onClick={() => handlePageChange(currentPage + 1)}
                                        disabled={currentPage === totalPages}
                                        className={styles.paginationBtn}
                                    >
                                        <ChevronRightIcon />
                                    </button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}