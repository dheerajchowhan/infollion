const BASE = (import.meta.env.VITE_API_BASE as string) || "/api";

export interface SheetDto {
  id: string;
  name: string;
  cells: Record<string, string>;
  rows: number;
  cols: number;
  shareToken: string;
  updatedAt: string;
  createdAt: string;
}

export interface VersionDto {
  index: number;
  savedAt: string;
  cellCount: number;
  rows: number;
  cols: number;
}

async function jsonOrThrow(res: Response) {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  createSheet: (body: Partial<SheetDto>): Promise<SheetDto> =>
    fetch(`${BASE}/sheets`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).then(jsonOrThrow),

  getSheet: (id: string): Promise<SheetDto> =>
    fetch(`${BASE}/sheets/${id}`).then(jsonOrThrow),

  getByShareToken: (token: string): Promise<SheetDto> =>
    fetch(`${BASE}/sheets/share/${token}`).then(jsonOrThrow),

  saveSheet: (id: string, body: Partial<SheetDto>): Promise<SheetDto> =>
    fetch(`${BASE}/sheets/${id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).then(jsonOrThrow),

  listVersions: (id: string): Promise<VersionDto[]> =>
    fetch(`${BASE}/sheets/${id}/versions`).then(jsonOrThrow),

  restore: (id: string, versionIndex: number): Promise<SheetDto> =>
    fetch(`${BASE}/sheets/${id}/restore`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ versionIndex }),
    }).then(jsonOrThrow),
};
