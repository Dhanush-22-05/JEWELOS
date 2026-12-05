import type { Request, Response } from 'express'
import { developerService, DeveloperService } from './developer.service'

export class DeveloperController {
  constructor(private service: DeveloperService = developerService) {}

  // ─── API Keys ───────────────────────────────────────────────────────────────
  listApiKeys = async (req: Request, res: Response) => {
    try {
      const keys = await this.service.listApiKeys()
      res.status(200).json({ success: true, keys })
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }

  createApiKey = async (req: Request, res: Response) => {
    try {
      const { name, scopes, environment, expiresInDays } = req.body
      if (!name || typeof name !== 'string' || name.trim().length === 0) {
        res.status(400).json({ success: false, error: 'A valid key name is required.' })
        return
      }

      const result = await this.service.createApiKey({
        name,
        scopes,
        environment,
        ...(expiresInDays ? { expiresInDays: Number(expiresInDays) } : {}),
      })
      res.status(201).json({ success: true, ...result })
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }

  revokeApiKey = async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id)
      const updated = await this.service.revokeApiKey(id)
      res.status(200).json({ success: true, apiKey: updated })
    } catch (err) {
      res.status(404).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }

  regenerateApiKey = async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id)
      const result = await this.service.regenerateApiKey(id)
      res.status(201).json({ success: true, ...result })
    } catch (err) {
      res.status(404).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }

  deleteApiKey = async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id)
      const deleted = await this.service.deleteApiKey(id)
      res.status(200).json({ success: true, deleted })
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }

  // ─── Webhooks ──────────────────────────────────────────────────────────────
  listWebhooks = async (req: Request, res: Response) => {
    try {
      const webhooks = await this.service.listWebhooks()
      res.status(200).json({ success: true, webhooks })
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }

  createWebhook = async (req: Request, res: Response) => {
    try {
      const { url, description, secret, events } = req.body
      if (!url || typeof url !== 'string') {
        res.status(400).json({ success: false, error: 'A valid endpoint URL is required.' })
        return
      }

      const webhook = await this.service.createWebhook({
        url,
        description,
        secret,
        events: Array.isArray(events) ? events : ['*'],
      })
      res.status(201).json({ success: true, webhook })
    } catch (err) {
      res.status(400).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }

  updateWebhook = async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id)
      const webhook = await this.service.updateWebhook(id, req.body)
      res.status(200).json({ success: true, webhook })
    } catch (err) {
      res.status(400).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }

  deleteWebhook = async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id)
      const deleted = await this.service.deleteWebhook(id)
      res.status(200).json({ success: true, deleted })
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }

  testWebhook = async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id)
      const log = await this.service.testWebhook(id)
      res.status(200).json({ success: true, log })
    } catch (err) {
      res.status(400).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }

  listDeliveryLogs = async (req: Request, res: Response) => {
    try {
      const logs = await this.service.listDeliveryLogs()
      res.status(200).json({ success: true, logs })
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }

  clearDeliveryLogs = async (_req: Request, res: Response) => {
    try {
      const clearedCount = await this.service.clearDeliveryLogs()
      res.status(200).json({ success: true, clearedCount })
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }

  // ─── Health & Diagnostics ──────────────────────────────────────────────────
  getSystemHealth = async (req: Request, res: Response) => {
    try {
      const health = await this.service.getSystemHealth()
      res.status(200).json({ success: true, health })
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }

  pingDatabase = async (req: Request, res: Response) => {
    try {
      const result = await this.service.pingDatabase()
      res.status(200).json({ success: true, ...result })
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }

  // ─── Environment Config ────────────────────────────────────────────────────
  getEnvironmentConfig = async (req: Request, res: Response) => {
    try {
      const config = this.service.getEnvironmentConfig()
      res.status(200).json({ success: true, config })
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) })
    }
  }
}

export const developerController = new DeveloperController()

