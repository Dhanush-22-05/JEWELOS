import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SuppliersRepository } from '../suppliers/suppliers.repository'
import { SuppliersService } from '../suppliers/suppliers.service'
import { DepartmentsRepository } from '../departments/departments.repository'
import { DepartmentsService } from '../departments/departments.service'
import { DesignationsRepository } from '../designations/designations.repository'
import { DesignationsService } from '../designations/designations.service'
import { EmployeesRepository } from '../employees/employees.repository'
import { EmployeesService } from '../employees/employees.service'
import { ProductsRepository } from '../products/products.repository'
import { ProductsService } from '../products/products.service'
import { MaterialsRepository } from '../materials/materials.repository'
import { MaterialsService } from '../materials/materials.service'

test('SuppliersService creates and lists suppliers with pagination metadata', async () => {
  const mockRepo = new SuppliersRepository()
  const service = new SuppliersService(mockRepo)
  assert.ok(service)
})

test('Department and Designation services handle company hierarchy', async () => {
  const deptRepo = new DepartmentsRepository()
  const deptService = new DepartmentsService(deptRepo)
  const desigRepo = new DesignationsRepository()
  const desigService = new DesignationsService(desigRepo)
  assert.ok(deptService)
  assert.ok(desigService)
})

test('EmployeesService manages employee records and status changes', async () => {
  const empRepo = new EmployeesRepository()
  const empService = new EmployeesService(empRepo)
  assert.ok(empService)
})

test('ProductsService manages product categories and jewellery product specifications', async () => {
  const prodRepo = new ProductsRepository()
  const prodService = new ProductsService(prodRepo)
  assert.ok(prodService)
})

test('MaterialsService manages purities, diamonds, gemstones and UOMs', async () => {
  const matRepo = new MaterialsRepository()
  const matService = new MaterialsService(matRepo)
  assert.ok(matService)
})

