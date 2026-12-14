import { useState, useEffect, useRef } from 'react'
import dayjs from 'dayjs'
import { getAllSettlements, saveSettlement } from '../api/client'
import { parseSettlement, parseKoreanAmount } from '../utils/settlementParser'

// ── 데이터 구조 ─────────────────────────────────────────────
// text 컬럼에 JSON으로 저장:
// { version: 2, sections: [
//     { kind: 'income',  title: '수입', groups: [ { id, name: '급여', items: [ { id, name: '월급', amount: 40000000 } ] } ] },
//     { kind: 'expense', title: '지출', groups: [...] },
//     { kind: 'savings', title: '저축', groups: [...] } ] }
// 잔액 = 수입 - 지출 - 저축
// 예전 자유 형식 텍스트로 저장된 달은 읽을 때 자동으로 변환한다.

const newId = () => Math.random().toString(36).slice(2, 10)

const emptyDoc = () => ({
  version: 2,
  sections: [
    { kind: 'income', title: '수입', groups: [] },
    { kind: 'expense', title: '지출', groups: [] },
    { kind: 'savings', title: '저축', groups: [] },
  ],
  memo: '', // 결산 메모 (이번 달 지출이 컸던 이유 등)
})

// 아직 작성하지 않은 달의 기본 구성 (금액은 0, 직접 입력)
const TEMPLATE = {
  income: [
    ['수입', ['월급', '기타수입']],
  ],
  expense: [
    ['생활비', ['주거비', '생활비', '식비', '시현', '교통비', '교육비']],
    ['보험', ['보험']],
    ['통신/렌탈', ['통신', '렌탈']],
    ['용돈', ['시/혜/준', '돌봄']],
    ['경조사', ['']],
  ],
  savings: [
    ['주식', ['']],
  ],
}

const templateDoc = () => {
  const doc = emptyDoc()
  doc.sections.forEach((s) => {
    s.groups = (TEMPLATE[s.kind] || []).map(([name, items]) => ({
      id: newId(), name, items: items.map((n) => ({ id: newId(), name: n, amount: 0 })),
    }))
  })
  return doc
}

function loadDoc(text) {
  if (!text) return templateDoc()
  try {
    const obj = JSON.parse(text)
    if (obj && Array.isArray(obj.sections)) {
      const doc = emptyDoc()
      obj.sections.forEach((s) => {
        const target = doc.sections.find((d) => d.kind === s.kind)
        if (target) target.groups = (s.groups || []).map((g) => ({ ...g, id: g.id || newId(), items: (g.items || []).map((it) => ({ ...it, id: it.id || newId() })) }))
      })
      doc.memo = obj.memo || ''
      return doc
    }
  } catch { /* 예전 텍스트 형식 */ }
  // 예전 자유 형식 → 각 섹션 항목을 "기타"(또는 섹션 제목) 대메뉴 아래로
  const doc = emptyDoc()
  parseSettlement(text).sections.forEach((s) => {
    const target = doc.sections.find((d) => d.kind === s.kind)
    if (!target || s.items.length === 0) return
    const name = /^(수입|지출|저축)$/.test(s.title) ? '기타' : s.title
    target.groups.push({ id: newId(), name, items: s.items.map((it) => ({ id: newId(), name: it.name, amount: it.amount })) })
  })
  return doc
}

