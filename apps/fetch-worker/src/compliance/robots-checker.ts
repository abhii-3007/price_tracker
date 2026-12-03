import { assertPublicHostname } from '@pricepulse/shared';

interface RobotsRule {
  allow: boolean;
  pathPrefix: string;
}

interface CachedRobots {
  fetchedAt: number;
  rules: RobotsRule[];
}

export function parseRobotsTxt(content: string, userAgentName: string): RobotsRule[] {
  const lines = content.split(/\r?\n/);
  const targetAgent = userAgentName.toLowerCase();

  let currentAgents: string[] = [];
  let seenDirectiveForBlock = false;
  const specificRules: RobotsRule[] = [];
  const wildcardRules: RobotsRule[] = [];

  for (const rawLine of lines) {
    const withoutComment = rawLine.split('#')[0]?.trim() ?? '';
    if (!withoutComment) continue;

    const colonIndex = withoutComment.indexOf(':');
    if (colonIndex === -1) continue;

    const key = withoutComment.slice(0, colonIndex).trim().toLowerCase();
    const value = withoutComment.slice(colonIndex + 1).trim();

    if (key === 'user-agent') {
      if (seenDirectiveForBlock) {
        currentAgents = [];
        seenDirectiveForBlock = false;
      }
      currentAgents.push(value.toLowerCase());
      continue;
    }

    if (key !== 'disallow' && key !== 'allow') {
      continue;
    }

    seenDirectiveForBlock = true;
    if (!value) continue;

    const rule: RobotsRule = {
      allow: key === 'allow',
      pathPrefix: value,
    };

    const matchesSpecific = currentAgents.some(
      (agent) => agent !== '*' && targetAgent.includes(agent),
    );
    const matchesWildcard = currentAgents.includes('*');

    if (matchesSpecific) {
      specificRules.push(rule);
    } else if (matchesWildcard) {
      wildcardRules.push(rule);
    }
  }

  return specificRules.length > 0 ? specificRules : wildcardRules;
}

export function isPathAllowedByRules(pathname: string, rules: RobotsRule[]): boolean {
  let matchedRule: RobotsRule | null = null;

  for (const rule of rules) {
    const cleanPrefix = rule.pathPrefix.replace(/\*.*$/, '');
    if (!cleanPrefix || !pathname.startsWith(cleanPrefix)) {
      continue;
    }
    if (
      !matchedRule ||
      cleanPrefix.length > matchedRule.pathPrefix.replace(/\*.*$/, '').length ||
      (cleanPrefix.length === matchedRule.pathPrefix.replace(/\*.*$/, '').length && rule.allow)
    ) {
      matchedRule = rule;
    }
  }

  return matchedRule ? matchedRule.allow : true;
}

export class RobotsChecker {
  private readonly cache = new Map<string, CachedRobots>();

  public constructor(
    private readonly userAgent: string,
    private readonly ttlMs = 3_600_000,
    private readonly timeoutMs = 8_000,
  ) {}

  public async isAllowed(targetUrl: string): Promise<boolean> {
    const parsed = new URL(targetUrl);
    const origin = parsed.origin;
    const now = Date.now();
    const cached = this.cache.get(origin);

    let rules: RobotsRule[];
    if (cached && now - cached.fetchedAt < this.ttlMs) {
      rules = cached.rules;
    } else {
      rules = await this.fetchRules(parsed.hostname, origin);
      this.cache.set(origin, { fetchedAt: now, rules });
    }

    return isPathAllowedByRules(parsed.pathname, rules);
  }

  private async fetchRules(hostname: string, origin: string): Promise<RobotsRule[]> {
    await assertPublicHostname(hostname);
    try {
      const response = await fetch(`${origin}/robots.txt`, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(this.timeoutMs),
        headers: { 'user-agent': this.userAgent },
      });

      if (!response.ok) {
        return [];
      }

      const text = await response.text();
      return parseRobotsTxt(text, this.userAgent);
    } catch {
      return [];
    }
  }
}
