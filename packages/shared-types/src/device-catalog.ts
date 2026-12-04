import { DevicePlatform } from './platforms';

export type NetworkGeneration = '4G' | '5G';

export interface DeviceCatalogModel {
  name: string;
  network: NetworkGeneration;
  year: number;
  osVersions: readonly string[];
  defaultOs: string;
}

export interface DeviceCatalogBrand {
  brand: string;
  platform: DevicePlatform;
  models: readonly DeviceCatalogModel[];
}

export interface PlatformServiceSummary {
  platform: DevicePlatform;
  label: string;
  locationProviderLabel: string;
  officialLocatorName: string;
  officialLocatorUrl: string;
  mapServiceLabel: string;
  identifierGuidance: string;
  permissionGuidance: string;
}

const IOS_6_TO_10 = ['iOS 10', 'iOS 9', 'iOS 8', 'iOS 7', 'iOS 6'] as const;
const IOS_7_TO_10 = ['iOS 10', 'iOS 9', 'iOS 8', 'iOS 7'] as const;
const IOS_7_TO_12 = ['iOS 12', 'iOS 11', 'iOS 10', 'iOS 9', 'iOS 8', 'iOS 7'] as const;
const IOS_8_TO_12 = ['iOS 12', 'iOS 11', 'iOS 10', 'iOS 9', 'iOS 8'] as const;
const IOS_9_TO_15 = ['iOS 15', 'iOS 14', 'iOS 13', 'iOS 12', 'iOS 11', 'iOS 10', 'iOS 9'] as const;
const IOS_10_TO_15 = ['iOS 15', 'iOS 14', 'iOS 13', 'iOS 12', 'iOS 11', 'iOS 10'] as const;
const IOS_11_TO_16 = ['iOS 16', 'iOS 15', 'iOS 14', 'iOS 13', 'iOS 12', 'iOS 11'] as const;
const IOS_12_TO_18 = ['iOS 18', 'iOS 17', 'iOS 16', 'iOS 15', 'iOS 14', 'iOS 13', 'iOS 12'] as const;
const IOS_13_TO_18 = ['iOS 18', 'iOS 17', 'iOS 16', 'iOS 15', 'iOS 14', 'iOS 13'] as const;
const IOS_14_TO_18 = ['iOS 18', 'iOS 17', 'iOS 16', 'iOS 15', 'iOS 14'] as const;
const IOS_15_TO_18 = ['iOS 18', 'iOS 17', 'iOS 16', 'iOS 15'] as const;
const IOS_16_TO_18 = ['iOS 18', 'iOS 17', 'iOS 16'] as const;
const IOS_17_TO_18 = ['iOS 18', 'iOS 17'] as const;
const IOS_18_ONLY = ['iOS 18', 'iOS 18.2'] as const;
const IPADOS_14_TO_18 = ['iPadOS 18', 'iPadOS 17', 'iPadOS 16', 'iPadOS 15', 'iPadOS 14'] as const;

const ANDROID_VERSIONS_DESC = [16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4.4] as const;

function androidRange(min: number, max: number): readonly string[] {
  return ANDROID_VERSIONS_DESC.filter((v) => v >= min && v <= max).map(
    (v) => `Android ${v}`,
  );
}

const A_LEGACY_4_TO_6 = androidRange(4.4, 6);
const A_5_TO_7 = androidRange(5, 7);
const A_6_TO_8 = androidRange(6, 8);
const A_7_TO_9 = androidRange(7, 9);
const A_8_TO_10 = androidRange(8, 10);
const A_8_TO_11 = androidRange(8, 11);
const A_9_TO_10 = androidRange(9, 10);
const A_9_TO_11 = androidRange(9, 11);
const A_9_TO_12 = androidRange(9, 12);
const A_9_TO_13 = androidRange(9, 13);
const A_10_TO_12 = androidRange(10, 12);
const A_10_TO_13 = androidRange(10, 13);
const A_11_TO_12 = androidRange(11, 12);
const A_11_TO_13 = androidRange(11, 13);
const A_11_TO_14 = androidRange(11, 14);
const A_11_TO_15 = androidRange(11, 15);
const A_12_TO_13 = androidRange(12, 13);
const A_12_TO_14 = androidRange(12, 14);
const A_12_TO_15 = androidRange(12, 15);
const A_13_TO_14 = androidRange(13, 14);
const A_13_TO_15 = androidRange(13, 15);
const A_13_TO_16 = androidRange(13, 16);
const A_14_TO_15 = androidRange(14, 15);
const A_14_TO_16 = androidRange(14, 16);
const A_15_ONLY = androidRange(15, 16);

export const ALL_ANDROID_OS_VERSIONS = [
  'Android 16',
  'Android 15',
  'Android 14',
  'Android 13',
  'Android 12',
  'Android 11',
  'Android 10',
  'Android 9',
  'Android 8',
  'Android 7',
  'Android 6',
  'Android 5',
  'Android 4.4',
] as const;

export const ALL_IOS_VERSIONS = [
  'iOS 18.2',
  'iOS 18',
  'iOS 17',
  'iOS 16',
  'iOS 15',
  'iOS 14',
  'iOS 13',
  'iOS 12',
  'iOS 11',
  'iOS 10',
  'iOS 9',
  'iPadOS 18',
  'iPadOS 17',
] as const;

function m(
  name: string,
  network: NetworkGeneration,
  year: number,
  osVersions: readonly string[],
  defaultOs?: string,
): DeviceCatalogModel {
  return {
    name,
    network,
    year,
    osVersions,
    defaultOs: defaultOs ?? osVersions[0],
  };
}

