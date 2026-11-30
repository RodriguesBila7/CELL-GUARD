export function StatusBadge({ status }: { status: string }) {
  let cls = 'mg-badge mg-badge-neutral';

  if (
    status === 'ONLINE' ||
    status === 'ACTIVE' ||
    status === 'PROTECTION_ENABLED' ||
    status === 'RECOVERED' ||
    status === 'CONFIRMED'
  ) {
    cls = 'mg-badge mg-badge-green';
  } else if (status === 'IN_PROGRESS' || status === 'ENROLLED') {
    cls = 'mg-badge mg-badge-blue';
  } else if (
    status === 'PENDING' ||
    status === 'PENDING_PAYMENT' ||
    status === 'PENDING_VERIFICATION' ||
    status === 'OPEN'
  ) {
    cls = 'mg-badge mg-badge-amber';
  } else if (
    status === 'STOLEN' ||
    status === 'RECOVERY_IN_PROGRESS' ||
    status === 'OFFLINE' ||
    status === 'SUSPENDED' ||
    status === 'FAILED' ||
    status === 'REVOKED'
  ) {
    cls = 'mg-badge mg-badge-red';
  }

  return <span className={cls}>{status}</span>;
}
