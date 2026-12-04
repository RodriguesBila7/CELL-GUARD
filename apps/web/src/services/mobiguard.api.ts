import type { HealthCheckResponse } from '@mobiguard/api-contracts';
import type {
  BillingCycle,
  CameraLens,
  ConnectionType,
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  DeviceIdentifierType,
  DeviceKeyAlgorithm,
  DeviceKeyStatus,
  DevicePlatform,
  EnrollmentStatus,
  EnrollmentType,
  MediaCaptureType,
  MonitoringSessionStatus,
  MonitoringSessionType,
  PaymentProvider,
  PaymentStatus,
  RecoveryCaseStatus,
  RemoteCommandStatus,
  RemoteCommandType,
  SecurityAlertSeverity,
  SecurityAlertStatus,
  SecurityAlertType,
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

export interface MonitoringSessionRecord {
  id: string;
  deviceId: string;
  sessionType: MonitoringSessionType;
  status: MonitoringSessionStatus;
  consentConfirmed: boolean;
  consentStatement: string;
  activeIndicator: string;
  startedAt: string;
  expiresAt: string;
  endedAt: string | null;
}

export interface MediaCaptureRecord {
  id: string;
  deviceId: string;
  sessionId: string | null;
  captureType: MediaCaptureType;
  lens: CameraLens | null;
  mimeType: string;
  fileSizeBytes: number;
  durationSeconds: number | null;
  checksumSha256: string;
  dataUrl: string;
  indicatorDisplayed: boolean;
  notes: string | null;
  capturedAt: string;
  createdAt: string;
}

export interface RemoteCommandRecord {
  id: string;
  deviceId: string;
  commandType: RemoteCommandType;
  status: RemoteCommandStatus;
  payload: Record<string, unknown> | null;
  acknowledgedAt: string | null;
  executedAt: string | null;
  failureReason: string | null;
  createdAt: string;
}

export interface SimProfileRecord {
  id: string;
  deviceId: string;
  simSlotIndex: number;
  carrierName: string;
  countryIso: string | null;
  iccidMasked: string;
  simState: string;
  changeDetectedCount: number;
  lastChangedAt: string | null;
  lastReportedAt: string;
}

export interface SecurityAlertRecord {
  id: string;
  deviceId: string;
  alertType: SecurityAlertType;
  severity: SecurityAlertSeverity;
  status: SecurityAlertStatus;
  title: string;
  description: string;
  metadata: Record<string, unknown> | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface DeviceIntelligenceResponse {
  device: DeviceRecord;
  connectionHealth: {
    connectivityStatus: DeviceConnectivityStatus;
    lastSeenAt: string | null;
    lastSeenAgeSeconds: number | null;
    isConnectionLost: boolean;
    staleThresholdSeconds: number;
  };
  locationIntelligence: {
    latestLocation: LocationPoint | null;
    permissionStatus: {
      consentGranted: boolean;
      foregroundPermissionGranted: boolean;
      backgroundPermissionGranted: boolean;
      gpsEnabled: boolean;
      trackingProfile: TrackingProfile;
      lastStatusAt: string;
    } | null;
  };
  sessions: MonitoringSessionRecord[];
  visualCaptures: MediaCaptureRecord[];
  audioCaptures: MediaCaptureRecord[];
  remoteCommands: RemoteCommandRecord[];
  simProfiles: SimProfileRecord[];
  alerts: SecurityAlertRecord[];
  activityTimeline: Array<{
    id: string;
    eventType: string;
    payload: Record<string, unknown> | null;
    createdAt: string;
  }>;
  technicalNotice: {
    imeiLimitation: string;
    requiresExplicitConsent: boolean;
    requiresVisibleIndicators: boolean;
  };
  evaluationResult?: {
    isConnectionLost: boolean;
    connectionAlertCreated: boolean;
    evaluatedAt: string;
  };
}

export interface IncidentReportDossier {
  generatedAt: string;
  device: DeviceRecord;
  connectionHealth: DeviceIntelligenceResponse['connectionHealth'];
  simProfiles: SimProfileRecord[];
  latestLocation: LocationPoint | null;
  locationHistory: LocationPoint[];
  alerts: SecurityAlertRecord[];
  remoteCommands: RemoteCommandRecord[];
  authorizedMediaSummary: Array<{
    id: string;
    captureType: MediaCaptureType;
    lens: CameraLens | null;
    mimeType: string;
    fileSizeBytes: number;
    durationSeconds: number | null;
    checksumSha256: string;
    indicatorDisplayed: boolean;
    capturedAt: string;
    notes: string | null;
  }>;
  activityTimeline: DeviceIntelligenceResponse['activityTimeline'];
  complianceNotice: string;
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

  getDeviceMonitoringIntelligence: (deviceId: string) =>
    apiRequest<DeviceIntelligenceResponse>(
      `/devices/${deviceId}/monitoring/intelligence`,
    ),

  evaluateDeviceIntelligence: (deviceId: string) =>
    apiRequest<DeviceIntelligenceResponse>(
      `/devices/${deviceId}/monitoring/intelligence/evaluate`,
      { method: 'POST' },
    ),

  startMonitoringSession: (
    deviceId: string,
    payload: {
      sessionType: MonitoringSessionType;
      consentConfirmed: boolean;
      durationMinutes?: number;
      consentStatement?: string;
    },
  ) =>
    apiRequest<MonitoringSessionRecord>(
      `/devices/${deviceId}/monitoring/sessions`,
      { method: 'POST', body: payload },
    ),

  stopMonitoringSession: (deviceId: string, sessionId: string) =>
    apiRequest<MonitoringSessionRecord>(
      `/devices/${deviceId}/monitoring/sessions/${sessionId}/stop`,
      { method: 'POST' },
    ),

  createVisualCapture: (
    deviceId: string,
    payload: {
      sessionId?: string;
      lens: CameraLens;
      mimeType: string;
      dataUrl: string;
      consentConfirmed?: boolean;
      indicatorDisplayed?: boolean;
      capturedAt?: string;
      notes?: string;
    },
  ) =>
    apiRequest<MediaCaptureRecord>(
      `/devices/${deviceId}/monitoring/captures`,
      { method: 'POST', body: payload },
    ),

  createAudioCapture: (
    deviceId: string,
    payload: {
      sessionId?: string;
      mimeType: string;
      durationSeconds: number;
      dataUrl: string;
      consentConfirmed?: boolean;
      indicatorDisplayed?: boolean;
      capturedAt?: string;
      notes?: string;
    },
  ) =>
    apiRequest<MediaCaptureRecord>(`/devices/${deviceId}/monitoring/audio`, {
      method: 'POST',
      body: payload,
    }),

  deleteMediaCapture: (deviceId: string, captureId: string) =>
    apiRequest<{ deleted: true; captureId: string }>(
      `/devices/${deviceId}/monitoring/captures/${captureId}`,
      { method: 'DELETE' },
    ),

  issueRemoteCommand: (
    deviceId: string,
    payload: {
      commandType: RemoteCommandType;
      lockMessage?: string;
      contactPhone?: string;
      alarmDurationSeconds?: number;
      recordDurationSeconds?: number;
      sessionId?: string;
      confirmationCode?: string;
    },
  ) =>
    apiRequest<RemoteCommandRecord>(
      `/devices/${deviceId}/monitoring/commands`,
      { method: 'POST', body: payload },
    ),

  cancelRemoteCommand: (deviceId: string, commandId: string) =>
    apiRequest<RemoteCommandRecord>(
      `/devices/${deviceId}/monitoring/commands/${commandId}/cancel`,
      { method: 'POST' },
    ),

  updateSecurityAlert: (
    deviceId: string,
    alertId: string,
    status: SecurityAlertStatus.ACKNOWLEDGED | SecurityAlertStatus.RESOLVED,
  ) =>
    apiRequest<SecurityAlertRecord>(
      `/devices/${deviceId}/monitoring/alerts/${alertId}`,
      { method: 'PATCH', body: { status } },
    ),

  getMonitoringIncidentReport: (deviceId: string) =>
    apiRequest<IncidentReportDossier>(
      `/devices/${deviceId}/monitoring/incident-report`,
    ),

  provisionDeviceKey: (
    deviceId: string,
    payload: { algorithm: DeviceKeyAlgorithm; publicKeyPem: string },
  ) =>
    apiRequest<{
      id: string;
      keyVersion: number;
      algorithm: DeviceKeyAlgorithm;
      fingerprintSha256: string;
      status: DeviceKeyStatus;
    }>(`/device-identity/${deviceId}/keys`, { method: 'POST', body: payload }),

  createDeviceChallenge: (deviceId: string) =>
    apiRequest<{
      deviceId: string;
      deviceCode: string;
      nonce: string;
      expiresAt: string;
    }>(`/device-identity/${deviceId}/challenges`, {
      method: 'POST',
      body: {},
      auth: false,
    }),

  verifyDeviceChallenge: (
    deviceId: string,
    payload: {
      keyVersion: number;
      nonce: string;
      timestamp: string;
      signature: string;
    },
  ) =>
    apiRequest<{
      verified: boolean;
      deviceId: string;
      deviceCode: string;
      keyVersion: number;
      businessStatus: DeviceBusinessStatus;
      connectivityStatus: DeviceConnectivityStatus;
      deviceAccessToken: string;
      expiresInSeconds: number;
    }>(`/devices/${deviceId}/verify`, {
      method: 'POST',
      body: payload,
      auth: false,
    }),

  agentPollWork: (deviceAccessToken: string) =>
    apiRequest<{
      deviceId: string;
      serverTime: string;
      pendingCommands: RemoteCommandRecord[];
      authorizedSessions: MonitoringSessionRecord[];
    }>('/monitoring/agent/commands', {
      auth: false,
      bearerToken: deviceAccessToken,
    }),

  agentAckCommand: (
    deviceAccessToken: string,
    commandId: string,
    payload: {
      status: RemoteCommandStatus.DELIVERED | RemoteCommandStatus.EXECUTED | RemoteCommandStatus.REJECTED;
      failureReason?: string;
    },
  ) =>
    apiRequest<RemoteCommandRecord>(
      `/monitoring/agent/commands/${commandId}/ack`,
      {
        method: 'POST',
        body: payload,
        auth: false,
        bearerToken: deviceAccessToken,
      },
    ),

  agentUploadVisualCapture: (
    deviceAccessToken: string,
    payload: {
      sessionId?: string;
      lens: CameraLens;
      mimeType: string;
      dataUrl: string;
      indicatorDisplayed: boolean;
      capturedAt?: string;
      notes?: string;
    },
  ) =>
    apiRequest<MediaCaptureRecord>('/monitoring/agent/captures', {
      method: 'POST',
      body: payload,
      auth: false,
      bearerToken: deviceAccessToken,
    }),

  agentUploadAudioCapture: (
    deviceAccessToken: string,
    payload: {
      sessionId?: string;
      mimeType: string;
      durationSeconds: number;
      dataUrl: string;
      indicatorDisplayed: boolean;
      capturedAt?: string;
      notes?: string;
    },
  ) =>
    apiRequest<MediaCaptureRecord>('/monitoring/agent/audio', {
      method: 'POST',
      body: payload,
      auth: false,
      bearerToken: deviceAccessToken,
    }),

  agentReportSimTelemetry: (
    deviceAccessToken: string,
    payload: {
      simSlotIndex?: number;
      carrierName: string;
      countryIso?: string;
      iccid?: string;
      simPresent: boolean;
    },
  ) =>
    apiRequest<{
      profile: SimProfileRecord;
      simChanged: boolean;
      alert: SecurityAlertRecord | null;
    }>('/monitoring/agent/sim-telemetry', {
      method: 'POST',
      body: payload,
      auth: false,
      bearerToken: deviceAccessToken,
    }),

  agentSubmitLocation: (
    deviceAccessToken: string,
    payload: {
      latitude: number;
      longitude: number;
      accuracyMeters: number;
      altitudeMeters?: number;
      speedMps?: number;
      headingDegrees?: number;
      batteryLevel?: number;
      connectionType: ConnectionType;
      provider: string;
      notes?: string;
      recordedAt: string;
      foregroundPermissionGranted: boolean;
      backgroundPermissionGranted: boolean;
    },
  ) =>
    apiRequest<LocationPoint>('/locations', {
      method: 'POST',
      body: payload,
      auth: false,
      bearerToken: deviceAccessToken,
    }),
};
