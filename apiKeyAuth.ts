import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface ApiKeyHeaders {
  'X-API-Key': string;
  'X-API-Timestamp': string;
  'X-API-Signature': string;
}

/**
 * Loads the private key from the private_key.pem file
 */
export function loadPrivateKey(privateKeyPath?: string): crypto.KeyObject {
  const keyPath = privateKeyPath || path.join(process.cwd(), 'private_key.pem');
  
  if (!fs.existsSync(keyPath)) {
    throw new Error(`Private key file not found at ${keyPath}. Please generate a key pair first.`);
  }

  const privateKeyPem = fs.readFileSync(keyPath, 'utf-8');
  return crypto.createPrivateKey(privateKeyPem);
}

/**
 * Generates API key authentication headers for a request
 * @param apiKey The API key UUID
 * @param method HTTP method (GET, POST, etc.)
 * @param requestUri The request URI path (e.g., /v2/account/account-info)
 * @param body Optional request body (JSON string)
 * @param privateKey Optional private key, if not provided will load from private_key.pem
 * @returns Headers object with X-API-Key, X-API-Timestamp, and X-API-Signature
 */
export function generateApiKeyHeaders(
  apiKey: string,
  method: string,
  requestUri: string,
  body?: string,
  privateKey?: crypto.KeyObject
): ApiKeyHeaders {
  // Generate timestamp (milliseconds since epoch)
  const timestamp = Date.now().toString();

  // Normalize method to uppercase
  const normalizedMethod = method.toUpperCase();

  // Create string to sign: timestamp + method + requestUri + body (if exists)
  let stringToSign = timestamp + normalizedMethod + requestUri;
  if (body) {
    stringToSign += body;
  }

  // Load private key if not provided
  const key = privateKey || loadPrivateKey();

  // Sign the string using RSA with SHA256
  const signature = crypto.sign('RSA-SHA256', Buffer.from(stringToSign), key);

  // Encode signature to base64
  const signatureBase64 = signature.toString('base64');

  return {
    'X-API-Key': apiKey,
    'X-API-Timestamp': timestamp,
    'X-API-Signature': signatureBase64,
  };
}

/**
 * Makes an authenticated API request using API key authentication
 */
export async function makeAuthenticatedRequest<T>(
  apiKey: string,
  url: string,
  method: string,
  requestUri: string,
  body?: any,
  additionalHeaders?: Record<string, string>
): Promise<{ data: T; status: number }> {
  const normalizedMethod = method.toUpperCase();
  const bodyString = body ? JSON.stringify(body) : undefined;
  
  const authHeaders = generateApiKeyHeaders(apiKey, normalizedMethod, requestUri, bodyString);

  const headers: Record<string, string> = {
    ...authHeaders,
    ...additionalHeaders,
  };

  // Only set Content-Type if there's a body
  if (bodyString) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(url, {
    method: normalizedMethod,
    headers,
    body: bodyString,
  });

  let data: any;
  try {
    data = await response.json();
  } catch (e) {
    // If response is not JSON, get text
    const text = await response.text();
    throw new Error(`Request failed with status ${response.status}: ${text}`);
  }

  if (!response.ok) {
    const errorMsg = data.error || data.message || `Request failed with status ${response.status}`;
    const error = new Error(errorMsg);
    (error as any).status = response.status;
    (error as any).responseData = data;
    throw error;
  }

  return { data, status: response.status };
}
