const chipStyle = { padding: '4px 12px', fontSize: 12 }

const toggle = (set, name) => {
  const next = new Set(set)
  next.has(name) ? next.delete(name) : next.add(name)
  return next
}

/**
 * 카테고리 다중 선택 필터
 * selectedParents / selectedSubs: Set<string> (비어 있으면 '전체')
 */
export default function CategoryFilter({
  parentOptions, categories, selectedParents, setSelectedParents, selectedSubs, setSelectedSubs,
}) {
  const sortByOrder = (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)

  const toggleParent = (name) => {
    if (selectedParents.has(name)) {
      const childNames = categories.filter((c) => c.parent === name).map((c) => c.name)
      setSelectedSubs(new Set([...selectedSubs].filter((n) => !childNames.includes(n))))
    }
    setSelectedParents(toggle(selectedParents, name))
  }

  const clearSubsOf = (parent) => {
    const childNames = categories.filter((c) => c.parent === parent).map((c) => c.name)
    setSelectedSubs(new Set([...selectedSubs].filter((n) => !childNames.includes(n))))
  }

  const clearAll = () => { setSelectedParents(new Set()); setSelectedSubs(new Set()) }

  return (
    <>
      <div>
        <p style={{ margin: '0 0 6px', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>
          카테고리 <span style={{ fontWeight: 400 }}>(여러 개 선택 가능)</span>
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <button onClick={clearAll}
            className={`btn ${selectedParents.size === 0 ? 'primary' : 'secondary'}`}
            style={chipStyle}>전체</button>
          {parentOptions.map((p) => (
            <button key={p.name} onClick={() => toggleParent(p.name)}
              className={`btn ${selectedParents.has(p.name) ? 'primary' : 'secondary'}`}
              style={chipStyle}>
              {p.name}{categories.some((c) => c.parent === p.name) ? ' ▾' : ''}
            </button>
          ))}
        </div>
      </div>

      {parentOptions.filter((p) => selectedParents.has(p.name)).map((p) => {
        const subs = categories.filter((c) => c.parent === p.name).sort(sortByOrder)
        if (subs.length === 0) return null
        const hasSubChosen = subs.some((s) => selectedSubs.has(s.name))
        return (
          <div key={p.name} style={{ background: 'var(--bg)', borderRadius: 8, padding: '10px 12px' }}>
            <p style={{ margin: '0 0 6px', fontSize: 11, fontWeight: 600, color: 'var(--accent)', letterSpacing: '0.04em' }}>└ {p.name} 세부</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <button onClick={() => clearSubsOf(p.name)}
                className={`btn ${!hasSubChosen ? 'primary' : 'secondary'}`}
                style={chipStyle}>전체</button>
              {subs.map((s) => (
                <button key={s.name} onClick={() => setSelectedSubs(toggle(selectedSubs, s.name))}
                  className={`btn ${selectedSubs.has(s.name) ? 'primary' : 'secondary'}`}
                  style={chipStyle}>{s.name}</button>
              ))}
            </div>
          </div>
        )
      })}
    </>
  )
}
