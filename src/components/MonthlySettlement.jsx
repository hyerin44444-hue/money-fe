import { useState, useEffect } from 'react'
import { getSettlement, saveSettlement } from '../api/client'
import { parseSettlement } from '../utils/settlementParser'

const PLACEHOLDER = `수입
월급 4000만원
상여 300만원

지출
통신 20만원
식비 10만원`

const KIND_STYLE = {
  income: { color: '#1d4ed8', bg: '#eff6ff', border: '#bfdbfe', sign: '+' },
  expense: { color: '#dc2626', bg: '#fef2f2', border: '#fecaca', sign: '-' },
  other: { color: 'var(--text-primary)', bg: 'var(--bg)', border: 'var(--border)', sign: '' },
}

const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`
// 만원 단위 보조 표기 (4000만, 1.2억)
const short = (n) => {
  const a = Math.abs(n)
  if (a >= 1e8) return `${(n / 1e8).toFixed(a % 1e8 === 0 ? 0 : 1)}억`
  if (a >= 1e4) return `${Math.round(n / 1e4).toLocaleString()}만`
  return n.toLocaleString()
}

export default function MonthlySettlement({ year, month }) {
  const [text, setText] = useState('')
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [updatedAt, setUpdatedAt] = useState('')

  useEffect(() => {
    setLoading(true); setError(null); setEditing(false)
    getSettlement(year, month)
      .then((res) => {
        setText(res.data.text || '')
        setUpdatedAt(res.data.updated_at || '')
        if (!res.data.text) { setDraft(''); setEditing(true) }
      })
      .catch(() => setError('월결산을 불러오지 못했습니다.'))
      .finally(() => setLoading(false))
  }, [year, month])

  const handleSave = async () => {
    setSaving(true); setError(null)
    try {
      const res = await saveSettlement({ year, month, text: draft })
      setText(res.data.text)
      setUpdatedAt(res.data.updated_at || '')
      setEditing(false)
    } catch {
      setError('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setSaving(false)
    }
  }

  const startEdit = () => { setDraft(text); setEditing(true) }
  const parsed = parseSettlement(editing ? draft : text)
  const hasItems = parsed.sections.some((s) => s.items.length > 0)

  if (loading) return <div className="loading-msg">불러오는 중...</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && <div className="error-msg">{error}</div>}

      {/* 요약 */}
      {hasItems && (
        <div className="card card-section" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, textAlign: 'center' }}>
          {[
            ['수입', parsed.income, '#1d4ed8'],
            ['지출', parsed.expense, '#dc2626'],
            ['잔액', parsed.balance, parsed.balance >= 0 ? '#16a34a' : '#dc2626'],
          ].map(([label, value, color]) => (
            <div key={label}>
              <p style={{ margin: '0 0 4px', fontSize: 12, color: 'var(--text-muted)' }}>{label}</p>
              <p style={{ margin: 0, fontSize: 18, fontWeight: 800, color }}>{short(value)}</p>
              <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--text-muted)' }}>{won(value)}</p>
            </div>
          ))}
        </div>
      )}

      {/* 작성 */}
      {editing && (
        <div className="card card-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h2 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)' }}>{year}년 {month}월 결산 작성</h2>
          </div>
          <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--text-muted)' }}>
            "수입", "지출" 같은 제목 줄 아래에 <strong>항목 금액</strong>을 한 줄씩 적으세요. (4000만원, 1억 2000만, 15,000원 모두 가능)
          </p>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={PLACEHOLDER}
            rows={14}
            style={{ width: '100%', boxSizing: 'border-box', padding: 12, fontSize: 14, lineHeight: 1.6, border: '1px solid var(--border)', borderRadius: 8, fontFamily: 'inherit', resize: 'vertical' }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
            {text && <button className="btn secondary" onClick={() => setEditing(false)} disabled={saving}>취소</button>}
            <button className="btn primary" onClick={handleSave} disabled={saving}>{saving ? '저장 중...' : '저장'}</button>
          </div>
        </div>
      )}

      {/* 결산 화면 (작성 중에는 미리보기) */}
      {hasItems && (
        <div className="card card-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)' }}>
              {year}년 {month}월 결산{editing && <span style={{ marginLeft: 6, fontSize: 12, fontWeight: 500, color: 'var(--text-muted)' }}>미리보기</span>}
            </h2>
            {!editing && <button className="btn secondary" style={{ padding: '4px 12px', fontSize: 13 }} onClick={startEdit}>✏️ 수정</button>}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
            {parsed.sections.filter((s) => s.items.length > 0).map((s, i) => {
              const st = KIND_STYLE[s.kind]
              return (
                <div key={i} style={{ background: st.bg, border: `1px solid ${st.border}`, borderRadius: 10, padding: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
                    <span style={{ fontWeight: 700, fontSize: 15, color: st.color }}>{s.title}</span>
                    <span style={{ fontWeight: 800, fontSize: 15, color: st.color }}>{st.sign}{won(s.total)}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {s.items.map((it, j) => {
                      const pct = s.total > 0 ? (it.amount / s.total) * 100 : 0
                      return (
                        <div key={j}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                            <span style={{ color: 'var(--text-primary)' }}>{it.name}</span>
                            <span style={{ fontWeight: 600 }}>
                              {won(it.amount)}
                              <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>{pct.toFixed(0)}%</span>
                            </span>
                          </div>
                          <div style={{ height: 4, background: 'rgba(0,0,0,0.06)', borderRadius: 4, overflow: 'hidden', marginTop: 3 }}>
                            <div style={{ width: `${pct}%`, height: '100%', background: st.color, opacity: 0.6 }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  {s.notes.length > 0 && (
                    <div style={{ marginTop: 10, paddingTop: 8, borderTop: `1px dashed ${st.border}`, fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
                      {s.notes.join('\n')}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {!editing && updatedAt && (
            <p style={{ margin: '12px 0 0', fontSize: 11, color: 'var(--text-muted)', textAlign: 'right' }}>
              마지막 수정 {updatedAt.slice(0, 16).replace('T', ' ')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
