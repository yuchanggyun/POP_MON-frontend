"use client";
// app/(protected)/svc/process/_components/ProcessPhotoTab.tsx
// 서비스처리(2000042) "사진정보" 탭(imgProcPhoto, DataBlock7) — P4. **로컬 프리뷰만**.
// 원화면은 이미지 컨트롤(t=34)이 DataBlock7.ProcPhoto 에 결선돼 있으나(컨트롤 실측),
// 사진 저장/조회 SP 계약이 미확정이라(스펙 §5 — 사진 이미지 업로드 상세는 1차 범위 밖)
// 이미지 선택 + 썸네일 프리뷰(objectURL)까지만 재현한다. 업로드/저장 안 됨.
import { useEffect, useState } from "react";

interface PickedImage {
  name: string;
  url: string; // objectURL — 해제 필요
}

export default function ProcessPhotoTab() {
  const [images, setImages] = useState<PickedImage[]>([]);

  // objectURL 누수 방지 — 목록 교체/언마운트 시 이전 URL 해제
  useEffect(() => {
    return () => {
      images.forEach((im) => URL.revokeObjectURL(im.url));
    };
  }, [images]);

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? [])
      .filter((f) => f.type.startsWith("image/"))
      .map((f) => ({ name: f.name, url: URL.createObjectURL(f) }));
    setImages((prev) => {
      prev.forEach((im) => URL.revokeObjectURL(im.url));
      return picked;
    });
    e.target.value = "";
  };

  return (
    <div>
      <p className="mb-2 rounded-[3px] border border-[#e0d3a8] bg-[#fdf8e8] px-2.5 py-1.5 text-[11px] text-[#8a6d1f]">
        사진정보 — 저장/조회 계약(DataBlock7.ProcPhoto) 미확정으로 로컬 프리뷰만 제공합니다
        (스펙 1차 범위 밖 — 업로드/저장 안 됨).
      </p>
      <div className="mb-3 flex items-center gap-2">
        <label className="inline-flex h-[30px] cursor-pointer items-center rounded-[3px] border border-[#c3cedb] bg-[#eef3f8] px-3 text-[12px] font-bold text-[#1e5fb4] hover:bg-[#e2ebf4]">
          이미지 선택
          <input type="file" accept="image/*" multiple className="hidden" onChange={onPick} />
        </label>
        <span className="text-[11px] text-[#9aa6b2]">{images.length}장</span>
      </div>
      {images.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {images.map((im, i) => (
            <figure
              key={`${im.name}-${i}`}
              className="overflow-hidden rounded-[3px] border border-[#e1e7ee]"
            >
              {/* 로컬 objectURL 프리뷰 — next/image 최적화 대상 아님 */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={im.url} alt={im.name} className="h-28 w-full object-cover" />
              <figcaption className="truncate px-1.5 py-1 text-[11px] text-[#5b6b7c]" title={im.name}>
                {im.name}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
