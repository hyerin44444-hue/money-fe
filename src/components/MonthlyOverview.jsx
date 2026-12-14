import { useState, useEffect } from 'react'
import dayjs from 'dayjs'
import { getMonthlySummary, getSavings } from '../api/client'
import { EMERGENCY } from '../utils/savingsUtils'

const fmt = (n) => {
  if (!n) return '0'
  if (n >= 100000000) return `${(n / 100000000).toFixed(1)}억`
  if (n >= 10000) return `${Math.round(n / 10000).toLocaleString()}만`
  return n.toLocaleString()
}

// 이번 달을 마지막 칸으로 하는 최근 12개월 (예: 2027년 1월이면 2026.02 ~ 2027.01)
export default function MonthlyOverview({ year, currentMonth }) {
  const [rows, setRows] = useState([])
  const today = dayjs()
  const endYear = today.year()
  const endMonth = today.month() + 1
  const window12 = Array.from({ length: 12 }, (_, i) => {
    const d = dayjs(`${endYear}-${endMonth}-01`).subtract(11 - i, 'month')
    return { year: d.year(), month: d.month() + 1 }
  })
  const startYear = window12[0].year

  useEffect(() => {
    const years = [...new Set(window12.map((w) => w.year))]
    Promise.all([...years.map((y) => getMonthlySummary(y)), getSavings()]).then((results) => {
      const savingsRes = results.pop()
      const key = (y, m) => `${y}-${m}`

      const summaryByKey = {}
      results.forEach((res) => res.data.forEach((item) => { summaryByKey[key(item.year, item.month)] = item }))

      // 월별 적금 합산
      const savingsByKey = {}
      const emergencyByKey = {}
      savingsRes.data.forEach((group) => {
        const target = group.name === EMERGENCY ? emergencyByKey : savingsByKey
        group.records.forEach((r) => {
          const [y, m] = r.date.split('-').map((v) => parseInt(v, 10))
          target[key(y, m)] = (target[key(y, m)] || 0) + Number(r.amount)
        })
      })

      setRows(
        window12.map(({ year: y, month: m }) => ({
          year: y,
          month: m,
          income: summaryByKey[key(y, m)]?.income || 0,
          expense: summaryByKey[key(y, m)]?.expense || 0,
          savings: savingsByKey[key(y, m)] || 0,
          emergency: emergencyByKey[key(y, m)] || 0,
        }))
      )
    })
  }, [endYear, endMonth])

  const totalIncome = rows.reduce((s, r) => s + (r.income || 0), 0)
  const totalExpense = rows.reduce((s, r) => s + (r.expense || 0), 0)
  const totalSavings = rows.reduce((s, r) => s + (r.savings || 0), 0)
  const totalEmergency = rows.reduce((s, r) => s + (r.emergency || 0), 0)
  const fmtWon = (n) => `${Number(n).toLocaleString('ko-KR')}원`

  return (
    <div className="card card-section">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)' }}>
          월별 현황
          <span style={{ marginLeft: 6, fontSize: 12, fontWeight: 500, color: 'var(--text-muted)' }}>
            {String(startYear).slice(2)}.{String(window12[0].month).padStart(2, '0')} ~ {String(endYear).slice(2)}.{String(endMonth).padStart(2, '0')}
          </span>
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
          <span>
            수입 <span style={{ fontWeight: 700, color: 'var(--green)' }}>{fmtWon(totalIncome)}</span>
          </span>
          <span style={{ color: 'var(--text-muted)' }}>·</span>
          <span>
            지출 <span style={{ fontWeight: 700, color: 'var(--red)' }}>{fmtWon(totalExpense)}</span>
            {totalIncome > 0 && totalExpense > 0 && (
              <span style={{ fontSize: 11, color: 'var(--red)', opacity: 0.8, marginLeft: 3 }}>
                ({Math.round(totalExpense / totalIncome * 100)}%)
              </span>
            )}
          </span>
          <span style={{ color: 'var(--text-muted)' }}>·</span>
          <span>
            적금 <span style={{ fontWeight: 700, color: '#4f86f7' }}>{fmtWon(totalSavings)}</span>
            {totalIncome > 0 && totalSavings > 0 && (
              <span style={{ fontSize: 11, color: '#4f86f7', opacity: 0.8, marginLeft: 3 }}>
                ({Math.round(totalSavings / totalIncome * 100)}%)
              </span>
            )}
          </span>
          {totalEmergency !== 0 && (
            <>
              <span style={{ color: 'var(--text-muted)' }}>·</span>
              <span>
                비상금 <span style={{ fontWeight: 700, color: '#d97706' }}>{fmtWon(totalEmergency)}</span>
              </span>
            </>
          )}
        </div>
      </div>
      <div className="monthly-grid">
        {rows.map((r, i) => {
          // 대시보드에서 선택한 달을 강조
          const isCurrentMonth = r.month === currentMonth && r.year === year
          const hasData = r.income > 0 || r.expense > 0 || r.savings > 0 || r.emergency !== 0
          return (
            <div
              key={`${r.year}-${r.month}`}
              className={`monthly-cell${isCurrentMonth ? ' monthly-cell-current' : ''}`}
              style={{ background: isCurrentMonth ? '#fff5f2' : hasData ? '#fff' : '#fafafa' }}
            >
              <p className="monthly-cell-month">
                {(i === 0 || r.month === 1) && <span style={{ fontSize: 10, fontWeight: 500, marginRight: 3 }}>{String(r.year).slice(2)}년</span>}
                {r.month}월
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div className="monthly-cell-row">
                  <span>수입</span>
                  <span style={{ color: r.income > 0 ? 'var(--green)' : 'var(--text-muted)' }}>{fmt(r.income)}</span>
                </div>
                <div className="monthly-cell-row">
                  <span>지출</span>
                  <span style={{ color: r.expense > 0 ? 'var(--red)' : 'var(--text-muted)' }}>
                    {fmt(r.expense)}
                    {r.income > 0 && r.expense > 0 && (
                      <span style={{ fontSize: 10, color: 'var(--red)', opacity: 0.75, marginLeft: 3 }}>
                        {Math.round(r.expense / r.income * 100)}%
                      </span>
                    )}
                  </span>
                </div>
                <div className="monthly-cell-row">
                  <span>적금</span>
                  <span style={{ color: r.savings > 0 ? '#4f86f7' : 'var(--text-muted)' }}>
                    {fmt(r.savings)}
                    {r.income > 0 && r.savings > 0 && (
                      <span style={{ fontSize: 10, color: '#4f86f7', opacity: 0.75, marginLeft: 3 }}>
                        {Math.round(r.savings / r.income * 100)}%
                      </span>
                    )}
                  </span>
                </div>
                {r.emergency !== 0 && (
                  <div className="monthly-cell-row">
                    <span>비상금</span>
                    <span style={{ color: '#d97706' }}>{fmt(r.emergency)}</span>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
