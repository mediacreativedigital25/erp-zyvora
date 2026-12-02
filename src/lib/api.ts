export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatNumber(val: number): string {
  return new Intl.NumberFormat('id-ID').format(val || 0);
}

export function createApiClient(tenantId: string, businessId?: string) {
  async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
    const res = await fetch(url, {
      credentials: 'include',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-id': tenantId,
        ...(businessId ? { 'x-business-id': businessId } : {}),
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request gagal (${res.status})`);
    }
    return data as T;
  }

  return {
    get: <T>(url: string) => request<T>(url, { method: 'GET' }),
    post: <T>(url: string, body: unknown) =>
      request<T>(url, { method: 'POST', body: JSON.stringify(body) }),
    put: <T>(url: string, body: unknown) =>
      request<T>(url, { method: 'PUT', body: JSON.stringify(body) }),
    patch: <T>(url: string, body: unknown) =>
      request<T>(url, { method: 'PATCH', body: JSON.stringify(body) }),
    del: <T>(url: string) => request<T>(url, { method: 'DELETE' }),
  };
}
