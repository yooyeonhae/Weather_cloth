import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useClothes } from '@/features/closet/queries'
import { useLastWornDates } from '@/features/recommendation/queries'
import type { ClothingCategory } from '@/types/clothing'
import { CATEGORY_LABEL } from '@/types/clothing'

const CATEGORY_ORDER: readonly ClothingCategory[] = ['top', 'bottom', 'outer', 'shoes', 'dress']
const NEGLECTED_LIMIT = 5

/** 등록 현황 대시보드(PRD 6.2 10번). 카테고리별 등록 수 + 오래 추천 안 된 옷. */
export function DashboardSection({ childId }: { childId: string }) {
  const { data: clothes } = useClothes(childId)
  const { data: lastWorn } = useLastWornDates(childId)

  const items = clothes ?? []
  const chartData = CATEGORY_ORDER.map((category) => ({
    category: CATEGORY_LABEL[category],
    count: items.filter((item) => item.category === category).length,
  }))

  const neglected = items
    .filter((item) => item.status === 'available')
    .map((item) => ({ item, lastWornDate: lastWorn?.get(item.id) ?? null }))
    .sort((a, b) => {
      if (a.lastWornDate === b.lastWornDate) return 0
      if (a.lastWornDate === null) return -1
      if (b.lastWornDate === null) return 1
      return a.lastWornDate.localeCompare(b.lastWornDate)
    })
    .slice(0, NEGLECTED_LIMIT)

  return (
    <section className="settings-section">
      <h2 className="settings-section__title">등록 현황</h2>

      <div className="dashboard-chart">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
            <XAxis
              dataKey="category"
              tick={{ fill: 'var(--color-text-muted)', fontSize: 13 }}
              axisLine={{ stroke: 'var(--color-border)' }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: 'var(--color-text-muted)', fontSize: 13 }}
              axisLine={false}
              tickLine={false}
              width={28}
            />
            <Tooltip
              cursor={{ fill: 'var(--color-surface-muted)' }}
              contentStyle={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: 8,
                color: 'var(--color-text)',
              }}
              formatter={(value) => [`${value ?? 0}벌`, '등록 수']}
            />
            <Bar dataKey="count" fill="var(--color-primary)" radius={[4, 4, 0, 0]} maxBarSize={40} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {neglected.length > 0 && (
        <div className="dashboard-neglected">
          <p className="field__label">오래 추천 안 된 옷</p>
          <ul className="dashboard-neglected__list">
            {neglected.map(({ item, lastWornDate }) => (
              <li key={item.id}>
                {CATEGORY_LABEL[item.category]} · {lastWornDate ? `${lastWornDate}에 마지막 추천` : '추천된 적 없음'}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
