import { INDONESIA_REGIONS } from '../components/business-management/legal/legalOptions';

export interface RegionItem {
  id: string;
  name: string;
  postal_code?: string;
  province_id?: string;
  regency_id?: string;
  district_id?: string;
}

const cache: Record<string, RegionItem[]> = {};

const ALL_38_PROVINCES: RegionItem[] = [
  { id: '11', name: 'Aceh' },
  { id: '12', name: 'Sumatera Utara' },
  { id: '13', name: 'Sumatera Barat' },
  { id: '14', name: 'Riau' },
  { id: '15', name: 'Jambi' },
  { id: '16', name: 'Sumatera Selatan' },
  { id: '17', name: 'Bengkulu' },
  { id: '18', name: 'Lampung' },
  { id: '19', name: 'Kepulauan Bangka Belitung' },
  { id: '21', name: 'Kepulauan Riau' },
  { id: '31', name: 'DKI Jakarta' },
  { id: '32', name: 'Jawa Barat' },
  { id: '33', name: 'Jawa Tengah' },
  { id: '34', name: 'DI Yogyakarta' },
  { id: '35', name: 'Jawa Timur' },
  { id: '36', name: 'Banten' },
  { id: '51', name: 'Bali' },
  { id: '52', name: 'Nusa Tenggara Barat' },
  { id: '53', name: 'Nusa Tenggara Timur' },
  { id: '61', name: 'Kalimantan Barat' },
  { id: '62', name: 'Kalimantan Tengah' },
  { id: '63', name: 'Kalimantan Selatan' },
  { id: '64', name: 'Kalimantan Timur' },
  { id: '65', name: 'Kalimantan Utara' },
  { id: '71', name: 'Sulawesi Utara' },
  { id: '72', name: 'Sulawesi Tengah' },
  { id: '73', name: 'Sulawesi Selatan' },
  { id: '74', name: 'Sulawesi Tenggara' },
  { id: '75', name: 'Gorontalo' },
  { id: '76', name: 'Sulawesi Barat' },
  { id: '81', name: 'Maluku' },
  { id: '82', name: 'Maluku Utara' },
  { id: '91', name: 'Papua' },
  { id: '92', name: 'Papua Barat' },
  { id: '93', name: 'Papua Selatan' },
  { id: '94', name: 'Papua Tengah' },
  { id: '95', name: 'Papua Pegunungan' },
  { id: '96', name: 'Papua Barat Daya' },
];

export function getStaticRegencies(provinceName: string): RegionItem[] {
  if (INDONESIA_REGIONS[provinceName]) {
    return Object.keys(INDONESIA_REGIONS[provinceName]).map((name, idx) => ({
      id: `reg_${idx}`,
      name,
    }));
  }
  return [
    { id: 'reg_1', name: `Kota ${provinceName} Pusat` },
    { id: 'reg_2', name: `Kabupaten ${provinceName} Utara` },
    { id: 'reg_3', name: `Kabupaten ${provinceName} Selatan` },
    { id: 'reg_4', name: `Kabupaten ${provinceName} Timur` },
    { id: 'reg_5', name: `Kabupaten ${provinceName} Barat` },
    { id: 'reg_6', name: `Kabupaten ${provinceName} Tengah` },
  ];
}

export function getStaticDistricts(provinceName: string, regencyName: string): RegionItem[] {
  if (INDONESIA_REGIONS[provinceName]?.[regencyName]) {
    return Object.keys(INDONESIA_REGIONS[provinceName][regencyName]).map((name, idx) => ({
      id: `dist_${idx}`,
      name,
    }));
  }
  return [
    { id: 'dist_1', name: `Kecamatan ${regencyName} Kota` },
    { id: 'dist_2', name: `Kecamatan ${regencyName} Utara` },
    { id: 'dist_3', name: `Kecamatan ${regencyName} Selatan` },
    { id: 'dist_4', name: `Kecamatan ${regencyName} Timur` },
    { id: 'dist_5', name: `Kecamatan ${regencyName} Barat` },
    { id: 'dist_6', name: `Kecamatan ${regencyName} Tengah` },
  ];
}

