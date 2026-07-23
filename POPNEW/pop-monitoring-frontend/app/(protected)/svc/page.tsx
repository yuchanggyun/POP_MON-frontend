export const metadata = { title: '서비스 관리 | SVC' };

export default function SvcHome() {
  return (
    <div className="p-8">
      <h1 className="text-lg font-bold text-zinc-900">서비스 관리</h1>
      <p className="mt-2 text-sm text-zinc-500">좌측 메뉴에서 화면을 선택하세요. (권한 있는 메뉴만 표시됩니다.)</p>
    </div>
  );
}
