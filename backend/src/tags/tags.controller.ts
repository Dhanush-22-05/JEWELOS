import type { Request, Response, NextFunction } from 'express'
import { TagsService } from './tags.service'
import { createSuccessResponse } from '../common/types/api-response'
import { ForbiddenError, BadRequestError } from '../common/errors/app-error'
import { extractRequestedBranchId, type AuthenticatedUser } from '../middleware/authorization'
import {
  listTagsQuerySchema,
  generateTagSchema,
  generateBatchTagSchema,
  recordPrintSchema,
  resolveTagParamSchema,
  assignHuidSchema,
} from './tags.validator'
import type { ListTagsQuery, GenerateTagInput, GenerateBatchTagsInput, AssignHuidInput } from './tags.types'

export class TagsController {
  constructor(private readonly service = new TagsService()) {}

  private extractCompanyId(req: Request, res: Response): string {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication is required.')
    }
    const requestedCompanyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const companyId = requestedCompanyId || user.grants[0]?.companyId
    if (!companyId) {
      throw new ForbiddenError('Could not resolve company context for user.')
    }
    return companyId
  }

  getSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const requestedBranch = extractRequestedBranchId(req)
      const summary = await this.service.getTagsSummary(companyId, requestedBranch)
      res.json(createSuccessResponse(summary, 'Tag metrics summary retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  listTags = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const parsedQuery = listTagsQuerySchema.parse(req.query)

      // Apply branch filter if provided in query or header
      const requestedBranch = extractRequestedBranchId(req)
      if (requestedBranch && !parsedQuery.branchId) {
        parsedQuery.branchId = requestedBranch
      }

      const result = await this.service.getTags(companyId, parsedQuery as ListTagsQuery)
      res.json(
        createSuccessResponse(result.items, 'Tags retrieved successfully.', {
          page: result.page,
          limit: result.limit,
          total: result.total,
          totalPages: result.totalPages,
        })
      )
    } catch (err) {
      next(err)
    }
  }

  getTagById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const rawId = req.params.id
      const id = Array.isArray(rawId) ? rawId[0] : rawId
      if (!id) throw new BadRequestError('Tag ID is required.')

      const tag = await this.service.getTagById(id, companyId)
      res.json(createSuccessResponse(tag, 'Tag details retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  resolveTag = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const { code } = resolveTagParamSchema.parse(req.params)
      const branchId = extractRequestedBranchId(req)

      const result = await this.service.resolveTag(code, companyId, branchId)
      res.json(createSuccessResponse(result, 'Code resolved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  generateTag = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const input = generateTagSchema.parse(req.body)
      const branchId = extractRequestedBranchId(req)

      const tag = await this.service.generateTag(companyId, branchId, input as GenerateTagInput)
      res.status(201).json(createSuccessResponse(tag, 'Tag generated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  generateBatchTags = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const input = generateBatchTagSchema.parse(req.body)
      const branchId = extractRequestedBranchId(req)

      const tags = await this.service.generateTagsBatch(companyId, branchId, input as GenerateBatchTagsInput)
      res.status(201).json(createSuccessResponse(tags, `${tags.length} tags generated successfully.`))
    } catch (err) {
      next(err)
    }
  }

  recordPrint = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const rawId = req.params.id
      const id = Array.isArray(rawId) ? rawId[0] : rawId
      if (!id) throw new BadRequestError('Tag ID is required.')

      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const printedBy = user?.id || 'Authorized User'

      const result = await this.service.recordTagsPrinted([id], companyId, printedBy)
      res.json(createSuccessResponse(result, 'Tag print recorded.'))
    } catch (err) {
      next(err)
    }
  }

  recordBatchPrint = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const { tagIds } = recordPrintSchema.parse(req.body)

      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const printedBy = user?.id || 'Authorized User'

      const result = await this.service.recordTagsPrinted(tagIds, companyId, printedBy)
      res.json(createSuccessResponse(result, `${result.count} tag prints recorded.`))
    } catch (err) {
      next(err)
    }
  }

  getPrintableTag = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const rawId = req.params.id
      const id = Array.isArray(rawId) ? rawId[0] : rawId
      if (!id) throw new BadRequestError('Tag ID is required.')

      const printable = await this.service.getPrintableTag(id, companyId)
      res.json(createSuccessResponse(printable, 'Printable tag retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  getPrintableTagsBatch = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const { tagIds } = recordPrintSchema.parse(req.body)

      const printables = await this.service.getPrintableTagsBatch(tagIds, companyId)
      res.json(createSuccessResponse(printables, `${printables.length} printable tags retrieved.`))
    } catch (err) {
      next(err)
    }
  }

  assignHuid = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const requestedBranch = extractRequestedBranchId(req)
      const rawId = req.params.id
      const id = Array.isArray(rawId) ? rawId[0] : rawId
      if (!id) throw new BadRequestError('Tag ID is required.')

      const input = assignHuidSchema.parse(req.body)
      const result = await this.service.assignHuid(id, companyId, requestedBranch, input)
      res.json(createSuccessResponse(result, 'HUID successfully assigned to jewellery tag.'))
    } catch (err) {
      next(err)
    }
  }
}

export const tagsController = new TagsController()

