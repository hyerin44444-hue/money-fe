// 월결산 텍스트 파서
// 예)
//   수입
//   월급 4000만원
//   상여 300만원
//
//   지출
//   통신 20만원
//   식비 10만원
//
// - 금액이 없는 줄 → 섹션 제목 (수입 / 지출 / 그 외 아무 이름)
// - "항목 금액" 줄 → 해당 섹션의 항목. 금액은 4000만원, 1억 2000만, 2만5천원, 15,000원, 50000 모두 가능

const UNITS = { 억: 1e8, 천만: 1e7, 백만: 1e6, 만: 1e4, 천: 1e3 }
const NUM = String.raw`\d[\d,]*(?:\.\d+)?`
const UNIT = '(?:억|천만|백만|만|천)'
// 줄 끝의 금액: 단위가 붙은 덩어리 여러 개(1억 2000만) + 마지막 덩어리, 뒤에 "원" 선택
const AMOUNT_RE = new RegExp(String.raw`(?:^|\s)((?:${NUM}\s*${UNIT}\s*)*${NUM}\s*${UNIT}?)\s*원?\s*$`)

export function parseKoreanAmount(str) {
  const s = str.replace(/,/g, '').replace(/\s+/g, '').replace(/원$/, '')
  let total = 0
  const re = /(\d+(?:\.\d+)?)(억|천만|백만|만|천)?/g
  let m
  while ((m = re.exec(s))) total += parseFloat(m[1]) * (m[2] ? UNITS[m[2]] : 1)
  return Math.round(total)
}

export function sectionKind(title) {
  if (/수입/.test(title)) return 'income'
  if (/지출|소비|비용/.test(title)) return 'expense'
  if (/저축|적금|저금/.test(title)) return 'savings'
  return 'other'
}

export function parseSettlement(text) {
  const sections = []
  let current = null
  const ensure = (title) => {
    current = { title, kind: sectionKind(title), items: [], notes: [], total: 0 }
    sections.push(current)
  }

  for (const raw of (text || '').split('\n')) {
    const line = raw.trim().replace(/^[-•*·]\s*/, '')
    if (!line) continue
    const m = line.match(AMOUNT_RE)
    if (!m) {
      // 금액 없는 줄 = 섹션 제목 ("[수입]", "## 지출", "수입:" 같은 꾸밈은 떼어냄)
      ensure(line.replace(/^#+\s*/, '').replace(/^\[(.*)\]$/, '$1').replace(/[:：]\s*$/, '').trim())
      continue
    }
    if (!current) ensure('기타')
    const name = line.slice(0, m.index).trim().replace(/[:：]$/, '').trim() || '(항목)'
    const amount = parseKoreanAmount(m[1])
    current.items.push({ name, amount })
    current.total += amount
  }

  // 항목이 하나도 없는 제목은 바로 앞 섹션의 메모로 돌린다 (설명 문장 등)
  const result = []
  for (const s of sections) {
    if (s.items.length === 0 && result.length > 0 && s.kind === 'other') result[result.length - 1].notes.push(s.title)
    else result.push(s)
  }

  const sum = (kind) => result.filter((s) => s.kind === kind).reduce((t, s) => t + s.total, 0)
  const income = sum('income')
  const expense = sum('expense')
  return { sections: result, income, expense, balance: income - expense }
}
