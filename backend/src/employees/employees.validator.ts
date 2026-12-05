import { z } from 'zod'

export const createEmployeeSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Employee name is required').max(150),
    phone: z.string().regex(/^[0-9+ -]{8,20}$/, 'Valid phone number is required'),
    email: z.string().email('Valid email is required').optional().or(z.literal('')),
    dateOfJoining: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').optional().or(z.literal('')),
    status: z.enum(['ACTIVE', 'INACTIVE', 'TERMINATED', 'ON_LEAVE']).optional().default('ACTIVE'),
    companyId: z.string().min(1, 'Company ID is required').optional(),
    branchId: z.string().optional(),
    departmentId: z.string().optional(),
    designationId: z.string().optional(),
    reportingManagerId: z.string().optional(),
    address: z.string().max(500).optional(),
    city: z.string().max(100).optional(),
    state: z.string().max(100).optional(),
    pincode: z.string().regex(/^[0-9]{5,10}$/, 'Valid postal code').optional().or(z.literal('')),
    emergencyContact: z.record(z.string(), z.unknown()).optional(),
    documents: z.record(z.string(), z.unknown()).optional(),
    notes: z.string().max(1000).optional(),
  }),
})

export const updateEmployeeSchema = z.object({
  params: z.object({
    id: z.string().min(1, 'Employee ID is required'),
  }),
  body: z.object({
    name: z.string().min(2).max(150).optional(),
    phone: z.string().regex(/^[0-9+ -]{8,20}$/).optional(),
    email: z.string().email().optional().or(z.literal('')),
    dateOfJoining: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
    status: z.enum(['ACTIVE', 'INACTIVE', 'TERMINATED', 'ON_LEAVE']).optional(),
    branchId: z.string().optional(),
    departmentId: z.string().optional(),
    designationId: z.string().optional(),
    reportingManagerId: z.string().optional(),
    address: z.string().max(500).optional(),
    city: z.string().max(100).optional(),
    state: z.string().max(100).optional(),
    pincode: z.string().optional(),
    emergencyContact: z.record(z.string(), z.unknown()).optional(),
    documents: z.record(z.string(), z.unknown()).optional(),
    notes: z.string().max(1000).optional(),
  }),
})

