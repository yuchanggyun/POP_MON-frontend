// components/ProductionDashboard.jsx
import React, { useState, useMemo, useEffect } from 'react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, ComposedChart, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

/**
 * 생산 공정 모니터링 대시보드 컴포넌트
 *
 * @param {Object} props
 * @param {string} props.apiUrl - API 엔드포인트 (기본: '/api/live-grid')
 * @param {number} props.factUnit - FactUnit 초기값 (기본: 2)
 * @param {boolean} props.autoLoad - 자동 로드 여부 (기본: true)
 */
export default function ProductionDashboard({
                                                apiUrl = '/api/ProgressInOut',
                                                factUnit = 2,
                                                autoLoad = true
                                            }) {

    // ─────────────────────────────────────────────────────────────
    // State 관리
    // ─────────────────────────────────────────────────────────────
    const [data, setData] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [selectedView, setSelectedView] = useState('overview');
    const [selectedProduct, setSelectedProduct] = useState('all');
    const [selectedProcType, setSelectedProcType] = useState('all');
    const [currentFactUnit, setCurrentFactUnit] = useState(factUnit);

    // ─────────────────────────────────────────────────────────────
    // API 호출 함수
    // ─────────────────────────────────────────────────────────────
    const fetchData = async (unit = currentFactUnit) => {
        setIsLoading(true);
        setError('');

        try {
            const url = `${apiUrl}?factUnit=${unit}`;
            console.log(`[Dashboard] Fetching data from: ${url}`);

            const response = await fetch(url);

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            const result = await response.json();

            if (!result.success || !result.data) {
                throw new Error('Invalid API response format');
            }

            console.log(`[Dashboard] Data loaded: ${result.rowCount} rows`);
            setData(result.data);
            setIsLoading(false);
        } catch (err) {
            console.error('[Dashboard] Error:', err);
            setError(`데이터 로드 실패: ${err.message}`);
            setIsLoading(false);
        }
    };

    // ─────────────────────────────────────────────────────────────
    // 자동 로드
    // ─────────────────────────────────────────────────────────────
    useEffect(() => {
        if (autoLoad) {
            fetchData();
        }
    }, []);

    // ─────────────────────────────────────────────────────────────
    // 데이터 분석 - 제품별
    // ─────────────────────────────────────────────────────────────
    const productStats = useMemo(() => {
        const stats = {};
        data.forEach(row => {
            const key = `${row.ItemSName}_${row.SerialNo}`;
            if (!stats[key]) {
                stats[key] = {
                    product: row.ItemSName,
                    serial: row.SerialNo,
                    processCount: 0,
                    totalHours: 0,
                    totalWorkingDays: 0,
                    processes: new Set(),
                    processTypes: new Set(),
                    minProcTypeInDt: null,
                    maxProcTypeOutDt: null
                };
            }
            stats[key].processCount++;
            stats[key].totalHours += parseFloat(row.ProcInputHours || '0');
            stats[key].totalWorkingDays += parseFloat(row.ProcTypeDays_WD || '0');
            stats[key].processes.add(row.ProcName);
            stats[key].processTypes.add(row.ProcTypeName);

            // 최초 시작일과 최종 완료일 추적
            if (row.ProcTypeInDt) {
                const inDt = new Date(row.ProcTypeInDt);
                if (!stats[key].minProcTypeInDt || inDt < stats[key].minProcTypeInDt) {
                    stats[key].minProcTypeInDt = inDt;
                }
            }
            if (row.ProcTypeOutDt) {
                const outDt = new Date(row.ProcTypeOutDt);
                if (!stats[key].maxProcTypeOutDt || outDt > stats[key].maxProcTypeOutDt) {
                    stats[key].maxProcTypeOutDt = outDt;
                }
            }
        });
        return Object.values(stats).map(s => ({
            ...s,
            processCount: s.processes.size,
            processTypeCount: s.processTypes.size,
            name: `${s.product} #${s.serial}`,
            avgHoursPerProcess: s.totalHours / s.processes.size,
            efficiency: s.totalWorkingDays > 0 ? (s.totalHours / (s.totalWorkingDays * 8)).toFixed(2) : '0',
            firstStartDate: s.minProcTypeInDt ? s.minProcTypeInDt.toISOString().split('T')[0] : '-',
            lastEndDate: s.maxProcTypeOutDt ? s.maxProcTypeOutDt.toISOString().split('T')[0] : '-',
            leadTime: s.minProcTypeInDt && s.maxProcTypeOutDt
                ? Math.ceil((s.maxProcTypeOutDt - s.minProcTypeInDt) / (1000 * 60 * 60 * 24))
                : 0
        }));
    }, [data]);

    // ─────────────────────────────────────────────────────────────
    // 데이터 분석 - 공정별
    // ─────────────────────────────────────────────────────────────
    const processStats = useMemo(() => {
        const stats = {};
        data.forEach(row => {
            const key = row.ProcTypeName;
            if (!stats[key]) {
                stats[key] = {
                    name: key,
                    count: 0,
                    totalHours: 0,
                    totalWorkingDays: 0,
                    avgHours: 0,
                    avgWorkingDays: 0,
                    products: new Set()
                };
            }
            stats[key].count++;
            stats[key].totalHours += parseFloat(row.ProcTypeInputHours || '0');
            stats[key].totalWorkingDays += parseFloat(row.ProcTypeDays_WD || '0');
            stats[key].products.add(`${row.ItemSName}_${row.SerialNo}`);
        });
        return Object.values(stats).map(s => ({
            ...s,
            avgHours: s.totalHours / s.products.size,
            avgWorkingDays: s.totalWorkingDays / s.products.size,
            productCount: s.products.size,
            efficiency: s.totalWorkingDays > 0 ? (s.totalHours / (s.totalWorkingDays * 8)).toFixed(2) : '0'
        })).sort((a, b) => b.totalWorkingDays - a.totalWorkingDays);
    }, [data]);

    // ─────────────────────────────────────────────────────────────
    // 데이터 분석 - 제품 타입별
    // ─────────────────────────────────────────────────────────────
    const productTypes = useMemo(() => {
        const types = {};
        data.forEach(row => {
            types[row.ItemSName] = (types[row.ItemSName] || 0) + 1;
        });
        return Object.entries(types).map(([name, value]) => ({ name, value }));
    }, [data]);

    // ─────────────────────────────────────────────────────────────
    // 데이터 분석 - 일일 추이
    // ─────────────────────────────────────────────────────────────
    const dailyProgress = useMemo(() => {
        const daily = {};
        data.forEach(row => {
            if (row.ProcInDt) {
                const date = row.ProcInDt.split(' ')[0];
                if (!daily[date]) {
                    daily[date] = { date, workCount: 0, hours: 0 };
                }
                daily[date].workCount++;
                daily[date].hours += parseFloat(row.ProcInputHours || '0');
            }
        });
        return Object.values(daily).sort((a, b) => a.date.localeCompare(b.date)).slice(-30);
    }, [data]);

    // ─────────────────────────────────────────────────────────────
    // 데이터 분석 - 효율성
    // ─────────────────────────────────────────────────────────────
    const processEfficiency = useMemo(() => {
        const efficiency = {};
        data.forEach(row => {
            const key = row.ProcTypeName;
            if (!efficiency[key]) {
                efficiency[key] = {
                    name: key,
                    totalInputHours: 0,
                    totalWorkingDays: 0,
                    count: 0,
                    products: new Set()
                };
            }
            efficiency[key].totalInputHours += parseFloat(row.ProcTypeInputHours || '0');
            efficiency[key].totalWorkingDays += parseFloat(row.ProcTypeDays_WD || '0');
            efficiency[key].count++;
            efficiency[key].products.add(`${row.ItemSName}_${row.SerialNo}`);
        });

        return Object.values(efficiency).map(e => ({
            ...e,
            productCount: e.products.size,
            avgInputHours: e.totalInputHours / e.productCount,
            avgWorkingDays: e.totalWorkingDays / e.productCount,
            efficiency: e.totalWorkingDays > 0
                ? (e.totalInputHours / (e.totalWorkingDays * 8)).toFixed(2)
                : '0',
            waitingDays: (e.totalWorkingDays - e.totalInputHours / 8).toFixed(1)
        })).sort((a, b) => b.totalWorkingDays - a.totalWorkingDays);
    }, [data]);

    // ─────────────────────────────────────────────────────────────
    // 데이터 분석 - 병목 공정
    // ─────────────────────────────────────────────────────────────
    const bottleneckProcesses = useMemo(() => {
        const bottlenecks = {};
        data.forEach(row => {
            const wd = parseFloat(row.ProcTypeDays_WD || '0');
            if (wd > 0.1) {
                const key = row.ProcTypeName;
                if (!bottlenecks[key]) {
                    bottlenecks[key] = {
                        name: key,
                        maxWorkingDays: 0,
                        avgWorkingDays: 0,
                        cases: [],
                        totalWD: 0,
                        count: 0
                    };
                }
                bottlenecks[key].maxWorkingDays = Math.max(bottlenecks[key].maxWorkingDays, wd);
                bottlenecks[key].totalWD += wd;
                bottlenecks[key].count++;
                bottlenecks[key].cases.push({
                    product: `${row.ItemSName} #${row.SerialNo}`,
                    workingDays: wd,
                    inputHours: parseFloat(row.ProcTypeInputHours || '0')
                });
            }
        });

        return Object.values(bottlenecks).map(b => ({
            ...b,
            avgWorkingDays: (b.totalWD / b.count).toFixed(1),
            topCases: b.cases.sort((a, b) => b.workingDays - a.workingDays).slice(0, 3)
        })).sort((a, b) => b.maxWorkingDays - a.maxWorkingDays);
    }, [data]);

    // ─────────────────────────────────────────────────────────────
    // 차트 색상
    // ─────────────────────────────────────────────────────────────
    const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'];

    // ─────────────────────────────────────────────────────────────
    // 렌더링
    // ─────────────────────────────────────────────────────────────
    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-6">
            <div className="max-w-7xl mx-auto">

                {/* 헤더 */}
                <div className="bg-white rounded-xl p-6 shadow-lg mb-6">
                    <div className="flex justify-between items-center">
                        <div>
                            <h1 className="text-3xl font-bold text-slate-800 mb-2">생산 공정 모니터링 대시보드</h1>
                            <p className="text-slate-600">실시간 생산 데이터 분석 및 효율성 모니터링</p>
                        </div>
                        <div className="flex gap-3 items-center">
                            {/* FactUnit 선택 */}
                            <select
                                value={currentFactUnit}
                                onChange={(e) => setCurrentFactUnit(Number(e.target.value))}
                                className="px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                            >
                                <option value={1}>FactUnit: 1</option>
                                <option value={2}>FactUnit: 2</option>
                                <option value={3}>FactUnit: 3</option>
                            </select>

                            {/* 새로고침 버튼 */}
                            <button
                                onClick={() => fetchData(currentFactUnit)}
                                disabled={isLoading}
                                className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-slate-300 transition-colors shadow-lg flex items-center gap-2"
                            >
                                {isLoading ? (
                                    <>
                                        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                                        <span>로딩 중...</span>
                                    </>
                                ) : (
                                    <>
                                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                        </svg>
                                        <span>새로고침</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* 데이터 정보 */}
                    {data.length > 0 && (
                        <div className="mt-4 flex gap-4 text-sm text-slate-600">
                            <span>📊 총 {data.length.toLocaleString()}건</span>
                            <span>🏭 제품 {productStats.length}개</span>
                            <span>⚙️ 공정 {processStats.length}종류</span>
                            <span>🔄 FactUnit: {currentFactUnit}</span>
                        </div>
                    )}

                    {/* 에러 메시지 */}
                    {error && (
                        <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
                            <strong>⚠️ 오류:</strong> {error}
                        </div>
                    )}
                </div>

                {/* 데이터가 있을 때만 표시 */}
                {data.length > 0 && (
                    <>
                        {/* 뷰 선택 탭 */}
                        <div className="flex gap-2 mb-6 flex-wrap">
                            {[
                                { id: 'overview', label: '전체 현황' },
                                { id: 'products', label: '제품별 분석' },
                                { id: 'processes', label: '공정별 분석' },
                                { id: 'efficiency', label: '효율성 분석' },
                                { id: 'bottleneck', label: '병목 분석' },
                                { id: 'timeline', label: '작업 추이' }
                            ].map(view => (
                                <button
                                    key={view.id}
                                    onClick={() => setSelectedView(view.id)}
                                    className={`px-6 py-3 rounded-lg font-semibold transition-all ${
                                        selectedView === view.id
                                            ? 'bg-blue-600 text-white shadow-lg scale-105'
                                            : 'bg-white text-slate-700 hover:bg-slate-50 shadow'
                                    }`}
                                >
                                    {view.label}
                                </button>
                            ))}
                        </div>

                        {/* 전체 현황 뷰 */}
                        {selectedView === 'overview' && (
                            <div className="space-y-6">
                                {/* KPI 카드 */}
                                <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                                    <div className="bg-white rounded-xl p-6 shadow-lg border-l-4 border-blue-500">
                                        <div className="text-sm text-slate-600 mb-1">총 작업 건수</div>
                                        <div className="text-3xl font-bold text-slate-800">{data.length.toLocaleString()}</div>
                                    </div>
                                    <div className="bg-white rounded-xl p-6 shadow-lg border-l-4 border-green-500">
                                        <div className="text-sm text-slate-600 mb-1">제품 수</div>
                                        <div className="text-3xl font-bold text-slate-800">{productStats.length}</div>
                                    </div>
                                    <div className="bg-white rounded-xl p-6 shadow-lg border-l-4 border-purple-500">
                                        <div className="text-sm text-slate-600 mb-1">평균 리드타임</div>
                                        <div className="text-3xl font-bold text-slate-800">
                                            {productStats.length > 0
                                                ? (productStats.reduce((sum, p) => sum + p.leadTime, 0) / productStats.filter(p => p.leadTime > 0).length || 0).toFixed(1)
                                                : 0}일
                                        </div>
                                    </div>
                                    <div className="bg-white rounded-xl p-6 shadow-lg border-l-4 border-orange-500">
                                        <div className="text-sm text-slate-600 mb-1">평균 워킹데이</div>
                                        <div className="text-3xl font-bold text-slate-800">
                                            {(data.reduce((sum, d) => sum + parseFloat(d.ProcTypeDays_WD || '0'), 0) / data.length).toFixed(1)}일
                                        </div>
                                    </div>
                                    <div className="bg-white rounded-xl p-6 shadow-lg border-l-4 border-pink-500">
                                        <div className="text-sm text-slate-600 mb-1">평균 투입시간</div>
                                        <div className="text-3xl font-bold text-slate-800">
                                            {(data.reduce((sum, d) => sum + parseFloat(d.ProcInputHours || '0'), 0) / data.length).toFixed(1)}h
                                        </div>
                                    </div>
                                </div>

                                {/* 차트 */}
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                    <div className="bg-white rounded-xl p-6 shadow-lg">
                                        <h3 className="text-lg font-bold text-slate-800 mb-4">제품 타입별 분포</h3>
                                        <ResponsiveContainer width="100%" height={300}>
                                            <PieChart>
                                                <Pie data={productTypes} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                                                    {productTypes.map((_, index) => (
                                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                    ))}
                                                </Pie>
                                                <Tooltip />
                                                <Legend />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    </div>

                                    <div className="bg-white rounded-xl p-6 shadow-lg">
                                        <h3 className="text-lg font-bold text-slate-800 mb-4">공정별 워킹데이 (상위 10)</h3>
                                        <ResponsiveContainer width="100%" height={300}>
                                            <BarChart data={processStats.slice(0, 10)}>
                                                <CartesianGrid strokeDasharray="3 3" />
                                                <XAxis dataKey="name" angle={-45} textAnchor="end" height={100} fontSize={12} />
                                                <YAxis />
                                                <Tooltip />
                                                <Legend />
                                                <Bar dataKey="totalWorkingDays" name="워킹데이(일)" fill="#3b82f6" radius={[8, 8, 0, 0]} />
                                                <Bar dataKey="totalHours" name="투입시간(h)" fill="#10b981" radius={[8, 8, 0, 0]} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </div>
                                </div>
                            </div>
                        )}


                        {/* 제품별 분석 뷰 */}
                        {selectedView === 'products' && (
                            <div className="space-y-6">
                                <div className="bg-white rounded-xl p-6 shadow-lg">
                                    <h3 className="text-lg font-bold text-slate-800 mb-4">제품별 작업시간 및 워킹데이</h3>
                                    <ResponsiveContainer width="100%" height={400}>
                                        <ComposedChart data={productStats.slice(0, 20)}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis dataKey="name" angle={-45} textAnchor="end" height={120} fontSize={11} />
                                            <YAxis yAxisId="left" />
                                            <YAxis yAxisId="right" orientation="right" />
                                            <Tooltip />
                                            <Legend />
                                            <Bar yAxisId="left" dataKey="totalHours" name="투입시간(h)" fill="#3b82f6" radius={[8, 8, 0, 0]} />
                                            <Bar yAxisId="left" dataKey="totalWorkingDays" name="워킹데이" fill="#10b981" radius={[8, 8, 0, 0]} />
                                            <Line yAxisId="right" type="monotone" dataKey="efficiency" name="효율성" stroke="#ef4444" strokeWidth={2} />
                                        </ComposedChart>
                                    </ResponsiveContainer>
                                </div>

                                <div className="bg-white rounded-xl p-6 shadow-lg">
                                    <h3 className="text-lg font-bold text-slate-800 mb-4">제품별 리드타임 분석 (상위 20)</h3>
                                    <div className="mb-3 text-sm text-slate-600">
                                        리드타임 = 최종 완료일 - 최초 시작일 (달력상 경과일수)
                                    </div>
                                    <ResponsiveContainer width="100%" height={400}>
                                        <BarChart data={[...productStats].sort((a, b) => b.leadTime - a.leadTime).slice(0, 20)}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis dataKey="name" angle={-45} textAnchor="end" height={120} fontSize={11} />
                                            <YAxis label={{ value: '리드타임 (일)', angle: -90, position: 'insideLeft' }} />
                                            <Tooltip />
                                            <Legend />
                                            <Bar dataKey="leadTime" name="리드타임(일)" fill="#8b5cf6" radius={[8, 8, 0, 0]}>
                                                {[...productStats].sort((a, b) => b.leadTime - a.leadTime).slice(0, 20).map((entry, index) => (
                                                    <Cell key={`cell-${index}`} fill={
                                                        entry.leadTime > 30 ? '#ef4444' :
                                                            entry.leadTime > 14 ? '#f59e0b' : '#10b981'
                                                    } />
                                                ))}
                                            </Bar>
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>

                                <div className="bg-white rounded-xl p-6 shadow-lg">
                                    <div className="flex justify-between items-center mb-4">
                                        <h3 className="text-lg font-bold text-slate-800">제품 상세 정보</h3>
                                        <span className="text-sm text-slate-600">총 {productStats.length}개 제품</span>
                                    </div>
                                    <div className="max-h-[600px] overflow-y-auto overflow-x-auto">
                                        <table className="w-full">
                                            <thead className="sticky top-0 bg-white z-10">
                                            <tr className="border-b-2 border-slate-200">
                                                <th className="text-left py-3 px-4 font-semibold text-slate-700 bg-white">제품명</th>
                                                <th className="text-left py-3 px-4 font-semibold text-slate-700 bg-white">시리얼</th>
                                                <th className="text-left py-3 px-4 font-semibold text-slate-700 bg-white">최초 시작일</th>
                                                <th className="text-left py-3 px-4 font-semibold text-slate-700 bg-white">최종 완료일</th>
                                                <th className="text-right py-3 px-4 font-semibold text-slate-700 bg-white">리드타임</th>
                                                <th className="text-right py-3 px-4 font-semibold text-slate-700 bg-white">공정 수</th>
                                                <th className="text-right py-3 px-4 font-semibold text-slate-700 bg-white">투입시간</th>
                                                <th className="text-right py-3 px-4 font-semibold text-slate-700 bg-white">워킹데이</th>
                                                <th className="text-right py-3 px-4 font-semibold text-slate-700 bg-white">효율성</th>
                                            </tr>
                                            </thead>
                                            <tbody>
                                            {productStats.map((prod, idx) => (
                                                <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50">
                                                    <td className="py-3 px-4">{prod.product}</td>
                                                    <td className="py-3 px-4">{prod.serial}</td>
                                                    <td className="py-3 px-4 text-sm text-slate-600">{prod.firstStartDate}</td>
                                                    <td className="py-3 px-4 text-sm text-slate-600">{prod.lastEndDate}</td>
                                                    <td className="text-right py-3 px-4">
                              <span className={`font-semibold ${
                                  prod.leadTime > 30 ? 'text-red-600' :
                                      prod.leadTime > 14 ? 'text-orange-600' :
                                          prod.leadTime > 0 ? 'text-green-600' : 'text-slate-400'
                              }`}>
                                {prod.leadTime > 0 ? `${prod.leadTime}일` : '-'}
                              </span>
                                                    </td>
                                                    <td className="text-right py-3 px-4">{prod.processCount}</td>
                                                    <td className="text-right py-3 px-4">{prod.totalHours.toFixed(1)}h</td>
                                                    <td className="text-right py-3 px-4">{prod.totalWorkingDays.toFixed(1)}일</td>
                                                    <td className="text-right py-3 px-4">
                              <span className={`font-semibold ${
                                  parseFloat(prod.efficiency) > 0.8 ? 'text-green-600' :
                                      parseFloat(prod.efficiency) > 0.5 ? 'text-orange-600' : 'text-red-600'
                              }`}>
                                {prod.efficiency}
                              </span>
                                                    </td>
                                                </tr>
                                            ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* 공정별 분석 뷰 */}
                        {selectedView === 'processes' && (
                            <div className="space-y-6">
                                <div className="bg-white rounded-xl p-6 shadow-lg">
                                    <h3 className="text-lg font-bold text-slate-800 mb-4">공정 타입별 작업 현황 (워킹데이 순)</h3>
                                    <ResponsiveContainer width="100%" height={400}>
                                        <BarChart data={processStats} layout="vertical">
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis type="number" />
                                            <YAxis dataKey="name" type="category" width={200} fontSize={12} />
                                            <Tooltip />
                                            <Legend />
                                            <Bar dataKey="totalWorkingDays" name="워킹데이(일)" fill="#3b82f6" radius={[0, 8, 8, 0]} />
                                            <Bar dataKey="totalHours" name="투입시간(h)" fill="#10b981" radius={[0, 8, 8, 0]} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>

                                <div className="max-h-[800px] overflow-y-auto pr-2">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {processStats.map((proc, idx) => (
                                            <div key={idx} className="bg-white rounded-xl p-6 shadow-lg">
                                                <h4 className="font-bold text-slate-800 mb-3 truncate">{proc.name}</h4>
                                                <div className="space-y-2">
                                                    <div className="flex justify-between">
                                                        <span className="text-slate-600">작업 건수:</span>
                                                        <span className="font-semibold">{proc.count}건</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span className="text-slate-600">제품 수:</span>
                                                        <span className="font-semibold">{proc.productCount}개</span>
                                                    </div>
                                                    <div className="flex justify-between border-t pt-2">
                                                        <span className="text-slate-600">평균 투입시간:</span>
                                                        <span className="font-semibold text-blue-600">{proc.avgHours.toFixed(1)}h</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span className="text-slate-600">평균 워킹데이:</span>
                                                        <span className="font-semibold text-green-600">{proc.avgWorkingDays.toFixed(1)}일</span>
                                                    </div>
                                                    <div className="flex justify-between border-t pt-2">
                                                        <span className="text-slate-600">효율성 지수:</span>
                                                        <span className={`font-semibold ${
                                                            parseFloat(proc.efficiency) > 0.8 ? 'text-green-600' :
                                                                parseFloat(proc.efficiency) > 0.5 ? 'text-orange-600' : 'text-red-600'
                                                        }`}>
                              {proc.efficiency}
                            </span>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* 효율성 분석 뷰 */}
                        {selectedView === 'efficiency' && (
                            <div className="space-y-6">
                                <div className="bg-white rounded-xl p-6 shadow-lg">
                                    <h3 className="text-lg font-bold text-slate-800 mb-4">공정 효율성 분석 (투입공수 vs 워킹데이)</h3>
                                    <div className="mb-4 text-sm text-slate-600">
                                        <p>• 효율성 = 투입시간 / (워킹데이 × 8시간) - 1에 가까울수록 효율적</p>
                                        <p>• 대기시간 = 워킹데이 - 투입일수 (작업 외 대기 시간)</p>
                                    </div>
                                    <ResponsiveContainer width="100%" height={400}>
                                        <ComposedChart data={processEfficiency}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis dataKey="name" angle={-45} textAnchor="end" height={120} fontSize={11} />
                                            <YAxis yAxisId="left" label={{ value: '일수', angle: -90, position: 'insideLeft' }} />
                                            <YAxis yAxisId="right" orientation="right" label={{ value: '효율성', angle: 90, position: 'insideRight' }} />
                                            <Tooltip />
                                            <Legend />
                                            <Bar yAxisId="left" dataKey="avgWorkingDays" name="평균 워킹데이" fill="#3b82f6" radius={[8, 8, 0, 0]} />
                                            <Bar yAxisId="left" dataKey="waitingDays" name="대기일수" fill="#f59e0b" radius={[8, 8, 0, 0]} />
                                            <Line yAxisId="right" type="monotone" dataKey="efficiency" name="효율성" stroke="#ef4444" strokeWidth={2} />
                                        </ComposedChart>
                                    </ResponsiveContainer>
                                </div>

                                <div className="max-h-[800px] overflow-y-auto pr-2">
                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                        {processEfficiency.map((proc, idx) => (
                                            <div key={idx} className="bg-white rounded-xl p-6 shadow-lg">
                                                <h4 className="font-bold text-slate-800 mb-4 truncate">{proc.name}</h4>
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div className="bg-blue-50 rounded-lg p-3">
                                                        <div className="text-xs text-slate-600 mb-1">평균 투입시간</div>
                                                        <div className="text-xl font-bold text-blue-600">{proc.avgInputHours.toFixed(1)}h</div>
                                                    </div>
                                                    <div className="bg-green-50 rounded-lg p-3">
                                                        <div className="text-xs text-slate-600 mb-1">평균 워킹데이</div>
                                                        <div className="text-xl font-bold text-green-600">{proc.avgWorkingDays.toFixed(1)}일</div>
                                                    </div>
                                                    <div className="bg-orange-50 rounded-lg p-3">
                                                        <div className="text-xs text-slate-600 mb-1">대기시간</div>
                                                        <div className="text-xl font-bold text-orange-600">{proc.waitingDays}일</div>
                                                    </div>
                                                    <div className="bg-purple-50 rounded-lg p-3">
                                                        <div className="text-xs text-slate-600 mb-1">효율성 지수</div>
                                                        <div className="text-xl font-bold text-purple-600">{proc.efficiency}</div>
                                                    </div>
                                                </div>
                                                <div className="mt-3 pt-3 border-t border-slate-200">
                                                    <div className="flex justify-between text-sm">
                                                        <span className="text-slate-600">대상 제품 수:</span>
                                                        <span className="font-semibold">{proc.productCount}개</span>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* 병목 분석 뷰 */}
                        {selectedView === 'bottleneck' && (
                            <div className="space-y-6">
                                <div className="bg-white rounded-xl p-6 shadow-lg">
                                    <h3 className="text-lg font-bold text-slate-800 mb-4">병목 공정 분석 (워킹데이 기준)</h3>
                                    <ResponsiveContainer width="100%" height={400}>
                                        <BarChart data={bottleneckProcesses.slice(0, 15)}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis dataKey="name" angle={-45} textAnchor="end" height={120} fontSize={11} />
                                            <YAxis label={{ value: '워킹데이', angle: -90, position: 'insideLeft' }} />
                                            <Tooltip />
                                            <Legend />
                                            <Bar dataKey="maxWorkingDays" name="최대 워킹데이" fill="#ef4444" radius={[8, 8, 0, 0]} />
                                            <Bar dataKey="avgWorkingDays" name="평균 워킹데이" fill="#f59e0b" radius={[8, 8, 0, 0]} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>

                                <div className="max-h-[800px] overflow-y-auto pr-2">
                                    <div className="grid grid-cols-1 gap-4">
                                        {bottleneckProcesses.map((proc, idx) => (
                                            <div key={idx} className="bg-white rounded-xl p-6 shadow-lg">
                                                <div className="flex items-start justify-between mb-4">
                                                    <div>
                                                        <h4 className="font-bold text-slate-800 text-lg">{proc.name}</h4>
                                                        <div className="flex gap-4 mt-2">
                              <span className="text-sm">
                                <span className="text-slate-600">최대:</span>
                                <span className="ml-1 font-semibold text-red-600">{proc.maxWorkingDays.toFixed(1)}일</span>
                              </span>
                                                            <span className="text-sm">
                                <span className="text-slate-600">평균:</span>
                                <span className="ml-1 font-semibold text-orange-600">{proc.avgWorkingDays}일</span>
                              </span>
                                                            <span className="text-sm">
                                <span className="text-slate-600">건수:</span>
                                <span className="ml-1 font-semibold">{proc.count}건</span>
                              </span>
                                                        </div>
                                                    </div>
                                                    <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-sm font-semibold">
                            병목 #{idx + 1}
                          </span>
                                                </div>

                                                <div className="border-t border-slate-200 pt-3">
                                                    <div className="text-sm font-semibold text-slate-700 mb-2">워킹데이 상위 사례:</div>
                                                    <div className="space-y-2">
                                                        {proc.topCases.map((cas, cidx) => (
                                                            <div key={cidx} className="flex justify-between items-center bg-slate-50 rounded p-2">
                                                                <span className="text-sm">{cas.product}</span>
                                                                <div className="flex gap-3 text-sm">
                                                                    <span className="text-red-600 font-semibold">{cas.workingDays.toFixed(1)}일</span>
                                                                    <span className="text-slate-500">({cas.inputHours.toFixed(1)}h)</span>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* 작업 추이 뷰 */}
                        {selectedView === 'timeline' && (
                            <div className="space-y-6">
                                <div className="bg-white rounded-xl p-6 shadow-lg">
                                    <h3 className="text-lg font-bold text-slate-800 mb-4">일일 작업량 추이 (최근 30일)</h3>
                                    <ResponsiveContainer width="100%" height={400}>
                                        <LineChart data={dailyProgress}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis dataKey="date" angle={-45} textAnchor="end" height={100} fontSize={11} />
                                            <YAxis yAxisId="left" />
                                            <YAxis yAxisId="right" orientation="right" />
                                            <Tooltip />
                                            <Legend />
                                            <Line yAxisId="left" type="monotone" dataKey="workCount" name="작업 건수" stroke="#3b82f6" strokeWidth={2} dot={{ r: 4 }} />
                                            <Line yAxisId="right" type="monotone" dataKey="hours" name="작업 시간" stroke="#10b981" strokeWidth={2} dot={{ r: 4 }} />
                                        </LineChart>
                                    </ResponsiveContainer>
                                </div>

                                <div className="bg-white rounded-xl p-6 shadow-lg">
                                    <div className="flex justify-between items-center mb-4">
                                        <h3 className="text-lg font-bold text-slate-800">최근 작업 내역</h3>
                                        <span className="text-sm text-slate-600">총 {data.length}건</span>
                                    </div>
                                    <div className="max-h-[600px] overflow-y-auto overflow-x-auto">
                                        <table className="w-full">
                                            <thead className="sticky top-0 bg-white z-10">
                                            <tr className="border-b-2 border-slate-200">
                                                <th className="text-left py-3 px-4 font-semibold text-slate-700 bg-white">날짜</th>
                                                <th className="text-left py-3 px-4 font-semibold text-slate-700 bg-white">제품</th>
                                                <th className="text-left py-3 px-4 font-semibold text-slate-700 bg-white">공정</th>
                                                <th className="text-right py-3 px-4 font-semibold text-slate-700 bg-white">작업시간</th>
                                                <th className="text-right py-3 px-4 font-semibold text-slate-700 bg-white">작업일수</th>
                                            </tr>
                                            </thead>
                                            <tbody>
                                            {[...data].reverse().map((row, idx) => (
                                                <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50">
                                                    <td className="py-3 px-4 text-sm">{row.ProcInDt?.split(' ')[0]}</td>
                                                    <td className="py-3 px-4">{row.ItemSName} #{row.SerialNo}</td>
                                                    <td className="py-3 px-4 text-sm">{row.ProcTypeName}</td>
                                                    <td className="text-right py-3 px-4">{parseFloat(row.ProcInputHours || '0').toFixed(1)}h</td>
                                                    <td className="text-right py-3 px-4">{parseFloat(row.ProcDays_WD || '0').toFixed(1)}일</td>
                                                </tr>
                                            ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>
                        )}
                    </>
                )}

                {/* 데이터 없을 때 */}
                {!isLoading && data.length === 0 && !error && (
                    <div className="bg-white rounded-xl p-12 shadow-lg text-center">
                        <svg className="mx-auto h-16 w-16 text-slate-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                        </svg>
                        <h3 className="text-xl font-semibold text-slate-700 mb-2">데이터가 없습니다</h3>
                        <p className="text-slate-500 mb-4">새로고침 버튼을 눌러 데이터를 불러오세요</p>
                        <button
                            onClick={() => fetchData()}
                            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                        >
                            데이터 불러오기
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}