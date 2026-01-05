/**
 * 공정 매핑 유틸리티
 * today, live 등 여러 컴포넌트에서 공통으로 사용
 */

export const PROC_MAP = [
    { key: 'PROC_1', title: '드라이브유닛조립', icon: '🔧', keywords: ['드라이브유닛조립', '드라이브유닛', 'DriveUnit'] },
    { key: 'PROC_2', title: '코어펌프조립', icon: '⚙️', keywords: ['코어펌프조립', '코어펌프', 'CorePump'] },
    { key: 'PROC_3', title: '레그조립', icon: '🔩', keywords: ['레그조립', '레그', 'Leg'] },
    { key: 'PROC_4', title: '샤시개조', icon: '🛠️', keywords: ['샤시개조', 'Chassis'] },
    { key: 'PROC_5', title: '메인조립', icon: '🏭', keywords: ['메인조립', '메인', 'Main'] },
    { key: 'PROC_6', title: '샤시탑재', icon: '📦', keywords: ['샤시탑재', '샤시탑재', 'Mount'] },
    { key: 'PROC_7', title: '붐조립', icon: '📦', keywords: ['붐조립', '붐조립', 'BMount'] },
    { key: 'PROC_8', title: '붐탑재', icon: '📦', keywords: ['붐탑재', '붐탑재', 'BMount'] },
    { key: 'PROC_9', title: '시험', icon: '🔬', keywords: ['시험', 'Test'] },
    { key: 'PROC_10', title: '액세서리', icon: '✨', keywords: ['액세서리', 'Accessory'] },
    { key: 'PROC_11', title: '완성검사', icon: '✓', keywords: ['완성검사', '완성검사', 'Inspection'] },
    { key: 'PROC_12', title: '확인검사', icon: '🔄', keywords: ['확인검사', '확인검사', 'Inspection'] },
];

/**
 * 텍스트에서 공정 키 찾기
 * @param {string} text - 검색할 텍스트 (예: "CP56CXN / 1142 CP_BP_드라이브유닛조립 작업인원: 1...")
 * @returns {string|null} - 공정 키 (예: 'PROC_1') 또는 null
 */
export function findProcKey(text) {
    if (!text) return null;
    const textStr = String(text).trim();

    // 우선순위: 더 긴 키워드부터 매칭 (예: '드라이브유닛조립'이 '드라이브유닛'보다 우선)
    for (const proc of PROC_MAP) {
        // keywords를 길이 순으로 정렬하여 긴 것부터 매칭
        const sortedKeywords = [...proc.keywords].sort((a, b) => b.length - a.length);

        for (const keyword of sortedKeywords) {
            if (textStr.includes(keyword)) {
                return proc.key;
            }
        }
    }
    return null;
}

/**
 * 텍스트에서 모델명 추출 (맨 앞의 영문+숫자 조합)
 * @param {string} text - 파싱할 텍스트
 * @returns {string|null} - 모델명 또는 null
 */
export function extractModel(text) {
    if (!text) return null;
    const textStr = String(text).trim();

    // "LP690 / 0007" 형식에서 LP690 추출
    const match = textStr.match(/^([A-Z0-9]+)/);

    if (match) {
        const model = match[1];
        console.log(`🚗 모델명 추출: "${model}" from "${textStr.substring(0, 50)}..."`);
        return model;
    }

    console.warn(`⚠️ 모델명 추출 실패: "${textStr.substring(0, 50)}..."`);
    return null;
}

/**
 * 텍스트에서 작업 번호 추출 (모델명 다음의 숫자)
 * @param {string} text - 파싱할 텍스트
 * @returns {string|null} - 작업 번호 또는 null
 */
export function extractWorkNumber(text) {
    if (!text) return null;

    const textStr = String(text).trim();

    // "LP690 / 0007 CP_BP_..." 형식에서 0007 추출
    // 다양한 슬래시 문자 지원 (/, ／, ⁄)
    const match = textStr.match(/[\/／⁄]\s*(\d+)/);

    if (match) {
        const workNumber = match[1];
        console.log(`📋 작업번호 추출: "${workNumber}" from "${textStr.substring(0, 50)}..."`);
        return workNumber;
    }

    console.warn(`⚠️ 작업번호 추출 실패: "${textStr.substring(0, 50)}..."`);
    return null;
}

/**
 * API 데이터를 row 형태로 변환
 * 각 row 객체의 컬럼들을 순회하면서 값을 보고 어떤 공정인지 판단하여 재매핑
 * @param {Array} apiData - API에서 받은 데이터 배열
 * @returns {Array} - 변환된 row 배열 (각 row는 { PROC_1: "...", PROC_2: "..." } 형태)
 */
