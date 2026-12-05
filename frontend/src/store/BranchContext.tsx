import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { branchApi, type AuthorizedBranchItem } from '@/api/branchApi'
import { useAuth } from './AuthContext'

export interface BranchContextValue {
  branches: AuthorizedBranchItem[]
  activeBranchId: string | null
  activeBranch: AuthorizedBranchItem | null
  isOrgAdmin: boolean
  canSwitchBranch: boolean
  hasNoBranch: boolean
  isLoading: boolean
  error: string | null
  setActiveBranchId: (branchId: string) => Promise<void>
  refreshBranches: () => Promise<void>
}

const BranchContext = createContext<BranchContextValue | null>(null)

export const ACTIVE_BRANCH_STORAGE_KEY = 'jwl_active_branch_id'

export function BranchProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()
  const prevUserIdRef = useRef<string | null>(null)

  const [branches, setBranches] = useState<AuthorizedBranchItem[]>([])
  const [activeBranchId, setActiveBranchIdState] = useState<string | null>(() => {
    try {
      const storedUser = localStorage.getItem('jwl_user')
      const storedBranch = localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY)
      if (storedUser && storedBranch) {
        const parsed = JSON.parse(storedUser)
        if (!parsed.isOrgAdmin && parsed.branchId && parsed.branchId !== storedBranch) {
          const authList = parsed.authorizedBranches || []
          if (!authList.some((b: any) => b.id === storedBranch)) {
            localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, parsed.branchId)
            sessionStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, parsed.branchId)
            return parsed.branchId
          }
        }
      }
    } catch {
      // ignore JSON parse error
    }
    return localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY) || null
  })
  const [isOrgAdmin, setIsOrgAdmin] = useState<boolean>(false)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  // Immediately reseed and strictly scope active branch whenever auth user changes
  useEffect(() => {
    if (!isAuthenticated || !user) {
      setBranches([])
      setActiveBranchIdState(null)
      setIsOrgAdmin(false)
      setIsLoading(false)
      localStorage.removeItem(ACTIVE_BRANCH_STORAGE_KEY)
      sessionStorage.removeItem(ACTIVE_BRANCH_STORAGE_KEY)
      queryClient.clear()
      prevUserIdRef.current = null
      return
    }

    if (prevUserIdRef.current !== user.id) {
      if (prevUserIdRef.current !== null) {
        queryClient.clear()
      }
      prevUserIdRef.current = user.id
      const userBranches = user.authorizedBranches || []
      const userIsAdmin = Boolean(user.isOrgAdmin)
      setIsOrgAdmin(userIsAdmin)

      if (userBranches.length > 0) {
        setBranches(userBranches)
      }

      const stored = localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY)
      if (!userIsAdmin) {
        // Scoped user: strictly ensure stored branch belongs to authorized list
        const isValid = userBranches.some((b) => b.id === stored)
        if (!isValid) {
          const fallbackId = user.branchId || userBranches[0]?.id || null
          setActiveBranchIdState(fallbackId)
          if (fallbackId) {
            localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, fallbackId)
            sessionStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, fallbackId)
          } else {
            localStorage.removeItem(ACTIVE_BRANCH_STORAGE_KEY)
            sessionStorage.removeItem(ACTIVE_BRANCH_STORAGE_KEY)
          }
        }
      }
    }
  }, [isAuthenticated, user])

  const activeBranch = useMemo(() => {
    if (!activeBranchId) return null
    return branches.find((b) => b.id === activeBranchId) || null
  }, [branches, activeBranchId])

  const canSwitchBranch = useMemo(() => {
    return isOrgAdmin || branches.length > 1
  }, [isOrgAdmin, branches.length])

  const hasNoBranch = useMemo(() => {
    return !isLoading && branches.length === 0
  }, [isLoading, branches.length])

  const fetchAuthorizedBranches = useCallback(async () => {
    if (!isAuthenticated) {
      setBranches([])
      setActiveBranchIdState(null)
      setIsOrgAdmin(false)
      setIsLoading(false)
      localStorage.removeItem(ACTIVE_BRANCH_STORAGE_KEY)
      sessionStorage.removeItem(ACTIVE_BRANCH_STORAGE_KEY)
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const data = await branchApi.getAuthorized()
      const list = data?.branches || []
      const isAdmin = Boolean(data?.isOrgAdmin)
      setBranches(list)
      setIsOrgAdmin(isAdmin)

      if (list.length === 0) {
        setActiveBranchIdState(null)
        localStorage.removeItem(ACTIVE_BRANCH_STORAGE_KEY)
        sessionStorage.removeItem(ACTIVE_BRANCH_STORAGE_KEY)
      } else {
        const storedBranchId = localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY)
        const validStored = (isAdmin || list.some((b) => b.id === storedBranchId)) && Boolean(storedBranchId) && list.some(b => b.id === storedBranchId)

        let selectedId: string
        if (validStored && storedBranchId) {
          selectedId = storedBranchId
        } else if (data.defaultBranchId && list.some((b) => b.id === data.defaultBranchId)) {
          selectedId = data.defaultBranchId
        } else {
          selectedId = list[0].id
        }

        setActiveBranchIdState(selectedId)
        localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, selectedId)
        sessionStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, selectedId)
      }
    } catch (err: any) {
      console.error('Failed to load authorized branches:', err)
      setError(err?.message || 'Failed to load authorized branches.')
    } finally {
      setIsLoading(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    if (!authLoading) {
      if (isAuthenticated) {
        void fetchAuthorizedBranches()
      } else {
        setIsLoading(false)
      }
    }
  }, [authLoading, isAuthenticated, fetchAuthorizedBranches, user?.id])

  const setActiveBranchId = useCallback(
    async (targetBranchId: string) => {
      const target = branches.find((b) => b.id === targetBranchId)
      if (!target) {
        throw new Error('Selected branch is not in your authorized branches list.')
      }

      if (targetBranchId === activeBranchId) {
        return
      }

      const prevBranchId = activeBranchId
      try {
        await branchApi.switchBranch(targetBranchId, prevBranchId || undefined)
      } catch (err: any) {
        console.error('Failed to switch branch on server:', err)
        throw err
      }

      setActiveBranchIdState(targetBranchId)
      localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, targetBranchId)
      sessionStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, targetBranchId)

      // Invalidate queries so that all branch-scoped data updates immediately without stale flashing
      await queryClient.invalidateQueries()

      // Dispatch event for any non-query subscribers
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('jwl:branch-changed', {
            detail: {
              previousBranchId: prevBranchId,
              branchId: targetBranchId,
              branchName: target.name,
              branchCode: target.code,
            },
          }),
        )
      }
    },
    [branches, activeBranchId, queryClient],
  )

  const value = useMemo<BranchContextValue>(
    () => ({
      branches,
      activeBranchId,
      activeBranch,
      isOrgAdmin,
      canSwitchBranch,
      hasNoBranch,
      isLoading,
      error,
      setActiveBranchId,
      refreshBranches: fetchAuthorizedBranches,
    }),
    [
      branches,
      activeBranchId,
      activeBranch,
      isOrgAdmin,
      canSwitchBranch,
      hasNoBranch,
      isLoading,
      error,
      setActiveBranchId,
      fetchAuthorizedBranches,
    ],
  )

  return <BranchContext.Provider value={value}>{children}</BranchContext.Provider>
}

const defaultContextValue: BranchContextValue = {
  branches: [],
  activeBranchId: null,
  activeBranch: null,
  isOrgAdmin: false,
  canSwitchBranch: false,
  hasNoBranch: false,
  isLoading: false,
  error: null,
  setActiveBranchId: async () => {},
  refreshBranches: async () => {},
}

export function useBranchContext(): BranchContextValue {
  const context = useContext(BranchContext)
  return context ?? defaultContextValue
}
