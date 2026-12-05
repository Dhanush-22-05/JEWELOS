import { prisma } from '../lib/prisma'
import { BadRequestError, NotFoundError } from '../common/errors/app-error'

export interface CreateHolidayCalendarDto {
  name: string
  year: number
  branchId?: string | null | undefined
  description?: string | null | undefined
  isDefault?: boolean | undefined
}

export interface UpdateHolidayCalendarDto {
  name?: string | undefined
  year?: number | undefined
  branchId?: string | null | undefined
  description?: string | null | undefined
  isDefault?: boolean | undefined
  isActive?: boolean | undefined
}

export interface CreateHolidayDto {
  holidayCalendarId: string
  name: string
  date: string | Date
  type?: string | undefined // PUBLIC, NATIONAL, FESTIVAL, COMPANY, OPTIONAL, SPECIAL
  description?: string | null | undefined
  isActive?: boolean | undefined
}

export interface UpdateHolidayDto {
  name?: string | undefined
  date?: string | Date | undefined
  type?: string | undefined
  description?: string | null | undefined
  isActive?: boolean | undefined
}

export class HolidayService {
  async listCalendars(companyId: string, branchId?: string, year?: number) {
    return prisma.holidayCalendar.findMany({
      where: {
        companyId,
        ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
        ...(year ? { year } : {}),
      },
      include: {
        branch: { select: { id: true, name: true } },
        _count: { select: { holidays: true } },
      },
      orderBy: [{ year: 'desc' }, { name: 'asc' }],
    })
  }

  async getCalendarById(id: string, companyId: string) {
    const calendar = await prisma.holidayCalendar.findFirst({
      where: { id, companyId },
      include: {
        branch: { select: { id: true, name: true } },
        holidays: {
          orderBy: { date: 'asc' },
        },
      },
    })
    if (!calendar) {
      throw new NotFoundError('Holiday calendar not found.')
    }
    return calendar
  }

  async createCalendar(companyId: string, dto: CreateHolidayCalendarDto) {
    const trimmedName = dto.name.trim()
    if (!trimmedName) {
      throw new BadRequestError('Calendar name is required.')
    }
    if (!dto.year || dto.year < 2000 || dto.year > 2100) {
      throw new BadRequestError('Valid calendar year is required.')
    }

    // Duplicate check
    const existing = await prisma.holidayCalendar.findFirst({
      where: {
        companyId,
        branchId: dto.branchId || null,
        year: dto.year,
        name: { equals: trimmedName, mode: 'insensitive' },
      },
    })
    if (existing) {
      throw new BadRequestError(`A calendar named '${trimmedName}' already exists for year ${dto.year}.`)
    }

    if (dto.isDefault) {
      await prisma.holidayCalendar.updateMany({
        where: { companyId, year: dto.year },
        data: { isDefault: false },
      })
    }

    return prisma.holidayCalendar.create({
      data: {
        companyId,
        branchId: dto.branchId || null,
        name: trimmedName,
        year: dto.year,
        description: dto.description?.trim() || null,
        isDefault: dto.isDefault ?? false,
      },
      include: {
        branch: { select: { id: true, name: true } },
        _count: { select: { holidays: true } },
      },
    })
  }

