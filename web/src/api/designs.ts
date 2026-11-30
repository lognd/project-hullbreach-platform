import { ApiError, apiFetch, bearerHeaders, errorFromResponse, requestJson } from "@/api/auth";

/** Base path of the signed-in player's saved ship designs. */
const DESIGNS_BASE = "/api/v1/designs";

// frob:doc docs/index.md#ship-designs-page
/** One row of GET /api/v1/designs: no design body, newest update first. */
export type DesignSummary = {
  id: string;
  name: string;
  format_version: number;
  block_count: number;
  updated_at: string;
};

// frob:doc docs/index.md#ship-designs-page
/** A stored design with its design JSON (GET/POST/PUT body); `design` is validated by the caller via `fromDesign`. */
export type DesignDetail = {
  id: string;
  name: string;
  format_version: number;
  design: unknown;
  created_at: string;
  updated_at: string;
};

// frob:doc docs/index.md#ship-designs-page
/** The `{name, design}` body of create and replace. */
export type DesignPayload = { name: string; design: unknown };

/** JSON request init for a write with the caller's token. */
function writeInit(method: "POST" | "PUT", token: string, payload: DesignPayload): RequestInit {
  return {
    method,
    headers: { ...bearerHeaders(token), "content-type": "application/json" },
    body: JSON.stringify(payload),
  };
}

// frob:doc docs/index.md#ship-designs-page
/** GET /api/v1/designs with the caller's bearer token; 401 rejects with an ApiError. */
export async function listDesigns(token: string): Promise<DesignSummary[]> {
  return requestJson<DesignSummary[]>(DESIGNS_BASE, { headers: bearerHeaders(token) });
}

// frob:doc docs/index.md#ship-designs-page
/** GET /api/v1/designs/{id}; 404 (missing or not yours) or 401 rejects with an ApiError. */
export async function fetchDesign(token: string, id: string): Promise<DesignDetail> {
  return requestJson<DesignDetail>(`${DESIGNS_BASE}/${encodeURIComponent(id)}`, {
    headers: bearerHeaders(token),
  });
}

// frob:doc docs/index.md#ship-designs-page
/** POST /api/v1/designs; 201 DesignDetail, 409 (50 designs kept), 413 or 422 reject with an ApiError (a `field` names the offender). */
export async function createDesign(token: string, payload: DesignPayload): Promise<DesignDetail> {
  return requestJson<DesignDetail>(DESIGNS_BASE, writeInit("POST", token, payload));
}

// frob:doc docs/index.md#ship-designs-page
/** PUT /api/v1/designs/{id} replacing name and design; 200 DesignDetail, 404/413/422 reject with an ApiError. */
export async function updateDesign(
  token: string,
  id: string,
  payload: DesignPayload,
): Promise<DesignDetail> {
  return requestJson<DesignDetail>(
    `${DESIGNS_BASE}/${encodeURIComponent(id)}`,
    writeInit("PUT", token, payload),
  );
}

// frob:doc docs/index.md#ship-designs-page
/** DELETE /api/v1/designs/{id}; 204 on success, 404 or 401 rejects with an ApiError. */
export async function deleteDesign(token: string, id: string): Promise<void> {
  const response = await apiFetch(`${DESIGNS_BASE}/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: bearerHeaders(token),
  });
  if (!response.ok) {
    throw await errorFromResponse(response);
  }
}

// frob:doc docs/index.md#ship-designs-page
/** The player-facing text for a failed design request: the server's detail for an ApiError, a generic retry line otherwise. */
export function designErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.detail : "Something went wrong. Please try again.";
}
