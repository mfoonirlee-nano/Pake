import * as psl from 'psl';

const EXPLICIT_PROTOCOL_PATTERN = /^[a-z][a-z\d+.-]*:\/\//i;
const IPV4_ADDRESS_PATTERN = /^(\d{1,3}\.){3}\d{1,3}$/;

// Extracts the domain from a given URL.
export function getDomain(inputUrl: string): string | null {
  try {
    const url = new URL(inputUrl);
    // Use PSL to parse domain names.
    const parsed = psl.parse(url.hostname);

    // If domain is available, split it and return the SLD.
    if ('domain' in parsed && parsed.domain) {
      return parsed.domain.split('.')[0];
    } else {
      return null;
    }
  } catch (error) {
    return null;
  }
}

// Appends 'https://' protocol to the URL if not present.
export function appendProtocol(inputUrl: string): string {
  if (EXPLICIT_PROTOCOL_PATTERN.test(inputUrl)) {
    return inputUrl;
  }

  return `https://${inputUrl}`;
}

function isSupportedWebUrl(url: URL, allowDotlessHostname: boolean): boolean {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return false;
  }

  const hostname = url.hostname.toLowerCase();
  const hostnameParts = hostname.split('.');
  const isDomainHostname =
    hostnameParts.length > 1 && hostnameParts.every((part) => part.length > 0);

  return (
    hostname === 'localhost' ||
    IPV4_ADDRESS_PATTERN.test(hostname) ||
    hostname.includes(':') ||
    isDomainHostname ||
    allowDotlessHostname
  );
}

// Normalizes the URL by ensuring it has a protocol and is valid.
export function normalizeUrl(urlToNormalize: string): string {
  const hasExplicitProtocol = EXPLICIT_PROTOCOL_PATTERN.test(urlToNormalize);
  const urlWithProtocol = appendProtocol(urlToNormalize);
  try {
    const normalizedUrl = new URL(urlWithProtocol);
    if (!isSupportedWebUrl(normalizedUrl, hasExplicitProtocol)) {
      throw new Error('Only http(s) URLs with a valid hostname are supported');
    }
    return urlWithProtocol;
  } catch (err) {
    throw new Error(
      `Your url "${urlWithProtocol}" is invalid: ${(err as Error).message}`,
    );
  }
}
