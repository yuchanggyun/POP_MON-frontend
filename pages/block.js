import { useState } from 'react';

/*
 간단한 블록 요약 페이지: 3열 카드 레이아웃(왼/중/오)
 데모 데이터로 동작. 실제 API 연결 시 axios로 교체.
*/

export default function BlockPage() {
    const [prodPlanSeq, setProdPlanSeq] = useState('550328');
    const [modelSeq, setModelSeq] = useState('');
    const [serialNo, setSerialNo] = useState('');
    const [specSeq, setSpecSeq] = useState('');
    const [rows, setRows] = useState([]);

    const fetchBlocks = async () => {
        // 데모 하드코딩 (실제: axios.post('/api/proc-block-summary', { ... }))
        setRows([
            {col:1, title:'CP_BP_드라이브유닛조립', work:'0시간 0분'},
            {col:1, title:'CP_BP_코어펌프조립', work:'2시간 16분'},
            {col:1, title:'CP_BP_레그조립', work:''},
            {col:1, title:'CP_BP_샤시개조', work:''},
            {col:1, title:'CP_BP_메인조립', work:'16시간 20분'},
            {col:2, title:'CP_BP_샤시탑재', work:''},
            {col:2, title:'CP_BP_붐탑재', work:'1시간 29분'},
            {col:2, title:'CP_BP_시험', work:'13시간 50분'},
            {col:2, title:'CP_BP_도장', work:''},
            {col:2, title:'CP_BP_액세서리', work:'21시간 16분'},
            {col:3, title:'CP_BP_완성검사', work:''},
            {col:3, title:'CP_BP_확인검사', work:''}
        ]);
    };

    const cols = [1,2,3];

    return (
        <div style={{padding:24}}>
            <h1 style={{fontSize:28}}>공정 블록 요약</h1>

            <div style={{display:'flex', gap:10, margin:'12px 0 18px'}}>
                <input placeholder="ProdPlanSeq" value={prodPlanSeq} onChange={e=>setProdPlanSeq(e.target.value)} />
                <input placeholder="ModelSeq" value={modelSeq} onChange={e=>setModelSeq(e.target.value)} />
                <input placeholder="SerialNo" value={serialNo} onChange={e=>setSerialNo(e.target.value)} />
                <input placeholder="SpecSeq" value={specSeq} onChange={e=>setSpecSeq(e.target.value)} />
                <button onClick={fetchBlocks} style={{background:'#1976d2', color:'#fff'}}>조회</button>
            </div>

            <div style={{display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12}}>
                {cols.map(c => (
                    <div key={c} style={{border:'1px solid #e6eef8', padding:18, minHeight:220, background: c===2 ? '#f3fdf6' : '#fff'}}>
                        {rows.filter(r=>r.col===c).map((r,idx)=> (
                            <div key={idx} style={{marginBottom:18}}>
                                <div style={{fontWeight:800, fontSize:18}}>{r.title}</div>
                                <div style={{color:'#666', marginTop:6}}>{r.work || "시간 분"}</div>
                            </div>
                        ))}
                    </div>
                ))}
            </div>
        </div>
    )
}
