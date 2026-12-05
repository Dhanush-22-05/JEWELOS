import type { ReactNode } from 'react'

export interface MetricCardProps {
  title: string
  value: string | number
  icon: ReactNode
  trend?: { value: number, isPositive: boolean }
}

export function MetricCard({ title, value, icon, trend }: MetricCardProps) {
  return (
    <div style={{ background: 'var(--color-card)', padding: 20, borderRadius: 8, border: '1px solid hsl(var(--border))', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: 'hsl(var(--muted-foreground))', margin: 0 }}>{title}</h3>
        <div style={{ color: 'hsl(var(--muted-foreground))' }}>{icon}</div>
      </div>
      <div style={{ fontSize: 24, fontWeight: 700, color: 'hsl(var(--foreground))' }}>{value}</div>
      {trend && (
        <div style={{ fontSize: 12, marginTop: 12, color: trend.isPositive ? 'hsl(142,52%,40%)' : 'hsl(0,65%,50%)', display: 'flex', alignItems: 'center', gap: 4 }}>
          {trend.isPositive ? '↑' : '↓'} {Math.abs(trend.value)}% <span style={{ color: 'hsl(var(--muted-foreground))' }}>vs last month</span>
        </div>
      )}
    </div>
  )
}