export function transformApiData(apiData) {
    if (!Array.isArray(apiData)) return [];

    console.log(`\n🔄 transformApiData 시작: ${apiData.length}개 row 처리\n`);

    const mappedRows = [];

    apiData.forEach((rawRow, rowIdx) => {
        // row가 객체가 아니면 스킵
        if (!rawRow || typeof rawRow !== 'object') return;

        const mappedRow = {};

        // 각 컬럼의 값을 보고 공정 매핑
        Object.entries(rawRow).forEach(([columnName, value]) => {
            // 값이 없으면 스킵
            if (!value) return;

            const text = String(value).trim();
            if (!text) return;

            // "NULL"이나 숫자만 있는 컬럼 스킵
            if (text === 'NULL' || text === 'null' || /^\d+$/.test(text)) {
                console.log(`⏭️ [Row ${rowIdx}, ${columnName}] 스킵: "${text}"`);
                return;
            }

            // 텍스트에서 공정 키 찾기
            const procKey = findProcKey(text);

            if (procKey) {
                // 찾은 공정 키로 매핑
                mappedRow[procKey] = text;
                const procTitle = PROC_MAP.find(p => p.key === procKey)?.title;
                console.log(`✅ [Row ${rowIdx}, ${columnName}] → ${procKey} (${procTitle})`);
            } else {
                // 공정을 찾지 못한 경우 경고
                console.warn(`❌ [Row ${rowIdx}, ${columnName}] 공정 매칭 실패:`, text.substring(0, 80) + '...');
            }
        });

        // 매핑된 컬럼이 있는 경우에만 추가
        if (Object.keys(mappedRow).length > 0) {
            mappedRows.push(mappedRow);
            const procTitles = Object.keys(mappedRow).map(k => PROC_MAP.find(p => p.key === k)?.title).join(', ');
            console.log(`📦 [Row ${rowIdx}] 매핑 완료: ${procTitles}\n`);
        }
    });

    console.log(`🎯 변환 완료: ${mappedRows.length}개 row\n`);

    return mappedRows;
}

/**
 * API 데이터를 모델별로 그룹화하여 row 형태로 변환
 * [DEPRECATED] 이제는 API가 이미 row 형태로 데이터를 주므로 transformApiData()를 사용하세요
 * @param {Array} apiData - API에서 받은 raw 데이터 배열
 * @returns {Array} - 변환된 row 배열
 */
export function transformApiDataByModel(apiData) {
    if (!Array.isArray(apiData)) return [];

    const modelGroups = new Map();

    apiData.forEach(item => {
        const text = typeof item === 'string' ? item : (item.text || item.description || item.data || '');
        if (!text) return;

        const procKey = findProcKey(text);
        if (!procKey) return;

        const model = extractModel(text);
        const workNumber = extractWorkNumber(text);

        const groupKey = workNumber ? `${model}_${workNumber}` : model || 'UNKNOWN';

        if (!modelGroups.has(groupKey)) {
            modelGroups.set(groupKey, {});
        }

        const row = modelGroups.get(groupKey);
        row[procKey] = text;
    });

    return Array.from(modelGroups.values());
}

/**
 * 카드 데이터 파싱
 * @param {string} text - 파싱할 텍스트
 * @returns {object|null} - 파싱된 데이터 또는 null
 */
export function parseCard(text) {
    if (!text) return null;
    const raw = String(text).trim();
    if (raw.length < 5) return null;

    const lines = raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (lines.length === 0) return null;

    // 첫 줄에서 모델명과 작업번호 추출
    const firstLine = lines[0];
    const modelName = extractModel(firstLine);
    const workNumber = extractWorkNumber(firstLine);

    // 두 번째 줄: 공정명 (작업인원, 투입공수, 작업자로 시작하지 않는 줄)
    let procName = '';
    if (lines.length > 1) {
        const secondLine = lines[1];
        // "작업인원:", "투입공수:", "작업자:"로 시작하지 않으면 공정명으로 간주
        if (!secondLine.match(/^(작업인원|투입공수|작업자)\s*[:：]/)) {
            procName = secondLine;
        }
    }

    const mWorker = raw.match(/작업인원\s*[:：]?\s*(\d+)/);
    const mHours = raw.match(/투입공수\s*[:：]?\s*([0-9.]+)/);

    // 작업자 이름 추출
    const workersList = extractWorkers(raw);

    // 작업자별 시간 계산 (전체 투입공수 / 작업인원)
    const totalHours = mHours ? parseFloat(mHours[1]) : 0;
    const workerCount = workersList.length || (mWorker ? parseInt(mWorker[1]) : 1);
    const hoursPerWorker = workerCount > 0 ? totalHours / workerCount : 0;

    const workersWithHours = workersList.map(name => ({
        name,
        hours: hoursPerWorker
    }));

    return {
        model: modelName || firstLine, // 추출 실패 시 첫 줄 전체 사용
        workNumber: workNumber, // 작업번호 추가
        procName: procName, // 공정명
        workers: mWorker ? mWorker[1] : '-',
        hours: mHours ? mHours[1] : '-',
        lineCount: lines.length,
        rawText: raw,
        workersList: workersList, // 작업자 이름 배열
        workersWithHours: workersWithHours // 작업자별 시간 정보
    };
}

/**
 * 텍스트에서 작업자 이름 추출
 * @param {string} text - 파싱할 텍스트
 * @returns {Array<string>} - 작업자 이름 배열
 */
export function extractWorkers(text) {
    if (!text) return [];

    const workers = [];
    const lines = String(text).split(/\r?\n/);

    lines.forEach(line => {
        const workerMatch = line.match(/작업자\s*[:：]\s*(.+)/);
        if (workerMatch) {
            const workersPart = workerMatch[1];
            const names = workersPart.split(/[,，]/);
            names.forEach(name => {
                const cleanName = name.trim();
                // 한글 이름만 (2-4자)
                if (cleanName.length >= 2 && cleanName.length <= 4 && /^[가-힣]+$/.test(cleanName)) {
                    workers.push(cleanName);
                }
            });
        }
    });

    return workers;
}