import type {
  BackendModel,
  FrontendModelProfile,
  IntelligentRouteDecision,
  UserRequestRequirements,
} from "./types.js";
import { BackendModelRegistry } from "./backend-registry.js";
import { CapabilityMatcher } from "./capability-matcher.js";
import { FallbackManager } from "./fallback-manager.js";
import { ModelAliasRegistry } from "./model-alias-registry.js";
import { ModelProfileRegistry } from "./profile-registry.js";
import { ProviderHealthMonitor } from "./health-monitor.js";

/**
 * Intelligent Model Router (§5, §6, §9).
 * Central decision engine selecting primary, secondary, and final fallback routes based on capabilities and health.
 */
export class IntelligentModelRouter {
  private static totalRouted = 0;
  private static fallbackTriggered = 0;

  public static getMetrics() {
    return {
      totalRouted: this.totalRouted,
      fallbackTriggered: this.fallbackTriggered,
      healthReport: ProviderHealthMonitor.getReport(),
      totalProfiles: ModelProfileRegistry.count(),
    };
  }
  /**
   * Route an incoming user request to a backend within the requested model's
   * own identity-compatible chain. Unknown models return null; they are never
   * silently routed to an unrelated default model.
   */
  public static route(
    requestedModel: string,
    req: UserRequestRequirements = {}
  ): IntelligentRouteDecision | null {
    this.totalRouted++;
    const trace: string[] = [];
    const cleanId = requestedModel.toLowerCase().trim();
    trace.push(`incoming_model=${requestedModel}`);

    // 1. Resolve the exact frontend profile, then an exact curated alias.
    let profile = ModelProfileRegistry.get(cleanId);

    if (!profile) {
      const curated = ModelAliasRegistry.resolve(cleanId);
      if (curated) {
        profile = ModelProfileRegistry.get(curated.slug);
        if (profile) {
          trace.push(`resolved_curated_alias=${curated.slug}`);
        }
      }
    }

    // 2. An exact backend ID may be requested directly, but only if that
    // backend is currently available. No cross-model substitution.
    if (!profile) {
      const directBackend = BackendModelRegistry.get(cleanId);
      if (directBackend) {
        if (!ProviderHealthMonitor.isAvailable(directBackend.id, directBackend.provider)) {
          trace.push(`direct_backend_unavailable=${directBackend.id}`);
          return null;
        }
        trace.push(`direct_backend_match=${directBackend.id}`);
        return {
          profileId: directBackend.id,
          profileName: directBackend.name,
          primary: directBackend,
          fallbackChain: [directBackend],
          behavior: {
            reasoning_style: "structured",
            answer_style: "clear_and_precise",
            verbosity: "adaptive",
            instruction_following: "strict",
            tool_usage: "when_needed",
            formatting: "chat_assistant",
            uncertainty_handling: "transparent",
          },
          trace,
        };
      }

      trace.push(`unknown_model=${cleanId}`);
      return null;
    }

    trace.push(`resolved_profile=${profile.id} category=${profile.category}`);

    // 3. Build the profile's identity-compatible chain. Only these backends
    // are eligible; there is no global compatible-model fallback.
    const policyPrimary = BackendModelRegistry.get(profile.routingPolicy.primaryBackend);
    if (!policyPrimary) {
      trace.push(`missing_primary_backend=${profile.routingPolicy.primaryBackend}`);
      return null;
    }

    const policyChain = FallbackManager.buildChain(policyPrimary, profile);
    const selectedIndex = policyChain.findIndex((backend) => {
      const match = CapabilityMatcher.match(backend, profile, req);
      const healthy = ProviderHealthMonitor.isAvailable(backend.id, backend.provider);
      if (!match.isCompatible) {
        trace.push(`backend_incompatible=${backend.id}`);
      } else if (!healthy) {
        trace.push(`backend_unavailable=${backend.id}`);
      }
      return match.isCompatible && healthy;
    });

    if (selectedIndex < 0) {
      trace.push("no_eligible_backend_in_profile_chain");
      return null;
    }

    // Preserve the authored order while starting from the first eligible
    // backend. Ineligible backends remain later in the chain so a temporary
    // cooldown can recover without changing model identity.
    const orderedChain =
      selectedIndex === 0
        ? policyChain
        : [...policyChain.slice(selectedIndex), ...policyChain.slice(0, selectedIndex)];

    const primaryBackend = orderedChain[0]!;
    trace.push(`primary_selected=${primaryBackend.id}`);
    trace.push(`fallback_chain_length=${orderedChain.length}`);

    return {
      profileId: profile.id,
      profileName: profile.name,
      primary: primaryBackend,
      fallbackChain: orderedChain,
      behavior: profile.behavior,
      trace,
    };
  }
}
