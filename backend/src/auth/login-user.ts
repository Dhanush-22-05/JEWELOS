export interface LoginMembershipSnapshot {
  id: string
  name: string
  email: string
  role: string
  companyMemberships: {
    company: { status: string }
    role: { code: string; permissions: { permissionCode: string }[] }
  }[]
  branchMemberships: {
    branch: { id: string; name: string; status: string }
    company: { status: string }
    role: { code: string; permissions: { permissionCode: string }[] }
  }[]
}

export function buildLoginUserView(user: LoginMembershipSnapshot) {
  const activeCompanyMemberships = user.companyMemberships
    .filter(membership => membership.company.status === 'ACTIVE')
  const activeBranchMemberships = user.branchMemberships
    .filter(membership => membership.company.status === 'ACTIVE' && membership.branch.status === 'ACTIVE')
  const permissions = new Set([
    ...activeCompanyMemberships.flatMap(({ role }) => role.permissions.map(({ permissionCode }) => permissionCode)),
    ...activeBranchMemberships.flatMap(({ role }) => role.permissions.map(({ permissionCode }) => permissionCode)),
  ])
  const branches = [...new Map(
    activeBranchMemberships.map(({ branch }) => [branch.id, branch]),
  ).values()]
  const roles = new Set([
    ...activeCompanyMemberships.map(({ role }) => role.code),
    ...activeBranchMemberships.map(({ role }) => role.code),
  ])
  const [firstName = '', ...lastNames] = user.name.trim().split(/\s+/)
  const branch = branches.length === 1 ? branches[0] : null
  const isOrgAdmin = activeCompanyMemberships.some(m => m.role.code === 'OWNER' || m.role.code === 'ADMIN')

  return {
    id: user.id,
    firstName,
    lastName: lastNames.join(' '),
    email: user.email,
    role: roles.size === 1 ? [...roles][0] : user.role,
    branchId: branch?.id ?? null,
    branchName: branch?.name ?? null,
    isOrgAdmin,
    authorizedBranches: branches,
    permissions: [...permissions],
    hasActiveMembership: activeCompanyMemberships.length > 0 || activeBranchMemberships.length > 0,
  }
}