const groupTotal = (g) => g.items.reduce((t, it) => t + (Number(it.amount) || 0), 0)
const sectionTotal = (s) => s.groups.reduce((t, g) => t + groupTotal(g), 0)
const docTotals = (doc) => {
  const income = sectionTotal(doc.sections.find((s) => s.kind === 'income'))
  const expense = sectionTotal(doc.sections.find((s) => s.kind === 'expense'))
  const savings = sectionTotal(doc.sections.find((s) => s.kind === 'savings'))
  return { income, expense, savings, balance: income - expense - savings }
}
// 금액이 하나라도 들어가 있어야 "작성됨"으로 본다 (기본 구성만 있는 달은 미작성)
const docHasData = (doc) => doc.sections.some((s) => s.groups.some((g) => g.items.some((it) => Number(it.amount))))
// 저장할 때는 이름·금액이 모두 빈 줄은 뺀다
const cleanDoc = (doc) => ({
  version: 2,
  sections: doc.sections.map((s) => ({
    kind: s.kind, title: s.title,
    groups: s.groups
      .map((g) => ({ ...g, name: g.name.trim(), items: g.items.filter((it) => it.name.trim() || Number(it.amount)).map((it) => ({ ...it, name: it.name.trim() })) }))
      .filter((g) => g.name || g.items.length > 0),
  })),
  memo: (doc.memo || '').trim(),
})

