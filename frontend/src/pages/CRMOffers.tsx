import { useEffect, useMemo, useState } from 'react'
import {
  BarChart3, CalendarDays, ChevronLeft, ChevronRight, CircleAlert,
  Download, ImagePlus, Megaphone, Search, Send, ShieldCheck, Users, X, Trash2, Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  campaignApi,
  type Campaign, type CampaignChannel, type CampaignInput,
  type CampaignOfferType,
} from '@/api/campaignApi'
import { StatusBadge } from '@/components/ui/StatusBadge'

type Section = 'dashboard' | 'create' | 'campaigns' | 'audience'

const channelOptions: Array<{ value: CampaignChannel; label: string }> = [
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'SMS', label: 'SMS' },
  { value: 'EMAIL', label: 'Email' },
]

const offerTypes: Array<{ value: CampaignOfferType; label: string }> = [
  { value: 'PERCENTAGE_DISCOUNT', label: 'Percentage Discount' },
  { value: 'FIXED_DISCOUNT', label: 'Fixed Discount' },
  { value: 'MAKING_CHARGE_DISCOUNT', label: 'Making Charge Discount' },
  { value: 'EXCHANGE_OFFER', label: 'Gold/Silver Exchange Offer' },
  { value: 'NEW_COLLECTION', label: 'New Collection' },
  { value: 'FESTIVAL_OFFER', label: 'Festival Offer' },
  { value: 'CUSTOM_OFFER', label: 'Custom Offer' },
]

export const FESTIVE_TEMPLATES = [
  {
    name: '🪔 Diwali Dhamaka (Zero Making Charges)',
    title: 'Diwali Dhamaka - Zero Making Charges',
    offerType: 'MAKING_CHARGE_DISCOUNT' as CampaignOfferType,
    discountValue: '100',
    description: 'Celebrate Diwali with zero making charges on all 22K gold & diamond jewellery. Limited time festive offer!',
    terms: 'Valid on gold jewellery above 10 grams and diamond jewellery. Cannot be combined with other offers.',
  },
  {
    name: '🌟 Dhanteras Shubh Muhurat (Free Gold Coin)',
    title: 'Dhanteras Shubh Muhurat - Complimentary Gold Coin',
    offerType: 'FESTIVAL_OFFER' as CampaignOfferType,
    discountValue: '10',
    description: 'Get a free 24K 1-gram certified gold coin on every jewellery purchase above ₹50,000 this Dhanteras.',
    terms: 'Applicable on net invoice value after taxes. One coin per customer account.',
  },
  {
    name: '✨ Akshaya Tritiya Gold Rush (Rate Booking)',
    title: 'Akshaya Tritiya Gold Rush - Special Rate Lock',
    offerType: 'PERCENTAGE_DISCOUNT' as CampaignOfferType,
    discountValue: '20',
    description: "Advance book your gold at today's rate with 20% flat discount on making charges for Akshaya Tritiya.",
    terms: 'Rate protection valid for up to 30 days from token advance booking.',
  },
  {
    name: '💍 Royal Wedding Season Special',
    title: 'Royal Wedding Season Special - Bridal Ensembles',
    offerType: 'NEW_COLLECTION' as CampaignOfferType,
    discountValue: '15',
    description: 'Handcrafted bridal sets with 15% discount on custom CAD designs and bespoke bridal sets.',
    terms: 'Applies to full bridal set bookings including choker, bangles, and maang tikka.',
  },
  {
    name: '🌙 Eid Mubarak Collection Offer',
    title: 'Eid Mubarak Collection Special',
    offerType: 'FIXED_DISCOUNT' as CampaignOfferType,
    discountValue: '2500',
    description: 'Flat ₹2,500 off on antique gold jewellery, uncut polki sets, and festive ornaments.',
    terms: 'Minimum purchase of ₹40,000 required. Valid across all showroom branches.',
  },
  {
    name: '🎆 New Year Sparkle Diamond Promo',
    title: 'New Year Sparkle Diamond Promo',
    offerType: 'PERCENTAGE_DISCOUNT' as CampaignOfferType,
    discountValue: '25',
    description: 'Ring in the New Year with 25% off on certified solitaire diamonds and IGI diamond jewellery.',
    terms: 'Valid on certified natural diamonds VVS-VS clarity. Certification charges apply.',
  },
]

const fieldStyle: React.CSSProperties = {
  width: '100%', minHeight: 38, border: '1px solid var(--color-border)',
  borderRadius: 6, padding: '8px 10px', background: 'var(--color-background)',
  color: 'var(--color-foreground)', font: 'inherit', fontSize: 13,
}

const cardStyle: React.CSSProperties = {
  background: 'var(--color-card)', border: '1px solid var(--color-border)',
  borderRadius: 8, padding: 18,
}

function readableStatus(value: string) {
  return value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase())
}

