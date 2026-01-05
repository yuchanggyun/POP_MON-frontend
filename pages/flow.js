import { useEffect, useRef, useState } from "react";
import axios from "axios";

/*
  자동 매핑 + 자동 레이아웃 flow.js
  - 백엔드 엔드포인트: POST /api/proc-block-summary
  - 바디: { prodPlanSeq, modelSeq, serialNo, specSeq }
  - 응답: 위 메시지의 '백엔드 응답 예상 구조' JSON 배열 예시와 같은 형식
*/

const NODE_W = 260;
const NODE_H = 84;
const GAP_X = 40;
const GAP_Y = 56;
const SVG_MIN_WIDTH = 1200;

function Node({ n, onClick, selected }) {
    return (
        <g style={{ cursor: "pointer" }} onClick={() => onClick(n)}>
            <rect
                x={n.x}
                y={n.y}
                rx="8"
                ry="8"
                width={n.w}
                height={n.h}
                fill={n.color || "#fff"}
                stroke={selected ? "#ffb703" : "#e1e8f0"}
                strokeWidth={selected ? 3 : 1}
            />
            <text x={n.x + 16} y={n.y + 30} fontSize={16} fill={n.textColor || "#111"} fontWeight={700}>
                {n.label}
            </text>
            <text x={n.x + 16} y={n.y + 56} fontSize={13} fill="#666">
                {n.work || "시간 분"}
            </text>
        </g>
    );
}

/** maps backend rows -> { nodes:[], links:[] } with automatic layout */
function mapResultToGraph(rows = [], svgWidth = 1200) {
    // rows: array of { RowBlock, Proc1..Proc5, Work1..Work5, ... }
    // sort by RowBlock ascending
    const sorted = [...rows].sort((a, b) => (a.RowBlock || 0) - (b.RowBlock || 0));

    const nodes = [];
    const links = [];
    const colNodeByRow = []; // array of maps: for each row index, colIndex->nodeId
    let nodeIdCounter = 0;

    sorted.forEach((row, rowIdx) => {
        const colMap = {};
        // collect procs in this row in order
        const procs = [];
        for (let c = 1; c <= 5; c++) {
            const p = row[`Proc${c}`] ?? row[`PROC${c}`] ?? row[`proc${c}`];
            const w = row[`Work${c}`] ?? row[`WORK${c}`] ?? "";
            if (p && String(p).trim() !== "") {
                procs.push({ col: c, proc: String(p), work: String(w || "") });
            }
        }

        // compute startX to center the row
        const count = procs.length;
        const totalRowWidth = count * NODE_W + Math.max(0, count - 1) * GAP_X;
        const startX = Math.max(40, (svgWidth - totalRowWidth) / 2);

        // create nodes for this row
        procs.forEach((p, idx) => {
            const id = `n${++nodeIdCounter}`;
            const x = startX + idx * (NODE_W + GAP_X);
            const y = 40 + rowIdx * (NODE_H + GAP_Y);
            const node = {
                id,
                label: p.proc,
                work: p.work,
                x,
                y,
                w: NODE_W,
                h: NODE_H,
                color: p.proc.includes("탑재") || p.proc.includes("붐") ? "#eafaf1" : "#ffffff",
                textColor: "#111"
            };
            nodes.push(node);
            colMap[p.col] = id;
        });

        colNodeByRow.push(colMap);

        // intra-row links: left->right
        const rowNodeIds = Object.values(colMap);
        for (let i = 0; i < rowNodeIds.length - 1; i++) {
            links.push({ from: rowNodeIds[i], to: rowNodeIds[i + 1] });
        }

        // inter-row linking: from previous row's same column -> this column if present,
        // else from last node of previous row -> first node of this row (to preserve flow)
        if (rowIdx > 0) {
            const prevMap = colNodeByRow[rowIdx - 1];
            const prevNodeIds = Object.values(prevMap || {});
            const currCols = Object.keys(colMap).map(Number).sort((a, b) => a - b);

            currCols.forEach((colIdx) => {
                const currId = colMap[colIdx];
                if (prevMap && prevMap[colIdx]) {
                    // vertical link same column
                    links.push({ from: prevMap[colIdx], to: currId });
                } else if (prevNodeIds.length > 0) {
                    // link from previous row's last node to this node (if not already linked)
                    links.push({ from: prevNodeIds[prevNodeIds.length - 1], to: currId });
                }
            });
        }
    });

    // dedupe links (avoid duplicates)
    const uniq = {};
    const uniqueLinks = [];
    links.forEach((l) => {
        const k = `${l.from}__${l.to}`;
        if (!uniq[k]) {
            uniq[k] = true;
            uniqueLinks.push(l);
        }
    });

    return { nodes, links: uniqueLinks };
}

