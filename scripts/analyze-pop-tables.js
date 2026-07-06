/**
 * POP 공정 관련 테이블 분석 스크립트
 *
 * 실행 방법:
 * cd E:\spring-evdm-track-with-frontend\frontend
 * node scripts/analyze-pop-tables.js
 */

const sql = require('mssql');
const fs = require('fs');
const path = require('path');

// DB 접속 정보
const config = {
    user: process.env.DB_USER || 'evdm',
    password: (() => {
        if (!process.env.DB_PW) throw new Error('DB_PW 환경변수가 설정되지 않았습니다 (.env.local 참조)');
        return process.env.DB_PW;
    })(),
    server: process.env.DB_HOST || '172.18.100.206',
    port: parseInt(process.env.DB_PORT || '14233'),
    database: process.env.DB_NAME || 'evdm',
    options: {
        encrypt: false,
        trustServerCertificate: true,
    },
    requestTimeout: 60000,
};

// 분석할 테이블 패턴
const TABLE_PATTERNS = [
    '%template%',
    '%process%',
    '%proc%',
    '%POP%',
    '%DailyWork%',
    '%DailyProd%',
    '%routing%',
    '%standard%',
];

// 결과 저장
let analysisResult = {
    generatedAt: new Date().toISOString(),
    tables: [],
    relationships: [],
};

async function main() {
    let pool;

    try {
        console.log('DB 연결 중...');
        pool = await sql.connect(config);
        console.log('DB 연결 성공!\n');

        // 1. POP 관련 테이블 검색
        console.log('=== 1단계: POP 공정 관련 테이블 식별 ===\n');

        const tableQuery = `
            SELECT DISTINCT
                t.TABLE_SCHEMA,
                t.TABLE_NAME,
                t.TABLE_TYPE
            FROM INFORMATION_SCHEMA.TABLES t
            WHERE t.TABLE_TYPE = 'BASE TABLE'
            AND (
                t.TABLE_NAME LIKE '%POP%'
                OR t.TABLE_NAME LIKE '%Template%'
                OR t.TABLE_NAME LIKE '%Proc%'
                OR t.TABLE_NAME LIKE '%DailyWork%'
                OR t.TABLE_NAME LIKE '%DailyProd%'
                OR t.TABLE_NAME LIKE '%Process%'
            )
            ORDER BY t.TABLE_NAME
        `;

        const tables = await pool.request().query(tableQuery);
        console.log(`발견된 테이블: ${tables.recordset.length}개\n`);

        for (const table of tables.recordset) {
            console.log(`  - ${table.TABLE_SCHEMA}.${table.TABLE_NAME}`);
        }

        // 2. 각 테이블의 컬럼 정보 조회
        console.log('\n=== 2단계: 테이블 구조 분석 ===\n');

        for (const table of tables.recordset) {
            const columnQuery = `
                SELECT
                    c.COLUMN_NAME,
                    c.DATA_TYPE,
                    c.CHARACTER_MAXIMUM_LENGTH,
                    c.IS_NULLABLE,
                    c.COLUMN_DEFAULT,
                    CASE WHEN pk.COLUMN_NAME IS NOT NULL THEN 'YES' ELSE 'NO' END AS IS_PRIMARY_KEY
                FROM INFORMATION_SCHEMA.COLUMNS c
                LEFT JOIN (
                    SELECT ku.TABLE_CATALOG, ku.TABLE_SCHEMA, ku.TABLE_NAME, ku.COLUMN_NAME
                    FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS AS tc
                    JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE AS ku
                        ON tc.CONSTRAINT_TYPE = 'PRIMARY KEY'
                        AND tc.CONSTRAINT_NAME = ku.CONSTRAINT_NAME
                ) pk ON c.TABLE_CATALOG = pk.TABLE_CATALOG
                    AND c.TABLE_SCHEMA = pk.TABLE_SCHEMA
                    AND c.TABLE_NAME = pk.TABLE_NAME
                    AND c.COLUMN_NAME = pk.COLUMN_NAME
                WHERE c.TABLE_SCHEMA = @schema AND c.TABLE_NAME = @tableName
                ORDER BY c.ORDINAL_POSITION
            `;

            const columns = await pool.request()
                .input('schema', sql.NVarChar, table.TABLE_SCHEMA)
                .input('tableName', sql.NVarChar, table.TABLE_NAME)
                .query(columnQuery);

            const tableInfo = {
                schema: table.TABLE_SCHEMA,
                name: table.TABLE_NAME,
                columns: columns.recordset,
            };

            analysisResult.tables.push(tableInfo);

            console.log(`\n### ${table.TABLE_NAME}`);
            console.log('| 컬럼명 | 타입 | PK | Nullable |');
            console.log('|--------|------|-----|----------|');
            for (const col of columns.recordset) {
                const type = col.CHARACTER_MAXIMUM_LENGTH
                    ? `${col.DATA_TYPE}(${col.CHARACTER_MAXIMUM_LENGTH})`
                    : col.DATA_TYPE;
                console.log(`| ${col.COLUMN_NAME} | ${type} | ${col.IS_PRIMARY_KEY} | ${col.IS_NULLABLE} |`);
            }
        }

        // 3. FK 관계 조회
        console.log('\n=== 3단계: 테이블 관계 분석 ===\n');

        const fkQuery = `
            SELECT
                fk.name AS FK_NAME,
                tp.name AS PARENT_TABLE,
                cp.name AS PARENT_COLUMN,
                tr.name AS REFERENCED_TABLE,
                cr.name AS REFERENCED_COLUMN
            FROM sys.foreign_keys fk
            JOIN sys.foreign_key_columns fkc ON fk.object_id = fkc.constraint_object_id
            JOIN sys.tables tp ON fkc.parent_object_id = tp.object_id
            JOIN sys.columns cp ON fkc.parent_object_id = cp.object_id AND fkc.parent_column_id = cp.column_id
            JOIN sys.tables tr ON fkc.referenced_object_id = tr.object_id
            JOIN sys.columns cr ON fkc.referenced_object_id = cr.object_id AND fkc.referenced_column_id = cr.column_id
            WHERE tp.name LIKE '%POP%' OR tp.name LIKE '%Proc%' OR tp.name LIKE '%DailyWork%'
               OR tr.name LIKE '%POP%' OR tr.name LIKE '%Proc%' OR tr.name LIKE '%DailyWork%'
            ORDER BY tp.name, tr.name
        `;

        const fks = await pool.request().query(fkQuery);
        analysisResult.relationships = fks.recordset;

        if (fks.recordset.length > 0) {
            console.log('| FK 이름 | 부모 테이블 | 부모 컬럼 | 참조 테이블 | 참조 컬럼 |');
            console.log('|---------|------------|----------|------------|----------|');
            for (const fk of fks.recordset) {
                console.log(`| ${fk.FK_NAME} | ${fk.PARENT_TABLE} | ${fk.PARENT_COLUMN} | ${fk.REFERENCED_TABLE} | ${fk.REFERENCED_COLUMN} |`);
            }
        } else {
            console.log('명시적 FK 관계가 없습니다. (논리적 관계만 존재할 수 있음)');
        }

        // 4. 결과 저장
        const outputDir = path.join(__dirname, '..', 'analysis');
        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }

        const outputFile = path.join(outputDir, 'pop-tables-db-analysis.json');
        fs.writeFileSync(outputFile, JSON.stringify(analysisResult, null, 2));
        console.log(`\n결과 저장: ${outputFile}`);

        // 5. Markdown 보고서 생성
        const mdReport = generateMarkdownReport(analysisResult);
        const mdFile = path.join(outputDir, 'pop-tables-db-analysis.md');
        fs.writeFileSync(mdFile, mdReport);
        console.log(`보고서 저장: ${mdFile}`);

    } catch (err) {
        console.error('오류 발생:', err.message);
        console.error(err);
    } finally {
        if (pool) {
            await pool.close();
            console.log('\nDB 연결 종료');
        }
    }
}

