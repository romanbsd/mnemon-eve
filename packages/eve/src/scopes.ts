import type { MemoryScopeContext } from "eve/memory";
import { byPrincipal } from "eve/memory/scope";

export interface TenantScopeOptions {
	/** Auth attribute that carries the tenant id. Default `"tenantId"`. */
	tenantAttribute?: string;
}

export interface TenantScopes {
	/** `[tenantId]` for organization-shared memory, or `null` (slot disabled). */
	byTenant: (context: MemoryScopeContext) => [string] | null;
	/**
	 * `[tenantId, userId]` for private per-user memory, or `null`. `userId` is
	 * composed like Eve's `byPrincipal`, so the same principal id from two
	 * authenticators or issuers stays apart.
	 */
	byTenantPrincipal: (context: MemoryScopeContext) => [string, string] | null;
}

/**
 * Scope resolvers that derive identity only from the authenticated session.
 * They fail closed: anything but an authenticated `user` principal with a
 * single non-empty tenant attribute disables the slot. There is no fallback
 * to a shared, default, or anonymous scope.
 */
export function tenantScopes(options: TenantScopeOptions = {}): TenantScopes {
	const attribute = options.tenantAttribute ?? "tenantId";
	const resolveTenant = (context: MemoryScopeContext) => {
		const principal = context.session.auth.current;
		if (
			principal?.principalType !== "user" ||
			!isIdentifier(principal.principalId)
		) {
			return null;
		}
		// Arrays mean multi-tenant membership; picking one would be a guess.
		const tenantId = principal.attributes[attribute];
		return isIdentifier(tenantId) ? tenantId : null;
	};
	return {
		byTenant(context) {
			const tenantId = resolveTenant(context);
			return tenantId === null ? null : [tenantId];
		},
		byTenantPrincipal(context) {
			const tenantId = resolveTenant(context);
			if (tenantId === null) return null;
			// Eve tracks this call to hold personal recall and tools while another user steers.
			const userId = byPrincipal(context);
			return isIdentifier(userId) ? [tenantId, userId] : null;
		},
	};
}

export const { byTenant, byTenantPrincipal } = tenantScopes();

export function isIdentifier(value: unknown): value is string {
	return (
		typeof value === "string" &&
		value.length > 0 &&
		value.length <= 1024 &&
		value.trim() === value
	);
}
