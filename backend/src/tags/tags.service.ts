import { TagsRepository } from './tags.repository'
import { NotFoundError } from '../common/errors/app-error'
import type {
  ListTagsQuery,
  GenerateTagInput,
  GenerateBatchTagsInput,
  AssignHuidInput,
  PrintableTagDto,
  TagsSummaryDto,
} from './tags.types'

export class TagsService {
  constructor(private readonly tagsRepo = new TagsRepository()) {}

  async assignHuid(
    tagId: string,
    companyId: string,
    branchId: string | undefined,
    input: AssignHuidInput
  ) {
    return this.tagsRepo.assignHuidToTag(tagId, companyId, branchId, input)
  }

  async getTags(companyId: string, query: ListTagsQuery) {
    return this.tagsRepo.findTags(companyId, query)
  }

  async getTagsSummary(companyId: string, branchId?: string): Promise<TagsSummaryDto> {
    return this.tagsRepo.getTagsSummary(companyId, branchId)
  }

  async getTagById(id: string, companyId: string) {
    const tag = await this.tagsRepo.findTagById(id, companyId)
    if (!tag) {
      throw new NotFoundError(`Tag with ID '${id}' was not found.`)
    }
    return tag
  }

  async resolveTag(code: string, companyId: string, branchId?: string) {
    const result = await this.tagsRepo.resolveTagOrItem(code, companyId, branchId)
    if (!result) {
      throw new NotFoundError(`No jewellery item or tag matched code '${code}'.`)
    }
    return result
  }

  async generateTag(companyId: string, branchId: string | undefined, input: GenerateTagInput) {
    return this.tagsRepo.generateTagForItem(companyId, branchId, input)
  }

  async generateTagsBatch(companyId: string, branchId: string | undefined, input: GenerateBatchTagsInput) {
    return this.tagsRepo.generateTagsBatch(companyId, branchId, input)
  }

  async recordTagsPrinted(tagIds: string[], companyId: string, printedBy?: string) {
    return this.tagsRepo.recordTagsPrinted(tagIds, companyId, printedBy)
  }

  async getPrintableTag(id: string, companyId: string): Promise<PrintableTagDto> {
    const tag = await this.getTagById(id, companyId)
    return this.mapTagToPrintable(tag)
  }

  async getPrintableTagsBatch(ids: string[], companyId: string): Promise<PrintableTagDto[]> {
    const printables: PrintableTagDto[] = []
    for (const id of ids) {
      const tag = await this.tagsRepo.findTagById(id, companyId)
      if (tag) {
        printables.push(this.mapTagToPrintable(tag))
      }
    }
    return printables
  }

  private mapTagToPrintable(tag: any): PrintableTagDto {
    const item = tag.inventoryItem

    const qrData = {
      tagNumber: tag.tagNumber,
      huid: tag.huid || undefined,
      purity: tag.purity,
      gw: tag.grossWeight,
      nw: tag.netWeight,
      price: tag.price,
      itemCode: item?.itemCode || undefined,
      barcode: item?.barcode || undefined,
    }

    return {
      id: tag.id,
      tagNumber: tag.tagNumber,
      huid: tag.huid,
      category: tag.category,
      metal: tag.metal,
      purity: tag.purity,
      grossWeight: Number(tag.grossWeight) || 0,
      netWeight: Number(tag.netWeight) || 0,
      fineWeight: Number(tag.fineWeight) || 0,
      stoneWeight: Number(item?.stoneWeight) || 0,
      price: Number(tag.price) || 0,
      makingCharge: Number(item?.product?.makingCharge) || 0,
      branch: tag.branch || item?.branch?.name || 'Main Branch',
      warehouseName: item?.warehouse?.name || null,
      status: tag.status,
      isPrinted: Boolean(tag.isPrinted),
      printedAt: tag.printedAt ? tag.printedAt.toISOString() : null,
      printCount: Number(tag.printCount) || 0,
      itemCode: item?.itemCode || null,
      sku: item?.sku || null,
      barcode: item?.barcode || null,
      productName: item?.product?.name || item?.name || null,
      qrPayload: JSON.stringify(qrData),
      createdAt: tag.createdAt.toISOString(),
    }
  }

  async updateTagStatus(id: string, companyId: string, status: string) {
    return this.tagsRepo.updateTagStatus(id, companyId, status)
  }
}