function absoluteImageUrl(url: string | null) {
  if (!url) return ''
  if (url.startsWith('http')) return url
  const rawBase = import.meta.env.VITE_API_BASE_URL || '/api/v1'
  const apiUrl = rawBase.startsWith('http') ? new URL(rawBase) : new URL(rawBase, window.location.origin)
  return `${apiUrl.origin}${url.startsWith('/') ? '' : '/'}${url}`
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function toLocalDatetimeString(date: Date | string) {
  const d = new Date(date)
  if (isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function CRMOffers() {
  const queryClient = useQueryClient()
  const [section, setSection] = useState<Section>('dashboard')
  const [companyId, setCompanyId] = useState('')
  const [branchId, setBranchId] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [filterChannel, setFilterChannel] = useState('')
  const [filterFrom, setFilterFrom] = useState('')
  const [filterTo, setFilterTo] = useState('')
  const [campaignPage, setCampaignPage] = useState(1)
  const [selectedChannel, setSelectedChannel] = useState<CampaignChannel>('WHATSAPP')
  const [selectedChannels, setSelectedChannels] = useState<Set<CampaignChannel>>(new Set(['WHATSAPP']))
  const [segment, setSegment] = useState('all')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [audienceSearch, setAudienceSearch] = useState('')
  const [audiencePage, setAudiencePage] = useState(1)
  const [selectedRecipients, setSelectedRecipients] = useState<Set<string>>(new Set())
  const [activeCampaign, setActiveCampaign] = useState<Campaign | null>(null)
  const [deliveryPage, setDeliveryPage] = useState(1)
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null)
  const [posterFiles, setPosterFiles] = useState<File[]>([])
  const [existingImages, setExistingImages] = useState<string[]>([])
  const [preview, setPreview] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [scheduleTime, setScheduleTime] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [offerType, setOfferType] = useState<CampaignOfferType>('FESTIVAL_OFFER')
  const [discountValue, setDiscountValue] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [applicableItems, setApplicableItems] = useState('')
  const [minimumPurchase, setMinimumPurchase] = useState('')
  const [terms, setTerms] = useState('')
  const [imageUrl, setImageUrl] = useState('')

  const posterPreviewUrls = useMemo(
    () => posterFiles.map(file => ({ file, url: URL.createObjectURL(file) })),
    [posterFiles],
  )
  useEffect(() => () => {
    posterPreviewUrls.forEach(item => URL.revokeObjectURL(item.url))
  }, [posterPreviewUrls])

  const allPreviewImages = useMemo(() => [
    ...existingImages.map(url => absoluteImageUrl(url)),
    ...posterPreviewUrls.map(item => item.url),
  ], [existingImages, posterPreviewUrls])

  const removePosterFile = (index: number) => {
    setPosterFiles(prev => prev.filter((_, i) => i !== index))
  }

  const removeExistingImage = (index: number) => {
    setExistingImages(prev => prev.filter((_, i) => i !== index))
  }

  const clearAllImages = () => {
    setPosterFiles([])
    setExistingImages([])
  }

  useEffect(() => {
    setDeliveryPage(1)
    setSelectedRecipients(new Set())
  }, [activeCampaign?.id])

  const contextQuery = useQuery({ queryKey: ['campaign-context'], queryFn: campaignApi.context })
  const context = contextQuery.data
  const activeCompany = companyId || context?.companies[0]?.id || ''
  const availableBranches = useMemo(
    () => (context?.branches ?? []).filter(item => item.companyId === activeCompany),
    [context?.branches, activeCompany],
  )
  const companyWideAccess = context?.companyWideCompanies.includes(activeCompany) ?? false
  const activeBranch = branchId || (!companyWideAccess && availableBranches.length === 1 ? availableBranches[0].branchId : '')
  useEffect(() => {
    setSelectedRecipients(new Set())
  }, [activeCompany, activeBranch])
  useEffect(() => {
    setCampaignPage(1)
  }, [search, statusFilter, filterChannel, filterFrom, filterTo, activeCompany, activeBranch])
  const scopeParams = useMemo(() => ({
    companyId: activeCompany,
    ...(activeBranch ? { branchId: activeBranch } : {}),
  }), [activeCompany, activeBranch])
  const audienceBranch = activeCampaign?.branchId || activeBranch
  const audienceScopeParams = useMemo(() => ({
    companyId: activeCompany,
    ...(audienceBranch ? { branchId: audienceBranch } : {}),
  }), [activeCompany, audienceBranch])
  const listPage = section === 'campaigns' ? campaignPage : 1

  const listQuery = useQuery({
    queryKey: ['campaigns', scopeParams, search, statusFilter, filterChannel, filterFrom, filterTo, listPage],
    queryFn: () => campaignApi.list({
      ...scopeParams,
      page: String(listPage),
      pageSize: '25',
      ...(search ? { search } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(filterChannel ? { channel: filterChannel } : {}),
      ...(filterFrom ? { from: `${filterFrom}T00:00:00.000Z` } : {}),
      ...(filterTo ? { to: `${filterTo}T23:59:59.999Z` } : {}),
    }),
    enabled: Boolean(activeCompany),
  })
  const deliveryQuery = useQuery({
    queryKey: ['campaign-deliveries', activeCampaign?.id, scopeParams, deliveryPage],
    queryFn: () => campaignApi.deliveries(activeCampaign!.id, { ...scopeParams, page: String(deliveryPage), pageSize: '50' }),
    enabled: Boolean(activeCampaign?.id) && !showConfirmation,
  })
  const analyticsQuery = useQuery({
    queryKey: ['campaign-analytics', scopeParams, filterFrom, filterTo, filterChannel],
    queryFn: () => campaignApi.analytics({
      ...scopeParams,
      ...(filterFrom ? { from: `${filterFrom}T00:00:00.000Z` } : {}),
      ...(filterTo ? { to: `${filterTo}T23:59:59.999Z` } : {}),
      ...(filterChannel ? { channel: filterChannel } : {}),
    }),
    enabled: Boolean(activeCompany),
  })
  const retryMutation = useMutation({
    mutationFn: () => {
      if (!activeCampaign) throw new Error('Select a campaign to retry.')
      return campaignApi.retry(activeCampaign.id, activeCompany, activeBranch || undefined)
    },
    onSuccess: result => {
      toast.success(`${result.queuedCount} failed message(s) queued for safe retry; ${result.excludedCount} excluded.`)
      void queryClient.invalidateQueries({ queryKey: ['campaign-deliveries'] })
      void queryClient.invalidateQueries({ queryKey: ['campaign-analytics'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const cancelMutation = useMutation({
    mutationFn: (campaign: Campaign) => campaignApi.cancel(campaign.id, activeCompany, activeBranch || undefined),
    onSuccess: () => {
      toast.success('Campaign cancelled before dispatch.')
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] })
      void queryClient.invalidateQueries({ queryKey: ['campaign-analytics'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const deleteMutation = useMutation({
    mutationFn: (id: string) => campaignApi.delete(id, activeCompany, activeBranch || undefined),
    onSuccess: () => {
      toast.success('Draft offer deleted.')
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] })
      void queryClient.invalidateQueries({ queryKey: ['campaign-analytics'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const audienceQuery = useQuery({
    queryKey: ['campaign-audience', audienceScopeParams, selectedChannel, segment, city, state, audienceSearch, audiencePage],
    queryFn: () => campaignApi.audience({
      ...audienceScopeParams,
      channel: selectedChannel,
      segment,
      page: String(audiencePage),
      pageSize: '25',
      ...(city ? { city } : {}),
      ...(state ? { state } : {}),
      ...(audienceSearch ? { search: audienceSearch } : {}),
    }),
    enabled: Boolean(activeCompany) && section === 'audience',
  })

  const resetForm = () => {
    setEditingCampaignId(null)
    setTitle('')
    setDescription('')
    setOfferType('FESTIVAL_OFFER')
    setDiscountValue('')
    setStartsAt('')
    setExpiresAt('')
    setApplicableItems('')
    setMinimumPurchase('')
    setTerms('')
    setImageUrl('')
    setExistingImages([])
    setPosterFiles([])
    setPreview(false)
  }

  const createMutation = useMutation({
    mutationFn: ({ input, id }: { input: CampaignInput; id: string | null }) => id ? campaignApi.update(id, input) : campaignApi.create(input),
    onSuccess: () => {
      toast.success(editingCampaignId ? 'Draft offer updated.' : 'Offer saved as a draft.')
      setActiveCampaign(null)
      resetForm()
      setSection('campaigns')
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] })
      void queryClient.invalidateQueries({ queryKey: ['campaign-analytics'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const consentMutation = useMutation({
    mutationFn: ({ customerId, status, source }: { customerId: string; status: 'GRANTED' | 'REVOKED'; source: string }) =>
      campaignApi.updateConsent(activeCompany, activeBranch || undefined, customerId, selectedChannel, status, source),
    onSuccess: () => {
      toast.success('Promotional consent preference updated.')
      void queryClient.invalidateQueries({ queryKey: ['campaign-audience'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const dispatchMutation = useMutation({
    mutationFn: ({ scheduleAt }: { scheduleAt: string }) => {
      if (!activeCampaign) throw new Error('Select a saved offer before scheduling delivery.')
      const channels = [...selectedChannels]
      if (!channels.length) throw new Error('Choose at least one delivery channel.')
      const recipients = [...selectedRecipients]
      return scheduleAt
        ? campaignApi.schedule(activeCampaign.id, activeCompany, activeBranch || undefined, channels, recipients, new Date(scheduleAt).toISOString())
        : campaignApi.dispatch(activeCampaign.id, activeCompany, activeBranch || undefined, channels, recipients)
    },
    onSuccess: () => {
      toast.success(scheduleTime ? 'Campaign scheduled for background delivery.' : 'Campaign queued for background delivery.')
      setShowConfirmation(false)
      setSelectedRecipients(new Set())
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] })
      void queryClient.invalidateQueries({ queryKey: ['campaign-analytics'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const campaigns = listQuery.data?.campaigns ?? []
  const analytics = analyticsQuery.data
  const audience = audienceQuery.data
  const matchingEligibleIds = audience?.eligibleCustomerIds ?? []
  const allMatchingEligibleSelected = matchingEligibleIds.length > 0
    && matchingEligibleIds.every(id => selectedRecipients.has(id))
  const exceedsRecipientLimit = !allMatchingEligibleSelected
    && selectedRecipients.size + matchingEligibleIds.filter(id => !selectedRecipients.has(id)).length > 5000
  const busy = listQuery.isLoading || analyticsQuery.isLoading
  const discountRequired = ['PERCENTAGE_DISCOUNT', 'FIXED_DISCOUNT', 'MAKING_CHARGE_DISCOUNT'].includes(offerType)
  const isPercentage = ['PERCENTAGE_DISCOUNT', 'MAKING_CHARGE_DISCOUNT'].includes(offerType)

  async function submitCampaign() {
    if (!activeCompany) {
      toast.error('Choose an authorized company before creating a campaign.')
      return
    }
    const uploadedUrls: string[] = [...existingImages]
    if (posterFiles.length > 0) {
      try {
        for (const file of posterFiles) {
          const uploaded = await campaignApi.upload(activeCompany, activeBranch || undefined, file)
          uploadedUrls.push(uploaded.imageUrl)
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Image upload failed.')
        return
      }
    }
    const finalImageUrl = uploadedUrls.join(',')
    setImageUrl(finalImageUrl)
    saveCampaign(finalImageUrl || undefined)
  }

  function saveCampaign(uploadedImage?: string) {
    if (title.trim().length < 3) {
      toast.error('Offer title must be at least 3 characters long.')
      return
    }
    if (title.trim().length > 120) {
      toast.error('Offer title cannot exceed 120 characters.')
      return
    }
    if (description.trim().length < 3) {
      toast.error('Offer description / message must be at least 3 characters long.')
      return
    }
    if (!startsAt || !expiresAt) {
      toast.error('Enter an offer start date and expiry date.')
      return
    }
    if (new Date(expiresAt) <= new Date(startsAt)) {
      toast.error('The expiry date must be after the start date.')
      return
    }

    let value: number | undefined = undefined
    if (discountValue.trim()) {
      const num = Number(discountValue)
      if (!Number.isFinite(num) || num <= 0) {
        toast.error('Enter a valid positive number for discount value.')
        return
      }
      if (isPercentage && num > 100) {
        toast.error('Percentage discount cannot exceed 100%.')
        return
      }
      value = num
    } else if (discountRequired) {
      toast.error('Enter a valid discount value for this offer type.')
      return
    }

    const input: CampaignInput = {
      companyId: activeCompany,
      ...(activeBranch ? { branchId: activeBranch } : {}),
      title: title.trim(),
      description: description.trim(),
      ...(uploadedImage ? { imageUrl: uploadedImage } : {}),
      offerType,
      ...(value === undefined ? {} : { discountValue: value }),
      startsAt: new Date(startsAt).toISOString(),
      expiresAt: new Date(expiresAt).toISOString(),
      applicableItems: applicableItems.split(',').map(item => item.trim()).filter(Boolean),
      ...(minimumPurchase ? { minimumPurchase: Number(minimumPurchase) } : {}),
      ...(terms.trim() ? { terms: terms.trim() } : {}),
    }
    createMutation.mutate({ input, id: editingCampaignId })
  }

  function editCampaign(campaign: Campaign) {
    setEditingCampaignId(campaign.id)
    setTitle(campaign.title)
    setDescription(campaign.description)
    setOfferType(campaign.offerType)
    setDiscountValue(campaign.discountValue === null ? '' : String(campaign.discountValue))
    setStartsAt(toLocalDatetimeString(campaign.startsAt))
    setExpiresAt(toLocalDatetimeString(campaign.expiresAt))
    setApplicableItems(campaign.applicableItems.join(', '))
    setMinimumPurchase(campaign.minimumPurchase === null ? '' : String(campaign.minimumPurchase))
    setTerms(campaign.terms ?? '')
    const existing = campaign.imageUrl ? campaign.imageUrl.split(',').map(s => s.trim()).filter(Boolean) : []
    setExistingImages(existing)
    setPosterFiles([])
    setImageUrl(campaign.imageUrl ?? '')
    setSection('create')
  }

  function toggleRecipient(customerId: string) {
    if (!selectedRecipients.has(customerId) && selectedRecipients.size >= 5000) {
      toast.error('A campaign can include at most 5,000 selected customers.')
      return
    }
    setSelectedRecipients(previous => {
      const updated = new Set(previous)
      if (updated.has(customerId)) updated.delete(customerId)
      else updated.add(customerId)
      return updated
    })
  }

  async function exportCampaign(campaignId: string) {
    const token = localStorage.getItem('jwl_access_token') || sessionStorage.getItem('jwl_access_token')
    const apiBase = import.meta.env.VITE_API_BASE_URL || '/api/v1'
    const params = new URLSearchParams(scopeParams)
    try {
      const response = await fetch(`${apiBase}/campaigns/${campaignId}/export?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!response.ok) throw new Error('Campaign report export failed.')
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${campaignId}-delivery-report.csv`
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Campaign report export failed.')
    }
  }

  function setConsent(customerId: string, status: 'GRANTED' | 'REVOKED') {
    const source = status === 'GRANTED'
      ? window.prompt('Enter verified customer consent evidence as TYPE:REFERENCE (e.g. SIGNED_FORM:form-123, IN_PERSON_FORM:receipt-123, VERIFIED_EMAIL:ticket-123):')
      : 'Customer opt-out recorded by authorized staff'
    if (!source?.trim()) return
    consentMutation.mutate({ customerId, status, source: source.trim() })
  }

  const applyTemplate = (tpl: typeof FESTIVE_TEMPLATES[number]) => {
    resetForm()
    setTitle(tpl.title)
    setOfferType(tpl.offerType)
    setDiscountValue(tpl.discountValue)
    setDescription(tpl.description)
    setTerms(tpl.terms)
    const now = new Date()
    const thirtyDays = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    setStartsAt(toLocalDatetimeString(now))
    setExpiresAt(toLocalDatetimeString(thirtyDays))
    setSection('create')
    toast.success(`Loaded "${tpl.name}" into offer creation form`)
  }

  const navItems: Array<{ key: Section; label: string; icon: React.ReactNode; count?: number }> = [
    { key: 'dashboard', label: 'Campaign Dashboard', icon: <BarChart3 size={15} /> },
    { key: 'create', label: editingCampaignId ? 'Edit Draft Offer' : 'Create New Offer', icon: <Megaphone size={15} /> },
    { key: 'campaigns', label: 'All Campaigns', icon: <CalendarDays size={15} />, count: campaigns.length },
    { key: 'audience', label: 'Customer Audience', icon: <Users size={15} /> },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 1440, margin: '0 auto' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
            <span>CRM &amp; Customers</span>
            <ChevronRight size={13} />
            <span style={{ color: 'var(--color-foreground)', fontWeight: 600 }}>Offers &amp; Festive Campaigns</span>
          </div>
          <h1 style={{ fontSize: 20, margin: 0, fontWeight: 700, color: 'var(--color-foreground)' }}>Offers &amp; Festive Campaigns</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
            Create offers, festive discount campaigns, and manage customer communications with consent-aware audiences.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              resetForm()
              setSection('create')
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, padding: '7px 14px' }}
          >
            <Megaphone size={14} /> + Create Offer
          </button>
          <label htmlFor="campaign-company" style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Company</label>
          <select id="campaign-company" style={{ ...fieldStyle, width: 210 }} value={activeCompany} onChange={event => { setCompanyId(event.target.value); setBranchId('') }}>
            {(context?.companies ?? []).map(company => <option key={company.id} value={company.id}>{company.name}</option>)}
          </select>
          {availableBranches.length > 0 && (
            <select aria-label="Branch scope" style={{ ...fieldStyle, width: 180 }} value={activeBranch} onChange={event => setBranchId(event.target.value)}>
              {companyWideAccess && <option value="">All assigned branches</option>}
              {availableBranches.map(item => <option key={item.branchId} value={item.branchId}>{item.name}</option>)}
            </select>
          )}
        </div>
      </header>

      {contextQuery.isLoading && <div style={cardStyle}>Loading campaign access…</div>}
      {contextQuery.isError && <div role="alert" style={{ ...cardStyle, color: '#b42318' }}>{contextQuery.error.message}</div>}
      {!contextQuery.isLoading && !activeCompany && (
        <div role="alert" style={{ ...cardStyle, display: 'flex', gap: 10, alignItems: 'center' }}>
          <ShieldCheck size={18} /> No company scope with campaign access is available for this account.
        </div>
      )}

      {/* Popular Jewellery Festive Campaign Templates */}
      <div style={{ ...cardStyle, padding: '14px 18px', background: 'rgba(234, 179, 8, 0.04)', borderColor: 'rgba(234, 179, 8, 0.3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={18} color="#EAB308" />
            <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--color-foreground)' }}>
              Popular Jewellery Festive Campaign Templates
            </span>
          </div>
          <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
            Click any template to auto-fill the offer creation form
          </span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {FESTIVE_TEMPLATES.map((tpl, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => applyTemplate(tpl)}
              style={{
                padding: '6px 14px',
                borderRadius: 20,
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                fontSize: 12.5,
                fontWeight: 500,
                color: 'var(--color-foreground)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <span>{tpl.name}</span>
            </button>
          ))}
        </div>
      </div>

      <nav aria-label="Campaign sections" style={{ display: 'flex', gap: 6, overflowX: 'auto', borderBottom: '1px solid var(--color-border)', paddingBottom: 4 }}>
        {navItems.map(item => {
          const isActive = section === item.key
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                if (item.key === 'create' && !editingCampaignId) {
                  resetForm()
                }
                setSection(item.key)
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                whiteSpace: 'nowrap',
                padding: '8px 14px',
                borderRadius: 6,
                border: isActive ? '1px solid hsl(var(--primary))' : '1px solid transparent',
                background: isActive ? 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)' : 'transparent',
                color: isActive ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                fontWeight: isActive ? 700 : 500,
                cursor: 'pointer',
                fontSize: 13,
                transition: 'all 0.15s ease',
              }}
            >
              {item.icon}
              <span>{item.label}</span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span style={{
                  fontSize: 11,
                  padding: '1px 7px',
                  borderRadius: 10,
                  background: isActive ? 'hsl(var(--primary))' : 'var(--color-border)',
                  color: isActive ? '#000' : 'var(--color-foreground)',
                  fontWeight: 700,
                }}>
                  {item.count}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      {(section === 'dashboard' || section === 'campaigns') && (
        <div style={{ ...cardStyle, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12 }}>From
            <input type="date" aria-label="Campaign start date filter" style={{ ...fieldStyle, width: 165 }} value={filterFrom} onChange={event => setFilterFrom(event.target.value)} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12 }}>To
            <input type="date" aria-label="Campaign end date filter" style={{ ...fieldStyle, width: 165 }} value={filterTo} onChange={event => setFilterTo(event.target.value)} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12 }}>Channel
            <select aria-label="Campaign delivery channel" style={{ ...fieldStyle, width: 155 }} value={filterChannel} onChange={event => setFilterChannel(event.target.value)}>
              <option value="">All channels</option>
              {channelOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <input aria-label="Search campaigns" style={{ ...fieldStyle, flex: '1 1 180px' }} value={search} onChange={event => setSearch(event.target.value)} placeholder="Search campaigns" />
          {section === 'campaigns' && <select aria-label="Campaign status" style={{ ...fieldStyle, width: 180 }} value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
            <option value="">All statuses</option>
            {['DRAFT', 'SCHEDULED', 'ACTIVE', 'EXPIRED', 'CANCELLED'].map(status => <option key={status} value={status}>{readableStatus(status)}</option>)}
          </select>}
        </div>
      )}

      {!activeCompany ? null : section === 'create' ? (
        <div style={{ display: 'grid', gridTemplateColumns: preview ? 'minmax(0, 1.25fr) minmax(260px, .75fr)' : '1fr', gap: 16, alignItems: 'start' }}>
          <form onSubmit={event => { event.preventDefault(); void submitCampaign() }} style={{ ...cardStyle, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 230px), 1fr))', gap: 14 }}>
            {editingCampaignId && (
              <div style={{
                gridColumn: '1 / -1',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '8px 12px',
                background: 'color-mix(in srgb, hsl(var(--primary)) 12%, var(--color-card))',
                border: '1px solid hsl(var(--primary))',
                borderRadius: 6,
                fontSize: 12.5,
              }}>
                <span>Editing draft offer: <strong>{title || 'Untitled Draft'}</strong></span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => { resetForm(); setSection('campaigns') }}
                >
                  Cancel &amp; Return to Campaigns
                </button>
              </div>
            )}
            <h2 style={{ gridColumn: '1 / -1', margin: 0, fontSize: 16 }}>{editingCampaignId ? 'Edit draft offer' : 'Create a draft offer'}</h2>
            <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>Offer title
              <input required maxLength={120} style={fieldStyle} value={title} onChange={event => setTitle(event.target.value)} placeholder="Diwali jewellery celebration" />
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>Offer type
              <select style={fieldStyle} value={offerType} onChange={event => setOfferType(event.target.value as CampaignOfferType)}>
                {offerTypes.map(option => <option value={option.value} key={option.value}>{option.label}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>
              {isPercentage ? 'Discount percentage (%)' : offerType === 'FIXED_DISCOUNT' ? 'Discount amount (₹)' : 'Discount value (₹ or %, optional)'}
              {discountRequired ? ' *' : ''}
              <input
                required={discountRequired}
                type="number"
                min="0.01"
                step="0.01"
                max={isPercentage ? 100 : undefined}
                style={fieldStyle}
                value={discountValue}
                onChange={event => setDiscountValue(event.target.value)}
                placeholder={isPercentage ? 'e.g. 20' : 'e.g. 2500'}
              />
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>Start date
              <input required type="datetime-local" style={fieldStyle} value={startsAt} onChange={event => setStartsAt(event.target.value)} />
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>Expiry date
              <input required type="datetime-local" style={fieldStyle} value={expiresAt} onChange={event => setExpiresAt(event.target.value)} />
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>Applicable products or categories
              <input style={fieldStyle} value={applicableItems} onChange={event => setApplicableItems(event.target.value)} placeholder="Comma-separated (optional)" />
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>Minimum purchase value (₹)
              <input type="number" min="0" style={fieldStyle} value={minimumPurchase} onChange={event => setMinimumPurchase(event.target.value)} />
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: 12, gridColumn: '1 / -1' }}>Offer description / promotional message
              <textarea required maxLength={5000} rows={4} style={{ ...fieldStyle, resize: 'vertical' }} value={description} onChange={event => setDescription(event.target.value)} />
            </label>
            {/* Promotional Images Section - FULL WIDTH so nothing overlaps */}
            <div
              style={{
                gridColumn: '1 / -1',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                padding: '14px 16px',
                background: 'color-mix(in srgb, hsl(var(--card)) 60%, transparent)',
                border: '1px solid var(--color-border)',
                borderRadius: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <label htmlFor="promo-images-file-input" style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)', cursor: 'pointer', display: 'block' }}>
                    Promotional image (JPEG, PNG, WebP; max 5 MB)
                  </label>
                  <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                    Attach one or more banners, posters, or jewellery offer visuals.
                  </p>
                </div>
                {(posterPreviewUrls.length > 0 || existingImages.length > 0) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'hsl(var(--primary))' }}>
                      {posterPreviewUrls.length + existingImages.length} {posterPreviewUrls.length + existingImages.length === 1 ? 'image' : 'images'} selected
                    </span>
                    {(posterPreviewUrls.length + existingImages.length > 1) && (
                      <button
                        type="button"
                        onClick={clearAllImages}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'hsl(var(--destructive))',
                          fontSize: 11.5,
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '2px 6px',
                        }}
                      >
                        <Trash2 size={13} />
                        <span>Delete all</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div>
                <input
                  id="promo-images-file-input"
                  type="file"
                  multiple
                  aria-label="Promotional image (JPEG, PNG, WebP; max 5 MB)"
                  accept="image/jpeg,image/png,image/webp"
                  style={{ ...fieldStyle, width: '100%', minWidth: 0, height: 'auto', padding: 8 }}
                  onChange={event => {
                    const files = Array.from(event.target.files ?? [])
                    if (!files.length) return
                    const validFiles: File[] = []
                    for (const file of files) {
                      if (file.size > 5 * 1024 * 1024) {
                        toast.error(`"${file.name}" exceeds 5 MB limit.`)
                      } else {
                        validFiles.push(file)
                      }
                    }
                    setPosterFiles(prev => [...prev, ...validFiles])
                    event.target.value = ''
                  }}
                />
              </div>

              {/* Uploaded / Selected Images List with Prominent Delete Option */}
              {(posterPreviewUrls.length > 0 || existingImages.length > 0) ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 10, marginTop: 6 }}>
                  {/* Existing saved images */}
                  {existingImages.map((url, idx) => (
                    <div
                      key={`existing-${url}-${idx}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 12px',
                        background: 'hsl(var(--card))',
                        border: '1px solid var(--color-border)',
                        borderRadius: 6,
                      }}
                    >
                      <img
                        src={absoluteImageUrl(url)}
                        alt={`Uploaded image ${idx + 1}`}
                        style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 4, flexShrink: 0, border: '1px solid var(--color-border)' }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`Saved image ${idx + 1}`}>
                          Saved image {idx + 1}
                        </div>
                        <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Uploaded</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeExistingImage(idx)}
                        aria-label={`Delete image ${idx + 1}`}
                        title="Delete image"
                        style={{
                          background: 'color-mix(in srgb, hsl(var(--destructive)) 14%, transparent)',
                          border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 40%, transparent)',
                          color: 'hsl(var(--destructive))',
                          borderRadius: 4,
                          padding: '5px 10px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 12,
                          fontWeight: 600,
                          flexShrink: 0,
                          transition: 'all 0.15s ease',
                        }}
                        onMouseEnter={e => {
                          e.currentTarget.style.background = 'hsl(var(--destructive))'
                          e.currentTarget.style.color = '#fff'
                        }}
                        onMouseLeave={e => {
                          e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--destructive)) 14%, transparent)'
                          e.currentTarget.style.color = 'hsl(var(--destructive))'
                        }}
                      >
                        <Trash2 size={13} />
                        <span>Delete</span>
                      </button>
                    </div>
                  ))}

                  {/* Newly selected files */}
                  {posterPreviewUrls.map(({ file, url }, idx) => (
                    <div
                      key={`new-${file.name}-${idx}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 12px',
                        background: 'hsl(var(--card))',
                        border: '1px solid var(--color-border)',
                        borderRadius: 6,
                      }}
                    >
                      <img
                        src={url}
                        alt={file.name}
                        style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 4, flexShrink: 0, border: '1px solid var(--color-border)' }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={file.name}>
                          {file.name}
                        </div>
                        <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                          {(file.size / 1024).toFixed(1)} KB
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removePosterFile(idx)}
                        aria-label={`Delete ${file.name}`}
                        title={`Delete ${file.name}`}
                        style={{
                          background: 'color-mix(in srgb, hsl(var(--destructive)) 14%, transparent)',
                          border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 40%, transparent)',
                          color: 'hsl(var(--destructive))',
                          borderRadius: 4,
                          padding: '5px 10px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 12,
                          fontWeight: 600,
                          flexShrink: 0,
                          transition: 'all 0.15s ease',
                        }}
                        onMouseEnter={e => {
                          e.currentTarget.style.background = 'hsl(var(--destructive))'
                          e.currentTarget.style.color = '#fff'
                        }}
                        onMouseLeave={e => {
                          e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--destructive)) 14%, transparent)'
                          e.currentTarget.style.color = 'hsl(var(--destructive))'
                        }}
                      >
                        <Trash2 size={13} />
                        <span>Delete</span>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <span aria-live="polite" style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                  No image selected.
                </span>
              )}
            </div>

            {/* Terms and conditions - FULL WIDTH */}
            <label style={{ display: 'grid', gap: 6, fontSize: 12, gridColumn: '1 / -1' }}>
              <span style={{ fontWeight: 500 }}>Terms and conditions</span>
              <textarea
                rows={3}
                maxLength={5000}
                style={{ ...fieldStyle, resize: 'vertical' }}
                value={terms}
                onChange={event => setTerms(event.target.value)}
                placeholder="Optional terms, exclusions, validity conditions, etc."
              />
            </label>
            <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button className="btn btn-secondary btn-sm" type="button" onClick={() => setPreview(value => !value)}><ImagePlus size={14} /> {preview ? 'Hide preview' : 'Preview offer'}</button>
              <button className="btn btn-primary btn-sm" type="submit" disabled={createMutation.isPending}>{createMutation.isPending ? 'Saving…' : editingCampaignId ? 'Update draft' : 'Save draft'}</button>
            </div>
            <p style={{ gridColumn: '1 / -1', margin: 0, fontSize: 11, color: 'var(--color-muted-foreground)' }}>
              Advertised offers do not modify invoices. Actual discounts remain subject to existing POS discount rules and authorization.
            </p>
          </form>
          {preview && <aside style={{ ...cardStyle, overflow: 'hidden' }}>
            <div style={{ textTransform: 'uppercase', fontSize: 10, letterSpacing: 1.2, color: 'hsl(var(--primary))', fontWeight: 700 }}>Offer preview</div>
            {allPreviewImages.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: allPreviewImages.length > 1 ? 'repeat(auto-fit, minmax(130px, 1fr))' : '1fr', gap: 8, margin: '12px 0' }}>
                {allPreviewImages.map((src, idx) => (
                  <img
                    key={src + idx}
                    alt={`Promotional poster preview ${idx + 1}`}
                    src={src}
                    style={{ width: '100%', maxHeight: allPreviewImages.length > 1 ? 140 : 210, objectFit: 'cover', borderRadius: 5 }}
                  />
                ))}
              </div>
            )}
            <h2 style={{ fontSize: 20, margin: '10px 0 5px' }}>{title || 'Offer title'}</h2>
            <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.55, fontSize: 13 }}>{description || 'Your promotional message appears here.'}</p>
            <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              {startsAt ? formatDate(startsAt) : 'Start date'} – {expiresAt ? formatDate(expiresAt) : 'Expiry date'}
            </p>
            {terms && <p style={{ borderTop: '1px solid var(--color-border)', paddingTop: 10, fontSize: 11 }}>{terms}</p>}
          </aside>}
        </div>
      ) : section === 'audience' ? (
        <section style={{ display: 'grid', gap: 14 }}>
          <div style={{ ...cardStyle, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>Offer
              <select aria-label="Choose campaign offer" style={{ ...fieldStyle, width: 210 }} value={activeCampaign?.id ?? ''} onChange={event => setActiveCampaign(campaigns.find(campaign => campaign.id === event.target.value) ?? null)}>
                <option value="">Select a saved draft</option>
                {campaigns.filter(campaign => campaign.status === 'DRAFT').map(campaign => <option value={campaign.id} key={campaign.id}>{campaign.title}</option>)}
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>Channel
              <select style={{ ...fieldStyle, width: 150 }} value={selectedChannel} onChange={event => { const channel = event.target.value as CampaignChannel; setSelectedChannel(channel); setSelectedChannels(new Set([channel])); setSelectedRecipients(new Set()); setAudiencePage(1) }}>
                {channelOptions.map(option => <option value={option.value} key={option.value}>{option.label}</option>)}
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>Segment
              <select style={{ ...fieldStyle, width: 190 }} value={segment} onChange={event => { setSegment(event.target.value); setAudiencePage(1) }}>
                <option value="all">All eligible customers</option>
                <option value="vip">VIP (₹200,000 spend or 500+ points)</option>
                <option value="loyal">Loyal (200+ loyalty points)</option>
                <option value="recent-purchase">Purchased in last 12 months</option>
              </select>
            </label>
            <input aria-label="Search audience" style={{ ...fieldStyle, flex: '1 1 180px' }} value={audienceSearch} onChange={event => { setAudienceSearch(event.target.value); setAudiencePage(1) }} placeholder="Search name, city, or state" />
            <input aria-label="Filter by city" style={{ ...fieldStyle, width: 150 }} value={city} onChange={event => { setCity(event.target.value); setAudiencePage(1) }} placeholder="City" />
            <input aria-label="Filter by state" style={{ ...fieldStyle, width: 150 }} value={state} onChange={event => { setState(event.target.value); setAudiencePage(1) }} placeholder="State" />
          </div>
          <div style={{ ...cardStyle, display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center' }}>
            <strong>Eligible on this search: {audience?.eligibleCount ?? '—'}</strong>
            <span>Excluded: {audience?.excludedCount ?? '—'}</span>
            <span>Selected: {selectedRecipients.size}</span>
            <button
              className="btn btn-secondary btn-sm"
              disabled={!matchingEligibleIds.length || audience?.truncated || exceedsRecipientLimit}
              onClick={() => setSelectedRecipients(previous => {
                const updated = new Set(previous)
                for (const id of matchingEligibleIds) {
                  if (allMatchingEligibleSelected) updated.delete(id)
                  else updated.add(id)
                }
                return updated
              })}
            >
              {allMatchingEligibleSelected ? 'Clear matching selection' : exceedsRecipientLimit ? 'Limit selection to 5,000' : `Select all eligible matching (${matchingEligibleIds.length})`}
            </button>
            {audience?.truncated && <span style={{ color: '#b54708' }}>Showing first 5,000 matching records. Narrow the search before selecting.</span>}
            <span style={{ flex: '1 1 100%', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Exclusion reasons: {audience ? Object.entries(audience.excludedReasons).map(([reason, count]) => `${reason}: ${count}`).join(' · ') || 'None' : 'Loading'}
            </span>
          </div>
          <div style={{ ...cardStyle, padding: 0, overflowX: 'auto' }}>
            {audienceQuery.isLoading ? <p style={{ padding: 20 }}>Loading existing customer records…</p>
              : audienceQuery.isError ? <p role="alert" style={{ padding: 20, color: '#b42318' }}>{audienceQuery.error.message}</p>
                : <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 700 }}>
                  <thead><tr>{['Select', 'Customer', 'Location', 'Loyalty', 'Eligibility', 'Consent action'].map(label => <th key={label} style={{ textAlign: 'left', padding: 11, fontSize: 11, borderBottom: '1px solid var(--color-border)' }}>{label}</th>)}</tr></thead>
                  <tbody>{(audience?.customers ?? []).map(customer => <tr key={customer.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: 11 }}><input type="checkbox" checked={selectedRecipients.has(customer.id)} disabled={!customer.eligible} onChange={() => toggleRecipient(customer.id)} aria-label={`Select ${customer.name}`} /></td>
                    <td style={{ padding: 11, fontSize: 12 }}>{customer.name}</td>
                    <td style={{ padding: 11, fontSize: 12 }}>{[customer.city, customer.state].filter(Boolean).join(', ') || '—'}</td>
                    <td style={{ padding: 11, fontSize: 12 }}>{customer.loyaltyPoints}</td>
                    <td style={{ padding: 11, fontSize: 12 }}>{customer.eligible ? <span style={{ color: '#16803c' }}>Eligible</span> : <span title={customer.exclusionReason ?? ''} style={{ color: '#b42318' }}>{customer.exclusionReason}</span>}</td>
                    <td style={{ padding: 11, fontSize: 12 }}><button className="btn btn-secondary btn-sm" onClick={() => setConsent(customer.id, customer.eligible ? 'REVOKED' : 'GRANTED')} disabled={consentMutation.isPending}>
                      {customer.eligible ? 'Suppress' : 'Record opt-in'}
                    </button></td>
                  </tr>)}</tbody>
                </table>}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 12, fontSize: 12 }}>
              <span>Page {audiencePage} of {Math.max(1, Math.ceil((audience?.total ?? 0) / 25))}</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-secondary btn-sm" disabled={audiencePage <= 1} onClick={() => setAudiencePage(page => page - 1)}><ChevronLeft size={14} /> Previous</button>
                <button className="btn btn-secondary btn-sm" disabled={audiencePage * 25 >= (audience?.total ?? 0)} onClick={() => setAudiencePage(page => page + 1)}>Next <ChevronRight size={14} /></button>
              </div>
            </div>
          </div>
          <div style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 12 }}>Selected customers: {selectedRecipients.size}. Customers without explicit channel consent are excluded.</span>
            <button className="btn btn-primary btn-sm" disabled={!selectedRecipients.size} onClick={() => setShowConfirmation(true)}>Review campaign delivery</button>
          </div>
        </section>
      ) : section === 'campaigns' ? (
        <section style={{ display: 'grid', gap: 14 }}>
          <div>
            <h2 style={{ fontSize: 16, margin: 0 }}>All campaigns</h2>
            <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '5px 0 0' }}>
              Search and filter offers, manage drafts, and open a campaign to inspect its delivery history.
            </p>
          </div>
          <div style={{ ...cardStyle, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 9, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Search size={16} />
              <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Campaigns matching active filters</span>
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => { resetForm(); setSection('create') }}>
              <Megaphone size={14} /> + Create New Offer
            </button>
          </div>
          {listQuery.isError && <div role="alert" style={{ ...cardStyle, color: '#b42318' }}>{listQuery.error.message}</div>}
          <div style={{ ...cardStyle, padding: 0, overflowX: 'auto' }}>
            {listQuery.isLoading ? <p style={{ padding: 20 }}>Loading campaigns…</p> : campaigns.length === 0 ? (
              <div style={{ padding: '36px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)', display: 'grid', placeItems: 'center', color: 'hsl(var(--primary))' }}>
                  <CalendarDays size={22} />
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--color-foreground)' }}>No campaigns match your filters</div>
                  <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--color-muted-foreground)', maxWidth: 440 }}>
                    No campaigns found for the selected scope or filters. Create a new festive or promotional offer to get started.
                  </p>
                </div>
                <button
                  className="btn btn-primary btn-sm"
                  type="button"
                  onClick={() => { resetForm(); setSection('create') }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Megaphone size={14} /> + Create New Offer
                </button>
              </div>
            ) : (
              <table style={{ width: '100%', minWidth: 780, borderCollapse: 'collapse' }}>
                <thead><tr>{['Offer', 'Type', 'Offer dates', 'Status', 'Recipients', 'Actions'].map(label => <th key={label} style={{ textAlign: 'left', padding: 12, fontSize: 11, borderBottom: '1px solid var(--color-border)' }}>{label}</th>)}</tr></thead>
                <tbody>{campaigns.map(campaign => <tr key={campaign.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                  <td style={{ padding: 12 }}><button aria-label={`View ${campaign.title} and delivery history`} onClick={() => setActiveCampaign(campaign)} style={{ border: 0, padding: 0, background: 'none', color: 'hsl(var(--primary))', fontWeight: 700, cursor: 'pointer' }}>{campaign.title}</button></td>
                  <td style={{ padding: 12, fontSize: 12 }}>{readableStatus(campaign.offerType)}</td>
                  <td style={{ padding: 12, fontSize: 12 }}>{formatDate(campaign.startsAt)} – {formatDate(campaign.expiresAt)}</td>
                  <td style={{ padding: 12 }}><StatusBadge status={campaign.status} /></td>
                  <td style={{ padding: 12, fontSize: 12 }}>{campaign._count?.recipients ?? 0}</td>
                  <td style={{ padding: 12, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    {campaign.status === 'DRAFT' && <button className="btn btn-secondary btn-sm" onClick={() => editCampaign(campaign)}>Edit</button>}
                    {campaign.status === 'DRAFT' && (
                      <button
                        className="btn btn-secondary btn-sm"
                        type="button"
                        style={{ color: 'hsl(var(--destructive))' }}
                        disabled={deleteMutation.isPending}
                        onClick={() => {
                          if (window.confirm(`Delete draft offer "${campaign.title}"?`)) {
                            deleteMutation.mutate(campaign.id)
                          }
                        }}
                        title="Delete draft offer"
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    )}
                    {campaign.status === 'SCHEDULED' && <button className="btn btn-secondary btn-sm" disabled={cancelMutation.isPending} onClick={() => {
                      if (window.confirm(`Cancel "${campaign.title}" before dispatch?`)) cancelMutation.mutate(campaign)
                    }}>Cancel</button>}
                    <button aria-label={`Export ${campaign.title} report`} className="btn btn-secondary btn-sm" onClick={() => void exportCampaign(campaign.id)}><Download size={13} /></button>
                    {campaign.status === 'DRAFT' && <button className="btn btn-secondary btn-sm" onClick={() => { setActiveCampaign(campaign); setShowConfirmation(true) }}><Send size={13} /> Review</button>}
                  </td>
                </tr>)}</tbody>
              </table>
            )}
          </div>
          <div style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 12 }}>
            <span>Page {campaignPage} of {Math.max(1, Math.ceil((listQuery.data?.total ?? 0) / 25))} · {listQuery.data?.total ?? 0} campaigns</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-secondary btn-sm" disabled={campaignPage <= 1} onClick={() => setCampaignPage(page => page - 1)}><ChevronLeft size={14} /> Previous</button>
              <button className="btn btn-secondary btn-sm" disabled={campaignPage * 25 >= (listQuery.data?.total ?? 0)} onClick={() => setCampaignPage(page => page + 1)}>Next <ChevronRight size={14} /></button>
            </div>
          </div>
        </section>
      ) : section === 'dashboard' ? (
        <section style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <h2 style={{ fontSize: 16, margin: 0 }}>Campaign performance</h2>
            <button
              className="btn btn-primary btn-sm"
              type="button"
              onClick={() => { resetForm(); setSection('create') }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Megaphone size={14} /> + Create New Offer
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
            {[
              ['Total campaigns', analytics?.totalCampaigns ?? 0],
              ['Active offers', analytics?.activeOffers ?? 0],
              ['Scheduled', analytics?.scheduledCampaigns ?? 0],
              ['Eligible recipients', analytics?.totalEligibleRecipients ?? 0],
              ['Messages sent', analytics?.sent ?? 0],
              ['Delivered', analytics?.delivered ?? 0],
              ['Failed', analytics?.failed ?? 0],
              ['Excluded', analytics?.excluded ?? 0],
              ['Delivery rate', analytics?.deliveryRate === null || analytics?.deliveryRate === undefined ? '—' : `${(analytics.deliveryRate * 100).toFixed(1)}%`],
              ['Clicked', analytics?.clicked ?? '—'],
              ['Redeemed', analytics?.redeemed ?? 'Not tracked'],
            ].map(([label, value]) => <div key={label} style={cardStyle}><div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{label}</div><div style={{ fontSize: 23, fontWeight: 700, marginTop: 9 }}>{busy ? '…' : value}</div></div>)}
          </div>
          {contextQuery.isSuccess && !Object.values(context.providers).some(Boolean) && <div style={{ ...cardStyle, display: 'flex', gap: 10, alignItems: 'flex-start', color: '#8a4b08', background: 'color-mix(in srgb, #f79009 8%, var(--color-card))' }}>
            <CircleAlert size={18} />
            <div><strong>Delivery providers are not configured.</strong><div style={{ fontSize: 12, marginTop: 4 }}>Sending, delivery, click, and conversion counts are not fabricated. Public offer pages are available, but no authenticated customer portal is configured.</div></div>
          </div>}
          {analytics?.byChannel.length ? <div style={{ ...cardStyle, overflowX: 'auto' }}>
            <h2 style={{ fontSize: 15, marginTop: 0 }}>Delivery metrics by channel</h2>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr>{['Channel', 'Status', 'Count'].map(item => <th key={item} style={{ textAlign: 'left', padding: 10, borderBottom: '1px solid var(--color-border)', fontSize: 11 }}>{item}</th>)}</tr></thead>
              <tbody>{analytics.byChannel.map(row => <tr key={`${row.channel}-${row.status}`}><td style={{ padding: 10 }}>{row.channel}</td><td style={{ padding: 10 }}>{readableStatus(row.status)}</td><td style={{ padding: 10 }}>{row._count._all}</td></tr>)}</tbody>
            </table>
          </div> : <div style={{ ...cardStyle, color: 'var(--color-muted-foreground)', fontSize: 12 }}>Delivery analytics become available when a configured provider records real delivery events.</div>}
          <div style={{ ...cardStyle, padding: 0, overflowX: 'auto' }}>
            {campaigns.length ? <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr>{['Campaign', 'Status', 'Created', 'Audience'].map(item => <th key={item} style={{ textAlign: 'left', padding: 12, fontSize: 11, borderBottom: '1px solid var(--color-border)' }}>{item}</th>)}</tr></thead>
              <tbody>{campaigns.slice(0, 6).map(item => <tr key={item.id}><td style={{ padding: 12 }}>{item.title}</td><td style={{ padding: 12 }}><StatusBadge status={item.status} /></td><td style={{ padding: 12 }}>{formatDate(item.createdAt)}</td><td style={{ padding: 12 }}>{item._count?.recipients ?? 0}</td></tr>)}</tbody>
            </table> : (
              <div style={{ padding: '36px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)', display: 'grid', placeItems: 'center', color: 'hsl(var(--primary))' }}>
                  <Megaphone size={22} />
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--color-foreground)' }}>No campaigns created yet</div>
                  <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--color-muted-foreground)', maxWidth: 440 }}>
                    Create an offer or choose a popular festive template above to launch your showroom's campaigns.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 }}>
                  <button
                    className="btn btn-primary btn-sm"
                    type="button"
                    onClick={() => { resetForm(); setSection('create') }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <Megaphone size={14} /> Create Your First Offer
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    type="button"
                    onClick={() => applyTemplate(FESTIVE_TEMPLATES[0])}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <Sparkles size={14} color="#EAB308" /> Use Diwali Dhamaka Template
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      ) : null}

      {activeCampaign && !showConfirmation && (
        <div role="dialog" aria-modal="true" aria-label="Campaign details" onClick={() => setActiveCampaign(null)} style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,.45)', display: 'grid', placeItems: 'center', padding: 16 }}>
          <div onClick={event => event.stopPropagation()} style={{ ...cardStyle, width: 'min(620px, 100%)', maxHeight: '85vh', overflow: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><h2 style={{ marginTop: 0 }}>{activeCampaign.title}</h2><button aria-label="Close" onClick={() => setActiveCampaign(null)}><X size={16} /></button></div>
            {activeCampaign.imageUrl && (
              <div style={{ display: 'grid', gridTemplateColumns: activeCampaign.imageUrl.includes(',') ? 'repeat(auto-fit, minmax(160px, 1fr))' : '1fr', gap: 8, margin: '10px 0' }}>
                {activeCampaign.imageUrl.split(',').map(s => s.trim()).filter(Boolean).map((src, idx) => (
                  <img
                    key={src + idx}
                    src={absoluteImageUrl(src)}
                    alt={`Offer poster ${idx + 1}`}
                    style={{ width: '100%', maxHeight: 220, objectFit: 'contain', borderRadius: 4, background: 'hsl(var(--muted))' }}
                  />
                ))}
              </div>
            )}
            <p style={{ whiteSpace: 'pre-wrap' }}>{activeCampaign.description}</p>
            <p>{readableStatus(activeCampaign.offerType)} · {formatDate(activeCampaign.startsAt)} – {formatDate(activeCampaign.expiresAt)}</p>
            {activeCampaign.terms && <p><strong>Terms:</strong> {activeCampaign.terms}</p>}
            <StatusBadge status={activeCampaign.status} />
            <h3 style={{ fontSize: 14, marginBottom: 6 }}>Delivery history</h3>
            {deliveryQuery.isLoading ? <p>Loading delivery history…</p>
              : deliveryQuery.isError ? <p role="alert" style={{ color: '#b42318' }}>{deliveryQuery.error.message}</p>
                : <div style={{ display: 'grid', gap: 8 }}>
                  {(deliveryQuery.data?.deliveries ?? []).map(delivery => <div key={delivery.id} style={{ borderTop: '1px solid var(--color-border)', paddingTop: 8, fontSize: 12 }}>
                    <strong>{delivery.customer.firstName} {delivery.customer.lastName}</strong> · {delivery.channel} · {readableStatus(delivery.status)}
                    {delivery.failureReason && <div style={{ color: '#b42318', marginTop: 3 }}>Failure: {delivery.failureReason}</div>}
                    <div style={{ color: 'var(--color-muted-foreground)', marginTop: 3 }}>Attempts: {delivery.attemptCount}; provider reference: {delivery.providerId || '—'}; {delivery.clickedAt ? 'clicked' : 'not clicked'}</div>
                  </div>)}
                  {deliveryQuery.data?.deliveries.length === 0 && <p>No recipient messages have been queued.</p>}
                  {deliveryQuery.data?.deliveries.some(delivery => delivery.status === 'FAILED') && <button className="btn btn-secondary btn-sm" disabled={retryMutation.isPending} onClick={() => retryMutation.mutate()}>
                    {retryMutation.isPending ? 'Retrying…' : 'Retry eligible failed messages'}
                  </button>}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 11 }}>
                    <span>Page {deliveryPage} of {Math.max(1, Math.ceil((deliveryQuery.data?.total ?? 0) / 50))} · {deliveryQuery.data?.total ?? 0} messages</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-secondary btn-sm" disabled={deliveryPage <= 1} onClick={() => setDeliveryPage(page => page - 1)}><ChevronLeft size={13} /> Previous</button>
                      <button className="btn btn-secondary btn-sm" disabled={deliveryPage * 50 >= (deliveryQuery.data?.total ?? 0)} onClick={() => setDeliveryPage(page => page + 1)}>Next <ChevronRight size={13} /></button>
                    </div>
                  </div>
                </div>}
          </div>
        </div>
      )}

      {showConfirmation && (
        <div role="dialog" aria-modal="true" aria-label="Confirm campaign delivery" onClick={() => setShowConfirmation(false)} style={{ position: 'fixed', inset: 0, zIndex: 55, background: 'rgba(0,0,0,.5)', display: 'grid', placeItems: 'center', padding: 16 }}>
          <div onClick={event => event.stopPropagation()} style={{ ...cardStyle, width: 'min(540px, 100%)' }}>
            <h2 style={{ marginTop: 0, fontSize: 18 }}>Review campaign delivery</h2>
            <p><strong>Offer:</strong> {activeCampaign?.title || 'Audience selection'}</p>
            <p><strong>Channel:</strong> {selectedChannel}</p>
            <p><strong>Selected recipients:</strong> {selectedRecipients.size}</p>
            <div style={{ margin: '12px 0' }}><strong>Delivery channels</strong><div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 8 }}>
              {channelOptions.map(option => <label key={option.value} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <input type="checkbox" checked={selectedChannels.has(option.value)} onChange={() => setSelectedChannels(previous => {
                  const next = new Set(previous)
                  if (next.has(option.value)) next.delete(option.value)
                  else next.add(option.value)
                  return next
                })} />
                {option.label} {context?.providers?.[option.value] ? <span style={{ color: '#16803c' }}>configured</span> : <span style={{ color: '#b54708' }}>not configured</span>}
              </label>)}
            </div></div>
            <p><strong>Offer dates:</strong> {activeCampaign ? `${formatDate(activeCampaign.startsAt)} – ${formatDate(activeCampaign.expiresAt)}` : 'Select a saved campaign before sending.'}</p>
            <label style={{ display: 'grid', gap: 6, fontSize: 12, marginBottom: 12 }}>Schedule for later (leave blank to send now)
              <input type="datetime-local" style={fieldStyle} value={scheduleTime} onChange={event => setScheduleTime(event.target.value)} />
            </label>
            {audience && <p style={{ fontSize: 12 }}>Eligible on current audience filter: {audience.eligibleCount}; excluded: {audience.excludedCount}. The server rechecks channel consent before queuing.</p>}
            <div role="alert" style={{ padding: 12, borderRadius: 6, background: 'color-mix(in srgb, #f79009 10%, var(--color-card))', fontSize: 12 }}>
              {selectedChannels.size > 0 && [...selectedChannels].every(channel => context?.providers?.[channel])
                ? 'Messages will be processed by the background delivery worker. Provider acceptance is reported separately from delivery.'
                : 'Choose only configured channels. Unconfigured providers cannot be queued, and no messages will be sent through them.'}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 15 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowConfirmation(false)}>Close</button>
              <button className="btn btn-primary btn-sm" disabled={!activeCampaign || !selectedRecipients.size || !selectedChannels.size || ![...selectedChannels].every(channel => context?.providers?.[channel]) || dispatchMutation.isPending} onClick={() => dispatchMutation.mutate({ scheduleAt: scheduleTime })}>
                <Send size={13} /> {dispatchMutation.isPending ? 'Queueing…' : scheduleTime ? 'Schedule campaign' : 'Queue campaign'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
