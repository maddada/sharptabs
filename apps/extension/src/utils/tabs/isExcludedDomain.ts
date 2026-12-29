export function isExcludedDomain(url: string | undefined, excludedDomains: string[]): boolean {
    if (!url || !excludedDomains || excludedDomains.length === 0) return false;

    try {
        const hostname = new URL(url).hostname.toLowerCase();

        return excludedDomains.some((domain) => {
            const domainLower = domain.trim().toLowerCase();
            if (!domainLower) return false;

            // Handle wildcard patterns like *.google.com
            if (domainLower.startsWith("*.")) {
                const baseDomain = domainLower.substring(2);
                return hostname === baseDomain || hostname.endsWith("." + baseDomain);
            }

            // Handle exact domain matching (google.com matches google.com and www.google.com)
            return hostname === domainLower || hostname === "www." + domainLower;
        });
    } catch {
        return false;
    }
}
