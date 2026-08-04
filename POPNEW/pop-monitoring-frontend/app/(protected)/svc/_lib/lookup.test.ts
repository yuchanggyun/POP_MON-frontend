import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchCombo, fetchLookup, fetchSiasClass } from "./lookup";

function mockFetch(body: unknown, ok = true, status = 200) {
  const spy = vi.fn().mockResolvedValue({
    ok,
    status,
    json: () => Promise.resolve(body),
  } as Response);
  vi.stubGlobal("fetch", spy);
  return spy;
}

afterEach(() => vi.unstubAllGlobals());

describe("fetchLookup", () => {
  it("봉투 {data:{items}} 를 파싱하고 seq/name 을 복원한다", async () => {
    const spy = mockFetch({
      success: true,
      data: { items: [{ seq: 5, name: "생산부", extra: { code: "P" } }] },
    });
    const rows = await fetchLookup("dept", "생산");
    expect(rows).toEqual([{ seq: 5, name: "생산부", extra: { code: "P" } }]);
    // keyword 가 쿼리스트링에 반영된다
    expect(String(spy.mock.calls[0][0])).toContain("/api/svc/lookup/dept?keyword=");
  });

  it("문자열 seq 는 숫자로 복원, name=null 허용, 비수치 seq 행은 제거(복원력)", async () => {
    mockFetch({
      data: {
        items: [
          { seq: "42", name: null },
          { seq: "abc", name: "버릴행" },
        ],
      },
    });
    const rows = await fetchLookup("unit");
    expect(rows).toEqual([{ seq: 42, name: null }]);
  });

  it("lot 은 param1(ItemSeq) 을 쿼리에 싣는다", async () => {
    const spy = mockFetch({ data: { items: [] } });
    await fetchLookup("lot", "", { param1: 777 });
    expect(String(spy.mock.calls[0][0])).toContain("param1=777");
  });

  it("HTTP 오류는 봉투 error.message 로 throw", async () => {
    mockFetch({ error: { message: "부패 데이터" } }, false, 500);
    await expect(fetchLookup("cust")).rejects.toThrow("부패 데이터");
  });

  it("items 누락/형식불일치는 빈 배열 복원(throw 아님)", async () => {
    mockFetch({ data: { items: "not-array" } });
    const rows = await fetchLookup("emp");
    expect(rows).toEqual([]);
  });
});

describe("fetchCombo", () => {
  it("table/major 를 쿼리에 싣는다", async () => {
    const spy = mockFetch({ data: { items: [{ seq: 1, name: "A" }] } });
    const rows = await fetchCombo("U", 320);
    expect(rows).toEqual([{ seq: 1, name: "A" }]);
    const url = String(spy.mock.calls[0][0]);
    expect(url).toContain("/api/svc/lookup/combo?");
    expect(url).toContain("table=U");
    expect(url).toContain("major=320");
  });
});

describe("fetchSiasClass", () => {
  it("level=1 은 parent 없이 호출", async () => {
    const spy = mockFetch({ data: { items: [] } });
    await fetchSiasClass(1);
    const url = String(spy.mock.calls[0][0]);
    expect(url).toContain("level=1");
    expect(url).not.toContain("parent=");
  });

  it("level=2 는 parent 를 싣는다", async () => {
    const spy = mockFetch({ data: { items: [] } });
    await fetchSiasClass(2, 9);
    expect(String(spy.mock.calls[0][0])).toContain("parent=9");
  });
});
