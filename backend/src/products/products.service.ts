import { productsRepository, ProductsRepository } from './products.repository'
import type {
  CreateProductDto,
  UpdateProductDto,
  CreateCategoryDto,
  UpdateCategoryDto,
  ProductRecord,
  CategoryRecord,
  ProductListOptions,
  AuditContext,
  ProductUsageRecord,
} from './products.types'
import { NotFoundError } from '../common/errors/app-error'
import type { Prisma } from '@prisma/client'

export class ProductsService {
  constructor(private readonly repo: ProductsRepository = productsRepository) {}

  // ─── Categories ────────────────────────────────────────────────────────────
  async ensureDefaultCategories(companyId?: string | null): Promise<void> {
    return this.repo.ensureDefaultCategories(companyId)
  }

  async listCategories(scope: Prisma.ProductCategoryWhereInput): Promise<CategoryRecord[]> {
    return this.repo.findCategories(scope)
  }

  async getCategoryById(id: string): Promise<CategoryRecord> {
    const record = await this.repo.findCategoryById(id)
    if (!record) {
      throw new NotFoundError(`Category with ID '${id}' was not found.`)
    }
    return record
  }

  async createCategory(dto: CreateCategoryDto): Promise<CategoryRecord> {
    return this.repo.createCategory(dto)
  }

  async updateCategory(id: string, dto: UpdateCategoryDto): Promise<CategoryRecord> {
    await this.getCategoryById(id)
    return this.repo.updateCategory(id, dto)
  }

  // ─── Article Types ─────────────────────────────────────────────────────────
  async getArticleTypes(metal?: string): Promise<Record<string, string[]> | string[]> {
    return this.repo.getArticleTypes(metal)
  }

  // ─── Products ──────────────────────────────────────────────────────────────
  async listProducts(scope: Prisma.ProductWhereInput, options: ProductListOptions = {}) {
    const page = Math.max(1, options.page || 1)
    const limit = Math.min(500, Math.max(1, options.limit || 25))
    const skip = (page - 1) * limit

    const { records, total } = await this.repo.findManyProducts(scope, {
      ...options,
      skip,
      take: limit,
    })

    return {
      items: records,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }
  }

  async getProductById(id: string, scope: Prisma.ProductWhereInput = {}): Promise<ProductRecord> {
    const record = await this.repo.findProductById(id, scope)
    if (!record) {
      throw new NotFoundError(`Product with ID '${id}' was not found.`)
    }
    return record
  }

  async getProductUsage(id: string, scope: Prisma.ProductWhereInput = {}): Promise<ProductUsageRecord> {
    return this.repo.getProductUsage(id, scope)
  }

  async createProduct(dto: CreateProductDto, auditContext?: AuditContext): Promise<ProductRecord> {
    return this.repo.createProduct(dto, auditContext)
  }

  async updateProduct(
    id: string,
    dto: UpdateProductDto,
    scope: Prisma.ProductWhereInput = {},
    auditContext?: AuditContext
  ): Promise<ProductRecord> {
    return this.repo.updateProduct(id, dto, scope, auditContext)
  }

  async toggleProductStatus(
    id: string,
    scope: Prisma.ProductWhereInput = {},
    auditContext?: AuditContext
  ): Promise<ProductRecord> {
    const current = await this.getProductById(id, scope)
    const nextStatus = current.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
    return this.updateProduct(id, { status: nextStatus }, scope, auditContext)
  }

  async deleteProduct(
    id: string,
    scope: Prisma.ProductWhereInput = {},
    auditContext?: AuditContext
  ): Promise<ProductRecord> {
    return this.repo.deleteProduct(id, scope, auditContext)
  }
}

export const productsService = new ProductsService()
