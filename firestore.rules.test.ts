/**
 * Security Rules Verification Suite (Phase 0)
 * Documents assertions for the 12 Dirty Dozen adversarial payloads against firestore.rules.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; emailVerified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated workspace create',
    operation: 'create',
    path: '/workspaces/userA',
    auth: null,
    payload: { ownerUid: 'userA', displayName: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email spoof attempt',
    operation: 'create',
    path: '/workspaces/userA',
    auth: { uid: 'userA', emailVerified: false },
    payload: { ownerUid: 'userA', displayName: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-tenant quotation list query',
    operation: 'list',
    path: '/workspaces/userA/staff/staff1/quotations',
    auth: { uid: 'userB', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Owner UID spoofing on staff create',
    operation: 'create',
    path: '/workspaces/userA/staff/staff1',
    auth: { uid: 'userB', emailVerified: true },
    payload: { id: 'staff1', ownerUid: 'userA', name: 'Ali' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Oversized document ID poisoning',
    operation: 'create',
    path: `/workspaces/userA/staff/${'x'.repeat(200)}`,
    auth: { uid: 'userA', emailVerified: true },
    payload: { id: 'x'.repeat(200), ownerUid: 'userA', name: 'Ali' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow/ghost field injection on quotation',
    operation: 'create',
    path: '/workspaces/userA/staff/staff1/quotations/qt1',
    auth: { uid: 'userA', emailVerified: true },
    payload: { id: 'qt1', ownerUid: 'userA', staffId: 'staff1', adminOverride: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned client create without existing parent staff doc',
    operation: 'create',
    path: '/workspaces/userA/staff/nonexistent/clients/c1',
    auth: { uid: 'userA', emailVerified: true },
    payload: { id: 'c1', ownerUid: 'userA', staffId: 'nonexistent', name: 'Client A', address: '' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable ownerUid/createdAt mutation on quotation update',
    operation: 'update',
    path: '/workspaces/userA/staff/staff1/quotations/qt1',
    auth: { uid: 'userA', emailVerified: true },
    payload: { ownerUid: 'userB' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-forged timestamp on workspace create',
    operation: 'create',
    path: '/workspaces/userA',
    auth: { uid: 'userA', emailVerified: true },
    payload: {
      ownerUid: 'userA',
      displayName: 'Test',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Negative deliveryCharges financial poisoning',
    operation: 'update',
    path: '/workspaces/userA/staff/staff1/quotations/qt1',
    auth: { uid: 'userA', emailVerified: true },
    payload: { deliveryCharges: -150 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized clientName Denial-of-Wallet payload',
    operation: 'create',
    path: '/workspaces/userA/staff/staff1/clients/c1',
    auth: { uid: 'userA', emailVerified: true },
    payload: { id: 'c1', ownerUid: 'userA', staffId: 'staff1', name: 'A'.repeat(2000), address: '' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Nested seller map shadow key injection',
    operation: 'update',
    path: '/workspaces/userA/staff/staff1',
    auth: { uid: 'userA', emailVerified: true },
    payload: { seller: { companyNamePrimary: 'ABC', ghostKey: 'evil' } },
    expected: 'PERMISSION_DENIED',
  },
];