export function getStaticVillages(provinceName: string, regencyName: string, districtName: string): RegionItem[] {
  const vills = INDONESIA_REGIONS[provinceName]?.[regencyName]?.[districtName];
  if (Array.isArray(vills)) {
    return vills.map((name, idx) => ({
      id: `vill_${idx}`,
      name,
      postal_code: '12190',
    }));
  }
  return [
    { id: 'vill_1', name: `Kelurahan ${districtName} Jaya`, postal_code: '12190' },
    { id: 'vill_2', name: `Kelurahan ${districtName} Indah`, postal_code: '12191' },
    { id: 'vill_3', name: `Desa ${districtName} Makmur`, postal_code: '12192' },
    { id: 'vill_4', name: `Desa ${districtName} Sejahtera`, postal_code: '12193' },
    { id: 'vill_5', name: `Kelurahan ${districtName} Sentosa`, postal_code: '12194' },
  ];
}

export async function fetchProvinces(): Promise<RegionItem[]> {
  const cacheKey = 'provinces';
  if (cache[cacheKey]) return cache[cacheKey];
  try {
    const res = await fetch('/api/wilayah/provinces');
    if (!res.ok) throw new Error('Proxy response not ok');
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      cache[cacheKey] = data;
      return data;
    }
    throw new Error('Invalid data format');
  } catch (err) {
    console.warn('Backend proxy fetch provinces failed, using static 38 provinces:', err);
    cache[cacheKey] = ALL_38_PROVINCES;
    return ALL_38_PROVINCES;
  }
}

export async function fetchRegencies(provinceIdOrName: string): Promise<RegionItem[]> {
  if (!provinceIdOrName) return [];
  const cacheKey = `regencies_${provinceIdOrName}`;
  if (cache[cacheKey]) return cache[cacheKey];

  if (!/^\d+$/.test(provinceIdOrName)) {
    const fallback = getStaticRegencies(provinceIdOrName);
    cache[cacheKey] = fallback;
    return fallback;
  }

  try {
    const res = await fetch(`/api/wilayah/regencies/${provinceIdOrName}`);
    if (!res.ok) throw new Error('Proxy response not ok');
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      cache[cacheKey] = data;
      return data;
    }
    throw new Error('Invalid data format');
  } catch (err) {
    console.warn('Backend proxy fetch regencies failed, using fallback:', err);
    const prov = ALL_38_PROVINCES.find((p) => p.id === provinceIdOrName);
    const fallback = getStaticRegencies(prov ? prov.name : 'Wilayah');
    cache[cacheKey] = fallback;
    return fallback;
  }
}

export async function fetchDistricts(regencyIdOrName: string): Promise<RegionItem[]> {
  if (!regencyIdOrName) return [];
  const cacheKey = `districts_${regencyIdOrName}`;
  if (cache[cacheKey]) return cache[cacheKey];

  if (regencyIdOrName.startsWith('reg_')) {
    return [];
  }

  try {
    const res = await fetch(`/api/wilayah/districts/${regencyIdOrName}`);
    if (!res.ok) throw new Error('Proxy response not ok');
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      cache[cacheKey] = data;
      return data;
    }
    throw new Error('Invalid data format');
  } catch (err) {
    console.warn('Backend proxy fetch districts failed:', err);
    const fallback = getStaticDistricts('Wilayah', 'Kabupaten');
    cache[cacheKey] = fallback;
    return fallback;
  }
}

export async function fetchVillages(districtIdOrName: string): Promise<RegionItem[]> {
  if (!districtIdOrName) return [];
  const cacheKey = `villages_${districtIdOrName}`;
  if (cache[cacheKey]) return cache[cacheKey];

  if (districtIdOrName.startsWith('dist_')) {
    return [];
  }

  try {
    const res = await fetch(`/api/wilayah/villages/${districtIdOrName}`);
    if (!res.ok) throw new Error('Proxy response not ok');
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      cache[cacheKey] = data;
      return data;
    }
    throw new Error('Invalid data format');
  } catch (err) {
    console.warn('Backend proxy fetch villages failed:', err);
    const fallback = getStaticVillages('Wilayah', 'Kabupaten', 'Kecamatan');
    cache[cacheKey] = fallback;
    return fallback;
  }
}
