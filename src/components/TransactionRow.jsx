import dayjs from 'dayjs'

export default function TransactionRow({ transaction, onEdit, onDelete, isFixed = false, categories = [] }) {
  const { id, date, type, category, amount, note, is_irregular, from_emergency } = transaction
  const isIncome = type === 'income'

  const parentCat = categories.find((c) => c.name === category)?.parent
  const hasSubs = categories.some((c) => c.parent === category)
  const categoryLabel = parentCat ? `${parentCat}[${category}]` : hasSubs ? `${category}[]` : category

  return (
    <tr className="tx-row">
      <td>{dayjs(date).format('MM.DD')}</td>
      <td>
        <span className={`type-badge ${type}`}>
          {isIncome ? '수입' : '지출'}
        </span>
        {isFixed && (
          <span style={{ marginLeft: 5, fontSize: 11, padding: '2px 6px', borderRadius: 99, background: '#f0f4ff', color: '#4f86f7', fontWeight: 600 }}>
            고정비
          </span>
        )}
        {is_irregular && (
          <span style={{ marginLeft: 5, fontSize: 11, padding: '2px 6px', borderRadius: 99, background: '#fff7ed', color: '#ea580c', fontWeight: 600 }}>
            비정기
          </span>
        )}
        {from_emergency && (
          <span style={{ marginLeft: 5, fontSize: 11, padding: '2px 6px', borderRadius: 99, background: '#fffbeb', color: '#d97706', fontWeight: 600 }}>
            비상금
          </span>
        )}
      </td>
      <td>{categoryLabel}</td>
      <td className="note">
        {note || '-'}
        {/* 모바일에서는 구분 칸을 숨기므로 태그를 메모 옆에 작게 표시 */}
        {(isFixed || is_irregular || from_emergency) && (
          <span className="tx-mobile-tags">
            {isFixed && <span style={{ color: '#4f86f7' }}>고정비</span>}
            {is_irregular && <span style={{ color: '#ea580c' }}>비정기</span>}
            {from_emergency && <span style={{ color: '#d97706' }}>비상금</span>}
          </span>
        )}
      </td>
      <td className={`amount ${type}`}>
        {isIncome ? '+' : '-'}{Number(amount).toLocaleString('ko-KR')}원
      </td>
      <td className="actions">
        <button className="btn-icon" onClick={() => onEdit(transaction)}>✏️</button>
        <button className="btn-icon danger" onClick={() => onDelete(id)}>🗑️</button>
      </td>
    </tr>
  )
}
