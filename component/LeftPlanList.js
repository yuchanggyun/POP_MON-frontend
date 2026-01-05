// frontend/components/LeftPlanList.js
import React from "react";

export default function LeftPlanList({ plans, onSelect }) {
    return (
        <div
            style={{
                flex: "0 0 30%",
                borderRight: "1px solid #ddd",
                height: "100%",
                overflowY: "auto",
            }}
        >
            <h3 style={{ padding: "12px 16px", fontWeight: 700 }}>
                생산계획 / 호기 목록
            </h3>

            {!plans || plans.length === 0 ? (
                <div style={{ padding: 16 }}>데이터 없음.</div>
            ) : (
                plans.map((row, idx) => (
                    <div
                        key={idx}
                        onClick={() => onSelect && onSelect(row)}
                        style={{
                            padding: "10px 16px",
                            borderBottom: "1px solid #edf2f7",
                            background: idx % 2 === 0 ? "#f7fbff" : "#fff",
                            cursor: "pointer",
                            fontFamily: "monospace",
                            whiteSpace: "pre-wrap",
                        }}
                    >
                        {/* 1) 먼저 키 목록 보여주기 */}
                        <div style={{ fontWeight: 600, marginBottom: 4 }}>
                            {Object.keys(row).join(", ")}
                        </div>

                        {/* 2) 전체 객체 JSON으로 보여주기 */}
                        <div style={{ fontSize: 12, color: "#333" }}>
                            {JSON.stringify(row, null, 2)}
                        </div>
                    </div>
                ))
            )}
        </div>
    );
}

