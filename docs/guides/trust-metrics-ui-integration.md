# Trust Metrics UI Integration – Phase 3 Product Feature

**Scope:** Frontend wiring to display backend trust metrics (confidence, hallucination score, consensus score) in the General Domain KRE UI.

---

## Overview

The General Domain backend (Python `rag_gateway`) computes several trust metrics:
- `hallucination_score` (0-1, lower is better)
- `confidence_level` (`low` | `medium` | `high`)
- `consensus_score` (fraction of sources agreeing)

These metrics are now **visible in the UI** via a new `TrustMetricsBar` component that displays them alongside the existing confidence score.

---

## Components

### 1. `TrustMetricsBar` Component

**Location:** `app/components/kre/TrustMetricsBar.tsx`

**Features:**
- Displays main **confidence bar** (existing `ConfidenceBar` component).
- Shows **hallucination risk** (if `hallucinationScore` available):
  - Green (< 20%): Low risk, well-grounded.
  - Yellow (20-50%): Moderate risk, verify claims.
  - Red (> 50%): High risk, significant unsupported portions.
- Shows **source consensus** (if `consensusScore` available):
  - Green (> 70%): High consensus, multiple sources agree.
  - Yellow (40-70%): Moderate consensus.
  - Gray (< 40%): Low consensus, sources may conflict.
- Shows **overall trust level badge** (if `confidenceLevel` available from backend).

---

## Data Flow (End-to-End, Production-Grade)

### TS KRE → Frontend (Implemented)

1. **GroundedGenerator.enrichTrustMetadata** (`lib/kre/generation/GroundedGenerator.ts`):
   - Called from `KREEngine` after generation (step 8.6).
   - Uses `HallucinationGuard.verifySentenceCitations()` to set `metadata.hallucinationScore` (0–1).
   - Sets `metadata.consensusScore` from fraction of context citations cited in the answer.
   - Sets `metadata.confidenceLevel` from `confidence` (`high` ≥ 0.8, `medium` ≥ 0.5, else `low`).

2. **GroundedAnswer type** (`lib/kre/generation/types.ts`):
   - Optional `metadata.hallucinationScore`, `metadata.consensusScore`, `metadata.confidenceLevel`.

3. **Frontend** (`app/components/kre/KREAnswerDisplay.tsx`):
   - Renders `TrustMetricsBar` when `answer.confidence` is available.
   - Passes through `hallucinationScore`, `consensusScore`, `confidenceLevel` from `answer.metadata`.

### Optional: Python Backend

- **Python `rag_gateway`** can also return `hallucination_score` and `confidence_level`; a future bridge could merge these with TS-enriched metadata.

---

## Usage

The `TrustMetricsBar` is automatically displayed in `KREAnswerDisplay` whenever an answer has a `confidence` value. Additional metrics (hallucination, consensus) appear if they're present in `answer.metadata`.

**Example:**
```tsx
<TrustMetricsBar
  confidence={0.85}
  hallucinationScore={0.15}
  consensusScore={0.80}
  confidenceLevel="high"
/>
```

---

## Next Steps (Future Phases)

To fully populate these metrics from the Python backend:

1. **Bridge TS KRE → Python backend:**
   - Option A: Call Python `rag_gateway` `/api/v1/search` from TS KRE layer and map response fields.
   - Option B: Compute similar metrics in TS KRE layer (e.g., reuse `HallucinationGuard` logic).

2. **Consensus score:**
   - The Python backend computes `consensus_score` in `search_service/scoring.py` (via `compute_consensus`).
   - This needs to be passed through the TS KRE → frontend pipeline.

3. **Self-consistency:**
   - Backend supports self-consistency via `X-Use-Self-Consistency` header.
   - UI could expose a toggle to enable this for higher-tier users.

---

## Testing

- **Unit:** `tests/kre/phase2/hallucination.test.ts` – `GroundedGenerator.enrichTrustMetadata (Option A)` sets `hallucinationScore`, `consensusScore`, `confidenceLevel` and handles missing metadata.
- **Visual:** Render `TrustMetricsBar` with various `confidence`, `hallucinationScore`, `consensusScore` combinations.
- **Integration:** Verify metrics appear in `KREAnswerDisplay` when `GroundedAnswer.metadata` contains them.

---

## Production Considerations

- **Graceful degradation:** If metrics are missing, only the main confidence bar is shown.
- **Performance:** Trust metrics computation should not block answer rendering.
- **User education:** Tooltips and explanations help users understand what each metric means.