function generateMarkdownReport(data) {
    let md = `# POP 공정 테이블 DB 분석 결과

> 생성일: ${data.generatedAt}
> 데이터베이스: ${config.database}

---

## 1. 발견된 테이블 목록

| # | 스키마 | 테이블명 | 컬럼 수 |
|---|--------|----------|---------|
`;

    data.tables.forEach((t, i) => {
        md += `| ${i + 1} | ${t.schema} | ${t.name} | ${t.columns.length} |\n`;
    });

    md += `\n---\n\n## 2. 테이블 상세 구조\n\n`;

    for (const table of data.tables) {
        md += `### ${table.name}\n\n`;
        md += `| 컬럼명 | 타입 | PK | Nullable |\n`;
        md += `|--------|------|-----|----------|\n`;
        for (const col of table.columns) {
            const type = col.CHARACTER_MAXIMUM_LENGTH
                ? `${col.DATA_TYPE}(${col.CHARACTER_MAXIMUM_LENGTH})`
                : col.DATA_TYPE;
            md += `| ${col.COLUMN_NAME} | ${type} | ${col.IS_PRIMARY_KEY} | ${col.IS_NULLABLE} |\n`;
        }
        md += `\n`;
    }

    md += `---\n\n## 3. FK 관계\n\n`;

    if (data.relationships.length > 0) {
        md += `| FK 이름 | 부모 테이블 | 부모 컬럼 | 참조 테이블 | 참조 컬럼 |\n`;
        md += `|---------|------------|----------|------------|----------|\n`;
        for (const fk of data.relationships) {
            md += `| ${fk.FK_NAME} | ${fk.PARENT_TABLE} | ${fk.PARENT_COLUMN} | ${fk.REFERENCED_TABLE} | ${fk.REFERENCED_COLUMN} |\n`;
        }
    } else {
        md += `명시적 FK 관계가 발견되지 않았습니다.\n`;
    }

    return md;
}

main();