// ── 표시 ───────────────────────────────────────────────────
const KIND = {
  income: { color: '#1d4ed8', bg: '#eff6ff', border: '#bfdbfe', sign: '+' },
  expense: { color: '#dc2626', bg: '#fef2f2', border: '#fecaca', sign: '-' },
  savings: { color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe', sign: '' },
}
const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`
const short = (n) => {
  if (!n) return '0'
  const a = Math.abs(n)
  if (a >= 1e8) return `${(n / 1e8).toFixed(1)}억`
  if (a >= 1e4) return `${Math.round(n / 1e4).toLocaleString()}만`
  return n.toLocaleString()
}
const ymKey = (y, m) => `${y}-${m}`

const plusBtn = (color) => ({
  width: 24, height: 24, borderRadius: 99, border: `1.5px solid ${color}`, background: '#fff', color,
  fontSize: 16, lineHeight: '20px', fontWeight: 700, cursor: 'pointer', padding: 0, flexShrink: 0,
})
const xBtn = {
  width: 22, height: 22, borderRadius: 99, border: 'none', background: 'transparent', color: 'var(--text-muted)',
  fontSize: 15, cursor: 'pointer', padding: 0, flexShrink: 0,
}
const inputStyle = {
  border: '1px solid var(--border)', borderRadius: 6, padding: '5px 8px', fontSize: 13, background: '#fff', minWidth: 0,
}

// 금액 입력: 4000만, 1억 2000만, 15,000 모두 받고, 포커스가 빠지면 숫자로 정리해서 보여준다
function AmountInput({ value, onChange, color }) {
  const fmtVal = (v) => (v ? Number(v).toLocaleString('ko-KR') : '')
  const [s, setS] = useState(fmtVal(value))
  const focused = useRef(false)
  useEffect(() => { if (!focused.current) setS(fmtVal(value)) }, [value])
  return (
    <input
      inputMode="numeric"
      placeholder="금액"
      value={s}
      onFocus={() => { focused.current = true }}
      onChange={(e) => { setS(e.target.value); onChange(parseKoreanAmount(e.target.value)) }}
      onBlur={() => { focused.current = false; setS(fmtVal(value)) }}
      style={{ ...inputStyle, width: 110, textAlign: 'right', fontWeight: 600, color }}
    />
  )
}

export default function MonthlySettlement({ year: initYear, month: initMonth }) {
  const today = dayjs()
  const [sel, setSel] = useState({ year: initYear, month: initMonth })
  // 월 그리드의 마지막 달 (기본: 이번 달). ◀ ▶로 1년씩 이동
  const [gridEnd, setGridEnd] = useState(dayjs(`${today.year()}-${today.month() + 1}-01`))
  const [all, setAll] = useState({}) // 'y-m' → text
  const [doc, setDoc] = useState(emptyDoc())
  const [savedJson, setSavedJson] = useState(JSON.stringify(cleanDoc(emptyDoc())))
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [focusId, setFocusId] = useState(null)
  const [editing, setEditing] = useState(false) // 편집 버튼을 눌렀을 때만 입력 가능

  useEffect(() => {
    getAllSettlements()
      .then((res) => {
        const map = {}
        res.data.forEach((r) => { map[ymKey(r.year, r.month)] = r.text })
        setAll(map)
      })
      .catch((e) => setError(`월결산을 불러오지 못했습니다. ${e.response?.data?.detail || e.message || ''}`))
      .finally(() => setLoading(false))
  }, [])

  // 선택한 달이 바뀌면 그 달 내용을 편집기에 올린다
  useEffect(() => {
    if (loading) return
    const d = loadDoc(all[ymKey(sel.year, sel.month)])
    setDoc(d)
    setSavedJson(JSON.stringify(cleanDoc(d)))
    setEditing(false)
  }, [sel.year, sel.month, loading]) // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = JSON.stringify(cleanDoc(doc)) !== savedJson

  const selectMonth = (y, m) => {
    if (y === sel.year && m === sel.month) return
    if (editing && dirty && !confirm('저장하지 않은 내용이 있습니다. 다른 달로 이동할까요?')) return
    setSel({ year: y, month: m })
  }

  // 확인: 바뀐 게 있으면 저장하고 보기 화면으로
  const handleSave = async () => {
    if (!dirty) { setDoc(loadDoc(all[ymKey(sel.year, sel.month)])); setEditing(false); return }
    setSaving(true); setError(null)
    try {
      const clean = cleanDoc(doc)
      const text = docHasData(clean) || clean.memo ? JSON.stringify(clean) : ''
      await saveSettlement({ year: sel.year, month: sel.month, text })
      setAll((p) => ({ ...p, [ymKey(sel.year, sel.month)]: text }))
      const reloaded = loadDoc(text)
      setDoc(reloaded)
      setSavedJson(JSON.stringify(cleanDoc(reloaded)))
      setEditing(false)
    } catch (e) {
      setError(`저장하지 못했습니다. ${e.response?.data?.detail || e.message || ''}`)
    } finally {
      setSaving(false)
    }
  }

  // ── 편집 함수 ──
  const update = (fn) => setDoc((prev) => { const next = structuredClone(prev); fn(next); return next })
  const sec = (d, kind) => d.sections.find((s) => s.kind === kind)
  const grp = (d, kind, gid) => sec(d, kind).groups.find((g) => g.id === gid)

  const addGroup = (kind) => { const id = newId(); update((d) => sec(d, kind).groups.push({ id, name: '', items: [] })); setFocusId(id) }
  const addItem = (kind, gid) => { const id = newId(); update((d) => grp(d, kind, gid).items.push({ id, name: '', amount: 0 })); setFocusId(id) }
  const removeGroup = (kind, g) => {
    if (g.items.length > 0 && !confirm(`"${g.name || '이름 없음'}"과 소메뉴 ${g.items.length}개를 지울까요?`)) return
    update((d) => { const s = sec(d, kind); s.groups = s.groups.filter((x) => x.id !== g.id) })
  }
  const handleCancel = () => {
    if (dirty && !confirm('수정한 내용을 버릴까요?')) return
    setDoc(loadDoc(all[ymKey(sel.year, sel.month)]))
    setEditing(false)
  }
  const removeItem = (kind, gid, iid) => update((d) => { const g = grp(d, kind, gid); g.items = g.items.filter((x) => x.id !== iid) })

  // ── 월 그리드 ──
  const months = Array.from({ length: 12 }, (_, i) => gridEnd.subtract(11 - i, 'month')).map((d) => ({ year: d.year(), month: d.month() + 1 }))
  const totals = docTotals(doc)

  if (loading) return <div className="loading-msg">불러오는 중...</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && <div className="error-msg">{error}</div>}

      {/* 월 선택 (대시보드 월별 현황과 같은 모양) */}
      <div className="card card-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)' }}>
            월결산
            <span style={{ marginLeft: 6, fontSize: 12, fontWeight: 500, color: 'var(--text-muted)' }}>
              {String(months[0].year).slice(2)}.{String(months[0].month).padStart(2, '0')} ~ {String(months[11].year).slice(2)}.{String(months[11].month).padStart(2, '0')}
            </span>
          </h2>
          <div style={{ display: 'flex', gap: 4 }}>
            <button className="btn secondary" style={{ padding: '2px 10px' }} onClick={() => setGridEnd((d) => d.subtract(12, 'month'))}>◀</button>
            <button className="btn secondary" style={{ padding: '2px 10px' }} onClick={() => setGridEnd((d) => d.add(12, 'month'))}>▶</button>
          </div>
        </div>
        <div className="monthly-grid">
          {months.map(({ year: y, month: m }, i) => {
            const isSel = y === sel.year && m === sel.month
            const text = isSel ? null : all[ymKey(y, m)]
            const d = isSel ? doc : loadDoc(text)
            const t = docTotals(d)
            const has = docHasData(d)
            return (
              <div key={ymKey(y, m)}
                className={`monthly-cell${isSel ? ' monthly-cell-current' : ''}`}
                onClick={() => selectMonth(y, m)}
                style={{ cursor: 'pointer', background: isSel ? '#fff5f2' : has ? '#fff' : '#fafafa' }}>
                <p className="monthly-cell-month">
                  {(i === 0 || m === 1) && <span style={{ fontSize: 10, fontWeight: 500, marginRight: 3 }}>{String(y).slice(2)}년</span>}
                  {m}월
                </p>
                {has ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div className="monthly-cell-row"><span>수입</span><span style={{ color: '#1d4ed8' }}>{short(t.income)}</span></div>
                    <div className="monthly-cell-row"><span>지출</span><span style={{ color: '#dc2626' }}>{short(t.expense)}</span></div>
                    <div className="monthly-cell-row"><span>저축</span><span style={{ color: '#7c3aed' }}>{short(t.savings)}</span></div>
                    <div className="monthly-cell-row"><span>잔액</span><span style={{ color: t.balance >= 0 ? '#16a34a' : '#dc2626' }}>{short(t.balance)}</span></div>
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: 11, color: 'var(--text-muted)' }}>미작성</p>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* 선택한 달 결산 */}
      <div className="card card-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)' }}>{sel.year}년 {sel.month}월 결산</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {editing ? (
              <>
                {dirty && <span style={{ fontSize: 12, color: '#ea580c' }}>저장 안 됨</span>}
                <button className="btn secondary" onClick={handleCancel} disabled={saving}>취소</button>
                <button className="btn primary" onClick={handleSave} disabled={saving}>{saving ? '저장 중...' : '확인'}</button>
              </>
            ) : (
              <button className="btn secondary" onClick={() => setEditing(true)}>✏️ 편집</button>
            )}
          </div>
        </div>

        {/* 요약 */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8, textAlign: 'center', padding: '10px 0 14px', marginBottom: 14, borderBottom: '1px solid var(--border)' }}>
          {[['수입', totals.income, '#1d4ed8'], ['지출', totals.expense, '#dc2626'], ['저축', totals.savings, '#7c3aed'], ['잔액', totals.balance, totals.balance >= 0 ? '#16a34a' : '#dc2626']].map(([label, v, color]) => (
            <div key={label}>
              <p style={{ margin: '0 0 2px', fontSize: 12, color: 'var(--text-muted)' }}>{label}</p>
              <p style={{ margin: 0, fontSize: 17, fontWeight: 800, color }}>{won(v)}</p>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {doc.sections.map((s) => {
            const st = KIND[s.kind]
            const sTotal = sectionTotal(s)
            return (
              <div key={s.kind} style={{ background: st.bg, border: `1px solid ${st.border}`, borderRadius: 10, padding: 12 }}>
                {/* 수입 / 지출 + */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontWeight: 800, fontSize: 15, color: st.color }}>{s.title}</span>
                  {editing && <button style={plusBtn(st.color)} title="대메뉴 추가" onClick={() => addGroup(s.kind)}>+</button>}
                  <span style={{ flex: 1 }} />
                  <span style={{ fontWeight: 800, fontSize: 15, color: st.color }}>{st.sign}{won(sTotal)}</span>
                </div>
                {s.groups.length === 0 && (
                  <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                    {editing ? `+를 눌러 대메뉴(예: ${{ income: '급여', expense: '고정비', savings: '적금' }[s.kind]})를 추가하세요.` : '내역 없음'}
                  </p>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: s.groups.length ? 10 : 0 }}>
                  {s.groups.map((g) => {
                    const gTotal = groupTotal(g)
                    const pct = sTotal > 0 ? (gTotal / sTotal) * 100 : 0
                    return (
                      <div key={g.id} style={{ background: '#fff', borderRadius: 8, border: `1px solid ${st.border}`, padding: '8px 10px' }}>
                        {/* 대메뉴 + */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {editing ? (
                            <>
                              <input
                                value={g.name}
                                placeholder="대메뉴"
                                autoFocus={focusId === g.id}
                                onChange={(e) => update((d) => { grp(d, s.kind, g.id).name = e.target.value })}
                                style={{ ...inputStyle, flex: 1, fontWeight: 700 }}
                              />
                              <button style={plusBtn(st.color)} title="소메뉴 추가" onClick={() => addItem(s.kind, g.id)}>+</button>
                            </>
                          ) : (
                            <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{g.name || '(이름 없음)'}</span>
                          )}
                          <span style={{ minWidth: 90, textAlign: 'right', fontSize: 13, fontWeight: 700, color: st.color, whiteSpace: 'nowrap' }}>
                            {won(gTotal)}
                            <span style={{ marginLeft: 4, fontSize: 10, fontWeight: 500, color: 'var(--text-muted)' }}>{pct.toFixed(0)}%</span>
                          </span>
                          {editing && <button style={xBtn} title="대메뉴 삭제" onClick={() => removeGroup(s.kind, g)}>×</button>}
                        </div>

                        {/* 소메뉴 (항목 + 금액) */}
                        {g.items.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 7, paddingLeft: 14, borderLeft: `2px solid ${st.border}`, marginLeft: 4 }}>
                            {g.items.map((it) => !editing ? (
                              <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, fontSize: 13 }}>
                                <span style={{ color: 'var(--text-secondary)' }}>{it.name || '(항목)'}</span>
                                <span style={{ fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>{won(it.amount || 0)}</span>
                              </div>
                            ) : (
                              <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <input
                                  value={it.name}
                                  placeholder="항목"
                                  autoFocus={focusId === it.id}
                                  onChange={(e) => update((d) => { grp(d, s.kind, g.id).items.find((x) => x.id === it.id).name = e.target.value })}
                                  style={{ ...inputStyle, flex: 1 }}
                                />
                                <AmountInput
                                  value={it.amount}
                                  color={st.color}
                                  onChange={(v) => update((d) => { grp(d, s.kind, g.id).items.find((x) => x.id === it.id).amount = v })}
                                />
                                <button style={xBtn} title="소메뉴 삭제" onClick={() => removeItem(s.kind, g.id, it.id)}>×</button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>

        {/* 메모 */}
        <div style={{ marginTop: 14, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: 12 }}>
          <p style={{ margin: '0 0 8px', fontWeight: 800, fontSize: 15, color: '#b45309' }}>📝 메모</p>
          {editing ? (
            <textarea
              value={doc.memo}
              onChange={(e) => { const v = e.target.value; update((d) => { d.memo = v }) }}
              placeholder="예) 이번 달은 아버님 수술비 때문에 용돈 지출이 컸음"
              rows={4}
              style={{ ...inputStyle, width: '100%', boxSizing: 'border-box', fontSize: 14, lineHeight: 1.6, fontFamily: 'inherit', resize: 'vertical' }}
            />
          ) : doc.memo ? (
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: 'var(--text-primary)', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{doc.memo}</p>
          ) : (
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>메모 없음 · ✏️ 편집에서 적을 수 있어요</p>
          )}
        </div>
      </div>
    </div>
  )
}
