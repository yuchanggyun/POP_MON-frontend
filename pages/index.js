// frontend/pages/index.js
import Link from "next/link";

export default function Home() {
    return (
        <div style={{ padding: 32 }}>
            <h1 style={{ marginBottom: 16 }}>호기별 공정 추적 대시보드</h1>

            <div style={{ marginBottom: 24, display: "flex", gap: 12 }}>
                <Link href="/track" legacyBehavior>
                    <a className="btn btn-primary">간단 조회 (Track 페이지)</a>
                </Link>

                <Link href="/flow" legacyBehavior>
                    <a className="btn btn-outline-secondary">공정 블록 (Flow 페이지)</a>
                </Link>

                <Link href="/proc-block" legacyBehavior>
                    <a className="btn btn-outline-info">블록 요약 (Proc Block API)</a>
                </Link>
                {/* 새로 추가된 V2 페이지 */}
                <Link href="/track-v2" legacyBehavior>
                    <a className="btn btn-outline-primary">Track V2</a>
                </Link>

            </div>

            <section style={{ maxWidth: 980 }}>
                <p>
                    왼쪽 리스트(월별 목록)는 <strong>/monthly</strong> 같은 페이지를,
                    우측 공정진행 상세는 <strong>/flow</strong> 또는 <strong>/track</strong>을
                    사용하도록 설계했습니다.
                </p>

                <ul>
                    <li>
                        <strong>/track</strong> — 간단 파라미터 폼 → 백엔드 `POST /api/track-params`
                    </li>
                    <li>
                        <strong>/flow</strong> — 공정 블록 UI (SVG/레이아웃, flow.js)
                    </li>
                    <li>
                        <strong>/proc-block</strong> — (예시) API 기반 프로시저 결과 미리보기 페이지
                    </li>
                </ul>

                <p style={{ color: "#666", marginTop: 24 }}>
                    참고: 만약 서버가 다른 포트(예: 백엔드 http://localhost:8080)에 있으면
                    프론트에서 API 호출하는 부분(`flow.js` 등)에서 절대 URL을 사용하거나
                    `next.config.js`에 rewrites로 프록시 설정하세요.
                </p>
            </section>
        </div>
    );
}
