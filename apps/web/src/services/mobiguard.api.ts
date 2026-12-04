import type { HealthCheckResponse } from '@mobiguard/api-contracts';
import type {
  BillingCycle,
  ConnectionType,
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  DeviceIdentifierType,
  DeviceKeyAlgorithm,
  DeviceKeyStatus,
  DevicePlatform,
  EnrollmentStatus,
  EnrollmentType,
  PaymentProvider,
  PaymentStatus,
  RecoveryCaseStatus,
  SubscriptionPlanTier,
  SubscriptionStatus,
  TrackingProfile,
  UserRole,
  UserStatus,
} from '@mobiguard/shared-types';
import { apiRequest } from './api-client';

export interface UserProfile {
  id: string;
  fullName: string;
  phoneNumber: string;
  email: string | null;
  role: UserRole;
  status: UserStatus;
  phoneVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSession {
  user: UserProfile;
  tokens: {
    accessToken: string;
    refreshToken: string;
    tokenType: 'Bearer';
    expiresInSeconds: number;
  };
}

export interface DeviceRecord {
  id: string;
  deviceCode: string;
  ownerUserId: string;
  nickname: string | null;
  brand: string;
  model: string;
  platform: DevicePlatform;
  osVersion: string | null;
  networkGeneration: string | null;
  appVersion: string | null;
  businessStatus: DeviceBusinessStatus;
  connectivityStatus: DeviceConnectivityStatus;
  enrollmentType: EnrollmentType;
  trackingConsent: boolean;
  trackingConsentAt: string | null;
  lastSeenAt: string | null;
  unlinkedAt: string | null;
  identifiers: Array<{
    identifierType: DeviceIdentifierType;
    maskedValue: string;
  }>;
  activeKey: {
    id: string;
    keyVersion: number;
    algorithm: DeviceKeyAlgorithm;
    fingerprintSha256: string;
    status: DeviceKeyStatus;
    lastVerifiedAt: string | null;
  } | null;
  enrollment: {
    enrollmentType: EnrollmentType;
    status: EnrollmentStatus;
    enrolledAt: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeviceEventRecord {
  id: string;
  deviceId: string;
  eventType: string;
  actorUserId: string | null;
  payload: Record<string, unknown> | null;
  createdAt: string;
}

export interface LocationPoint {
  id: string;
  deviceId: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  altitudeMeters: number | null;
  speedMps: number | null;
  headingDegrees: number | null;
  batteryLevel: number | null;
  connectionType: ConnectionType;
  provider: string;
  notes?: string | null;
  recordedAt: string;
  receivedAt: string;
  ageSeconds: number;
  isStale: boolean;
}

export interface LatestLocationResponse {
  deviceId: string;
  deviceCode: string;
  businessStatus: DeviceBusinessStatus;
  connectivityStatus: DeviceConnectivityStatus;
  trackingConsent: boolean;
  hasLocation: boolean;
  location: LocationPoint | null;
}

export interface LocationStatusResponse {
  deviceId: string;
  deviceCode: string;
  businessStatus: DeviceBusinessStatus;
  connectivityStatus: DeviceConnectivityStatus;
  trackingConsent: boolean;
  foregroundPermissionGranted: boolean;
  backgroundPermissionGranted: boolean;
  gpsEnabled: boolean;
  connectionType: ConnectionType | null;
  trackingProfile: TrackingProfile;
  lastSeenAt: string | null;
  lastStatusAt: string | null;
  lastLocationRecordedAt: string | null;
  lastLocationAgeSeconds: number | null;
  isLocationStale: boolean;
}

export interface RecoveryCaseRecord {
  id: string;
  caseNumber: string;
  deviceId: string;
  deviceCode?: string;
  ownerUserId: string;
  status: RecoveryCaseStatus;
  deviceBusinessStatus?: DeviceBusinessStatus;
  deviceConnectivityStatus?: DeviceConnectivityStatus;
  assignedOperatorUserId: string | null;
  notes: string | null;
  openedAt: string;
  closedAt: string | null;
  theftReport?: {
    id: string;
    incidentAt: string;
    description: string;
    lastKnownLocationNote: string | null;
    policeReportReference: string | null;
  };
}

export interface RecoveryChronologicalReport {
  generatedAt: string;
  case: RecoveryCaseRecord;
  device: {
    id: string;
    deviceCode: string;
    brand: string;
    model: string;
    businessStatus: DeviceBusinessStatus;
    connectivityStatus: DeviceConnectivityStatus;
    trackingConsent: boolean;
    lastSeenAt: string | null;
  } | null;
  locationStatus: {
    gpsEnabled: boolean;
    foregroundPermissionGranted: boolean;
    backgroundPermissionGranted: boolean;
    lastStatusAt: string;
  } | null;
  authorizedLocations: Array<{
    latitude: number;
    longitude: number;
    accuracyMeters: number;
    connectionType: ConnectionType;
    recordedAt: string;
    receivedAt: string;
  }>;
  eventsTimeline: Array<{
    eventType: string;
    payload: Record<string, unknown> | null;
    createdAt: string;
  }>;
}

export interface PlanRecord {
  id: string;
  tier: SubscriptionPlanTier;
  name: string;
  description: string;
  monthlyPriceMzn: number;
  annualPriceMzn: number;
  maxDevices: number;
  historyDays: number;
  includesRecoveryCenter: boolean;
  isPublicCheckout: boolean;
}

export interface SubscriptionSummary {
  subscription: {
    id: string;
    billingCycle: BillingCycle;
    status: SubscriptionStatus;
    startsAt: string | null;
    endsAt: string | null;
    plan: PlanRecord;
  } | null;
  activeDeviceCount: number;
  maxDevices: number;
}

export interface PaymentRecord {
  id: string;
  provider: PaymentProvider;
  amountMzn: number;
  currency: string;
  status: PaymentStatus;
  providerReference: string;
  confirmedAt: string | null;
  createdAt: string;
  plan?: PlanRecord;
}

export interface AuditLogRecord {
  id: string;
  actorUserId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  ipAddress: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export const mobiguardApi = {
  getHealth: () => apiRequest<HealthCheckResponse>('/health', { auth: false }),

  register: (payload: {
    fullName: string;
    phoneNumber: string;
    password: string;
    email?: string;
  }) =>
    apiRequest<{
      user: UserProfile;
      requiresPhoneVerification: boolean;
      otpExpiresInSeconds: number;
    }>('/auth/register', { method: 'POST', body: payload, auth: false }),

  verifyPhone: (payload: { phoneNumber: string; code: string }) =>
    apiRequest<AuthSession>('/auth/verify-phone', {
      method: 'POST',
      body: payload,
      auth: false,
    }),

  resendOtp: (payload: {
    phoneNumber: string;
    purpose: 'PHONE_VERIFICATION' | 'PASSWORD_RESET';
  }) =>
    apiRequest<{ message: string }>('/auth/otp/resend', {
      method: 'POST',
      body: payload,
      auth: false,
    }),

  login: (payload: { phoneNumber: string; password: string }) =>
    apiRequest<AuthSession>('/auth/login', {
      method: 'POST',
      body: payload,
      auth: false,
    }),

  logout: (refreshToken: string) =>
    apiRequest<{ message: string }>('/auth/logout', {
      method: 'POST',
      body: { refreshToken },
      auth: false,
    }),

  requestPasswordReset: (phoneNumber: string) =>
    apiRequest<{ message: string }>('/auth/password/reset/request', {
      method: 'POST',
      body: { phoneNumber },
      auth: false,
    }),

  confirmPasswordReset: (payload: {
    phoneNumber: string;
    code: string;
    newPassword: string;
  }) =>
    apiRequest<{ message: string }>('/auth/password/reset', {
      method: 'POST',
      body: payload,
      auth: false,
    }),

  getMe: () => apiRequest<UserProfile>('/users/me'),

  updateMe: (payload: { fullName?: string; email?: string | null }) =>
    apiRequest<UserProfile>('/users/me', { method: 'PATCH', body: payload }),

  listUsers: (page = 1, limit = 25) =>
    apiRequest<{ items: UserProfile[]; total: number }>(
      `/users?page=${page}&limit=${limit}`,
    ),

  updateUserRole: (userId: string, role: UserRole) =>
    apiRequest<UserProfile>(`/users/${userId}/role`, {
      method: 'PATCH',
      body: { role },
    }),

  listDevices: (page = 1, limit = 50) =>
    apiRequest<{ items: DeviceRecord[]; total: number }>(
      `/devices?page=${page}&limit=${limit}`,
    ),

  registerDevice: (payload: {
    brand: string;
    model: string;
    platform?: DevicePlatform;
    nickname?: string;
    osVersion?: string;
    networkGeneration?: string;
    trackingConsent: boolean;
    imei?: string;
    serialNumber?: string;
  }) =>
    apiRequest<DeviceRecord>('/devices', { method: 'POST', body: payload }),

  updateDevice: (
    deviceId: string,
    payload: {
      nickname?: string | null;
      trackingConsent?: boolean;
      protectionEnabled?: boolean;
      imei?: string;
      serialNumber?: string;
    },
  ) =>
    apiRequest<DeviceRecord>(`/devices/${deviceId}`, {
      method: 'PATCH',
      body: payload,
    }),

  unlinkDevice: (deviceId: string) =>
    apiRequest<DeviceRecord>(`/devices/${deviceId}`, { method: 'DELETE' }),

  listDeviceEvents: (deviceId: string, page = 1, limit = 25) =>
    apiRequest<{ items: DeviceEventRecord[]; total: number }>(
      `/devices/${deviceId}/events?page=${page}&limit=${limit}`,
    ),

  getLatestLocation: (deviceId: string) =>
    apiRequest<LatestLocationResponse>(`/devices/${deviceId}/locations/latest`),

  getLocationHistory: (deviceId: string, page = 1, limit = 30) =>
    apiRequest<{ items: LocationPoint[]; total: number }>(
      `/devices/${deviceId}/locations/history?page=${page}&limit=${limit}`,
    ),

  getLocationStatus: (deviceId: string) =>
    apiRequest<LocationStatusResponse>(`/devices/${deviceId}/location-status`),

  checkInDeviceLocation: (
    deviceId: string,
    payload: {
      latitude: number;
      longitude: number;
      accuracyMeters: number;
      altitudeMeters?: number;
      speedMps?: number;
      headingDegrees?: number;
      batteryLevel?: number;
      connectionType?: ConnectionType;
      provider?: string;
      notes?: string;
      recordedAt: string;
      foregroundPermissionGranted?: boolean;
      backgroundPermissionGranted?: boolean;
    },
  ) =>
    apiRequest<LocationPoint>(`/devices/${deviceId}/locations/check-in`, {
      method: 'POST',
      body: payload,
    }),

  createDeviceLocation: (
    deviceId: string,
    payload: {
      latitude: number;
      longitude: number;
      accuracyMeters: number;
      altitudeMeters?: number;
      connectionType?: ConnectionType;
      provider?: string;
      notes?: string;
      recordedAt: string;
    },
  ) =>
    apiRequest<LocationPoint>(`/devices/${deviceId}/locations`, {
      method: 'POST',
      body: payload,
    }),

  getDeviceLocationById: (deviceId: string, locationId: string) =>
    apiRequest<LocationPoint>(`/devices/${deviceId}/locations/${locationId}`),

  updateDeviceLocation: (
    deviceId: string,
    locationId: string,
    payload: {
      latitude?: number;
      longitude?: number;
      accuracyMeters?: number;
      altitudeMeters?: number | null;
      connectionType?: ConnectionType;
      provider?: string;
      notes?: string | null;
      recordedAt?: string;
    },
  ) =>
    apiRequest<LocationPoint>(`/devices/${deviceId}/locations/${locationId}`, {
      method: 'PATCH',
      body: payload,
    }),

  deleteDeviceLocation: (deviceId: string, locationId: string) =>
    apiRequest<{ deleted: boolean; locationId: string }>(
      `/devices/${deviceId}/locations/${locationId}`,
      { method: 'DELETE' },
    ),

  clearDeviceLocationHistory: (deviceId: string) =>
    apiRequest<{ deletedCount: number }>(`/devices/${deviceId}/locations`, {
      method: 'DELETE',
    }),

  reportTheft: (payload: {
    deviceId: string;
    incidentAt: string;
    description: string;
    lastKnownLocationNote?: string;
    policeReportReference?: string;
  }) =>
    apiRequest<RecoveryCaseRecord>('/recovery/reports', {
      method: 'POST',
      body: payload,
    }),

  listRecoveryCases: (page = 1, limit = 50) =>
    apiRequest<{ items: RecoveryCaseRecord[]; total: number }>(
      `/recovery/cases?page=${page}&limit=${limit}`,
    ),

  closeRecoveryCase: (
    caseId: string,
    payload: {
      resolution: 'RECOVERED' | 'CLOSED_UNRECOVERED';
      notes?: string;
    },
  ) =>
    apiRequest<RecoveryCaseRecord>(`/recovery/cases/${caseId}/close`, {
      method: 'POST',
      body: payload,
    }),

  getRecoveryReport: (caseId: string) =>
    apiRequest<RecoveryChronologicalReport>(`/recovery/cases/${caseId}/report`),

  listPlans: () => apiRequest<PlanRecord[]>('/plans', { auth: false }),

  getMySubscription: () => apiRequest<SubscriptionSummary>('/subscriptions/me'),

  activateFreeSubscription: () =>
    apiRequest('/subscriptions', {
      method: 'POST',
      body: { planTier: 'FREE', billingCycle: 'MONTHLY' },
    }),

  createCheckout: (payload: {
    planTier: SubscriptionPlanTier;
    billingCycle: BillingCycle;
    provider: PaymentProvider;
    payerPhone?: string;
  }) =>
    apiRequest<{
      payment: PaymentRecord;
      subscription: { id: string; status: SubscriptionStatus };
    }>('/payments/checkout', { method: 'POST', body: payload }),

  getPaymentHistory: (page = 1, limit = 25) =>
    apiRequest<{ items: PaymentRecord[]; total: number }>(
      `/payments/history?page=${page}&limit=${limit}`,
    ),

  listAuditLogs: (page = 1, limit = 25) =>
    apiRequest<{ items: AuditLogRecord[]; total: number }>(
      `/audit?page=${page}&limit=${limit}`,
    ),
};