export default function FlowPage() {
    const [prodPlanSeq, setProdPlanSeq] = useState("550328");
    const [modelSeq, setModelSeq] = useState("");
    const [serialNo, setSerialNo] = useState("");
    const [specSeq, setSpecSeq] = useState("");
    const [nodes, setNodes] = useState([]);
    const [links, setLinks] = useState([]);
    const [selected, setSelected] = useState(null);
    const svgRef = useRef(null);
    const [svgWidth, setSvgWidth] = useState(SVG_MIN_WIDTH);

    useEffect(() => {
        // measure svg width if possible
        const w = svgRef.current ? svgRef.current.clientWidth : window.innerWidth - 120;
        setSvgWidth(Math.max(SVG_MIN_WIDTH, w));
    }, []);

    async function fetchAndMap() {
        try {
            const payload = {
                prodPlanSeq: Number(prodPlanSeq || 0),
                modelSeq: Number(modelSeq || 0),
                serialNo: serialNo || "",
                specSeq: Number(specSeq || 0)
            };

            // 실제 백엔드 호출 — 엔드포인트 URL이 다르면 변경하세요
            const res = await axios.post("/api/proc-track-summary", payload, { timeout: 10000 });
            // res.data should be array of rows (Proc1..Proc5, Work1..Work5, RowBlock)
            const rows = res.data;
            // map to graph
            const graph = mapResultToGraph(rows, svgWidth);
            setNodes(graph.nodes);
            setLinks(graph.links);
            setSelected(null);
        } catch (err) {
            // 실패 시 fallback: alert + leave current nodes
            console.error(err);
            alert("백엔드 호출 실패: " + (err.message || err));
        }
    }

    // For testing/development: quickly create demo nodes (if backend not available)
    function demoLoad() {
        const demoRows = [
            {
                RowBlock: 1,
                Proc1: "CP_BP_드라이브유닛조립", Work1: "0시간 0분",
                Proc2: "CP_BP_코어펌프조립", Work2: "2시간 16분",
                Proc3: "CP_BP_레그조립", Work3: "",
                Proc4: "CP_BP_샤시개조", Work4: "",
                Proc5: "CP_BP_메인조립", Work5: "16시간 20분"
            },
            {
                RowBlock: 2,
                Proc1: "CP_BP_샤시탑재", Work1: "",
                Proc2: "CP_BP_붐탑재", Work2: "1시간 29분",
                Proc3: "CP_BP_시험", Work3: "13시간 50분",
                Proc4: "CP_BP_도장", Work4: "",
                Proc5: "CP_BP_액세서리", Work5: "21시간 16분"
            }
        ];
        const graph = mapResultToGraph(demoRows, svgWidth);
        setNodes(graph.nodes);
        setLinks(graph.links);
    }

    useEffect(() => {
        // initial demo load
        demoLoad();
    }, [svgWidth]);

    return (
        <div style={{ padding: 20, fontFamily: "Inter, Arial, sans-serif" }}>
            <h1 style={{ fontSize: 34 }}>호기별 공정진행 추적</h1>

            <div style={{ display: "flex", gap: 12, marginBottom: 18 }}>
                <input value={prodPlanSeq} onChange={(e) => setProdPlanSeq(e.target.value)} placeholder="ProdPlanSeq" style={{ padding: 12, width: 220, borderRadius: 6, border: "1px solid #d0d7df" }} />
                <input value={modelSeq} onChange={(e) => setModelSeq(e.target.value)} placeholder="ModelSeq" style={{ padding: 12, width: 160, borderRadius: 6, border: "1px solid #d0d7df" }} />
                <input value={serialNo} onChange={(e) => setSerialNo(e.target.value)} placeholder="SerialNo" style={{ padding: 12, width: 160, borderRadius: 6, border: "1px solid #d0d7df" }} />
                <input value={specSeq} onChange={(e) => setSpecSeq(e.target.value)} placeholder="SpecSeq" style={{ padding: 12, width: 160, borderRadius: 6, border: "1px solid #d0d7df" }} />
                <button onClick={fetchAndMap} style={{ padding: "10px 16px", background: "#1976d2", color: "#fff", borderRadius: 6, border: "none" }}>조회</button>
                <button onClick={demoLoad} style={{ padding: "10px 12px", borderRadius: 6 }}>데모</button>
            </div>

            <div style={{ height: 520, position: "relative", borderTop: "1px solid rgba(16,24,40,0.06)" }} ref={svgRef}>
                <svg style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%" }}>
                    <defs>
                        <marker id="arrow" markerWidth="10" markerHeight="8" refX="10" refY="4" orient="auto">
                            <path d="M0,0 L10,4 L0,8 z" fill="#0b4a57" />
                        </marker>
                    </defs>

                    {/* links */}
                    {links.map((l, i) => {
                        const a = nodes.find((n) => n.id === l.from);
                        const b = nodes.find((n) => n.id === l.to);
                        if (!a || !b) return null;
                        const ax = a.x + a.w;
                        const ay = a.y + a.h / 2;
                        const bx = b.x;
                        const by = b.y + b.h / 2;
                        const mx = (ax + bx) / 2;
                        return <path key={i} d={`M ${ax} ${ay} C ${mx} ${ay} ${mx} ${by} ${bx} ${by}`} stroke="#0b4a57" strokeWidth="6" fill="none" markerEnd="url(#arrow)" opacity={0.9} />;
                    })}

                    {/* nodes */}
                    {nodes.map((n) => (
                        <Node key={n.id} n={n} onClick={() => setSelected(n)} selected={selected?.id === n.id} />
                    ))}
                </svg>
            </div>

            <div style={{ marginTop: 18 }}>
                {selected ? (
                    <div style={{ padding: 12, border: "1px solid #e6eef8", borderRadius: 8, display: "inline-block" }}>
                        <div style={{ fontWeight: 800 }}>{selected.label}</div>
                        <div style={{ color: "#666" }}>{selected.work || "세부 정보 없음"}</div>
                    </div>
                ) : (
                    <div style={{ color: "#666" }}>노드를 클릭하면 세부정보가 표시됩니다.</div>
                )}
            </div>
        </div>
    );
}
