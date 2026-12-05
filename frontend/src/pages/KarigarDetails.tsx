import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Calendar, Download, Package, Printer, Store, UserCog, Wrench } from 'lucide-react'
import { karigarApi, type ArtisanType, type KarigarProfile } from '@/api/karigarApi'
import { repairApi } from '@/api/repairApi'
import { toast } from 'sonner'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'

const money = (value: unknown) => `₹${Number(value ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const wt = (value: unknown) => `${Number(value ?? 0).toFixed(3)} g`
const th: React.CSSProperties = {
  textAlign: 'left',
  padding: '11px 12px',
  fontSize: 11,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))',
  borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap',
  position: 'sticky',
  top: 0,
  zIndex: 2,
}
const td: React.CSSProperties = {
  padding: '10px 12px',
  fontSize: 13,
  borderBottom: '1px solid var(--color-border)',
  color: 'var(--color-foreground)',
  verticalAlign: 'middle',
}
type ProfileTab = 'work' | 'repairs' | 'materials' | 'settlements' | 'wastage'

export function KarigarDetails() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<KarigarProfile | null>(null)
  const [tab, setTab] = useState<ProfileTab>('work')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [liveRepairs, setLiveRepairs] = useState<any[] | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    karigarApi.getById(id).then(record => {
      if (active) setProfile(record)
    }).catch(requestError => {
      if (active) setError(requestError instanceof Error ? requestError.message : 'Artisan profile could not be loaded.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id])

  useEffect(() => {
    if (tab === 'repairs' && id) {
      repairApi.getRepairsByArtisan(id).then(data => {
        setLiveRepairs(data)
      }).catch(() => null)
    }
  }, [tab, id])

  if (loading) return <div role="status" style={{ padding: 28, color: 'var(--color-muted-foreground)' }}>Loading artisan profile…</div>
  if (error || !profile) return <div role="alert" style={{ padding: 28, color: 'hsl(var(--destructive))' }}>{error || 'Artisan not found.'}<button className="btn btn-secondary btn-sm" onClick={() => navigate('/karigars')} style={{ marginLeft: 12 }}>Back to directory</button></div>

  const exportProfile = () => {
    const data = [['Transaction', 'Type', 'Date', 'Product', 'Quantity', 'Gross weight', 'Fine weight', 'Cost'],
      ...profile.materialMoves.map(move => [move.transactionNumber, move.movementType, move.createdAt, move.product.name, move.quantity, move.grossWeight, move.fineWeight, move.totalCost])]
    const csv = data.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${profile.code}-ledger.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success('Artisan ledger exported.')
  }

  const isContract = profile.artisanType === 'CONTRACT_WORKER'

  return <div className="karigar-page">
    <button className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => navigate('/karigars')}><ArrowLeft size={14} /> Back to directory</button>
    <section className="karigar-card" style={{ padding: 18, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
      <div style={{ width: 48, height: 48, borderRadius: 10, background: 'color-mix(in srgb, hsl(var(--primary)) 14%, var(--color-card))', border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, var(--color-border))', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
        <UserCog size={24} color="hsl(var(--primary))" />
      </div>
      <div style={{ flex: 1, minWidth: 260 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <h1 style={{ margin: 0, fontSize: 21 }}>{profile.name}</h1>
          <ArtisanTypeBadge type={profile.artisanType} />
          <StatusBadge status={profile.status} />
        </div>
        <div style={{ color: 'var(--color-muted-foreground)', fontSize: 13, marginTop: 4 }}>
          {profile.code} · {profile.specialization} · {profile.phone}
        </div>
        {!isContract && profile.workshopName && (
          <div style={{ color: 'var(--color-foreground)', fontSize: 12.5, marginTop: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
            <Store size={13} style={{ color: 'hsl(var(--primary))' }} /> Workshop: <strong>{profile.workshopName}</strong>
          </div>
        )}
        {isContract && (profile.contractStartDate || profile.contractEndDate) && (
          <div style={{ color: 'var(--color-muted-foreground)', fontSize: 12, marginTop: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
            <Calendar size={13} />
            Contract: {profile.contractStartDate ? new Date(profile.contractStartDate).toLocaleDateString() : 'Immediate'} to {profile.contractEndDate ? new Date(profile.contractEndDate).toLocaleDateString() : 'Open-ended'}
          </div>
        )}
        <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
          Payment: <strong>{profile.paymentType?.replaceAll('_', ' ') || profile.labourRateType.replaceAll('_', ' ')}</strong> · Rate: <strong>₹{Number(profile.labourRate).toLocaleString('en-IN')}</strong> ({profile.labourRateType.toLowerCase().replaceAll('_', ' ')})
        </div>
        {profile.address && <div style={{ color: 'var(--color-muted-foreground)', fontSize: 12, marginTop: 4 }}>{profile.address}</div>}
      </div>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.04em', color: 'var(--color-muted-foreground)' }}>MATERIAL CUSTODY</div>
          <strong style={{ fontSize: 16, fontVariantNumeric: 'tabular-nums' }}>{wt(profile.materialBalance)}</strong>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.04em', color: 'var(--color-muted-foreground)' }}>LABOUR OUTSTANDING</div>
          <strong style={{ fontSize: 16, fontVariantNumeric: 'tabular-nums' }}>{money(profile.labourOwed)}</strong>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn btn-secondary btn-sm" onClick={exportProfile}><Download size={14} /> Export ledger</button>
          <button className="btn btn-secondary btn-sm" onClick={() => window.print()}><Printer size={14} /> Print</button>
        </div>
      </div>
    </section>
    <nav aria-label="Artisan profile sections" role="tablist" className="karigar-tablist">
      {([
        ['work', 'Assigned manufacturing', <Wrench size={14} key="w" />],
        ['repairs', 'Assigned repairs', <Wrench size={14} key="r" />],
        ['materials', 'Material ledger', <Package size={14} key="m" />],
        ['settlements', 'Settlement history', null],
        ['wastage', 'Loss & wastage', null],
      ] as const).map(([idValue, label, icon]) => (
        <button
          key={idValue}
          role="tab"
          aria-selected={tab === idValue}
          className="karigar-tab-btn"
          onClick={() => setTab(idValue)}
        >
          {icon}{label}
        </button>
      ))}
    </nav>
    {tab === 'work' && <DataTable headers={['Job Card', 'Manufacturing order', 'Product', 'Operation', 'Planned', 'Completed', 'Status', 'Labour']}>
      {profile.jobCards.map(job => <tr key={job.id}><td style={td}>{job.jobCardNumber}</td><td style={td}>{job.manufacturingOrder?.orderNumber ?? '—'}</td><td style={td}>{job.manufacturingOrder?.product?.name ?? '—'}</td><td style={td}>{job.operation}</td><td style={td}>{Number(job.plannedQuantity)}</td><td style={td}>{Number(job.completedQuantity)}</td><td style={td}>{job.status}</td><td style={td}>{money(job.labourCost)}</td></tr>)}
      {!profile.jobCards.length && <Empty columns={8} />}
    </DataTable>}
    {tab === 'repairs' && (() => {
      const repairList = (liveRepairs ?? profile.repairs ?? (profile as any).repairOrders ?? []) as any[]
      return (
        <DataTable headers={['Repair No', 'Customer', 'Jewellery Item', 'Purity / Weight', 'Problem & Instructions', 'Estimate', 'Expected Delivery', 'Status', 'QC']}>
          {repairList.map(rep => {
            const custName = rep.customer?.firstName
              ? [rep.customer.firstName, rep.customer.lastName].filter(Boolean).join(' ')
              : (typeof rep.customer === 'string' ? rep.customer : '—')
            return (
              <tr key={rep.id}>
                <td style={td}><strong>{rep.repairNo}</strong></td>
                <td style={td}>
                  <div>{custName}</div>
                  {rep.customer?.mobile && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{rep.customer.mobile}</div>}
                </td>
                <td style={td}>
                  <div>{rep.item}</div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{rep.category} ({rep.metal})</div>
                </td>
                <td style={td}>{rep.purity} / {rep.weight ? `${Number(rep.weight).toFixed(3)}g` : '—'}</td>
                <td style={{ ...td, maxWidth: 220 }}>
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={rep.problem}>
                    {rep.problem}
                  </div>
                </td>
                <td style={td}>{money(rep.estimate)}</td>
                <td style={td}>{rep.expectedDelivery ? new Date(rep.expectedDelivery).toLocaleDateString() : '—'}</td>
                <td style={td}>
                  <span className={`karigar-repair-badge karigar-repair-badge--${String(rep.status || 'received').toLowerCase()}`}>
                    {rep.status}
                  </span>
                </td>
                <td style={td}>
                  {rep.qcPassed ? (
                    <span style={{ color: '#4ade80', fontSize: 12, fontWeight: 600 }}>Passed</span>
                  ) : rep.status === 'IN_REPAIR' ? (
                    <span style={{ color: 'var(--color-muted-foreground)', fontSize: 12 }}>In Progress</span>
                  ) : (
                    <span style={{ color: 'var(--color-muted-foreground)', fontSize: 12 }}>{rep.qcNotes || 'Pending'}</span>
                  )}
                </td>
              </tr>
            )
          })}
          {!repairList.length && <Empty columns={9} />}
        </DataTable>
      )
    })()}
    {tab === 'materials' && <DataTable headers={['Date', 'Reference', 'Movement', 'Material', 'Purity', 'Quantity', 'Gross', 'Fine', 'Warehouse', 'Value']}>
      {profile.materialMoves.map(move => <tr key={move.id}><td style={td}>{new Date(move.createdAt).toLocaleDateString()}</td><td style={td}>{move.transactionNumber}</td><td style={td}>{move.movementType}</td><td style={td}>{move.product.name}</td><td style={td}>{move.product.purity ?? '—'}</td><td style={td}>{Number(move.quantity)} {move.unit}</td><td style={td}>{wt(move.grossWeight)}</td><td style={td}>{wt(move.fineWeight)}</td><td style={td}>{move.warehouse.name}</td><td style={td}>{money(move.totalCost)}</td></tr>)}
      {!profile.materialMoves.length && <Empty columns={10} />}
    </DataTable>}
    {tab === 'settlements' && <DataTable headers={['Date', 'Settlement', 'Gross labour', 'Advances', 'Recoveries', 'Net payable', 'Status', 'Payment history']}>
      {profile.settlements.map(settlement => <tr key={settlement.id}><td style={td}>{new Date(settlement.settlementDate).toLocaleDateString()}</td><td style={td}>{settlement.settlementNumber}</td><td style={td}>{money(settlement.grossAmount)}</td><td style={td}>{money(settlement.advanceDeduction)}</td><td style={td}>{money(settlement.recoveryDeduction)}</td><td style={td}>{money(settlement.netPayable)}</td><td style={td}>{settlement.status}</td><td style={td}>{settlement.payments.map(payment => `${payment.paymentNumber}: ${money(payment.amount)}`).join('; ') || '—'}</td></tr>)}
      {!profile.settlements.length && <Empty columns={8} />}
    </DataTable>}
    {tab === 'wastage' && <DataTable headers={['Date', 'Issue reference', 'Material', 'Expected', 'Returned', 'Loss', 'Allowed', 'Excess', 'Review', 'Reason']}>
      {profile.wastageRecords.map(record => <tr key={record.id}><td style={td}>{new Date(record.createdAt).toLocaleDateString()}</td><td style={td}>{record.issueMovement.transactionNumber}</td><td style={td}>{record.issueMovement.product.name}</td><td style={td}>{wt(record.expectedMaterialWeight)}</td><td style={td}>{wt(record.returnedMaterialWeight)}</td><td style={td}>{wt(record.actualLossWeight)}</td><td style={td}>{wt(record.allowableLossWeight)}</td><td style={td}>{wt(record.excessLossWeight)}</td><td style={td}>{record.approvalStatus}</td><td style={td}>{record.reason}</td></tr>)}
      {!profile.wastageRecords.length && <Empty columns={10} />}
    </DataTable>}
  </div>
}

function ArtisanTypeBadge({ type }: { type: ArtisanType | string }) {
  if (type === 'PERMANENT_EMPLOYEE') {
    return <span className="karigar-badge karigar-badge--permanent">Permanent Employee</span>
  }
  const isExternal = type === 'EXTERNAL_ARTISAN'
  return (
    <span className={`karigar-badge ${isExternal ? 'karigar-badge--external' : 'karigar-badge--contract'}`}>
      {isExternal ? 'External Artisan' : 'Contract Worker'}
    </span>
  )
}

function StatusBadge({ status }: { status: string }) {
  const isPositive = status === 'ACTIVE' || status === 'PAID' || status === 'APPROVED' || status === 'RECOVERED'
  const isExpired = status === 'CONTRACT_EXPIRED' || status === 'REJECTED' || status === 'BLOCKED'
  return <span style={{
    display: 'inline-flex',
    alignItems: 'center',
    padding: '3px 8px',
    borderRadius: 5,
    fontSize: 10.5,
    fontWeight: 700,
    whiteSpace: 'nowrap',
    color: isPositive ? 'hsl(var(--success, 142 70% 42%))' : isExpired ? 'hsl(var(--destructive))' : 'var(--color-muted-foreground)',
    background: isPositive ? 'rgba(16, 185, 129, 0.12)' : isExpired ? 'rgba(239, 68, 68, 0.12)' : 'hsl(var(--muted))',
  }}>{status.replaceAll('_', ' ')}</span>
}

function DataTable({ headers, children, minWidth = 1140 }: { headers: string[]; children: React.ReactNode; minWidth?: number | string }) {
  return (
    <StickyTableContainer
      maxHeight="calc(100vh - 280px)"
      stickyScrollbarHeight={18}
      showStickyScrollbar={true}
      scrollbarLabel="Karigar detail table horizontal scrollbar"
    >
      <table className="karigar-table" style={{ width: '100%', minWidth, borderCollapse: 'separate', borderSpacing: 0 }}>
        <thead><tr>{headers.map(header => <th style={th} key={header}>{header}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </StickyTableContainer>
  )
}
function Empty({ columns }: { columns: number }) {
  return <tr><td colSpan={columns} style={{ ...td, textAlign: 'center', padding: 24, color: 'var(--color-muted-foreground)' }}>No records found.</td></tr>
}
