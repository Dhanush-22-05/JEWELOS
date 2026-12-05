import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import { AppShell } from './layouts/AppShell'
import { Login } from './pages/Login'
import { RequireAuth } from './components/RequireAuth'
import { LoadingState } from './components/ui/states/LoadingState'
import { Onboarding, OnboardingReview, SetOnboardingPassword } from './pages/Onboarding'
import { EmployeeOnboardingPortal } from './pages/EmployeeOnboardingPortal'
const SetupPassword = lazy(() => import('./pages/SetupPassword').then(m => ({ default: m.SetupPassword })))

const Dashboard = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })))
const Customers = lazy(() => import('./pages/Customers').then(m => ({ default: m.Customers })))
const CustomerProfile = lazy(() => import('./pages/CustomerProfile').then(m => ({ default: m.CustomerProfile })))
const Products = lazy(() => import('./pages/Products').then(m => ({ default: m.Products })))
const Designs = lazy(() => import('./pages/Designs').then(m => ({ default: m.Designs })))
const CadModels = lazy(() => import('./pages/CadModels').then(m => ({ default: m.CadModels })))
const SeasonalCollections = lazy(() => import('./pages/SeasonalCollections').then(m => ({ default: m.SeasonalCollections })))
const DesignDetails = lazy(() => import('./pages/DesignDetails').then(m => ({ default: m.DesignDetails })))
const GoldRates = lazy(() => import('./pages/GoldRates').then(m => ({ default: m.GoldRates })))
const MeltingBatchDetails = lazy(() => import('./pages/MeltingBatchDetails').then(m => ({ default: m.MeltingBatchDetails })))
const Tags = lazy(() => import('./pages/Tags').then(m => ({ default: m.Tags })))
const TagDetails = lazy(() => import('./pages/TagDetails').then(m => ({ default: m.TagDetails })))
const Inventory = lazy(() => import('./pages/Inventory').then(m => ({ default: m.Inventory })))
const Pos = lazy(() => import('./pages/Pos').then(m => ({ default: m.Pos })))
const Purchases = lazy(() => import('./pages/Purchases').then(m => ({ default: m.Purchases })))
const OldGold = lazy(() => import('./pages/OldGold').then(m => ({ default: m.OldGold })))
const Repairs = lazy(() => import('./pages/Repairs').then(m => ({ default: m.Repairs })))
const ManufacturingWorkspace = lazy(() => import('./pages/ManufacturingWorkspace').then(m => ({ default: m.ManufacturingWorkspace })))
const Karigars = lazy(() => import('./pages/Karigars').then(m => ({ default: m.Karigars })))
const KarigarDetails = lazy(() => import('./pages/KarigarDetails').then(m => ({ default: m.KarigarDetails })))
const Accounting = lazy(() => import('./pages/Accounting').then(m => ({ default: m.Accounting })))
const Reports = lazy(() => import('./pages/Reports').then(m => ({ default: m.Reports })))
const SalesReport = lazy(() => import('./pages/SalesReport').then(m => ({ default: m.SalesReport })))
const Sales = lazy(() => import('./pages/Sales').then(m => ({ default: m.Sales })))
const CustomerAdvance = lazy(() => import('./pages/CustomerAdvance').then(m => ({ default: m.CustomerAdvance })))
const VipCustomers = lazy(() => import('./pages/VipCustomers').then(m => ({ default: m.VipCustomers })))
const CRMLeads = lazy(() => import('./pages/CRMLeads').then(m => ({ default: m.CRMLeads })))
const CRMOffers = lazy(() => import('./pages/CRMOffers').then(m => ({ default: m.CRMOffers })))
const CRMFeedback = lazy(() => import('./pages/CRMFeedback').then(m => ({ default: m.CRMFeedback })))
const Marketing = lazy(() => import('./pages/Marketing').then(m => ({ default: m.Marketing })))
const Orders = lazy(() => import('./pages/Orders').then(m => ({ default: m.Orders })))
const Audit = lazy(() => import('./pages/Audit').then(m => ({ default: m.Audit })))
const Approvals = lazy(() => import('./pages/Approvals').then(m => ({ default: m.Approvals })))
const Settings = lazy(() => import('./pages/Settings').then(m => ({ default: m.Settings })))
const HR = lazy(() => import('./pages/HR').then(m => ({ default: m.HR })))
const Notifications = lazy(() => import('./pages/Notifications').then(m => ({ default: m.Notifications })))
const CustomerFeedbackPortal = lazy(() => import('./pages/CustomerFeedbackPortal').then(m => ({ default: m.CustomerFeedbackPortal })))
const CustomerOfferPortal = lazy(() => import('./pages/CustomerOfferPortal').then(m => ({ default: m.CustomerOfferPortal })))
const JobApplicationPortal = lazy(() => import('./pages/JobApplicationPortal'))
const Branches = lazy(() => import('./pages/Branches').then(m => ({ default: m.Branches })))
const DiamondGemstones = lazy(() => import('./pages/DiamondGemstones').then(m => ({ default: m.DiamondGemstones })))
const Suppliers = lazy(() => import('./pages/Suppliers').then(m => ({ default: m.Suppliers })))
const Warehouses = lazy(() => import('./pages/Warehouses').then(m => ({ default: m.Warehouses })))
const Logistics = lazy(() => import('./pages/Logistics').then(m => ({ default: m.Logistics })))
const QualityControl = lazy(() => import('./pages/QualityControl').then(m => ({ default: m.QualityControl })))
const Developer = lazy(() => import('./pages/Developer').then(m => ({ default: m.Developer })))

