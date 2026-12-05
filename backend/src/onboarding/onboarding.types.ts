// ============================================================
// JEWELOS — Employee Onboarding Types
// ============================================================

export type OnboardingStatus =
  | 'ONBOARDING_INVITED'
  | 'CONTACT_VERIFICATION_PENDING'
  | 'CONTACT_VERIFIED'
  | 'DOCUMENTS_IN_PROGRESS'
  | 'READY_FOR_SUBMISSION'
  | 'SUBMITTED'
  | 'UNDER_VERIFICATION'
  | 'REJECTED'
  | 'REUPLOAD_REQUIRED'
  | 'CORRECTION_REQUIRED'
  | 'CORRECTIONS_IN_PROGRESS'
  | 'RESUBMITTED'
  | 'VERIFIED'
  | 'HIRED'

export type VerificationStatus = 'PENDING' | 'REUPLOAD_REQUIRED' | 'VERIFIED' | 'REJECTED'

export type DocumentType =
  | 'PASSPORT_PHOTO'
  | 'AADHAAR_FRONT'
  | 'AADHAAR_BACK'
  | 'PAN_FRONT'
  | 'PAN_BACK'
  | 'BANK_BOOK'

export type DocumentStatus = 'PENDING_VERIFICATION' | 'APPROVED' | 'REJECTED'

export type OtpType = 'EMAIL' | 'PHONE'

export type DeliveryStatus = 'PENDING' | 'SENT' | 'FAILED' | 'NOT_CONFIGURED' | 'WAITING_MANUAL_SEND'

export interface CreateOnboardingInviteDto {
  name: string
  email: string
  phone: string
  departmentId: string
  designationId: string
  workerCategory?: 'PERMANENT_EMPLOYEE' | 'CONTRACT_WORKER'
  companyId: string
  branchId?: string
  createdBy?: string
}

export interface SendOtpDto {
  onboardingId: string
  type: OtpType
}

export interface VerifyOtpDto {
  onboardingId: string
  type: OtpType
  otp: string
}

export interface UploadDocumentDto {
  onboardingId: string
  documentType: DocumentType
  fileName: string
  fileSize: number
  mimeType: string
  filePath: string
}

export interface VerifyDocumentDto {
  onboardingId: string
  documentId: string
  action: 'APPROVE' | 'REJECT'
  rejectionReason?: string
}

export interface BankDetailsInput {
  accountHolderName: string
  accountNumber: string
  accountNumberConfirm: string
  ifscCode: string
  bankName: string
  branchName: string
}

export interface UpdateBankDetailsDto {
  onboardingId: string
  accountHolderName: string
  accountNumber: string
  ifscCode: string
  bankName: string
  branchName: string
}

export interface UpdateProfileDto {
  onboardingId: string
  name?: string
  email?: string
  phone?: string
  password?: string
  confirmPassword?: string
}

export interface SetPasswordDto {
  onboardingId: string
  password: string
}

export interface HireEmployeeDto {
  onboardingId: string
  dateOfJoining?: string
}

export interface RejectDocumentDto {
  rejectionReason: string
}

export interface MaskedBankDetails {
  accountHolderName: string
  maskedAccountNumber: string
  ifscCode: string
  bankName: string
  branchName: string
}

export const VALID_DOCUMENT_TYPES: DocumentType[] = [
  'PASSPORT_PHOTO',
  'AADHAAR_FRONT',
  'AADHAAR_BACK',
  'PAN_FRONT',
  'PAN_BACK',
  'BANK_BOOK',
]

// File size limits in bytes
export const DOCUMENT_SIZE_LIMITS: Record<DocumentType, { min: number; max: number }> = {
  PASSPORT_PHOTO: { min: 307200, max: 614400 }, // 300KB - 600KB
  AADHAAR_FRONT: { min: 512000, max: 819200 },  // 500KB - 800KB
  AADHAAR_BACK: { min: 512000, max: 819200 },   // 500KB - 800KB
  PAN_FRONT: { min: 512000, max: 819200 },      // 500KB - 800KB
  PAN_BACK: { min: 512000, max: 819200 },       // 500KB - 800KB
  BANK_BOOK: { min: 512000, max: 819200 },      // 500KB - 800KB
}

export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/

export const ACTIVE_ONBOARDING_STATUSES: OnboardingStatus[] = [
  'ONBOARDING_INVITED',
  'CONTACT_VERIFICATION_PENDING',
  'CONTACT_VERIFIED',
  'DOCUMENTS_IN_PROGRESS',
  'READY_FOR_SUBMISSION',
  'SUBMITTED',
  'UNDER_VERIFICATION',
  'VERIFIED',
  'REUPLOAD_REQUIRED',
  'CORRECTION_REQUIRED',
  'CORRECTIONS_IN_PROGRESS',
  'RESUBMITTED',
]

export interface RecordGoogleFormSubmissionDto {
  responseId?: string
  submittedAt?: string
  email?: string
}

export interface SubmitCorrectionsDto {
  comments?: string
}

