import { useState, useEffect } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, LabelList,
} from 'recharts'
import { getMonthlySummary, getYearlySummary, getSavings } from '../api/client'
import { EMERGENCY } from '../utils/savingsUtils'

const MONTH_LABELS = ['1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월']

function formatTick(value) {
  if (!value) return '0'
  return Math.round(value / 10000).toLocaleString()
}

function formatBarLabel(value) {
  if (!value) return ''
  return Math.round(value / 10000).toLocaleString()
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 14px', fontSize: 13, boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
      <p style={{ margin: '0 0 6px', fontWeight: 600, color: 'var(--text-primary)' }}>{label}</p>
      {payload.map((p) => (
        <p key={p.name} style={{ margin: '2px 0', color: p.fill }}>
          {p.name}: {p.value.toLocaleString()}원
        </p>
      ))}
    </div>
  )
}

// 적금 기록(비상금 제외)을 keyFn이 돌려주는 키별로 합산한다. keyFn이 null을 돌려주면 제외.
function sumSavings(groups, keyFn) {
  const out = {}
  groups.forEach((group) => {
    if (group.name === EMERGENCY) return
    group.records.forEach((r) => {
      const [y, m, d] = r.date.split('-').map((v) => parseInt(v, 10))
      const key = keyFn(y, m, d)
      if (key == null) return
      out[key] = (out[key] || 0) + Number(r.amount)
    })
  })
  return out
}

export default function PeriodChart({ period, year, month, transactions }) {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)

  const [savingsGroups, setSavingsGroups] = useState([])

  useEffect(() => {
    getSavings().then((res) => setSavingsGroups(res.data)).catch(() => setSavingsGroups([]))
  }, [])

  useEffect(() => {
    if (period === 'daily') {
      const savingsByDay = sumSavings(savingsGroups, (y, m, d) => (y === year && m === month ? d : null))
      const byDay = {}
      const ensure = (day) => (byDay[day] ??= { income: 0, expense: 0, savings: 0 })
      transactions.forEach((tx) => {
        const v = ensure(parseInt(tx.date.split('-')[2], 10))
        if (tx.type === 'income') v.income += Number(tx.amount)
        else v.expense += Number(tx.amount)
      })
      Object.entries(savingsByDay).forEach(([day, amt]) => { ensure(Number(day)).savings += amt })
      setData(
        Object.entries(byDay)
          .sort(([a], [b]) => Number(a) - Number(b))
          .map(([day, v]) => ({ label: `${day}일`, ...v }))
      )
    } else if (period === 'monthly') {
      setLoading(true)
      getMonthlySummary(year)
        .then((res) => {
          const savingsByMonth = sumSavings(savingsGroups, (y, m) => (y === year ? m : null))
          setData(
            res.data.map((item) => ({
              label: MONTH_LABELS[item.month - 1],
              income: item.income,
              expense: item.expense,
              savings: savingsByMonth[item.month] || 0,
            }))
          )
        })
        .finally(() => setLoading(false))
    } else {
      setLoading(true)
      getYearlySummary()
        .then((res) => {
          const savingsByYear = sumSavings(savingsGroups, (y) => y)
          const byYear = {}
          res.data.forEach((item) => { byYear[item.year] = { income: item.income, expense: item.expense, savings: 0 } })
          Object.entries(savingsByYear).forEach(([y, amt]) => {
            (byYear[y] ??= { income: 0, expense: 0, savings: 0 }).savings = amt
          })
          setData(
            Object.entries(byYear)
              .sort(([a], [b]) => Number(a) - Number(b))
              .map(([y, v]) => ({ label: `${y}년`, ...v }))
          )
        })
        .finally(() => setLoading(false))
    }
  }, [period, year, month, transactions, savingsGroups])

  if (loading) return <div className="loading-msg">불러오는 중...</div>
  if (data.length === 0) return <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '32px 0', fontSize: 14 }}>데이터가 없습니다.</div>

  return (
    <div style={{ position: 'relative' }}>
      <span style={{ position: 'absolute', top: 0, right: 8, fontSize: 11, color: 'var(--text-muted)' }}>[만원]</span>
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={data} margin={{ top: 24, right: 8, left: 0, bottom: 0 }} barGap={2}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={formatTick} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} width={40} />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 13, color: 'var(--text-secondary)' }} />
          <Bar dataKey="income" name="수입" fill="#22c55e" radius={[4, 4, 0, 0]} maxBarSize={32}>
            <LabelList dataKey="income" position="top" formatter={formatBarLabel} style={{ fontSize: 10, fill: '#16a34a' }} />
          </Bar>
          <Bar dataKey="expense" name="지출" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={32}>
            <LabelList dataKey="expense" position="top" formatter={formatBarLabel} style={{ fontSize: 10, fill: '#dc2626' }} />
          </Bar>
          <Bar dataKey="savings" name="적금" fill="#4f86f7" radius={[4, 4, 0, 0]} maxBarSize={32}>
            <LabelList dataKey="savings" position="top" formatter={formatBarLabel} style={{ fontSize: 10, fill: '#2563eb' }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
