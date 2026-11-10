import { useState, useEffect } from 'react'
import {
  getCategories,
  getFixedExpenses, createFixedExpense, updateFixedExpense, deleteFixedExpense, reorderFixedExpenses,
} from '../api/client'
import Select from '../components/Select'

export default function FixedExpensePage() {
  const [categories, setCategories] = useState([])
  const [fixedList, setFixedList] = useState([])
  const [fixedForm, setFixedForm] = useState({ name: '', amount: '', category: '', day: 1, group_name: '' })
  const [fixedError, setFixedError] = useState('')
  const [submittingFixed, setSubmittingFixed] = useState(false)
  const [editingFixed, setEditingFixed] = useState(null)
  const [submittingEdit, setSubmittingEdit] = useState(false)
  const [dragId, setDragId] = useState(null)
  const [overId, setOverId] = useState(null)

  const fetchAll = async () => {
    const [catRes, fixRes] = await Promise.all([getCategories(), getFixedExpenses()])
    setCategories(catRes.data.filter((c) => c.type === 'expense'))
    setFixedList(fixRes.data)
  }

  const categoryOptions = (() => {
    const sortByOrder = (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
    const parents = categories.filter((c) => !c.parent).sort(sortByOrder)
    const result = []
    parents.forEach((p) => {
      result.push({ value: p.name, label: p.name })
      categories.filter((c) => c.parent === p.name).sort(sortByOrder).forEach((s) => {
        result.push({ value: s.name, label: `└ ${s.name}` })
      })
    })
    return result
  })()

  useEffect(() => { fetchAll() }, [])

  const handleAddFixed = async (e) => {
    e.preventDefault()
    if (!fixedForm.name.trim() || !fixedForm.amount || !fixedForm.category) {
      setFixedError('모든 항목을 입력해주세요.')
      return
    }
    setFixedError('')
    setSubmittingFixed(true)
    try {
      await createFixedExpense({
        name: fixedForm.name.trim(),
        amount: parseFloat(fixedForm.amount),
        category: fixedForm.category,
        day: parseInt(fixedForm.day),
        group_name: fixedForm.group_name.trim(),
      })
      setFixedForm({ name: '', amount: '', category: '', day: 1, group_name: '' })
      await fetchAll()
    } catch (e) {
      setFixedError(e.response?.data?.detail || '추가 실패')
    } finally { setSubmittingFixed(false) }
  }

  const handleDeleteFixed = async (id, name) => {
    if (!confirm(`"${name}" 항목을 삭제하시겠습니까?`)) return
    await deleteFixedExpense(id)
    await fetchAll()
  }

  const handleUpdateFixed = async (e) => {
    e.preventDefault()
    if (!editingFixed.name.trim() || !editingFixed.amount || !editingFixed.category) return
    setSubmittingEdit(true)
    try {
      await updateFixedExpense(editingFixed.id, {
        name: editingFixed.name.trim(),
        amount: parseFloat(editingFixed.amount),
        category: editingFixed.category,
        day: parseInt(editingFixed.day),
        group_name: (editingFixed.group_name || '').trim(),
      })
      setEditingFixed(null)
      await fetchAll()
    } finally { setSubmittingEdit(false) }
  }

  // 직접 입력한 그룹명. 비어 있으면 '미분류'
  const groupOf = (f) => (f.group_name || '').trim() || '미분류'

  // 그룹은 목록에 처음 나온 순서대로
  const groups = (() => {
    const map = new Map()
    fixedList.forEach((f) => {
      const key = groupOf(f)
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(f)
    })
    return [...map.entries()].map(([name, items]) => ({ name, items, total: items.reduce((s, f) => s + f.amount, 0) }))
  })()

  const groupNames = groups.map((g) => g.name).filter((n) => n !== '미분류')

  // 같은 그룹 안에서만 순서를 바꾼다
  const handleDrop = async (targetId) => {
    const dragged = fixedList.find((f) => f.id === dragId)
    const target = fixedList.find((f) => f.id === targetId)
    setDragId(null)
    setOverId(null)
    if (!dragged || !target || dragged.id === target.id) return
    const group = groupOf(dragged)
    if (groupOf(target) !== group) return

    const members = fixedList.filter((f) => groupOf(f) === group)
    const from = members.findIndex((f) => f.id === dragged.id)
    const to = members.findIndex((f) => f.id === target.id)
    const reorderedMembers = [...members]
    const [moved] = reorderedMembers.splice(from, 1)
    reorderedMembers.splice(to, 0, moved)

    // 전체 목록에서 이 대메뉴 자리만 새 순서로 채워 넣는다
    let k = 0
    const reordered = fixedList.map((f) => (groupOf(f) === group ? reorderedMembers[k++] : f))
    setFixedList(reordered)

    try {
      await reorderFixedExpenses(reordered.map((f) => f.id))
    } catch {
      alert('순서 저장 실패')
    }
    await fetchAll()
  }

  const totalFixed = fixedList.reduce((s, f) => s + f.amount, 0)

  return (
    <div className="page">
      <div className="settings-card">
        <h2 className="settings-section-title">
          고정비 관리
          <span className="category-count">매월 {totalFixed.toLocaleString('ko-KR')}원</span>
        </h2>
        <p className="settings-desc">매달 자동으로 나가는 항목을 등록해두면 내역에서 한번에 반영할 수 있습니다. 그룹명을 직접 입력하면 같은 그룹끼리 묶어 합계를 보여주고, 항목은 끌어서 순서를 바꿀 수 있어요.</p>

        <datalist id="fixed-group-names">
          {groupNames.map((n) => <option key={n} value={n} />)}
        </datalist>
        <form className="fixed-form" onSubmit={handleAddFixed}>
          <input
            type="text"
            list="fixed-group-names"
            placeholder="그룹 (예: 구독)"
            value={fixedForm.group_name}
            onChange={(e) => setFixedForm((p) => ({ ...p, group_name: e.target.value }))}
            style={{ width: 110 }}
          />
          <input
            type="text"
            placeholder="항목명 (예: 넷플릭스)"
            value={fixedForm.name}
            onChange={(e) => setFixedForm((p) => ({ ...p, name: e.target.value }))}
          />
          <input
            type="number"
            placeholder="금액"
            value={fixedForm.amount}
            onChange={(e) => setFixedForm((p) => ({ ...p, amount: e.target.value }))}
            min="0"
          />
          <div style={{ width: 150 }}>
            <Select
              value={fixedForm.category}
              onChange={(v) => setFixedForm((p) => ({ ...p, category: v }))}
              options={categoryOptions}
              placeholder="카테고리"
            />
          </div>
          <div className="day-input">
            <span>매월</span>
            <input
              type="number"
              value={fixedForm.day}
              onChange={(e) => setFixedForm((p) => ({ ...p, day: e.target.value }))}
              min="1" max="28"
              style={{ width: 52 }}
            />
            <span>일</span>
          </div>
          <button type="submit" className="btn primary" disabled={submittingFixed}>
            {submittingFixed ? '추가 중...' : '+ 추가'}
          </button>
        </form>
        {fixedError && <p className="settings-error">{fixedError}</p>}

        <div className="fixed-list">
          {fixedList.length === 0 && <p className="empty-small">등록된 고정비 항목이 없습니다.</p>}
          {groups.map((g) => (
            <div key={g.name} className="fixed-group">
              <div className="fixed-group-header">
                <span className="fixed-group-name">{g.name}</span>
                <span className="fixed-group-total">{g.items.length}건 · {g.total.toLocaleString('ko-KR')}원</span>
              </div>
              {g.items.map((f) => (
            <div
              key={f.id}
              draggable={editingFixed?.id !== f.id}
              onDragStart={() => setDragId(f.id)}
              onDragOver={(e) => { e.preventDefault(); if (dragId && overId !== f.id) setOverId(f.id) }}
              onDrop={(e) => { e.preventDefault(); handleDrop(f.id) }}
              onDragEnd={() => { setDragId(null); setOverId(null) }}
              className={`fixed-drag-row${dragId === f.id ? ' dragging' : ''}${overId === f.id && dragId !== f.id ? ' drag-over' : ''}`}
            >
              {editingFixed?.id === f.id ? (
                <form className="fixed-form" onSubmit={handleUpdateFixed} style={{ background: '#f0f4ff', borderRadius: 8, padding: '10px 12px' }}>
                  <input
                    type="text"
                    list="fixed-group-names"
                    value={editingFixed.group_name || ''}
                    onChange={(e) => setEditingFixed((p) => ({ ...p, group_name: e.target.value }))}
                    placeholder="그룹"
                    style={{ width: 110 }}
                  />
                  <input
                    type="text"
                    value={editingFixed.name}
                    onChange={(e) => setEditingFixed((p) => ({ ...p, name: e.target.value }))}
                    placeholder="항목명"
                  />
                  <input
                    type="number"
                    value={editingFixed.amount}
                    onChange={(e) => setEditingFixed((p) => ({ ...p, amount: e.target.value }))}
                    placeholder="금액"
                    min="0"
                  />
                  <div style={{ width: 150 }}>
                    <Select
                      value={editingFixed.category}
                      onChange={(v) => setEditingFixed((p) => ({ ...p, category: v }))}
                      options={categoryOptions}
                      placeholder="카테고리"
                    />
                  </div>
                  <div className="day-input">
                    <span>매월</span>
                    <input
                      type="number"
                      value={editingFixed.day}
                      onChange={(e) => setEditingFixed((p) => ({ ...p, day: e.target.value }))}
                      min="1" max="28"
                      style={{ width: 52 }}
                    />
                    <span>일</span>
                  </div>
                  <button type="submit" className="btn primary" disabled={submittingEdit}>
                    {submittingEdit ? '저장 중...' : '저장'}
                  </button>
                  <button type="button" className="btn secondary" onClick={() => setEditingFixed(null)}>취소</button>
                </form>
              ) : (
                <div className="fixed-item">
                  <span className="drag-handle" title="끌어서 순서 변경">⋮⋮</span>
                  <div className="fixed-info">
                    <span className="fixed-name">{f.name}</span>
                    <span className="fixed-meta">{f.category} · 매월 {f.day}일</span>
                  </div>
                  <span className="fixed-amount">-{f.amount.toLocaleString('ko-KR')}원</span>
                  <button className="btn-icon" onClick={() => setEditingFixed({ ...f, amount: String(f.amount) })}>✏️</button>
                  <button className="btn-icon danger" onClick={() => handleDeleteFixed(f.id, f.name)}>🗑️</button>
                </div>
              )}
            </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
