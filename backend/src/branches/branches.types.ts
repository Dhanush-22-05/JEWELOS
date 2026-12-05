import type { Prisma } from '@prisma/client'

export interface BranchView {
  id: string
  companyId: string
  name: string
  code: string
  status: string
  createdAt: Date
  updatedAt: Date
  warehousesCount: number
  membersCount: number
  inventoryItemsCount: number
  warehouses?: Array<{ id: string; name: string; status: string; city: string | null }>
  members?: Array<{
    userId: string
    userName: string
    userEmail: string
    roleCode: string
    roleName: string
  }>
  activeTransfersCount?: number
}

export interface BranchUserView {
  id: string
  userId: string
  name: string
  email: string
  phone: string | null
  roleId: string
  roleCode: 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | string
  roleName: string
  status: 'ACTIVE' | 'PENDING_SETUP'
  mustSetPassword: boolean
  hasPendingInvite: boolean
  assignedAt: Date
  branchId: string
  branchName: string
}

export interface AddBranchUserDto {
  name: string
  email: string
  phone?: string
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE'
}

export interface AddBranchUserResult {
  user: BranchUserView
  assignedExisting: boolean
  isNewAccount: boolean
  inviteToken: string | null
  inviteUrl: string | null
}

export interface UpdateBranchUserRoleDto {
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE'
}

export interface CreateBranchDto {
  name: string
  code?: string
  status?: 'ACTIVE' | 'INACTIVE'
  companyId?: string
}

export interface UpdateBranchDto {
  name?: string
  code?: string
  status?: 'ACTIVE' | 'INACTIVE'
}

export interface BranchQueryDto {
  search?: string
  status?: 'ACTIVE' | 'INACTIVE'
  companyId?: string
}

export interface BranchStatsDto {
  totalBranches: number
  activeBranches: number
  inactiveBranches: number
  totalWarehouses: number
  totalAssignedStaff: number
}

// ─────────────────────────────────────────────────────────────────────────────
// BRANCH LEADER (ADMIN & MANAGER) HIRING & ONBOARDING TYPES
// ─────────────────────────────────────────────────────────────────────────────

export interface HireBranchLeaderDto {
  name: string
  email: string
  phone: string
  designation: 'Branch Administrator' | 'Branch Manager'
}

export interface BranchLeaderDeliveryResult {
  email: {
    status: string
    message?: string
  }
  whatsapp: {
    status: string
    message?: string
  }
}

export interface BranchLeaderHiringResult {
  onboardingId: string
  token: string
  inviteUrl: string
  delivery: BranchLeaderDeliveryResult
  candidate: {
    id: string
    name: string
    email: string
    phone: string
    designation: string
    branchId: string
    branchName: string
    status: string
  }
}

export interface BranchLeaderDocumentView {
  id: string
  documentType: string
  fileName: string
  fileSize: number
  mimeType: string
  status: string
  rejectionReason: string | null
  version: number
  isLatest: boolean
  verifiedAt: Date | null
  createdAt: Date
}

export interface BranchLeaderApplicantView {
  id: string
  companyId: string
  branchId: string
  branchName: string
  branchCode: string
  name: string
  email: string
  phone: string
  normalizedPhone: string
  designation: string
  roleCode: 'ADMIN' | 'MANAGER'
  status: string
  verificationStatus: string
  emailDeliveryStatus: string
  whatsappDeliveryStatus: string
  emailVerified: boolean
  phoneVerified: boolean
  passwordSet: boolean
  bankDetailsSubmitted: boolean
  uploadedDocumentsCount: number
  approvedDocumentsCount: number
  totalRequiredDocuments: number
  allDocumentsApproved: boolean
  submittedAt: Date | null
  reviewedAt: Date | null
  reviewedByName: string | null
  rejectionReason: string | null
  hiredAt: Date | null
  employeeId: string | null
  userId: string | null
  userAccountActive: boolean
  createdAt: Date
  inviteUrl: string | null
  documents?: BranchLeaderDocumentView[]
}

