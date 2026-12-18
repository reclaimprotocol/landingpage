// Shared by the /try widget and its API routes: validation and the request sent to
// Builder's AI sessions API (POST /verifications/ai-sessions).

export const MAX_PARAMETERS = 32;
export const MAX_GOAL_LENGTH = 800;
export const MAX_GUIDANCE_LENGTH = 8_000;
// Builder caps the prompt plus the data point lines at 10,000 characters.
export const MAX_PROMPT_LENGTH = 9_000;
export const PARAMETER_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9]{0,63}$/;
export const PARAMETER_NAME_HELP = 'No spaces or special characters allowed. Use camelCase like "fullName" or "residentialAddress".';
export const HELPER_PROMPT_GUIDANCE = 'Describe the menus or pages to open and where each detail appears. Use the detail names exactly as entered.';

export interface TryInput {
  goal: string;
  /** Null when the visitor skips the website step: Builder's AI then picks the site. */
  loginUrl: string | null;
  params: { name: string; isOptional: boolean }[];
  guidance: string;
}

export interface AiSessionRequest {
  prompt: string;
  dataPoints: { name: string; description: string; isOptional: boolean }[];
  loginUrls?: string[];
  isEmailVerificationAllowed: false;
}

export function parameterNameError(name: string): string {
  if (/[^A-Za-z0-9]/.test(name)) return PARAMETER_NAME_HELP;
  if (!/^[A-Za-z]/.test(name)) return 'Start the detail name with a letter.';
  if (!PARAMETER_NAME_PATTERN.test(name)) return 'Use no more than 64 characters for each detail name.';
  return '';
}

export function parseGoal(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Tell us what you would like to prove before continuing.');
  if (value.length > MAX_GOAL_LENGTH) throw new Error(`Describe what you want to prove in ${MAX_GOAL_LENGTH} characters or fewer.`);
  return value.trim();
}

/** Names that never belong to a public sign-in page (RFC 6761, RFC 8375, common internal suffixes). */
const NON_PUBLIC_HOST = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home\.arpa|test|invalid|example)$/i;
const INVALID_SITE = 'Enter a valid website address, such as https://example.com/login.';

/** The sign-in page a verification sends visitors to. Only public HTTPS sites by domain name:
 *  visitors type credentials there, and Reclaim's verification browser opens it. */
export function parseLoginUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('A website sign-in page is required.');
  let url: URL;
  try {
    const website = value.trim();
    url = new URL(website.includes('://') ? website : `https://${website}`);
  } catch {
    throw new Error(INVALID_SITE);
  }
  if (url.username || url.password) throw new Error('Use a website address without a username or password in the link.');
  if (url.protocol !== 'https:') throw new Error('Use the site’s secure https:// sign-in page.');
  // URL parsing normalizes every IPv4 form (decimal, hex, octal) to dotted quads, and IPv6 to [..].
  if (url.hostname.startsWith('[') || /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) throw new Error('Use the site’s domain name, not an IP address.');
  if (!url.hostname.includes('.') || NON_PUBLIC_HOST.test(url.hostname.replace(/\.$/, ''))) throw new Error(INVALID_SITE);
  url.hash = '';
  return url.href;
}

/** The optional website step: empty means the visitor skipped it. */
export function parseOptionalLoginUrl(value: unknown): string | null {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return null;
  return parseLoginUrl(value);
}

export function parseParams(value: unknown): TryInput['params'] {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_PARAMETERS) {
    throw new Error(`Add between 1 and ${MAX_PARAMETERS} details to verify.`);
  }
  const names = new Set<string>();
  const params = value.map((param: unknown, index) => {
    const record = param && typeof param === 'object' ? param as Record<string, unknown> : {};
    const name = record.name;
    if (typeof name !== 'string' || !name) throw new Error(`Enter a name for detail ${index + 1}.`);
    const nameError = parameterNameError(name);
    if (nameError) throw new Error(nameError);
    if (names.has(name)) throw new Error(`Each detail needs a unique name. “${name}” is already used.`);
    names.add(name);
    const isOptional = record.isOptional ?? false;
    if (typeof isOptional !== 'boolean') throw new Error(`Choose Required or Optional for “${name}”.`);
    return { name, isOptional };
  });
  if (params.every(param => param.isOptional)) throw new Error('Make at least one detail required.');
  return params;
}

export function parseGuidance(value: unknown): string {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > MAX_GUIDANCE_LENGTH) {
    throw new Error(`Keep the instructions to ${MAX_GUIDANCE_LENGTH.toLocaleString()} characters or fewer.`);
  }
  return value.trim();
}

export function parseTryInput(value: unknown): TryInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Enter what you want to prove and the details to verify.');
  const input = value as Record<string, unknown>;
  return {
    goal: parseGoal(input.goal),
    loginUrl: parseOptionalLoginUrl(input.loginUrl),
    params: parseParams(input.params),
    guidance: parseGuidance(input.guidance),
  };
}

/** Readable label for a camelCase or snake_case detail name: fullName → Full name. */
export function detailLabel(name: string): string {
  const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The Builder request for these answers. The goal is a plain-language claim and the
 * optional guidance is the menu path, as Builder's prompt guide recommends. The goal is
 * what the user wants to prove, not an established fact: only the proofs establish values.
 */
export function buildAiSessionRequest(input: TryInput): AiSessionRequest {
  const account = input.loginUrl ? `the user's ${new URL(input.loginUrl).hostname} account` : "the user's account";
  const prompt = `${input.goal}${input.guidance ? `\nWhere to find the details: ${input.guidance}` : ''}`;
  if (prompt.length > MAX_PROMPT_LENGTH) throw new Error('Shorten what you want to prove or the instructions, then try again.');
  return {
    prompt,
    dataPoints: input.params.map(param => ({
      name: param.name,
      description: `${detailLabel(param.name)}, as shown in ${account}.`,
      isOptional: param.isOptional,
    })),
    ...(input.loginUrl ? { loginUrls: [input.loginUrl] } : {}),
    isEmailVerificationAllowed: false,
  };
}
