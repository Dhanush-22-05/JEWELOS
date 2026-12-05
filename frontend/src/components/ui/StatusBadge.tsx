export interface StatusBadgeProps {
  status: string
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const upperStatus = status.toUpperCase()
  const isPositive = ['ACTIVE', 'APPROVED', 'COMPLETED', 'READY', 'IN_STOCK', 'PAID', 'DELIVERED'].includes(upperStatus)
  const isNegative = ['REJECTED', 'FAILED', 'CANCELLED', 'OVERDUE'].includes(upperStatus)
  const isPending = ['PENDING', 'IN_PROGRESS', 'HOLD', 'IN_TRANSIT', 'PARTIAL', 'ORDERED'].includes(upperStatus)

  let badgeClass = 'badge badge-inactive'
  if (isPositive) badgeClass = 'badge badge-active'
  else if (isNegative) badgeClass = 'badge badge-error'
  else if (isPending) badgeClass = 'badge badge-pending'

  return (
    <span className={badgeClass}>
      {status.replace(/_/g, ' ')}
    </span>
  )
}