export const DEVICE_CATALOG: readonly DeviceCatalogBrand[] = [
  {
    brand: 'Apple',
    platform: DevicePlatform.IOS,
    models: [
      m('iPhone 16 Pro Max', '5G', 2024, IOS_18_ONLY, 'iOS 18'),
      m('iPhone 16 Pro', '5G', 2024, IOS_18_ONLY, 'iOS 18'),
      m('iPhone 16 Plus', '5G', 2024, IOS_18_ONLY, 'iOS 18'),
      m('iPhone 16', '5G', 2024, IOS_18_ONLY, 'iOS 18'),
      m('iPhone 16e', '5G', 2025, IOS_18_ONLY, 'iOS 18'),
      m('iPhone 15 Pro Max', '5G', 2023, IOS_17_TO_18, 'iOS 18'),
      m('iPhone 15 Pro', '5G', 2023, IOS_17_TO_18, 'iOS 18'),
      m('iPhone 15 Plus', '5G', 2023, IOS_17_TO_18, 'iOS 18'),
      m('iPhone 15', '5G', 2023, IOS_17_TO_18, 'iOS 18'),
      m('iPhone 14 Pro Max', '5G', 2022, IOS_16_TO_18, 'iOS 18'),
      m('iPhone 14 Pro', '5G', 2022, IOS_16_TO_18, 'iOS 18'),
      m('iPhone 14 Plus', '5G', 2022, IOS_16_TO_18, 'iOS 18'),
      m('iPhone 14', '5G', 2022, IOS_16_TO_18, 'iOS 18'),
      m('iPhone SE (3.ª ger.)', '5G', 2022, IOS_15_TO_18, 'iOS 18'),
      m('iPhone 13 Pro Max', '5G', 2021, IOS_15_TO_18, 'iOS 18'),
      m('iPhone 13 Pro', '5G', 2021, IOS_15_TO_18, 'iOS 18'),
      m('iPhone 13', '5G', 2021, IOS_15_TO_18, 'iOS 18'),
      m('iPhone 13 mini', '5G', 2021, IOS_15_TO_18, 'iOS 18'),
      m('iPhone 12 Pro Max', '5G', 2020, IOS_14_TO_18, 'iOS 18'),
      m('iPhone 12 Pro', '5G', 2020, IOS_14_TO_18, 'iOS 18'),
      m('iPhone 12', '5G', 2020, IOS_14_TO_18, 'iOS 18'),
      m('iPhone 12 mini', '5G', 2020, IOS_14_TO_18, 'iOS 18'),
      m('iPhone SE (2.ª ger.)', '4G', 2020, IOS_13_TO_18, 'iOS 18'),
      m('iPhone 11 Pro Max', '4G', 2019, IOS_13_TO_18, 'iOS 18'),
      m('iPhone 11 Pro', '4G', 2019, IOS_13_TO_18, 'iOS 18'),
      m('iPhone 11', '4G', 2019, IOS_13_TO_18, 'iOS 18'),
      m('iPhone XS Max', '4G', 2018, IOS_12_TO_18, 'iOS 18'),
      m('iPhone XS', '4G', 2018, IOS_12_TO_18, 'iOS 18'),
      m('iPhone XR', '4G', 2018, IOS_12_TO_18, 'iOS 18'),
      m('iPhone X', '4G', 2017, IOS_11_TO_16, 'iOS 16'),
      m('iPhone 8 Plus', '4G', 2017, IOS_11_TO_16, 'iOS 16'),
      m('iPhone 8', '4G', 2017, IOS_11_TO_16, 'iOS 16'),
      m('iPhone 7 Plus', '4G', 2016, IOS_10_TO_15, 'iOS 15'),
      m('iPhone 7', '4G', 2016, IOS_10_TO_15, 'iOS 15'),
      m('iPhone SE (1.ª ger.)', '4G', 2016, IOS_9_TO_15, 'iOS 15'),
      m('iPhone 6s Plus', '4G', 2015, IOS_9_TO_15, 'iOS 15'),
      m('iPhone 6s', '4G', 2015, IOS_9_TO_15, 'iOS 15'),
      m('iPhone 6 Plus', '4G', 2014, IOS_8_TO_12, 'iOS 12'),
      m('iPhone 6', '4G', 2014, IOS_8_TO_12, 'iOS 12'),
      m('iPhone 5s', '4G', 2013, IOS_7_TO_12, 'iOS 12'),
      m('iPhone 5c', '4G', 2013, IOS_7_TO_10, 'iOS 10'),
      m('iPhone 5', '4G', 2012, IOS_6_TO_10, 'iOS 10'),
      m('iPad Pro / Air Cellular (5G)', '5G', 2024, IPADOS_14_TO_18, 'iPadOS 18'),
      m('iPad Cellular (4G LTE)', '4G', 2021, IPADOS_14_TO_18, 'iPadOS 18'),
    ],
  },
  {
    brand: 'Redmi',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Redmi Note 14 Pro+ 5G', '5G', 2024, A_14_TO_16, 'Android 14'),
      m('Redmi Note 14 Pro 5G', '5G', 2024, A_14_TO_16, 'Android 14'),
      m('Redmi Note 14 Pro (4G)', '4G', 2025, A_14_TO_16, 'Android 14'),
      m('Redmi Note 14 5G', '5G', 2024, A_14_TO_16, 'Android 14'),
      m('Redmi Note 14 (4G)', '4G', 2025, A_14_TO_16, 'Android 14'),
      m('Redmi 14C 5G', '5G', 2025, A_14_TO_15, 'Android 14'),
      m('Redmi 14C (4G)', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('Redmi A5', '4G', 2025, A_15_ONLY, 'Android 15'),
      m('Redmi A3x', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('Redmi A3', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('Redmi Note 13 Pro+ 5G', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('Redmi Note 13 Pro 5G', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('Redmi Note 13 Pro (4G)', '4G', 2024, A_13_TO_15, 'Android 14'),
      m('Redmi Note 13 5G', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('Redmi Note 13 (4G)', '4G', 2024, A_13_TO_15, 'Android 14'),
      m('Redmi 13 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Redmi 13 (4G)', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('Redmi 13C 5G', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('Redmi 13C (4G)', '4G', 2023, A_13_TO_15, 'Android 14'),
      m('Redmi Turbo 4 5G', '5G', 2025, A_15_ONLY, 'Android 15'),
      m('Redmi Turbo 3 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Redmi K80 Pro 5G', '5G', 2024, A_15_ONLY, 'Android 15'),
      m('Redmi K80 5G', '5G', 2024, A_15_ONLY, 'Android 15'),
      m('Redmi K70 Pro / K70 5G', '5G', 2023, A_14_TO_15, 'Android 14'),
      m('Redmi K60 Pro / K60 5G', '5G', 2022, A_13_TO_15, 'Android 14'),
      m('Redmi K50 / K50 Pro 5G', '5G', 2022, A_12_TO_14, 'Android 14'),
      m('Redmi K40 / K40 Pro 5G', '5G', 2021, A_11_TO_14, 'Android 13'),
      m('Redmi Note 12 Pro+ 5G', '5G', 2022, A_12_TO_14, 'Android 14'),
      m('Redmi Note 12 Pro 5G', '5G', 2022, A_12_TO_14, 'Android 14'),
      m('Redmi Note 12 5G', '5G', 2022, A_12_TO_14, 'Android 14'),
      m('Redmi Note 12S', '4G', 2023, A_13_TO_15, 'Android 14'),
      m('Redmi Note 12 (4G)', '4G', 2023, A_13_TO_15, 'Android 14'),
      m('Redmi 12 5G', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('Redmi 12 (4G)', '4G', 2023, A_13_TO_15, 'Android 14'),
      m('Redmi A2 / A2+', '4G', 2023, A_13_TO_15, 'Android 13'),
      m('Redmi Note 11 Pro+ 5G', '5G', 2021, A_11_TO_13, 'Android 13'),
      m('Redmi Note 11 Pro 5G', '5G', 2022, A_11_TO_13, 'Android 13'),
      m('Redmi Note 11 Pro (4G)', '4G', 2022, A_11_TO_13, 'Android 13'),
      m('Redmi Note 11S 5G', '5G', 2022, A_11_TO_13, 'Android 13'),
      m('Redmi Note 11S (4G)', '4G', 2022, A_11_TO_13, 'Android 13'),
      m('Redmi Note 11 (4G)', '4G', 2022, A_11_TO_13, 'Android 13'),
      m('Redmi 10 5G', '5G', 2022, A_12_TO_14, 'Android 13'),
      m('Redmi 10C', '4G', 2022, A_11_TO_13, 'Android 13'),
      m('Redmi 10A', '4G', 2022, A_11_TO_13, 'Android 11'),
      m('Redmi 10 / 10 (2022)', '4G', 2021, A_11_TO_13, 'Android 13'),
      m('Redmi A1 / A1+', '4G', 2022, A_12_TO_14, 'Android 12'),
      m('Redmi Note 10 5G', '5G', 2021, A_11_TO_13, 'Android 13'),
      m('Redmi Note 10 Pro', '4G', 2021, A_11_TO_13, 'Android 13'),
      m('Redmi Note 10S', '4G', 2021, A_11_TO_13, 'Android 13'),
      m('Redmi Note 10', '4G', 2021, A_11_TO_13, 'Android 12'),
      m('Redmi Note 9 Pro / 9S', '4G', 2020, A_10_TO_12, 'Android 12'),
      m('Redmi Note 9T 5G', '5G', 2021, A_10_TO_12, 'Android 12'),
      m('Redmi Note 9', '4G', 2020, A_10_TO_12, 'Android 12'),
      m('Redmi 9T', '4G', 2021, A_10_TO_12, 'Android 12'),
      m('Redmi 9C / 9C NFC', '4G', 2020, A_10_TO_12, 'Android 10'),
      m('Redmi 9A', '4G', 2020, A_10_TO_12, 'Android 10'),
      m('Redmi 9', '4G', 2020, A_10_TO_12, 'Android 11'),
      m('Redmi Note 8 Pro', '4G', 2019, A_9_TO_11, 'Android 11'),
      m('Redmi Note 8 / 8T / 8 (2021)', '4G', 2019, A_9_TO_12, 'Android 11'),
      m('Redmi 8 / 8A', '4G', 2019, A_9_TO_11, 'Android 10'),
      m('Redmi Note 7 / Note 7 Pro', '4G', 2019, A_9_TO_11, 'Android 10'),
      m('Redmi 7 / 7A', '4G', 2019, A_9_TO_11, 'Android 10'),
      m('Redmi Note 6 Pro', '4G', 2018, A_8_TO_10, 'Android 9'),
      m('Redmi 6 / 6A', '4G', 2018, A_8_TO_10, 'Android 9'),
      m('Redmi Note 5 / 5 Pro / S2', '4G', 2018, A_8_TO_10, 'Android 9'),
      m('Redmi 5 / 5 Plus / 5A', '4G', 2017, A_7_TO_9, 'Android 8'),
      m('Redmi Note 4 / Note 4X', '4G', 2016, A_6_TO_8, 'Android 7'),
      m('Redmi 4 / 4X / 4A', '4G', 2016, A_6_TO_8, 'Android 7'),
      m('Redmi Note 3 / Redmi 3S', '4G', 2016, A_5_TO_7, 'Android 6'),
    ],
  },
  {
    brand: 'Samsung',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Galaxy S25 Ultra', '5G', 2025, A_15_ONLY, 'Android 15'),
      m('Galaxy S25+ / S25', '5G', 2025, A_15_ONLY, 'Android 15'),
      m('Galaxy S24 Ultra', '5G', 2024, A_14_TO_16, 'Android 15'),
      m('Galaxy S24+ / S24 / S24 FE', '5G', 2024, A_14_TO_16, 'Android 15'),
      m('Galaxy Z Fold6 / Z Flip6', '5G', 2024, A_14_TO_16, 'Android 15'),
      m('Galaxy A55 5G', '5G', 2024, A_14_TO_16, 'Android 14'),
      m('Galaxy A35 5G', '5G', 2024, A_14_TO_16, 'Android 14'),
      m('Galaxy A25 5G', '5G', 2023, A_14_TO_15, 'Android 14'),
      m('Galaxy A16 5G / A16 (4G)', '5G', 2024, A_14_TO_16, 'Android 14'),
      m('Galaxy A15 5G', '5G', 2023, A_14_TO_15, 'Android 14'),
      m('Galaxy A15 (4G)', '4G', 2023, A_14_TO_15, 'Android 14'),
      m('Galaxy A06 (4G)', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('Galaxy A05 / A05s', '4G', 2023, A_13_TO_15, 'Android 14'),
      m('Galaxy M55 / F55 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Galaxy M35 / M15 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Galaxy XCover7 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Galaxy S23 Ultra / S23+ / S23 / S23 FE', '5G', 2023, A_13_TO_15, 'Android 15'),
      m('Galaxy Z Fold5 / Z Flip5', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('Galaxy A54 5G', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('Galaxy A34 5G', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('Galaxy A24 (4G)', '4G', 2023, A_13_TO_15, 'Android 14'),
      m('Galaxy A14 5G / A14 (4G)', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('Galaxy A04 / A04s / A04e', '4G', 2022, A_12_TO_14, 'Android 14'),
      m('Galaxy S22 Ultra / S22+ / S22', '5G', 2022, A_12_TO_15, 'Android 14'),
      m('Galaxy Z Fold4 / Z Flip4', '5G', 2022, A_12_TO_15, 'Android 14'),
      m('Galaxy A73 5G', '5G', 2022, A_12_TO_15, 'Android 14'),
      m('Galaxy A53 5G', '5G', 2022, A_12_TO_15, 'Android 14'),
      m('Galaxy A33 5G', '5G', 2022, A_12_TO_15, 'Android 14'),
      m('Galaxy A23 5G / A23 (4G)', '5G', 2022, A_12_TO_14, 'Android 14'),
      m('Galaxy A13 5G / A13 (4G)', '4G', 2022, A_12_TO_14, 'Android 14'),
      m('Galaxy A03 / A03s / A03 Core', '4G', 2021, A_11_TO_13, 'Android 13'),
      m('Galaxy S21 Ultra / S21+ / S21 / S21 FE', '5G', 2021, A_11_TO_15, 'Android 14'),
      m('Galaxy Z Fold3 / Z Flip3', '5G', 2021, A_11_TO_14, 'Android 14'),
      m('Galaxy A72 (4G)', '4G', 2021, A_11_TO_14, 'Android 14'),
      m('Galaxy A52 / A52s 5G', '5G', 2021, A_11_TO_14, 'Android 14'),
      m('Galaxy A32 5G / A32 (4G)', '5G', 2021, A_11_TO_13, 'Android 13'),
      m('Galaxy A22 5G / A22 (4G)', '5G', 2021, A_11_TO_13, 'Android 13'),
      m('Galaxy A12', '4G', 2020, A_10_TO_13, 'Android 12'),
      m('Galaxy A02 / A02s', '4G', 2021, A_10_TO_12, 'Android 12'),
      m('Galaxy S20 Ultra / S20+ / S20 / S20 FE 5G', '5G', 2020, A_10_TO_13, 'Android 13'),
      m('Galaxy Note20 Ultra 5G / Note20', '5G', 2020, A_10_TO_13, 'Android 13'),
      m('Galaxy A71 5G / A71 (4G)', '4G', 2019, A_10_TO_13, 'Android 13'),
      m('Galaxy A51 5G / A51 (4G)', '4G', 2019, A_10_TO_13, 'Android 13'),
      m('Galaxy A31 / A21s / A11 / A01', '4G', 2020, A_10_TO_12, 'Android 12'),
      m('Galaxy S10 5G / S10+ / S10 / S10e', '4G', 2019, A_9_TO_12, 'Android 12'),
      m('Galaxy Note10+ 5G / Note10', '4G', 2019, A_9_TO_12, 'Android 12'),
      m('Galaxy A80 / A70 / A50 / A30 / A20 / A10', '4G', 2019, A_9_TO_11, 'Android 11'),
      m('Galaxy S9 / S9+ / Note9', '4G', 2018, A_8_TO_10, 'Android 10'),
      m('Galaxy J4 / J6 / J8 / A6 / A7 (2018)', '4G', 2018, A_8_TO_10, 'Android 10'),
      m('Galaxy S8 / S8+ / Note8', '4G', 2017, A_7_TO_9, 'Android 9'),
      m('Galaxy J5 / J7 Pro (2017)', '4G', 2017, A_7_TO_9, 'Android 9'),
      m('Galaxy S7 / S7 edge / S6 / S5 / S4 LTE', '4G', 2016, A_LEGACY_4_TO_6, 'Android 6'),
    ],
  },
  {
    brand: 'Xiaomi',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Xiaomi 15 Ultra', '5G', 2025, A_15_ONLY, 'Android 15'),
      m('Xiaomi 15 Pro / Xiaomi 15', '5G', 2024, A_15_ONLY, 'Android 15'),
      m('Xiaomi 14T Pro / Xiaomi 14T', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Xiaomi 14 Ultra / 14 Pro / Xiaomi 14', '5G', 2024, A_14_TO_16, 'Android 15'),
      m('Xiaomi Mix Fold 4 / Mix Flip', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Xiaomi 13T Pro / Xiaomi 13T', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('Xiaomi 13 Ultra / 13 Pro / 13 / 13 Lite', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('Xiaomi 12T Pro / Xiaomi 12T', '5G', 2022, A_12_TO_15, 'Android 14'),
      m('Xiaomi 12 Pro / Xiaomi 12 / 12X / 12 Lite', '5G', 2022, A_12_TO_14, 'Android 14'),
      m('Xiaomi 11T Pro / Xiaomi 11T', '5G', 2021, A_11_TO_14, 'Android 14'),
      m('Xiaomi 11 Lite 5G NE', '5G', 2021, A_11_TO_14, 'Android 14'),
      m('Mi 11 Ultra / Mi 11 Pro / Mi 11 / Mi 11i', '5G', 2021, A_11_TO_14, 'Android 14'),
      m('Mi 10T Pro / Mi 10T 5G / Mi 10T Lite 5G', '5G', 2020, A_10_TO_12, 'Android 12'),
      m('Mi 10 Pro / Mi 10 5G / Mi Note 10', '5G', 2020, A_10_TO_13, 'Android 12'),
      m('Mi 9T Pro / Mi 9T / Mi 9 / Mi 9 SE', '4G', 2019, A_9_TO_11, 'Android 11'),
      m('Mi A3 / Mi A2 / Mi A1 (Android One)', '4G', 2019, A_8_TO_11, 'Android 11'),
      m('Mi 8 / Mi Mix 3 / Mi 6 / Mi 5 LTE', '4G', 2018, A_7_TO_9, 'Android 9'),
    ],
  },
  {
    brand: 'POCO',
    platform: DevicePlatform.ANDROID,
    models: [
      m('POCO X7 Pro 5G / POCO X7 5G', '5G', 2025, A_15_ONLY, 'Android 15'),
      m('POCO F7 Ultra / F7 Pro 5G', '5G', 2025, A_15_ONLY, 'Android 15'),
      m('POCO C75 (4G)', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('POCO M7 Pro 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('POCO F6 Pro / POCO F6 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('POCO X6 Pro 5G / POCO X6 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('POCO M6 Pro (4G) / POCO M6 5G / M6 (4G)', '4G', 2024, A_13_TO_15, 'Android 14'),
      m('POCO C65 / POCO C61', '4G', 2023, A_13_TO_14, 'Android 13'),
      m('POCO F5 Pro / POCO F5 5G', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('POCO X5 Pro 5G / POCO X5 5G', '5G', 2023, A_12_TO_14, 'Android 14'),
      m('POCO C55 / C51', '4G', 2023, A_12_TO_14, 'Android 13'),
      m('POCO M5 / POCO M5s', '4G', 2022, A_12_TO_14, 'Android 13'),
      m('POCO F4 GT / POCO F4 5G', '5G', 2022, A_12_TO_14, 'Android 14'),
      m('POCO X4 Pro 5G / POCO X4 GT 5G', '5G', 2022, A_11_TO_13, 'Android 13'),
      m('POCO M4 Pro 5G / POCO M4 Pro (4G)', '5G', 2021, A_11_TO_13, 'Android 13'),
      m('POCO F3 5G / POCO X3 GT 5G', '5G', 2021, A_11_TO_14, 'Android 14'),
      m('POCO X3 Pro / X3 NFC / M3 / C40', '4G', 2020, A_10_TO_12, 'Android 12'),
      m('POCO F1 / POCO F2 Pro 5G', '4G', 2018, A_8_TO_10, 'Android 10'),
    ],
  },
  {
    brand: 'Tecno',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Phantom V Fold2 5G / Phantom V Flip2 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Camon 30 Premier 5G / Camon 30 Pro 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Camon 30 5G / Camon 30 (4G) / Camon 30S', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('Spark 30 Pro / Spark 30 / Spark 30C / Spark 30 5G', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('Spark Go 1 / Pop 9 (4G)', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('Pova 6 Pro 5G / Pova 6 / Pova 6 Neo', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Spark 20 Pro+ / Spark 20 Pro / Spark 20 / 20C', '4G', 2023, A_13_TO_14, 'Android 13'),
      m('Camon 20 Pro 5G / Camon 20 Pro / Camon 20', '5G', 2023, A_13_TO_14, 'Android 13'),
      m('Pova 5 Pro 5G / Pova 5', '5G', 2023, A_13_TO_14, 'Android 13'),
      m('Phantom X2 Pro 5G / Phantom X2 5G / V Fold 5G', '5G', 2023, A_12_TO_14, 'Android 13'),
      m('Spark 10 Pro / Spark 10 5G / Spark 10C / Go 2023', '4G', 2023, A_12_TO_13, 'Android 13'),
      m('Camon 19 Pro 5G / Camon 19 / Camon 18 Premier', '4G', 2022, A_11_TO_13, 'Android 12'),
      m('Spark 9 / Spark 8C / Spark 7 / Spark 6 / Pop 5–8 LTE', '4G', 2021, A_10_TO_12, 'Android 11'),
    ],
  },
  {
    brand: 'Infinix',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Hot 50 Pro+ / Hot 50 Pro / Hot 50 (4G) / Hot 50i', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('Hot 50 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Zero 40 5G / Zero 40 (4G)', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Note 40 Pro+ 5G / Note 40 Pro 5G / Note 40 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Note 40 Pro (4G) / Note 40 (4G)', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('GT 20 Pro 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Smart 9 / Smart 8 / Smart 7', '4G', 2024, A_13_TO_14, 'Android 14'),
      m('Hot 40 Pro / Hot 40 / Hot 40i', '4G', 2023, A_13_TO_14, 'Android 13'),
      m('Zero 30 5G / Zero 30 (4G)', '5G', 2023, A_13_TO_14, 'Android 13'),
      m('Note 30 VIP / Note 30 Pro / Note 30 5G / Note 30 (4G)', '5G', 2023, A_13_TO_14, 'Android 13'),
      m('GT 10 Pro 5G', '5G', 2023, A_13_TO_14, 'Android 13'),
      m('Hot 30 5G / Hot 30 / Hot 30i', '4G', 2023, A_12_TO_13, 'Android 13'),
      m('Hot 20 5G / Hot 20 / Hot 12 / Note 12 Pro 5G', '4G', 2022, A_11_TO_13, 'Android 12'),
      m('Hot 11 / Hot 10 / Hot 9 / Note 10 / Note 8 LTE', '4G', 2020, A_10_TO_12, 'Android 11'),
    ],
  },
  {
    brand: 'Itel',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Itel S25 Ultra / S25', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('Itel A80 / A50 / A70 / A60s', '4G', 2024, A_13_TO_14, 'Android 14'),
      m('Itel P65 / P55 5G / P55+ / P55', '4G', 2024, A_13_TO_14, 'Android 13'),
      m('Itel RS4', '4G', 2024, A_13_TO_14, 'Android 13'),
      m('Itel S24 / S23+ / S23', '4G', 2023, A_12_TO_14, 'Android 13'),
      m('Itel P40 / P38 / A49 / A24 Pro / Vision 5', '4G', 2022, A_11_TO_12, 'Android 12'),
    ],
  },
  {
    brand: 'Huawei',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Pura 70 Ultra / Pura 70 Pro / Pura 70', '5G', 2024, A_12_TO_14, 'Android 12'),
      m('Mate 70 Pro / Mate 60 Pro', '5G', 2024, A_12_TO_14, 'Android 12'),
      m('Nova 13 Pro / Nova 12 / Nova 11i', '4G', 2024, A_11_TO_13, 'Android 12'),
      m('P60 Pro / P50 Pro / Nova 10 / Nova 9', '4G', 2022, A_10_TO_12, 'Android 11'),
      m('Mate 40 Pro 5G / P40 Pro 5G / P40 5G', '5G', 2020, A_10_TO_12, 'Android 10'),
      m('P30 Pro / P30 / P30 Lite / Mate 20 Pro', '4G', 2019, A_9_TO_10, 'Android 10'),
      m('Y9a / Y9 Prime 2019 / Y7p / Y6p / Y5p', '4G', 2019, A_9_TO_10, 'Android 10'),
      m('P20 Pro / P20 Lite / Mate 10 Pro / P10 / P9 LTE', '4G', 2018, A_7_TO_9, 'Android 9'),
    ],
  },
  {
    brand: 'Honor',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Honor Magic7 Pro / Magic6 Pro 5G', '5G', 2024, A_14_TO_15, 'Android 15'),
      m('Honor Magic V3 / Magic V2 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Honor 300 Pro / Honor 200 Pro / Honor 200 / 200 Lite 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Honor X9c 5G / X9b 5G / X9a 5G', '5G', 2024, A_13_TO_15, 'Android 14'),
      m('Honor X8b / X7b / X7c / X6b / X5b', '4G', 2024, A_13_TO_14, 'Android 14'),
      m('Honor 90 5G / Honor 90 Lite 5G / Honor 70 5G', '5G', 2023, A_12_TO_14, 'Android 14'),
      m('Honor 50 5G / Magic4 Pro 5G / X8 / X7', '4G', 2022, A_11_TO_13, 'Android 12'),
    ],
  },
  {
    brand: 'Motorola',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Moto G85 5G / Moto G55 5G / Moto G35 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Moto G24 / Moto G24 Power / Moto G04 / G04s', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('Motorola Edge 50 Ultra / 50 Pro / 50 Fusion / 50 Neo 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Motorola Razr 50 Ultra / Razr 50 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Moto G84 5G / Moto G54 5G / Moto G34 5G', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('Moto G23 / Moto G14 / Moto G13 / Moto E14 / Moto E13', '4G', 2023, A_13_TO_14, 'Android 13'),
      m('Motorola Edge 40 Pro / Edge 40 / Edge 40 Neo 5G', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('Moto G82 5G / G73 5G / G53 5G / G62 5G', '5G', 2022, A_12_TO_14, 'Android 13'),
      m('Moto G60 / G52 / G42 / G32 / G22 / E22', '4G', 2022, A_11_TO_13, 'Android 12'),
      m('Moto G9 / G8 / G7 / E7 / Edge 20 5G', '4G', 2020, A_10_TO_12, 'Android 11'),
    ],
  },
  {
    brand: 'Google',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Pixel 9 Pro XL / Pixel 9 Pro / Pixel 9 / 9 Pro Fold', '5G', 2024, A_14_TO_16, 'Android 15'),
      m('Pixel 8 Pro / Pixel 8 / Pixel 8a', '5G', 2023, A_14_TO_16, 'Android 15'),
      m('Pixel 7 Pro / Pixel 7 / Pixel 7a', '5G', 2022, A_13_TO_16, 'Android 15'),
      m('Pixel Fold', '5G', 2023, A_13_TO_15, 'Android 15'),
      m('Pixel 6 Pro / Pixel 6 / Pixel 6a', '5G', 2021, A_12_TO_15, 'Android 15'),
      m('Pixel 5 / Pixel 5a 5G / Pixel 4a 5G', '5G', 2020, A_11_TO_14, 'Android 14'),
      m('Pixel 4 / 4 XL / 4a / 3a / 3 / 2 / Pixel LTE', '4G', 2019, A_9_TO_13, 'Android 13'),
    ],
  },
  {
    brand: 'OPPO',
    platform: DevicePlatform.ANDROID,
    models: [
      m('OPPO Find X8 Pro / Find X8 5G', '5G', 2024, A_15_ONLY, 'Android 15'),
      m('OPPO Reno13 Pro / Reno13 5G', '5G', 2024, A_15_ONLY, 'Android 15'),
      m('OPPO Reno12 Pro / Reno12 5G / Reno12 F 4G/5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('OPPO A80 5G / A79 5G / A60 / A40 / A3 / A3x', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('OPPO A58 / A38 / A18 / A17 / A78 4G/5G', '4G', 2023, A_12_TO_14, 'Android 13'),
      m('OPPO Reno11 / Reno10 / Reno8 / Find X5–X7 5G', '5G', 2023, A_12_TO_14, 'Android 14'),
      m('OPPO A96 / A74 5G / A54 / A16 / Reno4–6', '4G', 2021, A_10_TO_13, 'Android 12'),
    ],
  },
  {
    brand: 'Realme',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Realme GT 7 Pro 5G / Realme GT 6 / GT 6T 5G', '5G', 2024, A_14_TO_15, 'Android 15'),
      m('Realme 14 Pro+ / 13 Pro+ / 12 Pro+ 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Realme 12x 5G / 12 5G / 11 5G / Narzo 70 Pro 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Realme C75 / C67 / C65 / C63 / C61', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('Realme C55 / C53 / C51 / C35 / C33 / C30', '4G', 2023, A_12_TO_14, 'Android 13'),
      m('Realme 10 / 9 / 8 / GT Neo 3 / GT 2 Pro 5G', '5G', 2022, A_11_TO_14, 'Android 13'),
    ],
  },
  {
    brand: 'OnePlus',
    platform: DevicePlatform.ANDROID,
    models: [
      m('OnePlus 13 / OnePlus 13R 5G', '5G', 2025, A_15_ONLY, 'Android 15'),
      m('OnePlus 12 / OnePlus 12R 5G', '5G', 2024, A_14_TO_15, 'Android 15'),
      m('OnePlus Nord 4 5G / Nord CE 4 / Nord CE 4 Lite 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('OnePlus Open 5G', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('OnePlus 11 / 11R / Nord 3 / Nord CE 3 Lite 5G', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('OnePlus 10 Pro / 10T / 9 Pro / 8T / Nord 2 5G', '5G', 2021, A_11_TO_14, 'Android 14'),
      m('OnePlus Nord N30 / N20 / N10 / 7T / 6T LTE', '4G', 2020, A_10_TO_13, 'Android 12'),
    ],
  },
  {
    brand: 'Vivo',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Vivo X200 Pro / X200 / X100 Pro 5G', '5G', 2024, A_14_TO_15, 'Android 15'),
      m('Vivo V40 Pro / V40 / V30 Pro / V30 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Vivo Y200 / Y100 / Y56 5G / Y36 / Y28 / Y18 / Y03', '4G', 2024, A_13_TO_14, 'Android 14'),
      m('iQOO 13 / iQOO 12 / iQOO Z9 / Neo 9 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Vivo V27 / V25 / Y27 / Y22 / Y16 / X80 5G', '4G', 2022, A_12_TO_14, 'Android 13'),
    ],
  },
  {
    brand: 'Nokia / HMD',
    platform: DevicePlatform.ANDROID,
    models: [
      m('HMD Skyline 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('HMD Pulse Pro / Pulse+ / Pulse', '4G', 2024, A_14_TO_15, 'Android 14'),
      m('Nokia XR21 5G / Nokia X30 5G', '5G', 2023, A_12_TO_14, 'Android 14'),
      m('Nokia G42 5G / Nokia G60 5G / Nokia G50 5G', '5G', 2023, A_12_TO_14, 'Android 14'),
      m('Nokia G22 / G21 / G11 / C32 / C22 / C12', '4G', 2023, A_12_TO_14, 'Android 13'),
      m('Nokia 8.3 5G / 5.4 / 3.4 / 2.4 / 7.2 / 6.2', '4G', 2020, A_10_TO_12, 'Android 12'),
    ],
  },
  {
    brand: 'Sony',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Xperia 1 VI / Xperia 1 V / Xperia 1 IV 5G', '5G', 2024, A_13_TO_15, 'Android 15'),
      m('Xperia 5 V / Xperia 5 IV 5G', '5G', 2023, A_12_TO_15, 'Android 14'),
      m('Xperia 10 VI / Xperia 10 V / Xperia 10 IV 5G', '5G', 2024, A_12_TO_15, 'Android 14'),
      m('Xperia 1 II–III / 5 II–III / 10 II–III / XZ2–XZ3', '4G', 2020, A_10_TO_13, 'Android 12'),
    ],
  },
  {
    brand: 'Nothing / CMF',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Nothing Phone (3a) / Phone (3a) Pro 5G', '5G', 2025, A_15_ONLY, 'Android 15'),
      m('Nothing Phone (2a) Plus / Phone (2a) 5G', '5G', 2024, A_14_TO_15, 'Android 15'),
      m('CMF Phone 1 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Nothing Phone (2) 5G', '5G', 2023, A_13_TO_15, 'Android 15'),
      m('Nothing Phone (1) 5G', '5G', 2022, A_12_TO_15, 'Android 14'),
    ],
  },
  {
    brand: 'ASUS',
    platform: DevicePlatform.ANDROID,
    models: [
      m('ROG Phone 9 Pro / ROG Phone 9 5G', '5G', 2024, A_15_ONLY, 'Android 15'),
      m('Zenfone 11 Ultra 5G / ROG Phone 8 Pro 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('Zenfone 10 / Zenfone 9 / ROG Phone 6–7 5G', '5G', 2023, A_12_TO_14, 'Android 14'),
      m('Zenfone 8 / 7 / 6 LTE/5G', '5G', 2021, A_11_TO_13, 'Android 13'),
    ],
  },
  {
    brand: 'ZTE / Nubia',
    platform: DevicePlatform.ANDROID,
    models: [
      m('RedMagic 10 Pro / 9 Pro / 8 Pro 5G', '5G', 2024, A_13_TO_15, 'Android 15'),
      m('Nubia Z60 Ultra / Axon 50–60 Ultra 5G', '5G', 2024, A_13_TO_15, 'Android 14'),
      m('ZTE Blade A75 5G / Blade V60 / Blade V50 Design', '4G', 2024, A_13_TO_14, 'Android 14'),
      m('ZTE Blade A55 / A54 / A35 / A34', '4G', 2024, A_13_TO_14, 'Android 14'),
    ],
  },
  {
    brand: 'TCL / Alcatel',
    platform: DevicePlatform.ANDROID,
    models: [
      m('TCL 50 Pro NXTPAPER 5G / TCL 50 5G / 50 XL 5G', '5G', 2024, A_14_TO_15, 'Android 14'),
      m('TCL 40 SE / 408 / 406 / 30 SE / 305', '4G', 2023, A_12_TO_14, 'Android 13'),
      m('Alcatel 3L / Alcatel 1S / Alcatel 1B (4G)', '4G', 2021, A_10_TO_12, 'Android 11'),
    ],
  },
  {
    brand: 'LG',
    platform: DevicePlatform.ANDROID,
    models: [
      m('LG Wing 5G / LG Velvet 5G / V60 ThinQ 5G', '5G', 2020, A_10_TO_13, 'Android 13'),
      m('LG G8 / G7 / V50 5G / V40 / V30 ThinQ', '4G', 2019, A_9_TO_12, 'Android 11'),
      m('LG K62 / K61 / K52 / K51S / K41S / Q60', '4G', 2020, A_10_TO_12, 'Android 11'),
    ],
  },
  {
    brand: 'HTC',
    platform: DevicePlatform.ANDROID,
    models: [
      m('HTC U24 Pro 5G / HTC U23 Pro 5G', '5G', 2024, A_13_TO_14, 'Android 14'),
      m('HTC Desire 22 Pro 5G / U12+ / U11', '4G', 2022, A_11_TO_13, 'Android 12'),
    ],
  },
  {
    brand: 'Lenovo',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Lenovo Legion Y70 / Legion Phone Duel 2 5G', '5G', 2022, A_11_TO_13, 'Android 12'),
      m('Lenovo K14 Plus / K14 / K13 / K12 (4G)', '4G', 2022, A_10_TO_12, 'Android 11'),
    ],
  },
  {
    brand: 'Blackview',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Blackview BL8000 / BL9000 5G', '5G', 2024, A_13_TO_14, 'Android 14'),
      m('Blackview BV9300 / BV8800 / BV5200 / A96 / A52', '4G', 2023, A_12_TO_14, 'Android 13'),
    ],
  },
  {
    brand: 'Doogee',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Doogee V Max / V30 Pro 5G', '5G', 2024, A_12_TO_14, 'Android 13'),
      m('Doogee S100 / S98 / S89 / N55 (4G)', '4G', 2023, A_12_TO_14, 'Android 13'),
    ],
  },
  {
    brand: 'Ulefone',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Ulefone Armor 26 Ultra 5G / Armor 23 Ultra 5G', '5G', 2024, A_13_TO_14, 'Android 14'),
      m('Ulefone Armor 22 / Armor 12 / Note 16 Pro (4G)', '4G', 2023, A_12_TO_14, 'Android 13'),
    ],
  },
  {
    brand: 'Oukitel / CAT',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Oukitel WP33 Pro 5G / WP21 / WP19', '5G', 2024, A_12_TO_14, 'Android 13'),
      m('CAT S75 5G', '5G', 2023, A_12_TO_14, 'Android 13'),
      m('CAT S62 Pro / CAT S52 / CAT S42 (4G)', '4G', 2020, A_10_TO_12, 'Android 11'),
    ],
  },
  {
    brand: 'Meizu',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Meizu 21 Pro / Meizu 21 / Meizu 20 5G', '5G', 2024, A_13_TO_14, 'Android 14'),
      m('Meizu 18 / Meizu 17 5G / Meizu 16th', '5G', 2021, A_10_TO_12, 'Android 11'),
    ],
  },
  {
    brand: 'BlackBerry',
    platform: DevicePlatform.ANDROID,
    models: [
      m('BlackBerry KEY2 / KEY2 LE', '4G', 2018, A_8_TO_10, 'Android 8'),
      m('BlackBerry KEYone / Motion', '4G', 2017, A_7_TO_9, 'Android 8'),
    ],
  },
  {
    brand: 'Fairphone',
    platform: DevicePlatform.ANDROID,
    models: [
      m('Fairphone 5 5G', '5G', 2023, A_13_TO_15, 'Android 14'),
      m('Fairphone 4 5G', '5G', 2021, A_11_TO_14, 'Android 13'),
      m('Fairphone 3 / 3+ (4G)', '4G', 2019, A_9_TO_13, 'Android 13'),
    ],
  },
];

export function getCatalogBrands(platform?: DevicePlatform): string[] {
  return DEVICE_CATALOG.filter((entry) =>
    platform ? entry.platform === platform : true,
  ).map((entry) => entry.brand);
}

export function getCatalogModels(
  platform: DevicePlatform,
  brand: string,
  networkFilter: 'ALL' | NetworkGeneration = 'ALL',
): readonly DeviceCatalogModel[] {
  const normalizedBrand = brand.trim().toLowerCase();
  const entry = DEVICE_CATALOG.find(
    (item) =>
      item.platform === platform &&
      item.brand.toLowerCase() === normalizedBrand,
  );
  if (!entry) {
    return [];
  }
  if (networkFilter === 'ALL') {
    return entry.models;
  }
  return entry.models.filter((model) => model.network === networkFilter);
}

function normalizeModelBaseName(name: string): string {
  return name
    .trim()
    .replace(/\s*(\(?(?:4G(?:\s*LTE)?|5G)\)?)\s*$/i, '')
    .trim()
    .toLowerCase();
}

export function findCatalogModel(
  platform: DevicePlatform,
  brand: string,
  model: string,
): DeviceCatalogModel | null {
  const normalizedBrand = brand.trim().toLowerCase();
  const normalizedModel = model.trim().toLowerCase();
  const entry = DEVICE_CATALOG.find(
    (item) =>
      item.platform === platform &&
      item.brand.toLowerCase() === normalizedBrand,
  );
  if (!entry) {
    return null;
  }

  const exactMatch = entry.models.find(
    (item) => item.name.toLowerCase() === normalizedModel,
  );
  if (exactMatch) {
    return exactMatch;
  }

  const targetBase = normalizeModelBaseName(model);
  if (!targetBase) {
    return null;
  }
  const uniqueAliasMatches = entry.models.filter(
    (item) => normalizeModelBaseName(item.name) === targetBase,
  );
  return uniqueAliasMatches.length === 1 ? uniqueAliasMatches[0] : null;
}

export function getOsVersionsForSelection(
  platform: DevicePlatform,
  brand: string,
  model: string,
): { versions: readonly string[]; defaultOs: string } {
  const found = findCatalogModel(platform, brand, model);
  if (found) {
    return { versions: found.osVersions, defaultOs: found.defaultOs };
  }
  if (platform === DevicePlatform.IOS) {
    return { versions: ALL_IOS_VERSIONS, defaultOs: 'iOS 18' };
  }
  return { versions: ALL_ANDROID_OS_VERSIONS, defaultOs: 'Android 14' };
}

export function getPlatformServiceSummary(
  platform: DevicePlatform,
): PlatformServiceSummary {
  if (platform === DevicePlatform.IOS) {
    return {
      platform: DevicePlatform.IOS,
      label: 'iOS (Apple iPhone / iPad)',
      locationProviderLabel: 'Apple CoreLocation + Safari / Apple Maps',
      officialLocatorName: 'iCloud Buscar (Find My)',
      officialLocatorUrl: 'https://www.icloud.com/find',
      mapServiceLabel: 'Apple Maps & Google Maps',
      identifierGuidance:
        'A Apple não expõe IMEI programaticamente em apps de consumidor; utilize Número de Série (opcional) e Apple ID / MDM.',
      permissionGuidance:
        'Localização transparente via CoreLocation / Safari GPS Check-in ou Apple Find My (com Bloqueio de Activação).',
    };
  }

  return {
    platform: DevicePlatform.ANDROID,
    label: 'Android (Google Play & 4G/5G OEMs)',
    locationProviderLabel: 'Google Fused Location / Google Maps + Keystore ECDSA',
    officialLocatorName: 'Google Encontrar Dispositivo',
    officialLocatorUrl: 'https://www.google.com/android/find/',
    mapServiceLabel: 'Google Maps & Mapa Satélite',
    identifierGuidance:
      'IMEI protegido no Android 10+ (opcional). Identidade criptográfica ECDSA P-256 no Android Keystore ou Check-in Web autorizado.',
    permissionGuidance:
      'Requer autorização transparente de localização (1.º e 2.º plano) e consentimento explícito; compatível com Android Enterprise / Zero-touch.',
  };
}
