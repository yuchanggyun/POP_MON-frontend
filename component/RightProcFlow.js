import React from "react";

export default function RightProcFlow({blocks}) {
    if(!blocks || blocks.length===0) return <div style={{padding:40, color:'#888'}}>좌측에서 호기를 선택하세요.</div>;

    return (
        <div>
            {blocks.map(row => (
                <div key={row.prodPlanSeq + '_' + row.rowBlock} style={{display:'flex', marginBottom:24, alignItems:'flex-start'}}>
                    {[1,2,3,4,5].map(i => {
                        const proc = row['proc'+i];
                        const work = row['work'+i];
                        return (
                            <div key={i} style={{flex:1, minWidth:180, border:'1px solid #e6e6e6', padding:12, marginRight:12, borderRadius:4, background: i%2===0 ? '#f7fffb' : '#fff' }}>
                                {proc ? (
                                    <>
                                        <div style={{fontWeight:800, fontSize:16}}>{proc}</div>
                                        <div style={{color:'#666', marginTop:8}}>{work||'시간 분'}</div>
                                    </>
                                ) : <div style={{minHeight:48}}></div>}
                            </div>
                        );
                    })}
                </div>
            ))}
        </div>
    );
}
