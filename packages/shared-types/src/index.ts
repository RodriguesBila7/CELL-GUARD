export enum UserRole {
  OWNER = 'OWNER',
  PREMIUM_CUSTOMER = 'PREMIUM_CUSTOMER',
  ADMIN = 'ADMIN',
  SUPPORT_OPERATOR = 'SUPPORT_OPERATOR',
  SUPER_ADMIN = 'SUPER_ADMIN',
}

export enum UserStatus {
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
}

export enum DeviceBusinessStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  PROTECTION_ENABLED = 'PROTECTION_ENABLED',
  STOLEN = 'STOLEN',
  RECOVERY_IN_PROGRESS = 'RECOVERY_IN_PROGRESS',
  RECOVERED = 'RECOVERED',
  SUSPENDED = 'SUSPENDED',
  UNLINKED = 'UNLINKED',
}

export enum DeviceConnectivityStatus {
  ONLINE = 'ONLINE',
  OFFLINE = 'OFFLINE',
}

export enum EnrollmentType {
  CONSUMER = 'CONSUMER',
  ANDROID_ENTERPRISE = 'ANDROID_ENTERPRISE',
  ZERO_TOUCH = 'ZERO_TOUCH',
}

export enum EnrollmentStatus {
  PENDING = 'PENDING',
  ENROLLED = 'ENROLLED',
  REPROVISION_REQUIRED = 'REPROVISION_REQUIRED',
  REVOKED = 'REVOKED',
}

export { DevicePlatform } from './platforms';

export enum DeviceIdentifierType {
  IMEI = 'IMEI',
  SERIAL_NUMBER = 'SERIAL_NUMBER',
}

export enum DeviceKeyAlgorithm {
  ECDSA_P256 = 'ECDSA_P256',
  RSA_2048 = 'RSA_2048',
}

export enum DeviceKeyStatus {
  ACTIVE = 'ACTIVE',
  ROTATED = 'ROTATED',
  REVOKED = 'REVOKED',
}

export enum SubscriptionPlanTier {
  FREE = 'FREE',
  PREMIUM = 'PREMIUM',
  FAMILY = 'FAMILY',
  BUSINESS = 'BUSINESS',
  ENTERPRISE = 'ENTERPRISE',
}

export enum ConnectionType {
  WIFI = 'WIFI',
  MOBILE_DATA = 'MOBILE_DATA',
  OTHER = 'OTHER',
}

export enum TrackingProfile {
  NORMAL = 'NORMAL',
  PROTECTION = 'PROTECTION',
  RECOVERY = 'RECOVERY',
}

export enum RecoveryCaseStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  RECOVERED = 'RECOVERED',
  CLOSED_UNRECOVERED = 'CLOSED_UNRECOVERED',
}

export enum SubscriptionStatus {
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}

export enum BillingCycle {
  MONTHLY = 'MONTHLY',
  ANNUAL = 'ANNUAL',
}

export enum PaymentProvider {
  MPESA = 'MPESA',
  EMOLA = 'EMOLA',
  MKESH = 'MKESH',
  BANK_CARD = 'BANK_CARD',
  BANK_TRANSFER = 'BANK_TRANSFER',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
}

export enum MonitoringSessionType {
  VISUAL = 'VISUAL',
  AUDIO = 'AUDIO',
  DUAL = 'DUAL',
}

export enum MonitoringSessionStatus {
  ACTIVE = 'ACTIVE',
  STOPPED = 'STOPPED',
  EXPIRED = 'EXPIRED',
}

export enum MediaCaptureType {
  PHOTO_FRONT = 'PHOTO_FRONT',
  PHOTO_REAR = 'PHOTO_REAR',
  AUDIO_CLIP = 'AUDIO_CLIP',
}

export enum CameraLens {
  FRONT = 'FRONT',
  REAR = 'REAR',
}

export enum RemoteCommandType {
  REMOTE_LOCK = 'REMOTE_LOCK',
  AUDIBLE_ALARM = 'AUDIBLE_ALARM',
  LOCK_SCREEN_MESSAGE = 'LOCK_SCREEN_MESSAGE',
  DATA_PROTECTION = 'DATA_PROTECTION',
  REMOTE_WIPE = 'REMOTE_WIPE',
  CAPTURE_PHOTO_FRONT = 'CAPTURE_PHOTO_FRONT',
  CAPTURE_PHOTO_REAR = 'CAPTURE_PHOTO_REAR',
  RECORD_AUDIO = 'RECORD_AUDIO',
}

export enum RemoteCommandStatus {
  PENDING = 'PENDING',
  DELIVERED = 'DELIVERED',
  EXECUTED = 'EXECUTED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
}

export enum SecurityAlertType {
  SIM_CHANGED = 'SIM_CHANGED',
  CONNECTION_LOST = 'CONNECTION_LOST',
  STATUS_CHANGE = 'STATUS_CHANGE',
  PERMISSION_REVOKED = 'PERMISSION_REVOKED',
  REMOTE_COMMAND_ISSUED = 'REMOTE_COMMAND_ISSUED',
  MEDIA_SESSION_AUTHORIZED = 'MEDIA_SESSION_AUTHORIZED',
}

export enum SecurityAlertSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export enum SecurityAlertStatus {
  OPEN = 'OPEN',
  ACKNOWLEDGED = 'ACKNOWLEDGED',
  RESOLVED = 'RESOLVED',
}

export * from './device-catalog';
export * from './hardware-identifiers';
