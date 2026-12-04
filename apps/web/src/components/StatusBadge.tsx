export function StatusBadge({ status }: { status: string }) {
  let cls = 'mg-badge mg-badge-neutral';

  if (
    status === 'ONLINE' ||
    status === 'ACTIVE' ||
    status === 'PROTECTION_ENABLED' ||
    status === 'RECOVERED' ||
    status === 'CONFIRMED' ||
    status === 'EXECUTED' ||
    status === 'RESOLVED' ||
    status === 'READY'
  ) {
    cls = 'mg-badge mg-badge-green';
  } else if (
    status === 'IN_PROGRESS' ||
    status === 'ENROLLED' ||
    status === 'DELIVERED' ||
    status === 'ACKNOWLEDGED' ||
    status === 'LOW'
  ) {
    cls = 'mg-badge mg-badge-blue';
  } else if (
    status === 'PENDING' ||
    status === 'PENDING_PAYMENT' ||
    status === 'PENDING_VERIFICATION' ||
    status === 'OPEN' ||
    status === 'MEDIUM' ||
    status === 'HIGH'
  ) {
    cls = 'mg-badge mg-badge-amber';
  } else if (
    status === 'STOLEN' ||
    status === 'RECOVERY_IN_PROGRESS' ||
    status === 'OFFLINE' ||
    status === 'SUSPENDED' ||
    status === 'FAILED' ||
    status === 'REVOKED' ||
    status === 'CRITICAL' ||
    status === 'CHANGED' ||
    status === 'ABSENT' ||
    status === 'REJECTED'
  ) {
    cls = 'mg-badge mg-badge-red';
  }

  return <span className={cls}>{status}</span>;
}