  async updateCalendar(id: string, companyId: string, dto: UpdateHolidayCalendarDto) {
    const existing = await this.getCalendarById(id, companyId)

    if (dto.name && dto.name.trim() !== existing.name) {
      const dup = await prisma.holidayCalendar.findFirst({
        where: {
          companyId,
          branchId: dto.branchId !== undefined ? (dto.branchId || null) : existing.branchId,
          year: dto.year ?? existing.year,
          name: { equals: dto.name.trim(), mode: 'insensitive' },
          NOT: { id },
        },
      })
      if (dup) {
        throw new BadRequestError(`A calendar named '${dto.name.trim()}' already exists.`)
      }
    }

    if (dto.isDefault) {
      await prisma.holidayCalendar.updateMany({
        where: { companyId, year: dto.year ?? existing.year, NOT: { id } },
        data: { isDefault: false },
      })
    }

    return prisma.holidayCalendar.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.year ? { year: dto.year } : {}),
        ...(dto.branchId !== undefined ? { branchId: dto.branchId || null } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        branch: { select: { id: true, name: true } },
        _count: { select: { holidays: true } },
      },
    })
  }

  async deleteCalendar(id: string, companyId: string) {
    const existing = await this.getCalendarById(id, companyId)
    // Check if holidays in this calendar are in locked payroll periods
    const holidays = await prisma.holiday.findMany({
      where: { holidayCalendarId: id },
      select: { date: true },
    })

    if (holidays.length > 0) {
      const dates = holidays.map((h) => h.date)
      const minDate = new Date(Math.min(...dates.map((d) => d.getTime())))
      const maxDate = new Date(Math.max(...dates.map((d) => d.getTime())))

      const lockedPeriod = await prisma.payrollPeriod.findFirst({
        where: {
          companyId,
          status: { in: ['LOCKED', 'PAID'] },
          startDate: { lte: maxDate },
          endDate: { gte: minDate },
        },
      })
      if (lockedPeriod) {
        throw new BadRequestError(
          `Cannot delete holiday calendar '${existing.name}' because it contains holidays referenced in locked/paid payroll periods. Deactivate the calendar instead.`
        )
      }
    }

    return prisma.holidayCalendar.delete({
      where: { id },
    })
  }

  // ─── Holidays ───────────────────────────────────────────────────────────────
  async listHolidays(
    companyId: string,
    filters?: {
      holidayCalendarId?: string | undefined
      branchId?: string | undefined
      year?: number | undefined
      startDate?: string | Date | undefined
      endDate?: string | Date | undefined
      isActive?: boolean | undefined
    } | undefined
  ) {
    const where: any = {
      holidayCalendar: { companyId },
    }

    if (filters?.holidayCalendarId) {
      where.holidayCalendarId = filters.holidayCalendarId
    }
    if (filters?.isActive !== undefined) {
      where.isActive = filters.isActive
    }
    if (filters?.startDate || filters?.endDate) {
      where.date = {}
      if (filters.startDate) where.date.gte = new Date(filters.startDate)
      if (filters.endDate) where.date.lte = new Date(filters.endDate)
    } else if (filters?.year) {
      const startOfYear = new Date(Date.UTC(filters.year, 0, 1))
      const endOfYear = new Date(Date.UTC(filters.year, 11, 31, 23, 59, 59, 999))
      where.date = { gte: startOfYear, lte: endOfYear }
    }

    return prisma.holiday.findMany({
      where,
      include: {
        holidayCalendar: {
          select: { id: true, name: true, year: true, branchId: true, isDefault: true },
        },
      },
      orderBy: { date: 'asc' },
    })
  }

  async createHoliday(companyId: string, dto: CreateHolidayDto) {
    const calendar = await prisma.holidayCalendar.findFirst({
      where: { id: dto.holidayCalendarId, companyId },
    })
    if (!calendar) {
      throw new NotFoundError('Holiday calendar not found.')
    }

    const holidayDate = new Date(dto.date)
    if (isNaN(holidayDate.getTime())) {
      throw new BadRequestError('Invalid holiday date.')
    }

    // Duplicate date protection within same calendar
    const existingOnDate = await prisma.holiday.findFirst({
      where: {
        holidayCalendarId: dto.holidayCalendarId,
        date: holidayDate,
      },
    })
    if (existingOnDate) {
      throw new BadRequestError(
        `A holiday '${existingOnDate.name}' is already defined for date ${holidayDate.toISOString().slice(0, 10)} in this calendar.`
      )
    }

    return prisma.holiday.create({
      data: {
        holidayCalendarId: dto.holidayCalendarId,
        name: dto.name.trim(),
        date: holidayDate,
        type: dto.type || 'PUBLIC',
        description: dto.description?.trim() || null,
        isActive: dto.isActive ?? true,
      },
      include: {
        holidayCalendar: {
          select: { id: true, name: true, year: true, branchId: true },
        },
      },
    })
  }

  async updateHoliday(id: string, companyId: string, dto: UpdateHolidayDto) {
    const existing = await prisma.holiday.findFirst({
      where: { id, holidayCalendar: { companyId } },
      include: { holidayCalendar: true },
    })
    if (!existing) {
      throw new NotFoundError('Holiday not found.')
    }

    let newDate = existing.date
    if (dto.date) {
      newDate = new Date(dto.date)
      if (isNaN(newDate.getTime())) {
        throw new BadRequestError('Invalid holiday date.')
      }
      if (newDate.getTime() !== existing.date.getTime()) {
        const dup = await prisma.holiday.findFirst({
          where: {
            holidayCalendarId: existing.holidayCalendarId,
            date: newDate,
            NOT: { id },
          },
        })
        if (dup) {
          throw new BadRequestError(
            `Another holiday '${dup.name}' already exists for date ${newDate.toISOString().slice(0, 10)} in this calendar.`
          )
        }
      }
    }

    return prisma.holiday.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.date ? { date: newDate } : {}),
        ...(dto.type ? { type: dto.type } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        holidayCalendar: {
          select: { id: true, name: true, year: true, branchId: true },
        },
      },
    })
  }

  async deleteHoliday(id: string, companyId: string) {
    const existing = await prisma.holiday.findFirst({
      where: { id, holidayCalendar: { companyId } },
    })
    if (!existing) {
      throw new NotFoundError('Holiday not found.')
    }

    // Check if date falls in locked/paid payroll period
    const lockedPeriod = await prisma.payrollPeriod.findFirst({
      where: {
        companyId,
        status: { in: ['LOCKED', 'PAID'] },
        startDate: { lte: existing.date },
        endDate: { gte: existing.date },
      },
    })
    if (lockedPeriod) {
      // Soft-deactivate instead of breaking locked payroll integrity
      return prisma.holiday.update({
        where: { id },
        data: { isActive: false },
      })
    }

    return prisma.holiday.delete({
      where: { id },
    })
  }

  /**
   * Helper: Get active holidays for a given company, branch, and date range.
   * Priority: Branch-specific active calendar > Default company calendar > Any active calendar for that year.
   */
  async getActiveHolidaysForDateRange(
    companyId: string,
    branchId: string | null | undefined,
    startDate: Date,
    endDate: Date
  ) {
    const startYear = startDate.getUTCFullYear()
    const endYear = endDate.getUTCFullYear()
    const years = Array.from(new Set([startYear, endYear]))

    // Find applicable calendars
    const calendars = await prisma.holidayCalendar.findMany({
      where: {
        companyId,
        isActive: true,
        year: { in: years },
        OR: [
          ...(branchId ? [{ branchId }] : []),
          { branchId: null },
        ],
      },
      include: {
        holidays: {
          where: {
            isActive: true,
            date: { gte: startDate, lte: endDate },
          },
        },
      },
    })

    // If branch specific calendar exists for a year, prefer it over company default
    const holidayMap = new Map<string, { id: string; name: string; date: Date; type: string }>()

    for (const cal of calendars) {
      for (const h of cal.holidays) {
        const dateKey = h.date.toISOString().slice(0, 10)
        // If already have a branch-specific holiday for this date, keep it
        if (!holidayMap.has(dateKey) || (cal.branchId && cal.branchId === branchId)) {
          holidayMap.set(dateKey, {
            id: h.id,
            name: h.name,
            date: h.date,
            type: h.type,
          })
        }
      }
    }

    return Array.from(holidayMap.values()).sort((a, b) => a.date.getTime() - b.date.getTime())
  }
}

export const holidayService = new HolidayService()