function Placeholder({ title }: { title: string }) {
  return (
    <div>
      <div className="page-header">
        <div className="page-title">{title}</div>
      </div>
      <div className="data-table-wrap" style={{ padding: 40, textAlign: 'center' }}>
        <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: 0 }}>
          This module will be populated once the backend API is connected.
        </p>
      </div>
    </div>
  )
}

function OnboardingRouteDispatcher() {
  const { token } = useParams<{ token: string }>()
  const lower = (token || '').toLowerCase()
  if (['admin', 'manager', 'employee', 'watchman'].includes(lower)) {
    return <Onboarding formTypeOverride={lower as any} />
  }
  return <EmployeeOnboardingPortal />
}

// ─── App ─────────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<div style={{ padding: 40 }}><LoadingState /></div>}>
        <Routes>
          {/* Public */}
          <Route path="/login" element={<Login />} />
          <Route path="/feedback/:token" element={<CustomerFeedbackPortal />} />
          <Route path="/offer/:token" element={<CustomerOfferPortal />} />
          <Route path="/onboarding/activate" element={<SetOnboardingPassword />} />
          <Route path="/auth/setup-password" element={<SetupPassword />} />
          <Route path="/setup-password" element={<SetupPassword />} />
          <Route path="/onboarding/admin" element={<Onboarding formTypeOverride="admin" />} />
          <Route path="/onboarding/manager" element={<Onboarding formTypeOverride="manager" />} />
          <Route path="/onboarding/employee" element={<Onboarding formTypeOverride="employee" />} />
          <Route path="/onboarding/watchman" element={<Onboarding formTypeOverride="watchman" />} />
          <Route path="/onboarding/form/:formType" element={<Onboarding />} />
          <Route path="/onboarding/:token" element={<OnboardingRouteDispatcher />} />
          <Route path="/employee-onboarding/:token" element={<EmployeeOnboardingPortal />} />
          <Route path="/apply" element={<JobApplicationPortal />} />
          <Route path="/careers" element={<JobApplicationPortal />} />
          <Route path="/careers/:jobId" element={<JobApplicationPortal />} />

          {/* Protected — requires authentication */}
          <Route element={<RequireAuth />}>
            
            {/* POS gets full screen, no sidebar */}
            <Route path="/pos"               element={<Pos />} />

            {/* Standard Layout */}
            <Route element={<AppShell />}>
              <Route path="/"                  element={<Dashboard />} />
              <Route path="/hr"                element={<HR />} />
              <Route path="/hr/:tab"           element={<HR />} />
              <Route path="/customers"         element={<Customers />} />
              <Route path="/customers/:id"     element={<CustomerProfile />} />
              <Route path="/customer-advance"  element={<CustomerAdvance />} />
              <Route path="/customer-advances" element={<Navigate to="/customer-advance" replace />} />
              <Route path="/vip-customers"     element={<VipCustomers />} />
              <Route path="/crm-leads"         element={<CRMLeads />} />
              <Route path="/crm-feedback"      element={<CRMFeedback />} />
              <Route path="/feedback"          element={<Navigate to="/crm-feedback" replace />} />
              <Route path="/crm-offers"        element={<CRMOffers />} />
              <Route path="/products"          element={<Products />} />
              <Route path="/designs"           element={<Designs />} />
              <Route path="/designs/cad"       element={<CadModels />} />
              <Route path="/cad-models"        element={<Navigate to="/designs/cad" replace />} />
              <Route path="/designs/collections" element={<SeasonalCollections />} />
              <Route path="/seasonal-collections" element={<Navigate to="/designs/collections" replace />} />
              <Route path="/designs/:id"       element={<DesignDetails />} />
              <Route path="/tags"              element={<Tags />} />
              <Route path="/tags/:id"          element={<TagDetails />} />
              <Route path="/scanner"           element={<Navigate to="/tags?scan=true" replace />} />
              <Route path="/sales"             element={<Sales />} />
              <Route path="/sales/:id"         element={<Placeholder title="Sale Detail" />} />
              <Route path="/purchases"         element={<Purchases />} />
              <Route path="/purchases/:id"     element={<Placeholder title="Purchase Detail" />} />
              <Route path="/inventory"                 element={<Inventory />} />
              <Route path="/inventory/overview"        element={<Inventory defaultTab="OVERVIEW" />} />
              <Route path="/inventory/stock"           element={<Inventory defaultTab="STOCK" />} />
              <Route path="/inventory/transfers"       element={<Inventory defaultTab="TRANSFERS" />} />
              <Route path="/inventory/adjustments"     element={<Inventory defaultTab="ADJUSTMENTS" />} />
              <Route path="/inventory/count"           element={<Inventory defaultTab="COUNT" />} />
               <Route path="/inventory/reconciliation"  element={<Inventory defaultTab="RECONCILIATION" />} />
              <Route path="/inventory/ledger"          element={<Inventory defaultTab="LEDGER" />} />
              <Route path="/inventory/locations"       element={<Inventory defaultTab="LOCATIONS" />} />
              <Route path="/inventory/bins"            element={<Navigate to="/inventory/locations" replace />} />
              <Route path="/warehouses/bins"           element={<Navigate to="/inventory/locations" replace />} />
              <Route path="/reconciliation"            element={<Navigate to="/inventory/reconciliation" replace />} />
              <Route path="/inventory/:tab"            element={<Inventory />} />
              <Route path="/old-gold"          element={<OldGold />} />
              <Route path="/precious-metals"   element={<Navigate to="/metals" replace />} />
              <Route path="/orders"            element={<Orders />} />
              <Route path="/orders/:id"        element={<Placeholder title="Order Detail" />} />
              <Route path="/repairs"           element={<Repairs />} />
              <Route path="/repairs/:id"       element={<Repairs />} />
              <Route path="/manufacturing" element={<Navigate to="/manufacturing/dashboard" replace />} />
              <Route path="/manufacturing/dashboard" element={<ManufacturingWorkspace />} />
              <Route path="/manufacturing/orders" element={<ManufacturingWorkspace />} />
              <Route path="/manufacturing/boms" element={<ManufacturingWorkspace />} />
              <Route path="/manufacturing/job-cards" element={<ManufacturingWorkspace />} />
              <Route path="/manufacturing/materials" element={<ManufacturingWorkspace />} />
              <Route path="/manufacturing/outputs" element={<ManufacturingWorkspace />} />
              <Route path="/manufacturing/wastage" element={<ManufacturingWorkspace />} />
              <Route path="/manufacturing/costing" element={<ManufacturingWorkspace />} />
              <Route path="/karigars"          element={<Karigars />} />
              <Route path="/karigars/:id"      element={<KarigarDetails />} />
              <Route path="/accounting"        element={<Accounting />} />
              <Route path="/accounting/chart"  element={<Accounting defaultPage="CHART_OF_ACCOUNTS" />} />
              <Route path="/accounting/chart-of-accounts" element={<Navigate to="/accounting" replace />} />
              <Route path="/accounting/ledger" element={<Accounting defaultPage="GENERAL_LEDGER" />} />
              <Route path="/accounting/payments" element={<Accounting defaultPage="PAYMENTS" />} />
              <Route path="/accounting/receipts" element={<Accounting defaultPage="RECEIPTS" />} />
              <Route path="/accounting/journal" element={<Accounting defaultPage="JOURNAL_ENTRIES" />} />
              <Route path="/accounting/journal-entries" element={<Navigate to="/accounting/journal" replace />} />
              <Route path="/accounting/vouchers" element={<Navigate to="/accounting/payments" replace />} />
              <Route path="/accounting/gst"    element={<Accounting defaultPage="GST_RETURNS" />} />
              <Route path="/accounting/reports" element={<Accounting defaultPage="FINANCIAL_REPORTS" />} />
              <Route path="/accounting/financial-reports" element={<Navigate to="/accounting/reports" replace />} />
              <Route path="/accounting/:tab"   element={<Accounting />} />
              <Route path="/gold-rates"        element={<Navigate to="/metals" replace />} />
              <Route path="/metals"            element={<GoldRates />} />
              <Route path="/metals/melting/:id" element={<MeltingBatchDetails />} />
               <Route path="/stones"            element={<DiamondGemstones />} />
              <Route path="/diamonds"          element={<Navigate to="/stones?tab=diamonds" replace />} />
              <Route path="/gemstones"         element={<Navigate to="/stones?tab=gemstones" replace />} />
              <Route path="/suppliers"         element={<Suppliers />} />
              <Route path="/suppliers/:id"     element={<Suppliers />} />
              <Route path="/warehouses"        element={<Warehouses />} />
              <Route path="/warehouses/:tab"   element={<Warehouses />} />
              <Route path="/marketing"         element={<Marketing />} />
              <Route path="/marketing/:tab"     element={<Marketing />} />
              <Route path="/logistics"         element={<Logistics />} />
              <Route path="/logistics/:tab"    element={<Logistics />} />
              <Route path="/qc"                element={<QualityControl />} />
              <Route path="/qc/:tab"           element={<QualityControl />} />
              <Route path="/quality-control"   element={<Navigate to="/qc" replace />} />
              <Route path="/quality-control/:tab" element={<Navigate to="/qc" replace />} />
              <Route path="/reports"           element={<Reports />} />
              <Route path="/sales-report"      element={<SalesReport />} />
              <Route path="/reports/sales"     element={<Navigate to="/sales-report" replace />} />
              <Route path="/reports/sales-report" element={<Navigate to="/sales-report" replace />} />
              <Route path="/sales/reports"     element={<Navigate to="/sales-report" replace />} />
              <Route path="/sales/report"      element={<Navigate to="/sales-report" replace />} />
              <Route path="/branches"          element={<Branches />} />
              <Route path="/admin/branches"    element={<Branches />} />
              <Route path="/notifications"     element={<Notifications />} />
              <Route path="/admin"             element={<Navigate to="/audit" replace />} />
              <Route path="/audit"             element={<Audit />} />
              <Route path="/approvals"         element={<Approvals />} />
              <Route path="/crm"               element={<Navigate to="/customers" replace />} />
              <Route path="/settings"          element={<Settings />} />
              <Route path="/developer"         element={<Developer />} />
              <Route path="/developer/:tab"    element={<Developer />} />
              <Route path="/onboarding/review" element={<RequireAuth roles={['OWNER', 'ADMIN', 'MANAGER']}><OnboardingReview /></RequireAuth>} />
              <Route path="*"                  element={<Navigate to="/" replace />} />
            </Route>  {/* AppShell */}
          </Route>  {/* RequireAuth */}
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
