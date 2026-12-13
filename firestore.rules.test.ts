/**
 * Security Rules Specification Verification Suite for E Block Maintenance.
 * Covers all 12 "Dirty Dozen" adversarial payloads defined in security_spec.md.
 * Run against the Firebase Emulator with @firebase/rules-unit-testing when available.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Read of Flat PII',
    operation: 'get',
    path: '/users/uidA/societies/e-block/flats/E-101',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-User PII Theft',
    operation: 'get',
    path: '/users/uidA/societies/e-block/flats/E-101',
    auth: { uid: 'uidB', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Email Write',
    operation: 'create',
    path: '/users/uidA/societies/e-block',
    auth: { uid: 'uidA', email_verified: false },
    payload: { ownerId: 'uidA', society: 'E Block' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity Spoofing on Flat Create',
    operation: 'create',
    path: '/users/uidA/societies/e-block/flats/E-101',
    auth: { uid: 'uidA', email_verified: true },
    payload: { ownerId: 'uidB', no: 'E 101', name: 'Spoofed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Ghost Field Injection',
    operation: 'create',
    path: '/users/uidA/societies/e-block',
    auth: { uid: 'uidA', email_verified: true },
    payload: { ownerId: 'uidA', society: 'E Block', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Immutable ownerId Tampering on Update',
    operation: 'update',
    path: '/users/uidA/societies/e-block/flats/E-101',
    auth: { uid: 'uidA', email_verified: true },
    payload: { ownerId: 'uidB' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/users/uidA/societies/e-block/expenses/exp-1',
    auth: { uid: 'uidA', email_verified: true },
    payload: { ownerId: 'uidA', month: '2026-11', title: 'Cleaning', amt: 500, createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'ID Poisoning with Oversized Document ID',
    operation: 'create',
    path: `/users/uidA/societies/e-block/payments/${'x'.repeat(200)}`,
    auth: { uid: 'uidA', email_verified: true },
    payload: { ownerId: 'uidA' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Oversized String Resource Exhaustion',
    operation: 'create',
    path: '/users/uidA/societies/e-block/expenses/exp-2',
    auth: { uid: 'uidA', email_verified: true },
    payload: { ownerId: 'uidA', month: '2026-11', title: 'A'.repeat(10000), amt: 100 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Array Overflow & Type Poisoning in advMonths',
    operation: 'create',
    path: '/users/uidA/societies/e-block/payments/pay-1',
    auth: { uid: 'uidA', email_verified: true },
    payload: { ownerId: 'uidA', advMonths: Array.from({ length: 40 }, (_, i) => i) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Invalid Enum Value Poisoning on Flat Update',
    operation: 'update',
    path: '/users/uidA/societies/e-block/flats/E-101',
    auth: { uid: 'uidA', email_verified: true },
    payload: { type: 'Squatter', name: 12345 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Orphaned Subcollection Write Without Parent Society',
    operation: 'create',
    path: '/users/uidA/societies/non-existent/payments/pay-orphan',
    auth: { uid: 'uidA', email_verified: true },
    payload: { ownerId: 'uidA', flatNo: 'E 101', rc: 'EB-202611-001', month: '2026-11', amt: 1000 },
    expected: 'PERMISSION_DENIED',
  },
];
